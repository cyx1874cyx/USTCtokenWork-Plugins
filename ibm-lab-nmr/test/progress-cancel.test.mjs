import assert from "node:assert/strict";
import { test } from "node:test";
import { nmrCancelPlan } from "../lib/progress/cancel.js";

test("没有活动任务/模拟时取消是空操作", () => {
	const plan = nmrCancelPlan({ status: "completed", attempt: 3 });
	assert.equal(plan.active, false);
	assert.deepEqual(plan.patch, {});
});

test("任务取消回到 draft、递增 attempt 并保留会话", () => {
	const plan = nmrCancelPlan({ status: "running", attempt: 2, sessionId: "sess-1", simulationJob: { status: "completed" } }, "2026-12-05T12:00:00.000Z");
	assert.equal(plan.active, true);
	assert.equal(plan.taskActive, true);
	assert.equal(plan.patch.status, "draft");
	assert.equal(plan.patch.attempt, 3);
	assert.equal(plan.patch.sessionId, undefined);
	assert.equal(plan.patch.conversationSessionId, "sess-1");
	assert.ok(plan.kinds.includes("process"));
	assert.ok(!plan.kinds.includes("simulation"));
});

test("模拟取消只标记 simulationJob，不影响已完成的分析", () => {
	const plan = nmrCancelPlan({
		status: "completed",
		attempt: 1,
		simulationJob: { id: "job-1", status: "running", attempt: 2, parameters: {} }
	}, "2026-12-05T12:00:00.000Z");
	assert.equal(plan.active, true);
	assert.equal(plan.taskActive, false);
	assert.equal(plan.simulationActive, true);
	assert.equal(plan.patch.status, undefined);
	assert.equal(plan.patch.simulationJob.status, "cancelled");
	assert.equal(plan.patch.simulationJob.attempt, 2);
	assert.deepEqual(plan.kinds, ["simulation"]);
});

test("只取消模拟谱时不重置分析，也不改变 attempt", () => {
	const row = {
		status: "running",
		attempt: 3,
		sessionId: "sess-3",
		simulationJob: { id: "job-3", status: "running", attempt: 1, parameters: {} }
	};
	const plan = nmrCancelPlan(row, "2026-12-05T12:00:00.000Z", { scope: "nmr-simulation", jobId: "job-3" });
	assert.equal(plan.active, true);
	assert.equal(plan.taskActive, false);
	assert.equal(plan.simulationActive, true);
	assert.equal(plan.patch.status, undefined);
	assert.equal(plan.patch.attempt, undefined);
	assert.equal(plan.patch.simulationJob.status, "cancelled");
	assert.deepEqual(plan.kinds, ["simulation"]);
});

test("只取消分析时保留模拟谱继续运行", () => {
	const row = {
		status: "running",
		attempt: 3,
		simulationJob: { id: "job-3", status: "running", attempt: 1, parameters: {} }
	};
	const plan = nmrCancelPlan(row, "2026-12-05T12:00:00.000Z", { scope: "nmr-task" });
	assert.equal(plan.taskActive, true);
	assert.equal(plan.simulationActive, false);
	assert.equal(plan.patch.status, "draft");
	assert.equal(plan.patch.attempt, 4);
	assert.equal(plan.patch.simulationJob, undefined);
	assert.ok(!plan.kinds.includes("simulation"));
});

test("未知取消范围不降级为同时取消", () => {
	const plan = nmrCancelPlan({ status: "running", attempt: 1, simulationJob: { id: "job-1", status: "running", parameters: {} } }, undefined, { scope: "everything" });
	assert.equal(plan.active, false);
	assert.equal(plan.invalid, true);
});

test("模拟 jobId 不匹配时拒绝取消", () => {
	const plan = nmrCancelPlan({
		status: "completed",
		attempt: 1,
		simulationJob: { id: "job-new", status: "running", attempt: 1, parameters: {} }
	}, undefined, { scope: "nmr-simulation", jobId: "job-old" });
	assert.equal(plan.active, false);
	assert.equal(plan.stale, true);
});

test("任务与模拟同时运行时都取消，attempt 只增加一次", () => {
	const plan = nmrCancelPlan({
		status: "running",
		attempt: 4,
		sessionId: "sess-2",
		simulationJob: { id: "job-1", status: "queued", attempt: 1, parameters: {} }
	});
	assert.equal(plan.patch.status, "draft");
	assert.equal(plan.patch.attempt, 5);
	assert.equal(plan.patch.simulationJob.status, "cancelled");
	assert.ok(plan.kinds.includes("process"));
	assert.ok(plan.kinds.includes("simulation"));
});
