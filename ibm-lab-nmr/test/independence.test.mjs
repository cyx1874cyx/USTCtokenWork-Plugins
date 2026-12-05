import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as entry from "../lib/index.js";
import * as tools from "../lib/tools.js";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

test("入口可在没有 DSH 宿主/母包运行时的环境中导入", () => {
	assert.equal(typeof entry.default, "function");
	assert.equal(typeof entry.apply, "function");
	assert.equal(entry.PLUGIN_VERSION, "0.1.0");
	assert.equal(entry.SERVICE_NAME, "labNmrTasks");
	const plugin = new entry.default(undefined, {});
	assert.deepEqual(plugin.info(), { id: "nmr", name: "@ibm-lab/nmr", version: "0.1.0" });
});

test("tools 入口保留 tools 注入并可独立导入", () => {
	assert.equal(tools.name, "lab-nmr-tools");
	assert.deepEqual([...tools.inject], ["tools"]);
	assert.equal(typeof tools.apply, "function");
	assert.ok(tools.PLANNED_TOOL_NAMES.includes("lab_nmr_simulation_structure"));
	assert.ok(tools.PLANNED_TOOL_NAMES.includes("lab_nmr_simulation_run"));
});

test("D1 源码不深引用母包实现（只允许公开 exports）", () => {
	const mother = JSON.parse(readFileSync(join(packageRoot, "..", "dsh-lab-agent", "package.json"), "utf8"));
	const allowed = new Set(Object.keys(mother.exports ?? {}));
	const files = [
		"lib/index.js",
		"lib/tools.js",
		"lib/contracts.js",
		"client/src/entry.js"
	];
	for (const rel of files) {
		const source = readFileSync(join(packageRoot, rel), "utf8");
		for (const match of source.matchAll(/from\s+["'](dsh-lab-agent[^"']*)["']/g)) {
			const subpath = "." + match[1].slice("dsh-lab-agent".length);
			assert.ok(allowed.has(subpath), `${rel} 深引用了 ${match[1]}`);
		}
	}
});
