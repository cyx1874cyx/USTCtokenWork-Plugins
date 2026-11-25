/**
 * iBM Lab 文献综述 — 三栏工作台的只读投影（纯函数，可单测）。
 *
 * 不读存储、不发请求；把后端契约（章节树/工作包/正文版本/文献池/待下载清单）
 * 投影为大纲状态、章节引用编号、字数与期刊封面等展示数据。右栏文献卡只列本章节
 * 实际引用的文献，编号取全文整合书目（integrate 的 bibliography）的 paperId→全局
 * 编号并按编号升序——同一论文跨章节复用同一全局编号，不重新从 1 起排。正文 md 的
 * [n] 是章节内编号，经 citationNumberMap 首次出现配对映射到 paperId，供引用点击桥接。
 */
import { expandCitationNumbers, parsePaperBlocks, stripHeadingNumber } from "./review-paper-parse.js";

/** 章节子标题（与纸张预览 h2 同序）：正文 md 的 ≤2 级标题，去掉手工编号。 */
export function sectionSubheadings(body) {
	return parsePaperBlocks(body)
		.filter(block => block.type === "heading" && block.level <= 2)
		.map(block => stripHeadingNumber(block.text));
}

/** 章节写作状态：工作包已完成优先，其次正文版本，再次工作包运行态。 */
export function sectionWritingStatus({ revision, workPackage } = {}) {
	if (workPackage?.status === "succeeded") return { key: "done", label: "已完成", tone: "ok", dot: "ok" };
	if (revision) {
		return revision.stale
			? { key: "stale", label: "待更新", tone: "warn", dot: "warn" }
			: { key: "submitted", label: "已提交", tone: "ok", dot: "ok" };
	}
	const status = workPackage?.status;
	if (status === "running") return { key: "writing", label: "撰写中", tone: "warn", dot: "warn" };
	if (status === "waiting_material") return { key: "waiting", label: "等待全文", tone: "warn", dot: "warn" };
	if (status === "failed") return { key: "failed", label: "失败", tone: "danger", dot: "danger" };
	if (status === "blocked") return { key: "blocked", label: "受阻", tone: "danger", dot: "danger" };
	return { key: "pending", label: "待撰写", tone: "muted", dot: "muted" };
}

/** 覆盖某章节的工作包（sectionIds 含该章节）。 */
export function workPackageForSection(workPackages, sectionId) {
	return (workPackages ?? []).find(wp => (wp.sectionIds ?? []).includes(sectionId)) ?? null;
}

/** 章节子树拍平（含自身），用于把子章节的文献/待获取项归并到父章节视图。 */
export function sectionSubtreeIds(section) {
	const ids = [];
	const walk = node => {
		if (!node) return;
		ids.push(node.id);
		for (const child of Array.isArray(node.children) ? node.children : []) walk(child);
	};
	walk(section);
	return ids;
}

/** 章节正文版本引用的论文 id，按首次出现顺序（段落 blocks 内引用 → 章节级引用）。 */
export function orderedCitedPaperIds(revision) {
	const seen = new Set();
	const ordered = [];
	const add = ref => {
		const id = ref?.paperId;
		if (id && !seen.has(id)) { seen.add(id); ordered.push(id); }
	};
	for (const block of revision?.blocks ?? []) for (const ref of block?.citationRefs ?? []) add(ref);
	for (const ref of revision?.citationRefs ?? []) add(ref);
	return ordered;
}

/** 正文 md 中出现的引用编号（展开区间、去重、按首次出现序）；为章节内编号，未必等于全局编号。 */
export function bodyCitationNumbers(body) {
	const seen = new Set();
	const ordered = [];
	const pattern = /\[(\d+(?:\s*[,，\-–]\s*\d+)*)\]/g;
	let match;
	while ((match = pattern.exec(String(body ?? "")))) {
		for (const number of expandCitationNumbers(match[1])) {
			if (!seen.has(number)) { seen.add(number); ordered.push(number); }
		}
	}
	return ordered;
}

/**
 * 正文 md 引用编号 → 论文 id（供正文 [n] 点击桥接到文献卡）。md 编号首次出现序与
 * citationRefs 首次出现序一一对应，故按序配对；若 md 与 refs 数量不齐（未写正文/锚点
 * 缺失），回退到 ref.number，再回退章节内序。编号值为 md 内编号，全局展示编号另取
 * globalNumberByPaperId（整合书目），两者经 paperId 关联。
 */
export function citationNumberMap(revision, body) {
	const ordered = orderedCitedPaperIds(revision);
	const numbers = bodyCitationNumbers(body);
	const map = new Map();
	if (numbers.length && numbers.length === ordered.length) {
		numbers.forEach((number, index) => map.set(number, ordered[index]));
		return map;
	}
	const refNumber = new Map();
	const collect = ref => { if (ref?.paperId && Number.isFinite(ref?.number)) refNumber.set(ref.paperId, ref.number); };
	for (const block of revision?.blocks ?? []) for (const ref of block?.citationRefs ?? []) collect(ref);
	for (const ref of revision?.citationRefs ?? []) collect(ref);
	ordered.forEach((id, index) => {
		const number = refNumber.get(id) ?? index + 1;
		if (!map.has(number)) map.set(number, id);
	});
	return map;
}

/**
 * 全文整合书目（integrate 写入 sectionId=null 的版本行 bibliography）的 paperId→全局
 * 编号；取最新一份整合版本，别名论文 id 一并指向代表编号。尚未整合时返回空 Map，
 * 右栏退回章节 md 编号。这是右栏文献卡全局编号的唯一权威来源（与导出书目一致）。
 */
export function globalNumberByPaperId(revisions) {
	const integrated = (revisions ?? [])
		.filter(row => row && row.sectionId == null && Array.isArray(row.bibliography))
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)))[0];
	const map = new Map();
	for (const entry of integrated?.bibliography ?? []) {
		if (!entry?.paperId || !Number.isFinite(entry?.number)) continue;
		map.set(entry.paperId, entry.number);
		for (const alias of entry.aliasPaperIds ?? []) map.set(alias, entry.number);
	}
	return map;
}

/**
 * 本章节右栏文献来源：只列引用论文，编号取全局书目编号（缺失时退回 md 编号、再退回
 * 章节内序），按编号升序。citeMap 为 citationNumberMap 的 md编号→paperId。
 */
export function chapterSources(citeMap, globalNumbers, papersById) {
	const mdNumberOf = new Map();
	for (const [md, paperId] of citeMap) mdNumberOf.set(paperId, md);
	return [...citeMap.values()]
		.map((paperId, index) => ({
			number: globalNumbers?.get(paperId) ?? mdNumberOf.get(paperId) ?? index + 1,
			paper: papersById?.[paperId] ?? { paperId, title: paperId }
		}))
		.sort((a, b) => a.number - b.number);
}

/** 中文-aware 字数：剔除 markdown 语法/引用标记/空白，CJK 逐字 + 拉丁按词计。 */
export function countBodyWords(text) {
	const plain = String(text ?? "")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/`[^`]*`/g, " ")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[\d+(?:\s*[,，\-–]\s*\d+)*\]/g, " ")
		.replace(/[#>*_~|]/g, " ")
		.replace(/^\s*[-+]\s+/gm, " ");
	const cjk = (plain.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length;
	const latin = (plain.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
	return cjk + latin;
}

const COVER_HUES = [168, 152, 210, 262, 190, 288, 222, 140];

/** 确定性期刊封面：冷色相族（青绿/蓝/紫）+ 大写刊名标签，同名同期刊稳定一致。 */
export function journalCover(journal) {
	const name = String(journal ?? "").trim();
	let hash = 0;
	for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
	const hue = COVER_HUES[hash % COVER_HUES.length];
	const words = name.split(/\s+/).filter(word => /^[A-Za-z]/.test(word)).slice(0, 4).map(word => word.toUpperCase());
	return { hue, label: words.length ? words.join(" ") : "JOURNAL", words: words.length ? words : ["JOURNAL"] };
}

/** 待获取清单中归属给定章节集合的条目（sections[].id 或 sectionIds 命中）。 */
export function downloadItemsForSections(download, sectionIds) {
	const ids = new Set(sectionIds ?? []);
	return (download?.items ?? []).filter(item =>
		(item.sections ?? []).some(section => ids.has(section.id)) ||
		(item.sectionIds ?? []).some(id => ids.has(id)));
}

/** 文献池行是否已阅读全文（材料就绪）。 */
export function hasFulltext(paper) {
	return paper?.material?.status === "ready" || paper?.material?.sourceLevel === "fulltext";
}

/** 千分位字数展示。 */
export function formatWordCount(count) {
	return Number(count ?? 0).toLocaleString("en-US");
}