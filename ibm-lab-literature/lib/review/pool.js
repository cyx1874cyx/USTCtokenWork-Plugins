import { publicationIssue, eligiblePublication } from "./publication.js";
/**
 * iBM Lab 文献综述 — 共享检索与文献池（M04，批次 B）。
 *
 * 检索候选按强标识去重进入综述级共享池：同一论文保留多次来源与命中轮次，
 * 章节关联多对多。弱匹配只产生合并建议，不自动合并；用户排除后补检再命中
 * 只登记重新纳入建议（resurfaceSuggestion），绝不静默翻转筛选。
 * 候选转精读只建 awaiting-pdf 占位，全文下载一律人工（M05 接管材料状态）。
 * 契约见 contracts.js；事务/事件规则见 store.js 与 index.js。
 */

import {
	createReviewPaper, makeId, paperIdentityKey, normalizedPaperTitle, normalizeDoi,
	ReviewError, REVIEW_SELECTIONS
} from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { classifySearchError } from "./adapters.js";
import { recordDirectionProgress } from "./direction-progress.js";
import { annotateCandidates } from "./annotate.js";

const SEARCH_SOURCES = Object.freeze(["wos", "scopus"]);
/** 弱匹配阈值：只用于合并建议，绝不参与身份判定或自动合并。 */
const WEAK_MATCH_THRESHOLD = 0.8;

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

function now() {
	return new Date().toISOString();
}

function requireWorkPackage(raw, reviewId, workPackageId) {
	if (!workPackageId) return null;
	const wp = raw.workPackages[workPackageId];
	if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
	return wp;
}

/** 未显式给出章节时回退工作包的章节；显式给出的章节必须存在且未删除。 */
function resolveSectionIds(raw, reviewId, sectionIds, workPackage) {
	if (sectionIds === undefined || sectionIds === null) return [...(workPackage?.sectionIds ?? [])];
	if (!Array.isArray(sectionIds)) throw new ReviewError("INVALID_ARGUMENT", "sectionIds 必须是章节 ID 数组");
	const ids = [];
	for (const sectionId of sectionIds) {
		const section = raw.sections[sectionId];
		if (!section || section.reviewId !== reviewId || section.deleted) throw new ReviewError("INVALID_ARGUMENT", `章节 '${sectionId}' 不存在或已删除`);
		if (!ids.includes(sectionId)) ids.push(sectionId);
	}
	return ids;
}

function reviewPapers(raw, reviewId) {
	return Object.values(raw.papers).filter(paper => paper.reviewId === reviewId);
}

function identityOf(paper) {
	return paper.identityKey ?? paperIdentityKey(paper);
}

function findPaperByIdentity(raw, reviewId, identityKey) {
	return reviewPapers(raw, reviewId).find(paper => identityOf(paper) === identityKey) ?? null;
}

function findPaperLink(raw, reviewId, paperId) {
	return Object.values(raw.paperLinks).find(link => link.reviewId === reviewId && link.paperId === paperId) ?? null;
}

/** 规范化标题二元组 Dice 相似度：仅供弱匹配建议，身份判定一律走强标识。 */
export function titleSimilarity(a, b) {
	return compareTitles(titleIndex(a), titleIndex(b));
}

function compareTitles(a, b) {
	const left = a.text;
	const right = b.text;
	if (!left || !right) return 0;
	if (left === right) return 1;
	if (left.length < 2 || right.length < 2) return 0;
	const leftGrams = a.grams;
	const rightGrams = b.grams;
	let shared = 0;
	for (const [gram, count] of leftGrams) shared += Math.min(count, rightGrams.get(gram) ?? 0);
	return (2 * shared) / (left.length - 1 + right.length - 1);
}

function titleIndex(title) {
	const text = normalizedPaperTitle(title);
	const grams = new Map();
	for (let i = 0; i < text.length - 1; i++) {
		const key = text.slice(i, i + 2);
		grams.set(key, (grams.get(key) ?? 0) + 1);
	}
	return { text, grams };
}

/** 标题相似但 identityKey 不同 → 合并建议；不自动合并（AC04-02）。 */
export function weakMatchSuggestions(raw, reviewId, paper, candidates = reviewPapers(raw, reviewId), index = new Map()) {
	const current = index.get(paper.id) ?? titleIndex(paper.title);
	const suggestions = [];
	const key = identityOf(paper);
	for (const other of candidates) {
		if (other.id === paper.id || identityOf(other) === key) continue;
		const similarity = compareTitles(current, index.get(other.id) ?? titleIndex(other.title));
		if (similarity < WEAK_MATCH_THRESHOLD) continue;
		suggestions.push({
			paperId: paper.id,
			otherPaperId: other.id,
			reason: similarity === 1
				? "规范化标题完全相同但身份键不同（可能为不同 DOI 的版本），请人工确认是否同一论文"
				: `标题高度相似（相似度 ${similarity.toFixed(2)}）但身份键不同，请人工确认是否同一论文`,
			similarity: Number(similarity.toFixed(4))
		});
	}
	return suggestions.sort(orderMatches);
}

function orderMatches(a, b) {
	return b.similarity - a.similarity || a.otherPaperId.localeCompare(b.otherPaperId);
}

/** 同一工作包/任务/目的/缺口复用一条检索关联，轮次追加；否则新建。 */
function ensureSearchLink(raw, reviewId, projectId, { workPackageId, sectionIds, searchTaskId, purpose, gapId }) {
	const existing = Object.values(raw.searchLinks).find(link =>
		link.reviewId === reviewId
		&& (link.workPackageId ?? null) === (workPackageId ?? null)
		&& (link.searchTaskId ?? null) === (searchTaskId ?? null)
		&& (link.gapId ?? null) === (gapId ?? null)
		&& (link.purpose ?? "") === (purpose ?? ""));
	if (existing) {
		for (const sectionId of sectionIds ?? []) if (!existing.sectionIds.includes(sectionId)) existing.sectionIds.push(sectionId);
		return existing;
	}
	const link = {
		id: makeId("slink"), projectId, reviewId,
		workPackageId: workPackageId ?? null,
		sectionIds: [...(sectionIds ?? [])],
		searchTaskId: searchTaskId ?? null,
		roundIds: [], rounds: [],
		purpose: purpose ?? "", gapId: gapId ?? null,
		createdAt: now(), updatedAt: now(), revision: 1
	};
	raw.searchLinks[link.id] = link;
	return link;
}

/** 轮次执行记录只追加不覆盖：失败轮次保留，重试产生新记录（AC04-04）。 */
function appendRound(link, record) {
	if (link.roundIds.includes(record.id)) return link;
	link.roundIds.push(record.id);
	link.rounds.push({ ...record, createdAt: record.createdAt ?? now() });
	link.updatedAt = now();
	return link;
}

/** 更新既有轮次（预写 running → succeeded/failed/undone）；不新增记录。 */
function updateRound(link, roundId, patch) {
	const row = link.rounds.find(round => round.id === roundId);
	if (row) Object.assign(row, patch);
	link.updatedAt = now();
	return row;
}

/** 年份硬过滤：需求 timeRange 之外的候选不入池；缺年份无法判定，保留。 */
export function yearInRange(year, timeRange) {
	if (!timeRange || typeof timeRange !== "object") return true;
	if (year === null || year === undefined || year === "") return true;
	const value = Number(year);
	if (!Number.isFinite(value)) return true;
	if (Number.isFinite(timeRange.from) && value < timeRange.from) return false;
	if (Number.isFinite(timeRange.to) && value > timeRange.to) return false;
	return true;
}

/** OA 硬过滤：仅当需求开启且候选带有明确 OA 标记时才过滤；无标记不臆断。 */
export function openAccessAllowed(candidate, requirements) {
	if (!requirements?.openAccessOnly) return true;
	const flag = candidate?.openAccess ?? candidate?.isOpenAccess ?? candidate?.oa;
	if (flag === undefined || flag === null) return true;
	return Boolean(flag);
}

const SEARCH_ONLY_SOURCES = new Set(["wos", "scopus", "search", "ris", "open", "web", "openalex", "crossref", "pubmed", "arxiv"]);

/**
 * 撤销一轮检索（纯事务内函数）：轮次标记 undone，剥离该轮引用；论文仅当
 * 无剩余引用、无精读条目、无其他综述关联、来源纯检索且筛选为 pending/excluded
 * 时才删除（级联其纸链接/空章节链接/证据）；人工纳入/已读全文一律保留。
 */
function undoRoundRows(raw, reviewId, link, round) {
	round.status = "undone";
	round.undoneAt = now();
	const removedPaperIds = [];
	const keptPaperIds = [];
	let removedSectionLinkCount = 0;
	const fromRound = ref => ref.roundId === round.id;
	for (const paper of reviewPapers(raw, reviewId)) {
		if (!(paper.candidateRefs ?? []).some(fromRound)) continue;
		paper.candidateRefs = (paper.candidateRefs ?? []).filter(ref => !fromRound(ref));
		const plink = findPaperLink(raw, reviewId, paper.id);
		if (plink) {
			plink.candidateRefs = (plink.candidateRefs ?? []).filter(ref => !fromRound(ref));
			const stillFromTask = (plink.candidateRefs ?? []).some(ref => ref.taskId === link.searchTaskId);
			if (!stillFromTask) plink.searchLinkIds = (plink.searchLinkIds ?? []).filter(id => id !== link.id);
		}
		const remainingRefs = [...(paper.candidateRefs ?? []), ...(plink?.candidateRefs ?? [])];
		const remainingWpIds = new Set(remainingRefs.map(ref => ref.workPackageId).filter(Boolean));
		const otherReviewRefs = Object.values(raw.paperLinks).some(row => row.paperId === paper.id && row.reviewId !== reviewId);
		const searchOnly = (paper.sources ?? []).every(source => SEARCH_ONLY_SOURCES.has(source));
		// 受保护论文（人工纳入/已绑精读/跨综述/仍有其他轮次引用）保留本体与章节关联。
		const protectedPaper = remainingRefs.length > 0 || Boolean(paper.bundleId) || otherReviewRefs || !searchOnly
			|| !["pending", "excluded"].includes(plink?.selection ?? "pending");
		for (const [splinkId, splink] of Object.entries(raw.sectionPaperLinks)) {
			if (splink.reviewId !== reviewId || splink.paperId !== paper.id) continue;
			if (!(splink.searchLinkIds ?? []).includes(link.id)) continue; // 手工章节关联不随轮次撤销
			splink.searchLinkIds = splink.searchLinkIds.filter(id => id !== link.id);
			if (protectedPaper) continue;
			// 检索带来的工作包关联随轮次剥离；仍被其他轮次引用的保留。
			splink.workPackageIds = (splink.workPackageIds ?? []).filter(id => remainingWpIds.has(id));
			if (splink.searchLinkIds.length === 0 && splink.workPackageIds.length === 0 && splink.role === "candidate") {
				delete raw.sectionPaperLinks[splinkId];
				removedSectionLinkCount += 1;
			}
		}
		const sectionLinksRemaining = Object.values(raw.sectionPaperLinks).some(row => row.reviewId === reviewId && row.paperId === paper.id);
		const removable = !protectedPaper && !sectionLinksRemaining;
		if (removable) {
			delete raw.papers[paper.id];
			if (plink) delete raw.paperLinks[plink.id];
			for (const [evId, ev] of Object.entries(raw.evidence)) {
				if (ev.reviewId === reviewId && ev.paperId === paper.id) delete raw.evidence[evId];
			}
			removedPaperIds.push(paper.id);
		} else {
			bumpRevision(paper);
			if (plink) bumpRevision(plink);
			keptPaperIds.push(paper.id);
		}
	}
	return { removedPaperIds, keptPaperIds, removedSectionLinkCount };
}

function ensurePaperLink(raw, reviewId, projectId, paperId) {
	const existing = findPaperLink(raw, reviewId, paperId);
	if (existing) return existing;
	const link = {
		id: makeId("plink"), projectId, reviewId, paperId,
		candidateRefs: [], selection: "pending", selectionReason: "",
		materialRequirement: null, priority: 0, relevance: null,
		workPackageIds: [], searchLinkIds: [],
		resurfaceSuggestion: null, mergeSuggestions: [],
		createdAt: now(), updatedAt: now(), revision: 1
	};
	raw.paperLinks[link.id] = link;
	return link;
}

function ensureSectionPaperLink(raw, reviewId, projectId, sectionId, paperId, { workPackageId, searchLinkId, relevanceReason }) {
	const existing = Object.values(raw.sectionPaperLinks).find(link =>
		link.reviewId === reviewId && link.sectionId === sectionId && link.paperId === paperId);
	if (existing) {
		if (workPackageId && !existing.workPackageIds.includes(workPackageId)) existing.workPackageIds.push(workPackageId);
		if (searchLinkId && !existing.searchLinkIds.includes(searchLinkId)) existing.searchLinkIds.push(searchLinkId);
		if (relevanceReason) existing.relevanceReason = relevanceReason;
		return existing;
	}
	const link = {
		id: makeId("splink"), projectId, reviewId, sectionId, paperId,
		role: "candidate", relevanceReason: relevanceReason ?? "",
		workPackageIds: workPackageId ? [workPackageId] : [],
		searchLinkIds: searchLinkId ? [searchLinkId] : [],
		createdAt: now(), updatedAt: now(), revision: 1
	};
	raw.sectionPaperLinks[link.id] = link;
	return link;
}

function refKey(ref) {
	return [ref.taskId ?? "", ref.candidateId ?? "", ref.roundId ?? "", ref.workPackageId ?? ""].join("|");
}

function appendCandidateRef(target, ref) {
	if (!ref) return;
	if (!Array.isArray(target.candidateRefs)) target.candidateRefs = [];
	if (!target.candidateRefs.some(row => refKey(row) === refKey(ref))) target.candidateRefs.push(ref);
}

function appendSources(paper, sources) {
	if (!Array.isArray(paper.sources)) paper.sources = [];
	for (const source of sources) {
		if (typeof source === "string" && source && !paper.sources.includes(source)) paper.sources.push(source);
	}
}

/** 只补齐缺失元数据；身份字段（标题/DOI/年份）与已有内容一律不覆盖。 */
function fillMissingMetadata(paper, candidate) {
	for (const key of ["type", "abstract", "journal", "volume", "issue", "pages", "sourceUrl", "titleZh", "summaryZh"]) {
		if ((paper[key] === undefined || paper[key] === null || paper[key] === "") && candidate[key]) paper[key] = candidate[key];
	}
	if ((!Array.isArray(paper.authors) || paper.authors.length === 0) && Array.isArray(candidate.authors) && candidate.authors.length > 0) {
		paper.authors = [...candidate.authors];
	}
}

/** M04 只初始化材料字段；此后 material 由 M05 独占更新。 */
function defaultMaterial() {
	return { status: "missing", sourceLevel: "abstract", bundleId: null, materialHash: null, siStatus: null, updatedAt: now() };
}

/** 强标识相等 → 同一论文（追加来源/引用），否则新建并初始化材料字段。 */
function resolvePaper(raw, review, candidate, bundleId) {
	const draft = createReviewPaper(review.projectId, { ...candidate, reviewId: review.id });
	const existing = findPaperByIdentity(raw, review.id, draft.identityKey);
	if (existing) {
		fillMissingMetadata(existing, candidate);
		return { paper: existing, created: false };
	}
	const paper = draft;
	paper.material = defaultMaterial();
	const initialBundleId = bundleId ?? paper.bundleId ?? null;
	if (initialBundleId) {
		paper.bundleId = initialBundleId;
		paper.material.bundleId = initialBundleId;
	}
	raw.papers[paper.id] = paper;
	return { paper, created: true };
}

/**
 * 筛选与关联落盘：显式 selection 才改变筛选；自动命中（补检/RIS）遇到
 * 用户排除只记 resurfaceSuggestion，保留 excluded（AC04-03）。
 */
function linkPaper(raw, review, paper, created, options) {
	const link = ensurePaperLink(raw, review.id, review.projectId, paper.id);
	appendSources(paper, options.sources ?? []);
	for (const ref of options.candidateRefs ?? []) {
		appendCandidateRef(paper, ref);
		appendCandidateRef(link, ref);
	}
	if (options.workPackageId && !link.workPackageIds.includes(options.workPackageId)) link.workPackageIds.push(options.workPackageId);
	if (options.searchLinkId && !link.searchLinkIds.includes(options.searchLinkId)) link.searchLinkIds.push(options.searchLinkId);
	if (options.selection !== undefined && options.selection !== null) {
		link.selection = options.selection;
		if (options.selectionReason !== undefined) link.selectionReason = String(options.selectionReason ?? "");
		link.resurfaceSuggestion = null;
	} else if (!created && options.auto && link.selection === "excluded" && options.resurfaceRef) {
		link.resurfaceSuggestion = {
			suggestedSelection: "included",
			reason: "补检再次命中该论文；您此前已将其排除，是否重新纳入请明确决定，系统不会自动更改筛选",
			taskId: options.resurfaceRef.taskId ?? null,
			roundId: options.resurfaceRef.roundId ?? null,
			workPackageId: options.resurfaceRef.workPackageId ?? null,
			createdAt: now()
		};
	}
	if (options.materialRequirement !== undefined && options.materialRequirement !== null) link.materialRequirement = options.materialRequirement;
	if (Number.isFinite(options.priority)) link.priority = options.priority;
	if (!created) bumpRevision(paper);
	bumpRevision(link);
	return link;
}

/** 批末统一刷新合并建议：同批后入池的相似论文也要反映到先入池论文的建议里。 */
function refreshMergeSuggestions(raw, reviewId, changed) {
	if (!changed.length) return;
	const papers = reviewPapers(raw, reviewId);
	const index = new Map(papers.map(p => [p.id, titleIndex(p.title)]));
	const links = new Map(Object.values(raw.paperLinks).filter(l => l.reviewId === reviewId).map(l => [l.paperId, l]));
	const touched = new Set(changed.map(p => p.id));
	for (const [id, link] of links) {
		link.mergeSuggestions = touched.has(id) ? [] : (link.mergeSuggestions ?? [])
			.filter(m => !touched.has(m.otherPaperId) && index.has(m.otherPaperId));
	}
	for (const paper of changed) {
		const matches = weakMatchSuggestions(raw, reviewId, paper, papers, index);
		const link = links.get(paper.id);
		if (link) link.mergeSuggestions = matches;
		for (const match of matches) {
			if (touched.has(match.otherPaperId)) continue;
			links.get(match.otherPaperId)?.mergeSuggestions.push({ ...match, paperId: match.otherPaperId, otherPaperId: paper.id });
		}
	}
	for (const link of links.values()) link.mergeSuggestions.sort(orderMatches);
}

function validateSelection(selection) {
	if (selection !== undefined && selection !== null && !REVIEW_SELECTIONS.includes(selection)) {
		throw new ReviewError("INVALID_ARGUMENT", "selection 仅支持 pending/included/excluded/priority");
	}
}

function validatePaging(limit, page) {
	if (limit !== undefined && limit !== null && (!Number.isFinite(limit) || limit <= 0)) throw new ReviewError("INVALID_ARGUMENT", "limit 必须是正数");
	if (page !== undefined && page !== null && (!Number.isFinite(page) || page <= 0)) throw new ReviewError("INVALID_ARGUMENT", "page 必须是正数");
}

/** 检索目的固定词表：自由文本归一后同章节恒复用同一检索任务，新增检索只加轮次。 */
export const SEARCH_PURPOSES = Object.freeze(["章节检索", "缺口补检", "RIS 导入"]);

export function normalizeSearchPurpose(purpose, gapId) {
	if (gapId) return "缺口补检";
	const text = String(purpose ?? "").trim();
	if (text === "RIS 导入" || text.startsWith("RIS")) return "RIS 导入";
	return "章节检索";
}

/** 检索任务可读标题（纯函数）：优先章节标题/工作包目标/缺口描述，回退用途与检索式，便于面板浏览。 */
export function searchTaskTitle({ sectionTitles = [], objective = "", gapText = "", purpose = "", query = "" }) {
	const readable = sectionTitles.map(title => String(title ?? "").trim()).find(Boolean)
		|| String(objective ?? "").trim() || String(gapText ?? "").trim() || String(purpose ?? "").trim();
	const base = readable || String(query ?? "").trim();
	return `综述检索：${base.length > 40 ? `${base.slice(0, 39)}…` : base}`;
}

export const reviewPoolMethods = {
	/**
	 * 创建/关联检索任务并执行一轮，候选经硬过滤（年份/OA）后去重入池。
	 * 目的归一为固定词表（SEARCH_PURPOSES）；同章节/同工作包复用既有检索任务，
	 * 新增检索只加轮次。query 缺省时按章节 searchTopics 构造检索式。轮次恒带
	 * idempotencyKey：显式键重试返回已记录结果；自动键回收中断的 running 轮次。
	 * 检索主链不等待模型标注或调用子智能体，候选立即返回给检索子智能体阅读筛选。
	 * 供应商失败抛稳定错误码并附 searchTaskId/roundId，轮次记为 failed。
	 */
	async reviewLinkSearch({ projectId, reviewId, workPackageId, sectionIds, query, purpose, gapId, taskId, limit, page, source, idempotencyKey, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (source !== undefined && source !== null && !SEARCH_SOURCES.includes(source)) throw new ReviewError("INVALID_ARGUMENT", "source 仅支持 wos 或 scopus");
		if (idempotencyKey !== undefined && idempotencyKey !== null && (typeof idempotencyKey !== "string" || !idempotencyKey.trim())) throw new ReviewError("INVALID_ARGUMENT", "idempotencyKey 必须是非空字符串");
		validatePaging(limit, page);
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const workPackage = requireWorkPackage(preview, reviewId, workPackageId);
		const sessionRuns = Object.values(preview.workerRuns ?? {}).filter(r => r.reviewId === reviewId && r.screeningOnly && callerSessionId && r.sessionId === callerSessionId);
		const active = Object.values(preview.workerRuns ?? {}).find(r => r.reviewId === reviewId && r.workPackageId === workPackageId && r.status === "running" && r.screeningOnly);
		if (sessionRuns.length && !sessionRuns.some(r => r.id === active?.id)) throw new ReviewError("STALE_INPUT", "请使用本会话当前工作包");
		if (active) {
			page ??= 1;
			if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit ?? 50)) throw new ReviewError("INVALID_ARGUMENT", "页码和每页数量必须为正整数");
			limit = Math.min(limit ?? 50, 50);
		}
		if (active?.queued) throw new ReviewError("INVALID_ARGUMENT", "请先完成本章当前工作包");
		const started = Date.now();
		const sections = resolveSectionIds(preview, reviewId, sectionIds, workPackage);
		let trimmedQuery = typeof query === "string" ? query.trim() : "";
		if (!trimmedQuery) {
			const topics = [...new Set(sections.flatMap(id => preview.sections[id]?.searchTopics ?? []).map(topic => String(topic ?? "").trim()).filter(Boolean))];
			if (topics.length === 0) throw new ReviewError("INVALID_ARGUMENT", "缺少检索式 query：请显式提供，或先为章节设置 searchTopics");
			trimmedQuery = `TS=(${topics.join(" OR ")})`;
		}
		// 英文预检：派发前拒绝含中文的检索式（数据库以英文索引为主，中文式命中近零、白耗轮次）。
		if (/[\u3400-\u4dbf\u4e00-\u9fff]/.test(trimmedQuery)) {
			throw new ReviewError("INVALID_ARGUMENT", "检索式必须使用英文学术术语：请把中文关键词翻译为英文后再检索（章节 searchTopics 同样需要英文）。", { query: trimmedQuery });
		}
		const requirements = this.requireReview(preview, reviewId).requirements ?? {};
		// P1-1：若综述配置了年份范围且当前为 WoS 语法检索式（未显式写 PY=/PUBYEAR），自动下推 PY=(from-to)，减少无效翻页。
		const fromYear = Number(requirements.timeRange?.from);
		const toYear = Number(requirements.timeRange?.to);
		const hasValidFrom = Number.isInteger(fromYear) && fromYear >= 1900 && fromYear <= 2100;
		const hasValidTo = Number.isInteger(toYear) && toYear >= 1900 && toYear <= 2100;
		if ((!source || source === "wos") && (hasValidFrom || hasValidTo)
			&& /\b(?:TS|TI|AB|AK|KP)\s*=/i.test(trimmedQuery)
			&& !/\b(?:PY\s*[=(]|PUBYEAR\b)/i.test(trimmedQuery)) {
			const startY = hasValidFrom ? fromYear : 1900;
			const endY = hasValidTo ? toYear : (new Date().getFullYear() + 1);
			if (startY <= endY) {
				trimmedQuery = `(${trimmedQuery}) AND PY=(${startY}-${endY})`;
			}
		}
		const search = this.reviewAdapters().search;
		const gap = gapId ? preview.gaps?.[gapId] : null;
		const taskTitle = searchTaskTitle({
			sectionTitles: sections.map(id => preview.sections[id]?.title),
			objective: workPackage?.objective, gapText: gap?.searchObjective || gap?.description,
			purpose, query: trimmedQuery
		});
		// 目的归一 + 章节级复用：同章节（section 相交）的关联优先复用其任务，
		// 其次同 (工作包, 缺口, 归一目的)；自由文本目的只进轮次 purposeText，不再各自建任务。
		const normalizedPurpose = normalizeSearchPurpose(purpose, gapId);
		const linkMatches = link => link.reviewId === reviewId
			&& (!preview.reviews[reviewId]?.config?.panelPlanning || !workPackageId || link.workPackageId === workPackageId)
			&& (link.gapId ?? null) === (gapId ?? null)
			&& (link.purpose ?? "") === normalizedPurpose
			&& link.searchTaskId;
		const existingLink = Object.values(preview.searchLinks).find(link => linkMatches(link)
			&& (link.sectionIds ?? []).some(id => sections.includes(id)))
			?? Object.values(preview.searchLinks).find(link => linkMatches(link)
				&& (link.workPackageId ?? null) === (workPackageId ?? null));
		const task = await search.createOrLinkTask(projectId, { taskId: taskId ?? existingLink?.searchTaskId, title: taskTitle, requirement: trimmedQuery });
		const roundId = makeId("round");
		// 轮次恒带幂等键：显式键复用任意历史轮次；自动键只回收中断的 running 轮次，
		// succeeded 轮次按 AC04-04 允许重检（去重合并），failed 轮次重试产生新记录。
		const roundKey = active && idempotencyKey ? active.id + ":" + idempotencyKey : idempotencyKey ?? `auto:${reviewId}:${task.id}:v${workPackage?.inputVersion ?? 1}:${source ?? "all"}:${limit ?? 0}:${page ?? 0}:${trimmedQuery}`;
		// 事务 #1：预写检索关联与 running 轮次（网络调用前落盘，中断可确认）；幂等键命中直接返回记录。
		const currentReview = raw => {
			const current = this.requireReview(raw, reviewId);
			if (active && raw.workerRuns?.[active.id]?.status !== "running") throw new ReviewError("STALE_INPUT", "工作包已结束，忽略晚到结果");
			if (current.restartVersion !== preview.reviews[reviewId].restartVersion) throw new ReviewError("STALE_INPUT", "检索期间综述已重新开始");
			return current;
		};
		const prelude = await this.reviewStore().mutate(projectId, raw => {
			currentReview(raw);
			const link = ensureSearchLink(raw, reviewId, projectId, { workPackageId, sectionIds: sections, searchTaskId: task.id, purpose: normalizedPurpose, gapId });
			const prior = link.rounds.find(row => row.idempotencyKey === roundKey
				&& (idempotencyKey ? true : row.status === "running"));
			if (prior) return { prior: { ...prior }, searchLinkId: link.id };
			if (active) {
				const run = raw.workerRuns[active.id];
				const queries = run.queries ??= [];
				const key = trimmedQuery.replace(/\s+/g, " ").toLowerCase();
				if (page > 1) {
					const previous = Object.values(raw.searchLinks).filter(l => l.workPackageId === workPackageId)
						.flatMap(l => l.rounds).find(r => r.runId === run.id && r.query === trimmedQuery && r.page === page - 1
							&& r.limit === limit && (!source || source === r.source) && r.hasMore);
					if (!previous) throw new ReviewError("INVALID_ARGUMENT", "请沿用上一页检索式和每页数量，仅在有下一页时翻页");
					source = previous.source;
				}
				if (!queries.includes(key) && queries.length >= 3) throw new ReviewError("INVALID_ARGUMENT", "已用三种检索式，请翻页或提交筛选结果");
				if ((run.searchCount ?? 0) >= 12) throw new ReviewError("INVALID_ARGUMENT", "达到本包 12 次请求上限，请提交筛选清单并说明未覆盖范围");
				if (!queries.includes(key)) queries.push(key);
				run.searchCount = (run.searchCount ?? 0) + 1;
			}
			appendRound(link, { id: roundId, runId: active?.id, page, limit, inputVersion: workPackage?.inputVersion, status: "running", query: trimmedQuery, source: source ?? null, idempotencyKey: roundKey, purposeText: String(purpose ?? "").trim(), fetched: 0, added: 0 });
			bumpRevision(link);
			if (workPackageId) {
				recordDirectionProgress(raw, reviewId, workPackageId, {
					stage: "searching",
					label: `正在检索：${trimmedQuery}`,
					detail: `来源：${source ?? "自动降级"} · 等待检索结果`,
					query: trimmedQuery,
					search: { query: trimmedQuery, roundId, status: "running", fetched: null, added: null }
				});
			}
			return { prior: null, searchLinkId: link.id };
		});
		if (prelude.prior) {
			const prior = prelude.prior;
			return {
				searchTaskId: task.id, roundId: prior.id, searchLinkId: prelude.searchLinkId, idempotent: true, status: prior.status,
				added: prior.added ?? 0, duplicateCount: prior.duplicateCount ?? 0,
				filteredYear: prior.filteredYear ?? 0, filteredOpenAccess: prior.filteredOpenAccess ?? 0, filteredRelevance: prior.filteredRelevance ?? 0,
				filtered: prior.filtered ?? [], yearFilterSuspect: prior.yearFilterSuspect ?? false,
				papers: [], error: prior.error ?? null
			};
		}
		let result = null;
		let failure = null;
		const dispatched = Date.now();
		try {
			result = await search.search(projectId, { taskId: task.id, query: trimmedQuery, source, limit, page });
		} catch (error) {
			failure = error instanceof ReviewError ? error : classifySearchError(error);
		}
		const received = Date.now();
		const timing = () => ({ prepareMs: dispatched - started, searchMs: received - dispatched, processMs: Date.now() - received });
		if (failure) {
			await this.reviewStore().mutate(projectId, raw => {
				currentReview(raw);
				const link = ensureSearchLink(raw, reviewId, projectId, { workPackageId, sectionIds: sections, searchTaskId: task.id, purpose: normalizedPurpose, gapId });
				updateRound(link, roundId, { timing: timing(), status: "failed", error: failure.message, code: failure.code, fetched: 0, added: 0 });
				bumpRevision(link);
				if (workPackageId) {
					recordDirectionProgress(raw, reviewId, workPackageId, {
						stage: "searching",
						label: `检索失败：${failure.message}`,
						detail: `检索式：${trimmedQuery}`,
						query: trimmedQuery,
						search: { query: trimmedQuery, roundId, status: "failed", fetched: 0, added: 0 }
					});
				}
			});
			failure.detail = { ...(failure.detail ?? {}), searchTaskId: task.id, roundId };
			throw failure;
		}
		const candidates = Array.isArray(result.papers) ? result.papers : [];
		const roundSource = result.round?.source ?? source ?? "search";
		const paged = ["wos", "scopus"].includes(roundSource);
		const total = paged ? result.round?.totalAvailable ?? result.total ?? null : null;
		const hasMore = paged && total != null && page * limit < total;
		const coverage = { source: roundSource, total, page, limit, hasMore, nextPage: hasMore ? page + 1 : null };
		// D1：查询已内嵌 PY=/PUBYEAR 时信任服务端年份过滤，跳过客户端二次过滤；
		// 非年份查询若年份过滤将丢弃 100% 候选，判为疑似解析/排序伪影，放行防假空白。
		const queryHasYear = /\bPY\s*[=(]/i.test(trimmedQuery) || /\bPUBYEAR\b/i.test(trimmedQuery);
		const yearFilterSuspect = !queryHasYear && candidates.length > 0
			&& candidates.every(candidate => !yearInRange(candidate.year, requirements.timeRange));
		const linked = await this.reviewStore().mutate(projectId, raw => {
			const review = currentReview(raw);
			const link = ensureSearchLink(raw, reviewId, projectId, { workPackageId, sectionIds: sections, searchTaskId: task.id, purpose: normalizedPurpose, gapId });
			let added = 0;
			let duplicateCount = 0;
			let filteredYear = 0;
			let filteredOpenAccess = 0;
			const filtered = [];
			const papers = [];
			const seenPaperIds = new Set();
			for (const candidate of candidates) {
				const candidateId = candidate.id ?? null;
				if (!queryHasYear && !yearFilterSuspect && !yearInRange(candidate.year, requirements.timeRange)) {
					filteredYear += 1;
					filtered.push({ candidateId, title: candidate.title ?? "", reason: "year_out_of_range", year: candidate.year ?? null });
					continue;
				}
				if (!openAccessAllowed(candidate, requirements)) {
					filteredOpenAccess += 1;
					filtered.push({ candidateId, title: candidate.title ?? "", reason: "not_open_access" });
					continue;
				}
				const ref = { taskId: task.id, candidateId, roundId, workPackageId: workPackageId ?? null };
				const { paper, created } = resolvePaper(raw, review, candidate, null);
				const paperLink = linkPaper(raw, review, paper, created, {
					sources: Array.isArray(candidate.sources) && candidate.sources.length > 0 ? candidate.sources : [roundSource],
					candidateRefs: [ref], auto: true, resurfaceRef: ref,
					workPackageId: workPackageId ?? null, searchLinkId: link.id
				});
				for (const sectionId of sections) {
					ensureSectionPaperLink(raw, reviewId, projectId, sectionId, paper.id, { workPackageId: workPackageId ?? null, searchLinkId: link.id, relevanceReason: purpose ?? "" });
				}
				if (created) added += 1; else duplicateCount += 1;
				if (!seenPaperIds.has(paper.id)) {
					seenPaperIds.add(paper.id);
					papers.push(paper);
				}
				this.emitReviewEvent(raw, reviewId, "paper.linked", {
					entityId: paper.id, revision: paper.revision,
					payload: {
						paperId: paper.id, paperLinkId: paperLink.id, searchLinkId: link.id, searchTaskId: task.id, roundId,
						workPackageId: workPackageId ?? null, sectionIds: sections, merged: !created,
						selection: paperLink.selection, resurfaceSuggested: Boolean(paperLink.resurfaceSuggestion)
					}
				});
			}
			updateRound(link, roundId, {
				timing: timing(), ...(active ? coverage : {}), status: "succeeded", source: roundSource, fetched: result.fetched ?? candidates.length,
				added, duplicateCount, filteredYear, filteredOpenAccess, filteredRelevance: 0, filtered, yearFilterSuspect, total: active ? total : result.total ?? null
			});
			refreshMergeSuggestions(raw, reviewId, papers);
			bumpRevision(link);
			if (workPackageId) {
				const fetched = result.fetched ?? candidates.length;
				const filtered = filteredYear + filteredOpenAccess;
				recordDirectionProgress(raw, reviewId, workPackageId, {
					stage: added > 0 ? "reading" : "searching",
					label: added > 0 ? `检索完成：新增 ${added} 篇，继续阅读筛选` : `检索完成：命中 ${fetched} 篇，无新增`,
					detail: [`检索式：${trimmedQuery}`, `返回 ${fetched} 篇`, filtered ? `过滤 ${filtered} 篇` : "", added ? `入池 ${added} 篇` : ""].filter(Boolean).join(" · "),
					query: trimmedQuery,
					search: { query: trimmedQuery, roundId, status: "succeeded", fetched, added, filtered }
				});
			}
			return {
				...(active ? { ...coverage, remainingQueries: 3 - raw.workerRuns[active.id].queries.length, remainingRequests: 12 - raw.workerRuns[active.id].searchCount } : {}),
				searchTaskId: task.id, roundId, added, duplicateCount,
				filteredYear, filteredOpenAccess, filteredRelevance: 0, filtered, yearFilterSuspect, papers, searchLinkId: link.id, idempotent: false, status: "succeeded"
			};
		});
		if (active) {
			linked.unsuitableCount = linked.papers.filter(p => !eligiblePublication(p)).length;
			linked.papers = linked.papers.filter(eligiblePublication).map(({ id, title, year, journal, abstract, type, doi }) => ({
				id, title, year, journal, type, doi, abstract: abstract?.slice(0, 900), basis: abstract ? "abstract" : "title"
			}));
		}
		return linked;
	},

	/** 子智能体工具 lab_review_search 入口：与 reviewLinkSearch 同一入池实现。 */
	async reviewSearch(request = {}) {
		return this.reviewLinkSearch(request);
	},

	/**
	 * 入池前标注已从检索主链移除：模型标注会调用子智能体并显著拖慢检索。
	 * 保留显式补标注入口，供人工或主智能体按需调用。
	 */
	async _reviewRefreshAnnotate(projectId, papers, { topic, sectionText }) {
		return annotateCandidates(this.ctx, projectId, { papers, topic, requirement: "", sectionText });
	},

	/**
	 * 池内补标注（每次处理一批）：早期入池或标注失败的条目缺 relevance/中文标注，
	 * 自动优先阅读因此无作用对象。按标题/摘要重跑门控与中文富化：relevance 写回、
	 * 缺省中文补齐、recommendation=priority 且仍 pending 时自动优先；绝不翻转
	 * 用户已做的 included/excluded 决定，off 条目只标记不自动排除（筛选权在人）。
	 */
	async reviewRefreshAnnotations({ projectId, reviewId, paperIds, batchSize = 20 } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (paperIds !== undefined && (!Array.isArray(paperIds) || paperIds.some(id => typeof id !== "string"))) {
			throw new ReviewError("INVALID_ARGUMENT", "paperIds 必须是字符串数组");
		}
		if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50) throw new ReviewError("INVALID_ARGUMENT", "batchSize 必须是 1-50 的整数");
		const preview = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(preview, reviewId);
		const wanted = paperIds ? new Set(paperIds) : null;
		const targets = [];
		for (const link of Object.values(preview.paperLinks ?? {})) {
			if (link.reviewId !== reviewId) continue;
			const paper = preview.papers?.[link.paperId];
			if (!paper || (wanted && !wanted.has(paper.id))) continue;
			if (link.relevance && paper.titleZh && paper.summaryZh) continue;
			targets.push({ paper, link });
		}
		const batch = targets.slice(0, batchSize);
		if (batch.length === 0) return { processed: 0, remaining: 0, annotated: 0, enrichedZh: 0, gated: 0, promoted: 0, off: 0 };
		const sectionIds = [...new Set(batch.flatMap(item => Object.values(preview.sectionPaperLinks ?? {})
			.filter(row => row.reviewId === reviewId && row.paperId === item.paper.id).map(row => row.sectionId)))];
		const sectionText = sectionIds.map(id => {
			const section = preview.sections[id];
			if (!section) return "";
			return `- ${section.title}：目标 ${section.goal || "（未设）"}；问题 ${(section.questions ?? []).map(q => q.text ?? q).join("；") || "（未设）"}`;
		}).filter(Boolean).join("\n");
		const annotations = await this._reviewRefreshAnnotate(projectId, batch.map(item => ({
			id: item.paper.id, title: item.paper.title ?? "", abstract: item.paper.abstract ?? "", journal: item.paper.journal ?? "", year: item.paper.year ?? null
		})), { topic: review.requirements?.topic ?? "", sectionText });
		const stats = await this.reviewStore().mutate(projectId, raw => {
			const out = { enrichedZh: 0, gated: 0, promoted: 0, off: 0 };
			for (const item of batch) {
				const annotation = annotations.get(item.paper.id);
				if (!annotation) continue;
				const row = raw.papers[item.paper.id];
				const link = findPaperLink(raw, reviewId, item.paper.id);
				if (!row || !link) continue;
				if (annotation.titleZh && !row.titleZh) { row.titleZh = annotation.titleZh; out.enrichedZh += 1; }
				if (annotation.summaryZh && !row.summaryZh) { row.summaryZh = annotation.summaryZh; out.enrichedZh += 1; }
				if (annotation.relevance) {
					link.relevance = annotation.relevance;
					out.gated += 1;
					if (annotation.relevance === "off") out.off += 1;
				}
				if (annotation.recommendation === "priority" && link.selection === "pending") {
					link.selection = "priority";
					if (annotation.matchReason) link.selectionReason = annotation.matchReason;
					link.resurfaceSuggestion = null;
					out.promoted += 1;
				}
				bumpRevision(link);
				bumpRevision(row);
			}
			return out;
		});
		const search = this.reviewAdapters().search;
		if (typeof search.updateCandidate === "function") {
			for (const item of batch) {
				const annotation = annotations.get(item.paper.id);
				if (!annotation) continue;
				for (const ref of item.paper.candidateRefs ?? []) {
					if (!ref.taskId || !ref.candidateId) continue;
					await search.updateCandidate(projectId, ref.taskId, ref.candidateId, annotation).catch(() => { /* 单条写回失败不影响其余 */ });
				}
			}
		}
		return { processed: batch.length, remaining: targets.length - batch.length, annotated: annotations.size, ...stats };
	},

	/**
	 * 手工纳入论文或关联已有池内条目：强标识去重，弱匹配只给合并建议。
	 * 显式 selection 视为明确筛选决定；bundleId 用于关联已有精读条目。
	 */
	async reviewLinkPaper({ projectId, reviewId, paper, paperId, sectionIds, selection, selectionReason, materialRequirement, bundleId, candidateRefs, workPackageId, priority, purpose } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		validateSelection(selection);
		if (candidateRefs !== undefined && !Array.isArray(candidateRefs)) throw new ReviewError("INVALID_ARGUMENT", "candidateRefs 必须是数组");
		if (!paperId && !isPlainObject(paper)) throw new ReviewError("INVALID_ARGUMENT", "缺少论文元数据 paper 或已有论文编号 paperId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const workPackage = requireWorkPackage(preview, reviewId, workPackageId);
		const sections = resolveSectionIds(preview, reviewId, sectionIds, workPackage);
		if (paperId) {
			const existing = preview.papers[paperId];
			if (!existing || existing.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		}
		if (bundleId !== undefined && bundleId !== null && !this.getBundle(bundleId)) throw new ReviewError("NOT_FOUND", `精读条目 '${bundleId}' 不存在`);
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			let target;
			let created = false;
			if (paperId) {
				target = raw.papers[paperId];
				if (!target || target.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
				if (!target.material) target.material = defaultMaterial();
				if (bundleId) {
					target.bundleId = bundleId;
					target.material.bundleId = bundleId;
				}
			} else {
				const resolved = resolvePaper(raw, review, paper, bundleId ?? null);
				target = resolved.paper;
				created = resolved.created;
				if (!created && bundleId) {
					target.bundleId = bundleId;
					target.material = { ...(target.material ?? defaultMaterial()), bundleId, updatedAt: now() };
				}
			}
			const sources = Array.isArray(paper?.sources) && paper.sources.length > 0 ? paper.sources : ["manual"];
			// I3 守恒：excluded 文献不得关联章节。显式指定 sectionIds 时拒绝；
			// 未显式指定时跳过章节关联并清除既有章节用途（排除决定覆盖旧关联）。
			const existingLink = Object.values(raw.paperLinks).find(link => link.reviewId === reviewId && link.paperId === target.id);
			const effectiveSelection = selection ?? existingLink?.selection ?? "pending";
			if (effectiveSelection === "excluded" && sectionIds !== undefined && sectionIds !== null && sections.length > 0) {
				throw new ReviewError("INVALID_ARGUMENT", `论文 '${target.id}' 的筛选状态为 excluded，不得关联章节用途；如需引用请先将 selection 改为 included 或 priority。`, { paperId: target.id, selection: effectiveSelection, sectionIds: sections });
			}
			const paperLink = linkPaper(raw, review, target, created, {
				sources, candidateRefs: candidateRefs ?? [], selection, selectionReason, materialRequirement, priority,
				workPackageId: workPackageId ?? null, auto: false
			});
			const linkedSectionIds = effectiveSelection === "excluded" ? [] : sections;
			if (effectiveSelection === "excluded") {
				for (const [linkId, splink] of Object.entries(raw.sectionPaperLinks ?? {})) {
					if (splink.reviewId === reviewId && splink.paperId === target.id) delete raw.sectionPaperLinks[linkId];
				}
			} else {
				for (const sectionId of linkedSectionIds) {
					ensureSectionPaperLink(raw, reviewId, projectId, sectionId, target.id, { workPackageId: workPackageId ?? null, relevanceReason: selectionReason ?? purpose ?? "" });
				}
			}
			refreshMergeSuggestions(raw, reviewId, [target]);
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "paper.linked", {
				entityId: target.id, revision: target.revision,
				payload: {
					paperId: target.id, paperLinkId: paperLink.id, sectionIds: linkedSectionIds, merged: !created,
					selection: paperLink.selection, manual: true, bundleId: target.bundleId ?? null,
					workPackageId: workPackageId ?? null
				}
			});
			return { paperId: target.id, paper: target, merged: !created, mergeSuggestions: paperLink.mergeSuggestions, paperLinkId: paperLink.id };
		});
	},

	/**
	 * 池内唯一论文清单。view=compact 只返回浏览/筛选必需字段（模型工具默认），
	 * view=full 含摘要/命中轮次/合并建议（面板用）；支持 limit/offset 分页与
	 * sort=created|priority|year。数量按唯一 paperId，total 为过滤后总数。
	 */
	async reviewListPapers({ projectId, reviewId, sectionId, workPackageId, view = "full", limit, offset = 0, sort, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!["full", "compact"].includes(view)) throw new ReviewError("INVALID_ARGUMENT", "view 仅支持 full 或 compact");
		if (sort !== undefined && sort !== null && !["created", "priority", "year"].includes(sort)) throw new ReviewError("INVALID_ARGUMENT", "sort 仅支持 created/priority/year");
		if (!Number.isFinite(offset) || offset < 0) throw new ReviewError("INVALID_ARGUMENT", "offset 必须是非负数");
		validatePaging(limit, undefined);
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId !== undefined && sectionId !== null) {
			const section = raw.sections[sectionId];
			if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		}
		const activeScreening = callerSessionId
			? Object.values(raw.workerRuns ?? {}).find(run => run.reviewId === reviewId && run.status === "running" && !run.queued && run.screeningOnly && run.sessionId === callerSessionId)
			: null;
		const scopedWorkPackageId = activeScreening?.workPackageId ?? workPackageId ?? null;
		if (scopedWorkPackageId) {
			const wp = raw.workPackages?.[scopedWorkPackageId];
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${scopedWorkPackageId}' 不存在`);
		}
		const links = Object.values(raw.paperLinks).filter(link => link.reviewId === reviewId);
		const linkByPaper = new Map(links.map(link => [link.paperId, link]));
		const sectionLinks = Object.values(raw.sectionPaperLinks).filter(link => link.reviewId === reviewId);
		const ordered = reviewPapers(raw, reviewId).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
		// 入池路径已保证身份唯一；此处再按 identityKey 防御性去重，数量只认唯一 paperId。
		const byIdentity = new Map();
		for (const paper of ordered) if (!byIdentity.has(identityOf(paper))) byIdentity.set(identityOf(paper), paper);
		let papers = [...byIdentity.values()].map(paper => {
			const link = linkByPaper.get(paper.id) ?? null;
			const paperSectionIds = [...new Set(sectionLinks.filter(row => row.paperId === paper.id).map(row => row.sectionId))];
			const candidateRefs = [...(paper.candidateRefs ?? [])];
			for (const ref of link?.candidateRefs ?? []) if (!candidateRefs.some(row => refKey(row) === refKey(ref))) candidateRefs.push(ref);
			return {
				...paper,
				publicationIssue: publicationIssue(paper),
				material: paper.material ?? defaultMaterial(),
				paperLinkId: link?.id ?? null,
				selection: link?.selection ?? "pending",
				selectionReason: link?.selectionReason ?? "",
				materialRequirement: link?.materialRequirement ?? null,
				priority: link?.priority ?? 0,
				relevance: link?.relevance ?? null,
				sectionIds: paperSectionIds,
				candidateRefs,
				resurfaceSuggestion: link?.resurfaceSuggestion ?? null,
				mergeSuggestions: link?.mergeSuggestions ?? []
			};
		});
		if (sectionId !== undefined && sectionId !== null) papers = papers.filter(paper => paper.sectionIds.includes(sectionId));
		if (scopedWorkPackageId) papers = papers.filter(paper => linkByPaper.get(paper.id)?.workPackageIds?.includes(scopedWorkPackageId));
		if (callerSessionId && scopedWorkPackageId && Object.values(raw.workerRuns ?? {}).some(run => run.sessionId === callerSessionId && run.screeningOnly)) papers = papers.filter(eligiblePublication);
		const total = papers.length;
		if (sort === "priority") {
			const rank = { priority: 0, included: 1, pending: 2, excluded: 3 };
			papers.sort((a, b) => (rank[a.selection] ?? 9) - (rank[b.selection] ?? 9)
				|| (b.priority ?? 0) - (a.priority ?? 0)
				|| String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
		} else if (sort === "year") {
			papers.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0)
				|| String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
		}
		const start = Math.floor(offset);
		const pageRows = Number.isFinite(limit) ? papers.slice(start, start + Math.floor(limit)) : papers.slice(start);
		const rows = view === "compact" ? pageRows.map(paper => ({
			id: paper.id, title: paper.title ?? "", titleZh: paper.titleZh ?? null, type: paper.type, publicationIssue: paper.publicationIssue,
			journal: paper.journal ?? null, year: paper.year ?? null, doi: paper.doi ?? null,
			selection: paper.selection, selectionReason: paper.selectionReason, priority: paper.priority,
			relevance: paper.relevance, materialStatus: paper.material?.status ?? "missing",
			bundleId: paper.bundleId ?? null, sectionIds: paper.sectionIds,
			sources: paper.sources ?? [], createdAt: paper.createdAt
		})) : pageRows;
		return { papers: rows, total, limit: Number.isFinite(limit) ? Math.floor(limit) : null, offset: start, view };
	},

	/**
	 * 用户筛选覆盖：pending/included/excluded/priority；明确决定后清除重新纳入建议。
	 * 支持批量：paperIds 一次事务处理（expectedRevision 仅单篇 paperId 时可用）。
	 */
	async reviewSetPaperSelection({ projectId, reviewId, paperId, paperIds, selection, selectionReason, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!REVIEW_SELECTIONS.includes(selection)) throw new ReviewError("INVALID_ARGUMENT", "selection 仅支持 pending/included/excluded/priority");
		const ids = paperIds !== undefined && paperIds !== null ? paperIds : (paperId !== undefined && paperId !== null ? [paperId] : []);
		if (!Array.isArray(ids) || ids.length === 0) throw new ReviewError("INVALID_ARGUMENT", "缺少论文编号 paperId 或 paperIds");
		if (ids.some(id => typeof id !== "string" || !id)) throw new ReviewError("INVALID_ARGUMENT", "paperIds 必须是非空字符串数组");
		if (paperIds !== undefined && paperIds !== null && expectedRevision !== undefined && expectedRevision !== null) {
			throw new ReviewError("INVALID_ARGUMENT", "批量筛选不支持 expectedRevision；逐条乐观校验请改用单篇 paperId");
		}
		const uniqueIds = [...new Set(ids)];
		return this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const updated = [];
			for (const id of uniqueIds) {
				const paper = raw.papers[id];
				if (!paper || paper.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `论文 '${id}' 不在本综述文献池中`);
				expectRevision(paper, expectedRevision, "论文");
				const link = ensurePaperLink(raw, reviewId, projectId, id);
				link.selection = selection;
				if (selectionReason !== undefined) link.selectionReason = String(selectionReason ?? "");
				link.resurfaceSuggestion = null;
				bumpRevision(link);
				bumpRevision(paper);
				// I3 守恒：排除即解除全部章节用途，避免 excluded 文献残留在章节引用里。
				if (selection === "excluded") {
					for (const [linkId, splink] of Object.entries(raw.sectionPaperLinks ?? {})) {
						if (splink.reviewId === reviewId && splink.paperId === id) delete raw.sectionPaperLinks[linkId];
					}
				}
				updated.push({ paperId: id, paperLinkId: link.id, selection, selectionReason: link.selectionReason, revision: paper.revision });
			}
			return {
				paperId: uniqueIds[0], paperIds: uniqueIds, count: updated.length, updated,
				paperLinkId: updated[0].paperLinkId, selection, selectionReason: updated[0].selectionReason,
				revision: updated[0].revision, resurfaceSuggestion: null
			};
		});
	},

	/**
	 * 候选转精读（内部复用入口）：经适配器登记 awaiting-pdf 占位，成功后才写
	 * paper.bundleId/material.bundleId；已有 bundle 直接复用，不重复登记。
	 * 绝不自动下载全文；材料状态由 M05 在人工上传后更新。
	 */
	async reviewAddPaperToReading({ projectId, reviewId, paperId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(paperId, "论文编号 paperId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const paper = preview.papers[paperId];
		if (!paper || paper.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		if (paper.bundleId) return { paperId, bundleId: paper.bundleId, reportId: paper.reportId ?? null, reused: true };
		const intake = await this.reviewAdapters().search.addToReading(projectId, paper);
		if (!intake?.bundleId) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "精读登记未返回 bundleId，无法建立精读关联");
		return this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const row = raw.papers[paperId];
			if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
			if (row.bundleId) return { paperId, bundleId: row.bundleId, reportId: row.reportId ?? null, reused: true };
			row.bundleId = intake.bundleId;
			row.reportId = intake.reportId ?? null;
			row.material = { ...(row.material ?? defaultMaterial()), bundleId: intake.bundleId, updatedAt: now() };
			bumpRevision(row);
			return { paperId, bundleId: intake.bundleId, reportId: intake.reportId ?? null, reused: false };
		});
	},

	/** RIS 导入：经适配器入检索任务后走同一入池去重路径，保留外部来源。 */
	async reviewImportRis({ projectId, reviewId, text, title, taskId, workPackageId, sectionIds, purpose } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof text !== "string" || !text.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少 RIS 文本 text");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const workPackage = requireWorkPackage(preview, reviewId, workPackageId);
		const sections = resolveSectionIds(preview, reviewId, sectionIds, workPackage);
		const search = this.reviewAdapters().search;
		const imported = await search.importRis(projectId, { text, title, taskId });
		const task = imported?.task ?? await search.readTask(projectId, imported?.taskId ?? taskId).catch(() => null);
		const round = (task?.rounds ?? []).at(-1) ?? null;
		const candidates = (task?.candidates ?? []).filter(candidate => !round || (round.candidateIds ?? []).includes(candidate.id));
		const searchTaskId = task?.id ?? imported?.taskId ?? taskId ?? null;
		const roundId = round?.id ?? makeId("round");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const link = ensureSearchLink(raw, reviewId, projectId, { workPackageId, sectionIds: sections, searchTaskId, purpose: purpose ?? "RIS 导入", gapId: null });
			let added = 0;
			let duplicateCount = 0;
			const papers = [];
			const seenPaperIds = new Set();
			for (const candidate of candidates) {
				const ref = { taskId: searchTaskId, candidateId: candidate.id ?? null, roundId, workPackageId: workPackageId ?? null };
				const { paper, created } = resolvePaper(raw, review, candidate, null);
				const paperLink = linkPaper(raw, review, paper, created, {
					sources: ["ris"], candidateRefs: [ref], auto: true, resurfaceRef: ref,
					workPackageId: workPackageId ?? null, searchLinkId: link.id
				});
				for (const sectionId of sections) {
					ensureSectionPaperLink(raw, reviewId, projectId, sectionId, paper.id, { workPackageId: workPackageId ?? null, searchLinkId: link.id, relevanceReason: purpose ?? "RIS 导入" });
				}
				if (created) added += 1; else duplicateCount += 1;
				if (!seenPaperIds.has(paper.id)) {
					seenPaperIds.add(paper.id);
					papers.push(paper);
				}
				this.emitReviewEvent(raw, reviewId, "paper.linked", {
					entityId: paper.id, revision: paper.revision,
					payload: { paperId: paper.id, paperLinkId: paperLink.id, searchLinkId: link.id, searchTaskId, roundId, sectionIds, merged: !created, selection: paperLink.selection, source: "ris" }
				});
			}
			appendRound(link, { id: roundId, status: "succeeded", query: "RIS 导入", source: "ris", fetched: candidates.length, added, duplicateCount, total: imported?.imported ?? candidates.length });
			refreshMergeSuggestions(raw, reviewId, papers);
			bumpRevision(link);
			bumpRevision(review);
			return { searchTaskId, roundId, searchLinkId: link.id, imported: imported?.imported ?? candidates.length, added, duplicateCount, papers };
		});
	},

	/**
	 * 撤销一轮检索：轮次标记 undone，剥离该轮引用；仅删除无剩余引用、无精读条目、
	 * 无其他综述关联、来源纯检索且 pending/excluded 的论文。人工纳入/已读全文保留。
	 * 幂等：已撤销的轮次重复调用返回 idempotent。
	 */
	async reviewUndoSearchRound({ projectId, reviewId, roundId, searchLinkId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(roundId, "检索轮次编号 roundId");
		return this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const link = Object.values(raw.searchLinks).find(row =>
				row.reviewId === reviewId && (!searchLinkId || row.id === searchLinkId) && row.rounds.some(round => round.id === roundId));
			if (!link) throw new ReviewError("NOT_FOUND", `检索轮次 '${roundId}' 不存在`);
			const round = link.rounds.find(row => row.id === roundId);
			if (round.status === "undone") {
				return { roundId, searchLinkId: link.id, idempotent: true, removedPaperIds: [], keptPaperIds: [], removedSectionLinkCount: 0 };
			}
			const counts = undoRoundRows(raw, reviewId, link, round);
			bumpRevision(link);
			this.emitReviewEvent(raw, reviewId, "search.round_undone", {
				entityId: roundId, revision: link.revision,
				payload: { searchLinkId: link.id, searchTaskId: link.searchTaskId, ...counts }
			});
			return { roundId, searchLinkId: link.id, idempotent: false, ...counts };
		});
	},

	/**
	 * 删除综述关联的检索任务：先撤销其全部轮次（同一入池保护规则），删除检索关联，
	 * 再删除宿主检索任务（事务外）。其他综述对同一任务的关联不受影响。
	 */
	async reviewDeleteSearchTask({ projectId, reviewId, taskId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(taskId, "检索任务编号 taskId");
		const result = await this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const links = Object.values(raw.searchLinks).filter(link => link.reviewId === reviewId && link.searchTaskId === taskId);
			if (links.length === 0) throw new ReviewError("NOT_FOUND", `综述未关联检索任务 '${taskId}'`);
			const removedLinkIds = [];
			const removedPaperIds = new Set();
			let undoneRounds = 0;
			for (const link of links) {
				for (const round of link.rounds) {
					if (round.status === "undone") continue;
					const counts = undoRoundRows(raw, reviewId, link, round);
					undoneRounds += 1;
					for (const id of counts.removedPaperIds) removedPaperIds.add(id);
				}
				delete raw.searchLinks[link.id];
				removedLinkIds.push(link.id);
			}
			this.emitReviewEvent(raw, reviewId, "search.task_deleted", {
				entityId: taskId, revision: null,
				payload: { removedLinkIds, undoneRounds, removedPaperIds: [...removedPaperIds] }
			});
			return { taskId, removedLinkIds, undoneRounds, removedPaperIds: [...removedPaperIds] };
		});
		await this.reviewAdapters().search.deleteTask(projectId, taskId);
		return { ...result, deleted: true };
	},

	/**
	 * 导出筛选结果 DOI 清单：默认 included+priority；缺 DOI 的论文单独列出
	 * （missingDoi），不编造标识。lines 为可直接粘贴的逐行 DOI 文本。
	 */
	async reviewExportPaperList({ projectId, reviewId, selections, sectionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const wanted = selections ?? ["included", "priority"];
		if (!Array.isArray(wanted) || wanted.length === 0 || wanted.some(selection => !REVIEW_SELECTIONS.includes(selection))) {
			throw new ReviewError("INVALID_ARGUMENT", "selections 必须是 pending/included/excluded/priority 的非空数组");
		}
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId !== undefined && sectionId !== null) {
			const section = raw.sections[sectionId];
			if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		}
		const sectionLinks = Object.values(raw.sectionPaperLinks).filter(link => link.reviewId === reviewId);
		const dois = [];
		const missingDoi = [];
		let count = 0;
		const seenIdentity = new Set();
		for (const paper of reviewPapers(raw, reviewId)) {
			if (seenIdentity.has(identityOf(paper))) continue;
			seenIdentity.add(identityOf(paper));
			const link = findPaperLink(raw, reviewId, paper.id);
			if (!wanted.includes(link?.selection ?? "pending")) continue;
			if (sectionId !== undefined && sectionId !== null && !sectionLinks.some(row => row.paperId === paper.id && row.sectionId === sectionId)) continue;
			count += 1;
			const doi = paper.doi ? (normalizeDoi(paper.doi) || String(paper.doi).trim()) : "";
			if (doi) { if (!dois.includes(doi)) dois.push(doi); }
			else missingDoi.push({ paperId: paper.id, title: paper.title ?? "", year: paper.year ?? null });
		}
		return { reviewId, selections: wanted, count, doiCount: dois.length, dois, lines: dois.join("\n"), missingDoi };
	}
};
