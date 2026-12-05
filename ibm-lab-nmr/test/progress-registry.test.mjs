import assert from "node:assert/strict";
import { test } from "node:test";
import { NmrProgressRegistry } from "../lib/progress/registry.js";

function registryAt(clock) {
	let id = 0;
	return new NmrProgressRegistry({
		now: () => (typeof clock === "function" ? clock() : clock),
		idFactory: () => `op-${++id}`,
		epoch: "epoch"
	});
}

test("操作开始、阶段推进、成功与 revision/事件", () => {
	const now = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(now);
	const operation = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "import", title: "导入" });
	assert.equal(operation.id, "op-1");
	assert.equal(registry.revision("proj-1"), "epoch:1");
	assert.equal(registry.advance("proj-1", operation.id, "materialize").stageKey, "materialize");
	assert.equal(registry.revision("proj-1"), "epoch:2");
	registry.succeed("proj-1", operation.id);
	assert.equal(registry.get("proj-1", operation.id).state, "succeeded");
	const { events, latestSequence } = registry.eventsAfter("proj-1", 1);
	assert.deepEqual(events.map((event) => event.type), ["operation.stage", "operation.succeeded"]);
	assert.equal(latestSequence, 3);
});

test("取消会 abort 子进程信号，且终态不会被成功覆盖", () => {
	const now = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(now);
	const operation = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "simulation", title: "模拟" });
	const signal = registry.signalFor("proj-1", operation.id);
	assert.equal(signal.aborted, false);
	registry.cancel("proj-1", operation.id, "用户已停止模拟谱");
	assert.equal(signal.aborted, true);
	assert.equal(registry.get("proj-1", operation.id).state, "cancelled");
	registry.succeed("proj-1", operation.id);
	assert.equal(registry.get("proj-1", operation.id).state, "cancelled");
});

test("按任务与类型取消只影响匹配操作", () => {
	const now = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(now);
	const taskOp = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "process", title: "处理" });
	const simOp = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "simulation", title: "模拟" });
	const other = registry.begin({ projectId: "proj-1", taskId: "task-2", kind: "process", title: "其他" });
	const cancelled = registry.cancelTask("proj-1", { taskId: "task-1", kinds: ["simulation"], reason: "停止模拟" });
	assert.deepEqual(cancelled, [simOp.id]);
	assert.equal(registry.get("proj-1", simOp.id).state, "cancelled");
	assert.equal(registry.get("proj-1", taskOp.id).state, "running");
	assert.equal(registry.get("proj-1", other.id).state, "running");
});

test("activeOnly 不把已结束的操作当成任务当前阶段", () => {
	const now = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(now);
	const operation = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "import", title: "导入" });
	registry.succeed("proj-1", operation.id);
	assert.equal(registry.activeFor("proj-1", "task-1", ["import"]).id, operation.id);
	assert.equal(registry.activeFor("proj-1", "task-1", ["import"], { activeOnly: true }), undefined);
});

test("会话关联用于把无 taskId 的 Mnova 工具挂回任务", () => {
	const now = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(now);
	registry.associateSession("proj-1", "sess-1", "task-1");
	assert.equal(registry.taskForSession("proj-1", "sess-1"), "task-1");
	assert.equal(registry.taskForSession("proj-1", "sess-2"), undefined);
	registry.associateSession("proj-2", "sess-1", "task-2");
	assert.equal(registry.taskForSession("proj-1", "sess-1"), "task-1");
});

test("过期的终态操作会被清理，活动操作保留", () => {
	let clock = Date.parse("2026-12-05T12:00:00.000Z");
	const registry = registryAt(() => clock);
	const finished = registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "import", title: "导入" });
	registry.succeed("proj-1", finished.id);
	const active = registry.begin({ projectId: "proj-1", taskId: "task-2", kind: "process", title: "处理" });
	clock += 11 * 60 * 1000;
	const entries = registry.list("proj-1");
	assert.deepEqual(entries.map((entry) => entry.refs.operationId), [active.id]);
	assert.equal(registry.get("proj-1", finished.id), undefined);
});
