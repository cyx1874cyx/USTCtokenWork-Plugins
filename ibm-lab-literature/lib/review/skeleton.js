/**
 * iBM Lab 文献综述 — 综述骨架参考（选题/大纲规划输入）。
 *
 * 骨架保存在宿主模板管理（labNoteTemplates kind=skeleton）。任务只选择版本并冻结
 * 节点快照；后续模板改版不影响已确认大纲。骨架不接入版式校验或导出渲染。
 */

import { ReviewError } from "./contracts.js";
import { bumpRevision, expectRevision } from "./store.js";

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function skeletonService(ctx) {
	const service = ctx?.get?.("labNoteTemplates");
	if (!service) throw new ReviewError("DEPENDENCY_UNAVAILABLE", "模板管理服务不可用，无法读取综述骨架参考");
	return service;
}

function snapshotOf(template) {
	if (template.kind !== "skeleton") throw new ReviewError("INVALID_ARGUMENT", `模板 '${template.id}' 不是综述骨架参考（kind=${template.kind}）`);
	const nodes = (template.skeletonNodes ?? []).map(node => ({ ...node, sourceRef: { ...(node.sourceRef ?? {}) } }));
	if (nodes.length === 0) throw new ReviewError("INVALID_ARGUMENT", `骨架 '${template.id}' 没有章节节点，请先在模板管理中补充`);
	return {
		id: template.id,
		version: template.version,
		name: template.name,
		docType: template.skeletonMeta?.docType ?? "review",
		docTitle: template.skeletonMeta?.docTitle ?? "",
		nodes,
		meta: template.skeletonMeta ?? null
	};
}

export const reviewSkeletonMethods = {
	/** 可选的骨架版本（模板管理 → 综述骨架参考）。 */
	async reviewListSkeletons({ projectId } = {}) {
		requireProject(projectId);
		const service = skeletonService(this.ctx);
		const rows = await service.list("skeleton");
		return { skeletons: rows, defaultId: null };
	},

	/** 读取骨架内容：id 缺省时返回本任务已冻结的快照；指定 id/version 时读模板库（预览用，不改变任务）。 */
	async reviewGetSkeleton({ projectId, reviewId, id, version } = {}) {
		requireProject(projectId);
		const service = skeletonService(this.ctx);
		if (id) {
			const template = await service.resolve(id, version);
			if (!template) throw new ReviewError("NOT_FOUND", `综述骨架 '${id}'${version ? `@${version}` : ""} 不存在`);
			return { skeleton: snapshotOf(template), frozen: false };
		}
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		return { skeleton: review.skeletonSnapshot ?? null, ref: review.skeletonRef ?? null, frozen: Boolean(review.skeletonSnapshot) };
	},

	/** 为任务选择骨架版本并冻结快照；id=null 或 clear=true 清除选择。只记录输入，不改大纲、不启动检索。 */
	async reviewSetSkeleton({ projectId, reviewId, id, version, clear, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const service = skeletonService(this.ctx);
		let snapshot = null;
		const clearing = clear === true || id === null;
		if (!clearing) {
			if (typeof id !== "string" || !id.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少骨架编号 id；清除骨架请传 clear=true 或 id=null");
			const template = await service.resolve(id.trim(), version);
			if (!template) throw new ReviewError("NOT_FOUND", `综述骨架 '${id}'${version ? `@${version}` : ""} 不存在`);
			snapshot = snapshotOf(template);
		}
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			review.skeletonRef = snapshot ? { id: snapshot.id, version: snapshot.version, name: snapshot.name, docType: snapshot.docType } : null;
			review.skeletonSnapshot = snapshot;
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "skeleton.changed", {
				entityId: reviewId, revision: review.revision,
				payload: { skeletonRef: review.skeletonRef, nodeCount: snapshot?.nodes?.length ?? 0 }
			});
			return { skeletonRef: review.skeletonRef, skeleton: review.skeletonSnapshot, revision: review.revision };
		});
	}
};