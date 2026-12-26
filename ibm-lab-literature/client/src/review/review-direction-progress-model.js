/**
 * 综述分方向调研进度模型：从工作包持久化 progress/status 派生前端可读视图。
 * 纯函数，无 React 依赖，便于单测；卡死阈值与后端 DIRECTION_STALL_MS 保持一致。
 */
export const DIRECTION_STALL_MS = 240000;

const STATUS_LABELS = Object.freeze({
	pending: "待启动",
	ready: "排队中",
	running: "调研中",
	waiting_material: "等待全文",
	blocked: "受阻",
	succeeded: "已完成",
	failed: "失败",
	paused: "已暂停",
	cancelled: "已取消",
	stale: "待更新"
});

const STAGE_LABELS = Object.freeze({
	starting: "准备中",
	queued: "排队中",
	searching: "检索中",
	reading: "阅读筛选",
	filtering: "筛选记录",
	reporting: "整理报告",
	submitted: "已提交",
	paused: "已暂停",
	failed: "失败",
	cancelled: "已取消"
});

export function formatDirectionDuration(ms) {
	const value = Math.max(0, Number(ms) || 0);
	if (value < 1000) return "0 秒";
	const seconds = Math.floor(value / 1000);
	if (seconds < 60) return `${seconds} 秒`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes} 分 ${seconds % 60} 秒`;
	const hours = Math.floor(minutes / 60);
	return `${hours} 小时 ${minutes % 60} 分`;
}

export function directionProgressView(wp, { now = Date.now(), stalledMs = DIRECTION_STALL_MS } = {}) {
	const progress = wp?.progress && typeof wp.progress === "object" ? wp.progress : {};
	const status = wp?.status ?? "pending";
	const running = status === "running";
	const stage = progress.stage ?? (status === "succeeded" ? "submitted" : status);
	const lastProgressAt = progress.lastProgressAt ?? wp?.lastProgressAt ?? progress.updatedAt ?? null;
	const lastMs = lastProgressAt ? Date.parse(lastProgressAt) : NaN;
	const lastProgressAgoMs = Number.isFinite(lastMs) ? Math.max(0, now - lastMs) : null;
	const stalled = running && stage !== "queued" && lastProgressAgoMs != null && lastProgressAgoMs > stalledMs;
	const startedAt = stage === "queued" ? null : progress.startedAt ?? wp?.createdAt ?? null;
	const startedMs = startedAt ? Date.parse(startedAt) : NaN;
	const ended = ["succeeded", "failed", "blocked", "paused", "cancelled"].includes(status);
	const elapsedMs = Number.isFinite(startedMs) ? Math.max(0, (ended && lastMs ? Math.min(now, lastMs) : now) - startedMs) : null;
	const search = progress.search ?? {};
	const searches = Number(progress.searches ?? search.total ?? 0) || 0;
	const papers = Math.max(Number(progress.papers ?? 0) || 0, Number(progress.linkedPapers ?? 0) || 0, Number(progress.reportPaperCount ?? 0) || 0);
	const reportSubmitted = progress.reportStatus === "submitted" || stage === "submitted" || (status === "succeeded" && progress.reportStatus !== "draft");
	const reportDraft = !reportSubmitted && progress.reportStatus === "draft";
	const errorMessage = progress.error?.message ?? progress.error ?? wp?.error?.message ?? "";
	let label = progress.label ?? "";
	if (!label) {
		if (status === "failed" || status === "blocked") label = errorMessage || "执行失败";
		else if (status === "running") label = "正在启动方向子智能体";
		else label = STATUS_LABELS[status] ?? status;
	}
	return {
		status,
		stage,
		statusLabel: stage === "queued" ? "排队中" : STATUS_LABELS[status] ?? status,
		stageLabel: STAGE_LABELS[stage] ?? stage,
		label,
		activity: progress.activity ?? "",
		detail: progress.detail ?? "",
		query: progress.query ?? search.query ?? "",
		lastTool: progress.lastTool ?? null,
		lastToolFailed: progress.lastToolFailed === true,
		stalled,
		elapsedMs,
		lastProgressAt,
		lastProgressAgoMs,
		searches,
		searchRunning: (progress.search?.status ?? null) === "running",
		searchFailed: Number(search.failed ?? 0) > 0,
		papers,
		linkedPapers: Number(progress.linkedPapers ?? 0) || 0,
		reportSubmitted,
		reportDraft,
		reportStatus: progress.reportStatus ?? (reportSubmitted ? "submitted" : reportDraft ? "draft" : null),
		attempt: progress.attempt ?? null,
		groupKey: progress.groupKey ?? wp?.directionGroup ?? null,
		errorMessage,
		canForceRetry: running,
		canRetry: status === "failed"
	};
}

export function summarizeDirections(packages, options = {}) {
	const views = (packages ?? []).filter(row => row && !row.deleted).map(row => ({ row, view: directionProgressView(row, options) }));
	const counts = { total: views.length, running: 0, queued: 0, succeeded: 0, failed: 0, paused: 0, cancelled: 0, blocked: 0, stalled: 0, submittedReports: 0, searches: 0, papers: 0 };
	for (const { view } of views) {
		if (view.status in counts) counts[view.status] += 1;
		if (view.stalled) counts.stalled += 1;
		if (view.reportSubmitted) counts.submittedReports += 1;
		counts.searches += view.searches;
		counts.papers += view.papers;
	}
	counts.active = counts.running + counts.queued;
	return { views, counts };
}
