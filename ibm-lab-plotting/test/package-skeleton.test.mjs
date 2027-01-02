import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { SUBPLUGIN_REGISTRY } from "../../.github/release/build-assets.mjs";

const root = new URL("../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const path = (relative) => fileURLToPath(new URL(relative, root));
const source = (relative) => readFileSync(path(relative), "utf8");
const normalize = (value) => value.replaceAll("\r\n", "\n");

const PACKAGE_NAME = "@ibm-lab/plotting";
const SELF_SPECIFIERS = [
	PACKAGE_NAME,
	`${PACKAGE_NAME}/plot-records`,
	`${PACKAGE_NAME}/plot/index`,
	`${PACKAGE_NAME}/plot/models`,
	`${PACKAGE_NAME}/plot/workspace`,
	`${PACKAGE_NAME}/plot/editor`,
	`${PACKAGE_NAME}/plot/image`,
	`${PACKAGE_NAME}/plot/layout`,
	`${PACKAGE_NAME}/plot/refinement`,
	`${PACKAGE_NAME}/plot/consistency`,
	`${PACKAGE_NAME}/plot/progress`,
	`${PACKAGE_NAME}/plot/preview`,
	`${PACKAGE_NAME}/plot/presets`,
	`${PACKAGE_NAME}/plot/export`,
	`${PACKAGE_NAME}/plot/artifacts`,
	`${PACKAGE_NAME}/plot/onboarding`,
	`${PACKAGE_NAME}/plot-runtime-progress`,
	`${PACKAGE_NAME}/origin-mcp`,
	`${PACKAGE_NAME}/origin-diagnostics`,
	`${PACKAGE_NAME}/tools`,
	`${PACKAGE_NAME}/cordis.patch.yml`,
	`${PACKAGE_NAME}/client`,
	`${PACKAGE_NAME}/package.json`
];

test("包身份与版本", () => {
	assert.equal(pkg.name, PACKAGE_NAME);
	assert.equal(pkg.version, "0.2.0");
	assert.equal(pkg.private, true);
	assert.equal(pkg.type, "module");
	assert.equal(pkg.main, "./lib/index.js");
	assert.equal(pkg.dsh?.bundle?.patch?.[0], "./cordis.patch.yml");
});

test("peerDependencies 锁定母插件与宿主运行时兼容范围", () => {
	assert.equal(pkg.peerDependencies["dsh-lab-agent"], ">=0.10.0-preview.18 <=0.10.0-rc.0");
	assert.equal(pkg.peerDependencies["@deepseek-ai/cordis"], "^4.0.4");
	assert.equal(pkg.peerDependencies["@deepseek-ai/dsh-tools"], "*");
	assert.equal(pkg.peerDependencies["@deepseek-ai/dsh-llm"], "*");
	assert.equal(pkg.peerDependencies["@deepseek-ai/dsh-mcp-client"], "*");
	assert.equal(pkg.peerDependencies["@deepseek-ai/dsh-storage-domain"], "*");
	assert.equal(pkg.dependencies.zod, "^4.0.0");
});

test("exports 预留迁移与桥接诊断入口", () => {
	assert.equal(pkg.exports["."], "./lib/index.js");
	assert.equal(pkg.exports["./plot-records"], "./lib/plot-records.js");
	assert.equal(pkg.exports["./plot/*"], "./src/plot/*.js");
	assert.equal(pkg.exports["./plot-runtime-progress"], "./lib/plot-runtime-progress.js");
	assert.equal(pkg.exports["./origin-mcp"], "./lib/origin-mcp.js");
	assert.equal(pkg.exports["./origin-diagnostics"], "./lib/origin-diagnostics.js");
	assert.equal(pkg.exports["./tools"], "./lib/plotting-tool.js");
	assert.equal(pkg.exports["./cordis.patch.yml"], "./cordis.patch.yml");
	assert.equal(pkg.exports["./client"], "./client/index.js");
	assert.equal(pkg.exports["./package.json"], "./package.json");
});

test("导出目标与构建入口文件存在", () => {
	for (const relative of [
		"./lib/index.js",
		"./lib/plot-records.js",
		"./lib/plot-runtime-progress.js",
		"./lib/origin-mcp.js",
		"./lib/origin-diagnostics.js",
		"./lib/plotting-tool.js",
		"./src/plot/index.js",
		"./src/plot/progress.js",
		"./src/plot/preview.js",
		"./src/plot/presets.js",
		"./src/plot/export.js",
		"./src/plot/artifacts.js",
		"./scripts/runtime/plot_job.py",
		"./scripts/runtime/plot_editor.py",
		"./scripts/runtime/plot_session.py",
		"./scripts/runtime/plot_fit.py",
		"./scripts/runtime/plot_collision.py",
		"./scripts/runtime/plot_image.py",
		"./scripts/runtime/plot_layout.py",
		"./src/plot/onboarding.js",
		"./client/src/plot-output-panel.js",
		"./client/src/plot-output.css.js",
		"./client/src/plot-guide.js",
		"./client/src/plot-guide.css.js",
		"./client/src/plot-progress-view.js",
		"./client/src/plot-startup-diagnostics.js",
		"./cordis.patch.yml",
		"./client/index.js",
		"./client/src/entry.js",
		"./scripts/build-client.mjs",
		"./skills/ibm-plot-auto-layout/SKILL.md",
		"./skills/ibm-plot-auto-layout/references/source-text.md",
		"./package.json"
	]) {
		assert.equal(existsSync(path(relative)), true, `缺少 ${relative}`);
	}
});

test("包自引用可解析", () => {
	for (const specifier of SELF_SPECIFIERS) {
		const resolved = fileURLToPath(import.meta.resolve(specifier));
		assert.equal(existsSync(resolved), true, `${specifier} 未解析到文件：${resolved}`);
	}
});

test("客户端产物符合单文件注册契约", () => {
	const bundle = source("./client/index.js");
	assert.match(bundle, /__ModuleLoader__\.load\s*\(/);
	assert.ok(bundle.includes(JSON.stringify(PACKAGE_NAME)));
	assert.ok(bundle.includes("exports.apply = apply"));
	assert.ok(bundle.includes("exports.inject = inject"));
});

test("包入口版本与 Python 工作台一致", async () => {
	const entry = await import("../lib/index.js");
	assert.equal(entry.name, "lab-plotting");
	assert.deepEqual(entry.inject, []);
	assert.equal(typeof entry.apply, "function");
	assert.equal(entry.PLOTTING_PACKAGE.stage, "M18-plot-studio");
	assert.equal(entry.PLOTTING_PACKAGE.version, pkg.version);
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/origin-diagnostics"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/progress"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot-runtime-progress"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/presets"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/templates"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/plan"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/export"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/artifacts"));
	assert.ok(entry.PLANNED_ENTRIES.includes("@ibm-lab/plotting/plot/onboarding"));

	assert.match(source("./lib/plot-records.js"), /class LabPlotRecordsService/);
	assert.match(source("./lib/plot-workspace.js"), /plotWorkspaceMethods/);
	assert.match(source("./lib/plot-workspace.js"), /plotOriginDiagnostics/);
	assert.match(source("./lib/plot-runtime-progress.js"), /createPlotRuntimeProgress/);
	assert.match(source("./lib/plot-images.js"), /plotImageMethods/);
	assert.match(source("./lib/plot-layouts.js"), /plotLayoutMethods/);
	assert.match(source("./lib/plotting-tool.js"), /registerPlotEditorTools/);
	assert.match(source("./lib/origin-mcp.js"), /export async function apply/);
	assert.match(source("./lib/origin-diagnostics.js"), /export async function diagnoseOriginEnvironment/);
	assert.match(source("./lib/origin-diagnostics.js"), /BRIDGE_PORT_OCCUPIED/);
	assert.match(source("./src/plot/models.js"), /plotRecordSchema/);
	assert.match(source("./src/plot/workspace.js"), /plotSpecSchema/);
	assert.match(source("./src/plot/progress.js"), /createPlotProgress/);
	assert.match(source("./src/plot/preview.js"), /choosePreviewSurface/);
	assert.match(source("./src/plot/presets.js"), /JOURNAL_PRESETS/);
	assert.match(source("./src/plot/export.js"), /validateExportSettings/);
	assert.match(source("./src/plot/artifacts.js"), /buildArtifactIndex/);
	assert.match(source("./src/plot/onboarding.js"), /PLOT_GUIDE_STAGES/);
	assert.match(source("./lib/plot-workspace.js"), /plotArtifactIndex/);
	assert.match(source("./client/src/studio/view.js"), /export function PlottingPanel/);
	assert.match(source("./client/src/components-plotting.js"), /PlotStageProgress/);
	assert.match(source("./client/src/plot-startup-diagnostics.js"), /startOriginDiagnostics/);
	assert.match(source("./client/src/plot-output-panel.js"), /PlotOutputPanel/);
	assert.match(source("./client/src/plot-guide.js"), /PlotGuide/);
	assert.match(source("./client/src/entry.js"), /registerWorkbenchModule/);
});

test("Auto Layout Skill 资源随包迁移并与母插件一致", () => {
	assert.ok(pkg.files.includes("skills"));
	for (const relative of [
		"skills/ibm-plot-auto-layout/SKILL.md",
		"skills/ibm-plot-auto-layout/references/source-text.md"
	]) {
		assert.equal(normalize(source(`./${relative}`)), normalize(source(`../dsh-lab-agent/${relative}`)), `${relative} 与母插件不一致`);
	}
});

test("Cordis patch 挂载裸包、plot-records 与 tools", () => {
	const patch = source("./cordis.patch.yml");
	assert.match(patch, /id:\s*lab-plotting\b/);
	assert.match(patch, /name:\s*'@ibm-lab\/plotting'/);
	assert.match(patch, /id:\s*lab-plotting-records\b/);
	assert.match(patch, /name:\s*'@ibm-lab\/plotting\/plot-records'/);
	assert.match(patch, /id:\s*lab-plotting-records[\s\S]*?inject:\s*\[storageDomain,\s*ibmCore\]/);
	assert.match(patch, /id:\s*lab-plotting-tools\b/);
	assert.match(patch, /name:\s*'@ibm-lab\/plotting\/tools'/);
	assert.match(patch, /id:\s*lab-plotting-tools[\s\S]*?inject:\s*\[tools,\s*labPlotRecords,\s*ibmCore\]/);
	assert.doesNotMatch(patch, /origin-mcp/);
});

test("与发布登记和插件开关保持一致", () => {
	const spec = SUBPLUGIN_REGISTRY.plotting;
	assert.equal(spec.dir, "ibm-lab-plotting");
	assert.equal(spec.package, PACKAGE_NAME);
	assert.equal(spec.tgzPrefix, "ibm-lab-plotting");

	const release = source("../.github/workflows/release.yml");
	assert.match(release, /plotting-v\*-tokenworks/);
	assert.match(release, /^\s+-\s+plotting\s*$/m);

	const settings = source("../dsh-lab-agent/lib/plugin-settings.js");
	assert.match(settings, /id:\s*"plotting",[^\n]*package:\s*"@ibm-lab\/plotting"/);

	const ci = source("../.github/workflows/ci.yml");
	assert.match(ci, /package:\s*\[[^\]]*ibm-lab-plotting[^\]]*\]/);
});
