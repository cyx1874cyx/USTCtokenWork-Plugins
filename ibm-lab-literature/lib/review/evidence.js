import { eligiblePublication } from "./publication.js";
/**
 * iBM Lab 文献综述 — 共享精读与章节证据（M06，批次 C）。契约见 contracts.js。
 *
 * 通用精读经适配器复用（同一 bundleId+materialHash+requirementsVersion 只建一次精读条目），
 * 章节定向提取按 questionId 产出结构化证据；来源级别区分摘要/全文/补充，摘要级不得伪造
 * 页码或数值。材料哈希构成证据 sourceVersion：材料变化时旧证据标记 needsReview（待复核），
 * 不删除、保留可追溯。论文行不新增顶层 materialStatus；M06 复用状态写在 paper.reading。
 *
 * 事务规则：适配器读取（getMaterial/ensureGeneralReading/extractEvidence）与材料文本读取
 * 全部在 reviewStore().mutate 之外；事务内只做纯函数派生、状态落盘、expectRevision/bumpRevision
 * 与 emitReviewEvent。paper.material 由 M05 独占写入，本模块只读。
 *
 * 并发：reviewPrepareReading 由 M03 编排器在已持有的每课题模型槽内、worker 启动之前串行调用，
 * 本模块【不得】再 acquire 模型槽（max=1 时会嵌套死锁）。提取失败抛 ReviewError，由 M03
 * _reviewHandleError 统一处理（DEPENDENCY_UNAVAILABLE/PARSE_FAILED/MATERIAL_MISSING）。
 */

import { readFile } from "node:fs/promises";
import {
	createReviewEvidence, paperIdentityKey, ReviewError, reviewStage,
	REVIEW_EVIDENCE_RELATIONS, REVIEW_SOURCE_LEVELS
} from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";

/** 来源级别诚实排序：证据级别不得超过材料实际可支持的级别。 */
const SOURCE_RANK = Object.freeze({ abstract: 0, supplement: 1, fulltext: 2 });
/** 子智能体上下文材料摘录上限（字符）：只读片段，不传整篇全文。 */
const READING_EXCERPT_LIMIT = 20000;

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

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function findPaperLink(raw, reviewId, paperId) {
	return Object.values(raw.paperLinks ?? {}).find(link => link.reviewId === reviewId && link.paperId === paperId) ?? null;
}

/** 材料实际来源级别（缺省摘要级）：用于来源诚实与定位粒度。 */
export function effectiveSourceLevel(material) {
	const level = material?.sourceLevel;
	return REVIEW_SOURCE_LEVELS.includes(level) ? level : "abstract";
}

/** 证据来源版本：优先材料内容哈希，其次解析版本；材料变化即版本变化。 */
export function materialSourceVersion(material) {
	return material?.materialHash ?? material?.parseVersion ?? null;
}

/**
 * 定位规范化（来源诚实）：摘要级只保留 granularity=abstract，绝不携带页码/图表/段落；
 * 全文/补充级保留适配器给出的定位字段并派生粒度（page>figure>paragraph>section）。
 */
export function normalizeLocator(sourceLevel, rawLocator) {
	if (sourceLevel === "abstract") return { granularity: "abstract" };
	const locator = isPlainObject(rawLocator) ? rawLocator : {};
	const clean = {};
	for (const key of ["page", "paragraph", "figure", "section", "granularity"]) {
		const value = locator[key];
		if (value !== undefined && value !== null && value !== "") clean[key] = value;
	}
	if (!clean.granularity) {
		clean.granularity = clean.page !== undefined ? "page"
			: clean.figure !== undefined ? "figure"
			: clean.paragraph !== undefined ? "paragraph"
			: sourceLevel === "supplement" ? "supplement" : "section";
	}
	return clean;
}

/** 证据去重键：同一论文/章节/问题/论断/原文片段/来源版本视为同一条，避免重复提取堆积。 */
export function evidenceDedupKey(row) {
	return JSON.stringify([
		row?.paperId ?? null,
		row?.sectionId ?? null,
		row?.questionId ?? null,
		String(row?.claim ?? "").trim(),
		row?.sourceExcerpt ?? "",
		row?.sourceVersion ?? null
	]);
}

/**
 * 规范化单条证据字段（纯函数）：claim 为空返回 null（调用方决定跳过或报错）；
 * 来源级别取「材料级别」与「条目声明级别」的较低者，保证不谎报全文；定位按级别诚实裁剪。
 */
export function buildEvidenceFields(raw, { paper, material, sectionId, sourceVersion, readingResultId } = {}) {
	const claim = String(raw?.claim ?? "").trim();
	if (!claim) return null;
	const materialLevel = effectiveSourceLevel(material);
	const rowLevel = REVIEW_SOURCE_LEVELS.includes(raw?.sourceLevel) ? raw.sourceLevel : materialLevel;
	const sourceLevel = SOURCE_RANK[rowLevel] <= SOURCE_RANK[materialLevel] ? rowLevel : materialLevel;
	return {
		paperId: paper.id,
		sectionId: sectionId ?? raw?.sectionId ?? null,
		questionId: raw?.questionId != null ? String(raw.questionId) : null,
		claim,
		sourceExcerpt: String(raw?.sourceExcerpt ?? ""),
		conditions: String(raw?.conditions ?? ""),
		relation: REVIEW_EVIDENCE_RELATIONS.includes(raw?.relation) ? raw.relation : "supports",
		sourceLevel,
		sourceLocator: normalizeLocator(sourceLevel, raw?.sourceLocator),
		sourceVersion: sourceVersion ?? null,
		readingResultId: readingResultId ?? null,
		visualCandidates: Array.isArray(raw?.visualCandidates) ? raw.visualCandidates : [],
		needsReview: false
	};
}

/**
 * 章节/工作包关联论文（纯函数）：sectionPaperLinks（按章节）∪ paperLinks.workPackageIds
 * （按工作包），按身份键防御性去重，createdAt/id 稳定排序。无关联返回空数组。
 */
export function associatedPapers(raw, reviewId, sectionIds, workPackageId) {
	const sectionSet = new Set(sectionIds ?? []);
	const ids = new Set();
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (link.reviewId === reviewId && sectionSet.has(link.sectionId)) ids.add(link.paperId);
	}
	if (workPackageId) {
		for (const link of Object.values(raw.paperLinks ?? {})) {
			if (link.reviewId === reviewId && (link.workPackageIds ?? []).includes(workPackageId)) ids.add(link.paperId);
		}
	}
	const rows = [...ids].map(id => raw.papers?.[id]).filter(Boolean);
	rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
	const byIdentity = new Map();
	for (const paper of rows) {
		const key = paper.identityKey ?? paperIdentityKey(paper);
		if (!byIdentity.has(key)) byIdentity.set(key, paper);
	}
	return [...byIdentity.values()];
}

/** 事务内去重持久化证据行（纯派生 + 落盘）：返回新建证据 ID 与新增数量。 */
function persistEvidenceRows(raw, reviewId, projectId, rows) {
	const existing = new Set(Object.values(raw.evidence ?? {})
		.filter(row => row.reviewId === reviewId)
		.map(row => evidenceDedupKey(row)));
	const evidenceIds = [];
	let added = 0;
	for (const fields of rows) {
		if (!fields) continue;
		const key = evidenceDedupKey(fields);
		if (existing.has(key)) continue;
		existing.add(key);
		const row = createReviewEvidence(projectId, { ...fields, reviewId });
		// createReviewEvidence 不含 needsReview（M06 扩展）：新证据默认无需复核。
		row.needsReview = fields.needsReview === true;
		raw.evidence[row.id] = row;
		evidenceIds.push(row.id);
		added += 1;
	}
	return { evidenceIds, added };
}

export const reviewEvidenceMethods = {
	/**
	 * 共享精读准备（M06-01/02/03/04）：由 M03 在模型槽内、worker 启动前串行调用。
	 * 适配器读取/通用精读/章节提取全部在事务外；无实质工作（无精读复用状态、无新证据、
	 * 无待复核）时提前返回，不写盘（避免调度空转产生 revision/事件噪声）。
	 * 事务内：落盘 paper.reading 复用状态、材料版本变化标记旧证据 needsReview、去重持久化新证据。
	 */
	async reviewPrepareReading(projectId, reviewId, workPackage, { signal, runId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const wpId = workPackage?.id ?? null;
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		// 申请书阶段只读题录与摘要，不触发全文精读/章节提取（无 PDF 也能完成方向调研）。
		if (reviewStage(review) === "proposal") {
			return { reviewId, workPackageId: wpId, prepared: 0, evidenceIds: [], added: 0, reused: 0, staleEvidenceIds: [], skipped: "proposal" };
		}
		const wp = wpId ? raw.workPackages?.[wpId] : null;
		const sectionIds = wp?.sectionIds ?? workPackage?.sectionIds ?? [];
		const single = wp?.unit === "read";
		const papers = single ? [raw.papers[wp.paperId]].filter(Boolean) : associatedPapers(raw, reviewId, sectionIds, wpId);
		if (single && !papers.length) throw new ReviewError("NOT_FOUND", "精读论文不存在");
		const empty = { reviewId, workPackageId: wpId, prepared: 0, evidenceIds: [], added: 0, reused: 0, staleEvidenceIds: [] };
		if (papers.length === 0) return empty;
		const reading = this.reviewAdapters().reading;
		const requirementsVersion = review.requirementsVersion ?? 1;
		const plans = [];
		for (const paper of papers) {
			// 适配器读取材料状态（真实读条目，替身按脚本）——事务外。
			const material = await reading.getMaterial(projectId, paper.id, paper);
			const level = effectiveSourceLevel(material);
			const hasFulltext = Boolean(material?.mdPath || (single && level === "fulltext" && material?.pdfPath));
			// 诚实降级：有全文材料 才按全文/补充提取，否则仅有摘要时按摘要级，二者皆无则跳过。
			const extractLevel = hasFulltext ? (level === "supplement" ? "supplement" : "fulltext") : (paper.abstract ? "abstract" : null);
			const sourceVersion = materialSourceVersion(material);
			const bundleId = material?.bundleId ?? paper.bundleId ?? null;
			let readingState = null;
			let readingResultId = paper.reading?.readingResultId ?? null;
			let reused = false;
			// 通用精读复用：同一 (bundleId, materialHash, requirementsVersion) 只建一次精读条目。
			if (bundleId && extractLevel && extractLevel !== "abstract") {
				const prior = paper.reading;
				const materialHash = material?.materialHash ?? null;
				const reusable = prior && prior.readingResultId
					&& prior.bundleId === bundleId && prior.materialHash === materialHash && prior.requirementsVersion === requirementsVersion;
				if (reusable) {
					readingResultId = prior.readingResultId;
					reused = true;
					readingState = { ...prior, stale: false };
				} else {
					const result = await reading.ensureGeneralReading(projectId, { paperId: paper.id, bundleId, materialHash, requirementsVersion });
					readingResultId = result?.readingResultId ?? null;
					reused = Boolean(result?.reused);
					readingState = { readingResultId, bundleId, materialHash, requirementsVersion, readyAt: now(), reused, stale: false };
				}
			}
			// 章节定向提取：只对该论文明确关联的章节按问题提取（事务外，失败抛 ReviewError 交 M03）。
			const rows = [];
			if (single) {
				if (!hasFulltext || level === "abstract") throw new ReviewError("MATERIAL_MISSING", "精读需要可读取的 PDF 或已解析的论文全文");
				const existing = Object.values(raw.evidence).filter(e => e.reviewId === reviewId && e.paperId === paper.id
					&& !e.deprecated && !e.needsReview && e.sourceLevel !== "abstract" && e.sourceVersion === sourceVersion);
				if (sourceVersion && existing.length && reused && paper.reading?.cardVersion === review.outlineVersion) {
					return { ...empty, evidenceIds: existing.map(e => e.id), reused: 1 };
				}
				const questions = sectionIds.flatMap(id => {
					const section = raw.sections[id];
					return [{ text: [section.title, section.goal].filter(Boolean).join(" · ") }, ...(section.questions ?? [])];
				});
				questions.unshift({ text: "研究目的、样本、方法、定量结果、结论和局限。只记录可核对的原文证据。" });
				const extracted = await reading.extractEvidence(projectId, { paper, paperId: paper.id,
					sectionId: null, questions, sourceLevel: extractLevel, material, signal, readingResultId, review });
				for (const item of extracted ?? []) {
					const fields = buildEvidenceFields({ ...item, sectionId: null }, { paper, material, sourceVersion, readingResultId });
					if (fields?.sourceLevel !== "abstract" && fields?.sourceExcerpt.trim()) rows.push(fields);
				}
				if (!rows.length) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "未提取到带原文摘录的全文证据");
				if (readingState) readingState.cardVersion = review.outlineVersion;
			} else if (extractLevel) {
				for (const sectionId of sectionIds) {
					const section = raw.sections?.[sectionId];
					if (!section || section.reviewId !== reviewId || section.deleted) continue;
					const sectionLinked = Object.values(raw.sectionPaperLinks ?? {}).some(link => link.reviewId === reviewId && link.sectionId === sectionId && link.paperId === paper.id);
					const wpLinked = Boolean(wpId) && Object.values(raw.paperLinks ?? {}).some(link => link.reviewId === reviewId && link.paperId === paper.id && (link.workPackageIds ?? []).includes(wpId));
					if (!sectionLinked && !wpLinked) continue;
					// 缓存跳过：同 (paperId, sectionId, sourceVersion) 已有非弃用、非待复核且来源级别不低于当前级别的证据时直接复用。
					const targetRank = SOURCE_RANK[extractLevel] ?? 0;
					const cached = Object.values(raw.evidence ?? {}).some(ev =>
						ev.reviewId === reviewId && ev.paperId === paper.id && ev.sectionId === sectionId
						&& !ev.deprecated && ev.needsReview !== true
						&& (sourceVersion == null ? ev.sourceVersion == null : ev.sourceVersion === sourceVersion)
						&& (SOURCE_RANK[ev.sourceLevel] ?? 0) >= targetRank
					);
					if (cached) { reused = true; continue; }
					const extracted = await reading.extractEvidence(projectId, { paper, paperId: paper.id, sectionId, questions: section.questions ?? [], sourceLevel: extractLevel, material, review });
					for (const item of Array.isArray(extracted) ? extracted : []) {
						const fields = buildEvidenceFields(item, { paper, material, sectionId, sourceVersion, readingResultId });
						if (fields) rows.push(fields);
					}
				}
			}
			plans.push({ paperId: paper.id, readingState, rows, sourceVersion, reused, extractLevel });
		}
		// 无实质工作不写盘：精读复用状态、新证据、或材料版本变化导致的待复核三者皆无才提前返回。
		const hasWork = plans.some(plan => {
			if (plan.readingState || plan.rows.length > 0) return true;
			if (!plan.extractLevel) return false;
			return Object.values(raw.evidence ?? {}).some(row => row.reviewId === reviewId && row.paperId === plan.paperId
				&& !row.deprecated && row.sourceVersion !== plan.sourceVersion && row.needsReview !== true);
		});
		if (!hasWork) return { ...empty, reused: plans.filter(plan => plan.reused).length };
		return this.reviewStore().mutate(projectId, disk => {
			const rev = this.requireReview(disk, reviewId);
			if (single && (signal?.aborted || (runId && disk.workerRuns[runId]?.status !== "running") || rev.requirementsVersion !== review.requirementsVersion || rev.restartVersion !== review.restartVersion || rev.outlineVersion !== review.outlineVersion ||
				disk.workPackages[wpId]?.status !== "running" || disk.papers[wp.paperId]?.material?.materialHash !== raw.papers[wp.paperId]?.material?.materialHash))
				throw new ReviewError("STALE_INPUT", "文献或大纲已变更，请重新精读");
			const evidenceIds = [];
			const staleEvidenceIds = [];
			const affectedSectionIds = new Set();
			let added = 0;
			let reusedCount = 0;
			let changed = false;
			for (const plan of plans) {
				const paper = disk.papers?.[plan.paperId];
				if (!paper) continue;
				if (plan.readingState) {
					const prior = paper.reading;
					const next = plan.readingState;
					const readingChanged = !prior || prior.readingResultId !== next.readingResultId || prior.bundleId !== next.bundleId
						|| prior.materialHash !== next.materialHash || prior.requirementsVersion !== next.requirementsVersion || prior.stale !== next.stale || prior.cardVersion !== next.cardVersion;
					if (readingChanged) { paper.reading = { ...next }; bumpRevision(paper); changed = true; }
					if (plan.reused) reusedCount += 1;
				}
				// 材料版本变化：旧证据标记待复核（保留不删除，供用户复核）。
				if (plan.extractLevel) {
					for (const row of Object.values(disk.evidence ?? {})) {
						if (row.reviewId !== reviewId || row.paperId !== plan.paperId || row.deprecated) continue;
						if (row.sourceVersion !== plan.sourceVersion && row.needsReview !== true) {
							row.needsReview = true;
							bumpRevision(row);
							staleEvidenceIds.push(row.id);
							changed = true;
							if (row.sectionId) affectedSectionIds.add(row.sectionId);
						}
					}
				}
				const persisted = persistEvidenceRows(disk, reviewId, projectId, plan.rows);
				if (persisted.added > 0) changed = true;
				evidenceIds.push(...persisted.evidenceIds);
				added += persisted.added;
				for (const id of persisted.evidenceIds) {
					const row = disk.evidence[id];
					if (row?.sectionId) affectedSectionIds.add(row.sectionId);
				}
			}
			if (changed) {
				this.emitReviewEvent(disk, reviewId, "evidence.updated", {
					entityId: wpId ?? reviewId, revision: rev.revision,
					payload: { workPackageId: wpId, evidenceIds, added, staleEvidenceIds, reused: reusedCount, sectionIds: [...affectedSectionIds], source: "prepare" }
				});
				bumpRevision(rev);
			}
			return { reviewId, workPackageId: wpId, prepared: plans.length, evidenceIds, added, reused: reusedCount, staleEvidenceIds, revision: rev.revision };
		});
	},

	/**
	 * 子智能体精读上下文（M06-05，只读）：经 reviewGetSectionContext 钩子并入 papers。
	 * 全程只读（snapshot + 材料文本读取），绝不写盘。默认 includeExcerpts=false 返回紧凑全量清单，
	 * 避免 200+ 篇规模下全文摘录撑爆上下文；需精讲 anchor 论文时经 reviewReadPaperExcerpts 按需拉取。
	 */
	async reviewReadingContext({ projectId, reviewId, sectionIds, workPackageId, includeExcerpts = false } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const wp = raw.workPackages?.[workPackageId];
		const isolatedSearch = wp && review.config?.panelPlanning && reviewStage(review) === "proposal";
		const papers = wp?.unit === "write" ? wp.paperIds.map(id => raw.papers[id]).filter(Boolean)
			: associatedPapers(raw, reviewId, isolatedSearch ? [] : sectionIds ?? [], workPackageId ?? null);
		const requirementsVersion = review.requirementsVersion ?? 1;
		const rows = [];
		for (const paper of papers) {
			if (isolatedSearch && !eligiblePublication(paper)) continue;
			const link = findPaperLink(raw, reviewId, paper.id);
			const material = paper.material ?? null;
			const readingState = paper.reading ?? null;
			const level = effectiveSourceLevel(material);
			const materialHash = material?.materialHash ?? null;
			const stale = Boolean(readingState) && (readingState.materialHash !== materialHash || readingState.requirementsVersion !== requirementsVersion);
			const evidenceRows = Object.values(raw.evidence ?? {}).filter(row => row.reviewId === reviewId && row.paperId === paper.id && !row.deprecated);
			const needsReview = stale || evidenceRows.some(row => row.needsReview === true);
			const visualCandidates = [...new Map(
				evidenceRows.flatMap(row => Array.isArray(row.visualCandidates) ? row.visualCandidates : [])
					.filter(v => v && v.figureLabel)
					.map(v => [String(v.figureLabel), v])
			).values()];
			// 材料文本摘录仅在显式 includeExcerpts=true 时读取，防止大规模文献池撑爆上下文。
			let excerpt = null;
			const mdPath = material?.mdPath ?? null;
			if (includeExcerpts && mdPath && !isolatedSearch && wp?.unit !== "write") {
				try { excerpt = (await readFile(mdPath, "utf8")).slice(0, READING_EXCERPT_LIMIT); } catch { excerpt = null; }
			}
			if (includeExcerpts && !excerpt && wp?.unit !== "write" && paper.abstract) excerpt = String(paper.abstract).slice(0, READING_EXCERPT_LIMIT);
			rows.push({
				paperId: paper.id,
				title: paper.title ?? "",
				titleZh: paper.titleZh ?? null,
				summaryZh: paper.summaryZh ?? null,
				selection: link?.selection ?? "pending",
				selectionReason: link?.selectionReason ?? "",
				doi: paper.doi ?? null,
				year: paper.year ?? null,
				type: paper.type, journal: paper.journal,
				sourceLevel: level,
				materialStatus: material?.status ?? "missing",
				materialHash,
				sourceVersion: materialHash,
				bundleId: material?.bundleId ?? paper.bundleId ?? null,
				mdPath,
				siMdPath: material?.siMdPath ?? null,
				readingResultId: readingState?.readingResultId ?? null,
				reused: readingState?.reused ?? false,
				stale,
				needsReview,
				evidenceCount: evidenceRows.length,
				visualCandidates,
				locatorGranularity: level === "abstract" ? "abstract" : level === "supplement" ? "supplement" : "fulltext",
				excerpt,
				missing: (material?.status ?? "missing") !== "ready"
			});
		}
		return { papers: rows };
	},

	/**
	 * 按需读取指定论文的原文/SI/摘要摘录（只读，供写作子智能体深入剖析 anchor 论文）。
	 */
	async reviewReadPaperExcerpts({ projectId, reviewId, paperIds, maxCharsPerPaper = 12000 } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!Array.isArray(paperIds) || paperIds.length === 0) throw new ReviewError("INVALID_ARGUMENT", "paperIds 必须是非空数组");
		const limit = Math.max(500, Math.min(30000, Number.isFinite(Number(maxCharsPerPaper)) ? Number(maxCharsPerPaper) : 12000));
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		const items = [];
		for (const paperId of [...new Set(paperIds.map(id => String(id ?? "").trim()).filter(Boolean))]) {
			const paper = raw.papers?.[paperId];
			if (!paper || (paper.reviewId !== reviewId && !findPaperLink(raw, reviewId, paperId))) {
				items.push({ paperId, found: false, sourceLevel: "abstract", excerpt: "", siExcerpt: "" });
				continue;
			}
			const material = paper.material ?? null;
			const level = effectiveSourceLevel(material);
			let excerpt = "";
			if (material?.mdPath) {
				try { excerpt = (await readFile(material.mdPath, "utf8")).slice(0, limit); } catch { excerpt = ""; }
			}
			const hasMarkdown = Boolean(excerpt.trim());
			if (!hasMarkdown) excerpt = String(paper.abstract ?? "").slice(0, limit);
			let siExcerpt = "";
			if (material?.siMdPath) {
				try { siExcerpt = (await readFile(material.siMdPath, "utf8")).slice(0, Math.floor(limit / 2)); } catch { siExcerpt = ""; }
			}
			items.push({
				paperId,
				found: true,
				title: paper.title ?? "",
				year: paper.year ?? null,
				journal: paper.journal ?? "",
				sourceLevel: hasMarkdown ? level : "abstract",
				excerpt,
				siExcerpt
			});
		}
		return { reviewId, items };
	},

	/**
	 * 提交章节定向证据（M06-03，子智能体工具 lab_review_save_evidence）：
	 * 校验工作包输入版本（晚到/过期 → STALE_INPUT），按材料级别诚实规范化每条证据，
	 * 事务内去重持久化并发 evidence.updated。claim 为空 → INVALID_ARGUMENT。
	 */
	async reviewSaveEvidence({ projectId, reviewId, workPackageId, inputVersion, evidence } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!Array.isArray(evidence)) throw new ReviewError("INVALID_ARGUMENT", "evidence 必须是数组");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		let wp = null;
		if (workPackageId !== undefined && workPackageId !== null) {
			requireId(workPackageId, "工作包编号 workPackageId");
			wp = raw.workPackages?.[workPackageId];
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
			if (inputVersion !== undefined && inputVersion !== null && inputVersion !== wp.inputVersion) {
				throw new ReviewError("STALE_INPUT", `工作包输入已更新（当前 ${wp.inputVersion}，提交 ${inputVersion}），请基于最新上下文重新提取`, { currentInputVersion: wp.inputVersion });
			}
			if (wp.status === "stale") throw new ReviewError("STALE_INPUT", "工作包已标记 stale，请刷新上下文后重新提交证据", { currentInputVersion: wp.inputVersion });
		}
		const fields = [];
		for (const item of evidence) {
			if (!isPlainObject(item)) throw new ReviewError("INVALID_ARGUMENT", "证据条目必须是对象");
			const paperId = item.paperId;
			requireId(paperId, "论文编号 paperId");
			const paper = raw.papers?.[paperId];
			if (!paper || (paper.reviewId !== reviewId && !findPaperLink(raw, reviewId, paperId))) {
				throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
			}
			let sectionId = item.sectionId ?? null;
			if (sectionId == null && wp && (wp.sectionIds ?? []).length === 1) sectionId = wp.sectionIds[0];
			if (sectionId != null) {
				const section = raw.sections?.[sectionId];
				if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
			}
			const material = paper.material ?? null;
			const built = buildEvidenceFields(item, { paper, material, sectionId, sourceVersion: materialSourceVersion(material), readingResultId: paper.reading?.readingResultId ?? null });
			if (!built) throw new ReviewError("INVALID_ARGUMENT", "证据缺少有效论断 claim");
			fields.push(built);
		}
		return this.reviewStore().mutate(projectId, disk => {
			const review = this.requireReview(disk, reviewId);
			const { evidenceIds, added } = persistEvidenceRows(disk, reviewId, projectId, fields);
			if (added > 0) {
				this.emitReviewEvent(disk, reviewId, "evidence.updated", {
					entityId: wp?.id ?? reviewId, revision: review.revision,
					payload: { workPackageId: wp?.id ?? null, evidenceIds, added, source: "save" }
				});
				bumpRevision(review);
			}
			return { reviewId, workPackageId: wp?.id ?? null, evidenceIds, added, revision: review.revision, stale: false };
		});
	},

	/**
	 * 读取章节证据（M06-03，只读）：按章节/论文/问题/关系/来源级别/待复核过滤，
	 * 默认排除已弃用（includeDeprecated=true 才含），每行附论文书目子对象供界面引用。
	 */
	async reviewListEvidence({ projectId, reviewId, sectionId, paperId, questionId, relation, sourceLevel, needsReview, includeDeprecated = false } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof includeDeprecated !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "includeDeprecated 必须是布尔值");
		if (relation != null && !REVIEW_EVIDENCE_RELATIONS.includes(relation)) throw new ReviewError("INVALID_ARGUMENT", "relation 仅支持 supports/contradicts/qualifies/background");
		if (sourceLevel != null && !REVIEW_SOURCE_LEVELS.includes(sourceLevel)) throw new ReviewError("INVALID_ARGUMENT", "sourceLevel 仅支持 abstract/fulltext/supplement");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId != null) {
			const section = raw.sections?.[sectionId];
			if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		}
		let rows = Object.values(raw.evidence ?? {}).filter(row => row.reviewId === reviewId);
		if (!includeDeprecated) rows = rows.filter(row => !row.deprecated);
		if (sectionId != null) rows = rows.filter(row => row.sectionId === sectionId);
		if (paperId != null) rows = rows.filter(row => row.paperId === paperId);
		if (questionId != null) rows = rows.filter(row => row.questionId === questionId);
		if (relation != null) rows = rows.filter(row => row.relation === relation);
		if (sourceLevel != null) rows = rows.filter(row => row.sourceLevel === sourceLevel);
		if (needsReview != null) rows = rows.filter(row => Boolean(row.needsReview) === Boolean(needsReview));
		rows.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
		const evidence = rows.map(row => {
			const paper = raw.papers?.[row.paperId];
			return {
				...row,
				paper: paper ? {
					paperId: paper.id, title: paper.title ?? "", doi: paper.doi ?? null, year: paper.year ?? null,
					bundleId: paper.bundleId ?? paper.material?.bundleId ?? null, mdPath: paper.material?.mdPath ?? null
				} : null
			};
		});
		return { reviewId, evidence, total: evidence.length };
	},

	/**
	 * 编辑/弃用证据（M06-03，只读校验 + 单事务）：乐观并发 expectRevision；
	 * 仅允许编辑 claim/conditions/relation/sourceExcerpt/deprecated（用户可纠正论断与关系、
	 * 弃用失效证据）；来源级别/定位/版本/needsReview 属溯源与系统判定，不经此接口改写。
	 */
	async reviewUpdateEvidence({ projectId, reviewId, evidenceId, expectedRevision, claim, conditions, relation, sourceExcerpt, deprecated } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(evidenceId, "证据编号 evidenceId");
		if (relation !== undefined && !REVIEW_EVIDENCE_RELATIONS.includes(relation)) throw new ReviewError("INVALID_ARGUMENT", "relation 仅支持 supports/contradicts/qualifies/background");
		if (deprecated !== undefined && typeof deprecated !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "deprecated 必须是布尔值");
		if (claim !== undefined && (typeof claim !== "string" || !claim.trim())) throw new ReviewError("INVALID_ARGUMENT", "claim 不能为空");
		if (conditions !== undefined && typeof conditions !== "string") throw new ReviewError("INVALID_ARGUMENT", "conditions 必须是字符串");
		if (sourceExcerpt !== undefined && typeof sourceExcerpt !== "string") throw new ReviewError("INVALID_ARGUMENT", "sourceExcerpt 必须是字符串");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const row = raw.evidence?.[evidenceId];
			if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `证据 '${evidenceId}' 不存在`);
			expectRevision(row, expectedRevision, "证据");
			let changed = false;
			if (claim !== undefined && row.claim !== claim.trim()) { row.claim = claim.trim(); changed = true; }
			if (conditions !== undefined && row.conditions !== conditions) { row.conditions = conditions; changed = true; }
			if (relation !== undefined && row.relation !== relation) { row.relation = relation; changed = true; }
			if (sourceExcerpt !== undefined && row.sourceExcerpt !== sourceExcerpt) { row.sourceExcerpt = sourceExcerpt; changed = true; }
			if (deprecated !== undefined && row.deprecated !== deprecated) { row.deprecated = deprecated; changed = true; }
			if (changed) {
				bumpRevision(row);
				this.emitReviewEvent(raw, reviewId, "evidence.updated", {
					entityId: row.id, revision: row.revision,
					payload: { evidenceId: row.id, deprecated: row.deprecated, relation: row.relation, source: "update" }
				});
				bumpRevision(review);
			}
			return { reviewId, evidenceId: row.id, revision: row.revision, deprecated: row.deprecated, evidence: row };
		});
	}
};