/**
 * iBM Lab 文献综述 — 方向调研报告（申请书阶段，U05/U06）。契约见 contracts.js。
 *
 * 一个研究工作包对应一份方向报告（按 workPackageId upsert）：子智能体检索、实际阅读
 * 题录与摘要、筛选有效文献后，把检索式、有效文献、主题分类、综合总结、进展趋势、关键
 * 文献用途、同类综述比较、章节调整建议与需补检问题整理成报告。提交（submitted）即该
 * 方向完成，触发 M03 调度做完成判定；不需要全文、不撰写正文。
 *
 * 事务规则：校验/派生在事务外或锁内纯函数完成；锁内只落盘、expectRevision/bumpRevision
 * 与 emitReviewEvent。有效文献 paperId 必须在本综述文献池内（绝不凭空捏造）。同一论文
 * 跨方向共享书目，用途按方向分别记录在 keyPapers。冻结事件 direction_report.submitted。
 */

import { createDirectionReport, ReviewError, reviewStage, DIRECTION_TASK_TYPES } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";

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

function stringArray(value) {
	return (Array.isArray(value) ? value : []).map(item => String(item ?? "").trim()).filter(Boolean);
}

/** 本综述文献池成员判定：论文行属本综述，或经 paperLinks 关联到本综述。 */
function inPool(raw, reviewId, paperId) {
	const paper = raw.papers?.[paperId];
	if (!paper) return false;
	if (paper.reviewId === reviewId) return true;
	return Object.values(raw.paperLinks ?? {}).some(link => link.reviewId === reviewId && link.paperId === paperId);
}

/** 报告可写字段（内容字段）；status/submittedAt 由提交方法管理，不接受外部直写。 */
const REPORT_CONTENT_FIELDS = [
	"sectionIds", "taskType", "questions", "scope", "searchTasks", "paperIds", "themes",
	"summary", "advances", "keyPapers", "comparison", "sectionSuggestions",
	"supplementQuestions", "priorityFulltextPaperIds"
];

/** 规范化报告内容（纯函数）：类型校验 + 文献池成员过滤；未知字段拒绝。 */
export function normalizeReportContent(raw, reviewId, input, workPackage) {
	if (!isPlainObject(input)) throw new ReviewError("INVALID_ARGUMENT", "报告内容 report 必须是对象");
	// D9：兼容常见别名 queries→searchTasks、includedPaperIds→paperIds（不修改调用方对象）。
	input = { ...input };
	if (input.queries !== undefined && input.searchTasks === undefined) {
		input.searchTasks = (Array.isArray(input.queries) ? input.queries : []).map(item => (typeof item === "string" ? { query: item } : item));
		delete input.queries;
	}
	if (input.includedPaperIds !== undefined && input.paperIds === undefined) {
		input.paperIds = input.includedPaperIds;
		delete input.includedPaperIds;
	}
	const unknown = Object.keys(input).filter(key => !REPORT_CONTENT_FIELDS.includes(key));
	if (unknown.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `方向报告含不支持的字段：${unknown.join("、")}（允许：${REPORT_CONTENT_FIELDS.join("、")}）`, { unknown });
	}
	const sectionIds = stringArray(input.sectionIds ?? workPackage?.sectionIds ?? []);
	const taskType = DIRECTION_TASK_TYPES.includes(input.taskType) ? input.taskType : (workPackage?.taskType ?? "direction");
	// 有效文献/关键文献/优先全文文献都只认池内真实论文，过滤掉不存在的编号（不捏造）。
	const paperIds = [...new Set(stringArray(input.paperIds))].filter(id => inPool(raw, reviewId, id));
	const priorityFulltextPaperIds = [...new Set(stringArray(input.priorityFulltextPaperIds))].filter(id => inPool(raw, reviewId, id));
	const keyPapers = (Array.isArray(input.keyPapers) ? input.keyPapers : [])
		.filter(isPlainObject)
		.map(item => ({ paperId: String(item.paperId ?? "").trim(), purpose: String(item.purpose ?? "").trim(), note: String(item.note ?? "").trim() }))
		.filter(item => item.paperId && inPool(raw, reviewId, item.paperId));
	const searchTasks = (Array.isArray(input.searchTasks) ? input.searchTasks : [])
		.filter(isPlainObject)
		.map(item => ({ taskId: item.taskId ?? null, query: String(item.query ?? "").trim(), purpose: String(item.purpose ?? "").trim(), hits: Number.isFinite(item.hits) ? item.hits : null }))
		.filter(item => item.query || item.taskId);
	const themes = (Array.isArray(input.themes) ? input.themes : [])
		.filter(isPlainObject)
		.map(item => ({ name: String(item.name ?? "").trim(), paperIds: stringArray(item.paperIds).filter(id => inPool(raw, reviewId, id)), summary: String(item.summary ?? "").trim() }))
		.filter(item => item.name);
	const comparison = (Array.isArray(input.comparison) ? input.comparison : [])
		.filter(isPlainObject)
		.map(item => ({
			paperId: item.paperId && inPool(raw, reviewId, item.paperId) ? item.paperId : null,
			title: String(item.title ?? "").trim(), journal: String(item.journal ?? "").trim(),
			year: item.year ?? null, focus: String(item.focus ?? "").trim(), difference: String(item.difference ?? "").trim()
		}))
		.filter(item => item.title || item.paperId);
	const sectionSuggestions = (Array.isArray(input.sectionSuggestions) ? input.sectionSuggestions : [])
		.filter(isPlainObject)
		.map(item => ({ sectionId: item.sectionId ?? null, action: String(item.action ?? "").trim(), title: String(item.title ?? "").trim(), reason: String(item.reason ?? "").trim() }))
		.filter(item => item.reason || item.title);
	const supplementQuestions = (Array.isArray(input.supplementQuestions) ? input.supplementQuestions : [])
		.map(item => isPlainObject(item)
			? { query: String(item.query ?? "").trim(), reason: String(item.reason ?? "").trim(), sectionId: item.sectionId ?? null }
			: { query: String(item ?? "").trim(), reason: "", sectionId: null })
		.filter(item => item.query);
	return {
		sectionIds, taskType,
		questions: Array.isArray(input.questions) ? input.questions : (workPackage?.questions ?? []),
		scope: String(input.scope ?? workPackage?.scope ?? ""),
		searchTasks, paperIds, themes,
		summary: String(input.summary ?? "").trim(),
		advances: String(input.advances ?? "").trim(),
		keyPapers, comparison, sectionSuggestions, supplementQuestions, priorityFulltextPaperIds
	};
}

/** 最新报告排序：createdAt 降序 → revision 降序 → id 降序。 */
function sortReports(rows) {
	return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id));
}

export const reviewProposalReportMethods = {
	/**
	 * 保存方向调研报告（草稿，upsert by workPackageId）：子智能体工具 lab_review_save_direction_report。
	 * 校验工作包归属与输入版本；有效文献只认池内论文。保存不改变调度状态，提交才触发完成判定。
	 */
	async reviewSaveDirectionReport({ projectId, reviewId, workPackageId, report, inputVersion, expectedRevision, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(workPackageId, "工作包编号 workPackageId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		if (reviewStage(review) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "方向调研报告仅用于申请书阶段；全文阶段请撰写章节正文。");
		const wp = raw.workPackages?.[workPackageId];
		if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
		if (inputVersion !== undefined && inputVersion !== null && inputVersion !== wp.inputVersion) {
			throw new ReviewError("STALE_INPUT", `工作包输入版本已过期（当前 ${wp.inputVersion}，提交 ${inputVersion}），请重新读取上下文`, { currentInputVersion: wp.inputVersion });
		}
		const content = normalizeReportContent(raw, reviewId, report, wp);
		return this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			if (diskReview.restartVersion !== review.restartVersion) throw new ReviewError("STALE_INPUT", "综述已重新开始");
			expectRevision(diskReview, expectedRevision, "综述任务");
			const existing = sortReports(Object.values(disk.directionReports ?? {}).filter(row => row.reviewId === reviewId && row.workPackageId === workPackageId))[0] ?? null;
			let row;
			if (existing) {
				row = existing;
				Object.assign(row, content);
				row.inputVersion = wp.inputVersion;
				row.workerSessionId = callerSessionId ?? row.workerSessionId ?? null;
				// 重新保存已提交报告 → 回到草稿（完成后编辑方向 → 更新草案场景）。
				row.status = "draft";
				row.submittedAt = null;
				bumpRevision(row);
			} else {
				row = createDirectionReport(projectId, {
					reviewId, workPackageId, inputVersion: wp.inputVersion,
					workerSessionId: callerSessionId ?? null, status: "draft", ...content
				});
				disk.directionReports[row.id] = row;
			}
			// 完成后编辑方向报告：把已生成的申请书标记为草案，并持久化待汇总（不自动重检索）；
			// 重新提交报告或手动汇总即可基于新报告更新申请书草案。
			if (diskReview.proposalState === "completed") {
				const proposal = sortReports(Object.values(disk.proposals ?? {}).filter(p => p.reviewId === reviewId))[0];
				if (proposal && proposal.status === "generated") { proposal.status = "draft"; bumpRevision(proposal); }
				diskReview.proposalState = "reports_ready";
				diskReview.proposalPending = true;
				diskReview.proposalError = null;
				this.emitReviewEvent(disk, reviewId, "proposal.state_changed", { entityId: reviewId, revision: diskReview.revision, payload: { proposalState: "reports_ready", reason: "direction_report_edited" } });
			}
			bumpRevision(diskReview);
			return { reviewId, workPackageId, reportId: row.id, status: row.status, paperCount: row.paperIds.length, revision: diskReview.revision, report: row };
		});
	},

	/**
	 * 提交方向调研报告（submitted）：子智能体工具 lab_review_submit_direction_report。
	 * 要求报告已有综合总结（summary）；提交即该方向完成，事务外触发 reviewSchedule 做完成判定。
	 */
	async reviewSubmitDirectionReport({ projectId, reviewId, workPackageId, reportId, inputVersion, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		const result = await this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			if (reviewStage(diskReview) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "方向调研报告仅用于申请书阶段。");
			let row = reportId ? disk.directionReports?.[reportId] : null;
			if (!row && workPackageId) {
				row = sortReports(Object.values(disk.directionReports ?? {}).filter(r => r.reviewId === reviewId && r.workPackageId === workPackageId))[0] ?? null;
			}
			if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "方向调研报告不存在，请先 lab_review_save_direction_report 保存");
			if (!String(row.summary ?? "").trim()) throw new ReviewError("INVALID_ARGUMENT", "方向报告缺少综合总结 summary，请先补充再提交");
			if (inputVersion !== undefined && inputVersion !== null) {
				const wp = disk.workPackages?.[row.workPackageId];
				if (wp && inputVersion !== wp.inputVersion) throw new ReviewError("STALE_INPUT", `工作包输入版本已过期（当前 ${wp.inputVersion}，提交 ${inputVersion}）`, { currentInputVersion: wp.inputVersion });
			}
			row.status = "submitted";
			row.submittedAt = new Date().toISOString();
			if (callerSessionId) row.workerSessionId = callerSessionId;
			bumpRevision(row);
			bumpRevision(diskReview);
			this.emitReviewEvent(disk, reviewId, "direction_report.submitted", {
				entityId: row.id, revision: row.revision,
				payload: { workPackageId: row.workPackageId, reportId: row.id, taskType: row.taskType, paperCount: row.paperIds.length }
			});
			return { reviewId, workPackageId: row.workPackageId, reportId: row.id, status: row.status, submittedAt: row.submittedAt, revision: diskReview.revision };
		});
		await this.reviewSchedule(projectId, reviewId);
		return result;
	},

	/** 读取方向报告列表（只读）：按 workPackageId/status/taskType 过滤，createdAt 降序。 */
	async reviewListDirectionReports({ projectId, reviewId, workPackageId, status, taskType } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		let rows = Object.values(raw.directionReports ?? {}).filter(row => row.reviewId === reviewId);
		if (workPackageId != null) rows = rows.filter(row => row.workPackageId === workPackageId);
		if (status != null) rows = rows.filter(row => row.status === status);
		if (taskType != null) rows = rows.filter(row => row.taskType === taskType);
		rows = sortReports(rows);
		return { reviewId, reports: rows, total: rows.length, submittedCount: rows.filter(row => row.status === "submitted").length };
	},

	/** 读取单份方向报告（只读）：reportId 或 workPackageId 定位最新一份。 */
	async reviewGetDirectionReport({ projectId, reviewId, reportId, workPackageId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		let row = reportId ? raw.directionReports?.[reportId] : null;
		if (!row && workPackageId) {
			row = sortReports(Object.values(raw.directionReports ?? {}).filter(r => r.reviewId === reviewId && r.workPackageId === workPackageId))[0] ?? null;
		}
		if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "方向调研报告不存在");
		return { reviewId, report: row };
	},

	/**
	 * 删除/撤回方向调研报告（D7）：reportId 或 workPackageId 定位最新一份。
	 * 删除已提交报告使该方向回到未完成；若申请书已生成则回草案并持久化待汇总，
	 * 便于回退恒失败的综合输入。事务外触发调度重新判定。
	 */
	async reviewDeleteDirectionReport({ projectId, reviewId, reportId, workPackageId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		const result = await this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			expectRevision(diskReview, expectedRevision, "综述任务");
			let row = reportId ? disk.directionReports?.[reportId] : null;
			if (!row && workPackageId) {
				row = sortReports(Object.values(disk.directionReports ?? {}).filter(r => r.reviewId === reviewId && r.workPackageId === workPackageId))[0] ?? null;
			}
			if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "方向调研报告不存在");
			const removedId = row.id;
			const removedWorkPackageId = row.workPackageId;
			delete disk.directionReports[removedId];
			if (diskReview.proposalState === "completed") {
				const proposal = sortReports(Object.values(disk.proposals ?? {}).filter(p => p.reviewId === reviewId))[0];
				if (proposal && proposal.status === "generated") { proposal.status = "draft"; bumpRevision(proposal); }
				diskReview.proposalState = "reports_ready";
				diskReview.proposalPending = true;
				diskReview.proposalError = null;
				this.emitReviewEvent(disk, reviewId, "proposal.state_changed", { entityId: reviewId, revision: diskReview.revision, payload: { proposalState: "reports_ready", reason: "direction_report_deleted" } });
			}
			bumpRevision(diskReview);
			this.emitReviewEvent(disk, reviewId, "direction_report.deleted", { entityId: removedId, revision: diskReview.revision, payload: { reportId: removedId, workPackageId: removedWorkPackageId } });
			return { reviewId, reportId: removedId, workPackageId: removedWorkPackageId, deleted: true, revision: diskReview.revision };
		});
		await this.reviewSchedule(projectId, reviewId);
		return result;
	}
};