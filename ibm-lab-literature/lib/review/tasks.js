/**
 * iBM Lab 文献综述 — 任务与需求（M01，批次 A）。
 *
 * 输入提交即持久化；需求变更保留完整旧版本快照，影响 REQUIREMENT_PLAN_FIELDS
 * 的变更把下游工作包标记 stale（保留已有成果）。契约见 contracts.js，
 * 事务/事件规则见 store.js 与 index.js。
 */

import { createReviewTask, ReviewError, REQUIREMENT_PLAN_FIELDS, REQUIREMENT_FIELDS, REVIEW_STAGES, REVIEW_WRITING_DEPTHS, reviewStage, normalizeProposalTemplateRef } from "./contracts.js";
import { expectRevision, bumpRevision, REVIEW_COLLECTIONS } from "./store.js";
import { listAvailableModels, normalizeModelRouting, normalizePipelineVersion } from "./model-routing.js";
import { removeSections } from "./article-git.js";
import { assertKnownKeys } from "./outline.js";
import { normalizeProposalTemplate } from "dsh-lab-agent/proposal-template";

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

/** 需求补丁校验：未知字段拒绝；枚举/形状在边界处验证，避免静默写入无效需求。 */
export function validateRequirementPatch(patch) {
	assertKnownKeys(patch, REQUIREMENT_FIELDS, "需求补丁");
	const stringArray = (key) => {
		if (patch[key] !== undefined && (!Array.isArray(patch[key]) || patch[key].some(item => typeof item !== "string"))) {
			throw new ReviewError("INVALID_ARGUMENT", `${key} 必须是字符串数组`);
		}
	};
	stringArray("inclusion"); stringArray("exclusion"); stringArray("comparisonDimensions"); stringArray("languages");
	if (patch.timeRange !== undefined) {
		if (!isPlainObject(patch.timeRange)) throw new ReviewError("INVALID_ARGUMENT", "timeRange 必须是对象 {from,to}");
		assertKnownKeys(patch.timeRange, ["from", "to"], "timeRange");
		for (const key of ["from", "to"]) {
			if (patch.timeRange[key] !== undefined && patch.timeRange[key] !== null && !Number.isFinite(patch.timeRange[key])) {
				throw new ReviewError("INVALID_ARGUMENT", `timeRange.${key} 必须是年份数字或 null`);
			}
		}
	}
	if (patch.languagePlan !== undefined && patch.languagePlan !== null) {
		if (!isPlainObject(patch.languagePlan)) throw new ReviewError("INVALID_ARGUMENT", "languagePlan 必须是对象 {draft,final,submission} 或 null");
		assertKnownKeys(patch.languagePlan, ["draft", "final", "submission"], "languagePlan");
		for (const key of ["draft", "final", "submission"]) {
			const value = patch.languagePlan[key];
			if (value !== undefined && value !== null && (typeof value !== "string" || !value.trim())) {
				throw new ReviewError("INVALID_ARGUMENT", `languagePlan.${key} 必须是语言名称字符串或 null（如 "中文"、"English"）`);
			}
		}
	}
	if (patch.openAccessOnly !== undefined && typeof patch.openAccessOnly !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "openAccessOnly 必须是布尔值");
	if (patch.styleRegister !== undefined && !["general", "journal", "thesis"].includes(patch.styleRegister)) {
		throw new ReviewError("INVALID_ARGUMENT", "styleRegister 仅支持 general/journal/thesis；语言组合请用 languagePlan");
	}
	if (patch.writingDepth !== undefined && !REVIEW_WRITING_DEPTHS.includes(patch.writingDepth)) {
		throw new ReviewError("INVALID_ARGUMENT", `writingDepth 仅支持 ${REVIEW_WRITING_DEPTHS.join("/")}`);
	}
	if (patch.citationPolicy !== undefined && patch.citationPolicy !== null) {
		if (!isPlainObject(patch.citationPolicy)) throw new ReviewError("INVALID_ARGUMENT", "citationPolicy 必须是对象 {allowAbstractCluster?,minCoverageWarning?} 或 null");
		assertKnownKeys(patch.citationPolicy, ["allowAbstractCluster", "minCoverageWarning"], "citationPolicy");
		if (patch.citationPolicy.allowAbstractCluster !== undefined && typeof patch.citationPolicy.allowAbstractCluster !== "boolean") {
			throw new ReviewError("INVALID_ARGUMENT", "citationPolicy.allowAbstractCluster 必须是布尔值");
		}
		if (patch.citationPolicy.minCoverageWarning !== undefined && (!Number.isFinite(patch.citationPolicy.minCoverageWarning) || patch.citationPolicy.minCoverageWarning < 0 || patch.citationPolicy.minCoverageWarning > 1)) {
			throw new ReviewError("INVALID_ARGUMENT", "citationPolicy.minCoverageWarning 必须是 0–1 之间的数字");
		}
	}
	if (patch.proposalTemplate !== undefined) {
		// 版式契约在需求边界严格校验（null 表示无模板）；非法形状/枚举直接拒绝。
		normalizeProposalTemplate(patch.proposalTemplate);
	}
	if (patch.proposalTemplateRef !== undefined) normalizeProposalTemplateRef(patch.proposalTemplateRef);
	for (const key of ["topic", "purpose", "notes", "citationFormat", "targetJournal", "voice"]) {
		if (patch[key] !== undefined && typeof patch[key] !== "string") throw new ReviewError("INVALID_ARGUMENT", `${key} 必须是字符串`);
	}
}

/** 需求合并：对象字段（timeRange/targetLength）嵌套合并，其余整体替换。 */
export function mergeRequirements(current, patch) {
	const merged = { ...current };
	for (const [key, value] of Object.entries(patch)) {
		merged[key] = isPlainObject(value) && isPlainObject(current[key]) ? { ...current[key], ...value } : value;
	}
	return merged;
}

/** 变更字段与计划影响：供 M02/M03 判定下游 stale，历史快照可追溯。 */
export function computeRequirementChange(current, patch) {
	const merged = mergeRequirements(current, patch);
	const changedFields = Object.keys(patch).filter(key => JSON.stringify(merged[key]) !== JSON.stringify(current[key]));
	const planImpact = changedFields.some(key => REQUIREMENT_PLAN_FIELDS.includes(key));
	return { merged, changedFields, planImpact };
}

/** 级联删除（纯函数）：只删本综述所属行与其事件；精读/检索等共享存储不受影响。 */
export function deleteReviewRows(raw, reviewId) {
	const removed = {};
	for (const name of REVIEW_COLLECTIONS) {
		if (name === "reviews") continue;
		let count = 0;
		for (const [id, row] of Object.entries(raw[name] ?? {})) {
			if (row?.reviewId === reviewId) { delete raw[name][id]; count += 1; }
		}
		removed[name] = count;
	}
	delete raw.reviews[reviewId];
	const before = (raw.events ?? []).length;
	raw.events = (raw.events ?? []).filter(event => event.reviewId !== reviewId);
	removed.events = before - raw.events.length;
	return removed;
}

/** 课题共享 _integrated.md 当前内容归属：最新整合版本行（sectionId=null）的 reviewId；无则 null。 */
export function integratedOwnerReviewId(raw) {
	const rows = Object.values(raw?.revisions ?? {}).filter(row => row.sectionId === null || row.sectionId === undefined);
	rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || String(b.id).localeCompare(String(a.id)));
	return rows[0]?.reviewId ?? null;
}

export const reviewTaskMethods = {
	/** 新建综述：提交即落盘；requestId 幂等，重复提交返回同一任务。默认进入申请书阶段。 */
	async reviewCreate({ projectId, title, rawRequest, requirements, sessionId, config, requestId, stage } = {}) {
		requireProject(projectId);
		if (typeof rawRequest !== "string" || !rawRequest.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少研究主题与需求原文 rawRequest");
		if (requirements !== undefined && requirements !== null && !isPlainObject(requirements)) throw new ReviewError("INVALID_ARGUMENT", "requirements 必须是对象");
		if (config !== undefined && config !== null && !isPlainObject(config)) throw new ReviewError("INVALID_ARGUMENT", "config 必须是对象");
		if (stage !== undefined && stage !== null && !REVIEW_STAGES.includes(stage)) throw new ReviewError("INVALID_ARGUMENT", "stage 仅支持 proposal/fulltext");
		return this.reviewStore().mutate(projectId, raw => {
			if (requestId) {
				const existing = Object.values(raw.reviews).find(row => row.projectId === projectId && row.requestId === requestId);
				if (existing) return { reviewId: existing.id, revision: existing.revision, sessionId: existing.sessionId, task: existing };
			}
			const task = createReviewTask(projectId, { title, rawRequest, requirements, sessionId, config, stage });
			if (requestId) task.requestId = requestId;
			raw.reviews[task.id] = task;
			this.emitReviewEvent(raw, task.id, "review.created", {
				entityId: task.id, revision: task.revision,
				payload: { title: task.title, sessionId: task.sessionId, requestId: requestId ?? null }
			});
			return { reviewId: task.id, revision: task.revision, sessionId: task.sessionId, task };
		});
	},

	async reviewGet({ projectId, reviewId, historyVersion } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const history = raw.reviewHistory?.[reviewId] ?? [];
		if (historyVersion != null) {
			const prior = history.find(row => row.version === historyVersion);
			if (!prior) throw new ReviewError("NOT_FOUND", "未找到综述版本");
			const final = prior.revisions.filter(r => r.sectionId === null).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
			const text = final?.commitHash ? await this.readHistoricalDocument(projectId, final.commitHash) : "";
			return { previous: { ...prior, text } };
		}
		const editing = this._reviewEditing?.get(JSON.stringify([projectId, reviewId]));
		return { ...review, stage: reviewStage(review), editingLabel: editing?.label,
			history: history.map(({ version, node, at }) => ({ version, node, at })) };
	},

	/** 任务摘要按 updatedAt 倒序；归档任务默认不列出。 */
	async reviewList({ projectId, includeArchived = false } = {}) {
		requireProject(projectId);
		const raw = await this.reviewStore().snapshot(projectId);
		return Object.values(raw.reviews)
			.filter(row => row.projectId === projectId && (includeArchived || !row.archived))
			.map(row => ({
				id: row.id, title: row.title, runStatus: row.runStatus, phase: row.phase,
				editorialStatus: row.runStatus === "completed" ? row.editorialStatus : null,
				stage: reviewStage(row), proposalState: row.proposalState ?? null,
				proposalProgress: row.proposalProgress ?? null,
				updatedAt: row.updatedAt, requirementsVersion: row.requirementsVersion,
				outlineVersion: row.outlineVersion, archived: !!row.archived
			}))
			.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)) || b.id.localeCompare(a.id));
	},

	async reviewRename({ projectId, reviewId, title, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof title !== "string" || !title.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少新标题 title");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			review.title = title.trim();
			bumpRevision(review);
			return { reviewId, revision: review.revision, title: review.title };
		});
	},

	/** 归档只改标记：不级联删除共享论文、精读与检索记录。 */
	async reviewArchive({ projectId, reviewId, archived = true, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			review.archived = archived !== false;
			bumpRevision(review);
			return { reviewId, revision: review.revision, archived: review.archived };
		});
	},

	/**
	 * 删除综述：先取消运行中调度，再级联删除本综述的大纲/正文/证据等记录与事件，
	 * 章节 md 从专用 git 仓库移除并提交一次。精读条目、文件夹与检索任务在独立存储，
	 * 不随综述删除，保留给用户复用。
	 */
	async reviewDelete({ projectId, reviewId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const preview = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(preview, reviewId);
		expectRevision(review, expectedRevision, "综述任务");
		if (["running", "queued", "waiting_material", "paused"].includes(review.runStatus)) {
			await this.reviewCancel({ projectId, reviewId }).catch(() => { /* best-effort：取消失败不阻塞删除 */ });
		}
		const sectionIds = Object.values(preview.sections ?? {}).filter(row => row.reviewId === reviewId).map(row => row.id);
		// 级联宿主侧资源与 git 删除同在 store 锁外；仍被其他综述（含归档）引用的检索任务/文件夹跳过，避免误删共享数据。
		const otherReviewIds = new Set(Object.values(preview.reviews ?? {}).filter(row => row.projectId === projectId && row.id !== reviewId).map(row => row.id));
		const sharedTaskIds = new Set(Object.values(preview.searchLinks ?? {}).filter(link => otherReviewIds.has(link.reviewId) && link.searchTaskId).map(link => link.searchTaskId));
		const sharedFolderIds = new Set(Object.values(preview.sections ?? {}).filter(row => otherReviewIds.has(row.reviewId) && row.folderId).map(row => row.folderId));
		const cascadeTaskIds = [...new Set(Object.values(preview.searchLinks ?? {}).filter(link => link.reviewId === reviewId && link.searchTaskId).map(link => link.searchTaskId))].filter(id => !sharedTaskIds.has(id));
		const cascadeFolderIds = [...new Set(Object.values(preview.sections ?? {}).filter(row => row.reviewId === reviewId && row.folderId).map(row => row.folderId))].filter(id => !sharedFolderIds.has(id));
		for (const taskId of cascadeTaskIds) await this.reviewAdapters().search.deleteTask(projectId, taskId);
		for (const folderId of cascadeFolderIds) await this.deleteReadingFolder({ projectId, id: folderId });
		// _integrated.md 为课题共享文件：仅当当前内容属于本综述（最新整合版本行）时才删除。
		const fileIds = integratedOwnerReviewId(preview) === reviewId ? [...sectionIds, "_integrated"] : sectionIds;
		// git 删除在 store 锁外完成（article-git 自有 per-repo 串行队列）。
		const dir = await this.reviewArticleDir(projectId);
		const commitHash = await removeSections(dir, fileIds, `删除综述：${review.title}`);
		return this.reviewStore().mutate(projectId, raw => {
			this.requireReview(raw, reviewId);
			if (raw.reviewHistory) delete raw.reviewHistory[reviewId];
			const removed = deleteReviewRows(raw, reviewId);
			return { reviewId, deleted: true, commitHash, removed, cascaded: { searchTaskIds: cascadeTaskIds, folderIds: cascadeFolderIds } };
		});
	},

	async reviewBindSession({ projectId, reviewId, sessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(sessionId, "会话编号 sessionId");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			// Rebinding the assistant does not change a finished manuscript or its editorial inputs.
			if (review.sessionId !== sessionId && review.runStatus !== "completed") bumpRevision(review);
			review.sessionId = sessionId;
			return { reviewId, revision: review.revision, sessionId };
		});
	},

	/** 需求变更：旧版本完整快照入历史；影响计划时下游工作包 stale 且 inputVersion+1。 */
	async reviewUpdateRequirements({ projectId, reviewId, patch, expectedRevision, note } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!isPlainObject(patch)) throw new ReviewError("INVALID_ARGUMENT", "需求变更 patch 必须是对象");
		validateRequirementPatch(patch);
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			const previous = review.requirements;
			const { merged, changedFields, planImpact } = computeRequirementChange(previous, patch);
			review.requirementHistory.push({
				version: review.requirementsVersion,
				requirements: previous,
				changedFields,
				planImpact,
				changedAt: new Date().toISOString(),
				note: typeof note === "string" ? note : ""
			});
			review.requirements = merged;
			review.requirementsVersion += 1;
			const affectedWorkPackageIds = [];
			if (planImpact) {
				for (const wp of Object.values(raw.workPackages)) {
					if (wp.reviewId !== reviewId || wp.deleted) continue;
					wp.status = "stale";
					wp.inputVersion = (wp.inputVersion ?? 1) + 1;
					bumpRevision(wp);
					affectedWorkPackageIds.push(wp.id);
				}
			}
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "requirements.changed", {
				entityId: reviewId, revision: review.revision,
				payload: { requirementsVersion: review.requirementsVersion, changedFields, planImpact, affectedWorkPackageIds }
			});
			return { revision: review.revision, requirementsVersion: review.requirementsVersion, planImpact, changedFields, affectedWorkPackageIds };
		});
	},

	async reviewRequirementsHistory({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		return {
			requirements: review.requirements,
			requirementsVersion: review.requirementsVersion,
			requirementHistory: review.requirementHistory ?? []
		};
	},

	/** 枚举宿主可用模型列表，供前端手动配置强模型与普通模型。 */
	async reviewListModels() {
		return listAvailableModels(this.ctx);
	},

	/** 更新综述流程与双模型分层配置（pipelineVersion / modelRouting）。 */
	async reviewUpdateConfig({ projectId, reviewId, pipelineVersion, modelRouting, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (pipelineVersion === undefined && modelRouting === undefined) {
			throw new ReviewError("INVALID_ARGUMENT", "请至少指定 pipelineVersion 或 modelRouting");
		}
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			review.config = review.config ?? {};
			if (pipelineVersion !== undefined) {
				review.config.pipelineVersion = normalizePipelineVersion(pipelineVersion, review.config.pipelineVersion ?? "v1");
			}
			if (modelRouting !== undefined) {
				review.config.modelRouting = normalizeModelRouting(modelRouting, review.config.modelRouting);
			}
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "review.config_changed", {
				entityId: reviewId,
				revision: review.revision,
				payload: {
					pipelineVersion: review.config.pipelineVersion ?? "v1",
					modelRouting: review.config.modelRouting ?? { architect: null, worker: null }
				}
			});
			return {
				reviewId,
				revision: review.revision,
				config: {
					pipelineVersion: review.config.pipelineVersion ?? "v1",
					modelRouting: review.config.modelRouting ?? { architect: null, worker: null }
				}
			};
		});
	}
};