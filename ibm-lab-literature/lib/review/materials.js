import { legacyTypes, materialGroup, proposalSources, publicationIssue } from "./publication.js";
/**
 * iBM Lab 文献综述 — 人工全文准备与上传唤醒（M05，批次 B）。契约见 contracts.js。
 *
 * 全文下载一律人工：本模块只维护待下载清单、接收用户上传、匹配归档与唤醒任务，
 * 绝不自动下载全文，也不提供模型工具（材料准备由用户驱动）。
 *
 * paper.material 由 M05 独占写入（M04 只初始化 missing/abstract）。基础字段
 * {status, sourceLevel, bundleId, materialHash, siStatus, updatedAt} 语义冻结；
 * M05 扩展字段一律放在 material 内部：
 *   uploadFileName    最近一次人工上传的原始文件名
 *   uploadBundleId    等待用户确认归属的上传条目（身份冲突/未匹配时保留）
 *   matchCandidates   [{paperId, bundleId, title, doi, year, score, strong, reason}] 待用户选择
 *   error             {code, stage, message}；stage: upload|match|parse|availability
 *   reason            用户标记无法获取/跳过的原因
 *   identityConfirmed 用户已明确确认归属（显式关联后不因元数据差异回退 matching）
 *   mdPath/siMdPath   材料 Markdown 路径（供 M06 精读复用）
 * 论文行不新增顶层 materialStatus 字段；运行状态一律由 M03 调度器判定。
 *
 * 事务规则：宿主异步调用（上传/解析重试/精读条目/条目去重/适配器读取）全部在
 * reviewStore().mutate 之外；事务内只做纯函数派生、状态落盘、expectRevision/bumpRevision
 * 与 emitReviewEvent。材料完全就绪后在事务内把受影响的 waiting_material 工作包置回
 * ready，再在事务外调用冻结的 this.reviewSchedule(projectId, reviewId)（幂等：paused
 * 不调度，依赖未满足的工作包不会被领取）。
 *
 * v1 无后台轮询：材料状态在清单/关联/上传/重试时按当前条目状态刷新（refresh-on-read），
 * 前端在 waiting_material 期间轮询待下载清单即可推进解析状态。
 */

import { createReviewGap, normalizeDoi, normalizedPaperTitle, ReviewError, reviewStage } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { titleSimilarity } from "./pool.js";

/** 标题相似阈值：只产生候选建议，绝不参与自动绑定（自动绑定只认强标识）。 */
const SUGGESTION_THRESHOLD = 0.8;
const MAX_CANDIDATES = 5;
/** 用户明确决定（无法获取/跳过）：刷新不得自动翻转，只有再次上传/关联才可覆盖。 */
const USER_DECISION_STATUSES = new Set(["unavailable", "skipped"]);
const FAILED_STATUSES = new Set(["parse_failed", "unavailable", "skipped"]);
const PARSE_PENDING_STATUSES = new Set(["queued", "running"]);
const MATERIAL_KINDS = Object.freeze(["pdf", "si"]);

function now() {
	return new Date().toISOString();
}

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function requireText(value, label) {
	if (typeof value !== "string" || !value.trim()) throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value.trim();
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function unique(values) {
	return [...new Set(values.filter(value => value !== undefined && value !== null && value !== ""))];
}

/** 材料字段缺省形状（与 M04 defaultMaterial 一致）：只用于读取兜底，不写回论文行。 */
function emptyMaterial() {
	return { status: "missing", sourceLevel: "abstract", bundleId: null, materialHash: null, siStatus: null, updatedAt: now() };
}

function canonicalJson(value) {
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
	if (isPlainObject(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
	return JSON.stringify(value ?? null);
}

/** 材料是否实质变化（忽略 updatedAt）：避免每次轮询都产生 revision 与事件噪声。 */
function materialEquals(left, right) {
	if (!left || !right) return false;
	const strip = row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "updatedAt"));
	return canonicalJson(strip(left)) === canonicalJson(strip(right));
}

function finalizeMaterial(next, current) {
	if (current && materialEquals(next, current)) return current;
	return { ...next, updatedAt: now() };
}

/** null 需求等价于 {fulltext:true, si:false}（M04 冻结约定）。 */
export function normalizeMaterialRequirement(requirement) {
	if (!isPlainObject(requirement)) return { fulltext: true, si: false };
	return { fulltext: requirement.fulltext !== false, si: requirement.si === true };
}

/** 完全就绪：全文 ready 且（需要 SI 时）SI 也 ready（M05-06）。 */
export function isMaterialFullyReady(material, requirement) {
	const req = normalizeMaterialRequirement(requirement);
	if (!material || material.status !== "ready") return false;
	if (req.fulltext === false) return true;
	return !req.si || material.siStatus === "ready";
}

/**
 * 强标识关系：规范化 DOI 相等，或任一方缺 DOI 时规范化标题相等且年份相等 → match；
 * 双方 DOI 不同、或双方标题不同、或同标题不同年份 → conflict；证据不足 → unknown。
 * 标题相似（Dice）只用于候选建议，不在此判定身份。
 */
export function materialIdentityRelation(paper, meta) {
	const leftDoi = normalizeDoi(paper?.doi);
	const rightDoi = normalizeDoi(meta?.doi);
	if (leftDoi && rightDoi) return leftDoi === rightDoi ? "match" : "conflict";
	const leftTitle = normalizedPaperTitle(paper?.title);
	const rightTitle = normalizedPaperTitle(meta?.title);
	const sameTitle = leftTitle.length > 0 && leftTitle === rightTitle;
	const leftYear = paper?.year ?? null;
	const rightYear = meta?.year ?? null;
	const sameYear = leftYear !== null && rightYear !== null && String(leftYear) === String(rightYear);
	if (sameTitle && sameYear) return "match";
	if (leftTitle && rightTitle && !sameTitle) return "conflict";
	if (sameTitle && leftYear !== null && rightYear !== null && !sameYear) return "conflict";
	return "unknown";
}

/** 显式关联时的身份冲突提示：双方 DOI 都在且不同（用户可纠正，AC05-03）。 */
export function identityConflictFlag(paper, meta) {
	const left = normalizeDoi(paper?.doi);
	const right = normalizeDoi(meta?.doi);
	return Boolean(left && right && left !== right);
}

function doiConflicts(paper, meta) {
	return identityConflictFlag(paper, meta);
}

function candidateRow(paper, bundle, { strong, score, reason }) {
	return {
		paperId: paper?.id ?? null,
		revision: paper?.revision ?? null,
		bundleId: bundle?.id ?? null,
		title: bundle?.title ?? paper?.title ?? "",
		doi: bundle?.doi ?? paper?.doi ?? null,
		year: bundle?.year ?? paper?.year ?? null,
		paperTitle: paper?.title ?? "",
		paperDoi: paper?.doi ?? null,
		paperYear: paper?.year ?? null,
		score,
		strong: Boolean(strong),
		reason
	};
}

function similarityScore(left, right) {
	return Number(titleSimilarity(left, right).toFixed(4));
}

/**
 * 未指定目标的上传：在文献池内找强标识候选。唯一强标识才自动绑定；
 * 零个或多个都返回候选（含标题相似建议），绝不静默绑定（M05-03）。
 */
export function poolMatchCandidates(papers, bundle) {
	const strong = [];
	const suggestions = [];
	for (const paper of papers ?? []) {
		const relation = materialIdentityRelation(paper, bundle);
		const score = relation === "match" ? 1 : similarityScore(paper?.title, bundle?.title);
		if (relation === "match") {
			strong.push(candidateRow(paper, bundle, { strong: true, score: 1, reason: "强标识一致（规范化 DOI，或标题与年份一致），可自动归档" }));
			continue;
		}
		if (doiConflicts(paper, bundle) || score < SUGGESTION_THRESHOLD) continue;
		suggestions.push(candidateRow(paper, bundle, { strong: false, score, reason: `标题高度相似（${score.toFixed(2)}）但强标识不足以判定，请人工确认归属` }));
	}
	const byScore = (a, b) => b.score - a.score || String(a.paperId).localeCompare(String(b.paperId));
	strong.sort(byScore);
	suggestions.sort(byScore);
	return { strong, suggestions: suggestions.slice(0, MAX_CANDIDATES) };
}

/** 指定目标上传/刷新出现身份冲突：上传条目排第一，其余为课题内相似条目建议。 */
export function bundleMatchCandidates(paper, primaryBundle, bundles = []) {
	const rows = [];
	const seen = new Set();
	const push = (bundle, strong, score, reason) => {
		if (!bundle || seen.has(bundle.id) || rows.length >= MAX_CANDIDATES) return;
		seen.add(bundle.id);
		rows.push(candidateRow(paper, bundle, { strong, score, reason }));
	};
	if (primaryBundle) {
		const strong = materialIdentityRelation(paper, primaryBundle) === "match";
		push(primaryBundle, strong, strong ? 1 : similarityScore(paper?.title, primaryBundle.title),
			strong ? "强标识一致，可归档到该论文" : "本次上传的条目：书目信息与目标论文不一致，请确认归属");
	}
	const others = (bundles ?? [])
		.filter(bundle => bundle && bundle.id !== primaryBundle?.id && !bundle.mergedInto && bundle.pdfPath
			&& !["si", "non-paper"].includes(bundle.pdfIntake?.kind)
			&& !PARSE_PENDING_STATUSES.has(bundle.pdfIntake?.status) && bundle.pdfIntake?.status !== "rejected")
		.map(bundle => ({ bundle, relation: materialIdentityRelation(paper, bundle), score: similarityScore(paper?.title, bundle.title) }))
		.filter(row => !doiConflicts(paper, row.bundle) && (row.relation === "match" || row.score >= SUGGESTION_THRESHOLD))
		.sort((a, b) => Number(b.relation === "match") - Number(a.relation === "match") || b.score - a.score || a.bundle.id.localeCompare(b.bundle.id));
	for (const row of others) {
		push(row.bundle, row.relation === "match", row.relation === "match" ? 1 : row.score,
			row.relation === "match" ? "强标识一致，可归档到该论文" : `标题高度相似（${row.score.toFixed(2)}），请人工确认归属`);
	}
	return rows;
}

/** 可参与自动回填的条目：未合并、有正文文件、非 SI/非论文、不在解析排队或被拒。 */
function backfillableBundle(bundle) {
	return Boolean(bundle && !bundle.mergedInto && (bundle.pdfPath || bundle.paperMdPath)
		&& !["si", "non-paper"].includes(bundle.pdfIntake?.kind)
		&& !PARSE_PENDING_STATUSES.has(bundle.pdfIntake?.status) && bundle.pdfIntake?.status !== "rejected");
}

/**
 * bundleId 回填（纯函数）：论文未绑定且非用户明确决定（unavailable/skipped）时，
 * 在课题条目里找唯一强标识匹配。零个或多个强标识都返回 null——绝不静默绑定歧义目标。
 * 覆盖「PDF 从精读面板上传、未带 paperId」的场景：刷新与全文门控共用同一判定。
 */
export function backfillBundleForPaper(paper, bundles) {
	if (!paper || paper.bundleId || USER_DECISION_STATUSES.has(paper.material?.status)) return null;
	const matches = (bundles ?? []).filter(bundle => backfillableBundle(bundle) && materialIdentityRelation(paper, bundle) === "match");
	return matches.length === 1 ? matches[0] : null;
}

/**
 * 从当前条目状态派生材料（纯函数，可在事务内对最新论文行重算）。
 * 阶段区分（M05-04）：uploading（文件已存，解析排队/运行）→ matching（解析完成但归属未定）
 * → ready；parse_failed 可独立重试。用户标记的 unavailable/skipped 不被刷新翻转。
 */
export function deriveMaterialState({ paper, material, requirement, bundle, adapterMaterial, matchCandidates = [], patch = null, reset = false } = {}) {
	const current = isPlainObject(material) ? material : null;
	const base = current ?? emptyMaterial();
	const req = normalizeMaterialRequirement(requirement);
	const next = { ...base, ...(isPlainObject(patch) ? patch : {}) };
	// 用户明确决定优先：只有显式上传/关联（reset）才能覆盖。
	if (!reset && USER_DECISION_STATUSES.has(base.status)) return base;
	const pending = Array.isArray(next.matchCandidates) ? next.matchCandidates : [];
	// 候选既可能已落在材料里（轮询刷新），也可能由本次调用传入（上传/关联当次）。
	const hasPending = pending.length > 0 || matchCandidates.length > 0;
	const keepMatching = (sourceLevel = "abstract") => {
		next.status = "matching";
		next.sourceLevel = sourceLevel;
		next.error = { code: "INVALID_ARGUMENT", stage: "match", message: "上传文件与目标论文的书目信息不一致，请确认归属后再归档" };
		if (!Array.isArray(next.matchCandidates) || next.matchCandidates.length === 0) next.matchCandidates = matchCandidates;
	};

	if (!bundle) {
		next.bundleId = null;
		next.materialHash = null;
		next.mdPath = null;
		next.siMdPath = null;
		next.siStatus = null;
		next.sourceLevel = "abstract";
		// 无条目时尊重适配器脚本（测试替身可按论文直接给定材料状态）。
		const scripted = adapterMaterial && adapterMaterial.status && adapterMaterial.status !== "missing" ? adapterMaterial : null;
		if (scripted && !hasPending) {
			next.status = scripted.status;
			next.sourceLevel = scripted.sourceLevel ?? "abstract";
			next.bundleId = scripted.bundleId ?? null;
			next.materialHash = scripted.materialHash ?? null;
			next.mdPath = scripted.mdPath ?? null;
			next.siMdPath = scripted.siMdPath ?? null;
			next.siStatus = scripted.siStatus ?? (req.si ? "missing" : null);
			next.error = null;
			next.matchCandidates = [];
			return finalizeMaterial(next, current);
		}
		if (hasPending) keepMatching();
		else {
			next.status = "missing";
			next.error = null;
			next.matchCandidates = [];
			next.siStatus = null;
		}
		return finalizeMaterial(next, current);
	}

	const intake = isPlainObject(bundle.pdfIntake) ? bundle.pdfIntake : null;
	const hasSi = Boolean(bundle.siPath || bundle.siMdPath);
	const hasFulltext = Boolean(bundle.pdfPath || bundle.sourceMapPath || bundle.paperMdPath);
	const siStatus = hasSi ? "ready" : (req.si ? "missing" : null);
	next.bundleId = bundle.id;
	next.materialHash = bundle.pdfSha256 ?? adapterMaterial?.materialHash ?? null;
	next.mdPath = bundle.paperMdPath ?? adapterMaterial?.mdPath ?? null;
	next.siMdPath = bundle.siMdPath ?? adapterMaterial?.siMdPath ?? null;
	next.siStatus = siStatus;

	if (intake && PARSE_PENDING_STATUSES.has(intake.status)) {
		next.status = "uploading";
		next.sourceLevel = "abstract";
		next.error = null;
		next.matchCandidates = [];
		return finalizeMaterial(next, current);
	}
	if (intake && (intake.status === "failed" || intake.status === "rejected" || intake.kind === "non-paper")) {
		const rejected = intake.status === "rejected" || intake.kind === "non-paper";
		next.status = "parse_failed";
		next.sourceLevel = "abstract";
		next.error = {
			code: "PARSE_FAILED",
			stage: "parse",
			message: intake.error || (rejected ? "文件被识别为非论文，未加入精读文献；请确认文件内容后重试识别" : "文献信息识别失败，请重试识别")
		};
		next.matchCandidates = [];
		return finalizeMaterial(next, current);
	}
	if (!hasFulltext) {
		// 仅有 SI：SI 就绪但正文仍缺，论文继续留在待下载清单。
		next.sourceLevel = hasSi ? "supplement" : "abstract";
		next.error = null;
		if (hasPending) keepMatching(hasSi ? "supplement" : "abstract");
		else {
			next.status = "missing";
			next.matchCandidates = [];
		}
		return finalizeMaterial(next, current);
	}
	const relation = materialIdentityRelation(paper, bundle);
	// 另有一份上传条目在等用户确认归属（uploadBundleId ≠ 当前绑定）：保持 matching，
	// 已绑定的正文不被本次冲突上传覆盖；用户确认（reset）后才清除候选。
	const pendingUpload = !reset && hasPending && typeof next.uploadBundleId === "string"
		&& next.uploadBundleId.length > 0 && next.uploadBundleId !== bundle.id;
	if (pendingUpload || (relation === "conflict" && !reset && next.identityConfirmed !== true)) {
		keepMatching(hasFulltext ? "fulltext" : "abstract");
		return finalizeMaterial(next, current);
	}
	next.status = "ready";
	next.sourceLevel = "fulltext";
	next.error = null;
	next.matchCandidates = [];
	if (reset) next.identityConfirmed = true;
	return finalizeMaterial(next, current);
}

function identityOf(paper) {
	return paper.identityKey ?? `${paper.doi ?? ""}|${paper.title ?? ""}|${paper.year ?? ""}`;
}

function findPaperLink(raw, reviewId, paperId) {
	return Object.values(raw.paperLinks ?? {}).find(link => link.reviewId === reviewId && link.paperId === paperId) ?? null;
}

/** 综述文献池论文（含跨综述关联兜底），按身份防御性去重，createdAt/id 稳定排序。 */
export function poolPapers(raw, reviewId) {
	const linked = new Set(Object.values(raw.paperLinks ?? {}).filter(link => link.reviewId === reviewId).map(link => link.paperId));
	const rows = Object.values(raw.papers ?? {}).filter(paper => paper.reviewId === reviewId || linked.has(paper.id));
	rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
	const byIdentity = new Map();
	for (const paper of rows) if (!byIdentity.has(identityOf(paper))) byIdentity.set(identityOf(paper), paper);
	return [...byIdentity.values()];
}

/**
 * 材料就绪受影响的工作包（纯函数）：本综述内 waiting_material 且章节与论文的
 * sectionPaperLinks 相交，或 id 出现在 paperLink.workPackageIds。依赖是否满足由
 * M03 调度器判定，本模块不绕过。
 */
export function affectedWaitingWorkPackages(raw, reviewId, paper) {
	// 申请书阶段不依赖全文：材料就绪绝不复位工作包、不触发全文写作（第二阶段）。
	if (reviewStage(raw.reviews?.[reviewId]) === "proposal") return [];
	const sectionIds = new Set(Object.values(raw.sectionPaperLinks ?? {})
		.filter(link => link.reviewId === reviewId && link.paperId === paper.id).map(link => link.sectionId));
	const link = findPaperLink(raw, reviewId, paper.id);
	const workPackageIds = new Set(link?.workPackageIds ?? []);
	return Object.values(raw.workPackages ?? {}).filter(wp => wp.reviewId === reviewId && !wp.deleted && wp.status === "waiting_material"
		&& ((wp.sectionIds ?? []).some(id => sectionIds.has(id)) || workPackageIds.has(wp.id)));
}

/** 待下载清单行（纯函数）：纳入/优先/待定且未完全就绪的唯一论文；排序 priority 降序 + createdAt。 */
export function downloadListRows(raw, reviewId, { includeUnavailable = false } = {}) {
	const sources = proposalSources(raw, reviewId);
	const paperLinkByPaperId = new Map();
	for (const link of Object.values(raw.paperLinks ?? {})) {
		if (link && link.reviewId === reviewId && !paperLinkByPaperId.has(link.paperId)) {
			paperLinkByPaperId.set(link.paperId, link);
		}
	}
	const sectionLinksByPaperId = new Map();
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (!link || link.reviewId !== reviewId) continue;
		let bucket = sectionLinksByPaperId.get(link.paperId);
		if (!bucket) { bucket = []; sectionLinksByPaperId.set(link.paperId, bucket); }
		bucket.push(link);
	}
	const rows = [];
	for (const paper of poolPapers(raw, reviewId)) {
		const link = paperLinkByPaperId.get(paper.id) ?? null;
		const selection = link?.selection ?? "pending";
		// Raw search hits are not a request for the user to obtain a paper.
		if (!["included", "priority"].includes(selection)) continue;
		const group = materialGroup(paper, sources);
		if (group !== "core" && !(includeUnavailable && group === "skipped" && (!sources || sources.has(paper.id)))) continue;
		const requirement = normalizeMaterialRequirement(link?.materialRequirement);
		const material = isPlainObject(paper.material) ? paper.material : emptyMaterial();
		if (isMaterialFullyReady(material, requirement)) continue;
		if (!includeUnavailable && USER_DECISION_STATUSES.has(material.status)) continue;
		const paperSectionLinks = sectionLinksByPaperId.get(paper.id) ?? [];
		const paperSectionIds = unique(paperSectionLinks.map(row => row.sectionId));
		const searchLinkIds = unique([
			...(link?.searchLinkIds ?? []),
			...paperSectionLinks.flatMap(row => row.searchLinkIds ?? [])
		]);
		const purposes = unique(searchLinkIds.map(id => raw.searchLinks?.[id]?.purpose ?? ""));
		const doi = paper.doi ?? null;
		rows.push({
			paperId: paper.id,
			revision: paper.revision,
			title: paper.title ?? "",
			titleZh: paper.titleZh ?? null,
			summaryZh: paper.summaryZh ?? null,
			doi,
			authors: Array.isArray(paper.authors) ? paper.authors : [],
			year: paper.year ?? null,
			journal: paper.journal ?? null,
			sourceUrl: paper.sourceUrl || (doi ? `https://doi.org/${doi}` : null),
			purpose: purposes.join("；"),
			selectionReason: link?.selectionReason ?? "",
			sectionIds: paperSectionIds,
			sections: paperSectionIds.map(id => ({ id, title: raw.sections?.[id]?.title ?? "" })),
			priority: Number.isFinite(link?.priority) ? link.priority : 0,
			selection,
			materialRequirement: requirement,
			material,
			bundleId: paper.bundleId ?? material.bundleId ?? null,
			createdAt: paper.createdAt,
			needsFulltext: requirement.fulltext !== false && material.status !== "ready",
			needsSi: requirement.si === true && material.siStatus !== "ready"
		});
	}
	return rows.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
		|| String(a.createdAt).localeCompare(String(b.createdAt))
		|| a.paperId.localeCompare(b.paperId));
}

/** 宿主上传/条目错误映射为稳定业务错误码，原始中文提示保留给用户。 */
function hostMaterialError(error, fallbackMessage) {
	if (error instanceof ReviewError) return error;
	const message = String(error?.message ?? error ?? fallbackMessage);
	if (/不存在|不属于|not found|belongs to another/.test(message)) return new ReviewError("NOT_FOUND", message);
	// 文件本身不合格（类型/损坏/过小/超限）与状态前置条件不满足都属用户可纠正的输入问题。
	if (/请选择|损坏|格式|已有 SI|正在识别|无效|不是有效|过小|不完整|安全上限|没有上传识别任务|尚未完成|已更新|invalid|必须/.test(message)) {
		return new ReviewError("INVALID_ARGUMENT", message);
	}
	return new ReviewError("DEPENDENCY_UNAVAILABLE", message);
}

export const reviewMaterialMethods = {
	/**
	 * 待下载清单（M05-01）：集中列出仍需人工准备全文/补充材料的池内论文。
	 * 读取即刷新（refresh-on-read）：按当前条目状态派生材料， newly ready 触发唤醒。
	 * unavailable/skipped 默认不再重复索要（AC05-05），includeUnavailable=true 才列出。
	 */
	async reviewGetDownloadList({ projectId, reviewId, includeUnavailable = false } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof includeUnavailable !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "includeUnavailable 必须是布尔值");
		await this.reviewRefreshMaterials(projectId, reviewId);
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const items = downloadListRows(raw, reviewId, { includeUnavailable });
		const waitingWorkPackageIds = Object.values(raw.workPackages ?? {})
			.filter(wp => wp.reviewId === reviewId && !wp.deleted && wp.status === "waiting_material").map(wp => wp.id);
		const sources = proposalSources(raw, reviewId);
		const scope = {};
		for (const link of Object.values(raw.paperLinks ?? {})) {
			const paper = raw.papers[link.paperId];
			if (paper && link.reviewId === reviewId && ["priority", "included"].includes(link.selection))
				scope[paper.id] = { group: materialGroup(paper, sources), issue: publicationIssue(paper), type: paper.type };
		}
		return { reviewId, runStatus: review.runStatus, items, scope, total: items.length, includeUnavailable, waitingWorkPackageIds };
	},

	/**
	 * 一键把「待获取文献」（文献池与待下载清单的并集）加入精读文件夹（用户驱动，
	 * 前端「在文献精读中打开」）：在精读模块创建或复用同名文件夹，逐篇登记
	 * awaiting-pdf 占位条目并归入该文件夹。绝不自动下载全文；单篇登记失败不阻断
	 * 其余条目，结果逐篇返回供界面提示。
	 */
	async reviewAddPendingToReading({ projectId, reviewId, folderName, paperIds } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (folderName !== undefined && folderName !== null && typeof folderName !== "string") {
			throw new ReviewError("INVALID_ARGUMENT", "folderName 必须是字符串");
		}
		if (paperIds !== undefined && paperIds !== null
			&& (!Array.isArray(paperIds) || paperIds.some(id => typeof id !== "string" || !id.trim()))) {
			throw new ReviewError("INVALID_ARGUMENT", "paperIds 必须是论文编号数组");
		}
		await this.reviewRefreshMaterials(projectId, reviewId);
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const selected = paperIds?.length ? new Set(paperIds) : null;
		const all = poolPapers(raw, reviewId);
		const requested = selected ?? (proposalSources(raw, reviewId) ? new Set(downloadListRows(raw, reviewId).map(item => item.paperId)) : null);
		const papers = requested ? all.filter(paper => requested.has(paper.id)) : all;
		if (selected && papers.length !== selected.size) {
			throw new ReviewError("NOT_FOUND", "部分论文不属于该综述的待获取文献");
		}
		if (papers.length === 0) {
			return { reviewId, folderId: null, folderName: null, folderCreated: false, total: 0, added: 0, failed: [] };
		}
		if (typeof this.saveReadingFolder !== "function" || typeof this.classifyReadingReport !== "function") {
			throw new ReviewError("DEPENDENCY_UNAVAILABLE", "精读文件夹功能不可用，请在精读模块中手动归档");
		}
		const safeTitle = String(review.title ?? "").replace(/[\\/\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim() || "未命名综述";
		const name = String(folderName ?? "").trim() || `综述·${safeTitle}·待获取文献`;
		const folderNameFinal = name.length > 80 ? `${name.slice(0, 79)}…` : name;
		const existed = this.listReadingFolders(projectId).some(folder => folder.name.toLocaleLowerCase() === folderNameFinal.toLocaleLowerCase());
		const folder = await this.saveReadingFolder({ projectId, name: folderNameFinal });

		const links = [];
		const failed = [];
		const CONCURRENCY = 6;
		for (let i = 0; i < papers.length; i += CONCURRENCY) {
			const batch = papers.slice(i, i + CONCURRENCY);
			await Promise.all(batch.map(async paper => {
				const paperId = paper.id;
				try {
					const intake = await this.reviewAdapters().search.addToReading(projectId, paper);
					if (!intake?.bundleId) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "精读登记未返回条目");
					links.push({ paperId, title: paper.title || paperId, bundleId: intake.bundleId, reportId: intake.reportId ?? null });
				} catch (error) {
					failed.push({ paperId, title: paper.title || paperId, message: error?.message ?? String(error) });
				}
			}));
		}
		const reportLinks = links.filter(link => link.reportId);
		if (reportLinks.length > 0) {
			if (typeof this.classifyReadingReportsBatch === "function") {
				try {
					const batchRes = await this.classifyReadingReportsBatch({
						projectId,
						reportIds: reportLinks.map(link => link.reportId),
						folderId: folder.id,
						reason: "综述待获取文献",
						source: "human"
					});
					const byReportId = new Map(reportLinks.map(link => [link.reportId, link]));
					for (const err of batchRes?.failed ?? []) {
						const link = byReportId.get(err.reportId);
						failed.push({ paperId: link?.paperId ?? err.reportId, title: link?.title ?? err.reportId, message: `已加入精读但归档失败：${err.message}` });
					}
				} catch (error) {
					for (const link of reportLinks) {
						failed.push({ paperId: link.paperId, title: link.title, message: `已加入精读但归档失败：${error?.message ?? error}` });
					}
				}
			} else {
				for (const link of reportLinks) {
					try {
						await this.classifyReadingReport({ projectId, reportId: link.reportId, folderId: folder.id, reason: "综述待获取文献", source: "human" });
					} catch (error) {
						failed.push({ paperId: link.paperId, title: link.title, message: `已加入精读但归档失败：${error?.message ?? error}` });
					}
				}
			}
		}
		if (links.length > 0) {
			await this.reviewStore().mutate(projectId, disk => {
				this.requireReview(disk, reviewId);
				for (const link of links) {
					const paper = disk.papers?.[link.paperId];
					if (!paper) continue;
					paper.bundleId = link.bundleId;
					paper.reportId = link.reportId;
					paper.material = { ...(paper.material ?? {}), bundleId: link.bundleId, updatedAt: now() };
					bumpRevision(paper);
				}
			});
		}
		return { reviewId, folderId: folder.id, folderName: folder.name, folderCreated: !existed, total: papers.length, added: links.length, bundleIds: links.map(link => link.bundleId), failed };
	},

	/**
	 * 人工上传单个文件（批量由调用方循环；绝不自动下载）。
	 * 指定 paperId：确保论文有精读占位条目 → 宿主上传（pdf 走 uploadReadingPdf，
	 * si 走 uploadReadingSi 归档到同一正文条目）→ 身份冲突不静默绑定（matching +
	 * matchCandidates，上传条目排第一），否则绑定并刷新阶段。
	 * 未指定 paperId：上传后按强标识在池内匹配，唯一命中才绑定，零/多个返回候选。
	 */
	async reviewUploadMaterial({ projectId, reviewId, paperId, name, base64, kind = "pdf", replace = false, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const fileName = requireText(name, "上传文件名 name");
		if (typeof base64 !== "string" || !base64.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少上传文件内容 base64");
		if (!MATERIAL_KINDS.includes(kind)) throw new ReviewError("INVALID_ARGUMENT", "kind 仅支持 pdf（正文）或 si（补充材料）");
		if (replace !== undefined && replace !== null && typeof replace !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "replace 必须是布尔值");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		let paper = null;
		if (paperId !== undefined && paperId !== null) {
			requireId(paperId, "论文编号 paperId");
			paper = preview.papers[paperId];
			if (!paper || (paper.reviewId !== reviewId && !findPaperLink(preview, reviewId, paperId))) {
				throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
			}
			expectRevision(paper, expectedRevision, "论文");
		}

		// 宿主异步调用一律在事务外。正文上传由宿主新建条目（重复字节自动复用），
		// 只有 SI 需要归档到已有条目：论文尚无条目时先建元数据占位（awaiting-pdf，不下载全文）。
		let placeholderId = paper?.bundleId ?? null;
		if (paper && kind === "si" && !placeholderId) {
			if (!paper.title) throw new ReviewError("INVALID_ARGUMENT", "论文缺少题名，无法建立精读占位条目；请先补齐元数据或改用关联已有全文");
			try {
				const intake = await this.intakePaperMetadata(projectId, {
					sourceType: "publisher", sourceUrl: paper.sourceUrl, title: paper.title, authors: paper.authors,
					doi: paper.doi, journal: paper.journal, year: paper.year, volume: paper.volume, issue: paper.issue,
					pages: paper.pages, abstract: paper.abstract, summary: paper.abstract
				}, "review");
				placeholderId = intake?.bundle?.id ?? null;
			} catch (error) {
				throw hostMaterialError(error, "建立精读占位条目失败");
			}
			if (!placeholderId) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "建立精读占位条目失败，无法归档补充材料");
		}

		let uploaded;
		try {
			// SI 必须归档到已知的正文条目；未指定目标时先按正文上传，由宿主识别后归类 SI。
			uploaded = kind === "si" && paper
				? await this.uploadReadingSi({ projectId, bundleId: placeholderId, name: fileName, base64, replace: replace === true })
				: await this.uploadReadingPdf({ projectId, name: fileName, base64 });
		} catch (error) {
			throw hostMaterialError(error, "上传文献文件失败");
		}
		const bundle = uploaded?.bundle;
		if (!bundle?.id) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "上传未返回文献条目，无法归档材料");
		const reused = Boolean(uploaded.reused);

		// 未指定目标：强标识唯一命中才自动绑定，其余交用户选择（M05-03）。
		if (!paper) {
			const candidates = poolMatchCandidates(poolPapers(preview, reviewId), bundle);
			if (candidates.strong.length === 1) {
				const attached = await this.reviewAttachMaterial({ projectId, reviewId, paperId: candidates.strong[0].paperId, bundleId: bundle.id });
				return { ...attached, reused, candidates: [] };
			}
			const rows = [...candidates.strong, ...candidates.suggestions].slice(0, MAX_CANDIDATES);
			return {
				paperId: null, bundleId: bundle.id, status: "matching", reused, candidates: rows,
				message: rows.length > 0
					? "上传成功，但无法唯一确定所属论文；请从候选中选择目标论文后确认归档"
					: "上传成功，暂未找到可匹配的池内论文；解析完成后可再次上传同一文件或手工关联到目标论文"
			};
		}

		const settled = !PARSE_PENDING_STATUSES.has(bundle.pdfIntake?.status);
		const conflict = settled && materialIdentityRelation(paper, bundle) === "conflict";
		if (conflict) {
			// 不静默绑定：paper.bundleId 保持不变，冲突文件只记为 uploadBundleId + 候选，
			// 等用户经 reviewAttachMaterial 明确确认归属后才归档。
			const rows = bundleMatchCandidates(paper, bundle, this.listBundles(projectId));
			await this.reviewRefreshMaterials(projectId, reviewId, {
				[paper.id]: { patch: { uploadFileName: fileName, uploadBundleId: bundle.id, matchCandidates: rows, error: null } }
			});
			const raw = await this.reviewStore().snapshot(projectId);
			return {
				paperId: paper.id, bundleId: bundle.id, status: raw.papers[paper.id]?.material?.status ?? "matching",
				reused, candidates: rows, identityConflict: true,
				message: "上传文件的书目信息与目标论文不一致，未自动归档；请确认候选后手工关联"
			};
		}

		const report = await this.ensureReadingEntry(projectId, bundle.id);
		await this._reviewDedupMaterialEntries(projectId);
		const canonicalId = this.getBundle(bundle.id)?.id ?? bundle.id;
		await this.reviewRefreshMaterials(projectId, reviewId, {
			[paper.id]: {
				bundleId: canonicalId, reportId: report?.id ?? null, reset: true,
				patch: { uploadFileName: fileName, uploadBundleId: null, matchCandidates: [], error: null }
			}
		});
		const raw = await this.reviewStore().snapshot(projectId);
		const material = raw.papers[paper.id]?.material ?? emptyMaterial();
		return {
			paperId: paper.id, bundleId: canonicalId, reportId: report?.id ?? null, status: material.status,
			material, reused, identityConflict: identityConflictFlag(paper, bundle), candidates: []
		};
	},

	/**
	 * 显式关联已有课题条目到池内论文（M05-02，也用于确认匹配候选）。
	 * 这是用户决定：元数据不同也允许关联，双方 DOI 不同则返回 identityConflict:true
	 * 供界面提示纠正；关联后记 identityConfirmed，刷新不再回退 matching。
	 */
	async reviewAttachMaterial({ projectId, reviewId, paperId, bundleId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(paperId, "论文编号 paperId");
		requireId(bundleId, "文献条目编号 bundleId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const paper = preview.papers[paperId];
		if (!paper || (paper.reviewId !== reviewId && !findPaperLink(preview, reviewId, paperId))) {
			throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		}
		expectRevision(paper, expectedRevision, "论文");
		const bundle = this.getBundle(bundleId);
		if (!bundle || bundle.projectId !== projectId) throw new ReviewError("NOT_FOUND", `文献条目 '${bundleId}' 不存在或不属于当前课题`);
		const conflict = identityConflictFlag(paper, bundle);

		// 宿主异步调用在事务外：精读条目幂等复用 + 条目去重（占位与上传条目合并）。
		const report = await this.ensureReadingEntry(projectId, bundle.id);
		await this._reviewDedupMaterialEntries(projectId);
		const canonicalId = this.getBundle(bundle.id)?.id ?? bundle.id;
		const refreshed = await this.reviewRefreshMaterials(projectId, reviewId, {
			[paper.id]: {
				bundleId: canonicalId, reportId: report?.id ?? null, reset: true,
				patch: { matchCandidates: [], error: null, uploadBundleId: null, identityConfirmed: true }
			}
		});
		const raw = await this.reviewStore().snapshot(projectId);
		const material = raw.papers[paper.id]?.material ?? emptyMaterial();
		const link = findPaperLink(raw, reviewId, paper.id);
		return {
			paperId: paper.id, bundleId: canonicalId, reportId: report?.id ?? null,
			status: material.status, material, identityConflict: conflict,
			fullyReady: isMaterialFullyReady(material, link?.materialRequirement),
			readyWorkPackageIds: refreshed.readyWorkPackageIds, reused: true,
			...(conflict ? { message: "已按您的选择关联；该条目的 DOI 与论文元数据不一致，请确认是否为同一论文" } : {})
		};
	},

	/**
	 * 标记无法获取/跳过（M05-05）：写入用户决定并登记 material_missing 缺口，
	 * 交 M07 补检流程处理（本模块不做替代检索）。幂等：同一论文复用已有 open 缺口，
	 * 不重复登记；待下载清单默认不再索要该论文。
	 */
	async reviewMarkMaterialUnavailable({ projectId, reviewId, paperId, reason, skip = false, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(paperId, "论文编号 paperId");
		const text = requireText(reason, "无法获取原因 reason");
		if (typeof skip !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "skip 必须是布尔值");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const paper = raw.papers[paperId];
			if (!paper || (paper.reviewId !== reviewId && !findPaperLink(raw, reviewId, paperId))) {
				throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
			}
			expectRevision(paper, expectedRevision, "论文");
			const status = skip ? "skipped" : "unavailable";
			const previous = isPlainObject(paper.material) ? paper.material : emptyMaterial();
			const changed = previous.status !== status || previous.reason !== text;
			paper.material = {
				...previous, status, reason: text,
				error: { code: "MATERIAL_MISSING", stage: "availability", message: text },
				updatedAt: now()
			};
			if (changed) bumpRevision(paper);
			const sectionIds = Object.values(raw.sectionPaperLinks ?? {})
				.filter(link => link.reviewId === reviewId && link.paperId === paperId).map(link => link.sectionId);
			const description = `论文《${paper.title || paper.doi || paperId}》全文无法获取：${text}`;
			let gap = Object.values(raw.gaps ?? {}).find(row => row.reviewId === reviewId && row.type === "material_missing"
				&& row.status === "open" && (row.paperId === paperId || (!row.paperId && row.description === description)));
			let gapCreated = false;
			if (!gap) {
				gap = createReviewGap(projectId, {
					reviewId, sectionId: sectionIds[0] ?? null, description, type: "material_missing",
					searchObjective: `寻找《${paper.title || paper.doi || paperId}》的替代全文或可获取版本`,
					priority: findPaperLink(raw, reviewId, paperId)?.priority ?? 0
				});
				// M05 扩展：缺口回指论文，保证重复标记幂等（M07 补检据此驱动替代检索）。
				gap.paperId = paperId;
				raw.gaps[gap.id] = gap;
				gapCreated = true;
				this.emitReviewEvent(raw, reviewId, "gap.created", {
					entityId: gap.id, revision: gap.revision,
					payload: { paperId, sectionId: gap.sectionId, type: gap.type, status: gap.status, description, reason: text }
				});
			} else if (gap.description !== description || gap.reason !== text) {
				gap.description = description;
				gap.reason = text;
				bumpRevision(gap);
			}
			if (changed) {
				this.emitReviewEvent(raw, reviewId, "material.failed", {
					entityId: paperId, revision: paper.revision,
					payload: { paperId, status, reason: text, skip, gapId: gap.id, bundleId: paper.material.bundleId ?? null }
				});
			}
			if (changed || gapCreated) bumpRevision(review);
			return { paperId, status, reason: text, skip, gapId: gap.id, gapCreated, material: paper.material, revision: paper.revision };
		});
	},

	/**
	 * 重试解析（M05-04）：仅 parse_failed 可重试；宿主 retryReadingPdf 在事务外重新排队，
	 * 事务内把材料置回 uploading 并清除错误。上传/匹配/解析三阶段互不覆盖。
	 */
	async reviewRetryMaterialParse({ projectId, reviewId, paperId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(paperId, "论文编号 paperId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const paper = preview.papers[paperId];
		if (!paper || (paper.reviewId !== reviewId && !findPaperLink(preview, reviewId, paperId))) {
			throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		}
		expectRevision(paper, expectedRevision, "论文");
		if (paper.material?.status !== "parse_failed") {
			throw new ReviewError("INVALID_ARGUMENT", `当前材料状态 '${paper.material?.status ?? "missing"}' 不是解析失败，无需重试识别`);
		}
		const bundleId = paper.bundleId ?? paper.material?.bundleId ?? null;
		if (!bundleId) throw new ReviewError("INVALID_ARGUMENT", "论文没有关联的文献条目，无法重试识别；请先上传或关联全文");
		let retried;
		try {
			retried = await this.retryReadingPdf({ projectId, bundleId });
		} catch (error) {
			throw hostMaterialError(error, "重新识别文献失败");
		}
		await this.reviewRefreshMaterials(projectId, reviewId, {
			[paperId]: { patch: { status: "uploading", error: null, matchCandidates: [] } }
		});
		const raw = await this.reviewStore().snapshot(projectId);
		const material = raw.papers[paperId]?.material ?? emptyMaterial();
		return {
			paperId, bundleId, status: material.status, material,
			reused: Boolean(retried?.reused), attempt: retried?.bundle?.pdfIntake?.attempt ?? null
		};
	},

	/**
	 * 内部：按当前条目状态刷新综述内全部论文材料（refresh-on-read）。
	 * 宿主读取（条目/适配器）在事务外；事务内对最新论文行重算纯函数派生，
	 * 完全就绪 → 发 material.ready + 复位受影响 waiting_material 工作包；
	 * 失败态 → 发 material.failed。事务外调用冻结的 reviewSchedule 完成唤醒。
	 * overrides[paperId] = {bundleId?, reportId?, patch?, reset?, matchCandidates?} 供上传/关联落绑定。
	 */
	async reviewRefreshMaterials(projectId, reviewId, overrides = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		const papers = poolPapers(preview, reviewId);
		if (papers.length === 0) return { updated: 0, readyPaperIds: [], failedPaperIds: [], readyWorkPackageIds: [] };
		const types = await legacyTypes(this, projectId, papers);
		const reading = this.reviewAdapters().reading;
		const projectBundles = this.listBundles(projectId);
		const inputs = [];
		for (const paper of papers) {
			const override = isPlainObject(overrides[paper.id]) ? overrides[paper.id] : null;
			const bundleId = override?.bundleId !== undefined ? override.bundleId : (paper.bundleId ?? paper.material?.bundleId ?? null);
			const found = bundleId ? this.getBundle(bundleId) : null;
			let bundle = found && found.projectId === projectId ? found : null;
			// 未绑定时按唯一强标识回填（精读面板上传的 PDF 也能归档到池内论文）。
			let backfillBundleId = null;
			if (!bundleId && override?.bundleId === undefined) {
				const backfill = backfillBundleForPaper(paper, projectBundles);
				if (backfill) { bundle = backfill; backfillBundleId = backfill.id; }
			}
			// 适配器读取（真实实现读条目，测试替身按脚本）必须在事务外。
			const adapterMaterial = await reading.getMaterial(projectId, paper.id, { ...paper, bundleId: bundle?.id ?? bundleId ?? null });
			const pending = Array.isArray(override?.patch?.matchCandidates) ? override.patch.matchCandidates
				: (Array.isArray(paper.material?.matchCandidates) ? paper.material.matchCandidates : []);
			const needsCandidates = pending.length > 0
				|| (bundle && !override?.reset && paper.material?.identityConfirmed !== true
					&& Boolean(bundle.pdfPath || bundle.paperMdPath) && materialIdentityRelation(paper, bundle) === "conflict");
			inputs.push({
				paperId: paper.id, override, bundle, backfillBundleId, adapterMaterial,
				matchCandidates: needsCandidates ? (pending.length > 0 ? pending : bundleMatchCandidates(paper, bundle, projectBundles)) : []
			});
		}
		// 预检：无实质变化且无绑定覆盖时不写盘（清单轮询不产生 revision/事件噪声）。
		const preliminary = inputs.map(input => {
			const paper = preview.papers[input.paperId];
			const link = findPaperLink(preview, reviewId, input.paperId);
			return deriveMaterialState({
				paper, material: paper?.material, requirement: link?.materialRequirement, bundle: input.bundle,
				adapterMaterial: input.adapterMaterial, matchCandidates: input.matchCandidates,
				patch: input.override?.patch ?? null, reset: Boolean(input.override?.reset)
			});
		});
		const hasOverride = inputs.some(input => input.override?.bundleId !== undefined || input.override?.reportId !== undefined || input.backfillBundleId != null);
		if (!types.size && !hasOverride && preliminary.every((material, index) => material === preview.papers[inputs[index].paperId]?.material)) {
			return { updated: 0, readyPaperIds: [], failedPaperIds: [], readyWorkPackageIds: [] };
		}
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const readyPaperIds = [];
			const failedPaperIds = [];
			const readyWorkPackageIds = [];
			let updated = 0;
			for (const input of inputs) {
				const paper = raw.papers[input.paperId];
				if (!paper) continue;
				if (!paper.type && types.has(paper.id)) paper.type = types.get(paper.id);
				const link = findPaperLink(raw, reviewId, paper.id);
				const requirement = link?.materialRequirement;
				const current = isPlainObject(paper.material) ? paper.material : null;
				const wasFullyReady = isMaterialFullyReady(current, requirement);
				const next = deriveMaterialState({
					paper, material: current, requirement, bundle: input.bundle, adapterMaterial: input.adapterMaterial,
					matchCandidates: input.matchCandidates, patch: input.override?.patch ?? null, reset: Boolean(input.override?.reset)
				});
				const bindingChanged = (input.override?.bundleId !== undefined && paper.bundleId !== input.override.bundleId)
					|| (input.backfillBundleId != null && paper.bundleId !== input.backfillBundleId);
				const reportChanged = input.override?.reportId !== undefined && (paper.reportId ?? null) !== input.override.reportId;
				if (next === current && !bindingChanged && !reportChanged) continue;
				if (input.override?.bundleId !== undefined) paper.bundleId = input.override.bundleId;
				else if (input.backfillBundleId != null) paper.bundleId = input.backfillBundleId;
				if (input.override?.reportId !== undefined) paper.reportId = input.override.reportId;
				paper.material = next;
				bumpRevision(paper);
				updated += 1;
				const nowFullyReady = isMaterialFullyReady(next, requirement);
				if (nowFullyReady && !wasFullyReady) {
					readyPaperIds.push(paper.id);
					this.emitReviewEvent(raw, reviewId, "material.ready", {
						entityId: paper.id, revision: paper.revision,
						payload: {
							paperId: paper.id, bundleId: next.bundleId ?? null, sourceLevel: next.sourceLevel,
							siStatus: next.siStatus ?? null, materialHash: next.materialHash ?? null,
							requirement: normalizeMaterialRequirement(requirement)
						}
					});
					// 只复位受影响且仍在等待全文的工作包；依赖判定与领取由 M03 调度器负责。
					for (const wp of affectedWaitingWorkPackages(raw, reviewId, paper)) {
						wp.status = "ready";
						bumpRevision(wp);
						readyWorkPackageIds.push(wp.id);
						this.emitReviewEvent(raw, reviewId, "work_package.ready", {
							entityId: wp.id, revision: wp.revision,
							payload: { sectionIds: wp.sectionIds, dependencies: wp.dependencies, inputVersion: wp.inputVersion, reason: "material_ready", paperId: paper.id }
						});
					}
				}
				if (FAILED_STATUSES.has(next.status) && current?.status !== next.status) {
					failedPaperIds.push(paper.id);
					this.emitReviewEvent(raw, reviewId, "material.failed", {
						entityId: paper.id, revision: paper.revision,
						payload: { paperId: paper.id, status: next.status, bundleId: next.bundleId ?? null, error: next.error ?? null, reason: next.reason ?? null }
					});
				}
			}
			if (updated > 0) bumpRevision(review);
			return { updated, readyPaperIds, failedPaperIds, readyWorkPackageIds };
		});
		// 唤醒在事务外：reviewSchedule 幂等，paused 保持暂停，依赖未满足不领取。
		if (result.readyPaperIds.length > 0) await this.reviewSchedule(projectId, reviewId);
		return result;
	},

	/** 内部：宿主条目去重（占位条目与上传条目合并）。best-effort，失败不影响已落盘的材料状态。 */
	async _reviewDedupMaterialEntries(projectId) {
		try {
			await this.reconcileDuplicateReadingEntries(projectId);
		} catch (error) {
			this.ctx?.logger?.warn?.(`文献条目去重暂未完成：${error?.message ?? error}`);
		}
	}
};
