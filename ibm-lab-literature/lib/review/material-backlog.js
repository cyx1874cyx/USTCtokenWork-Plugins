/**
 * iBM Lab 文献综述 — 缺失全文批量补全闭环（B4）。
 *
 * 把各全文综述仍缺正文/补充材料的论文汇总成项目级清单，供前端一次性选择：
 * - 浏览器批量捕获（复用 manual_capture_browser_batch）；
 * - 本地拖拽/多选上传（逐个 reviewUploadMaterial，解析进度沿用 PDF 入库任务）；
 * - 摘要降级：标记 unavailable/skipped、登记 material_missing 缺口，并把等待全文的
 *   章节工作包复位 ready，交由既有 M03 调度继续写作。
 *
 * 材料解析完成后的自动唤醒仍由 materials.js 的 refresh-on-read 负责：论文完全就绪
 * 时把 waiting_material 工作包置回 ready 并调用 reviewSchedule，本模块不重复该路径。
 */

import { createReviewGap, ReviewError, reviewStage } from "./contracts.js";
import { bumpRevision } from "./store.js";
import { affectedWaitingWorkPackages, downloadListRows, isMaterialFullyReady, normalizeMaterialRequirement } from "./materials.js";

const DEFAULT_SKIP_REASON = "全文暂不可得，采用摘要级证据继续写作";

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function now() {
	return new Date().toISOString();
}

function sectionTitles(raw, sectionIds) {
	return (sectionIds ?? [])
		.map((id) => ({ id, title: raw.sections?.[id]?.title ?? "" }))
		.filter((row) => row.title);
}

/**
 * 构建项目级缺失材料清单（纯函数）。
 * 默认只汇总全文写作阶段、未归档综述；reviewId 可限定单个综述。
 * item 以 reviewId|paperId 为唯一键（材料行属于具体综述）。
 */
export function buildMaterialBacklog(raw, projectId, { reviewId = null } = {}) {
	if (!projectId) throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	const reviews = Object.values(raw?.reviews ?? {})
		.filter((row) => row && row.projectId === projectId && !row.archived)
		.filter((row) => (reviewId && row.id === reviewId) || reviewStage(row) === "fulltext")
		.filter((row) => !reviewId || row.id === reviewId)
		.sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")) || String(a.id).localeCompare(String(b.id)));
	const items = [];
	const groups = [];
	const byStatus = {};
	for (const review of reviews) {
		const rows = downloadListRows(raw, review.id, { includeUnavailable: !review.config?.panelPlanning });
		const waitingWorkPackages = Object.values(raw?.workPackages ?? {})
			.filter((wp) => wp.reviewId === review.id && !wp.deleted)
			.filter((wp) => wp.status === "waiting_material")
			.map((wp) => ({
				id: wp.id,
				title: wp.title ?? "",
				sectionIds: wp.sectionIds ?? [],
				sections: sectionTitles(raw, wp.sectionIds),
				inputVersion: wp.inputVersion ?? 1
			}));
		const groupItems = rows.map((row) => {
			const waitingIds = waitingWorkPackages
				.filter((wp) => (wp.sectionIds ?? []).some((id) => (row.sectionIds ?? []).includes(id)))
				.map((wp) => wp.id);
			const status = row.material?.status ?? "missing";
			byStatus[status] = (byStatus[status] ?? 0) + 1;
			return {
				key: `${review.id}|${row.paperId}`,
				reviewId: review.id,
				reviewTitle: review.title ?? "",
				reviewRunStatus: review.runStatus ?? "",
				paperId: row.paperId,
				title: row.title ?? "",
				titleZh: row.titleZh ?? null,
				doi: row.doi ?? null,
				year: row.year ?? null,
				journal: row.journal ?? null,
				sourceUrl: row.sourceUrl ?? null,
				bundleId: row.bundleId ?? null,
				selection: row.selection,
				materialStatus: status,
				materialError: row.material?.error?.message ?? null,
				needsFulltext: row.needsFulltext !== false,
				needsSi: row.needsSi === true,
				sectionIds: row.sectionIds ?? [],
				sections: row.sections ?? [],
				waitingWorkPackageIds: waitingIds
			};
		});
		items.push(...groupItems);
		groups.push({
			reviewId: review.id,
			title: review.title ?? "",
			runStatus: review.runStatus ?? "",
			stage: reviewStage(review),
			items: groupItems,
			total: groupItems.length,
			waitingWorkPackages,
			waitingWorkPackageCount: waitingWorkPackages.length
		});
	}
	return {
		projectId,
		reviewId: reviewId ?? null,
		reviews: groups,
		items,
		total: items.length,
		withBundleCount: items.filter((item) => item.bundleId).length,
		withSourceUrlCount: items.filter((item) => item.sourceUrl).length,
		waitingWorkPackageCount: groups.reduce((sum, group) => sum + group.waitingWorkPackageCount, 0),
		byStatus,
		generatedAt: now()
	};
}

function paperLink(raw, reviewId, paperId) {
	return Object.values(raw.paperLinks ?? {}).find((link) => link.reviewId === reviewId && link.paperId === paperId) ?? null;
}

function isPoolPaper(raw, reviewId, paperId) {
	const paper = raw.papers?.[paperId];
	if (!paper) return null;
	if (paper.reviewId === reviewId) return paper;
	const linked = Object.values(raw.paperLinks ?? {}).some((link) => link.reviewId === reviewId && link.paperId === paperId);
	return linked ? paper : null;
}

export const reviewMaterialBacklogMethods = {
	/**
	 * 项目级缺失材料清单（只读）。会自动刷新当前材料状态（refresh-on-read），
	 * 以便刚完成解析的论文立即从清单消失并唤醒章节。
	 */
	async reviewMaterialBacklog({ projectId, reviewId } = {}) {
		requireProject(projectId);
		if (reviewId !== undefined && reviewId !== null) requireId(reviewId, "综述任务编号 reviewId");
		const preview = await this.reviewStore().snapshot(projectId);
		const targets = Object.values(preview.reviews ?? {})
			.filter((row) => row.projectId === projectId && !row.archived)
			.filter((row) => (reviewId && row.id === reviewId) || reviewStage(row) === "fulltext")
			.filter((row) => !reviewId || row.id === reviewId);
		for (const review of targets) {
			try { await this.reviewGetDownloadList({ projectId, reviewId: review.id, includeUnavailable: true }); }
			catch { /* 单个综述刷新失败不阻断其它综述的汇总。 */ }
		}
		const raw = await this.reviewStore().snapshot(projectId);
		return buildMaterialBacklog(raw, projectId, { reviewId: reviewId ?? null });
	},

	/**
	 * 摘要降级（批量）：把所选论文标记为 unavailable/skipped，登记 material_missing
	 * 缺口，并把受影响且仍在 waiting_material 的章节工作包复位 ready；事务外触发
	 * 既有调度继续写作。skip=true 表示用户明确跳过（不再重复索要），false 表示
	 * 暂时无法获取但仍保留在清单中。
	 */
	async reviewBatchSkipMaterials({ projectId, reviewId, paperIds, reason, skip = true } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!Array.isArray(paperIds) || paperIds.length === 0) throw new ReviewError("INVALID_ARGUMENT", "请选择要降级的论文 paperIds");
		const ids = [...new Set(paperIds.map((id) => String(id ?? "").trim()).filter(Boolean))];
		if (ids.length === 0) throw new ReviewError("INVALID_ARGUMENT", "paperIds 不能为空");
		if (typeof skip !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "skip 必须是布尔值");
		const text = String(reason ?? "").trim() || DEFAULT_SKIP_REASON;
		const preview = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(preview, reviewId);
		const beforeWriting = reviewStage(review) === "proposal" && review.proposalState === "completed";
		if (reviewStage(review) !== "fulltext" && !beforeWriting) throw new ReviewError("INVALID_ARGUMENT", "请先完成申请书");
		const result = await this.reviewStore().mutate(projectId, (raw) => {
			const diskReview = this.requireReview(raw, reviewId);
			if (reviewStage(diskReview) !== reviewStage(review) || (beforeWriting && diskReview.proposalState !== "completed"))
				throw new ReviewError("STALE_INPUT", "综述状态已更新，请刷新");
			const allowed = beforeWriting ? new Set(downloadListRows(raw, reviewId).map(row => row.paperId)) : null;
			const status = skip ? "skipped" : "unavailable";
			const skippedPaperIds = [];
			const alreadyReadyPaperIds = [];
			const readyWorkPackageIds = [];
			const gapIds = [];
			const missingPaperIds = [];
			for (const paperId of ids) {
				const paper = isPoolPaper(raw, reviewId, paperId);
				if (!paper) { missingPaperIds.push(paperId); continue; }
				if (allowed && !allowed.has(paperId)) { missingPaperIds.push(paperId); continue; }
				const previous = paper.material && typeof paper.material === "object" ? paper.material : {};
				// 已经拿到全文的论文不能被降级覆盖；前端清单也不会列出它们。
				if (isMaterialFullyReady(previous, normalizeMaterialRequirement(paperLink(raw, reviewId, paperId)?.materialRequirement))) {
					alreadyReadyPaperIds.push(paperId);
					continue;
				}
				paper.material = {
					...previous,
					status,
					sourceLevel: "abstract",
					reason: text,
					error: { code: "MATERIAL_MISSING", stage: "availability", message: text },
					updatedAt: now()
				};
				bumpRevision(paper);
				skippedPaperIds.push(paperId);
				const sectionIds = Object.values(raw.sectionPaperLinks ?? {})
					.filter((link) => link.reviewId === reviewId && link.paperId === paperId)
					.map((link) => link.sectionId);
				const description = `论文《${paper.title || paper.doi || paperId}》全文无法获取：${text}`;
				let gap = Object.values(raw.gaps ?? {}).find((row) => row.reviewId === reviewId && row.type === "material_missing"
					&& row.status === "open" && (row.paperId === paperId || (!row.paperId && row.description === description)));
				if (!gap) {
					gap = createReviewGap(projectId, {
						reviewId,
						sectionId: sectionIds[0] ?? null,
						description,
						type: "material_missing",
						searchObjective: beforeWriting ? "" : `寻找《${paper.title || paper.doi || paperId}》的替代全文或可获取版本`
					});
					gap.paperId = paperId;
					raw.gaps[gap.id] = gap;
					this.emitReviewEvent(raw, reviewId, "gap.created", {
						entityId: gap.id, revision: gap.revision,
						payload: { paperId, sectionId: gap.sectionId, type: gap.type, status: gap.status, description, reason: text }
					});
				}
				gapIds.push(gap.id);
				this.emitReviewEvent(raw, reviewId, "material.failed", {
					entityId: paperId, revision: paper.revision,
					payload: { paperId, status, reason: text, skip, gapId: gap.id, bundleId: paper.material.bundleId ?? null }
				});
				for (const wp of affectedWaitingWorkPackages(raw, reviewId, paper)) {
					wp.status = "ready";
					bumpRevision(wp);
					readyWorkPackageIds.push(wp.id);
					this.emitReviewEvent(raw, reviewId, "work_package.ready", {
						entityId: wp.id, revision: wp.revision,
						payload: { sectionIds: wp.sectionIds, dependencies: wp.dependencies, inputVersion: wp.inputVersion, reason: "material_skipped", paperId }
					});
				}
			}
			if (skippedPaperIds.length > 0) bumpRevision(diskReview);
			return {
				reviewId,
				status,
				skippedPaperIds,
				alreadyReadyPaperIds,
				missingPaperIds,
				readyWorkPackageIds: [...new Set(readyWorkPackageIds)],
				gapIds,
				revision: diskReview.revision
			};
		});
		if (!beforeWriting && result.skippedPaperIds.length > 0) {
			try { await this.reviewSchedule(projectId, reviewId); } catch { /* 调度异常不撤销已落盘的降级决定。 */ }
		}
		return result;
	}
};
