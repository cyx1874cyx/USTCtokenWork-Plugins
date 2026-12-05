import assert from "node:assert/strict";
import { test } from "node:test";
import { taskSchema } from "../src/task-schema.js";

test("模拟任务 schema 允许 cancelled 并保留重试历史", () => {
	const row = taskSchema.parse({
		id: "task-1",
		projectId: "proj-1",
		kind: "nmr",
		title: "乙醇",
		date: "2026-12-05",
		inputPath: "fid",
		structurePath: "ethanol.mol",
		instructions: "分析",
		status: "completed",
		attempt: 1,
		createdAt: "2026-12-05T12:00:00.000Z",
		updatedAt: "2026-12-05T12:00:00.000Z",
		simulationJob: {
			id: "job-1",
			status: "cancelled",
			attempt: 2,
			parameters: { nucleus: "1H" },
			history: [{ attempt: 1, error: "已取消", retriedAt: "2026-12-05T12:00:00.000Z" }]
		}
	});
	assert.equal(row.simulationJob.status, "cancelled");
	assert.equal(row.simulationJob.attempt, 2);
	assert.equal(row.simulationJob.history.length, 1);
});
