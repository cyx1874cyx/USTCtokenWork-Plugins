import assert from "node:assert/strict";
import { test } from "node:test";
import {
	TASK_STATES,
	createTaskProgress,
	deriveLiveness,
	isProgressVisible,
	normalizeTaskState,
	stampTaskProgress
} from "../lib/progress/model.js";

test("normalizeTaskState maps legacy status to six states", () => {
	assert.deepEqual(TASK_STATES, ["queued", "running", "waiting", "succeeded", "failed", "cancelled"]);
	assert.equal(normalizeTaskState("under-review"), "waiting");
	assert.equal(normalizeTaskState("waiting_material"), "waiting");
	assert.equal(normalizeTaskState("completed"), "succeeded");
	assert.equal(normalizeTaskState("rejected"), "failed");
	assert.equal(normalizeTaskState("uploading"), "running");
	assert.equal(normalizeTaskState("mystery-status", "queued"), "queued");
	assert.equal(normalizeTaskState(undefined, "running"), "running");
});

test("deriveLiveness turns silence into stalled without failing the task", () => {
	const now = Date.now();
	const active = deriveLiveness({
		state: "running",
		heartbeatAt: new Date(now - 2_000).toISOString(),
		lastProgressAt: new Date(now - 3_000).toISOString(),
		now,
		profile: { staleAfterMs: 20_000, stallAfterMs: 30_000 }
	});
	assert.equal(active.state, "active");

	const stalled = deriveLiveness({
		state: "running",
		heartbeatAt: new Date(now - 60_000).toISOString(),
		lastProgressAt: new Date(now - 60_000).toISOString(),
		now,
		profile: { staleAfterMs: 20_000, stallAfterMs: 30_000 }
	});
	assert.equal(stalled.state, "stalled");
	assert.ok(stalled.ageMs >= 59_000);

	const task = createTaskProgress({
		id: "translation:1",
		kind: "translation",
		projectId: "p1",
		state: "running",
		heartbeatAt: new Date(now - 10 * 60_000).toISOString(),
		updatedAt: new Date(now - 10 * 60_000).toISOString()
	}, now);
	assert.equal(task.state, "running", "心跳超时只标 stalled，不改 state");
	assert.equal(task.liveness.state, "stalled");
});

test("waiting and terminal tasks have unknown liveness", () => {
	const now = Date.now();
	for (const state of ["waiting", "succeeded", "failed", "cancelled"]) {
		assert.equal(deriveLiveness({ state, heartbeatAt: new Date(0).toISOString(), now }).state, "unknown");
	}
});

test("createTaskProgress fills stable fields and terminal timestamps", () => {
	const now = Date.parse("2026-12-05T00:00:00.000Z");
	const task = createTaskProgress({
		id: "report:1",
		kind: "reading-report",
		projectId: "project-1",
		state: "under-review",
		title: "A paper",
		stage: { key: "check", label: "自查中" },
		waiting: { reason: "human-review", message: "等待人工确认" },
		session: { id: "s1", role: "main" },
		actions: { openSession: true, retry: true },
		updatedAt: "2026-12-04T23:59:00.000Z"
	}, now);
	assert.equal(task.state, "waiting");
	assert.equal(task.stage.label, "自查中");
	assert.equal(task.waiting.reason, "human-review");
	assert.equal(task.actions.openSession, true);
	assert.equal(task.actions.cancel, false);
	assert.equal(task.finishedAt, undefined);
	assert.equal(task.schemaVersion, 1);

	const failed = createTaskProgress({ id: "x", kind: "search", projectId: "p", state: "failed", updatedAt: "2026-12-04T00:00:00.000Z" }, now);
	assert.equal(failed.state, "failed");
	assert.equal(failed.finishedAt, "2026-12-04T00:00:00.000Z");
});

test("stampTaskProgress keeps a running task's start time and records progress/heartbeat", () => {
	const row = {};
	stampTaskProgress(row, { state: "running", stage: { label: "开始" } }, "2026-12-05T00:00:00.000Z");
	assert.equal(row.taskProgress.startedAt, "2026-12-05T00:00:00.000Z");

	stampTaskProgress(row, { state: "running", stage: { label: "继续" } }, "2026-12-05T00:00:05.000Z");
	assert.equal(row.taskProgress.startedAt, "2026-12-05T00:00:00.000Z");
	assert.equal(row.taskProgress.lastProgressAt, "2026-12-05T00:00:05.000Z");
	assert.equal(row.taskProgress.heartbeatAt, "2026-12-05T00:00:05.000Z");

	stampTaskProgress(row, { state: "running", heartbeat: true, lastProgress: false }, "2026-12-05T00:00:10.000Z");
	assert.equal(row.taskProgress.lastProgressAt, "2026-12-05T00:00:05.000Z");
	assert.equal(row.taskProgress.heartbeatAt, "2026-12-05T00:00:10.000Z");

	stampTaskProgress(row, { state: "failed", error: { message: "boom" } }, "2026-12-05T00:00:20.000Z");
	assert.equal(row.taskProgress.finishedAt, "2026-12-05T00:00:20.000Z");
	assert.equal(row.taskProgress.error.message, "boom");

	stampTaskProgress(row, { state: "running" }, "2026-12-05T00:00:30.000Z");
	assert.equal(row.taskProgress.finishedAt, undefined, "重试后清空旧终态时间");
	assert.equal(row.taskProgress.error, undefined, "重试后清空旧错误");
});

test("isProgressVisible keeps active tasks and recent terminal tasks", () => {
	const now = Date.now();
	const running = createTaskProgress({ id: "r", kind: "capture", projectId: "p", state: "running", updatedAt: new Date(now).toISOString() }, now);
	assert.equal(isProgressVisible(running, now), true);

	const oldSuccess = createTaskProgress({ id: "s", kind: "capture", projectId: "p", state: "succeeded", startedAt: new Date(now - 60_000).toISOString(), finishedAt: new Date(now - 30 * 60_000).toISOString(), updatedAt: new Date(now - 30 * 60_000).toISOString() }, now);
	assert.equal(isProgressVisible(oldSuccess, now), false);

	const recentFailure = createTaskProgress({ id: "f", kind: "capture", projectId: "p", state: "failed", finishedAt: new Date(now - 60_000).toISOString(), updatedAt: new Date(now - 60_000).toISOString() }, now);
	assert.equal(isProgressVisible(recentFailure, now), true);
});
