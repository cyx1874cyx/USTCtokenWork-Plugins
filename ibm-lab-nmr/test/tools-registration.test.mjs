import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { registerNmrTools } from "../lib/register-tools.js";
import { PLANNED_TOOL_NAMES } from "../lib/tools.js";

test("registerNmrTools 在 dsh-tools 0.2.x 的参数 schema 下注册 12 个工具", () => {
	const registered = [];
	const ctx = {
		tools: {
			register(tool) {
				registered.push(tool);
				return () => {};
			}
		}
	};
	registerNmrTools(ctx);

	assert.equal(registered.length, PLANNED_TOOL_NAMES.length);
	assert.deepEqual(
		new Set(registered.map((tool) => tool.name)),
		new Set(PLANNED_TOOL_NAMES)
	);
});

test("register-tools 的入参 DSL 不再使用对象级 required 数组", () => {
	const source = readFileSync(new URL("../lib/register-tools.js", import.meta.url), "utf8");
	assert.doesNotMatch(source, /required\s*:\s*\[/);
	assert.match(source, /peaks:\s*\{\s*type:\s*"array",\s*required:\s*true/);
	assert.match(source, /shiftPpm:\s*\{\s*type:\s*"number",\s*required:\s*true\s*\}/);
});
