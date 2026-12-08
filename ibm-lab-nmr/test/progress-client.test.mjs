import assert from "node:assert/strict";
import { test } from "node:test";
import {
	NMR_PROGRESS_URL,
	activeProgressForTask,
	cancelNmrRequest,
	canCancel,
	canRetry,
	elapsedLabel,
	nmrAttentionFor,
	progressBarText,
	progressEntriesForTask,
	progressKindLabel,
	progressPercent,
	progressSessionId,
	progressStageLabel,
	progressStateLabel,
	progressTone,
	unassociatedProgressEntries,
	visibleProgress
} from "../client/src/progress/state.js";
import { nmrProgressCss } from "../client/src/progress/nmr-progress.css.js";

const entry = (patch = {}) => ({
	id: "nmr-task:task-1",
	kind: "nmr-task",
	state: "running",
	stage: { key: "process", label: "基线/相位校正与峰位识别", index: 0, total: 2 },
	progress: { mode: "determinate", percent: 50 },
	startedAt: "2026-12-05T12:00:00.000Z",
	updatedAt: "2026-12-05T12:00:10.000Z",
	liveness: { state: "active" },
	session: { id: "sess-1" },
	refs: { taskId: "task-1" },
	actions: { cancel: true, retry: false, openSession: true },
	visible: true,
	...patch
});

test("进度常量与展示映射", () => {
	assert.equal(NMR_PROGRESS_URL, "/api/lab-nmr-progress");
	assert.equal(progressStateLabel("running"), "执行中");
	assert.equal(progressKindLabel(entry()), "核磁分析");
	assert.equal(progressKindLabel({ kind: "operation", subtitle: "导入" }), "导入");
	assert.equal(progressTone(entry()), "run");
	assert.equal(progressTone(entry({ state: "failed" })), "danger");
	assert.equal(progressTone(entry({ liveness: { state: "stalled" } })), "warn");
	assert.equal(progressStageLabel(entry()), "基线/相位校正与峰位识别");
});

test("百分比与阶段文案", () => {
	assert.equal(progressPercent(entry()), 50);
	assert.equal(progressBarText(entry()), "50%");
	assert.equal(progressPercent(entry({ progress: { mode: "indeterminate" } })), undefined);
	assert.equal(progressBarText(entry({ progress: { mode: "indeterminate" } })), "阶段 1/2");
	assert.equal(elapsedLabel(entry(), Date.parse("2026-12-05T12:01:05.000Z")), "1 分 5 秒");
});

test("取消/重试与服务入口按任务与状态开放", () => {
	assert.equal(canCancel(entry()), true);
	assert.equal(canCancel(entry({ actions: { cancel: false } })), false);
	assert.equal(canCancel(entry({ refs: {} })), false);
	assert.equal(canRetry(entry({ state: "failed", actions: { cancel: false, retry: true } })), true);
	assert.equal(canRetry(entry()), false);
	assert.equal(progressSessionId(entry()), "sess-1");
});

test("取消请求体携带条目类型与 jobId", () => {
	assert.deepEqual(cancelNmrRequest(entry(), "proj-1", 2), {
		projectId: "proj-1",
		taskId: "task-1",
		attempt: 2,
		kind: "nmr-task",
		jobId: undefined
	});
	const simulation = entry({ kind: "nmr-simulation", refs: { taskId: "task-1", jobId: "job-1" } });
	assert.equal(cancelNmrRequest(simulation, "proj-1", 2).kind, "nmr-simulation");
	assert.equal(cancelNmrRequest(simulation, "proj-1", 2).jobId, "job-1");
});

test("可见列表与按任务查找", () => {
	const snapshot = { tasks: [entry(), entry({ id: "nmr-simulation:x", kind: "nmr-simulation", refs: { taskId: "task-1" }, visible: false })] };
	assert.equal(visibleProgress(snapshot).length, 1);
	assert.equal(activeProgressForTask(snapshot, "task-1").kind, "nmr-task");
	assert.equal(activeProgressForTask(snapshot, "task-1", "nmr-simulation"), undefined);
	assert.equal(progressEntriesForTask(snapshot, "task-1").length, 1);
	assert.equal(unassociatedProgressEntries(snapshot, ["task-1"]).length, 0);
	assert.equal(unassociatedProgressEntries(snapshot, []).length, 1);
});

test("nmrAttentionFor 识别失败/卡住条目，且进度样式不再误用 --ib-soft 做背景", () => {
	const okSnapshot = { tasks: [entry({ state: "running", liveness: { state: "active" } })] };
	assert.equal(nmrAttentionFor(okSnapshot, { id: "task-1" }), null);

	const stalledSnapshot = { tasks: [entry({ state: "running", liveness: { state: "stalled" } })] };
	assert.equal(nmrAttentionFor(stalledSnapshot, { id: "task-1" })?.tone, "warn");

	const failedSnapshot = { tasks: [entry({ state: "failed", error: { message: "Mnova 报错" } })] };
	assert.equal(nmrAttentionFor(failedSnapshot, { id: "task-1" })?.tone, "danger");

	assert.equal(nmrProgressCss.includes("var(--ib-soft"), false);
	assert.match(nmrProgressCss, /\[data-variant=detail\]/);
});

test("终态任务进度不再显示进行中或无限加载动画", () => {
	const done = entry({ state: "succeeded", progress: { mode: "indeterminate" }, stage: { label: "分析完成" } });
	assert.equal(progressPercent(done), 100);
	assert.equal(progressBarText(done), "100%");

	const failed = entry({ state: "failed", progress: { mode: "indeterminate" } });
	assert.equal(progressPercent(failed), undefined);
	assert.equal(progressBarText(failed), "已失败");

	const cancelled = entry({ state: "cancelled", progress: { mode: "indeterminate" } });
	assert.equal(progressBarText(cancelled), "已取消");
});
