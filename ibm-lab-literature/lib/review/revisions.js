/**
 * iBM Lab 文献综述 — 章节正文（git 跟踪的 md 文件为唯一正文来源）。
 *
 * 每次保存提交一次 git；版本行只记录提交哈希、引用锚点与输入版本等元数据。
 * 无候选/锁定/人工优先机制，版本历史交给 git，前端只渲染当前 md。
 *
 * 事务规则：git 提交在 store 锁外完成（article-git 自有 per-repo 串行队列），
 * 锁内只追加元数据行、bumpRevision 与 emitReviewEvent。冻结事件仅
 * section.revision_created（新建版本行时发）。
 */

import {
	createReviewRevision, makeId, ReviewError, reviewStage, REVIEW_AUTHOR_TYPES, REVIEW_CITATION_ROLES
} from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { saveSection, readRevisionBody, readIntegratedCommit } from "./article-git.js";
import { effectiveSourceLevel, materialSourceVersion } from "./evidence.js";
import { backfillBundleForPaper } from "./materials.js";
import { extractInlinePaperIds, buildCoverageLedger } from "./citations.js";
import { extractFigureSlots } from "./figures.js";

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

/** 章节最新版本行：createdAt/revision 最新；无则 null（尚未写作）。 */
function latestRevision(raw, reviewId, sectionId) {
	const rows = Object.values(raw.revisions ?? {}).filter(row => row.reviewId === reviewId && row.sectionId === sectionId);
	rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id));
	return rows[0] ?? null;
}

/** 章节当前关联论文 id（稳定排序）：只认池内真实存在的论文行。 */
function sectionPaperIds(raw, reviewId, sectionId) {
	const ids = new Set();
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (link.reviewId === reviewId && link.sectionId === sectionId && raw.papers?.[link.paperId]) ids.add(link.paperId);
	}
	return [...ids].sort((a, b) => a.localeCompare(b));
}

/** 章节关联的 included/priority 论文 id（覆盖率账本分母，含并入父节的子节）。 */
export function sectionEligiblePoolPaperIds(raw, reviewId, sectionId) {
	const ids = new Set();
	const targetSections = new Set([sectionId]);
	for (const child of Object.values(raw.sections ?? {})) {
		if (child.reviewId === reviewId && !child.deleted && child.parentId === sectionId && child.writingMode === "merged_into_parent") {
			targetSections.add(child.id);
		}
	}
	const selectionByPaper = new Map();
	for (const link of Object.values(raw.paperLinks ?? {})) {
		if (link.reviewId === reviewId) selectionByPaper.set(link.paperId, link.selection ?? "pending");
	}
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (link.reviewId !== reviewId || !targetSections.has(link.sectionId) || !raw.papers?.[link.paperId]) continue;
		const selection = selectionByPaper.get(link.paperId) ?? "pending";
		if (["included", "priority"].includes(selection)) ids.add(link.paperId);
	}
	return [...ids].sort((a, b) => a.localeCompare(b));
}

/** 章节当前非弃用证据 id（稳定排序）。 */
function sectionEvidenceIds(raw, reviewId, sectionId) {
	return Object.values(raw.evidence ?? {})
		.filter(row => row.reviewId === reviewId && row.sectionId === sectionId && !row.deprecated)
		.map(row => row.id)
		.sort((a, b) => a.localeCompare(b));
}

/**
 * 规范化引用锚点段落（纯函数）：blockId 缺省生成且章内唯一。
 * 正文文本以 git md 为准，blocks 只承载 blockId 与 citationRefs 锚点。
 */
export function normalizeBlocks(blocks) {
	if (!Array.isArray(blocks)) return { blocks: [], error: "blocks 必须是数组" };
	const normalized = [];
	const seen = new Set();
	for (const item of blocks) {
		if (!isPlainObject(item)) return { blocks: [], error: "段落条目必须是对象" };
		let blockId = item.blockId;
		if (blockId === undefined || blockId === null) blockId = makeId("blk");
		if (typeof blockId !== "string" || !blockId.trim()) return { blocks: [], error: "blockId 必须是非空字符串" };
		if (seen.has(blockId)) return { blocks: [], error: `blockId '${blockId}' 在章节内重复` };
		seen.add(blockId);
		if (item.citationRefs !== undefined && !Array.isArray(item.citationRefs)) return { blocks: [], error: "段落 citationRefs 必须是数组" };
		const block = { blockId };
		if (Array.isArray(item.citationRefs)) block.citationRefs = item.citationRefs;
		normalized.push(block);
	}
	return { blocks: normalized };
}

/**
 * 章节待更新提示（纯函数，只读派生）：最新版本行的生成输入与当前章节关联论文/
 * 非弃用证据比对，仅新增输入使相关章节 stale；无版本行的章节尚未写作，不算待更新。
 */
export function sectionUpdateHints(raw, reviewId) {
	const sections = Object.values(raw.sections ?? {})
		.filter(section => section.reviewId === reviewId && !section.deleted)
		.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
	return sections.map(section => {
		const latest = latestRevision(raw, reviewId, section.id);
		if (!latest) return { sectionId: section.id, stale: false, newPaperIds: [], newEvidenceIds: [] };
		const capturedPapers = new Set(latest.inputVersions?.paperIds ?? []);
		const capturedEvidence = new Set(latest.inputVersions?.evidenceIds ?? []);
		const newPaperIds = sectionPaperIds(raw, reviewId, section.id).filter(id => !capturedPapers.has(id));
		const newEvidenceIds = sectionEvidenceIds(raw, reviewId, section.id).filter(id => !capturedEvidence.has(id));
		return {
			sectionId: section.id,
			stale: newPaperIds.length > 0 || newEvidenceIds.length > 0,
			newPaperIds,
			newEvidenceIds
		};
	});
}

/**
 * 引用校验助手（纯函数）：paperId 必须在文献池（本综述论文行或池关联），
 * evidenceId 若给出必须存在且属本综述；blockId 若给出必须是非空字符串。
 * 引用按 blockId 绑定论文，不按段落索引重绑（AC08-03）。校验失败抛稳定错误码。
 */
export function validateCitationRefs(raw, reviewId, refs) {
	if (!Array.isArray(refs)) throw new ReviewError("INVALID_ARGUMENT", "citationRefs 必须是数组");
	const normalized = [];
	for (const ref of refs) {
		if (!isPlainObject(ref)) throw new ReviewError("INVALID_ARGUMENT", "引用条目必须是对象");
		const paperId = ref.paperId;
		if (!paperId || typeof paperId !== "string") throw new ReviewError("INVALID_ARGUMENT", "引用缺少论文编号 paperId");
		const paper = raw.papers?.[paperId];
		if (!paper || (paper.reviewId !== reviewId && !findPaperLink(raw, reviewId, paperId))) {
			throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		}
		if (ref.blockId !== undefined && ref.blockId !== null && (typeof ref.blockId !== "string" || !ref.blockId.trim())) {
			throw new ReviewError("INVALID_ARGUMENT", "引用 blockId 必须是非空字符串");
		}
		let evidenceId = null;
		if (ref.evidenceId !== undefined && ref.evidenceId !== null) {
			evidenceId = ref.evidenceId;
			const evidence = raw.evidence?.[evidenceId];
			if (!evidence || evidence.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `证据 '${evidenceId}' 不存在`);
		}
		if (ref.role !== undefined && ref.role !== null && !REVIEW_CITATION_ROLES.includes(ref.role)) {
			throw new ReviewError("INVALID_ARGUMENT", `引用 role 仅支持 ${REVIEW_CITATION_ROLES.join("/")}`);
		}
		const entry = {};
		if (typeof ref.blockId === "string" && ref.blockId.trim()) entry.blockId = ref.blockId;
		entry.paperId = paperId;
		entry.evidenceId = evidenceId;
		if (REVIEW_CITATION_ROLES.includes(ref.role)) entry.role = ref.role;
		normalized.push(entry);
	}
	return normalized;
}

/**
 * 全文已读判定（纯函数）：材料须 ready 且为全文级；精读状态过期一律视为未读；
 * 通用精读报告完成，或存在当前材料版本的非弃用全文级证据（无需复核），视为已读。
 */
/**
 * 用户显式摘要降级：unavailable/skipped 是待下载清单里的人工决定，允许以摘要级证据
 * 继续写作；与系统失败（parse_failed）和默认未获取（missing）严格区分。
 */
export function isExplicitAbstractFallback(material) {
	return material?.status === "unavailable" || material?.status === "skipped";
}

export function fulltextReadState({ material, reportReady, evidenceRows, readingState, requirementsVersion }) {
	if (material?.status === "parse_failed") return { read: false, reason: "全文解析失败" };
	if (material?.status !== "ready" || effectiveSourceLevel(material) !== "fulltext") return { read: false, reason: "尚未获取全文" };
	if (readingState && (readingState.materialHash !== (material?.materialHash ?? null) || readingState.requirementsVersion !== requirementsVersion)) {
		return { read: false, reason: "精读结果已过期，需重新精读" };
	}
	if (reportReady) return { read: true, reason: null };
	const materialVersion = materialSourceVersion(material);
	const currentEvidence = (evidenceRows ?? []).some(row => !row.deprecated && row.needsReview !== true
		&& row.sourceLevel === "fulltext" && materialVersion != null && row.sourceVersion === materialVersion);
	if (currentEvidence) return { read: true, reason: null };
	return { read: false, reason: "尚未精读全文" };
}

export const reviewRevisionMethods = {
	/** 智能体提交前置校验：分级校验全文精读。anchor/comparative 必须全文精读；cluster_support 在策略允许且论文为 included/priority、有摘要时放行。 */
	async _reviewAssertFulltextRead(projectId, reviewId, raw, refs) {
		const roleRank = { cluster_support: 0, comparative: 1, anchor: 2 };
		const strictestRole = new Map();
		for (const ref of refs) {
			if (!ref?.paperId) continue;
			const role = roleRank[ref.role] !== undefined ? ref.role : "anchor";
			const prev = strictestRole.get(ref.paperId);
			if (!prev || roleRank[role] > roleRank[prev]) strictestRole.set(ref.paperId, role);
		}
		const citedIds = [...strictestRole.keys()].sort();
		if (citedIds.length === 0) return;
		const review = raw.reviews?.[reviewId];
		const requirementsVersion = review?.requirementsVersion ?? 1;
		const allowAbstractCluster = review?.requirements?.citationPolicy?.allowAbstractCluster !== false;
		const reading = this.reviewAdapters().reading;
		const unread = [];
		let projectBundles = null;
		for (const paperId of citedIds) {
			const paper = raw.papers?.[paperId];
			if (!paper) continue;
			// 用户显式摘要降级：允许以摘要级证据写作，不再要求全文精读。
			if (isExplicitAbstractFallback(paper.material)) continue;
			// 分级放行：经核验 included/priority 摘要级文献允许作为 cluster_support 参与背景/趋势簇状引用。
			if (strictestRole.get(paperId) === "cluster_support" && allowAbstractCluster) {
				const link = findPaperLink(raw, reviewId, paperId);
				const hasAbstractOrSummary = Boolean(String(paper.abstract ?? "").trim() || String(paper.summaryZh ?? "").trim());
				if (["included", "priority"].includes(link?.selection) && hasAbstractOrSummary) continue;
			}
			// 与 M05 刷新同一回填判定：精读面板上传的 PDF（唯一强标识）不因缺绑定被误拒。
			let effective = paper;
			if (!paper.bundleId) {
				projectBundles ??= this.listBundles(projectId);
				const backfill = backfillBundleForPaper(paper, projectBundles);
				if (backfill) effective = { ...paper, bundleId: backfill.id };
			}
			const material = await reading.getMaterial(projectId, paperId, effective);
			const reportReady = typeof reading.isReadingReportReady === "function"
				? await reading.isReadingReportReady(projectId, material.bundleId ?? effective.bundleId ?? null).catch(() => false)
				: false;
			const evidenceRows = Object.values(raw.evidence ?? {}).filter(row => row.reviewId === reviewId && row.paperId === paperId);
			const state = fulltextReadState({ material, reportReady, evidenceRows, readingState: paper.reading ?? null, requirementsVersion });
			if (!state.read) unread.push({ paperId, title: paper.titleZh || paper.title || paperId, reason: state.reason });
		}
		if (unread.length > 0) {
			throw new ReviewError("MATERIAL_MISSING",
				`不能提交正文：${unread.length} 篇被引用文献尚未完成全文精读。请先获取全文并完成精读，再撰写正文：\n${unread.map(row => `・${row.title}（${row.reason}）`).join("\n")}`,
				{ unread });
		}
	},

	/**
	 * 保存章节正文：把 md 写入 git 跟踪文件并提交一次，再追加版本元数据行。
	 * authorType 仅 agent/human；无候选/锁定/冲突降级，保存即生效。
	 */
	async reviewSaveSectionRevision({ projectId, reviewId, sectionId, content, blocks, citationRefs, condensationNotes, figureSlots, tableSpecs, authorType, expectedRevision, inputVersions, message, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(sectionId, "章节编号 sectionId");
		const requestedAuthor = authorType ?? "agent";
		if (!REVIEW_AUTHOR_TYPES.includes(requestedAuthor)) throw new ReviewError("INVALID_ARGUMENT", "authorType 仅支持 agent/human");
		if (typeof content !== "string") throw new ReviewError("INVALID_ARGUMENT", "content 必须是字符串");
		if (blocks !== undefined && !Array.isArray(blocks)) throw new ReviewError("INVALID_ARGUMENT", "blocks 必须是数组");
		if (inputVersions !== undefined && inputVersions !== null && !isPlainObject(inputVersions)) throw new ReviewError("INVALID_ARGUMENT", "inputVersions 必须是对象");
		if (condensationNotes !== undefined && condensationNotes !== null && !Array.isArray(condensationNotes)) throw new ReviewError("INVALID_ARGUMENT", "condensationNotes 必须是数组");
		const normalized = normalizeBlocks(blocks ?? []);
		if (normalized.error) throw new ReviewError("INVALID_ARGUMENT", normalized.error);

		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		// 申请书阶段不撰写章节正文：子智能体产出方向调研报告，正文写作属第二阶段（全文）。
		if (requestedAuthor === "agent" && reviewStage(raw.reviews[reviewId]) === "proposal") {
			throw new ReviewError("INVALID_ARGUMENT", "当前为综述申请书阶段，不撰写章节正文。请改用 lab_review_save_direction_report 提交方向调研报告；全文写作在申请书完成后的第二阶段进行。");
		}
		const section = raw.sections?.[sectionId];
		if (!section || section.reviewId !== reviewId || section.deleted) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在或已删除`);
		const topRefs = citationRefs === undefined || citationRefs === null ? [] : validateCitationRefs(raw, reviewId, citationRefs);
		// 从正文自动提取稳定锚点 [@paperId]，合并入引用清单（未显式登记的锚点同样校验池内归属）。
		const inlineIds = extractInlinePaperIds(content);
		const knownRefIds = new Set([...topRefs, ...normalized.blocks.flatMap(b => b.citationRefs ?? [])].map(r => r.paperId));
		for (const id of inlineIds) {
			if (knownRefIds.has(id)) continue;
			const paper = raw.papers?.[id];
			if (!paper || (paper.reviewId !== reviewId && !findPaperLink(raw, reviewId, id))) {
				throw new ReviewError("NOT_FOUND", `正文引用的论文 '${id}'（[@${id}]）不在本综述文献池中`);
			}
			topRefs.push({ paperId: id, evidenceId: null });
			knownRefIds.add(id);
		}
		for (const block of normalized.blocks) {
			if (block.citationRefs !== undefined) block.citationRefs = validateCitationRefs(raw, reviewId, block.citationRefs);
		}
		// 提取并校验结构化图占位块 figure-slot（sourcePaperId 必须在文献池内）。
		const poolPaperIds = new Set([
			...Object.values(raw.papers ?? {}).filter(p => p.reviewId === reviewId).map(p => p.id),
			...Object.values(raw.paperLinks ?? {}).filter(l => l.reviewId === reviewId).map(l => l.paperId)
		]);
		const extractedFigures = extractFigureSlots(content, { sectionId, validPaperIds: poolPaperIds });
		if (extractedFigures.errors.length > 0 && requestedAuthor === "agent") {
			throw new ReviewError("INVALID_ARGUMENT", `图占位块 figure-slot 校验失败：${extractedFigures.errors.map(e => e.message).join("；")}`, { errors: extractedFigures.errors });
		}
		const savedFigureSlots = extractedFigures.slots.length > 0
			? extractedFigures.slots.map(({ rawBlock, ...rest }) => rest)
			: (Array.isArray(figureSlots) ? figureSlots : []);
		const allEffectiveRefs = [...topRefs, ...normalized.blocks.flatMap(block => block.citationRefs ?? [])];

		// 智能体提交闸门：未读全文不得撰写正文（人工保存不受限；cluster_support 按策略分级放行）。
		if (requestedAuthor === "agent") {
			await this._reviewAssertFulltextRead(projectId, reviewId, raw, allEffectiveRefs);
		}

		// git 提交在 store 锁外完成：article-git 自有 per-repo 串行队列避免 index.lock 竞争。
		const dir = await this.reviewArticleDir(projectId);
		const commitMessage = String(message ?? "").trim() || `${requestedAuthor === "human" ? "人工" : "智能体"}更新：${section.title}`;
		const commitHash = await saveSection(dir, sectionId, content, commitMessage);

		const result = await this.reviewStore().mutate(projectId, disk => {
			const review = this.requireReview(disk, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			if (review.restartVersion !== raw.reviews[reviewId].restartVersion) throw new ReviewError("STALE_INPUT", "综述已重新开始，请重新读取章节");
			const freshSection = disk.sections?.[sectionId];
			if (!freshSection || freshSection.reviewId !== reviewId || freshSection.deleted) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在或已删除`);
			const latest = latestRevision(disk, reviewId, sectionId);
			const capturedInputs = inputVersions ?? {
				requirementsVersion: review.requirementsVersion,
				basedOnRevision: latest?.revision ?? 0,
				evidenceIds: sectionEvidenceIds(disk, reviewId, sectionId),
				paperIds: sectionPaperIds(disk, reviewId, sectionId)
			};
			const coverageLedger = buildCoverageLedger({
				poolPaperIds: sectionEligiblePoolPaperIds(disk, reviewId, sectionId),
				citationRefs: allEffectiveRefs,
				condensationNotes: condensationNotes ?? []
			});
			const row = createReviewRevision(projectId, {
				reviewId, sectionId, commitHash, message: commitMessage,
				blocks: normalized.blocks, citationRefs: topRefs,
				authorType: requestedAuthor, inputVersions: capturedInputs,
				coverageLedger,
				figureSlots: savedFigureSlots,
				tableSpecs: Array.isArray(tableSpecs) ? tableSpecs : []
			});
			disk.revisions[row.id] = row;
			this.emitReviewEvent(disk, reviewId, "section.revision_created", {
				entityId: row.id, revision: row.revision,
				payload: { sectionId, revisionId: row.id, authorType: requestedAuthor, commitHash }
			});
			bumpRevision(review);
			return { reviewId, sectionId, revisionId: row.id, commitHash, authorType: requestedAuthor, revision: review.revision, revisionRow: row };
		});
		// 模块子智能体改本模块正文后，把变更传递给主智能体统筹协调（全局引用编号与引言/摘要/结论）。
		// 主智能体自身保存（callerSessionId === parentSessionId）不通知，避免自激循环。
		const boundSection = raw.sections?.[sectionId];
		if (requestedAuthor === "agent" && boundSection?.parentSessionId && callerSessionId !== boundSection.parentSessionId && typeof this._reviewNotifyMain === "function") {
			this._reviewNotifyMain(boundSection.parentSessionId, `模块「${boundSection.title}」正文已更新（章节 ${sectionId}）。请统筹全局引用编号与引言/摘要/结论；本模块正文由该模块子智能体负责。`);
		}
		return result;
	},

	/** 读取章节当前正文 md（git 工作区文件，唯一正文来源）。 */
	async readHistoricalDocument(projectId, hash) {
		return readIntegratedCommit(await this.reviewArticleDir(projectId), hash);
	},

	async reviewReadSectionBody({ projectId, reviewId, sectionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId !== undefined && sectionId !== null) {
			const section = raw.sections?.[sectionId];
			if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		}
		const dir = await this.reviewArticleDir(projectId);
		if (sectionId == null) {
			const latest = Object.values(raw.revisions ?? {}).filter(row => row.reviewId === reviewId && row.sectionId === null)
				.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id))[0];
			return { reviewId, sectionId: null, content: latest?.commitHash ? await readIntegratedCommit(dir, latest.commitHash) : "" };
		}
		const content = await readRevisionBody(dir, sectionId, latestRevision(raw, reviewId, sectionId), raw.reviews[reviewId]);
		return { reviewId, sectionId: sectionId ?? null, content };
	},

	/**
	 * 读取正文版本元数据列表（只读）：按章节/作者过滤，createdAt 降序、id 稳定；
	 * 每行附章节级 stale 派生。正文文本不在此返回，经 reviewReadSectionBody 读 git md。
	 */
	async reviewListRevisions({ projectId, reviewId, sectionId, authorType } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (authorType !== undefined && authorType !== null && !REVIEW_AUTHOR_TYPES.includes(authorType)) {
			throw new ReviewError("INVALID_ARGUMENT", "authorType 仅支持 agent/human");
		}
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId !== undefined && sectionId !== null) {
			const section = raw.sections?.[sectionId];
			if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		}
		const hints = new Map(sectionUpdateHints(raw, reviewId).map(hint => [hint.sectionId, hint]));
		let rows = Object.values(raw.revisions ?? {}).filter(row => row.reviewId === reviewId);
		if (sectionId != null) rows = rows.filter(row => row.sectionId === sectionId);
		if (authorType != null) rows = rows.filter(row => row.authorType === authorType);
		rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
		const revisions = rows.map(row => ({ ...row, stale: hints.get(row.sectionId)?.stale ?? false }));
		return { reviewId, revisions, total: revisions.length };
	},

	/** 读取单个正文版本元数据（只读）：commitHash/blocks/citationRefs/inputVersions。 */
	async reviewGetRevision({ projectId, reviewId, revisionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(revisionId, "正文版本编号 revisionId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		const row = raw.revisions?.[revisionId];
		if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `正文版本 '${revisionId}' 不存在`);
		return { reviewId, revision: row };
	},

	/**
	 * 局部退回重写（B6）：保留章节全部已有修订历史 revisions 与 git 提交，
	 * 将覆盖该章节的工作包递增 inputVersion 并重置为 ready，写入退回修改意见，
	 * 必要时唤醒已完成/失败综述回到 writing，随后触发调度重新派发该章节子智能体。
	 */
	async reviewRejectSection({ projectId, reviewId, sectionId, feedback, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(sectionId, "章节编号 sectionId");
		const trimmedFeedback = typeof feedback === "string" ? feedback.trim() : "";
		if (!trimmedFeedback) throw new ReviewError("INVALID_ARGUMENT", "退回重写必须填写修改意见 feedback");

		const result = await this.reviewStore().mutate(projectId, disk => {
			const review = this.requireReview(disk, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			if (reviewStage(review) === "proposal") {
				throw new ReviewError("INVALID_ARGUMENT", "当前为综述申请书阶段，章节退回重写仅适用于全文写作阶段");
			}
			const section = disk.sections?.[sectionId];
			if (!section || section.reviewId !== reviewId || section.deleted) {
				throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在或已删除`);
			}
			const wp = Object.values(disk.workPackages ?? {})
				.filter(row => row.reviewId === reviewId && !row.deleted && row.unit !== "read" && (row.sectionIds ?? []).includes(sectionId))
				.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id))[0];
			if (!wp) {
				throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 未关联活跃写作工作包，无法退回重写`);
			}
			if (wp.status === "running") {
				throw new ReviewError("INVALID_ARGUMENT", "该章节正在撰写中，请待当前轮次结束或暂停后再退回重写");
			}
			const previous = latestRevision(disk, reviewId, sectionId);
			const at = new Date().toISOString();
			const rejection = {
				id: makeId("rej"),
				feedback: trimmedFeedback,
				previousRevisionId: previous?.id ?? null,
				at
			};
			if (!Array.isArray(section.rejectionHistory)) section.rejectionHistory = [];
			section.rejectionHistory.push(rejection);
			bumpRevision(section);

			wp.inputVersion = (wp.inputVersion ?? 1) + 1;
			wp.status = "ready";
			wp.error = null;
			wp.retryHint = `审阅退回重写意见：${trimmedFeedback}\n请基于本章节现有正文、关联文献与证据定向修订，完成后重新保存并提交章节正文；系统会完整保留此前的修订历史。`;
			wp.lastProgressAt = at;
			bumpRevision(wp);

			// 回收该工作包仍在运行中的旧 workerRun（例如暂停后退回），避免旧 worker 覆盖重写正文。
			const reclaimedRunIds = [];
			for (const run of Object.values(disk.workerRuns ?? {})) {
				if (run.workPackageId !== wp.id || run.status !== "running") continue;
				run.status = "cancelled";
				run.error = { code: "CANCELLED", message: "审阅退回重写：回收先前运行", at };
				run.lastProgressAt = at;
				bumpRevision(run);
				reclaimedRunIds.push(run.id);
				const step = run.stepId ? disk.steps?.[run.stepId] : null;
				if (step && step.status === "running") {
					step.status = "cancelled";
					bumpRevision(step);
				}
			}

			if (["completed", "failed", "waiting_material"].includes(review.runStatus)) {
				review.runStatus = "running";
				review.phase = "writing";
				review.blockedReason = null;
				review.completionSummary = null;
				review.lastNotifiedTransition = null;
			} else if (review.runStatus === "running") {
				review.phase = "writing";
			}
			bumpRevision(review);

			this.emitReviewEvent(disk, reviewId, "work_package.updated", {
				entityId: wp.id,
				revision: wp.revision,
				payload: {
					workPackageId: wp.id,
					sectionId,
					action: "section_rejected",
					rejectionId: rejection.id,
					previousRevisionId: rejection.previousRevisionId,
					inputVersion: wp.inputVersion,
					reclaimedRunIds
				}
			});
			return {
				reviewId,
				sectionId,
				workPackageId: wp.id,
				inputVersion: wp.inputVersion,
				previousRevisionId: rejection.previousRevisionId,
				reclaimedRunIds,
				rejection,
				runStatus: review.runStatus,
				phase: review.phase,
				revision: review.revision
			};
		});

		if (result.reclaimedRunIds.length > 0) {
			const adapter = typeof this.reviewAdapters === "function" ? this.reviewAdapters().worker : null;
			for (const runId of result.reclaimedRunIds) {
				this._reviewWorkerSignals?.get(runId)?.abort();
				try { await adapter?.cancel?.(runId); } catch { /* best-effort，取消状态已持久化 */ }
			}
		}

		if (typeof this.reviewSchedule === "function") {
			await this.reviewSchedule(projectId, reviewId);
		}
		return result;
	}
};