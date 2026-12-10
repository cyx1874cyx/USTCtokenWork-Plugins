import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as entry from "../lib/index.js";
import * as tools from "../lib/tools.js";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function jsFiles(dir, out = []) {
	for (const item of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, item.name);
		if (item.isDirectory()) jsFiles(full, out);
		else if (/\.(m?js)$/.test(item.name)) out.push(full);
	}
	return out;
}

test("入口可在没有 DSH 宿主/母包运行时的环境中导入", () => {
	assert.equal(typeof entry.default, "function");
	assert.equal(entry.default, entry.apply);
	assert.equal(typeof entry.apply, "function");
	assert.equal(entry.PLUGIN_VERSION, "0.1.2");
	assert.equal(entry.SERVICE_NAME, "labNmrTasks");
	const plugin = new entry.LabNmrPlugin(undefined, {});
	assert.deepEqual(plugin.info(), { id: "nmr", name: "@ibm-lab/nmr", version: "0.1.2" });
});

/** DSH Loader.prototype.unwrapExports 的选择规则。 */
function unwrapExports(exports) {
	if (exports == null) return exports;
	exports = exports.default ?? exports;
	if (!exports.__esModule) return exports;
	return exports.default ?? exports;
}

test("DSH 默认入口选中可执行 apply，而不是占位类", () => {
	const picked = unwrapExports(entry);
	assert.equal(picked, entry.apply);
	assert.equal(typeof picked, "function");
	assert.equal(picked.prototype, undefined);
});

test("选中入口按 Cordis (ctx, config) 形状注册 7 个插件", async () => {
	const registered = [];
	const ctx = {
		plugin(plugin, config) {
			registered.push({ plugin, config });
		}
	};
	await entry.default(ctx, { marker: "r4" });
	assert.deepEqual(registered.map(({ plugin }) => plugin.name), [
		"LabNmrStore",
		"LabNmrService",
		"LabNmrProgressService",
		"LabNmrTasksService",
		"LabNmrEnvironmentService",
		"LabNmrCharacterizationCompat",
		"LabNmrAnalysisCompat"
	]);
	for (const { config } of registered) assert.equal(config.marker, "r4");
});

test("tools 入口声明 D2 服务注入并可独立导入", () => {
	assert.equal(tools.name, "lab-nmr-tools");
	assert.deepEqual([...tools.inject], ["tools", "labNmrTasks", "ibmCore", "ibmRuntime"]);
	assert.equal(typeof tools.apply, "function");
	assert.ok(tools.PLANNED_TOOL_NAMES.includes("lab_nmr_simulation_structure"));
	assert.ok(tools.PLANNED_TOOL_NAMES.includes("lab_nmr_simulation_run"));
});

test("全部源码不深引用母包实现（只允许公开 exports）", () => {
	const mother = JSON.parse(readFileSync(join(packageRoot, "..", "dsh-lab-agent", "package.json"), "utf8"));
	const allowed = new Set(Object.keys(mother.exports ?? {}));
	const files = [...jsFiles(join(packageRoot, "lib")), ...jsFiles(join(packageRoot, "src")), join(packageRoot, "client", "src", "entry.js")];
	for (const file of files) {
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(/from\s+["'](dsh-lab-agent[^"']*)["']/g)) {
			const subpath = "." + match[1].slice("dsh-lab-agent".length);
			assert.ok(allowed.has(subpath), `${file.slice(packageRoot.length + 1)} 深引用了 ${match[1]}`);
		}
	}
});
