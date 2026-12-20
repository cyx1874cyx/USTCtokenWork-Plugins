/**
 * iBM Lab 文献综述 — 大纲与工作包（M02，批次 A）。
 *
 * 章节是组织单元、工作包是执行单元，两者多对多；全部使用稳定 ID，标题变化
 * 不改身份。删除为软删除（可恢复），绝不级联删除共享论文/证据/文献关联。
 * 结构变化把引用受影响章节的工作包标记 stale 并递增 inputVersion，保留已有成果。
 */

import { createReviewSection, createReviewWorkPackage, ReviewError, REVIEW_WRITING_MODES, reviewStage } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { buildDirectionProgress } from "./direction-progress.js";

const SECTION_EDITABLE_FIELDS = ["title", "goal", "questions", "organizationNote", "scope", "comparisonDimensions", "targetLength", "searchTopics", "writingMode", "targetCitations", "figureQuota", "requiredTables", "parentId", "order", "deleted"];
/** 标题/排序之外的内容字段变化才算结构变化（重命名不触发 stale）。 */
const SECTION_STRUCTURE_FIELDS = ["goal", "questions", "organizationNote", "scope", "comparisonDimensions", "targetLength", "searchTopics", "writingMode", "targetCitations", "figureQuota", "requiredTables", "parentId", "order", "deleted"];
/** 内容字段（不含 parentId/order/deleted）：变化才清除章节文献选用关联并重置模块绑定。
 *  移动/重命名/软删除保留文献关联（AC02-03/04）；框架内容迭代才重新检索、新建精读文件夹与子智能体。 */
const SECTION_CONTENT_FIELDS = ["goal", "questions", "scope", "comparisonDimensions", "targetLength", "searchTopics"];
const SECTION_ARRAY_FIELDS = ["questions", "comparisonDimensions", "searchTopics", "requiredTables"];
const WP_EDITABLE_FIELDS = ["title", "objective", "questions", "scope", "sectionIds", "dependencies", "priority", "outputRequirements", "taskType"];
const WP_CREATE_FIELDS = ["id", ...WP_EDITABLE_FIELDS];
const WP_STRUCTURE_FIELDS = ["sectionIds", "questions", "scope", "taskType"];
/** 各大纲操作允许的顶层键；内容字段经 patchSection 二次校验。 */
const SECTION_OP_KEYS = Object.freeze({
	add: ["op", "type", "section", ...SECTION_EDITABLE_FIELDS],
	update: ["op", "type", "sectionId", "id", "patch", "fields", ...SECTION_EDITABLE_FIELDS],
	delete: ["op", "type", "sectionId", "id"],
	restore: ["op", "type", "sectionId", "id"],
	move: ["op", "type", "sectionId", "id", "parentId", "order"],
	split: ["op", "type", "sectionId", "id", "into", "first", "second"],
	merge: ["op", "type", "sectionId", "id", "targetSectionId", "sourceSectionId", "sourceId"]
});

/** 未知字段一律拒绝（不静默丢弃）：错误列出未知键与允许键，避免模型拼错字段后空转。 */
export function assertKnownKeys(value, allowed, label) {
	if (!isPlainObject(value)) return;
	const unknown = Object.keys(value).filter(key => !allowed.includes(key));
	if (unknown.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `${label}含不支持的字段：${unknown.join("、")}（允许：${allowed.join("、")}）`, { unknown, allowed: [...allowed] });
	}
}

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

function sameValue(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}

function dedupe(items) {
	const seen = new Set();
	return items.filter(item => {
		const key = JSON.stringify(item);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

function reviewSections(raw, reviewId) {
	return Object.values(raw.sections).filter(section => section.reviewId === reviewId);
}

function requireSection(raw, reviewId, sectionId) {
	requireId(sectionId, "章节编号 sectionId");
	const section = raw.sections[sectionId];
	if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
	return section;
}

function requireActiveSection(raw, reviewId, sectionId) {
	const section = requireSection(raw, reviewId, sectionId);
	if (section.deleted) throw new ReviewError("INVALID_ARGUMENT", `章节 '${sectionId}' 已删除，请先恢复`);
	return section;
}

/** 章节树：按 order 排序；父章节缺失/已删除的节点提升为根，避免丢失。 */
export function buildSectionTree(sections) {
	const nodes = new Map();
	for (const section of sections) nodes.set(section.id, { ...section, children: [] });
	const roots = [];
	for (const node of nodes.values()) {
		const parent = node.parentId ? nodes.get(node.parentId) : null;
		if (parent && parent.id !== node.id) parent.children.push(node);
		else roots.push(node);
	}
	const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0)
		|| String(a.createdAt).localeCompare(String(b.createdAt))
		|| a.id.localeCompare(b.id);
	const sortLevel = list => { list.sort(byOrder); for (const node of list) sortLevel(node.children); };
	sortLevel(roots);
	return roots;
}

function activeSectionTree(raw, reviewId) {
	return buildSectionTree(reviewSections(raw, reviewId).filter(section => !section.deleted));
}

function listWorkPackages(raw, reviewId) {
	const runs = Object.values(raw.workerRuns ?? {});
	return Object.values(raw.workPackages)
		.filter(wp => wp.reviewId === reviewId && !wp.deleted)
		.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
			|| String(a.createdAt).localeCompare(String(b.createdAt))
			|| a.id.localeCompare(b.id))
		// D4：回传最新 runId/租约/会话，主会话据此直接 submit_work_package（无需从取消回执挖 runId）。
		.map(wp => {
			const latest = runs.filter(run => run.workPackageId === wp.id)
				.sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0) || String(b.createdAt).localeCompare(String(a.createdAt)))[0] ?? null;
			return {
				...wp,
				runId: latest?.id ?? null, runStatus: latest?.status ?? null, leaseUntil: latest?.leaseUntil ?? null, sessionId: latest?.sessionId ?? null,
				lastProgressAt: wp.lastProgressAt ?? latest?.lastProgressAt ?? null,
				runError: latest?.error ?? null,
				progress: buildDirectionProgress(raw, reviewId, wp, latest)
			};
		});
}

/** 返回依赖环路径（无环返回 null）；未知依赖由存在性校验单独报错。 */
export function findWorkPackageCycle(packages) {
	const graph = new Map(packages.map(wp => [wp.id, wp.dependencies ?? []]));
	const state = new Map();
	const path = [];
	let cycle = null;
	const visit = id => {
		if (cycle) return;
		const mark = state.get(id);
		if (mark === 2) return;
		if (mark === 1) { cycle = [...path.slice(path.indexOf(id)), id]; return; }
		state.set(id, 1);
		path.push(id);
		for (const dep of graph.get(id) ?? []) {
			if (!graph.has(dep)) continue;
			visit(dep);
			if (cycle) return;
		}
		path.pop();
		state.set(id, 2);
	};
	for (const id of graph.keys()) visit(id);
	return cycle;
}

export function assertWorkPackageAcyclic(packages) {
	const cycle = findWorkPackageCycle(packages);
	if (cycle) throw new ReviewError("CYCLE_REJECTED", `工作包依赖存在循环：${cycle.join(" → ")}`, { cycle });
}

const MAX_SCOPE_KEYWORDS = 12;
const MAX_MODALITY_FAMILIES = 3;
const MAX_WP_QUESTIONS = 6;
const SCOPE_STOPWORDS = new Set(["and", "or", "the", "of", "for", "in", "on", "to", "with", "a", "an", "by", "between", "across", "its", "their", "via", "using"]);
/** 研究手段族（中英词表，启发式）：一个工作包覆盖过多手段族意味着粒度过大、易超时。 */
const MODALITY_FAMILIES = [
	["synthesis", "preparation", "fabrication", "合成", "制备"],
	["characterization", "spectroscopy", "microscopy", "imaging", "表征", "光谱", "显微", "成像"],
	["simulation", "modeling", "computational", "模拟", "建模", "计算"],
	["clinical", "trial", "patient", "cohort", "临床", "患者"],
	["survey", "questionnaire", "interview", "问卷", "访谈"],
	["sequencing", "genomics", "transcriptomics", "测序", "基因组"],
	["mechanical", "rheology", "thermal", "力学", "流变", "热性能"],
	["electrochemical", "battery", "catalysis", "电化学", "电池", "催化"],
	["toxicity", "biocompatibility", "毒性", "生物相容"],
	["degradation", "release", "stability", "降解", "释放", "稳定性"]
];

/** 工作包粒度守卫（纯函数）：scope 关键词 >12、手段族 >3 或问题 >6 拒绝，要求拆分。 */
export function assertWorkPackageGranularity(spec) {
	const scopeText = String(spec.scope ?? "");
	const keywords = [...new Set(scopeText.split(/[\s,;，；、/()+]+/).map(token => token.trim().toLowerCase()).filter(token => token.length >= 2 && !SCOPE_STOPWORDS.has(token)))];
	const haystack = `${scopeText} ${spec.objective ?? ""}`.toLowerCase();
	const families = MODALITY_FAMILIES.filter(terms => terms.some(term => haystack.includes(term)));
	const questionCount = Array.isArray(spec.questions) ? spec.questions.length : 0;
	const reasons = [];
	if (keywords.length > MAX_SCOPE_KEYWORDS) reasons.push(`scope 关键词 ${keywords.length} 个（上限 ${MAX_SCOPE_KEYWORDS}）`);
	if (families.length > MAX_MODALITY_FAMILIES) reasons.push(`覆盖研究手段族 ${families.length} 类（上限 ${MAX_MODALITY_FAMILIES}）`);
	if (questionCount > MAX_WP_QUESTIONS) reasons.push(`研究问题 ${questionCount} 个（上限 ${MAX_WP_QUESTIONS}）`);
	if (reasons.length > 0) {
		const counted = keywords.length > 0 ? `已计入关键词：${keywords.join("、")}。` : "";
		throw new ReviewError("INVALID_ARGUMENT", `工作包粒度过大：${reasons.join("；")}。${counted}请按上面列出的关键词删减或合并（复合术语用连字符），把 scope 控制在 ${MAX_SCOPE_KEYWORDS} 个关键词内；仍不聚焦时拆包，避免单包检索阅读超时。`, { keywordCount: keywords.length, modalityFamilyCount: families.length, questionCount, keywords });
	}
}

/** 把章节移动到 newParentId 下是否会形成树循环（含移动到自身）。 */
function wouldCreateSectionCycle(raw, sectionId, newParentId) {
	const seen = new Set([sectionId]);
	let cursor = newParentId;
	while (cursor) {
		if (seen.has(cursor)) return true;
		seen.add(cursor);
		cursor = raw.sections[cursor]?.parentId ?? null;
	}
	return false;
}

function assertSectionParent(raw, reviewId, sectionId, parentId) {
	if (!parentId) return;
	const parent = requireSection(raw, reviewId, parentId);
	if (parent.deleted) throw new ReviewError("INVALID_ARGUMENT", "父章节已删除，请先恢复");
	if (wouldCreateSectionCycle(raw, sectionId, parentId)) throw new ReviewError("INVALID_ARGUMENT", "章节移动会形成树循环：不能移动到自身或其子章节下");
}

/** 应用章节内容补丁；返回是否变化/是否结构变化/是否内容结构变化。只接受契约内字段。 */
function patchSection(raw, reviewId, section, patch) {
	assertKnownKeys(patch, SECTION_EDITABLE_FIELDS, "章节补丁");
	let changed = false;
	let structural = false;
	let contentStructural = false;
	for (const key of SECTION_EDITABLE_FIELDS) {
		if (!(key in patch)) continue;
		const value = patch[key];
		if (key === "title" && (typeof value !== "string" || !value.trim())) throw new ReviewError("INVALID_ARGUMENT", "章节标题不能为空");
		if (key === "organizationNote" && typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", "章节字段 organizationNote 必须是字符串");
		if (key === "writingMode" && !REVIEW_WRITING_MODES.includes(value)) throw new ReviewError("INVALID_ARGUMENT", `章节字段 writingMode 仅支持 ${REVIEW_WRITING_MODES.join("/")}`);
		if (SECTION_ARRAY_FIELDS.includes(key) && !Array.isArray(value)) throw new ReviewError("INVALID_ARGUMENT", `章节字段 ${key} 必须是数组`);
		if (key === "parentId") assertSectionParent(raw, reviewId, section.id, value);
		if (sameValue(section[key], value)) continue;
		section[key] = key === "title" || key === "organizationNote" ? value.trim() : value;
		changed = true;
		if (SECTION_STRUCTURE_FIELDS.includes(key)) structural = true;
		if (SECTION_CONTENT_FIELDS.includes(key)) contentStructural = true;
	}
	return { changed, structural, contentStructural };
}

/** 结构变化时标记引用受影响章节的工作包 stale：保留已有内容与成果引用。 */
function markSectionWorkPackagesStale(raw, reviewId, affectedSectionIds) {
	const affected = new Set(affectedSectionIds);
	const ids = [];
	for (const wp of Object.values(raw.workPackages)) {
		if (wp.reviewId !== reviewId || wp.deleted) continue;
		if (!(wp.sectionIds ?? []).some(id => affected.has(id))) continue;
		wp.status = "stale";
		wp.inputVersion = (wp.inputVersion ?? 1) + 1;
		bumpRevision(wp);
		ids.push(wp.id);
	}
	return ids;
}

/**
 * 框架内容迭代：清除受影响章节的文献选用关联（sectionPaperLinks）并重置模块绑定
 * （folderId/workerSessionId/parentSessionId），以便重新检索、新建精读文件夹与子智能体。
 * 共享论文、检索关联、综述级筛选、证据、正文版本与既有精读文件夹/已下载文献一律保留
 * （旧文件夹解绑后作为归档留存）。章节已在各自操作中 bumpRevision，此处不再递增。
 */
function resetSectionLiterature(raw, reviewId, contentAffected) {
	const resetSectionIds = [];
	for (const sectionId of contentAffected) {
		const section = raw.sections[sectionId];
		// 软删除章节保留关联以便恢复（AC02-04）：即使同批先改内容后删除也不清除。
		if (!section || section.reviewId !== reviewId || section.deleted) continue;
		for (const [linkId, link] of Object.entries(raw.sectionPaperLinks)) {
			if (link.reviewId === reviewId && link.sectionId === sectionId) delete raw.sectionPaperLinks[linkId];
		}
		section.folderId = null;
		section.workerSessionId = null;
		section.parentSessionId = null;
		resetSectionIds.push(sectionId);
	}
	return resetSectionIds;
}

/** 扁平操作（字段直接写在 op 上）剥离包装键后作为章节字段/补丁。 */
function sectionFieldsFromOp(op, extraWrapperKeys = []) {
	if (isPlainObject(op.section)) return op.section;
	const wrapper = new Set(["op", "type", ...extraWrapperKeys]);
	return Object.fromEntries(Object.entries(op).filter(([key]) => !wrapper.has(key)));
}

/** 单个大纲操作；在事务内原地修改 raw，受影响章节记入 affected，内容迭代章节记入 contentAffected。 */
function applySectionOperation(raw, review, op, affected, contentAffected) {
	const reviewId = review.id;
	const kind = op.op ?? op.type;
	const sectionId = op.sectionId ?? op.id;
	if (SECTION_OP_KEYS[kind]) assertKnownKeys(op, SECTION_OP_KEYS[kind], `大纲操作 ${kind}`);
	switch (kind) {
		case "add": {
			const fields = sectionFieldsFromOp(op);
			assertKnownKeys(fields, SECTION_EDITABLE_FIELDS, "章节定义");
			const parentId = fields.parentId ?? null;
			assertSectionParent(raw, reviewId, null, parentId);
			const siblings = reviewSections(raw, reviewId).filter(s => !s.deleted && (s.parentId ?? null) === parentId);
			const order = Number.isFinite(fields.order) ? fields.order : Math.max(0, ...siblings.map(s => s.order ?? 0)) + 1;
			const section = createReviewSection(reviewId, review.projectId, { ...fields, parentId, order });
			raw.sections[section.id] = section;
			affected.add(section.id);
			return;
		}
		case "update": {
			const section = requireSection(raw, reviewId, sectionId);
			const patch = isPlainObject(op.patch) ? op.patch : (isPlainObject(op.fields) ? op.fields : sectionFieldsFromOp(op, ["sectionId", "id"]));
			const { changed, structural, contentStructural } = patchSection(raw, reviewId, section, patch);
			if (changed) bumpRevision(section);
			if (structural) affected.add(section.id);
			// 申请阶段内容迭代保留文献关联与模块绑定（报告/论文/用途随章节沿用，不重新检索建夹）。
			if (contentStructural && reviewStage(review) !== "proposal") contentAffected.add(section.id);
			return;
		}
		case "delete": {
			// 软删除：记录保留可恢复；共享论文/证据/文献关联一律不动。
			const section = requireSection(raw, reviewId, sectionId);
			if (!section.deleted) { section.deleted = true; bumpRevision(section); }
			affected.add(section.id);
			return;
		}
		case "restore": {
			const section = requireSection(raw, reviewId, sectionId);
			if (section.deleted) { section.deleted = false; bumpRevision(section); }
			affected.add(section.id);
			return;
		}
		case "move": {
			const section = requireActiveSection(raw, reviewId, sectionId);
			const parentId = op.parentId === undefined ? section.parentId : op.parentId;
			assertSectionParent(raw, reviewId, sectionId, parentId);
			const order = Number.isFinite(op.order) ? op.order : section.order;
			if ((section.parentId ?? null) !== (parentId ?? null) || section.order !== order) {
				section.parentId = parentId ?? null;
				section.order = order;
				bumpRevision(section);
				affected.add(section.id);
			}
			return;
		}
		case "split": {
			const section = requireActiveSection(raw, reviewId, sectionId);
			const parts = Array.isArray(op.into) ? op.into : [op.first, op.second];
			if (parts.length !== 2 || parts.some(part => !isPlainObject(part))) throw new ReviewError("INVALID_ARGUMENT", "split 需要两个章节定义（first/second 或 into 数组）");
			for (const part of parts) assertKnownKeys(part, SECTION_EDITABLE_FIELDS, "拆分章节定义");
			const [first, second] = parts;
			if (second.parentId) assertSectionParent(raw, reviewId, null, second.parentId);
			// 原章保留 ID；新章继承未显式给出的字段，紧随原章排序。
			const created = createReviewSection(reviewId, review.projectId, {
				parentId: section.parentId, order: (section.order ?? 0) + 1,
				title: `${section.title}（续）`, goal: section.goal, scope: section.scope,
				comparisonDimensions: section.comparisonDimensions, targetLength: section.targetLength,
				searchTopics: section.searchTopics, questions: [],
				...second
			});
			raw.sections[created.id] = created;
			patchSection(raw, reviewId, section, first);
			bumpRevision(section);
			affected.add(section.id);
			affected.add(created.id);
			// 拆分重定义原章内容边界：全文阶段清除原章文献选用关联并重置绑定；申请阶段保留关联。
			if (reviewStage(review) !== "proposal") contentAffected.add(section.id);
			return;
		}
		case "merge": {
			const target = requireActiveSection(raw, reviewId, op.targetSectionId ?? sectionId);
			const source = requireActiveSection(raw, reviewId, op.sourceSectionId ?? op.sourceId);
			if (target.id === source.id) throw new ReviewError("INVALID_ARGUMENT", "不能把章节合并到自身");
			target.questions = dedupe([...(target.questions ?? []), ...(source.questions ?? [])]);
			target.searchTopics = dedupe([...(target.searchTopics ?? []), ...(source.searchTopics ?? [])]);
			target.comparisonDimensions = dedupe([...(target.comparisonDimensions ?? []), ...(source.comparisonDimensions ?? [])]);
			if (!target.goal && source.goal) target.goal = source.goal;
			if (!target.scope && source.scope) target.scope = source.scope;
			source.deleted = true;
			bumpRevision(target);
			bumpRevision(source);
			affected.add(target.id);
			affected.add(source.id);
			// 目标章吸收来源内容：全文阶段清除目标章文献选用关联并重置绑定；
			// 申请阶段把来源章文献关联转移到目标章（同篇合并用途与来源），保留各方向记录。
			if (reviewStage(review) === "proposal") {
				for (const [linkId, link] of Object.entries(raw.sectionPaperLinks)) {
					if (link.reviewId !== reviewId || link.sectionId !== source.id) continue;
					const existing = Object.values(raw.sectionPaperLinks).find(row =>
						row.reviewId === reviewId && row.sectionId === target.id && row.paperId === link.paperId);
					if (existing) {
						existing.workPackageIds = [...new Set([...(existing.workPackageIds ?? []), ...(link.workPackageIds ?? [])])];
						existing.searchLinkIds = [...new Set([...(existing.searchLinkIds ?? []), ...(link.searchLinkIds ?? [])])];
						if (link.relevanceReason && !(existing.relevanceReason ?? "").includes(link.relevanceReason)) {
							existing.relevanceReason = [existing.relevanceReason, link.relevanceReason].filter(Boolean).join("；");
						}
						bumpRevision(existing);
						delete raw.sectionPaperLinks[linkId];
					} else {
						link.sectionId = target.id;
						bumpRevision(link);
					}
				}
			} else {
				contentAffected.add(target.id);
			}
			return;
		}
		default:
			throw new ReviewError("INVALID_ARGUMENT", `不支持的大纲操作 '${kind}'（支持 add/update/delete/move/split/merge/restore）`);
	}
}

function assertSectionRefs(raw, reviewId, sectionIds) {
	if (!Array.isArray(sectionIds) || sectionIds.length === 0) throw new ReviewError("INVALID_ARGUMENT", "工作包必须关联至少一个章节 sectionIds");
	for (const sid of sectionIds) {
		const section = raw.sections[sid];
		if (!section || section.reviewId !== reviewId || section.deleted) throw new ReviewError("INVALID_ARGUMENT", `工作包关联的章节 '${sid}' 不存在或已删除`);
	}
}

function assertDependencyRefs(packages, dependencies) {
	if (!Array.isArray(dependencies)) throw new ReviewError("INVALID_ARGUMENT", "dependencies 必须是工作包 ID 数组");
	const known = new Set(packages.map(wp => wp.id));
	for (const dep of dependencies) {
		if (!known.has(dep)) throw new ReviewError("INVALID_ARGUMENT", `工作包依赖 '${dep}' 不存在`);
	}
}

export const reviewOutlineMethods = {
	async reviewGetOutline({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		return {
			outlineVersion: review.outlineVersion ?? 0,
			sections: activeSectionTree(raw, reviewId),
			workPackages: listWorkPackages(raw, reviewId),
			deletedSections: reviewSections(raw, reviewId).filter(section => section.deleted)
		};
	},

	/** 大纲编辑：整批操作同一事务，任一失败全部不落盘；成功后 outlineVersion+1。
	 *  expectedRevision 校验综述任务 revision；expectedOutlineVersion 校验大纲版本（两者独立）。 */
	async reviewUpdateOutline({ projectId, reviewId, operations, expectedRevision, expectedOutlineVersion } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!Array.isArray(operations) || operations.length === 0) throw new ReviewError("INVALID_ARGUMENT", "operations 必须是非空数组");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			if (expectedOutlineVersion !== undefined && expectedOutlineVersion !== null && expectedOutlineVersion !== (review.outlineVersion ?? 0)) {
				throw new ReviewError("STALE_INPUT", `大纲已更新（当前版本 ${review.outlineVersion ?? 0}，提交 ${expectedOutlineVersion}），请重新读取大纲`, { currentOutlineVersion: review.outlineVersion ?? 0 });
			}
			const affected = new Set();
			const contentAffected = new Set();
			for (const op of operations) {
				if (!isPlainObject(op)) throw new ReviewError("INVALID_ARGUMENT", "大纲操作必须是对象");
				applySectionOperation(raw, review, op, affected, contentAffected);
			}
			const affectedWorkPackageIds = markSectionWorkPackagesStale(raw, reviewId, affected);
			const resetSectionIds = resetSectionLiterature(raw, reviewId, contentAffected);
			review.outlineVersion = (review.outlineVersion ?? 0) + 1;
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "outline.changed", {
				entityId: reviewId, revision: review.revision,
				payload: { outlineVersion: review.outlineVersion, affectedSectionIds: [...affected], affectedWorkPackageIds, resetSectionIds }
			});
			return { outlineVersion: review.outlineVersion, sections: activeSectionTree(raw, reviewId), affectedWorkPackageIds, resetSectionIds };
		});
	},

	/**
	 * 为章节创建/复用精读文件夹并绑定（folderId）。文件夹由智能体按模块创建，人工在
	 * 检索面板筛选文献入夹；前端据此渲染“打开精读文件夹”。folderName 新建/复用同名夹，
	 * folderId 绑定已有夹。文件夹写入 projects 表，必须在综述存储事务之外（不同存储、不同锁）。
	 */
	async reviewSetSectionFolder({ projectId, reviewId, sectionId, folderName, folderId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(sectionId, "章节编号 sectionId");
		const preview = await this.reviewStore().snapshot(projectId);
		this.requireReview(preview, reviewId);
		requireActiveSection(preview, reviewId, sectionId);
		let resolvedFolderId = folderId ?? null;
		if (resolvedFolderId) {
			if (!this.listReadingFolders(projectId).some(row => row.id === resolvedFolderId)) throw new ReviewError("NOT_FOUND", `精读文件夹 '${resolvedFolderId}' 不存在`);
		} else {
			if (typeof folderName !== "string" || !folderName.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少文件夹名称 folderName 或已有文件夹编号 folderId");
			resolvedFolderId = (await this.saveReadingFolder({ projectId, name: folderName })).id;
		}
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const section = requireActiveSection(raw, reviewId, sectionId);
			section.folderId = resolvedFolderId;
			bumpRevision(section);
			this.emitReviewEvent(raw, reviewId, "outline.changed", {
				entityId: sectionId, revision: section.revision,
				payload: { outlineVersion: review.outlineVersion ?? 0, affectedSectionIds: [sectionId], affectedWorkPackageIds: [], resetSectionIds: [], folderId: resolvedFolderId }
			});
			return {
				sectionId, folderId: resolvedFolderId, revision: section.revision,
				sectionRevision: section.revision, reviewRevision: review.revision, outlineVersion: review.outlineVersion ?? 0
			};
		});
	},

	/** 按大纲创建工作包：校验大纲版本、章节引用与依赖无环；inputVersion 初值 1。 */
	async reviewPlanWorkPackages({ projectId, reviewId, outlineVersion, workPackages } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!Array.isArray(workPackages) || workPackages.length === 0) throw new ReviewError("INVALID_ARGUMENT", "workPackages 必须是非空数组");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (outlineVersion !== undefined && outlineVersion !== null && outlineVersion !== review.outlineVersion) {
				throw new ReviewError("STALE_INPUT", `大纲已更新（当前版本 ${review.outlineVersion}，提交 ${outlineVersion}），请基于最新大纲重新规划`, { currentOutlineVersion: review.outlineVersion });
			}
			const existing = listWorkPackages(raw, reviewId);
			const seenIds = new Set(existing.map(wp => wp.id));
			const created = [];
			for (const spec of workPackages) {
				if (!isPlainObject(spec)) throw new ReviewError("INVALID_ARGUMENT", "工作包定义必须是对象");
				assertKnownKeys(spec, WP_CREATE_FIELDS, "工作包定义");
				assertWorkPackageGranularity(spec);
				assertSectionRefs(raw, reviewId, spec.sectionIds);
				if (spec.dependencies !== undefined && !Array.isArray(spec.dependencies)) throw new ReviewError("INVALID_ARGUMENT", "dependencies 必须是工作包 ID 数组");
				if (spec.questions !== undefined && !Array.isArray(spec.questions)) throw new ReviewError("INVALID_ARGUMENT", "questions 必须是数组");
				if (spec.title !== undefined && typeof spec.title !== "string") throw new ReviewError("INVALID_ARGUMENT", "title 必须是字符串");
				if (spec.id !== undefined && (typeof spec.id !== "string" || !spec.id.trim())) throw new ReviewError("INVALID_ARGUMENT", `工作包 ID '${spec.id}' 无效`);
				if (spec.id !== undefined && seenIds.has(spec.id)) throw new ReviewError("INVALID_ARGUMENT", `工作包 ID '${spec.id}' 已存在；修改请用 update_work_package，删除请用 delete_work_package`);
				const wp = createReviewWorkPackage(reviewId, projectId, { ...spec, inputVersion: 1 });
				if (typeof spec.id === "string" && spec.id.trim()) wp.id = spec.id;
				wp.status = "ready";
				seenIds.add(wp.id);
				created.push(wp);
			}
			// 依赖可指向已有或本批新建的工作包；全图循环检测，拒绝则整批不落盘。
			const graph = [...existing, ...created];
			for (const wp of created) assertDependencyRefs(graph, wp.dependencies);
			assertWorkPackageAcyclic(graph);
			for (const wp of created) {
				raw.workPackages[wp.id] = wp;
				this.emitReviewEvent(raw, reviewId, "work_package.ready", {
					entityId: wp.id, revision: wp.revision,
					payload: { sectionIds: wp.sectionIds, dependencies: wp.dependencies, inputVersion: wp.inputVersion, outlineVersion: review.outlineVersion }
				});
			}
			bumpRevision(review);
			return created;
		});
	},

	async reviewListWorkPackages({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		return listWorkPackages(raw, reviewId);
	},

	/** 用户调整工作包：结构字段变化 inputVersion+1 并 stale；保留已有正文引用。
	 *  expectedRevision 校验工作包自身 revision（与综述 revision 无关）。 */
	async reviewUpdateWorkPackage({ projectId, reviewId, workPackageId, patch, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(workPackageId, "工作包编号 workPackageId");
		if (!isPlainObject(patch)) throw new ReviewError("INVALID_ARGUMENT", "工作包变更 patch 必须是对象");
		assertKnownKeys(patch, WP_EDITABLE_FIELDS, "工作包补丁");
		return this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const wp = raw.workPackages[workPackageId];
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
			expectRevision(wp, expectedRevision, "工作包");
			if (patch.scope !== undefined || patch.questions !== undefined || patch.objective !== undefined) {
				assertWorkPackageGranularity({ ...wp, ...patch });
			}
			if (patch.sectionIds !== undefined) assertSectionRefs(raw, reviewId, patch.sectionIds);
			if (patch.questions !== undefined && !Array.isArray(patch.questions)) throw new ReviewError("INVALID_ARGUMENT", "questions 必须是数组");
			if (patch.priority !== undefined && !Number.isFinite(patch.priority)) throw new ReviewError("INVALID_ARGUMENT", "priority 必须是数字");
			for (const key of ["title", "objective", "scope", "outputRequirements"]) {
				if (patch[key] !== undefined && typeof patch[key] !== "string") throw new ReviewError("INVALID_ARGUMENT", `${key} 必须是字符串`);
			}
			const siblings = listWorkPackages(raw, reviewId);
			if (patch.dependencies !== undefined) {
				assertDependencyRefs(siblings.filter(row => row.id !== wp.id), patch.dependencies);
				assertWorkPackageAcyclic(siblings.map(row => row.id === wp.id ? { ...row, dependencies: patch.dependencies } : row));
			}
			let changed = false;
			let structural = false;
			for (const key of WP_EDITABLE_FIELDS) {
				if (!(key in patch) || sameValue(wp[key], patch[key])) continue;
				wp[key] = key === "title" ? patch[key].trim() : patch[key];
				changed = true;
				if (WP_STRUCTURE_FIELDS.includes(key)) structural = true;
			}
			if (structural) {
				wp.inputVersion = (wp.inputVersion ?? 1) + 1;
				wp.status = "stale";
			}
			if (changed) {
				bumpRevision(wp);
				this.emitReviewEvent(raw, reviewId, "work_package.updated", {
					entityId: wp.id, revision: wp.revision,
					payload: { fields: Object.keys(patch), status: wp.status, inputVersion: wp.inputVersion, structural }
				});
			}
			return wp;
		});
	},

	/** 删除工作包（软删除）：运行中的运行一并取消；章节/论文/证据不受影响。 */
	async reviewDeleteWorkPackage({ projectId, reviewId, workPackageId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(workPackageId, "工作包编号 workPackageId");
		const result = await this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			const wp = raw.workPackages[workPackageId];
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
			expectRevision(wp, expectedRevision, "工作包");
			const cancelledRunIds = [];
			for (const run of Object.values(raw.workerRuns)) {
				if (run.workPackageId !== workPackageId || !["running", "waiting_material"].includes(run.status)) continue;
				run.status = "cancelled";
				run.error = { code: "CANCELLED", message: "工作包已删除", at: new Date().toISOString() };
				run.lastProgressAt = run.error.at;
				bumpRevision(run);
				cancelledRunIds.push(run.id);
			}
			for (const step of Object.values(raw.steps)) {
				if (step.workPackageId !== workPackageId || !["pending", "running"].includes(step.status)) continue;
				step.status = "cancelled";
				bumpRevision(step);
			}
			wp.deleted = true;
			wp.status = "cancelled";
			bumpRevision(wp);
			this.emitReviewEvent(raw, reviewId, "work_package.deleted", {
				entityId: wp.id, revision: wp.revision,
				payload: { sectionIds: wp.sectionIds, cancelledRunIds }
			});
			return { workPackageId, deleted: true, cancelledRunIds };
		});
		// 会话中止在事务外：信号 + 适配器 cancel，best-effort，失败不影响已落盘的删除状态。
		const adapter = this.reviewAdapters().worker;
		for (const runId of result.cancelledRunIds) {
			this._reviewWorkerSignals?.get(runId)?.abort();
			try { await adapter.cancel?.(runId); } catch { /* 会话可能已收敛 */ }
		}
		return result;
	}
};