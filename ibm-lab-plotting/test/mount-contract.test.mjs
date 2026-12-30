import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const source = (relative) => readFileSync(fileURLToPath(new URL(relative, root)), "utf8");

test("plotting Cordis patch 只挂载裸包、服务与工具，不重复挂 Origin MCP", () => {
	const patch = source("cordis.patch.yml");
	const ids = [...patch.matchAll(/^\s+- id:\s*(\S+)/gm)].map((match) => match[1]);
	assert.deepEqual(ids, ["lab-plotting", "lab-plotting-records", "lab-plotting-tools"]);
	assert.doesNotMatch(patch, /origin-mcp/);
});

test("plotting-tool 暴露 Cordis 导出形状并注册三个绘图工具", () => {
	const tool = source("lib/plotting-tool.js");
	assert.match(tool, /export const name = 'lab-plotting-tools'/);
	assert.match(tool, /export const inject = \['tools', 'labPlotRecords', 'ibmCore'\]/);
	assert.match(tool, /export function apply\(ctx\)/);
	assert.match(tool, /registerPlotEditorTools\(ctx\)/);
	assert.match(tool, /export default \{ name, inject, apply \}/);
	for (const name of ["lab_plot_editor_state", "lab_plot_editor_apply", "lab_plot_origin_refine"]) {
		assert.match(tool, new RegExp(name));
	}
});

test("绘图面板只装配 Python 工作台，不挂载旧图稿或表征列表", () => {
	const entry = source("client/src/entry.js");
	assert.match(entry, /from "\.\/studio\/view\.js"/);
	assert.doesNotMatch(entry, /components-plotting|plot-guide|plot-output/);
	assert.doesNotMatch(source("client/index.js"), /characterization_list|plot_records_list|onLegacy/);
});

test("CI matrix 覆盖 nmr 与 plotting", () => {
	const ci = source("../.github/workflows/ci.yml");
	assert.match(ci, /package:\s*\[[^\]]*ibm-lab-nmr[^\]]*\]/);
	assert.match(ci, /package:\s*\[[^\]]*ibm-lab-plotting[^\]]*\]/);
});
