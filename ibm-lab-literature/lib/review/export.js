/**
 * iBM Lab 文献综述 — 成果导出（M09，批次 D）。契约见 contracts.js。
 *
 * 固定版本绑定（M09-05/AC09-02）：一次 snapshot 取定全文版本行后，序列化全程只用该行
 * 捕获的 blocks/bibliography/frontMatter（整合时已把章节标题/编号/书目固化进行内），
 * 绝不回读实时正文——导出期间用户改写章节不影响已选版本的产物。四格式共用同一
 * document 模型与同一书目（dedupBibliography 按 paperIdentityKey 去重、首次出现编号），
 * 保证 Markdown/DOCX/RIS/BibTeX 论文集合与正文版本一致（AC09-03）。
 *
 * 产物路径 <workspace>/review-exports/<reviewId>/<revisionId>/<exportId>.<ext>，
 * mkdir 递归 + 原子写（atomicWrite）+ 读回 sha256 校验。每格式：事务内建 pending 记录 →
 * 事务外序列化/写盘/哈希 → 事务内 finalize succeeded/failed 并发冻结事件 export.finished。
 * 失败隔离（AC09-04）：单格式失败只标记该记录 failed，其余格式照常；重试只重新序列化
 * 同一固定版本，绝不重新触发检索/精读/子智能体（本模块无任何网络/模型调用）。
 *
 * DOCX 为手写真实 OOXML（jszip 打包，无新增 npm 依赖）：Title/Heading1/Heading2、
 * 中文 UTF-8（xml:space=preserve、eastAsia 宋体）、导出信息表与参考文献表（TableGrid）、
 * 参考文献超链接（w:hyperlink + 外部 rels）。zip 条目时间戳与 core.xml 时间均绑定
 * revision.createdAt，同一版本重试产出逐字节一致（contentHash 稳定）。
 *
 * 事务规则：校验/序列化/文件 I/O 一律在事务外；事务内只做落盘、expectRevision/bumpRevision
 * 与 emitReviewEvent。list/download 只读，绝不改写存储、绝不重新生成文件。
 */

import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import JSZip from "jszip";
import { createReviewExport, paperIdentityKey, ReviewError, REVIEW_EXPORT_FORMATS } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { atomicWrite } from "../tasks/shared.js";
import { readJournalTemplate } from "./journal-template.js";
import { parseFigureSlotBody, renderFigureProductionMarkdown, renderCoverageLedgerMarkdown } from "./figures.js";

/** 导出记录状态数据值（契约 createReviewExport 默认 pending）。 */
export const REVIEW_EXPORT_STATUSES = Object.freeze(["pending", "succeeded", "failed"]);
/** 格式 → 文件扩展名（冻结四格式）。 */
export const EXPORT_FILE_EXTENSIONS = Object.freeze({ markdown: "md", docx: "docx", ris: "ris", bibtex: "bib" });
/** 导出根目录（课题工作区下）。 */
const EXPORT_DIRECTORY = "review-exports";

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CT_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
/** createdAt 缺省时的固定 zip 时间（DOS 时间不支持 1980 前，取稳定常量保证可复现）。 */
const FALLBACK_ZIP_DATE = "2026-01-01T00:00:00.000Z";

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function escapeXml(value) {
	return String(value ?? "")
		.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function escapeBibtex(value) {
	return String(value ?? "").replace(/\s+/g, " ").replace(/[\\{}&%$#_]/g, char => `\\${char}`);
}

function uniqueSorted(numbers) {
	return [...new Set(numbers.filter(value => Number.isFinite(value)))].sort((a, b) => a - b);
}

/**
 * 规范化导出格式（纯函数）：缺省/空 → 全部四格式；非数组或含非法值 → INVALID_ARGUMENT；
 * 去重并按冻结顺序（markdown/docx/ris/bibtex）返回，保证产物顺序稳定。
 */
export function normalizeExportFormats(formats) {
	if (formats === undefined || formats === null) return [...REVIEW_EXPORT_FORMATS];
	if (!Array.isArray(formats)) throw new ReviewError("INVALID_ARGUMENT", "formats 必须是数组");
	if (formats.length === 0) return [...REVIEW_EXPORT_FORMATS];
	// D9：兼容常用别名 md → markdown。
	const aliased = formats.map(format => (format === "md" ? "markdown" : format));
	for (const format of aliased) {
		if (!REVIEW_EXPORT_FORMATS.includes(format)) {
			throw new ReviewError("INVALID_ARGUMENT", `不支持的导出格式 '${format}'，仅支持 ${REVIEW_EXPORT_FORMATS.join("/")}`);
		}
	}
	const requested = new Set(aliased);
	return REVIEW_EXPORT_FORMATS.filter(format => requested.has(format));
}

/** 合并同身份论文的书目字段：首次出现者为准，空字段由后续别名行补齐（纯函数）。 */
function mergeBibliographicFields(entry, paper) {
	const textFields = ["title", "journal", "volume", "issue", "pages", "doi", "pmid", "arxivId", "sourceUrl", "abstract"];
	for (const field of textFields) {
		if (!String(entry[field] ?? "").trim() && String(paper[field] ?? "").trim()) entry[field] = String(paper[field]).trim();
	}
	if (!(entry.authors ?? []).length && Array.isArray(paper.authors) && paper.authors.length) entry.authors = [...paper.authors];
	if ((entry.year === null || entry.year === undefined || entry.year === "") && paper.year) entry.year = paper.year;
}

/**
 * 书目去重（纯函数，AC09-01/03 核心）：按传入顺序（全文首次出现）遍历论文行，
 * 同 paperIdentityKey 只保留一条，编号 1..n；代表 paperId 取首次出现者，其余同身份 id
 * 记入 aliasPaperIds；空字段由别名行补齐。四格式共用此书目，论文集合一致。
 */
export function dedupBibliography(papers, numberOffset = 0) {
	const entries = [];
	const byIdentity = new Map();
	for (const paper of papers ?? []) {
		if (!isPlainObject(paper) || !paper.id) continue;
		const identityKey = paper.identityKey || paperIdentityKey(paper);
		let entry = byIdentity.get(identityKey);
		if (!entry) {
			entry = {
				number: entries.length + 1 + numberOffset, paperId: paper.id, aliasPaperIds: [], identityKey,
				title: "", authors: [], year: null, journal: "", volume: "", issue: "", pages: "",
				doi: "", pmid: "", arxivId: "", sourceUrl: "", abstract: ""
			};
			byIdentity.set(identityKey, entry);
			entries.push(entry);
		} else if (paper.id !== entry.paperId && !entry.aliasPaperIds.includes(paper.id)) {
			entry.aliasPaperIds.push(paper.id);
		}
		mergeBibliographicFields(entry, paper);
	}
	return entries;
}

/** 规范化已落盘书目行（补齐缺省字段，纯函数）。 */
function normalizeBibliographyEntry(entry) {
	return {
		number: entry.number ?? 0, paperId: entry.paperId ?? "",
		aliasPaperIds: Array.isArray(entry.aliasPaperIds) ? [...entry.aliasPaperIds] : [],
		identityKey: entry.identityKey ?? "", title: entry.title ?? "",
		authors: Array.isArray(entry.authors) ? [...entry.authors] : [], year: entry.year ?? null,
		journal: entry.journal ?? "", volume: entry.volume ?? "", issue: entry.issue ?? "", pages: entry.pages ?? "",
		doi: entry.doi ?? "", pmid: entry.pmid ?? "", arxivId: entry.arxivId ?? "",
		sourceUrl: entry.sourceUrl ?? "", abstract: entry.abstract ?? ""
	};
}

/** 卷期页码片段：volume(issue): pages（纯函数）。 */
function volumeIssuePages(entry) {
	const volume = String(entry.volume ?? "").trim();
	const issue = String(entry.issue ?? "").trim();
	const pages = String(entry.pages ?? "").trim();
	if (volume) return `${volume}${issue ? `(${issue})` : ""}${pages ? `: ${pages}` : ""}`;
	if (issue) return `(${issue})${pages ? `: ${pages}` : ""}`;
	return pages;
}

/**
 * 单条参考文献文本（纯函数，Markdown/DOCX 共用）：作者; 题名. 刊名, 年, 卷(期): 页.
 * doi/pmid/arxiv 标识. 链接。缺失字段诚实省略，不编造。
 */
export function formatBibliographyEntry(entry) {
	const segments = [];
	if ((entry.authors ?? []).length) segments.push(entry.authors.join("; "));
	if (String(entry.title ?? "").trim()) segments.push(String(entry.title).trim());
	const publication = [entry.journal, entry.year ? String(entry.year) : "", volumeIssuePages(entry)].filter(part => String(part ?? "").trim()).join(", ");
	if (publication) segments.push(publication);
	const identifiers = [];
	if (entry.doi) identifiers.push(`doi:${entry.doi}`);
	if (entry.pmid) identifiers.push(`pmid:${entry.pmid}`);
	if (entry.arxivId) identifiers.push(`arxiv:${entry.arxivId}`);
	if (identifiers.length) segments.push(identifiers.join(", "));
	if (String(entry.sourceUrl ?? "").trim()) segments.push(String(entry.sourceUrl).trim());
	return segments.join(". ");
}

/* ── 申请书（U08）：九段式表单渲染，kind="proposal" 分支，独立于全文整合 ─────────── */

/** 申请书表单字段标签（用户设定语言 zh/en；缺省 zh）。渲染层统一持有，避免循环引用。 */
export const PROPOSAL_LABELS = Object.freeze({
	zh: {
		documentTitle: "综述申请书",
		proposedTitle: "拟定标题",
		authors: "作者",
		affiliation: "单位",
		email: "电子邮箱",
		orcid: "ORCID",
		homepage: "研究主页",
		submissionDate: "拟投稿日期",
		importance: "一、选题为何重要（当前时机）",
		significance: "二、更广泛的意义",
		readership: "三、目标读者",
		existingReviews: "四、已有综述与差异化",
		sections: "五、详细大纲与关键文献",
		bibliography: "参考文献",
		additionalReading: "延伸阅读（方向报告有效文献，未在正文引用）",
		contentNote: "内容说明",
		keyRefs: "关键文献",
		pending: "待补充",
		authorPending: "待填写",
		doiLabel: "DOI",
		noSections: "（暂无章节，请先生成或编辑大纲）"
	},
	en: {
		documentTitle: "REVIEW PROPOSAL",
		proposedTitle: "PROPOSED TITLE",
		authors: "AUTHOR(S)",
		affiliation: "ADDRESS",
		email: "EMAIL",
		orcid: "ORCID ID",
		homepage: "RESEARCH WEBPAGE",
		submissionDate: "PROPOSED SUBMISSION DATE",
		importance: "1) Why is this topic important now?",
		significance: "2) What are the wider implications?",
		readership: "3) Which communities will this review serve?",
		existingReviews: "4) Existing reviews and room for another",
		sections: "5) Proposed sections, brief discussion and key references",
		bibliography: "References",
		additionalReading: "Additional reading (valid papers from direction reports, not cited in text)",
		contentNote: "Brief discussion",
		keyRefs: "Key references",
		pending: "to be added",
		authorPending: "to be filled",
		doiLabel: "DOI",
		noSections: "(No sections yet; generate or edit the outline first.)"
	}
});

export function proposalLabels(language) {
	return PROPOSAL_LABELS[language === "en" ? "en" : "zh"];
}

/**
 * 单条申请书参考文献文本（纯函数）：在通用书目文本基础上，对表单要求的 DOI 缺失显式
 * 标「待补充」，作者缺失标「待补充」，保证申请书诚实呈现缺口而非编造。
 * referenceStyle="vancouver"（模板驱动）时按温哥华格式省略缺失字段，不加待补充标记。
 */
export function formatProposalBibliographyEntry(entry, language = "zh", referenceStyle = null) {
	if (referenceStyle === "vancouver") return formatBibliographyEntry(entry) || String(entry.title ?? "").trim();
	const labels = proposalLabels(language);
	const base = formatBibliographyEntry(entry);
	const segments = [base || String(entry.title ?? "").trim()];
	if (!(entry.authors ?? []).length) segments.push(`${labels.authors}: ${labels.pending}`);
	if (!String(entry.doi ?? "").trim() && !String(entry.pmid ?? "").trim() && !String(entry.arxivId ?? "").trim()) {
		segments.push(`${labels.doiLabel}: ${labels.pending}`);
	}
	return segments.filter(Boolean).join(". ");
}

/** 从段落/顶层引用按首次出现收集论文 id（书目缺省回退用，纯函数）。 */
function orderedPaperIdsFrom(blocks, topRefs) {
	const ids = [];
	const seen = new Set();
	const add = id => { if (id && !seen.has(id)) { seen.add(id); ids.push(id); } };
	for (const block of blocks ?? []) for (const ref of block?.citationRefs ?? []) add(ref?.paperId);
	for (const ref of topRefs ?? []) add(ref?.paperId);
	return ids;
}

/**
 * 构建导出文档模型（纯函数，四格式共用）：只读固定版本行 revision（整合时已固化
 * blocks 的 sectionId/sectionTitle/编号、bibliography、frontMatter），不回读实时正文。
 * papers/sections 仅作书目/标题缺省回退。返回自包含 document，供各序列化器消费。
 */
export function buildExportDocument({ review, revision, papers = {}, sections = {} } = {}) {
	const blocks = Array.isArray(revision?.blocks) ? revision.blocks : [];
	const topRefs = Array.isArray(revision?.citationRefs) ? revision.citationRefs : [];
	const bibliography = (Array.isArray(revision?.bibliography) && revision.bibliography.length > 0)
		? revision.bibliography.map(normalizeBibliographyEntry)
		: dedupBibliography(orderedPaperIdsFrom(blocks, topRefs).map(id => papers?.[id] ?? { id, title: "", identityKey: `missing:${id}` }));
	const numberByPaperId = new Map();
	for (const entry of bibliography) {
		numberByPaperId.set(entry.paperId, entry.number);
		for (const alias of entry.aliasPaperIds ?? []) numberByPaperId.set(alias, entry.number);
	}
	const numberOf = ref => (Number.isFinite(ref?.number) ? ref.number : numberByPaperId.get(ref?.paperId) ?? null);

	const sectionList = [];
	const sectionById = new Map();
	const ensureSection = (sectionId, title, depth = 1, numberPath = null) => {
		let section = sectionById.get(sectionId);
		if (!section) {
			section = {
				sectionId,
				title: title || sections?.[sectionId]?.title || "正文",
				depth: Number.isInteger(depth) && depth >= 1 ? depth : 1,
				numberPath: numberPath ?? null,
				blocks: [],
				citations: [],
				hasInlineCitations: false
			};
			sectionById.set(sectionId, section);
			sectionList.push(section);
		}
		return section;
	};
	for (const block of blocks) {
		const sectionId = block.sectionId ?? "__body__";
		const section = ensureSection(sectionId, block.sectionTitle, block.sectionDepth ?? 1, block.sectionNumberPath ?? null);
		if (block.hasInlineCitations) section.hasInlineCitations = true;
		section.blocks.push({
			blockId: block.blockId ?? null,
			text: String(block.text ?? ""),
			citations: uniqueSorted((block.citationRefs ?? []).map(numberOf).filter(value => value !== null)),
			hasInlineCitations: Boolean(block.hasInlineCitations)
		});
	}
	// 章节级引用（blockId=null，整合时已附 sectionId）归入对应章节，编号去重升序。
	for (const ref of topRefs) {
		if (ref?.blockId) continue;
		const number = numberOf(ref);
		if (number === null) continue;
		const section = ensureSection(ref.sectionId ?? "__body__", sections?.[ref.sectionId]?.title);
		if (!section.citations.includes(number)) section.citations.push(number);
	}
	// 按整合时固化的章节顺序排序（缺省按段落出现顺序）。
	const orderHint = Array.isArray(revision?.sectionOrder) ? revision.sectionOrder : [];
	if (orderHint.length > 0) {
		const rank = new Map(orderHint.map((id, index) => [id, index]));
		sectionList.sort((a, b) => (rank.get(a.sectionId) ?? orderHint.length) - (rank.get(b.sectionId) ?? orderHint.length));
	}
	for (const section of sectionList) section.citations = uniqueSorted(section.citations);

	return {
		title: String(review?.title || review?.requirements?.topic || "文献综述").trim() || "文献综述",
		topic: String(review?.requirements?.topic ?? ""),
		reviewId: review?.id ?? revision?.reviewId ?? null,
		revisionId: revision?.id ?? null,
		createdAt: revision?.createdAt ?? null,
		frontMatter: isPlainObject(revision?.frontMatter) ? revision.frontMatter : null,
		sections: sectionList,
		bibliography,
		figureSlots: Array.isArray(revision?.figureSlots) ? revision.figureSlots : [],
		figureProductionList: revision?.figureProductionList ?? null,
		coverageSummary: revision?.coverageSummary ?? null,
		sectionCount: sectionList.length,
		bibliographyCount: bibliography.length,
		paperIds: bibliography.flatMap(entry => [entry.paperId, ...(entry.aliasPaperIds ?? [])]).sort((a, b) => String(a).localeCompare(String(b)))
	};
}

/**
 * Markdown 序列化（纯函数）：与整合全文 content 共用同一序列化器，保证
 * 「全文版本 content == Markdown 导出内容」逐字一致（AC09-02/03）。不含 revisionId
 * 等易变元数据（版本绑定由导出记录与产物路径承担），确保整合期与导出期产物相同。
 */
export function serializeMarkdown(document) {
	if (document?.kind === "proposal") return serializeProposalMarkdown(document);
	const lines = [`# ${document?.title || "文献综述"}`, ""];
	const frontMatter = document?.frontMatter;
	if (frontMatter?.intro?.text) lines.push("## 引言", "", String(frontMatter.intro.text), "");
	if (frontMatter?.abstract?.text) lines.push("## 摘要", "", String(frontMatter.abstract.text), "");
	lines.push("## 正文", "");
	for (const section of document?.sections ?? []) {
		const level = Math.min(6, 2 + Math.max(1, section.depth ?? 1));
		const headingText = section.numberPath && !String(section.title ?? "").startsWith(section.numberPath)
			? `${section.numberPath} ${section.title}`
			: section.title;
		lines.push(`${"#".repeat(level)} ${headingText}`, "");
		const sectionHasInline = Boolean(section.hasInlineCitations);
		for (const block of section.blocks ?? []) {
			const suffix = (!block.hasInlineCitations && (block.citations ?? []).length > 0)
				? (block.citations ?? []).map(number => `[${number}]`).join("")
				: "";
			lines.push(suffix ? `${block.text} ${suffix}` : block.text, "");
		}
		if (!sectionHasInline && (section.citations ?? []).length > 0) {
			lines.push(`本节引用：${section.citations.map(number => `[${number}]`).join("")}`, "");
		}
	}
	if (frontMatter?.conclusion?.text) lines.push("## 结论", "", String(frontMatter.conclusion.text), "");
	lines.push("## 参考文献", "");
	for (const entry of document?.bibliography ?? []) {
		lines.push(`[${entry.number}] ${formatBibliographyEntry(entry)}`, "");
	}
	return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

/**
 * 申请书 Markdown 序列化（纯函数，kind="proposal"）：九段式表单——标题、作者信息、
 * 拟投稿日期、四个论证问题、详细大纲（内容说明+关键文献编号）、统一编号参考文献。
 * 缺失作者标「待填写」、缺失 DOI 标「待补充」，绝不编造。与 DOCX 共用同一 document。
 */
export function serializeProposalMarkdown(document) {
	const labels = proposalLabels(document?.language);
	const form = document?.form ?? {};
	const lines = [`# ${document?.documentTitle || labels.documentTitle}`, ""];
	lines.push(`## ${labels.proposedTitle}`, "", document?.title || labels.authorPending, "");
	// 作者信息表（姓名/单位/邮箱/ORCID/主页）；无作者诚实标待填写。
	lines.push(`## ${labels.authors}`, "");
	if ((form.authors ?? []).length > 0) {
		for (const author of form.authors) {
			const parts = [
				author.name || labels.authorPending,
				`${labels.affiliation}: ${author.affiliation || labels.pending}`,
				`${labels.email}: ${author.email || labels.pending}`,
				`${labels.orcid}: ${author.orcid || labels.pending}`,
				`${labels.homepage}: ${author.homepage || labels.pending}`
			];
			lines.push(`- ${parts.join(" | ")}`);
		}
	} else {
		lines.push(labels.authorPending);
	}
	lines.push("");
	lines.push(`## ${labels.submissionDate}`, "", form.submissionDate || labels.pending, "");
	const question = (heading, text, citations) => {
		lines.push(`## ${heading}`, "", text || labels.pending);
		if ((citations ?? []).length > 0) lines.push("", `${labels.keyRefs}: ${citations.map(number => `[${number}]`).join("")}`);
		lines.push("");
	};
	question(labels.importance, form.importance);
	question(labels.significance, form.significance);
	question(labels.readership, form.readership);
	question(labels.existingReviews, form.existingReviews, form.existingReviewCitations);
	lines.push(`## ${labels.sections}`, "");
	if ((document?.sections ?? []).length === 0) {
		lines.push(labels.noSections, "");
	} else {
		for (const section of document.sections) {
			// 模板驱动：十进制编号前缀 + 层级标题（最多三级）；无模板保持原有三级标题。
			const headingLevel = Math.min(section.depth ?? 1, 3);
			const title = `${section.numberPath ? `${section.numberPath} ` : ""}${section.title || labels.pending}`;
			lines.push(`${"#".repeat(headingLevel)} ${title}`, "");
			if (section.contentNote) lines.push(`${labels.contentNote}: ${section.contentNote}`, "");
			if ((section.citations ?? []).length > 0) lines.push(`${labels.keyRefs}: ${section.citations.map(number => `[${number}]`).join("")}`, "");
		}
	}
	const referenceStyle = document?.template?.referenceStyle ?? null;
	lines.push(`## ${labels.bibliography}`, "");
	for (const entry of document?.bibliography ?? []) {
		lines.push(`[${entry.number}] ${formatProposalBibliographyEntry(entry, document?.language, referenceStyle)}`, "");
	}
	if ((document?.additionalReading ?? []).length > 0) {
		lines.push(`## ${labels.additionalReading}`, "");
		for (const entry of document.additionalReading) {
			lines.push(`[${entry.number}] ${formatProposalBibliographyEntry(entry, document?.language, referenceStyle)}`, "");
		}
	}
	return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

/**
 * RIS 序列化（纯函数）：沿用本仓库 taskRis 标签约定（TY/AU/TI/PY/DO/JO/VL/IS/SP/EP/AB/UR/ER），
 * 每条参考文献一个记录，记录间空行。论文集合与 Markdown/DOCX 书目一致（AC09-03）。
 */
export function serializeRis(document) {
	const lines = [];
	for (const entry of document?.bibliography ?? []) {
		lines.push("TY  - JOUR");
		for (const author of entry.authors ?? []) lines.push(`AU  - ${author}`);
		if (entry.title) lines.push(`TI  - ${entry.title}`);
		if (entry.year) lines.push(`PY  - ${entry.year}`);
		if (entry.doi) lines.push(`DO  - ${entry.doi}`);
		if (entry.journal) lines.push(`JO  - ${entry.journal}`);
		if (entry.volume) lines.push(`VL  - ${entry.volume}`);
		if (entry.issue) lines.push(`IS  - ${entry.issue}`);
		if (entry.pages) {
			const [startPage, endPage] = String(entry.pages).split(/[-–]/, 2);
			if (startPage) lines.push(`SP  - ${startPage}`);
			if (endPage) lines.push(`EP  - ${endPage}`);
		}
		if (entry.abstract) lines.push(`AB  - ${entry.abstract}`);
		if (entry.sourceUrl) lines.push(`UR  - ${entry.sourceUrl}`);
		lines.push("ER  -", "");
	}
	return lines.join("\n");
}

/**
 * BibTeX 稳定键（纯函数）：第一作者姓 + 年份 + 题名首个显著词，小写字母数字；
 * 冲突追加序号。同一版本重试键不变（仅依赖书目数据与顺序）。
 */
export function bibtexKey(entry, usedKeys = new Set()) {
	const firstAuthor = String((entry.authors ?? [])[0] ?? "");
	const surname = firstAuthor.split(",")[0].trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "anon";
	const year = entry.year ? String(entry.year).replace(/[^0-9]/g, "") : "";
	const titleWord = String(entry.title ?? "").toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2)[0] ?? "";
	const base = `${surname}${year}${titleWord}`;
	let key = base;
	let suffix = 2;
	while (usedKeys.has(key)) { key = `${base}${suffix}`; suffix += 1; }
	usedKeys.add(key);
	return key;
}

/** BibTeX 序列化（纯函数）：@article 条目，字段值花括号包裹并转义；头部注释绑定 revisionId。 */
export function serializeBibtex(document) {
	const lines = [];
	if (document?.revisionId) lines.push(`% iBM Lab 文献综述导出 · 固定全文版本 ${document.revisionId}`);
	lines.push(`% 参考文献 ${document?.bibliographyCount ?? (document?.bibliography ?? []).length} 条（按全文首次出现顺序编号）`, "");
	const usedKeys = new Set();
	for (const entry of document?.bibliography ?? []) {
		const key = bibtexKey(entry, usedKeys);
		lines.push(`@article{${key},`);
		const fields = [];
		if ((entry.authors ?? []).length) fields.push(["author", entry.authors.join(" and ")]);
		if (entry.title) fields.push(["title", entry.title]);
		if (entry.journal) fields.push(["journal", entry.journal]);
		if (entry.year) fields.push(["year", String(entry.year)]);
		if (entry.volume) fields.push(["volume", String(entry.volume)]);
		if (entry.issue) fields.push(["number", String(entry.issue)]);
		if (entry.pages) fields.push(["pages", String(entry.pages)]);
		if (entry.doi) fields.push(["doi", entry.doi]);
		if (entry.sourceUrl) fields.push(["url", entry.sourceUrl]);
		if (entry.abstract) fields.push(["abstract", entry.abstract]);
		fields.forEach(([name, value], index) => {
			lines.push(`  ${name} = {${escapeBibtex(value)}}${index < fields.length - 1 ? "," : ""}`);
		});
		lines.push("}", "");
	}
	return lines.join("\n");
}

/* ── DOCX：手写真实 OOXML（jszip 打包，无新增依赖） ─────────────────────────── */

function docxRun(text, options = {}) {
	let rpr = "";
	if (options.bold) rpr += "<w:b/>";
	if (options.italic) rpr += "<w:i/>";
	if (options.color) rpr += `<w:color w:val="${options.color}"/>`;
	if (options.underline) rpr += '<w:u w:val="single"/>';
	if (options.superscript) rpr += '<w:vertAlign w:val="superscript"/>';
	rpr = rpr ? `<w:rPr>${rpr}</w:rPr>` : "";
	return `<w:r>${rpr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

/** 行内 Markdown → OOXML run 序列（支持 **加粗**、*斜体*、`代码`、上标引用 [n]/[n-m]）。 */
function docxInlineRuns(text) {
	const src = String(text ?? "");
	const tokenRe = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\n]+\*)|(\[\d+(?:\s*[,，\-–]\s*\d+)*\])/g;
	let xml = "";
	let last = 0;
	let match;
	while ((match = tokenRe.exec(src)) !== null) {
		if (match.index > last) xml += docxRun(src.slice(last, match.index));
		const tok = match[0];
		if (tok.startsWith("`")) xml += docxRun(tok.slice(1, -1), { color: "334155" });
		else if (tok.startsWith("**") || tok.startsWith("__")) xml += docxRun(tok.slice(2, -2), { bold: true });
		else if (tok.startsWith("*")) xml += docxRun(tok.slice(1, -1), { italic: true });
		else xml += docxRun(tok, { superscript: true });
		last = match.index + tok.length;
	}
	if (last < src.length) xml += docxRun(src.slice(last));
	return xml || docxRun("");
}

/** 渲染 figure-slot 图占位卡片（带边框与浅灰底纹的单格 OOXML 表格）。 */
function docxFigureSlotCard(body) {
	const slot = parseFigureSlotBody(body);
	const isAdapted = slot.kind === "adapted_original";
	const badge = isAdapted ? "【图占位 · 原文图复用/拼图】" : "【图占位 · 原创图设想】";
	const accent = isAdapted ? "0F766E" : "3730A3";
	const label = slot.number ? `Figure ${slot.number}` : (slot.id || "Figure");
	const paras = [
		docxParagraph(`${docxRun(`${badge} ${label}`, { bold: true, color: accent })}${slot.title ? docxRun(`  ${slot.title}`, { bold: true }) : ""}`)
	];
	if (slot.layout) paras.push(docxParagraph(`${docxRun("建议版式：", { bold: true })}${docxInlineRuns(slot.layout)}`));
	if (Array.isArray(slot.panels) && slot.panels.length > 0) {
		for (const panel of slot.panels) {
			const src = [panel.sourcePaperId ? `[@${panel.sourcePaperId}]` : "", panel.sourceFigure || ""].filter(Boolean).join(" ");
			paras.push(docxParagraph(`${docxRun(`${panel.label || "•"} `, { bold: true })}${docxInlineRuns(`${panel.content || ""}${src ? `（来源：${src}）` : ""}`)}`));
		}
	}
	if (Array.isArray(slot.elements) && slot.elements.length > 0) {
		paras.push(docxParagraph(`${docxRun("构图要素：", { bold: true })}${docxInlineRuns(slot.elements.join("；"))}`));
	}
	if (slot.designNotes) paras.push(docxParagraph(`${docxRun("设计说明：", { bold: true })}${docxInlineRuns(slot.designNotes)}`));
	if (slot.caption) paras.push(docxParagraph(`${docxRun("拟定图注：", { bold: true })}${docxInlineRuns(slot.caption)}`));
	return `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:color="${accent}"/><w:left w:val="single" w:sz="18" w:color="${accent}"/><w:bottom w:val="single" w:sz="6" w:color="${accent}"/><w:right w:val="single" w:sz="6" w:color="${accent}"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="9000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/><w:tcMar><w:top w:w="120" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="180" w:type="dxa"/></w:tcMar></w:tcPr>${paras.join("")}</w:tc></w:tr></w:tbl><w:p/>`;
}

/** 解析章节 Markdown 文本为真实 OOXML 段落/标题/列表/表格/图占位卡片。 */
function docxMarkdownBlocks(markdown, baseDepth = 1, journal = false) {
	const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
	const parts = [];
	const flushTable = tableLines => {
		const parseRow = line => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(cell => cell.trim());
		if (tableLines.length < 2) {
			for (const line of tableLines) parts.push(docxParagraph(docxInlineRuns(line)));
			return;
		}
		const headers = parseRow(tableLines[0]);
		const bodyRows = tableLines.slice(2).map(row => {
			const cells = parseRow(row);
			while (cells.length < headers.length) cells.push("");
			return cells.slice(0, headers.length).map(text => docxInlineRuns(text));
		});
		parts.push(docxTable(headers, bodyRows, journal));
	};
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i];
		const fence = /^\s*```(.*)$/.exec(line);
		if (fence) {
			const lang = fence[1].trim();
			const buf = [];
			i += 1;
			while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { buf.push(lines[i]); i += 1; }
			if (lang === "figure-slot" && journal) {
				const slot = parseFigureSlotBody(buf.join("\n"));
				const text = slot.caption || slot.title || "";
				const caption = slot.number ? "Fig. " + slot.number + " " + text
					.replace(/^Figure\s+\d+(?:[.-]\d+)*\.?\s*/i,"")
					.replace(/^图\s*\d+(?:[.-][\dxX]+)*[.：:\s]*/,"") : text;
				if (caption) parts.push(docxParagraph(docxInlineRuns(caption),"Caption"));
			} else if (lang === "figure-slot") parts.push(docxFigureSlotCard(buf.join("\n")));
			else parts.push(docxParagraph(docxRun(buf.join("\n"), { color: "334155" })));
			continue;
		}
		if (!line.trim()) continue;
		const heading = /^(#{1,6})\s+(.*)$/.exec(line);
		if (heading) {
			const level = Math.min(journal ? 3 : 4, Math.max(2, baseDepth + heading[1].length));
			parts.push(docxParagraph(docxInlineRuns(heading[2].trim()), `Heading${level}`));
			continue;
		}
		if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/.test(lines[i + 1])) {
			const tableLines = [line, lines[i + 1]];
			i += 2;
			while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { tableLines.push(lines[i]); i += 1; }
			i -= 1;
			flushTable(tableLines);
			continue;
		}
		const listItem = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(line);
		if (listItem) {
			const prefix = listItem[2] ? `${listItem[2]}. ` : "• ";
			parts.push(docxParagraph(`${docxRun(prefix)}${docxInlineRuns(listItem[3])}`));
			continue;
		}
		const quote = /^\s*>\s?(.*)$/.exec(line);
		if (quote) {
			parts.push(docxParagraph(docxInlineRuns(quote[1])));
			continue;
		}
		parts.push(docxParagraph(docxInlineRuns(line.trim()),journal ? "Body" : undefined));
	}
	return parts.join("");
}

/** 多行文本 → run 序列（换行用 w:br，中文 UTF-8 逐字保留）。 */
function docxTextRuns(text) {
	return String(text ?? "").split("\n").map((part, index) => `${index > 0 ? "<w:r><w:br/></w:r>" : ""}${docxRun(part)}`).join("");
}

function docxParagraph(content, style) {
	const ppr = style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : "";
	return `<w:p>${ppr}${content}</w:p>`;
}

function docxTable(headerCells, rows, repeatHeader = false) {
	const cols = Math.max(1, headerCells.length);
	const width = Math.max(1, Math.floor(9000 / cols));
	const cell = (content, header) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr><w:p>${header ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : ""}${content}</w:p></w:tc>`;
	let table = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblLook w:val="04A0" w:firstRow="1" w:firstColumn="0" w:lastRow="0" w:lastColumn="0"/></w:tblPr><w:tblGrid>${headerCells.map(() => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>`;
	table += `<w:tr>${repeatHeader ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${headerCells.map(text => cell(docxRun(text, { bold: true }), true)).join("")}</w:tr>`;
	for (const row of rows) table += `<w:tr>${row.map(content => cell(content, false)).join("")}</w:tr>`;
	return `${table}</w:tbl><w:p/>`;
}

/** 参考文献单元格：文本（不含链接）+ 可点击超链接（doi/url），收集外部 rel。 */
function bibliographyRuns(entry, relFor) {
	let xml = docxRun(formatBibliographyEntry({ ...entry, sourceUrl: "" }));
	const url = String(entry.sourceUrl ?? "").trim() || (entry.doi ? `https://doi.org/${entry.doi}` : "");
	if (url) xml += `<w:hyperlink r:id="${relFor(url)}" w:history="1">${docxRun(url, { color: "0563C1", underline: true })}</w:hyperlink>`;
	return xml;
}

function journalReference(entry, relFor, aim) {
	if (!aim) return bibliographyRuns(entry, relFor);
	const names = (entry.authors ?? []).map(name => {
		const [surname, given] = name.split(", ");
		return given ? given.split(/\s+/).map(x => Array.from(x)[0] + ".").join("") + " " + surname : name;
	});
	const publication = [entry.journal, entry.volume, entry.year && "(" + entry.year + ")", entry.pages].filter(Boolean).join(" ");
	const url = entry.doi ? "https://doi.org/" + entry.doi : entry.sourceUrl;
	const link = /^https?:\/\//i.test(url) ? '<w:hyperlink r:id="' + relFor(url) + '">' + docxRun(url) + '</w:hyperlink>' : "";
	return docxRun([names.join(", "),entry.title,publication].filter(Boolean).join(", ") + ". ") + link;
}

function journalBody(document, relFor, template) {
	const parts = [docxParagraph(docxRun(document.title), "Title")];
	const front = document.frontMatter;
	const english = template.aim || !/[\u4e00-\u9fff]/.test(document.title);
	if (front?.abstract?.text) parts.push(docxParagraph(docxRun(english ? "Abstract: " : "摘要：", {bold:true}) + docxTextRuns(front.abstract.text), "Abstract"));
	const extra = (title,text) => {
		if (text) parts.push(docxParagraph(docxRun(title), "Heading1"),docxParagraph(docxTextRuns(text),"Body"));
	};
	extra(english ? "Introduction" : "引言", front?.intro?.text);
	for (const section of document.sections) {
		const depth = Math.max(1, Math.min(3,section.depth ?? 1));
		const title = section.numberPath && !section.title.startsWith(section.numberPath) ? section.numberPath + " " + section.title : section.title;
		parts.push(docxParagraph(docxRun(title),"Heading" + depth));
		for (const block of section.blocks) {
			const suffix = block.hasInlineCitations ? "" : (block.citations ?? []).map(n=>"[" + n + "]").join("");
			parts.push(docxMarkdownBlocks(block.text, depth, true));
			if (suffix) parts.push(docxParagraph(docxInlineRuns(suffix),"Body"));
		}
		if (!section.hasInlineCitations && section.citations?.length) {
			const citations = section.citations.map(n => "[" + n + "]").join("");
			parts.push(docxParagraph(docxInlineRuns(citations), "Body"));
		}
	}
	extra(english ? "Conclusions" : "结论",front?.conclusion?.text);
	if (document.bibliography.length) parts.push(docxParagraph(docxRun(english ? "References" : "参考文献"),"Heading1"));
	for (const entry of document.bibliography) {
		parts.push(docxParagraph(docxRun("[" + entry.number + "] ") + journalReference(entry,relFor,template.aim),"Reference"));
	}
	const xml = parts.join("");
	return template.aim ? xml.replaceAll('<w:vertAlign w:val="superscript"/>',"") : xml;
}

function docxBody(document, relFor) {
	if (document?.kind === "proposal") return proposalDocxBody(document, relFor);
	const parts = [];
	parts.push(docxParagraph(docxRun(document.title || "文献综述"), "Title"));
	// 导出信息表（固定版本元数据，便于 Word 打开核对版本/章节/书目数）。
	parts.push(docxTable(["项目", "内容"], [
		[docxRun("全文版本"), docxRun(document.revisionId ?? "")],
		[docxRun("整合章节数"), docxRun(String(document.sectionCount ?? 0))],
		[docxRun("参考文献数"), docxRun(String(document.bibliographyCount ?? 0))]
	]));
	const frontMatter = document.frontMatter;
	if (frontMatter?.intro?.text) {
		parts.push(docxParagraph(docxRun("引言"), "Heading1"));
		parts.push(docxParagraph(docxTextRuns(frontMatter.intro.text)));
	}
	if (frontMatter?.abstract?.text) {
		parts.push(docxParagraph(docxRun("摘要"), "Heading1"));
		parts.push(docxParagraph(docxTextRuns(frontMatter.abstract.text)));
	}
	parts.push(docxParagraph(docxRun("正文"), "Heading1"));
	for (const section of document.sections ?? []) {
		const headingStyle = `Heading${Math.min(4, Math.max(2, (section.depth ?? 1) + 1))}`;
		const titleText = section.numberPath && !String(section.title ?? "").startsWith(section.numberPath)
			? `${section.numberPath} ${section.title}`
			: section.title;
		parts.push(docxParagraph(docxRun(titleText), headingStyle));
		for (const block of section.blocks ?? []) {
			parts.push(docxMarkdownBlocks(block.text, (section.depth ?? 1) + 1));
			if (!block.hasInlineCitations && (block.citations ?? []).length > 0) {
				const citations = (block.citations ?? []).map(number => docxRun(`[${number}]`, { superscript: true })).join("");
				parts.push(docxParagraph(citations));
			}
		}
		if (!section.hasInlineCitations && (section.citations ?? []).length > 0) {
			parts.push(docxParagraph(docxRun(`本节引用：${section.citations.map(number => `[${number}]`).join("")}`)));
		}
	}
	if (frontMatter?.conclusion?.text) {
		parts.push(docxParagraph(docxRun("结论"), "Heading1"));
		parts.push(docxParagraph(docxTextRuns(frontMatter.conclusion.text)));
	}
	parts.push(docxParagraph(docxRun("参考文献"), "Heading1"));
	const referenceRows = (document.bibliography ?? []).map(entry => [docxRun(`[${entry.number}]`), bibliographyRuns(entry, relFor)]);
	parts.push(docxTable(["编号", "参考文献"], referenceRows));
	return parts.join("");
}

/** 申请书参考文献单元格：文本（含待补充标记，不含链接）+ 可点击超链接（doi/url）。 */
function proposalBibliographyRuns(entry, relFor, language, referenceStyle = null) {
	let xml = docxRun(formatProposalBibliographyEntry({ ...entry, sourceUrl: "" }, language, referenceStyle));
	const url = String(entry.sourceUrl ?? "").trim() || (entry.doi ? `https://doi.org/${entry.doi}` : "");
	if (url) xml += `<w:hyperlink r:id="${relFor(url)}" w:history="1">${docxRun(url, { color: "0563C1", underline: true })}</w:hyperlink>`;
	return xml;
}

/**
 * 申请书 DOCX 正文（纯函数，kind="proposal"）：九段式表单，复用全文 DOCX 的 OOXML 部件
 * （Title/Heading1/2、TableGrid、超链接 rels、宋体 eastAsia）。作者信息表、四个论证问题、
 * 详细大纲（内容说明+关键文献上标编号）、统一编号参考文献表（缺失 DOI/作者标待补充）。
 */
function proposalDocxBody(document, relFor) {
	const labels = proposalLabels(document?.language);
	const form = document?.form ?? {};
	const template = document?.template ?? null;
	const referenceStyle = template?.referenceStyle ?? null;
	// 引文版式：缺省与 superscript 模板用上标 [n]；inline 模板用行内 [n]。
	const citationRun = number => docxRun(`[${number}]`, { superscript: template?.citation?.style !== "inline" });
	const parts = [];
	parts.push(docxParagraph(docxRun(document.documentTitle || labels.documentTitle), "Title"));
	// 拟定标题。
	parts.push(docxParagraph(docxRun(labels.proposedTitle), "Heading1"));
	parts.push(docxParagraph(docxTextRuns(document.title || labels.authorPending)));
	// 作者信息表（姓名/单位/邮箱/ORCID/主页）；无作者诚实标待填写。
	parts.push(docxParagraph(docxRun(labels.authors), "Heading1"));
	if ((form.authors ?? []).length > 0) {
		const authorRows = form.authors.map(author => [
			docxRun(author.name || labels.authorPending),
			docxRun(author.affiliation || labels.pending),
			docxRun(author.email || labels.pending),
			docxRun(author.orcid || labels.pending),
			docxRun(author.homepage || labels.pending)
		]);
		parts.push(docxTable([labels.authors, labels.affiliation, labels.email, labels.orcid, labels.homepage], authorRows));
	} else {
		parts.push(docxParagraph(docxRun(labels.authorPending)));
	}
	// 拟投稿日期。
	parts.push(docxParagraph(docxRun(labels.submissionDate), "Heading1"));
	parts.push(docxParagraph(docxTextRuns(form.submissionDate || labels.pending)));
	// 四个论证问题。
	const question = (heading, text, citations) => {
		parts.push(docxParagraph(docxRun(heading), "Heading1"));
		parts.push(docxParagraph(docxTextRuns(text || labels.pending)));
		if ((citations ?? []).length > 0) {
			parts.push(docxParagraph(`${docxRun(`${labels.keyRefs}: `)}${citations.map(citationRun).join("")}`));
		}
	};
	question(labels.importance, form.importance);
	question(labels.significance, form.significance);
	question(labels.readership, form.readership);
	question(labels.existingReviews, form.existingReviews, form.existingReviewCitations);
	// 详细大纲：每章标题 + 内容说明 + 关键文献编号。
	parts.push(docxParagraph(docxRun(labels.sections), "Heading1"));
	if ((document.sections ?? []).length === 0) {
		parts.push(docxParagraph(docxRun(labels.noSections)));
	} else {
		for (const section of document.sections) {
			// 大纲层级独立于十进制编号。
			const headingStyle = `Heading${Math.min(section.depth ?? 1, 3)}`;
			const title = `${section.numberPath ? `${section.numberPath} ` : ""}${section.title || labels.pending}`;
			parts.push(docxParagraph(docxRun(title), headingStyle));
			if (section.contentNote) parts.push(docxParagraph(`${docxRun(`${labels.contentNote}: `, { bold: true })}${docxTextRuns(section.contentNote)}`));
			if ((section.citations ?? []).length > 0) {
				parts.push(docxParagraph(`${docxRun(`${labels.keyRefs}: `)}${section.citations.map(citationRun).join("")}`));
			}
		}
	}
	// 统一编号参考文献表（题名+DOI，缺失标待补充；vancouver 模板省略缺失字段）。
	parts.push(docxParagraph(docxRun(labels.bibliography), "Heading1"));
	const referenceRows = (document.bibliography ?? []).map(entry => [docxRun(`[${entry.number}]`), proposalBibliographyRuns(entry, relFor, document?.language, referenceStyle)]);
	parts.push(docxTable(["编号", labels.bibliography], referenceRows));
	// 延伸阅读（显式列表）：方向报告有效但未被正文引用的文献，编号接续主书目。
	if ((document.additionalReading ?? []).length > 0) {
		parts.push(docxParagraph(docxRun(labels.additionalReading), "Heading1"));
		const additionalRows = document.additionalReading.map(entry => [docxRun(`[${entry.number}]`), proposalBibliographyRuns(entry, relFor, document?.language, referenceStyle)]);
		parts.push(docxTable(["编号", labels.additionalReading], additionalRows));
	}
	return parts.join("");
}

function contentTypesXml() {
	return `${XML_DECL}
<Types xmlns="${CT_NS}">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;
}

function rootRelsXml() {
	return `${XML_DECL}
<Relationships xmlns="${PKG_REL_NS}">
<Relationship Id="rId1" Type="${R_NS}/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;
}

function docRelsXml(hyperlinks) {
	const entries = [`<Relationship Id="rId1" Type="${R_NS}/styles" Target="styles.xml"/>`];
	hyperlinks.forEach((url, index) => {
		entries.push(`<Relationship Id="rId${index + 2}" Type="${R_NS}/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`);
	});
	return `${XML_DECL}
<Relationships xmlns="${PKG_REL_NS}">
${entries.join("\n")}
</Relationships>`;
}

function stylesXml() {
	const heading = (level, size, before) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="120"/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
	const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map(side => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join("");
	return `${XML_DECL}
<w:styles xmlns:w="${W_NS}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style>
${heading(1, 32, 360)}${heading(2, 28, 280)}${heading(3, 24, 220)}${heading(4, 22, 180)}
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="Normal"/><w:tblPr><w:tblBorders>${borders}</w:tblBorders></w:tblPr></w:style>
</w:styles>`;
}

function corePropsXml(document) {
	const stamp = document.createdAt || FALLBACK_ZIP_DATE;
	const isProposal = document.kind === "proposal";
	const description = isProposal
		? `iBM Lab 综述申请书导出（申请书 ${document.proposalId ?? ""}）`
		: `iBM Lab 文献综述全文导出（固定版本 ${document.revisionId ?? ""}）`;
	return `${XML_DECL}
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${escapeXml(document.title || "文献综述")}</dc:title>
<dc:creator>iBM Lab</dc:creator>
<dc:description>${escapeXml(description)}</dc:description>
<cp:lastModifiedBy>iBM Lab</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">${escapeXml(stamp)}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${escapeXml(stamp)}</dcterms:modified>
</cp:coreProperties>`;
}

/**
 * 生成 DOCX 各 OOXML 部件（纯函数）：返回 {部件名: XML}。超链接按首次出现顺序分配
 * 稳定 rId（rId1=styles，rId2..=hyperlink），document.xml.rels 与正文 w:hyperlink 一致。
 */
export function docxPackageParts(document, template) {
	const hyperlinks = [];
	const relFor = url => {
		let index = hyperlinks.indexOf(url);
		if (index === -1) { hyperlinks.push(url); index = hyperlinks.length - 1; }
		return `rId${index + 2}`;
	};
	const body = template ? journalBody(document, relFor, template) : docxBody(document, relFor);
	const sectPr = template?.page ? "<w:sectPr>" + template.page + "</w:sectPr>" : '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1417" w:bottom="1134" w:left="1417" w:header="397" w:footer="397" w:gutter="0"/></w:sectPr>';
	return {
		"[Content_Types].xml": contentTypesXml(),
		"_rels/.rels": rootRelsXml(),
		"word/document.xml": `${XML_DECL}\n<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>${body}${sectPr}</w:body></w:document>`,
		"word/_rels/document.xml.rels": docRelsXml(hyperlinks),
		"word/styles.xml": template ? stylesXml().replace(/<w:style w:type="paragraph" w:styleId="Title">[\s\S]*?(?=<w:style w:type="table")/, () => template.styles) : stylesXml(),
		"docProps/core.xml": corePropsXml(document)
	};
}

/**
 * DOCX 序列化（jszip 打包真实 OOXML）：zip 条目时间戳绑定 revision.createdAt，
 * 同一固定版本重试产出逐字节一致（contentHash 稳定，AC09-04 重试不漂移）。
 */
export async function serializeDocx(document, template) {
	const parts = docxPackageParts(document, template);
	const zip = new JSZip();
	const date = document?.createdAt ? new Date(document.createdAt) : new Date(FALLBACK_ZIP_DATE);
	for (const [name, xml] of Object.entries(parts)) zip.file(name, xml, { date });
	return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

/** 全文版本行排序：createdAt 降序 → revision 降序 → id 降序（git 模型无状态机）。 */
function latestFullTextRevision(raw, reviewId) {
	const rows = Object.values(raw?.revisions ?? {})
		.filter(row => row.reviewId === reviewId && row.sectionId === null);
	rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id));
	return rows[0] ?? null;
}

function sha256(data) {
	return createHash("sha256").update(data).digest("hex");
}

export const reviewExportMethods = {
	/**
	 * 导出固定全文版本（M09-04/05，主智能体工具 lab_review_export）：
	 * revisionId 缺省取最新全文 active 版本（无 → INVALID_ARGUMENT 请先整合全文）；
	 * ghost/他综述 → NOT_FOUND；章节版本（sectionId≠null）→ INVALID_ARGUMENT。
	 * 一次 snapshot 绑定版本，四格式共用同一 document；每格式 pending → 事务外序列化/
	 * 原子写/哈希 → finalize + export.finished；失败隔离，重试不触发检索/精读/子智能体。
	 */
	async reviewExport({ projectId, reviewId, revisionId, formats, journalTemplate, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const requestedFormats = normalizeExportFormats(formats);
		// 一次 snapshot 取定固定版本：此后序列化只用该行捕获内容，绝不回读实时正文。
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		let revision;
		if (revisionId !== undefined && revisionId !== null) {
			requireId(revisionId, "正文版本编号 revisionId");
			revision = raw.revisions?.[revisionId];
			if (!revision || revision.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `全文版本 '${revisionId}' 不存在`);
			if (revision.sectionId !== null) throw new ReviewError("INVALID_ARGUMENT", "只能导出全文整合版本（sectionId=null），请先整合全文或选择全文版本");
		} else {
			revision = latestFullTextRevision(raw, reviewId);
			if (!revision) throw new ReviewError("INVALID_ARGUMENT", "尚无全文整合版本，请先整合全文（review_integrate）再导出");
		}
		const document = buildExportDocument({ review: raw.reviews[reviewId], revision, papers: raw.papers ?? {}, sections: raw.sections ?? {} });
		// 文件 I/O 在事务外：确保工作区与导出目录。
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const directory = join(workspace.path, EXPORT_DIRECTORY, reviewId, revision.id);

		// 事务内一次性建立各格式 pending 记录（expectRevision 只校验一次）。
		const records = await this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			expectRevision(diskReview, expectedRevision, "综述任务");
			const created = requestedFormats.map(format => {
				const record = createReviewExport(projectId, { reviewId, revisionId: revision.id, format, status: "pending" });
				disk.exports[record.id] = record;
				return record;
			});
			bumpRevision(diskReview);
			return created;
		});

		const results = [];
		for (const record of records) {
			// 失败隔离：单格式异常只标记该记录 failed，其余格式继续。
			try {
				const data = await this._reviewRenderExport(record.format, document, journalTemplate);
				const written = await this._reviewWriteExportFile({ directory, exportId: record.id, format: record.format, data });
				const finalized = await this.reviewStore().mutate(projectId, disk => {
					const diskReview = this.requireReview(disk, reviewId);
					const row = disk.exports[record.id];
					row.status = "succeeded";
					row.filePath = written.filePath;
					row.contentHash = written.contentHash;
					row.error = null;
					bumpRevision(row);
					bumpRevision(diskReview);
					this.emitReviewEvent(disk, reviewId, "export.finished", {
						entityId: row.id, revision: row.revision,
						payload: { exportId: row.id, format: row.format, revisionId: revision.id, status: "succeeded", contentHash: written.contentHash }
					});
					return { exportId: row.id, format: row.format, revisionId: revision.id, status: row.status, filePath: row.filePath, contentHash: row.contentHash, bytes: written.bytes, error: null, revision: diskReview.revision };
				});
				results.push(finalized);
			} catch (error) {
				const code = error?.code && typeof error.code === "string" ? error.code : "DEPENDENCY_UNAVAILABLE";
				const message = error?.message ?? String(error);
				const finalized = await this.reviewStore().mutate(projectId, disk => {
					const diskReview = this.requireReview(disk, reviewId);
					const row = disk.exports[record.id];
					row.status = "failed";
					row.error = { code, message };
					bumpRevision(row);
					bumpRevision(diskReview);
					this.emitReviewEvent(disk, reviewId, "export.finished", {
						entityId: row.id, revision: row.revision,
						payload: { exportId: row.id, format: row.format, revisionId: revision.id, status: "failed", contentHash: null }
					});
					return { exportId: row.id, format: row.format, revisionId: revision.id, status: row.status, filePath: null, contentHash: null, bytes: null, error: row.error, revision: diskReview.revision };
				});
				results.push(finalized);
			}
		}
		// 独立伴随报告（best-effort，不污染投稿正文）：覆盖率浓缩账本 + 插图筹备清单。
		const companionFiles = [];
		try {
			if (document.coverageSummary) {
				const ledgerPath = join(directory, "coverage-ledger.md");
				await atomicWrite(ledgerPath, Buffer.from(renderCoverageLedgerMarkdown(document.coverageSummary, document.title), "utf8"));
				companionFiles.push({ kind: "coverage-ledger", filePath: ledgerPath });
			}
			if (document.figureProductionList) {
				const figPath = join(directory, "figure-production-list.md");
				await atomicWrite(figPath, Buffer.from(renderFigureProductionMarkdown(document.figureProductionList, document.title), "utf8"));
				companionFiles.push({ kind: "figure-production-list", filePath: figPath });
			}
		} catch (error) {
			this.ctx?.logger?.warn?.(`综述伴随报告写入失败 ${revision.id}: ${error?.message ?? error}`);
		}
		return {
			reviewId, revisionId: revision.id, directory,
			companionFiles,
			exports: results,
			succeeded: results.filter(row => row.status === "succeeded").map(row => row.format),
			failed: results.filter(row => row.status === "failed").map(row => row.format),
			revision: results.at(-1)?.revision ?? raw.reviews[reviewId].revision
		};
	},

	/**
	 * 读取导出历史（M09-04，只读）：按 revisionId/format/status 过滤，createdAt 降序、id 稳定。
	 * 非法 format/status → INVALID_ARGUMENT；ghost/他综述 revisionId → NOT_FOUND。绝不写盘。
	 */
	async reviewListExports({ projectId, reviewId, revisionId, format, status } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (format !== undefined && format !== null && !REVIEW_EXPORT_FORMATS.includes(format)) {
			throw new ReviewError("INVALID_ARGUMENT", `不支持的导出格式 '${format}'，仅支持 ${REVIEW_EXPORT_FORMATS.join("/")}`);
		}
		if (status !== undefined && status !== null && !REVIEW_EXPORT_STATUSES.includes(status)) {
			throw new ReviewError("INVALID_ARGUMENT", "status 仅支持 pending/succeeded/failed");
		}
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (revisionId !== undefined && revisionId !== null) {
			const revision = raw.revisions?.[revisionId];
			if (!revision || revision.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `全文版本 '${revisionId}' 不存在`);
		}
		let rows = Object.values(raw.exports ?? {}).filter(row => row.reviewId === reviewId);
		if (revisionId != null) rows = rows.filter(row => row.revisionId === revisionId);
		if (format != null) rows = rows.filter(row => row.format === format);
		if (status != null) rows = rows.filter(row => row.status === status);
		rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
		return { reviewId, exports: rows, total: rows.length };
	},

	/**
	 * 下载导出产物（M09-04，只读）：返回 base64 与哈希，绝不重新生成。
	 * ghost/他综述 → NOT_FOUND；未成功/无路径 → DEPENDENCY_UNAVAILABLE；文件缺失 → NOT_FOUND；
	 * 读回哈希与记录不符 → DEPENDENCY_UNAVAILABLE（诚实报错，不伪造内容）。
	 */
	async reviewDownloadExport({ projectId, reviewId, exportId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(exportId, "导出记录编号 exportId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		const row = raw.exports?.[exportId];
		if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `导出记录 '${exportId}' 不存在`);
		if (row.status !== "succeeded" || !row.filePath) {
			throw new ReviewError("DEPENDENCY_UNAVAILABLE", "导出尚未成功，无可下载文件，请先重试导出");
		}
		let data;
		try {
			data = await readFile(row.filePath);
		} catch (error) {
			if (error?.code === "ENOENT") throw new ReviewError("NOT_FOUND", "导出文件缺失（可能已被移动或删除），请重新导出");
			throw new ReviewError("DEPENDENCY_UNAVAILABLE", `导出文件读取失败：${error?.message ?? error}`);
		}
		const contentHash = sha256(data);
		if (row.contentHash && contentHash !== row.contentHash) {
			throw new ReviewError("DEPENDENCY_UNAVAILABLE", "导出文件哈希与记录不符（文件可能已损坏或被改动），请重新导出");
		}
		return {
			reviewId, exportId: row.id, format: row.format, revisionId: row.revisionId,
			filePath: row.filePath, fileName: basename(row.filePath), contentHash,
			encoding: "base64", data: data.toString("base64"), bytes: data.length
		};
	},

	/**
	 * 序列化 seam（guarded 内部方法，非 remote/非工具）：格式 → Buffer。
	 * 测试可注入按格式失败以验证失败隔离；生产路径无任何网络/模型调用。
	 */
	async _reviewRenderExport(format, document, journalTemplate) {
		if (format === "markdown") return Buffer.from(serializeMarkdown(document), "utf8");
		if (format === "ris") return Buffer.from(serializeRis(document), "utf8");
		if (format === "bibtex") return Buffer.from(serializeBibtex(document), "utf8");
		if (format === "docx" && journalTemplate != null) {
			if (typeof journalTemplate !== "string" || journalTemplate.length > 11200000) throw Error("无效的期刊模板");
			return serializeDocx(document, await readJournalTemplate(Buffer.from(journalTemplate,"base64")));
		}
		if (format === "docx") return serializeDocx(document);
		throw new ReviewError("INVALID_ARGUMENT", `不支持的导出格式 '${format}'`);
	},

	/**
	 * 写盘 seam（guarded 内部方法，非 remote/非工具）：原子写 + 读回 sha256 校验。
	 * 测试可注入「导出期间改写正文」或写盘失败；生产路径 mkdir 递归 + atomicWrite。
	 * 返回 {filePath, contentHash, bytes}；哈希以实际写入字节为准。
	 */
	async _reviewWriteExportFile({ directory, exportId, format, data }) {
		const extension = EXPORT_FILE_EXTENSIONS[format];
		if (!extension) throw new ReviewError("INVALID_ARGUMENT", `不支持的导出格式 '${format}'`);
		const filePath = join(directory, `${exportId}.${extension}`);
		await atomicWrite(filePath, data);
		const readBack = await readFile(filePath);
		const contentHash = sha256(readBack);
		if (contentHash !== sha256(data)) {
			throw new ReviewError("DEPENDENCY_UNAVAILABLE", "导出文件写回校验失败（原子写后哈希不一致）");
		}
		return { filePath, contentHash, bytes: readBack.length };
	}
};