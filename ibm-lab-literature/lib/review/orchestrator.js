import { sectionBudgets, evidenceMatrix } from "./composition.js";
import { commitScreening, SCREENING_RULES } from "./screening.js";
/**
 * iBM Lab 文献综述 — 持久化编排与并行子智能体（M03，批次 B）。契约见 contracts.js。
 *
 * 调度以持久化状态为准：工作包依赖全部 succeeded 才 ready，按 priority 降序领取，
 * 章节并发受 config.maxParallelWorkers 限制，模型总并发受 config.maxModelConcurrency
 * 信号量限制（阅读并发不乘以章节并发）。每次执行创建 WorkerRun + Step（attempt 递增、
 * 保留旧记录），租约过期可回收，幂等键防重复业务成果。所有写操作走 mutate（锁内只做
 * 快速磁盘提交），模型/网络调用在锁外；子智能体经 worker 适配器启动，成果经 submit
 * 回调回传 reviewSubmitWorkPackage。完成必须对应持久化成果，模型会话结束≠完成。
 */

/* global AbortController */
import { createHash } from "node:crypto";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import {
	createReviewWorkerRun, createReviewStep, createDirectionReport, createReviewGap, ReviewError, paperIdentityKey, reviewStage
} from "./contracts.js";
import { bumpRevision } from "./store.js";
import { styleGuideFor } from "./style-guide.js";
import { supplementBudgetStatus } from "./proposal-synthesis.js";
import {
	DIRECTION_STALL_MS, buildDirectionProgress, directionGroupKey, recordDirectionProgress
} from "./direction-progress.js";

const DEFAULT_MAX_PARALLEL = 3;
const DEFAULT_MAX_MODEL = 4;
const DEFAULT_LEASE_MS = 1800000;
/** 暂时错误可重试；其余（INVALID_ARGUMENT/CYCLE_REJECTED/STALE_INPUT 等）拒绝重试。
 *  TIMEOUT 额外受降级重试上限（每包最多 1 次缩小范围重试）约束。 */
const RETRYABLE_CODES = new Set(["DEPENDENCY_UNAVAILABLE", "RATE_LIMITED", "TIMEOUT"]);
const CLAIMABLE_STATUSES = new Set(["ready", "pending", "stale"]);
const OPEN_GAP_STATUSES = new Set(["open", "searching", "waiting_material"]);

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function interruptRounds(raw, run) {
	for (const link of Object.values(raw.searchLinks ?? {})) {
		if (link.reviewId !== run.reviewId || link.workPackageId !== run.workPackageId) continue;
		for (const round of link.rounds ?? []) {
			if (round.status !== "running" || (round.runId && round.runId !== run.id)) continue;
			Object.assign(round, { status: "cancelled", error: "检索会话已中断" });
			bumpRevision(link);
		}
	}
}

function returnToQueue(raw, run, wp) {
	interruptRounds(raw, run);
	run.status = "cancelled";
	run.error = { code: "CANCELLED", message: "会话中断，保留已有条目并重新排队", at: new Date().toISOString() };
	bumpRevision(run);
	const step = raw.steps[run.stepId];
	if (step?.status === "running") { step.status = "cancelled"; bumpRevision(step); }
	if (wp?.status === "running" && !wp.deleted) {
		wp.status = "ready";
		wp.progress = { stage: "queued", label: "等待重新调度" };
		bumpRevision(wp);
	}
}

function activateDirection(raw, run, review) {
	run.queued = false;
	run.startedAt = new Date().toISOString();
	run.leaseUntil = new Date(Date.now() + (review.config?.leaseMs ?? DEFAULT_LEASE_MS)).toISOString();
	const wp = raw.workPackages[run.workPackageId];
	wp.progress = { stage: "starting", label: "正在筛选文献", startedAt: run.startedAt };
	touchProgress(run, wp);
	bumpRevision(wp);
	bumpRevision(run);
}

function activeWorkPackages(raw, reviewId) {
	return Object.values(raw.workPackages).filter(wp => wp.reviewId === reviewId && !wp.deleted);
}

function activeSections(raw, reviewId) {
	return Object.values(raw.sections).filter(section => section.reviewId === reviewId && !section.deleted);
}

// 一篇失败只在同节已有成功精读时允许绕过；失败条目仍保留缺口，不冒充成功。
function requiredDependencies(wp, byId) {
	const ids = wp.dependencies ?? [];
	if (wp.unit !== "write" || !ids.some(id => byId.get(id)?.unit === "read" && byId.get(id).status === "succeeded")) return ids;
	return ids.filter(id => !(byId.get(id)?.unit === "read" && byId.get(id).status === "failed" && byId.get(id).readingGapId));
}

function scopeReaders(packages) {
	const readers = new Map(packages.filter(w => w.unit === "read").map(w => [w.id, w.paperId]));
	for (const w of packages) {
		if (w.unit !== "write" || !Array.isArray(w.paperIds)) continue;
		const scope = new Set(w.paperIds);
		const ids = w.dependencies.filter(id => !readers.has(id) || scope.has(readers.get(id)));
		if (ids.length !== w.dependencies.length) { w.dependencies = ids; bumpRevision(w); }
	}
}

/** 依赖全部 succeeded 才可领取；按 priority 降序，再按 createdAt/id 稳定兜底。 */
export function selectReadyWorkPackages(packages) {
	const byId = new Map(packages.map(wp => [wp.id, wp]));
	return packages
		.filter(wp => CLAIMABLE_STATUSES.has(wp.status))
		.filter(wp => requiredDependencies(wp, byId).every(dep => byId.get(dep)?.status === "succeeded"))
		.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
			|| String(a.createdAt).localeCompare(String(b.createdAt))
			|| a.id.localeCompare(b.id));
}

/** 阶段由持久化步骤推进，不用模型估计：全部完成→整合，运行中按步骤类型，否则检索。 */
export function deriveReviewPhase(packages, steps) {
	if (packages.length === 0) return "planning";
	if (packages.every(wp => wp.status === "succeeded")) return "integrating";
	const runningKinds = new Set(steps.filter(step => step.status === "running").map(step => step.kind));
	if (runningKinds.has("write")) return "writing";
	if (runningKinds.has("synthesize")) return "synthesizing";
	if (runningKinds.has("read")) return "reading";
	if (packages.some(w=>w.unit==="write" && w.status==="failed")) return "writing";
	return "searching";
}

function canRetryReading(wp, code) {
	return wp.unit === "read" && (isRetryableCode(code) || ["MATERIAL_MISSING", "PARSE_FAILED"].includes(code));
}

export function isRetryableCode(code) {
	return RETRYABLE_CODES.has(code);
}

/** 工作包输入哈希：结构字段 + 输入版本 + 需求版本，供步骤幂等与晚到校验。 */
export function workPackageInputHash(wp, requirementsVersion) {
	const payload = JSON.stringify({
		objective: wp.objective ?? "", questions: wp.questions ?? [], scope: wp.scope ?? "",
		sectionIds: wp.sectionIds ?? [], dependencies: wp.dependencies ?? [],
		inputVersion: wp.inputVersion ?? 1, requirementsVersion: requirementsVersion ?? 1
	});
	return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

function hasPersistedOutputs(raw, wp) {
	return Object.values(raw.workerRuns).some(run =>
		run.workPackageId === wp.id && run.status === "succeeded" && run.outputs != null);
}

function latestAttempt(rows) {
	return rows.reduce((max, row) => Math.max(max, row.attempt ?? 0), 0);
}

/** 心跳：领取/启动/提交/失败/回收都刷新 lastProgressAt，供区分活跃运行与僵尸。 */
function touchProgress(...rows) {
	const at = new Date().toISOString();
	for (const row of rows) if (row) row.lastProgressAt = at;
	return at;
}

/** B1：综述任务行的心跳；终态同时记 finishedAt。 */
function touchReview(review, terminalState) {
	if (!review) return;
	const at = new Date().toISOString();
	review.startedAt ??= at;
	review.lastProgressAt = at;
	review.heartbeatAt = at;
	if (["completed", "cancelled", "failed"].includes(terminalState)) review.finishedAt = at;
	return at;
}

function latestRunOf(raw, workPackageId) {
	return Object.values(raw.workerRuns)
		.filter(run => run.workPackageId === workPackageId)
		.sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0))[0] ?? null;
}

/**
 * 申请书阶段超时抢救（锁内纯落盘）：超时不等于归零。已有提交报告 → 直接认定完成；
 * 否则从检查点（入池文献 paperLinks.workPackageIds + 检索轮次 searchLinks.rounds）派生
 * partial=true 的部分方向报告并提交，工作包 succeeded。无任何持久化成果返回 false，
 * 走正常回收重试。验收：超时包库内文献数与报告 paperIds 一致且报告非空。
 */
export function salvageProposalRun(raw, reviewId, run, wp, step) {
	if (run.screeningOnly) return false;
	const existing = Object.values(raw.directionReports ?? {}).find(row =>
		row.reviewId === reviewId && row.workPackageId === wp.id && row.status === "submitted");
	const linkedPaperIds = [...new Set(Object.values(raw.paperLinks ?? {})
		.filter(link => link.reviewId === reviewId && (link.workPackageIds ?? []).includes(wp.id))
		.map(link => link.paperId))].filter(id => raw.papers?.[id]);
	if (!existing && linkedPaperIds.length === 0) return false;
	let reportId = existing?.id ?? null;
	if (!existing) {
		const searchTasks = Object.values(raw.searchLinks ?? {})
			.filter(link => link.reviewId === reviewId && link.workPackageId === wp.id)
			.flatMap(link => (link.rounds ?? []).map(round => ({
				taskId: link.searchTaskId ?? null, query: String(round.query ?? "").trim(),
				purpose: link.purpose ?? "", hits: Number.isFinite(round.hits) ? round.hits : null
			})))
			.filter(item => item.query || item.taskId);
		const report = createDirectionReport(run.projectId, {
			reviewId, workPackageId: wp.id, inputVersion: wp.inputVersion,
			workerSessionId: run.sessionId ?? null, status: "submitted", partial: true,
			sectionIds: wp.sectionIds ?? [], taskType: wp.taskType ?? "direction",
			questions: wp.questions ?? [], scope: wp.scope ?? "",
			searchTasks, paperIds: linkedPaperIds,
			summary: `超时抢救的部分方向报告：已检索并入池 ${linkedPaperIds.length} 篇文献（筛选状态以库内持久化记录为准），完整主题综合未完成。本报告由调度器从检查点自动派生，可在模块对话中续聊补全后重新保存提交。`
		});
		report.submittedAt = new Date().toISOString();
		raw.directionReports[report.id] = report;
		reportId = report.id;
	}
	run.status = "succeeded";
	run.salvaged = true;
	run.outputs = {
		summary: existing ? "超时回收：方向报告已提交，成果保留" : "超时抢救：从检查点派生部分方向报告",
		salvaged: true, partial: !existing, reportId
	};
	touchProgress(run, wp);
	bumpRevision(run);
	if (step && step.status === "running") { step.status = "succeeded"; step.outputRefs = run.outputs; bumpRevision(step); }
	wp.status = "succeeded";
	wp.error = null;
	wp.checkpointRef = reportId;
	touchProgress(wp);
	bumpRevision(wp);
	return true;
}

/** 完成摘要：区分证据充分与带未解决缺口完成，保留缺口清单（来自持久化状态）。 */
export function buildCompletionSummary(raw, reviewId, packages) {
	const gaps = Object.values(raw.gaps).filter(gap => gap.reviewId === reviewId);
	const unresolvedGaps = gaps
		.filter(gap => OPEN_GAP_STATUSES.has(gap.status) || gap.status === "unresolved")
		.map(gap => ({ id: gap.id, sectionId: gap.sectionId, questionId: gap.questionId, description: gap.description, type: gap.type, status: gap.status }));
	const sections = activeSections(raw, reviewId);
	const completedSections = sections.filter(section => {
		const covering = packages.filter(wp => wp.unit !== "read" && (wp.sectionIds ?? []).includes(section.id));
		return covering.length > 0 && covering.every(wp => wp.status === "succeeded");
	});
	const papers = relevantPapers(raw, reviewId);
	const evidenceSufficient = unresolvedGaps.length === 0;
	return {
		completedAt: new Date().toISOString(),
		workPackageCount: packages.length,
		succeededWorkPackageCount: packages.filter(wp => wp.status === "succeeded").length,
		completedSectionCount: completedSections.length,
		totalSectionCount: sections.length,
		paperCount: countUniquePapers(papers),
		evidenceSufficient,
		unresolvedGapCount: unresolvedGaps.length,
		unresolvedGaps,
		summary: evidenceSufficient
			? "全部研究工作包已完成，证据覆盖充分，无未解决缺口。"
			: `全部研究工作包已完成，但存在 ${unresolvedGaps.length} 项未解决缺口，结论需结合缺口清单审慎使用。`
	};
}

function relevantPapers(raw, reviewId) {
	const linkedIds = new Set(Object.values(raw.paperLinks).filter(link => link.reviewId === reviewId).map(link => link.paperId));
	return Object.values(raw.papers).filter(paper => paper.reviewId === reviewId || linkedIds.has(paper.id));
}

function countUniquePapers(papers) {
	return new Set(papers.map(paper => paper.identityKey ?? paperIdentityKey(paper))).size;
}

export const reviewOrchestratorMethods = {
	// Called once after the host and tool services are available. Live runs owned by
	// this instance must not be reclaimed, even if a new review started during boot.
	async reviewRecoverSearches(projectId) {
		const snapshot = await this.reviewStore().snapshot(projectId);
		const recoverable = review => review?.config?.panelPlanning && !review.archived && !review.proposalFrozen
			&& reviewStage(review) === "proposal" && review.runStatus === "running";
		const eligible = review => recoverable(review) && ["researching", "supplementing"].includes(review.proposalState ?? "researching");
		for (const review of Object.values(snapshot.reviews).filter(eligible)) {
			const reviewId = review.id;
			const orphan = run => run.reviewId === reviewId && run.status === "running"
				&& (!this._reviewLeaseOwner || run.leaseOwner !== this._reviewLeaseOwner) && !this._reviewWorkerSignals?.has(run.id);
			if (Object.values(snapshot.workerRuns).some(orphan)) {
				await this.reviewStore().mutate(projectId, raw => {
					if (!eligible(raw.reviews[reviewId])) return;
					for (const run of Object.values(raw.workerRuns).filter(orphan)) {
						returnToQueue(raw, run, raw.workPackages[run.workPackageId]);
						this.emitReviewEvent(raw, reviewId, "worker.recovered", { entityId: run.id, revision: run.revision });
					}
				});
			}
			if (activeWorkPackages(snapshot, reviewId).some(w => w.status === "running" || CLAIMABLE_STATUSES.has(w.status)))
				await this.reviewSchedule(projectId, reviewId);
		}
		for (const review of Object.values(snapshot.reviews).filter(recoverable)) {
			const needsRecovery = review.proposalState === "synthesizing"
				|| (review.proposalState === "reports_ready" && review.proposalPending);
			if (!needsRecovery) continue;
			const reviewId = review.id;
			if (this._reviewProposalPipelines?.has(`${projectId}:${reviewId}`)) continue;
			const packages = activeWorkPackages(snapshot, reviewId);
			if (packages.some(wp => ["running", "ready", "pending", "waiting_material"].includes(wp.status))) continue;
			const recovered = await this.reviewStore().mutate(projectId, raw => {
				const current = raw.reviews?.[reviewId];
				const stillPending = current?.proposalState === "synthesizing"
					|| (current?.proposalState === "reports_ready" && current.proposalPending);
				if (!recoverable(current) || !stillPending
					|| this._reviewProposalPipelines?.has(`${projectId}:${reviewId}`)) return false;
				current.proposalState = "reports_ready";
				current.proposalPending = true;
				current.proposalError = null;
				current.proposalProgress = null;
				bumpRevision(current);
				this.emitReviewEvent(raw, reviewId, "proposal.state_changed", {
					entityId: reviewId, revision: current.revision,
					payload: { proposalState: "reports_ready", reason: "recovered_orphan_synthesis" }
				});
				return true;
			});
			if (recovered && typeof this._reviewRunProposalPipeline === "function") {
				void this._reviewRunProposalPipeline(projectId, reviewId).catch(error => {
					this.ctx?.logger?.warn?.(`综述申请书恢复综合失败 ${reviewId}: ${error?.message ?? error}`);
				});
			}
		}
	},

	/** 启动：仅 draft/queued/failed → running；requestId 幂等；触发调度。 */
	async reviewStart({ projectId, reviewId, requestId, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (requestId && review.startRequestId === requestId) {
				return { reviewId, runStatus: review.runStatus, phase: review.phase, revision: review.revision, idempotent: true };
			}
			if (["running", "waiting_material"].includes(review.runStatus)) {
				if (requestId) review.startRequestId = requestId;
				return { reviewId, runStatus: review.runStatus, phase: review.phase, revision: review.revision, idempotent: true };
			}
			if (!["draft", "queued", "failed"].includes(review.runStatus)) {
				throw new ReviewError("INVALID_ARGUMENT", `当前状态 '${review.runStatus}' 不可启动（暂停请用继续，已完成/已取消为终态）`);
			}
			if (review.config?.panelPlanning && reviewStage(review) === "proposal" && ["draft", "queued"].includes(review.runStatus)) {
				if (expectedRevision == null) throw new ReviewError("INVALID_ARGUMENT", "请在综述面板确认大纲并点击开始调研");
				if (review.revision !== expectedRevision) throw new ReviewError("REVISION_CONFLICT", "大纲或调研计划已更新，请重新确认");
				const packages = activeWorkPackages(raw, reviewId);
				const sections = activeSections(raw, reviewId);
				const covered = new Set(packages.flatMap(row => row.sectionIds));
				if (!sections.length || sections.some(row => !covered.has(row.id)) || packages.some(row => row.status !== "ready" && !(review.repeatDirection && row.id !== review.repeatDirection && row.status === "succeeded")))
					throw new ReviewError("INVALID_ARGUMENT", "请先完成所有章节的调研计划");
			}
			review.runStatus = "running";
			review.phase = activeWorkPackages(raw, reviewId).length > 0 ? "searching" : "planning";
			review.blockedReason = null;
			touchReview(review);
			if (requestId) review.startRequestId = requestId;
			bumpRevision(review);
			return { reviewId, runStatus: review.runStatus, phase: review.phase, revision: review.revision, idempotent: false };
		});
		await this.reviewSchedule(projectId, reviewId);
		return result;
	},

	/** 暂停：running/waiting_material → paused；运行中工作包同步置 paused（可见状态），
	 *  不硬杀会话：运行中步骤在安全提交点保存，继续时回收暂停期间的运行。 */
	async reviewPause({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (review.runStatus === "paused") return { reviewId, runStatus: "paused", revision: review.revision, pausedWorkPackageIds: [], pausedRunIds: [], idempotent: true };
			if (!["running", "waiting_material"].includes(review.runStatus)) {
				throw new ReviewError("INVALID_ARGUMENT", `当前状态 '${review.runStatus}' 不可暂停`);
			}
			review.runStatus = "paused";
			touchReview(review);
			const at = new Date().toISOString();
			const pausedWorkPackageIds = [];
			const pausedRunIds = [];
			for (const wp of activeWorkPackages(raw, reviewId)) {
				if (wp.status !== "running") continue;
				wp.status = "paused";
				wp.progress = { ...(wp.progress ?? {}), stage: "paused", label: "已暂停调研", updatedAt: at };
				touchProgress(wp, latestRunOf(raw, wp.id));
				bumpRevision(wp);
				pausedWorkPackageIds.push(wp.id);
				for (const run of Object.values(raw.workerRuns)) {
					if (run.workPackageId !== wp.id || run.status !== "running") continue;
					interruptRounds(raw, run);
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: "用户暂停调研，继续后重新调度", at };
					touchProgress(run, wp);
					bumpRevision(run);
					pausedRunIds.push(run.id);
					const step = run.stepId ? raw.steps[run.stepId] : null;
					if (step && step.status === "running") { step.status = "cancelled"; bumpRevision(step); }
				}
			}
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "review.paused", { entityId: reviewId, revision: review.revision, payload: { phase: review.phase, pausedWorkPackageIds, pausedRunIds } });
			return { reviewId, runStatus: review.runStatus, revision: review.revision, pausedWorkPackageIds, pausedRunIds, idempotent: false };
		});
		const adapter = this.reviewAdapters().worker;
		for (const runId of result.pausedRunIds ?? []) {
			this._reviewWorkerSignals?.get(runId)?.abort();
			try { await adapter.cancel?.(runId); } catch { /* best-effort，暂停状态已持久化 */ }
		}
		return { reviewId: result.reviewId, runStatus: result.runStatus, revision: result.revision, pausedWorkPackageIds: result.pausedWorkPackageIds, idempotent: result.idempotent };
	},

	/** 继续：paused（含崩溃后 stale running / waiting_material）→ running；回收过期租约与暂停期间运行，只调度就绪步骤。
	 *  申请书补检：正常缺口由综合流水线自动派包；仅当自动派发失败回退 supplement_pending 时，
	 *  本方法提供人工恢复入口——withSupplements=true 重试建包；否则（含缺省）带缺口定稿。 */
	async reviewResume({ projectId, reviewId, withSupplements, readerConcurrency } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const preview = await this.reviewStore().snapshot(projectId);
		const previewReview = this.requireReview(preview, reviewId);
		if (reviewStage(previewReview) === "proposal" && previewReview.proposalState === "supplement_pending") {
			if (withSupplements === true) return this._reviewApproveSupplements(projectId, reviewId);
			return this._reviewFinalizeWithoutSupplements(projectId, reviewId, [{ kind: "user_skipped", message: "用户选择跳过补检，直接带缺口定稿" }]);
		}
		if (withSupplements !== undefined && withSupplements !== null) {
			throw new ReviewError("INVALID_ARGUMENT", "withSupplements 仅在补检自动派发失败、状态回退 supplement_pending 时可用");
		}
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (["completed", "cancelled"].includes(review.runStatus)) {
				throw new ReviewError("INVALID_ARGUMENT", `当前状态 '${review.runStatus}' 为终态，不可继续`);
			}
			if (["draft", "queued"].includes(review.runStatus)) {
				throw new ReviewError("INVALID_ARGUMENT", `当前状态 '${review.runStatus}' 请先启动`);
			}
			const previous = review.runStatus;
			review.runStatus = "running";
			review.blockedReason = null;
			touchReview(review);
			const reclaimedRunIds = [];
			const packages = activeWorkPackages(raw, reviewId);
			if (reviewStage(review) === "fulltext" && previous === "paused") {
				if (readerConcurrency !== undefined) {
					if (!Number.isInteger(readerConcurrency) || readerConcurrency < 1 || readerConcurrency > 16)
						throw new ReviewError("INVALID_ARGUMENT", "精读并发数应为 1 至 16");
					review.config = { ...review.config, readerConcurrency };
				}
				scopeReaders(packages);
				for (const wp of packages) {
					if (wp.status !== "failed" || wp.readingGapId || !canRetryReading(wp, wp.error?.code)) continue;
					wp.status = "ready";
					wp.error = null;
					bumpRevision(wp);
				}
			}
			for (const wp of packages) {
				if (wp.status !== "paused") continue;
				for (const run of Object.values(raw.workerRuns)) {
					if (run.workPackageId !== wp.id || run.status !== "running") continue;
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: "暂停后继续：回收暂停期间的运行，将从检查点重新领取", at: new Date().toISOString() };
					touchProgress(run);
					bumpRevision(run);
					reclaimedRunIds.push(run.id);
					const step = run.stepId ? raw.steps[run.stepId] : null;
					if (step && step.status === "running") { step.status = "cancelled"; bumpRevision(step); }
				}
				wp.status = "ready";
				wp.error = null;
				wp.progress = { ...(wp.progress ?? {}), stage: "queued", label: "已继续调研，等待调度", updatedAt: new Date().toISOString() };
				touchProgress(wp);
				bumpRevision(wp);
			}
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "review.resumed", { entityId: reviewId, revision: review.revision, payload: { previous, reclaimedRunIds } });
			return { reviewId, runStatus: review.runStatus, previous, revision: review.revision, reclaimedRunIds };
		});
		// 锁外 abort 被回收的运行：晚到 submit 由 reviewSubmitWorkPackage 拒绝。
		const adapter = this.reviewAdapters().worker;
		for (const runId of result.reclaimedRunIds) {
			this._reviewWorkerSignals?.get(runId)?.abort();
			try { await adapter.cancel?.(runId); } catch { /* best-effort，取消状态已持久化 */ }
		}
		await this.reviewSchedule(projectId, reviewId);
		return result;
	},

	/** 取消：→ cancelled；abort 运行中 worker；晚到结果不改变取消状态。 */
	async reviewCancel({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const cancelled = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (review.runStatus === "cancelled") return { reviewId, runStatus: "cancelled", revision: review.revision, runIds: [], idempotent: true };
			if (["completed"].includes(review.runStatus)) throw new ReviewError("INVALID_ARGUMENT", "综述已完成，不可取消");
			review.runStatus = "cancelled";
			review.blockedReason = null;
			touchReview(review, "cancelled");
			bumpRevision(review);
			const runIds = [];
			for (const wp of activeWorkPackages(raw, reviewId)) {
				if (["running", "ready", "pending", "waiting_material", "blocked", "stale"].includes(wp.status)) {
					wp.status = "cancelled";
					bumpRevision(wp);
				}
			}
			for (const run of Object.values(raw.workerRuns)) {
				if (run.reviewId === reviewId && run.status === "running") {
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: "综述已取消" };
					bumpRevision(run);
					runIds.push(run.id);
				}
			}
			for (const step of Object.values(raw.steps)) {
				if (step.reviewId === reviewId && ["running", "pending"].includes(step.status)) {
					step.status = "cancelled";
					bumpRevision(step);
				}
			}
			return { reviewId, runStatus: review.runStatus, revision: review.revision, runIds, idempotent: false };
		});
		// 锁外 abort：信号 + 适配器 cancel；晚到 submit 由 reviewSubmitWorkPackage 拒绝。
		const adapter = this.reviewAdapters().worker;
		for (const runId of cancelled.runIds) {
			this._reviewWorkerSignals?.get(runId)?.abort();
			try { await adapter.cancel?.(runId); } catch { /* best-effort，取消状态已持久化 */ }
		}
		return cancelled;
	},

	/** 单步骤重试：失败步骤产生新 attempt（保留旧记录）；区分暂时错误与不可重试错误。
	 *  force=true 用于用户及时介入卡住的运行中方向：中断本章会话并重新排队（只重跑未提交的方向）。 */
	async reviewRetryStep({ projectId, reviewId, stepId, workPackageId, force, failedReaders } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (failedReaders === true) {
			const result = await this.reviewStore().mutate(projectId, raw => {
				const review = this.requireReview(raw, reviewId);
				if (reviewStage(review) !== "fulltext" || !["failed", "running", "completed"].includes(review.runStatus))
					throw new ReviewError("INVALID_ARGUMENT", "当前阶段不可重试精读");
				const targets = activeWorkPackages(raw, reviewId).filter(wp =>
					wp.status === "failed" && canRetryReading(wp, wp.error?.code));
				if (!targets.length) throw new ReviewError("INVALID_ARGUMENT", "没有可重试的失败精读任务");
				for (const wp of targets) {
					wp.status = "ready";
					wp.error = null;
					bumpRevision(wp);
				}
				review.runStatus = "running";
				review.blockedReason = null;
				bumpRevision(review);
				return { reviewId, retried: targets.length };
			});
			await this.reviewSchedule(projectId, reviewId);
			return result;
		}
		if (!stepId && !workPackageId) throw new ReviewError("INVALID_ARGUMENT", "缺少 stepId 或 workPackageId");
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			let wp;
			if (stepId) {
				const step = raw.steps[stepId];
				if (!step || step.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `步骤 '${stepId}' 不存在`);
				wp = raw.workPackages[step.workPackageId];
			} else {
				wp = raw.workPackages[workPackageId];
			}
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", "工作包不存在");
			const latestRun = latestRunOf(raw, wp.id);
			if (force === true && wp.status === "running") {
				if (review.runStatus === "paused") throw new ReviewError("INVALID_ARGUMENT", "调研已暂停，请先继续调研或取消后再重试");
				const sessionId = latestRun?.sessionId ?? null;
				const groupKey = wp.directionGroup ?? directionGroupKey(raw, wp);
				const targets = activeWorkPackages(raw, reviewId).filter(row => row.status === "running" && (
					row.id === wp.id
					|| (wp.directionGroup && (row.directionGroup ?? directionGroupKey(raw, row)) === wp.directionGroup)
					|| (sessionId && latestRunOf(raw, row.id)?.sessionId === sessionId)
				));
				const grouped = targets.length > 0 ? targets : [wp];
				const at = new Date().toISOString();
				const interruptedRunIds = [];
				for (const row of grouped) {
					const rowRun = latestRunOf(raw, row.id);
					if (rowRun && rowRun.status === "running") {
						interruptRounds(raw, rowRun);
						rowRun.status = "cancelled";
						rowRun.error = { code: "CANCELLED", message: "用户中断并重试方向调研", at };
						touchProgress(rowRun, row);
						bumpRevision(rowRun);
						interruptedRunIds.push(rowRun.id);
						const rowStep = rowRun.stepId ? raw.steps[rowRun.stepId] : null;
						if (rowStep && rowStep.status === "running") { rowStep.status = "cancelled"; bumpRevision(rowStep); }
					}
					row.status = "ready";
					row.error = null;
					row.directionGroup = groupKey;
					row.progress = { ...(row.progress ?? {}), stage: "queued", label: "已中断，等待重新调度", updatedAt: at };
					touchProgress(row);
					bumpRevision(row);
				}
				if (review.runStatus === "failed") { review.runStatus = "running"; review.blockedReason = null; }
				bumpRevision(review);
				return {
					reviewId, workPackageId: wp.id, retryFromAttempt: latestRun?.attempt ?? 0, nextAttempt: (latestRun?.attempt ?? 0) + 1,
					code: "FORCED", runStatus: review.runStatus, forced: true,
					interruptedRunIds, interruptedWorkPackageIds: grouped.map(row => row.id)
				};
			}
			const failedRun = Object.values(raw.workerRuns)
				.filter(run => run.workPackageId === wp.id && run.status === "failed")
				.sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0))[0];
			if (!failedRun) throw new ReviewError("INVALID_ARGUMENT", "没有可重试的失败步骤");
			const code = failedRun.error?.code ?? "DEPENDENCY_UNAVAILABLE";
			if (!isRetryableCode(code) && !canRetryReading(wp, code)) {
				throw new ReviewError("INVALID_ARGUMENT", `错误码 '${code}' 属不可重试错误，请修正输入或计划后重新规划`, { originalCode: code });
			}
			wp.status = "ready";
			wp.error = null;
			wp.progress = { ...(wp.progress ?? {}), stage: "queued", label: "已重新排队，等待调度", updatedAt: new Date().toISOString() };
			bumpRevision(wp);
			if (review.runStatus === "failed" || (review.runStatus === "completed" && wp.unit === "read")) { review.runStatus = "running"; review.blockedReason = null; }
			bumpRevision(review);
			return { reviewId, workPackageId: wp.id, retryFromAttempt: failedRun.attempt, nextAttempt: failedRun.attempt + 1, code, runStatus: review.runStatus, interruptedRunIds: [] };
		});
		const adapter = this.reviewAdapters().worker;
		for (const runId of result.interruptedRunIds ?? []) {
			this._reviewWorkerSignals?.get(runId)?.abort();
			try { await adapter.cancel?.(runId); } catch { /* best-effort，取消状态已持久化 */ }
		}
		await this.reviewSchedule(projectId, reviewId);
		return result;
	},

	/**
	 * 子智能体成果回传入口。幂等：同 runId 重复回调返回 duplicate；晚到结果校验
	 * inputVersion 与 run 状态，过期返回 stale 且不覆盖；取消后拒绝。accepted 时
	 * wp.succeeded、保存 outputs/checkpointRef、发 worker.finished、触发调度与完成判定。
	 */
	async reviewSubmitWorkPackage({ projectId, reviewId, runId, inputVersion, outputRefs, summary, callerSessionId, status = "succeeded" } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(runId, "运行编号 runId");
		if (!["succeeded", "waiting_material"].includes(status)) throw new ReviewError("INVALID_ARGUMENT", "提交状态仅支持 succeeded 或 waiting_material");
		const result = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const run = raw.workerRuns[runId];
			if (!run || run.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `运行记录 '${runId}' 不存在`);
			const wp = raw.workPackages[run.workPackageId];
			if (run.status === "succeeded" || run.outputs != null) {
				return { status: "duplicate", runId, workPackageId: run.workPackageId };
			}
			if (review.runStatus === "cancelled" || run.status === "cancelled") {
				return { status: "rejected", reason: "cancelled", runId };
			}
			if (run.status !== "running") {
				return { status: "stale", reason: "run-not-running", runId };
			}
			const currentVersion = wp?.inputVersion ?? run.inputVersion;
			if (run.screeningOnly && (!wp || wp.deleted || wp.status !== "running" || currentVersion !== run.inputVersion)) return { status: "stale", reason: "input-version", runId };
			if ((inputVersion !== undefined && inputVersion !== null && inputVersion !== currentVersion)
				|| (wp && wp.status === "stale")) {
				return { status: "stale", reason: "input-version", runId, expectedInputVersion: currentVersion, submittedInputVersion: inputVersion ?? null };
			}
			if (wp?.unit === "read" && status === "succeeded" && wp.readingGapId && raw.gaps[wp.readingGapId]) {
				for (const writer of activeWorkPackages(raw,reviewId)) {
					if (writer.unit !== "write" || !writer.dependencies?.includes(wp.id) || writer.status !== "succeeded") continue;
					writer.status = "stale";
					writer.inputVersion = (writer.inputVersion ?? 0) + 1;
					writer.retryHint = "仅更新本包中受补充证据影响的正文，保留已有内容和引文。";
					bumpRevision(writer);
				}
				const gap = raw.gaps[wp.readingGapId];
				gap.status = "resolved";
				gap.resolution = "重新精读已提取证据";
				bumpRevision(gap);
				delete wp.readingGapId;
			}
			if (wp?.unit === "read" && outputRefs?.paperId !== wp.paperId)
				throw new ReviewError("INVALID_ARGUMENT", "精读任务需要对应文献的证据产物");
			if (wp?.unit === "write" && status === "succeeded") {
				const written = new Set(Object.values(raw.revisions).filter(r => r.reviewId === reviewId).map(r => r.sectionId));
				if (wp.changes?.length) {
					const latest = Object.values(raw.revisions).filter(r => r.reviewId === reviewId)
						.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
					if (wp.changes.some(c => latest.find(r => r.sectionId === c.sectionId)?.id === c.previous))
						throw new ReviewError("INVALID_ARGUMENT", "请先保存所有批注涉及的章节");
					wp.changes = wp.retryHint = null;
				}
				if (!wp.sectionIds.every(id => written.has(raw.sections[id]?.writingMode === "merged_into_parent" ? raw.sections[id].parentId : id)))
					throw new ReviewError("INVALID_ARGUMENT", "请先为工作包内每个标题分别保存正文，再提交写作任务");
			}
			let outputs = outputRefs ?? {};
			// 申请书阶段：完成以提交方向调研报告为准，不需要全文、绝不等待材料。
			if (reviewStage(review) === "proposal") {
				if (status === "waiting_material") {
					throw new ReviewError("INVALID_ARGUMENT", "申请书阶段不需要全文 PDF：请基于题录与摘要完成筛选并提交方向调研报告，不要设置 waiting_material。");
				}
				const reportSubmitted = Object.values(raw.directionReports ?? {}).some(row =>
					row.reviewId === reviewId && row.workPackageId === run.workPackageId && row.status === "submitted"
					&& (!run.screeningOnly || (!row.partial && row.kind !== "screening" && (row.inputVersion ?? currentVersion) === currentVersion)));
				if (run.screeningOnly && callerSessionId && run.sessionId && callerSessionId !== run.sessionId) throw new ReviewError("STALE_INPUT", "请在本包对应会话提交");
				if (run.queued) throw new ReviewError("INVALID_ARGUMENT", "请先提交本章前一个工作包");
				if (run.screeningOnly && (!reportSubmitted || outputs.screening !== undefined)) {
					outputs = commitScreening(raw, review, wp, run, outputs);
				} else if (!reportSubmitted) {
					throw new ReviewError("INVALID_ARGUMENT", "申请书阶段完成以方向报告为准：请先用 lab_review_save_direction_report 保存、lab_review_submit_direction_report 提交本工作包的方向调研报告，再提交工作包。");
				}
			}
			if (status === "waiting_material") {
				// A research turn may end while the work package waits for manually supplied papers.
				// Keep its checkpoint, but never register incomplete research as a completed output.
				run.status = "waiting_material";
				touchProgress(run, wp);
				touchReview(review);
				bumpRevision(run);
				const pendingStep = run.stepId ? raw.steps[run.stepId] : null;
				if (pendingStep) { pendingStep.status = "waiting_material"; pendingStep.checkpoint = outputs.checkpoint ?? { summary }; bumpRevision(pendingStep); }
				if (wp) { wp.status = "waiting_material"; wp.checkpointRef = pendingStep?.id ?? wp.checkpointRef; bumpRevision(wp); }
				this.emitReviewEvent(raw, reviewId, "worker.checkpointed", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status, summary } });
				return { status: "waiting_material", runId, workPackageId: run.workPackageId };
			}
			run.outputs = outputs;
			run.status = "succeeded";
			run.usage = outputs.usage ?? run.usage ?? null;
			touchProgress(run, wp);
			touchReview(review);
			bumpRevision(run);
			const step = run.stepId ? raw.steps[run.stepId] : Object.values(raw.steps).find(s => s.workPackageId === run.workPackageId && s.attempt === run.attempt);
			if (step) {
				step.status = "succeeded";
				step.outputRefs = outputs;
				step.checkpoint = outputs.checkpoint ?? step.checkpoint ?? null;
				bumpRevision(step);
			}
			if (wp) {
				wp.status = "succeeded";
				wp.error = null;
				wp.checkpointRef = outputs.checkpointRef ?? step?.id ?? wp.checkpointRef ?? null;
				wp.progress = { ...(wp.progress ?? {}), stage: "submitted", label: "已提交工作包成果", updatedAt: new Date().toISOString() };
				bumpRevision(wp);
				const next = raw.workerRuns[run.nextRunId];
				if (next?.queued && next.status === "running") {
					activateDirection(raw, next, review);
					if (run.sessionId) this._reviewActiveDirections?.set(run.sessionId, next.workPackageId);
				} else if (run.sessionId) this._reviewActiveDirections?.delete(run.sessionId);
			}
			// 正常提交成功即清零连续超时计数（停止规则只统计连续超时）。
			if ((review.consecutiveTimeouts ?? 0) > 0) { review.consecutiveTimeouts = 0; bumpRevision(review); }
			this.emitReviewEvent(raw, reviewId, "worker.finished", {
				entityId: run.id, revision: run.revision,
				payload: { workPackageId: run.workPackageId, status: "succeeded", attempt: run.attempt, summary: summary ?? outputs.summary ?? null }
			});
			return { status: "accepted", runId, workPackageId: run.workPackageId, inputVersion: currentVersion };
		});
		if (["accepted", "waiting_material"].includes(result.status)) {
			await this.reviewSchedule(projectId, reviewId);
		}
		return result;
	},

	async reviewEvents({ projectId, reviewId, afterSequence = 0 } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		return this.reviewStore().eventsAfter(projectId, reviewId, afterSequence);
	},

	/**
	 * D5：限次自动重派暂时性失败的工作包（仅 overview 自愈路径调用，不改 reviewRetryStep 人工语义）。
	 * 只重派有运行记录且错误码可重试（DEPENDENCY_UNAVAILABLE/RATE_LIMITED）、attempt 未超上限的包；
	 * 非暂时性错误与无运行记录的 failed 不动。重派置 ready 由随后调度领取。
	 */
	async _reviewAutoRetryFailed(projectId, reviewId, writerRunId) {
		return this.reviewStore().mutate(projectId, raw => {
			const review = raw.reviews?.[reviewId];
			if (!review || !["running","waiting_material"].includes(review.runStatus)) return { retried: [] };
			const maxRetries = Number.isFinite(review.config?.maxWorkerRetries) ? review.config.maxWorkerRetries : 2;
			const retryBackoffMs = Number.isFinite(review.config?.retryBackoffMs) ? review.config.retryBackoffMs : 60000;
			const now = Date.now();
			const retried = [];
			for (const wp of activeWorkPackages(raw, reviewId)) {
				if (wp.status !== "failed" || wp.unit === "read") continue;
				const runs = Object.values(raw.workerRuns).filter(run => run.workPackageId === wp.id);
				const run = latestRunOf(raw, wp.id);
				if (!run || (writerRunId && run.id !== writerRunId) || !RETRYABLE_CODES.has(run.error?.code)) continue;
				// TIMEOUT 分类重试：最多 1 次降级（缩小范围）重试，之后不再自动重派。
				if (run.error?.code === "TIMEOUT" && (wp.downgradeRetries ?? 0) >= 1) continue;
				if (latestAttempt(runs) > maxRetries) continue;
				const failedAt = Date.parse(run.error?.at ?? run.lastProgressAt ?? 0);
				if (!Number.isFinite(failedAt) || (now - failedAt) < retryBackoffMs) continue;
				wp.status = "ready";
				wp.error = null;
				if (run.error?.code === "TIMEOUT") {
					wp.downgradeRetries = (wp.downgradeRetries ?? 0) + 1;
					if (!wp.changes) wp.retryHint = run.screeningOnly ? "复用已有条目，优先提交筛选清单。" : wp.unit ? "从已保存的精读或正文继续，完成当前工作包。" : "上次执行超时：本次请缩小范围（减少检索式与关键词数量、聚焦核心问题），每完成一批检索/筛选立即 lab_review_save_direction_report 保存检查点，优先提交已有成果，避免整轮重做。";
				}
				touchProgress(wp);
				bumpRevision(wp);
				retried.push(wp.id);
			}
			return { retried };
		});
	},

	/** 可验证统计：一律来自持久化状态，不用模型估计百分比。 */
	async reviewOverview({ projectId, reviewId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		let raw = await this.reviewStore().snapshot(projectId);
		// D5：无人值守自愈——轮询 overview 时若发现过期租约的僵死 running，或运行中综述
		// 无活跃包却有可领取/可重试工作，则限次自动重派暂时性失败包并触发一次调度，避免永停。
		// 仅在 running/waiting_material 态触发；failed 终态保留人工 reviewRetryStep 语义。
		const reviewRow = raw.reviews?.[reviewId];
		if (reviewRow && ["running", "waiting_material"].includes(reviewRow.runStatus)) {
			const now = Date.now();
			const expired = Object.values(raw.workerRuns).some(run => run.reviewId === reviewId && run.status === "running" && run.leaseUntil && new Date(run.leaseUntil).getTime() < now);
			const pkgs = activeWorkPackages(raw, reviewId);
			const runningCount = pkgs.filter(wp => wp.status === "running").length;
			const maxRetries = Number.isFinite(reviewRow.config?.maxWorkerRetries) ? reviewRow.config.maxWorkerRetries : 2;
			const retryBackoffMs = Number.isFinite(reviewRow.config?.retryBackoffMs) ? reviewRow.config.retryBackoffMs : 60000;
			const retryableFailed = pkgs.some(wp => {
				if (wp.status !== "failed" || wp.unit === "read") return false;
				const run = latestRunOf(raw, wp.id);
				if (!run || !RETRYABLE_CODES.has(run.error?.code)) return false;
				if (run.error?.code === "TIMEOUT" && (wp.downgradeRetries ?? 0) >= 1) return false;
				if (latestAttempt(Object.values(raw.workerRuns).filter(r => r.workPackageId === wp.id)) > maxRetries) return false;
				// 退避：刚失败的不立即重派（保留 overview 失败上报与人工 retry 语义），超时后才自愈。
				const failedAt = Date.parse(run.error?.at ?? run.lastProgressAt ?? 0);
				return Number.isFinite(failedAt) && (now - failedAt) >= retryBackoffMs;
			});
			const idleWithWork = reviewRow.runStatus === "running" && runningCount === 0
				&& (retryableFailed || pkgs.some(wp => CLAIMABLE_STATUSES.has(wp.status)));
			if (expired || idleWithWork) {
				if (retryableFailed) await this._reviewAutoRetryFailed(projectId, reviewId).catch(() => { /* 自愈失败不影响读取 */ });
				await this.reviewSchedule(projectId, reviewId).catch(() => { /* 自愈失败不影响读取 */ });
				raw = await this.reviewStore().snapshot(projectId);
			}
		}
		const review = this.requireReview(raw, reviewId);
		const packages = activeWorkPackages(raw, reviewId);
		const sections = activeSections(raw, reviewId);
		const papers = relevantPapers(raw, reviewId);
		const readyPapers = papers.filter(paper => paper.material?.status === "ready");
		const gaps = Object.values(raw.gaps).filter(gap => gap.reviewId === reviewId);
		const openGaps = gaps.filter(gap => OPEN_GAP_STATUSES.has(gap.status));
		const completedSections = sections.filter(section => {
			const covering = packages.filter(wp => (wp.sectionIds ?? []).includes(section.id));
			return covering.length > 0 && covering.every(wp => wp.status === "succeeded");
		});
		const distribution = {};
		for (const wp of packages) distribution[wp.status] = (distribution[wp.status] ?? 0) + 1;
		const failedWorkPackages = packages.filter(wp => ["failed", "blocked"].includes(wp.status))
			.map(wp => {
				const run = latestRunOf(raw, wp.id);
				return { id: wp.id, title: wp.title ?? "", status: wp.status, runId: run?.id ?? null, error: wp.error ?? run?.error ?? null, lastProgressAt: wp.lastProgressAt ?? null, progress: buildDirectionProgress(raw, reviewId, wp, run) };
			});
		const overviewNow = Date.now();
		const runningWorkPackages = packages.filter(wp => wp.status === "running").map(wp => {
			const run = latestRunOf(raw, wp.id);
			const progress = buildDirectionProgress(raw, reviewId, wp, run);
			const lastActivityAt = progress.lastProgressAt ?? progress.updatedAt ?? null;
			const stalled = !run?.queued && progress.stage !== "queued" && Boolean(lastActivityAt && Number.isFinite(Date.parse(lastActivityAt)) && overviewNow - Date.parse(lastActivityAt) > DIRECTION_STALL_MS);
			return { id: wp.id, title: wp.title ?? "", runId: run?.id ?? null, lastProgressAt: wp.lastProgressAt ?? run?.lastProgressAt ?? null, leaseUntil: run?.leaseUntil ?? null, sessionId: run?.sessionId ?? null, progress, stalled };
		});
		const blockedReason = review.blockedReason ?? (failedWorkPackages.length > 0
			? { kind: "error", workPackageIds: failedWorkPackages.map(wp => wp.id), message: "工作包失败或受依赖阻塞；详见 failedWorkPackages 的 error 字段" }
			: null);
		const stage = reviewStage(review);
		const directionReports = Object.values(raw.directionReports ?? {}).filter(row => row.reviewId === reviewId);
		const submittedReports = directionReports.filter(row => row.status === "submitted");
		const latestProposal = Object.values(raw.proposals ?? {}).filter(row => row.reviewId === reviewId)
			.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0] ?? null;
		return {
			reviewId,
			stage,
			proposalState: stage === "proposal" ? (review.proposalState ?? "researching") : null,
			proposalPending: stage === "proposal" ? Boolean(review.proposalPending) : false,
			proposalError: review.proposalError ?? null,
			proposalProgress: stage === "proposal" ? (review.proposalProgress ?? null) : null,
			proposalFrozen: stage === "proposal" ? Boolean(review.proposalFrozen) : false,
			supplementBudget: stage === "proposal" ? supplementBudgetStatus(review, raw) : null,
			pendingSupplementRequests: stage === "proposal" && review.proposalState === "supplement_pending" ? (latestProposal?.supplementRequests ?? []) : [],
			supplementGaps: stage === "proposal" ? (review.supplementGaps ?? []) : [],
			consecutiveTimeouts: review.consecutiveTimeouts ?? 0,
			directionReportCount: directionReports.length,
			submittedDirectionReportCount: submittedReports.length,
			partialDirectionReportCount: submittedReports.filter(row => row.partial).length,
			runStatus: review.runStatus,
			phase: review.phase,
			requirementsVersion: review.requirementsVersion,
			outlineVersion: review.outlineVersion,
			paperCount: countUniquePapers(papers),
			readyFulltextCount: countUniquePapers(readyPapers),
			completedSectionCount: completedSections.length,
			totalSectionCount: sections.length,
			openGapCount: openGaps.length,
			unresolvedGaps: openGaps.map(gap => ({ id: gap.id, sectionId: gap.sectionId, description: gap.description, type: gap.type, status: gap.status })),
			workPackageCount: packages.length,
			succeededWorkPackageCount: packages.filter(wp => wp.status === "succeeded").length,
			workPackageStatusDistribution: distribution,
			failedWorkPackages,
			runningWorkPackages,
			blockedReason,
			completionSummary: review.completionSummary ?? null
		};
	},

	/** 检索条目/精读文件夹按综述合并的分组投影：关联只存于 review store，列表侧据此折叠。 */
	async reviewGrouping({ projectId, reviewId: targetReviewId, includeSearchTasks = false } = {}) {
		requireProject(projectId);
		const raw = await this.reviewStore().snapshot(projectId);
		const claimedTasks = new Set();
		const claimedFolders = new Set();
		const groups = [];
		for (const review of Object.values(raw.reviews ?? {})) {
			if (review.archived || (targetReviewId && review.id !== targetReviewId)) continue;
			const searchTaskIds = [];
			for (const link of Object.values(raw.searchLinks ?? {})) {
				if (link.reviewId !== review.id || !link.searchTaskId || claimedTasks.has(link.searchTaskId)) continue;
				claimedTasks.add(link.searchTaskId);
				searchTaskIds.push(link.searchTaskId);
			}
			const folderIds = [];
			for (const section of activeSections(raw, review.id)) {
				if (!section.folderId || claimedFolders.has(section.folderId)) continue;
				claimedFolders.add(section.folderId);
				folderIds.push(section.folderId);
			}
			if (searchTaskIds.length === 0 && folderIds.length === 0) continue;
			const directions = Object.fromEntries(Object.values(raw.searchLinks ?? {})
				.filter(l => l.reviewId === review.id && l.searchTaskId && l.workPackageId)
				.map(l => [l.searchTaskId, l.workPackageId]));
			groups.push({ reviewId: review.id, title: review.title ?? "", searchTaskIds, folderIds, directions });
		}
		if (targetReviewId && includeSearchTasks) {
			const ids = groups[0]?.searchTaskIds ?? [];
			const { tasks } = ids.length ? await this.reviewAdapters().search.listTasks(projectId, ids) : { tasks: [] };
			return { groups, tasks: tasks.filter(task => ids.includes(task.id)) };
		}
		return { groups };
	},

	/** 子智能体上下文：需求卡片/章节目标问题边界/证据/缺口/正文版本/输入版本/共同约定，不传全部会话历史。 */
	async reviewGetSectionContext({ projectId, reviewId, workPackageId, sectionId, inputVersion } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		let wp = null;
		if (workPackageId) {
			wp = raw.workPackages[workPackageId];
			if (!wp || wp.reviewId !== reviewId || wp.deleted) throw new ReviewError("NOT_FOUND", `工作包 '${workPackageId}' 不存在`);
		}
		const sectionIds = wp ? (wp.sectionIds ?? []) : (sectionId ? [sectionId] : []);
		if (sectionId && !raw.sections[sectionId]) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
		const sections = sectionIds.map(id => raw.sections[id]).filter(Boolean).map(section => {
			const embeddedTopics = Object.values(raw.sections ?? {})
				.filter(child => child.reviewId === reviewId && !child.deleted && child.parentId === section.id && child.writingMode === "merged_into_parent")
				.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id))
				.map(child => ({ id: child.id, title: child.title, goal: child.goal ?? "", organizationNote: child.organizationNote ?? "", questions: child.questions ?? [] }));
			return {
				id: section.id, title: section.title, goal: section.goal, questions: section.questions,
				organizationNote: section.organizationNote ?? "",
				scope: section.scope, comparisonDimensions: section.comparisonDimensions,
				targetLength: section.targetLength, searchTopics: section.searchTopics,
				writingMode: section.writingMode ?? "section",
				targetCitations: section.targetCitations ?? null,
				figureQuota: section.figureQuota ?? null,
				requiredTables: section.requiredTables ?? [],
				embeddedTopics
			};
		});
		const sectionSet = new Set(sectionIds);
		const writing = wp?.unit === "write";
		const allowed = new Set(wp?.paperIds);
		const matrix = writing ? evidenceMatrix(raw,reviewId).filter(e=>allowed.has(e.paperId)).map(({paperId,evidenceId})=>({paperId,evidenceId,sectionId:raw.evidence[evidenceId]?.sectionId ?? null})) : [];
		const evidence = Object.values(raw.evidence).filter(row => row.reviewId === reviewId && !row.deprecated && (row.sectionId == null || sectionSet.has(row.sectionId))
			&& (!writing || (allowed.has(row.paperId) && !row.needsReview && row.sourceLevel === "fulltext"
				&& row.sourceVersion === (raw.papers[row.paperId]?.material?.materialHash ?? raw.papers[row.paperId]?.material?.parseVersion))));
		const gaps = Object.values(raw.gaps).filter(row => row.reviewId === reviewId && (!writing || !row.paperId || (allowed.has(row.paperId) && row.status !== "resolved")) && (row.sectionId == null || sectionSet.has(row.sectionId)));
		const revisions = Object.values(raw.revisions).filter(row => row.reviewId === reviewId && (row.sectionId == null || sectionSet.has(row.sectionId)));
		const currentVersion = wp?.inputVersion ?? review.requirementsVersion;
		const stage = reviewStage(review);
		// M06 钩子：并入共享精读上下文（只读，默认紧凑全量不含原文摘录，避免 200+ 篇撑爆上下文）。
		const reading = typeof this.reviewReadingContext === "function" ? await this.reviewReadingContext({ projectId, reviewId, sectionIds, workPackageId: wp?.id ?? null, includeExcerpts: false }) : null;
		// 申请阶段附本工作包最新方向报告（重试/续聊时沿用已有调研，不重复检索）。
		const directionReport = stage === "proposal" && wp
			? Object.values(raw.directionReports ?? {})
				.filter(row => row.reviewId === reviewId && row.workPackageId === wp.id)
				.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id))[0] ?? null
			: null;
		// 全文阶段继承申请书方向的已提交调研报告（按章节交集），供写作子智能体复用主题、进展与关键文献用途。
		const inheritedDirectionReports = stage === "fulltext"
			? Object.values(raw.directionReports ?? {})
				.filter(row => row.reviewId === reviewId && row.status === "submitted"
					&& (row.sectionIds ?? []).some(id => sectionSet.has(id)))
				.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id))
			: [];
		const proposalForContext = stage === "fulltext"
			? (raw.proposals?.[review.fulltextTransition?.proposalId]
				?? Object.values(raw.proposals ?? {}).filter(row => row.reviewId === reviewId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id))[0]
				?? null)
			: null;
		return {
			reviewId,
			stage,
			proposalState: stage === "proposal" ? (review.proposalState ?? "researching") : null,
			workPackage: wp ? { id: wp.id, title: wp.title ?? "", objective: wp.objective, questions: wp.questions, scope: wp.scope, sectionIds: wp.sectionIds, taskType: wp.taskType ?? "direction", outputRequirements: stage === "proposal" && review.config?.panelPlanning ? SCREENING_RULES : wp.outputRequirements, inputVersion: wp.inputVersion, checkpointRef: wp.checkpointRef, status: wp.status } : null,
			requirements: review.requirements,
			requirementsVersion: review.requirementsVersion,
			sections,
			...(stage === "fulltext" ? {
				outline: activeSections(raw, reviewId).map(({ id, title, parentId, writingMode }) => ({ id, title, parentId, writingMode: writingMode ?? "section" })),
				evidenceMatrix: matrix, proposal: writingBrief(proposalForContext, sectionSet)
			} : {}),
			papers: reading?.papers ?? [],
			evidence,
			gaps,
			revisions: writing ? revisions.filter(r => sectionSet.has(r.sectionId)).map(({ id, sectionId }) => ({ id, sectionId })) : revisions,
			directionReport,
			directionReports: writing ? inheritedDirectionReports.map(({ scope, summary }) => ({ scope, summary })) : inheritedDirectionReports,
			inputVersion: currentVersion,
			stale: inputVersion !== undefined && inputVersion !== null && inputVersion !== currentVersion,
			conventions: stage === "proposal" && review.config?.panelPlanning ? SCREENING_RULES : workerConventions(review.requirements, stage)
		};
	},

	/**
	 * 幂等调度 tick（冻结跨模块 API：M05 材料就绪后调用 this.reviewSchedule(projectId, reviewId)）。
	 * 仅 running 直接调度；waiting_material 在出现可运行工作时唤醒为 running；paused 绝不调度。
	 * 回收过期租约、从检查点恢复未完成步骤、已提交步骤不重复；领取在锁内原子完成，启动在锁外。
	 */
	async reviewSchedule(projectId, reviewId) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		// M07 钩子：调度前驱动缺口补检（网络检索，无需模型槽）；M07 未填充时行为不变。
		// 补检内部检查 runStatus/暂停/用户停止/轮次上限，并发 tick 共享同一 in-flight Promise。
		if (typeof this.reviewSupplementGaps === "function") await this.reviewSupplementGaps(projectId, reviewId);
		const expiredIds = [];
		const plan = await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			if (!["running", "waiting_material"].includes(review.runStatus)) {
				return { claims: [], noop: true, runStatus: review.runStatus };
			}
			const leaseOwner = this._reviewLeaseOwner ?? (this._reviewLeaseOwner = `orch-${Date.now().toString(36)}`);
			const leaseMs = Number.isFinite(review.config?.leaseMs) ? review.config.leaseMs : DEFAULT_LEASE_MS;
			const now = Date.now();
			// 回收过期租约：申请书阶段先尝试超时抢救（检查点成果不归零）；无成果才回收待恢复。
			for (const run of Object.values(raw.workerRuns)) {
				if (run.reviewId !== reviewId || run.status !== "running") continue;
				if (run.leaseUntil && new Date(run.leaseUntil).getTime() < now) {
					const wp = raw.workPackages[run.workPackageId];
					if (run.screeningOnly) {
						expiredIds.push(run.id);
						interruptRounds(raw, run);
						let next = raw.workerRuns[run.nextRunId];
						while (next?.queued && next.status === "running") {
							returnToQueue(raw, next, raw.workPackages[next.workPackageId]);
							next = raw.workerRuns[next.nextRunId];
						}
					}
					const step = run.stepId ? raw.steps[run.stepId] : null;
					review.consecutiveTimeouts = (review.consecutiveTimeouts ?? 0) + 1;
					if (wp && wp.status === "running" && reviewStage(review) === "proposal" && salvageProposalRun(raw, reviewId, run, wp, step)) {
						bumpRevision(review);
						this.emitReviewEvent(raw, reviewId, "worker.salvaged", { entityId: run.id, revision: run.revision, payload: { workPackageId: wp.id, reportId: run.outputs.reportId, partial: run.outputs.partial } });
						continue;
					}
					run.status = "cancelled";
					run.error = { code: "TIMEOUT", message: "运行租约过期，已回收待恢复", at: new Date().toISOString() };
					touchProgress(run);
					bumpRevision(run);
					if (wp && wp.status === "running") {
						wp.status = "ready";
						wp.error = { ...run.error };
						touchProgress(wp);
						bumpRevision(wp);
					}
					if (step && step.status === "running") { step.status = "cancelled"; bumpRevision(step); }
					bumpRevision(review);
				}
			}
			const packages = activeWorkPackages(raw, reviewId);
			const byId = new Map(packages.map(wp => [wp.id, wp]));
			// 依赖恢复即解阻：上游重试脱离 failed/cancelled 后，下游回到 ready 参与调度。
			for (const wp of packages) {
				if (wp.status !== "blocked") continue;
				const broken = requiredDependencies(wp, byId).filter(dep => ["failed", "cancelled"].includes(byId.get(dep)?.status));
				if (broken.length > 0) continue;
				wp.status = "ready";
				wp.error = null;
				touchProgress(wp);
				bumpRevision(wp);
			}
			// 依赖失败/取消的工作包标记 blocked（显示实际原因，不误判等待全文）。
			for (const wp of packages) {
				if (!CLAIMABLE_STATUSES.has(wp.status)) continue;
				const brokenDeps = requiredDependencies(wp, byId).filter(dep => ["failed", "cancelled"].includes(byId.get(dep)?.status));
				if (brokenDeps.length > 0) {
					wp.status = "blocked";
					wp.error = { code: "DEPENDENCY_UNAVAILABLE", message: `依赖工作包失败或已取消：${brokenDeps.join("、")}`, at: new Date().toISOString() };
					touchProgress(wp);
					bumpRevision(wp);
				}
			}
			const running = packages.filter(wp => wp.status === "running");
			const ready = selectReadyWorkPackages(packages);
			if (review.runStatus === "waiting_material" && ready.length === 0 && running.length === 0) {
				return { claims: [], noop: true, runStatus: review.runStatus };
			}
			if (review.runStatus === "waiting_material") { review.runStatus = "running"; review.blockedReason = null; }
			const maxParallel = Number.isFinite(review.config?.maxParallelWorkers) ? review.config.maxParallelWorkers : DEFAULT_MAX_PARALLEL;
			const maxModelConcurrency = Number.isFinite(review.config?.maxModelConcurrency) ? review.config.maxModelConcurrency : DEFAULT_MAX_MODEL;
			const parentSession = review.sessionId ?? null;
			const claims = [];
			const createClaim = wp => {
				const prevRuns = Object.values(raw.workerRuns).filter(run => run.workPackageId === wp.id);
				const prevSteps = Object.values(raw.steps).filter(step => step.workPackageId === wp.id);
				const attempt = latestAttempt(prevRuns) + 1;
				const prevStep = prevSteps.sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0))[0];
				const run = createReviewWorkerRun(wp.id, projectId, {
					reviewId, attempt, inputVersion: wp.inputVersion,
					inputSnapshot: { objective: wp.objective, questions: wp.questions, scope: wp.scope, sectionIds: wp.sectionIds, inputVersion: wp.inputVersion, requirementsVersion: review.requirementsVersion },
					leaseOwner, leaseUntil: new Date(now + leaseMs).toISOString()
				});
				const step = createReviewStep(wp.id, projectId, {
					reviewId, kind: wp.unit === "write" || wp.unit === "read" ? wp.unit : "synthesize", dependencies: wp.dependencies,
					idempotencyKey: `${wp.id}:v${wp.inputVersion}`,
					inputHash: workPackageInputHash(wp, review.requirementsVersion),
					status: "running", attempt,
					checkpoint: prevStep?.checkpoint ?? wp.checkpointRef ?? null
				});
				run.stepId = step.id;
				raw.workerRuns[run.id] = run;
				raw.steps[step.id] = step;
				wp.status = "running";
				wp.error = null;
				touchProgress(wp, run);
				bumpRevision(wp);
				return { run, workPackage: wp, stepId: step.id };
			};
			const chainProposal = Boolean(review.config?.panelPlanning) && reviewStage(review) === "proposal";
			if (chainProposal) {
				// 申请阶段章节预留同一正式会话。只有拿到模型槽的当前工作包开始计时。
				const runningGroups = new Set(running.map(wp => wp.directionGroup ?? directionGroupKey(raw, wp)));
				const slots = Math.max(0, maxParallel - runningGroups.size);
				const grouped = new Map();
				for (const wp of ready) {
					const key = wp.directionGroup ?? directionGroupKey(raw, wp);
					if (runningGroups.has(key)) continue;
					if (!grouped.has(key)) grouped.set(key, []);
					grouped.get(key).push(wp);
				}
				let chosen = 0;
				for (const [groupKey, list] of grouped) {
					if (chosen >= slots) break;
					chosen += 1;
					const runs = [];
					const workPackages = [];
					for (const wp of list) {
						wp.directionGroup = groupKey;
						const claim = createClaim(wp);
						Object.assign(claim.run, { queued: true, screeningOnly: true, leaseUntil: null });
						if (runs.length) raw.workerRuns[runs.at(-1).id].nextRunId = claim.run.id;
						wp.progress = { ...(wp.progress ?? {}), stage: "queued", label: "已加入本章调研会话，等待处理", groupKey, updatedAt: new Date().toISOString() };
						runs.push({ ...claim.run });
						workPackages.push({ ...claim.workPackage });
					}
					claims.push({ groupKey, runs, workPackages, stepIds: runs.map(run => run.stepId), maxModelConcurrency, parentSession });
				}
			} else {
				const readerLimit = Math.max(1, Math.min(16, Math.trunc(review.config?.readerConcurrency) || 8));
				let readers = running.filter(w => w.unit === "read").length;
				let others = running.length - readers;
				for (const wp of ready) {
					if (wp.unit === "read") {
						if (readers >= readerLimit) continue;
						readers++;
					} else {
						if (others >= maxParallel) continue;
						others++;
					}
					const claim = createClaim(wp);
					claims.push({ ...claim, maxModelConcurrency: wp.unit === "read" ? readerLimit : maxModelConcurrency, parentSession });
				}
			}
			// 终态判定：仅当无运行中且无可领取工作。完成必须对应持久化成果。
			let transition = null;
			const nowRunning = packages.filter(wp => wp.status === "running");
			const nowReady = selectReadyWorkPackages(packages);
			// A transient failure of the last writer must not strand the review in a terminal state.
			if (!nowRunning.length && !nowReady.length && review.runStatus === "running") {
				const retry = packages.find(w => {
					if (w.unit !== "write" || w.status !== "failed") return false;
					const run = latestRunOf(raw,w.id);
					return run && RETRYABLE_CODES.has(run.error?.code) && (run.attempt ?? 1) <= (review.config?.maxWorkerRetries ?? 2)
						&& !(run.error.code === "TIMEOUT" && w.downgradeRetries);
				});
				if (retry) {
					const last = latestRunOf(raw,retry.id);
					const delay = Math.max(0,(review.config?.retryBackoffMs ?? 60000) - (now-Date.parse(last.error.at ?? last.lastProgressAt)));
					review.phase = "writing";
					return {claims,runStatus:review.runStatus,retry:{id:last.id,delay}};
				}
			}
			if (nowRunning.length === 0 && nowReady.length === 0 && packages.length > 0) {
				const hasWritten = packages.some(w => w.unit === "write" && w.status === "succeeded");
				const allSucceeded = packages.every(wp => (wp.status === "succeeded" && hasPersistedOutputs(raw, wp))
					|| (hasWritten && wp.unit === "read" && wp.status === "failed" && raw.gaps?.[wp.readingGapId]));
				// D5：申请书阶段只要存在已提交方向报告即可推进汇总（即便个别包失败），
				// 自动消解 blockedReason，避免引擎永停 supplementing。
				const submittedReportCount = Object.values(raw.directionReports ?? {}).filter(row => row.reviewId === reviewId && row.status === "submitted").length;
				if (reviewStage(review) === "proposal" && (allSucceeded || (submittedReportCount > 0 && (!review.repeatDirection || packages.find(w => w.id === review.repeatDirection)?.status === "succeeded")))) {
					// 申请书阶段：方向报告齐备 ≠ 完成；进入主智能体汇总（持久化待办，离线可恢复）。
					review.repeatDirection = null;
					const pipelineBusy = this._reviewProposalPipelines?.has(`${projectId}:${reviewId}`);
					const state = review.proposalState ?? "researching";
					if (!pipelineBusy && state !== "completed") {
						// 冻结守卫：定稿或自动派发回退待恢复后 proposalFrozen=true，调度不再自动派发或重汇总；
						// 解冻唯一入口是 reviewResume(withSupplements=true)。
						if (!review.proposalFrozen && ["researching", "supplementing"].includes(state)) {
							review.proposalState = "reports_ready";
							review.proposalPending = true;
							review.blockedReason = null;
							bumpRevision(review);
							this.emitReviewEvent(raw, reviewId, "proposal.state_changed", { entityId: reviewId, revision: review.revision, payload: { proposalState: "reports_ready" } });
							transition = "reports_ready";
						} else if (review.proposalPending && !review.proposalFrozen) {
							// 恢复：待汇总/待导出但流水线不在运行（主会话离线后重启等）。
							transition = "reports_ready";
						}
					}
				} else if (allSucceeded) {
					review.runStatus = "completed";
					review.phase = "integrating";
					if (review.config?.panelPlanning) {
						review.editorialStatus = "pending";
						review.editingError = null;
					}
					review.completionSummary = buildCompletionSummary(raw, reviewId, packages);
					review.blockedReason = null;
					bumpRevision(review);
					if (!review.config?.panelPlanning) this.emitReviewEvent(raw, reviewId, "review.completed", { entityId: reviewId, revision: review.revision, payload: { evidenceSufficient: review.completionSummary.evidenceSufficient, unresolvedGapCount: review.completionSummary.unresolvedGapCount } });
					transition = "completed";
				} else if (packages.some(wp => wp.status === "waiting_material")) {
					review.runStatus = "waiting_material";
					review.blockedReason = { kind: "material", workPackageIds: packages.filter(wp => wp.status === "waiting_material").map(wp => wp.id), message: "部分工作等待人工上传全文，其余无可运行工作" };
					bumpRevision(review);
					transition = "waiting_material";
				} else if (packages.some(wp => ["failed", "blocked"].includes(wp.status))) {
					review.runStatus = "failed";
					review.blockedReason = { kind: "error", workPackageIds: packages.filter(wp => ["failed", "blocked"].includes(wp.status)).map(wp => wp.id), message: "工作包失败或受依赖阻塞，无等待全文的工作；请重试或调整计划" };
					bumpRevision(review);
					transition = "failed";
				}
			}
			if (review.runStatus === "running") {
				const steps = Object.values(raw.steps).filter(step => step.reviewId === reviewId);
				const phase = deriveReviewPhase(packages, steps);
				if (phase !== review.phase) { review.phase = phase; bumpRevision(review); }
			}
			// 状态广播去重：同一 transition+补检轮次只通知一次（终态不重播）；轮次推进后允许再通知。
			let notify = false;
			if (transition) {
				const notifyKey = `${transition}:${review.proposalRounds ?? 0}`;
				if (review.lastNotifiedTransition !== notifyKey) {
					review.lastNotifiedTransition = notifyKey;
					notify = true;
				}
			}
			return { claims, transition, revision: review.revision, notify: notify && !review.config?.panelPlanning, runStatus: review.runStatus, sessionId: review.sessionId ?? null };
		});
		if (plan.retry) {
			this._writerTimers ??= new Set();
			const {id,delay} = plan.retry;
			if (!this._writerTimers.has(id)) {
				this._writerTimers.add(id);
				const timer=setTimeout(async ()=>{
					try {
						const result=await this._reviewAutoRetryFailed(projectId,reviewId,id);
						if(result.retried.length) await this.reviewSchedule(projectId,reviewId);
					} catch(error) { this.ctx?.logger?.warn?.(error.message); }
					finally { this._writerTimers.delete(id); }
				},delay+50);
				timer.unref?.();
			}
		}
		for (const id of expiredIds) this._reviewWorkerSignals?.get(id)?.abort();
		// 锁外启动子智能体（fire-and-forget，避免 submit→schedule→slot 死锁）。
		for (const claim of plan.claims) {
			const start = claim.workPackages ? this._reviewStartGroup(projectId, reviewId, claim) : this._reviewStartWorker(projectId, reviewId, claim);
			void start.catch(error => {
				this.ctx?.logger?.warn?.(`综述子智能体启动失败 ${claim.run?.id ?? claim.groupKey}: ${error?.message ?? error}`);
			});
		}
		// 方向报告齐备/待汇总恢复：锁外启动主综合流水线（in-flight 去重，失败持久化待办）。
		if (plan.transition === "reports_ready" && typeof this._reviewRunProposalPipeline === "function") {
			void this._reviewRunProposalPipeline(projectId, reviewId).catch(error => {
				this.ctx?.logger?.warn?.(`综述申请书汇总失败 ${reviewId}: ${error?.message ?? error}`);
			});
		}
		// B6：全文阶段全部工作包完成进入 integrating 时，锁外 best-effort 自动执行一次全文整合（去重、失败不阻断完成态）。
		if (plan.transition === "completed" && typeof this._reviewAutoIntegrateIfNeeded === "function") {
			void this._reviewAutoIntegrateIfNeeded(projectId, reviewId).catch(error => {
				void this.reviewStore().mutate(projectId, raw => {
					const row = raw.reviews[reviewId];
					if (row?.stage === "fulltext" && row.runStatus === "completed" && row.revision === plan.revision) {
						row.editingError = error.message;
						bumpRevision(row);
					}
				}).catch(e => this.ctx?.logger?.warn?.(e.message));
				this.ctx?.logger?.warn?.(`综述自动全文整合失败 ${reviewId}: ${error?.message ?? error}`);
			});
		}
		if (plan.notify) this._reviewNotifyMain(plan.sessionId, transitionMessage(plan.transition));
		return { scheduled: plan.claims.length, runStatus: plan.runStatus, transition: plan.transition ?? null };
	},

	/**
	 * 全文完成自动统稿（B6，guarded 内部助手）：防重入；仅在全文阶段、已有章节正文且
	 * 最新全文整合版本尚未覆盖当前各章节最新版本时调用 reviewIntegrate。
	 */
	async _reviewAutoIntegrateIfNeeded(projectId, reviewId) {
		if (typeof this.reviewIntegrate !== "function") return null;
		if (!this._reviewAutoIntegrateInflight) this._reviewAutoIntegrateInflight = new Map();
		const key = `${projectId}:${reviewId}`;
		if (this._reviewAutoIntegrateInflight.has(key)) return this._reviewAutoIntegrateInflight.get(key);
		const run = (async () => {
			const raw = await this.reviewStore().snapshot(projectId);
			const review = raw.reviews?.[reviewId];
			if (!review || reviewStage(review) !== "fulltext" || review.runStatus !== "completed") return null;
			const sections = activeSections(raw, reviewId).filter(s=>s.writingMode !== "merged_into_parent").sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
			const latestSectionRevIds = [];
			for (const section of sections) {
				const latest = Object.values(raw.revisions ?? {})
					.filter(row => row.reviewId === reviewId && row.sectionId === section.id)
					.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0];
				if (latest) latestSectionRevIds.push(latest.id);
			}
			if (latestSectionRevIds.length === 0) return null;
			const latestFull = Object.values(raw.revisions ?? {})
				.filter(row => row.reviewId === reviewId && row.sectionId === null)
				.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0];
			const covered = latestFull?.inputVersions?.sectionRevisionIds ?? [];
			const outlineMatches = latestFull?.inputVersions?.outlineVersion === (review.outlineVersion ?? 0);
			if (review.editorialStatus !== "pending" && outlineMatches && covered.length === latestSectionRevIds.length && covered.every((id, idx) => id === latestSectionRevIds[idx])) {
				return null;
			}
			return this.reviewIntegrate({ projectId, reviewId, expectedRevision: review.revision });
		})().finally(() => {
			this._reviewAutoIntegrateInflight.delete(key);
		});
		this._reviewAutoIntegrateInflight.set(key, run);
		return run;
	},

	/** 锁外执行单个子智能体：获取模型并发槽 → 适配器启动 → 持久化会话 → 等待成果。 */
	async _reviewStartWorker(projectId, reviewId, claim) {
		const { run, workPackage } = claim;
		const controller = new AbortController();
		if (!this._reviewWorkerSignals) this._reviewWorkerSignals = new Map();
		this._reviewWorkerSignals.set(run.id, controller);
		const release = await this._reviewAcquireModelSlot(workPackage.unit === "read" ? "reading:" + projectId : projectId, claim.maxModelConcurrency);
		try {
			if (controller.signal.aborted) return;
			// M06 钩子：在已持有的模型槽内、worker 启动之前串行准备共享精读与章节证据。
			// guarded：M06 未填充时行为不变；不得在此再 acquire 模型槽（max=1 会嵌套死锁）。
			if (workPackage.unit !== "write" && typeof this.reviewPrepareReading === "function") {
				const card = await this.reviewPrepareReading(projectId, reviewId, workPackage, { signal: controller.signal, runId: run.id });
				if (workPackage.unit === "read") {
					if (controller.signal.aborted) return;
					await this.reviewSubmitWorkPackage({ projectId, reviewId, runId: run.id, inputVersion: workPackage.inputVersion,
						outputRefs: { paperId: workPackage.paperId, evidenceIds: card.evidenceIds, reused: card.reused } });
					return;
				}
			}
			if (controller.signal.aborted) return;
			const context = await this._reviewBuildWorkerContext(projectId, reviewId, workPackage, claim.parentSession, run.id);
			context.onProgress = event => this.reviewNoteHeartbeat(projectId, reviewId, [run.id], event).catch(() => { /* 进度心跳失败不影响执行 */ });
			const submit = async outputs => this.reviewSubmitWorkPackage({
				projectId, reviewId, runId: run.id, inputVersion: workPackage.inputVersion,
				outputRefs: outputs, summary: outputs?.summary
			});
			const adapter = this.reviewAdapters().worker;
			const started = await adapter.start({ run, workPackage, context, submit, signal: controller.signal });
			if (!this._reviewActiveDirections) this._reviewActiveDirections = new Map();
			if (started.sessionId) this._reviewActiveDirections.set(started.sessionId, workPackage.id);
			// 立即附着结果处理器：避免持久化会话的 await 间隙里 done 拒绝成为未处理拒绝。
			const outcomePromise = started.done.then(outcome => ({ ok: true, outcome }), error => ({ ok: false, error }));
			await this.reviewStore().mutate(projectId, raw => {
				const row = raw.workerRuns[run.id];
				if (!row || row.status !== "running") return;
				row.sessionId = started.sessionId ?? row.sessionId;
				touchProgress(row, raw.workPackages[run.workPackageId]);
				bumpRevision(row);
				// 模块绑定：章节记录可续聊子会话与主智能体会话，前端据此打开模块对话与传递变更。
				for (const sectionId of workPackage.sectionIds ?? []) {
					const section = raw.sections?.[sectionId];
					if (!section || section.reviewId !== reviewId || section.deleted) continue;
					if (section.workerSessionId !== row.sessionId || section.parentSessionId !== (claim.parentSession ?? null)) {
						section.workerSessionId = row.sessionId;
						section.parentSessionId = claim.parentSession ?? null;
						bumpRevision(section);
					}
				}
				this.emitReviewEvent(raw, reviewId, "worker.started", { entityId: run.id, revision: row.revision, payload: { workPackageId: workPackage.id, attempt: run.attempt, sessionId: row.sessionId } });
			});
			const result = await outcomePromise;
			if (result.ok) await this._reviewHandleOutcome(projectId, reviewId, run.id, result.outcome);
			else await this._reviewHandleError(projectId, reviewId, run.id, result.error);
		} catch (error) {
			await this._reviewHandleError(projectId, reviewId, run.id, error);
		} finally {
			release();
			this._reviewWorkerSignals?.delete(run.id);
		}
	},

	/** 申请阶段同章节方向分组：一个子智能体会话内顺序完成多个方向工作包。 */
	async _reviewStartGroup(projectId, reviewId, claim) {
		const runs = claim.runs ?? [];
		const workPackages = claim.workPackages ?? [];
		if (runs.length === 0 || workPackages.length === 0) return;
		const controller = new AbortController();
		if (!this._reviewWorkerSignals) this._reviewWorkerSignals = new Map();
		for (const run of runs) this._reviewWorkerSignals.set(run.id, controller);
		let sessionId = null;
		const release = await this._reviewAcquireModelSlot(projectId, claim.maxModelConcurrency);
		try {
			if (controller.signal.aborted) return;
			const active = await this.reviewStore().mutate(projectId, raw => {
				const first = raw.workerRuns[runs[0].id];
				if (first?.status !== "running" || raw.reviews[reviewId]?.runStatus !== "running") return false;
				activateDirection(raw, first, raw.reviews[reviewId]);
				return true;
			});
			if (!active || controller.signal.aborted) return;
			runs[0].queued = false;
			const context = await this._reviewBuildDirectionGroupContext(projectId, reviewId, runs, workPackages, claim.parentSession);
			context.onProgress = event => this.reviewNoteHeartbeat(projectId, reviewId, runs.map(row => row.id), event).catch(() => { /* 进度心跳失败不影响执行 */ });
			if (controller.signal.aborted) return;
			const submitFor = async (runId, outputs) => {
				const run = runs.find(row => row.id === runId);
				if (!run) return null;
				const wp = workPackages.find(row => row.id === run.workPackageId);
				return this.reviewSubmitWorkPackage({
					projectId, reviewId, runId, inputVersion: wp?.inputVersion ?? run.inputVersion,
					outputRefs: outputs, summary: outputs?.summary
				});
			};
			const adapter = this.reviewAdapters().worker;
			let started;
			if (typeof adapter.startGroup === "function") {
				started = await adapter.startGroup({ projectId, reviewId, runs, workPackages, context, submitFor, signal: controller.signal });
			} else {
				const startOne = (run, index) => adapter.start({
					run, workPackage: workPackages[index], context, submit: outputs => submitFor(run.id, outputs), signal: controller.signal
				});
				const first = await startOne(runs[0], 0);
				started = {
					sessionId: first.sessionId,
					done: (async () => {
						let outcome = await first.done;
						for (let index = 1; index < runs.length && !controller.signal.aborted; index++) {
							const state = await this.reviewStore().snapshot(projectId);
							const next = state.workerRuns[runs[index].id];
							if (next?.status !== "running" || next.queued) break;
							outcome = await (await startOne(next, index)).done;
						}
						return outcome;
					})()
				};
			}
			sessionId = started.sessionId ?? null;
			if (!this._reviewActiveDirections) this._reviewActiveDirections = new Map();
			if (sessionId) this._reviewActiveDirections.set(sessionId, workPackages[0].id);
			const outcomePromise = started.done.then(outcome => ({ ok: true, outcome }), error => ({ ok: false, error }));
			await this.reviewStore().mutate(projectId, raw => {
				const at = new Date().toISOString();
				for (const run of runs) {
					const row = raw.workerRuns[run.id];
					if (!row || row.status !== "running") continue;
					if (sessionId) row.sessionId = sessionId;
					const wp = raw.workPackages[row.workPackageId];
					touchProgress(row, wp);
					bumpRevision(row);
					if (wp && wp.status === "running") {
						wp.progress = { ...(wp.progress ?? {}), sessionId, groupKey: claim.groupKey, updatedAt: at };
						bumpRevision(wp);
					}
					this.emitReviewEvent(raw, reviewId, "worker.started", {
						entityId: run.id, revision: row.revision,
						payload: { workPackageId: row.workPackageId, attempt: row.attempt, sessionId: row.sessionId, groupKey: claim.groupKey }
					});
				}
				if (sessionId) {
					const seenSections = new Set();
					for (const wp of workPackages) {
						for (const sectionId of wp.sectionIds ?? []) {
							if (seenSections.has(sectionId)) continue;
							seenSections.add(sectionId);
							const section = raw.sections?.[sectionId];
							if (!section || section.reviewId !== reviewId || section.deleted) continue;
							if (section.workerSessionId !== sessionId || section.parentSessionId !== (claim.parentSession ?? null)) {
								section.workerSessionId = sessionId;
								section.parentSessionId = claim.parentSession ?? null;
								bumpRevision(section);
							}
						}
					}
				}
			});
			const result = await outcomePromise;
			if (result.ok) await this._reviewHandleGroupOutcome(projectId, reviewId, runs.map(row => row.id), result.outcome);
			else await this._reviewHandleGroupError(projectId, reviewId, runs.map(row => row.id), result.error);
		} catch (error) {
			await this._reviewHandleGroupError(projectId, reviewId, runs.map(row => row.id), error);
		} finally {
			release();
			for (const run of runs) if (this._reviewWorkerSignals?.get(run.id) === controller) this._reviewWorkerSignals.delete(run.id);
			if (sessionId && this._reviewActiveDirections?.has(sessionId)) {
				const current = this._reviewActiveDirections.get(sessionId);
				if (runs.some(row => row.workPackageId === current)) this._reviewActiveDirections.delete(sessionId);
			}
		}
	},

	async _reviewBuildDirectionGroupContext(projectId, reviewId, runs, workPackages, parentSession) {
		const blocks = [];
		let base = null;
		for (let index = 0; index < workPackages.length; index += 1) {
			const wp = workPackages[index];
			const run = runs.find(row => row.workPackageId === wp.id) ?? runs[index];
			const single = await this._reviewBuildWorkerContext(projectId, reviewId, wp, parentSession, run?.id ?? "");
			if (!base) base = single;
			blocks.push(`### 工作包 ${index + 1}/${workPackages.length}：${wp.title || wp.id}\n${single.prompt}`);
		}
		const prompt = [
			`你将在同一个会话内按顺序完成本章 ${workPackages.length} 个方向调研工作包，不得遗漏，也不得在全部完成前结束会话。`,
			`每包筛选后立即提交，提交成功后再处理下一包。每次调用 lab_review_* 工具必须显式传入当前工作包对应的 reviewId、workPackageId、runId、inputVersion（projectId=${projectId}，reviewId=${reviewId}），不要混用上一个工作包的标识。`,
			SCREENING_RULES,
			...blocks
		].join("\n\n");
		return {
			...(base ?? {}),
			stage: "proposal",
			screeningOnly: true,
			prompt,
			isolated: true,
			parentSession: parentSession ?? undefined,
			maxTokens: 16000,
			timeoutMs: base?.timeoutMs ?? DEFAULT_LEASE_MS
		};
	},

	async _reviewHandleGroupOutcome(projectId, reviewId, runIds, outcome) {
		await this.reviewStore().mutate(projectId, raw => {
			const review = raw.reviews[reviewId];
			if (!review) return;
			const at = new Date().toISOString();
			for (const runId of runIds) {
				const run = raw.workerRuns[runId];
				if (!run || run.status !== "running") continue;
				const wp = raw.workPackages[run.workPackageId];
				if (run.queued && review.runStatus === "running") {
					returnToQueue(raw, run, wp);
					continue;
				}
				if (run.screeningOnly) interruptRounds(raw, run);
				if (["completed", "cancelled"].includes(review.runStatus)) {
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: review.runStatus === "cancelled" ? "综述已取消" : "综述已完成", at };
					touchProgress(run, wp);
					bumpRevision(run);
					continue;
				}
				if (review.runStatus === "paused") {
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: "用户暂停调研，继续后重新调度", at };
					touchProgress(run, wp);
					bumpRevision(run);
					continue;
				}
				if (outcome?.status === "waiting_material") {
					run.status = "waiting_material";
					touchProgress(run, wp);
					bumpRevision(run);
					if (wp && wp.status === "running") { wp.status = "waiting_material"; bumpRevision(wp); }
					const step = run.stepId ? raw.steps[run.stepId] : null;
					if (step && step.status === "running") { step.status = "waiting_material"; bumpRevision(step); }
					this.emitReviewEvent(raw, reviewId, "worker.checkpointed", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "waiting_material" } });
					continue;
				}
				if (run.outputs == null) {
					run.status = "failed";
					run.error = { code: "DEPENDENCY_UNAVAILABLE", message: "方向子智能体会话已结束但未提交该方向成果", at };
					touchProgress(run, wp);
					bumpRevision(run);
					if (wp && wp.status === "running") {
						wp.status = "failed";
						wp.error = { ...run.error };
						wp.progress = { ...(wp.progress ?? {}), stage: "failed", label: "会话结束但未提交成果", updatedAt: at };
						bumpRevision(wp);
					}
					const step = run.stepId ? raw.steps[run.stepId] : null;
					if (step && step.status === "running") { step.status = "failed"; bumpRevision(step); }
					this.emitReviewEvent(raw, reviewId, "worker.finished", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "failed", error: run.error } });
				}
			}
		});
		await this.reviewSchedule(projectId, reviewId);
	},

	async _reviewHandleGroupError(projectId, reviewId, runIds, error) {
		const code = error?.code ?? "DEPENDENCY_UNAVAILABLE";
		const message = error?.message ?? String(error);
		await this.reviewStore().mutate(projectId, raw => {
			const review = raw.reviews[reviewId];
			if (!review) return;
			let timeoutCounted = false;
			const at = new Date().toISOString();
			for (const runId of runIds) {
				const run = raw.workerRuns[runId];
				if (!run || run.status !== "running") continue;
				const wp = raw.workPackages[run.workPackageId];
				if (run.queued && review.runStatus === "running") {
					returnToQueue(raw, run, wp);
					continue;
				}
				if (run.screeningOnly) interruptRounds(raw, run);
				if (["completed", "cancelled"].includes(review.runStatus) || review.runStatus === "paused" || code === "CANCELLED") {
					run.status = "cancelled";
					run.error = { code: "CANCELLED", message: review.runStatus === "paused" ? "用户暂停调研，继续后重新调度" : message, at };
					touchProgress(run, wp);
					bumpRevision(run);
					if (review.runStatus === "cancelled" && wp && wp.status === "running") {
						wp.status = "cancelled";
						bumpRevision(wp);
					}
					continue;
				}
				if (code === "TIMEOUT") {
					if (!timeoutCounted) {
						review.consecutiveTimeouts = (review.consecutiveTimeouts ?? 0) + 1;
						bumpRevision(review);
						timeoutCounted = true;
					}
					if (reviewStage(review) === "proposal" && wp && wp.status === "running") {
						const salvageStep = run.stepId ? raw.steps[run.stepId] : null;
						if (salvageProposalRun(raw, reviewId, run, wp, salvageStep)) {
							bumpRevision(review);
							this.emitReviewEvent(raw, reviewId, "worker.salvaged", { entityId: run.id, revision: run.revision, payload: { workPackageId: wp.id, reportId: run.outputs.reportId, partial: run.outputs.partial } });
							continue;
						}
					}
				}
				run.status = "failed";
				run.error = { code, message, at };
				touchProgress(run, wp);
				bumpRevision(run);
				if (wp && wp.status === "running") {
					wp.status = "failed";
					wp.error = { ...run.error };
					wp.progress = { ...(wp.progress ?? {}), stage: "failed", label: code === "TIMEOUT" ? "调研超时" : "调研失败", error: message, updatedAt: at };
					bumpRevision(wp);
				}
				const step = run.stepId ? raw.steps[run.stepId] : null;
				if (step && step.status === "running") { step.status = "failed"; bumpRevision(step); }
				this.emitReviewEvent(raw, reviewId, "worker.finished", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "failed", error: run.error } });
			}
		});
		await this.reviewSchedule(projectId, reviewId);
	},

	async _reviewBuildWorkerContext(projectId, reviewId, wp, parentSession, runId) {
		const domain = await this.reviewGetSectionContext({ projectId, reviewId, workPackageId: wp.id });
		// D2：worker 超时跟随 review.config.leaseMs（默认租约），不再硬编码 600s。
		const snapshot = await this.reviewStore().snapshot(projectId);
		const reviewRow = snapshot.reviews?.[reviewId];
		const leaseMs = Number.isFinite(reviewRow?.config?.leaseMs) ? reviewRow.config.leaseMs : DEFAULT_LEASE_MS;
		const retryHint = snapshot.workPackages?.[wp.id]?.retryHint ?? null;
		const budgets = wp.unit === "write" ? sectionBudgets(activeSections(snapshot,reviewId), reviewRow.requirements?.targetLength?.value || 6000) : {};
		const sectionText = (domain.sections ?? []).map(section => {
			const parts = [
				`- ${section.title}${section.writingMode === "merged_into_parent" ? "（并入父节段落展开，不单列小标题）" : ""}`,
				`目标 ${section.goal || "（未设）"}`,
				`问题 ${(section.questions ?? []).map(q => q.text ?? q).join("；") || "（未设）"}`,
				`组织方式 ${section.organizationNote || "（未设）"}`,
				`边界 ${section.scope || "（未设）"}`
			];
			if (budgets[section.id]) parts.push("本节正文约"+budgets[section.id]+"字（章节总篇幅含子节）");
			else if (section.targetLength) {
				const len = typeof section.targetLength === "number" ? `${section.targetLength} 字` : `${section.targetLength.value ?? ""} ${section.targetLength.unit ?? "words"}`.trim();
				if (len) parts.push(`目标篇幅 ${len}`);
			}
			if ((section.comparisonDimensions ?? []).length > 0) parts.push(`比较维度 ${section.comparisonDimensions.join("、")}`);
			if ((section.requiredTables ?? []).length > 0) parts.push(`计划对比汇总表 ${section.requiredTables.join("；")}`);
			if (section.figureQuota) parts.push(`配图配额 ${section.figureQuota.min ?? 0}–${section.figureQuota.max ?? 2} 张`);
			if (section.targetCitations) parts.push(`目标引用 ${section.targetCitations.min ?? ""}–${section.targetCitations.target ?? ""} 篇`);
			if ((section.embeddedTopics ?? []).length > 0) {
				parts.push(`须以自然段融合展开的细节点：${section.embeddedTopics.map(t => t.title).join("、")}`);
			}
			return parts.join("；");
		}).join("\n");
		const poolCount = (domain.papers ?? []).length;
		const isProposal = domain.stage === "proposal";
		if (wp.unit === "write") return { ...domain, isolated: true, timeoutMs: leaseMs,
			prompt: [
				"任务 6 · 只负责指定章节。用 lab_review_get_context 读取需求、标题树、申请书写作要点、文献与证据卡（精讲 anchor 原文用 lab_review_read_paper_excerpts 按需拉取）。",
				`本章关联文献 ${poolCount} 篇。写作要求：以饱满的学术段落展开（Prose-first，禁止问答式清单或过短碎节；避免机械套用“重要性→展望”Proposal 腔）；正文使用稳定锚点 [@paperId] 或簇状引用 [@p1; @p2]（统稿时确定性重编号）。`,
				"分级引用：anchor/comparative 须使用已核对全文证据并保留条件与相反结果；经核验 included/priority 摘要级文献可显式以 role=cluster_support 参与背景/趋势簇状引用（禁止支撑具体定量性能结论）。",
				"结构化交付：配合 Markdown 对比汇总表承载多篇参数对比；实质章节须插入 ```figure-slot 围栏块规划配图（adapted_original 原文图复用/拼图 或 original_schematic 原创图设想，并在正文用 Figure {id} 呼应）；保存时经 condensationNotes 说明未引用文献的浓缩依据（duplicate_route/superseded/off_focus/insufficient_data）。",
				"标为 merged_into_parent 的细节点并入父节自然段论述，不单列小标题；其余章节按标题用 lab_review_save_section_revision 逐节提交，不要等全包完成才保存。每次同时提交 citationRefs（paperId、role、对应原文 evidenceId），不要用局部数字编号。证据不足登记缺口。",
				JSON.stringify({ projectId, reviewId, workPackageId: wp.id, runId, inputVersion: wp.inputVersion, sectionIds: wp.changes ? [...new Set(wp.changes.map(c => c.sectionId))] : wp.sectionIds }),
				sectionText, wp.outputRequirements, wp.changes ? wp.retryHint : retryHint,
				"所有标题完成后用 lab_review_submit_work_package 提交 status=succeeded 和 outputRefs。不要检索或统稿。"
			].filter(Boolean).join("\n") };
		const finishLine = isProposal && reviewRow.config?.panelPlanning ? "" : isProposal
			? `读取上下文用 lab_review_get_context（带 reviewId、workPackageId）。检索后实际阅读题录与摘要并筛选有效文献、记录章节用途；完成后先 lab_review_save_direction_report 保存方向调研报告、lab_review_submit_direction_report 提交，再经 lab_review_submit_work_package 提交成果引用（outputRefs），必须带 reviewId=${reviewId}、runId=${runId}、inputVersion=${wp.inputVersion}、status=succeeded。本阶段不需要全文 PDF，绝不设置 waiting_material；发现需补检问题写入报告的 supplementQuestions。完成以提交持久化方向报告为准。`
			: `读取上下文用 lab_review_get_context（带 reviewId、workPackageId）；完成后经 lab_review_submit_work_package 提交结构化成果引用（outputRefs），必须带 reviewId=${reviewId}、runId=${runId}、inputVersion=${wp.inputVersion}；发现缺口经 lab_review_record_gap 登记（带 reviewId）。完成以提交持久化成果为准。`;
		const prompt = [
			isProposal
				? `请执行申请书方向调研工作包 ${wp.id}：${wp.objective || "按章节问题检索文献、阅读题录与摘要、筛选有效文献"}`
				: `请执行研究工作包 ${wp.id}：${wp.objective || "按章节问题检索、阅读并综合证据"}`,
			`工具调用标识（每次调用 lab_review_* 工具都带上以下对应标识）：\n- reviewId: ${reviewId}\n- workPackageId: ${wp.id}\n- runId: ${runId}\n- inputVersion: ${wp.inputVersion}\nprojectId 省略时按会话绑定自动解析；reviewId 不自动注入，需显式传入。`,
			sectionText ? `章节目标与问题：\n${sectionText}` : "",
			wp.outputRequirements && !(isProposal && reviewRow.config?.panelPlanning) ? `输出要求：${wp.outputRequirements}` : "",
			retryHint ? `重试提示：${retryHint}` : "",
			isProposal && reviewRow.config?.panelPlanning ? "" : domain.conventions,
			finishLine
		].filter(Boolean).join("\n\n");
		return { ...domain, prompt, isolated: !!reviewRow?.config?.panelPlanning, parentSession: parentSession ?? undefined, maxTokens: 16000, timeoutMs: leaseMs };
	},

	async _reviewHandleOutcome(projectId, reviewId, runId, outcome) {
		await this.reviewStore().mutate(projectId, raw => {
			const review = raw.reviews[reviewId];
			const run = raw.workerRuns[runId];
			if (!review || !run) return;
			if (["cancelled", "completed"].includes(review.runStatus)) {
				if (run.status === "running") { run.status = "cancelled"; bumpRevision(run); }
				return;
			}
			const wp = raw.workPackages[run.workPackageId];
			if (outcome?.status === "waiting_material") {
				if (run.status === "running") { run.status = "waiting_material"; touchProgress(run, wp); bumpRevision(run); }
				if (wp && wp.status === "running") { wp.status = "waiting_material"; bumpRevision(wp); }
				const step = run.stepId ? raw.steps[run.stepId] : null;
				if (step && step.status === "running") { step.status = "waiting_material"; bumpRevision(step); }
				this.emitReviewEvent(raw, reviewId, "worker.checkpointed", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "waiting_material" } });
			} else if (outcome?.status === "succeeded" && run.status === "running" && run.outputs == null) {
				// 模型会话结束但未提交成果：不等于完成，标记失败待重试。
				run.status = "failed";
				run.error = { code: "DEPENDENCY_UNAVAILABLE", message: "子智能体结束但未提交持久化成果", at: new Date().toISOString() };
				touchProgress(run, wp);
				bumpRevision(run);
				if (wp && wp.status === "running") { wp.status = "failed"; wp.error = { ...run.error }; bumpRevision(wp); }
				this.emitReviewEvent(raw, reviewId, "worker.finished", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "failed", error: run.error } });
			}
		});
		await this.reviewSchedule(projectId, reviewId);
	},

	async _reviewHandleError(projectId, reviewId, runId, error) {
		const code = error?.code ?? "DEPENDENCY_UNAVAILABLE";
		await this.reviewStore().mutate(projectId, raw => {
			const review = raw.reviews[reviewId];
			const run = raw.workerRuns[runId];
			if (!review || !run) return;
			const wp = raw.workPackages[run.workPackageId];
			if (review.runStatus === "cancelled") {
				if (run.status === "running") { run.status = "cancelled"; run.error = { code: "CANCELLED", message: error?.message ?? "已取消", at: new Date().toISOString() }; touchProgress(run, wp); bumpRevision(run); }
				if (wp && wp.status === "running") { wp.status = "cancelled"; bumpRevision(wp); }
				return;
			}
			if (["completed"].includes(review.runStatus)) return;
			if (run.status !== "running") return;
			if (code === "CANCELLED") {
				run.status = "cancelled";
				run.error = { code: "CANCELLED", message: error?.message ?? "已取消", at: new Date().toISOString() };
				touchProgress(run, wp);
				bumpRevision(run);
				if (wp && wp.status === "running" && latestRunOf(raw, wp.id)?.id === run.id) {
					wp.status = "cancelled";
					bumpRevision(wp);
				}
				return;
			}
			if (code === "TIMEOUT") {
				review.consecutiveTimeouts = (review.consecutiveTimeouts ?? 0) + 1;
				// 超时抢救：申请书阶段已有持久化成果（提交报告/入池文献）则派生部分报告，不归零。
				if (reviewStage(review) === "proposal" && wp && wp.status === "running") {
					const salvageStep = run.stepId ? raw.steps[run.stepId] : null;
					if (salvageProposalRun(raw, reviewId, run, wp, salvageStep)) {
						bumpRevision(review);
						this.emitReviewEvent(raw, reviewId, "worker.salvaged", { entityId: run.id, revision: run.revision, payload: { workPackageId: wp.id, reportId: run.outputs.reportId, partial: run.outputs.partial } });
						return;
					}
				}
				bumpRevision(review);
			}
			run.status = "failed";
			run.error = { code, message: error?.message ?? String(error), at: new Date().toISOString() };
			touchProgress(run, wp);
			bumpRevision(run);
			if (wp && wp.status === "running") {
				wp.status = "failed";
				wp.error = { ...run.error };
				if (wp.unit === "read" && !wp.readingGapId) {
					const gap = createReviewGap(projectId, { reviewId, type: "material_missing",
						description: wp.title + " 未提取到全文证据，禁止引用。" + run.error.message });
					gap.paperId = wp.paperId;
					gap.status = "unresolved";
					raw.gaps[gap.id] = gap;
					wp.readingGapId = gap.id;
				}
				bumpRevision(wp);
			}
			const step = run.stepId ? raw.steps[run.stepId] : null;
			if (step && step.status === "running") { step.status = "failed"; bumpRevision(step); }
			this.emitReviewEvent(raw, reviewId, "worker.finished", { entityId: run.id, revision: run.revision, payload: { workPackageId: run.workPackageId, status: "failed", error: run.error } });
		});
		await this.reviewSchedule(projectId, reviewId);
	},

	/** 共享模型总并发信号量（每课题）：阅读并发不乘以章节并发，FIFO 排队。 */
	async _reviewAcquireModelSlot(projectId, max) {
		if (!this._reviewModelLimiters) this._reviewModelLimiters = new Map();
		let limiter = this._reviewModelLimiters.get(projectId);
		if (!limiter) { limiter = { active: 0, max, queue: [] }; this._reviewModelLimiters.set(projectId, limiter); }
		limiter.max = Number.isFinite(max) && max > 0 ? max : DEFAULT_MAX_MODEL;
		const release = () => this._reviewReleaseModelSlot(projectId);
		if (limiter.active < limiter.max) { limiter.active += 1; return release; }
		return new Promise(resolve => { limiter.queue.push(() => { limiter.active += 1; resolve(release); }); });
	},

	_reviewReleaseModelSlot(projectId) {
		const limiter = this._reviewModelLimiters?.get(projectId);
		if (!limiter) return;
		limiter.active = Math.max(0, limiter.active - 1);
		const next = limiter.queue.shift();
		if (next) next();
	},

	/** 主智能体协调通知：best-effort followup，guarded，失败不影响调度；无事件/等待材料时绝不调用模型。 */
	_reviewNotifyMain(sessionId, message) {
		try {
			if (!sessionId || !message) return;
			const agents = this.ctx?.get?.("agents");
			const agent = agents?.get?.(sessionId);
			if (typeof agent?.followup !== "function") return;
			agent.followup(createUserMessage({ content: [{ type: "text", text: message }], source: { kind: "user" } }));
		} catch { /* best-effort：协调通知失败不影响调度与持久化 */ }
	}
};

function writingBrief(proposal, ids) {
	if (!proposal) return null;
	const { title, importance, significance, readership, sections } = proposal;
	return { title, importance, significance, readership, sections: sections?.filter(s => ids.has(s.sectionId)) };
}

function workerConventions(requirements, stage) {
	if (stage === "proposal") {
		return `共同约定：${styleGuideFor(requirements)}\n成果经 lab_review_* 工具提交到领域服务，不直接编辑共享文件。\n本阶段只生成综述申请书，不撰写章节正文、不需要全文 PDF：检索后必须实际阅读题录与摘要（lab_review_list_papers view=full 或 lab_review_get_context 的 papers[].excerpt），据此筛选有效文献（included/priority/excluded）并记录章节用途；摘要缺失时按标题与已有信息判断，不要等待或调用标注补齐。筛选由你完成，无需用户逐篇确认。完成后先 lab_review_save_direction_report 保存、lab_review_submit_direction_report 提交方向调研报告，再 lab_review_submit_work_package（status=succeeded）；绝不设置 waiting_material。\n检索式一律用英文学术术语（中文关键词先翻译再检索；系统会拒绝含中文的检索式）。\n检查点纪律：每完成一批检索或筛选，立即 lab_review_save_direction_report 保存当前报告草稿作为检查点；超时后系统从检查点抢救成果，不会归零，但攒到最后一次性提交会丢失未保存进展。\n停止规则：连续多个工作包超时或补检预算（轮次/墙钟/失败包）触顶时，系统会冻结补检并带缺口定稿；你只需如实报告实际读到的内容与缺口（写入 supplementQuestions），不要为凑数重复检索或捏造文献。`;
	}
	return `共同约定：${styleGuideFor(requirements)}\n成果经 lab_review_* 工具提交到领域服务，不直接编辑共享文件。\n正文提交前必须完成所引用论文的全文精读（通用精读报告完成或已提取当前版本全文级证据）；仅凭标题/摘要撰写正文会被系统拒绝。例外：用户已在待下载清单显式摘要降级（unavailable/skipped）的论文，可按摘要级证据引用，但必须如实标注证据级别，不得描述正文/方法/数据等仅全文可见的细节。\n写作配置：目标总字数 ${requirements?.targetLength?.value ?? "未指定"}，目标期刊 ${requirements?.targetJournal || "未指定"}，引用格式 ${requirements?.citationFormat || "numeric"}；语言计划见需求卡 languagePlan。\n申请书阶段已提交的方向调研报告随上下文 directionReports 提供（sectionIds 与本章交集），先复用其中的主题、进展与关键文献用途，再补充检索或全文证据，不重复已完成的方向调研。`;
}

function transitionMessage(transition) {
	if (transition === "reports_ready") return "各方向调研报告已齐备，主智能体开始跨方向汇总并生成综述申请书；进展与结果会持久化，可在综述工作台查看。";
	if (transition === "completed") return "分节撰写结束。请查看统稿和审校状态，确认全文版本后再导出。";
	if (transition === "waiting_material") return "文献综述部分工作等待人工上传全文，其余无可运行工作；请查看待下载清单并上传，材料就绪后任务自动唤醒。";
	if (transition === "failed") return "文献综述有工作包失败或受依赖阻塞，请查看实际原因并重试或调整计划。";
	return null;
}
