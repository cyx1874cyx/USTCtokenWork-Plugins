import assert from "node:assert/strict";
import { test } from "node:test";
import {
	NMR_PROGRESS_PATH,
	advanceOperation,
	createOperation,
	deriveLiveness,
	operationEntry,
	simulationEntry,
	stagePlan,
	settleOperation,
	sortProgress,
	taskEntry
} from "../lib/progress/model.js";

const now = Date.parse("2026-12-05T12:00:00.000Z");
const at = (seconds) => new Date(now + seconds * 1000).toISOString();

test("进度路由与阶段计划稳定", () => {
	assert.equal(NMR_PROGRESS_PATH, "/api/lab-nmr-progress");
	const simulation = stagePlan("simulation");
	assert.deepEqual(simulation.map((stage) => stage.key), ["structure", "synthetic-fid", "prepare", "annotate", "register"]);
	const copy = stagePlan("simulation");
	copy[0].label = "changed";
	assert.equal(simulation[0].label, "解析结构");
});

test("操作阶段推进与成功收口", () => {
	let operation = createOperation({
		id: "op-1",
		projectId: "proj-1",
		taskId: "task-1",
		kind: "import",
		title: "导入",
		startedAt: at(0)
	});
	assert.equal(operation.state, "running");
	assert.equal(operation.stages[0].state, "running");
	operation = advanceOperation(operation, "materialize", at(2));
	assert.equal(operation.stages[0].state, "succeeded");
	assert.equal(operation.stages[1].state, "running");
	operation = settleOperation(operation, "succeeded", { at: at(3) });
	assert.equal(operation.state, "succeeded");
	assert.ok(operation.stages.every((stage) => stage.state === "succeeded"));
	const entry = operationEntry(operation, now + 4000);
	assert.equal(entry.progress.percent, 100);
	assert.equal(entry.stage.key, "metadata");
	assert.equal(entry.actions.cancel, false);
});

test("任务投影合并当前 Mnova 阶段并可取消", () => {
	const operation = advanceOperation(createOperation({
		id: "op-2",
		projectId: "proj-1",
		taskId: "task-1",
		kind: "process",
		title: "Mnova 一维处理",
		startedAt: at(0)
	}), "baseline-phase", at(1));
	const entry = taskEntry({
		id: "task-1",
		projectId: "proj-1",
		title: "乙醇",
		status: "running",
		attempt: 2,
		updatedAt: at(1)
	}, operation, now + 2000);
	assert.equal(entry.state, "running");
	assert.equal(entry.stage.label, "基线/相位校正与峰位识别");
	assert.equal(entry.attempt, 2);
	assert.equal(entry.actions.cancel, true);
	assert.equal(entry.actions.retry, false);
});

test("失败任务可重试，模拟取消也允许重试", () => {
	const failed = taskEntry({
		id: "task-2",
		projectId: "proj-1",
		title: "失败任务",
		status: "failed",
		error: "Mnova 失败",
		attempt: 1,
		updatedAt: at(0)
	}, undefined, now + 1000);
	assert.equal(failed.state, "failed");
	assert.equal(failed.actions.retry, true);
	assert.match(failed.error.message, /Mnova/);
	const cancelled = simulationEntry({
		id: "task-3",
		projectId: "proj-1",
		title: "模拟",
		status: "completed",
		updatedAt: at(0),
		simulationJob: { id: "job-3", status: "cancelled", attempt: 2, parameters: {} }
	}, undefined, now + 1000);
	assert.equal(cancelled.state, "cancelled");
	assert.equal(cancelled.actions.retry, true);
	assert.equal(cancelled.actions.cancel, false);
});

test("终态任务按可见窗口过滤，活动任务始终可见", () => {
	const completed = taskEntry({
		id: "old",
		projectId: "proj-1",
		title: "旧任务",
		status: "completed",
		updatedAt: at(0)
	}, undefined, now + 11 * 60 * 1000);
	assert.equal(completed.visible, false);
	const running = taskEntry({
		id: "active",
		projectId: "proj-1",
		title: "运行中",
		status: "running",
		updatedAt: at(0)
	}, undefined, now + 11 * 60 * 1000);
	assert.equal(running.visible, true);
	const sorted = sortProgress([running, completed].filter(Boolean));
	assert.equal(sorted[0].id, "nmr-task:active");
});

test("心跳超过阈值标记 stalled，但不改成 failed", () => {
	assert.equal(deriveLiveness({ state: "running", updatedAt: at(0), now: now + 10_000 }).state, "active");
	assert.equal(deriveLiveness({ state: "running", updatedAt: at(0), now: now + 60_000 }).state, "stalled");
	assert.equal(deriveLiveness({ state: "failed", updatedAt: at(0), now: now + 60_000 }).state, "unknown");
});
