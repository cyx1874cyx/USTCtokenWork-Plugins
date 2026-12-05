import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MNOVA_JOB_SCRIPT, runMnovaJob } from "../lib/mnova-job.js";
import { SYNTHETIC_FID_SCRIPT } from "../lib/nmr-synthetic-fid.js";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

test("Mnova 调度脚本路径位于本包 scripts/runtime", () => {
	assert.equal(MNOVA_JOB_SCRIPT, join(packageRoot, "scripts", "runtime", "mnova_job.py"));
	assert.ok(existsSync(MNOVA_JOB_SCRIPT));
});

test("模拟 FID 脚本路径位于本包 vendor（物化后存在）", () => {
	assert.equal(
		SYNTHETIC_FID_SCRIPT,
		join(packageRoot, "vendor", "mnova-mcp", "skill", "nmr-analyze-simulate", "scripts", "simulate_1d.py")
	);
	if (existsSync(join(packageRoot, "vendor", "mnova-mcp"))) assert.ok(existsSync(SYNTHETIC_FID_SCRIPT));
});

test("runMnovaJob 支持解释器数组与 JSON 结果", async () => {
	const child = new EventEmitter();
	child.stdout = new EventEmitter();
	child.stderr = new EventEmitter();
	let captured;
	const pending = runMnovaJob(
		{ command: ["py", "-3.11"], cwd: ".", env: { A: "1" } },
		"mnova_status",
		{},
		{ spawnImpl: (command, argv, options) => { captured = { command, argv, options }; return child; } }
	);
	assert.equal(captured.command, "py");
	assert.deepEqual(captured.argv.slice(0, 3), ["-3.11", "-I", MNOVA_JOB_SCRIPT]);
	assert.deepEqual(captured.argv.slice(3), ["mnova_status", "{}"]);
	assert.equal(captured.options.env.A, "1");
	child.stdout.emit("data", JSON.stringify({ ok: true, result: { mnova_version: "15.0.0" } }));
	child.emit("close", 0);
	assert.deepEqual(await pending, { mnova_version: "15.0.0" });
});
