import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const source = (relative) => readFileSync(fileURLToPath(new URL(relative, root)), "utf8");

test("母包暴露绘图诊断与进度 RPC 并加入 remote 标记", () => {
	const remote = source("lib/remote.js");
	assert.match(remote, /async plot_origin_diagnostics\(request\)\s*\{\s*return cleanJson\(await this\.require\("labPlotRecords"\)\.plotOriginDiagnostics\(request\)\);\s*\}/);
	assert.match(remote, /async plot_origin_install_bridge\(request\)\s*\{\s*return cleanJson\(await this\.require\("labPlotRecords"\)\.plotInstallOriginBridge\(request\)\);\s*\}/);
	assert.match(remote, /async plot_workspace_progress\(request\)\s*\{\s*return cleanJson\(await this\.require\("labPlotRecords"\)\.plotProgress\(request\)\);\s*\}/);
	assert.match(remote, /markRemote\(LabRemoteService\.prototype, "plot_origin_diagnostics"\)/);
	assert.match(remote, /markRemote\(LabRemoteService\.prototype, "plot_origin_install_bridge"\)/);
	assert.match(remote, /markRemote\(LabRemoteService\.prototype, "plot_workspace_progress"\)/);
});

test("客户端 descriptors 将绘图诊断与进度视为 request RPC", () => {
	const descriptors = source("client/src/descriptors.js");
	assert.match(descriptors, /"plot_origin_diagnostics"/);
	assert.match(descriptors, /"plot_origin_install_bridge"/);
	assert.match(descriptors, /"plot_workspace_progress"/);
});

test("母包转发三步流程的 select/compose RPC", () => {
	const remote = source("lib/remote.js");
	assert.match(remote, /async plot_workspace_select\(request\)\s*\{\s*return cleanJson\(await this\.require\('labPlotRecords'\)\.plotSelect\(request\)\);\s*\}/);
	assert.match(remote, /async plot_workspace_compose\(request\)\s*\{\s*return cleanJson\(await this\.require\('labPlotRecords'\)\.plotCompose\(request\)\);\s*\}/);
	assert.match(remote, /markRemote\(LabRemoteService\.prototype, "plot_workspace_select"\)/);
	assert.match(remote, /markRemote\(LabRemoteService\.prototype, "plot_workspace_compose"\)/);
	const descriptors = source("client/src/descriptors.js");
	assert.match(descriptors, /"plot_workspace_select"/);
	assert.match(descriptors, /"plot_workspace_compose"/);
});

test("绘图页不再回落 CharacterizationPanel，插件缺失时显示明确状态", () => {
	const project = source("client/src/components-project.js");
	assert.match(project, /const plottingPanel = useSyncExternalStore\(subscribeProjectPanels, \(\) => projectPanelFor\("plotting"\)\)/);
	assert.match(project, /function PlottingUnavailable\(\)/);
	assert.match(project, /科研绘图插件尚未就绪，请安装或启用 @ibm-lab\/plotting。/);
	assert.match(project, /plottingPanel\?\.render \?\? PlottingUnavailable/);
	assert.doesNotMatch(project, /projectPanelFor\('plotting'\)\?\.render \?\? CharacterizationPanel/);
});
