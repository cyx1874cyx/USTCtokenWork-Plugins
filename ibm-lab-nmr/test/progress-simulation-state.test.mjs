import assert from "node:assert/strict";
import { test } from "node:test";
import { canTransitionSimulation } from "../lib/progress/simulation-state.js";

test("成功模拟必须允许 running → completed", () => {
	assert.equal(canTransitionSimulation("running", "completed"), true);
});

test("失败、取消与重试的状态迁移", () => {
	assert.equal(canTransitionSimulation("queued", "running"), true);
	assert.equal(canTransitionSimulation("failed", "running"), true);
	assert.equal(canTransitionSimulation("running", "failed"), true);
	assert.equal(canTransitionSimulation("queued", "cancelled"), true);
	assert.equal(canTransitionSimulation("running", "cancelled"), true);
	assert.equal(canTransitionSimulation("cancelled", "cancelled"), true);
});

test("非法迁移被拒绝", () => {
	assert.equal(canTransitionSimulation("completed", "running"), false);
	assert.equal(canTransitionSimulation("queued", "completed"), false);
	assert.equal(canTransitionSimulation("failed", "completed"), false);
	assert.equal(canTransitionSimulation("cancelled", "completed"), false);
	assert.equal(canTransitionSimulation("completed", "failed"), false);
});
