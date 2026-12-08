/**
 * 核磁进度的纯展示逻辑（可在 Node 单测，不 import React）。
 */

export const NMR_PROGRESS_URL = "/api/lab-nmr-progress";

export const NMR_PROGRESS_STATE_LABELS = Object.freeze({
	queued: "排队中",
	running: "执行中",
	waiting: "等待处理",
	succeeded: "已完成",
	failed: "失败",
	cancelled: "已取消"
});

const KIND_LABELS = Object.freeze({
	"nmr-task": "核磁分析",
	"nmr-simulation": "模拟谱",
	operation: "处理中"
});

export function progressStateLabel(state) {
	return NMR_PROGRESS_STATE_LABELS[state] ?? state;
}

export function progressKindLabel(entry) {
	return entry?.kind === "operation"
		? (entry.subtitle || KIND_LABELS.operation)
		: (KIND_LABELS[entry?.kind] ?? entry?.subtitle ?? "任务");
}

export function progressTone(entry) {
	if (entry?.liveness?.state === "stalled") return "warn";
	if (entry?.state === "failed") return "danger";
	if (entry?.state === "succeeded") return "ok";
	if (entry?.state === "cancelled") return "muted";
	if (entry?.state === "running") return "run";
	return "queued";
}

export function progressPercent(entry) {
	if (entry?.state === "succeeded") return 100;
	const value = Number(entry?.progress?.percent);
	if (entry?.progress?.mode !== "determinate" || !Number.isFinite(value)) return undefined;
	return Math.max(0, Math.min(100, value));
}

export function progressBarText(entry) {
	if (entry?.state === "succeeded") return "100%";
	if (entry?.state === "failed") return "已失败";
	if (entry?.state === "cancelled") return "已取消";
	const percent = progressPercent(entry);
	if (percent !== undefined) return `${percent}%`;
	const stage = entry?.stage;
	if (stage?.index !== undefined && stage?.total) return `阶段 ${stage.index + 1}/${stage.total}`;
	return "进行中";
}

export function progressStageLabel(entry) {
	return entry?.stage?.label || progressStateLabel(entry?.state);
}

export function canCancel(entry) {
	return Boolean(entry?.actions?.cancel && entry?.refs?.taskId && entry?.state !== "succeeded");
}

export function canRetry(entry) {
	return Boolean(entry?.actions?.retry && entry?.refs?.taskId);
}

export function progressSessionId(entry) {
	return entry?.session?.id;
}

export function visibleProgress(snapshot) {
	return (snapshot?.tasks ?? []).filter((entry) => entry.visible !== false);
}

export function activeProgressForTask(snapshot, taskId, kind) {
	return visibleProgress(snapshot).find((entry) => entry.refs?.taskId === taskId && (!kind || entry.kind === kind));
}

export function progressEntriesForTask(snapshot, taskId) {
	if (!taskId) return [];
	return visibleProgress(snapshot).filter((entry) => entry.refs?.taskId === taskId);
}

export function unassociatedProgressEntries(snapshot, taskIds = []) {
	const known = new Set(taskIds);
	return visibleProgress(snapshot).filter((entry) => {
		const id = entry.refs?.taskId;
		return !id || !known.has(id);
	});
}

export function nmrAttentionFor(snapshot, row) {
	const entries = progressEntriesForTask(snapshot, row?.id).filter((entry) =>
		entry.state === "failed" || entry.state === "waiting" || entry.liveness?.state === "stalled"
	);
	const hasRowError = Boolean(row?.error || row?.simulationJob?.status === "failed");
	if (!entries.length && !hasRowError) return null;
	const isDanger = hasRowError || entries.some((entry) => entry.state === "failed");
	const reasons = [
		...entries.map((entry) => `${progressKindLabel(entry)}：${entry.error?.message || progressStageLabel(entry)}`),
		...(row?.error ? [`核磁分析：${row.error}`] : []),
		...(row?.simulationJob?.status === "failed" && row.simulationJob.error ? [`模拟谱：${row.simulationJob.error}`] : [])
	];
	return {
		tone: isDanger ? "danger" : "warn",
		title: reasons.length ? `需要处理 — ${reasons.join("；")}` : "需要处理"
	};
}

/** 取消请求体：kind/jobId 用于只停止用户点中的进度条目。 */
export function cancelNmrRequest(entry, projectId, attempt) {
	return {
		projectId,
		taskId: entry?.refs?.taskId,
		attempt,
		kind: entry?.kind,
		jobId: entry?.refs?.jobId
	};
}

export function elapsedLabel(entry, now = Date.now()) {
	const start = Date.parse(entry?.startedAt ?? entry?.updatedAt ?? "");
	if (!Number.isFinite(start)) return "";
	const seconds = Math.max(0, Math.round((now - start) / 1000));
	if (seconds < 60) return `${seconds} 秒`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
	return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分`;
}
