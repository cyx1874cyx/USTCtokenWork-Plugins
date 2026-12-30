import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { installHostStubs } from "./helpers/host-stubs.mjs";
import { calls } from "./helpers/stubs/client-sdk.mjs";

installHostStubs();

const root = new URL("../", import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const source = (relative) => readFileSync(path(relative), "utf8");
const normalize = (value) => value.replaceAll("\r\n", "\n");

test("7 个前端模块可加载并保留原导出", async () => {
	const components = await import("../client/src/components-plotting.js");
	assert.equal(typeof (await import("../client/src/studio/view.js")).PlottingPanel, "function");
	assert.equal(typeof components.ChartGlyph, "function");
	assert.equal(typeof components.OriginConnection, "function");

	const controls = await import("../client/src/plot-editor-controls.js");
	assert.equal(typeof controls.BufferedEditorProperties, "function");
	assert.equal(typeof controls.TextProperties, "function");
	assert.equal(typeof controls.EditorProperties, "function");

	const image = await import("../client/src/plot-image-editor.js");
	assert.equal(typeof image.ImageEntryEditor, "function");
	assert.equal(typeof image.imageArtifact, "function");

	const layout = await import("../client/src/plot-layout-editor.js");
	assert.equal(typeof layout.LayoutPicker, "function");
	assert.equal(typeof layout.LayoutEditor, "function");
	assert.equal(typeof layout.layoutArtifact, "function");

	const live = await import("../client/src/plot-live-preview.js");
	assert.equal(typeof live.parsePlotCsv, "function");
	assert.equal(typeof live.previewDomain, "function");
	assert.equal(typeof live.LivePlotPreview, "function");
	assert.equal(typeof live.clearPlotCsvCache, "function");

	const progress = await import("../client/src/plot-progress-view.js");
	assert.equal(typeof progress.PlotStageProgress, "function");
	assert.equal(typeof progress.createPollingPlotProgressSource, "function");

	const startup = await import("../client/src/plot-startup-diagnostics.js");
	assert.equal(typeof startup.PlottingStartupCheck, "function");
	assert.equal(typeof startup.loadPlotStartupDiagnostics, "function");
	assert.equal(typeof startup.normalizeStartupDiagnostics, "function");

	const scene = await import("../client/src/plot-native-scene.js");
	assert.equal(typeof scene.originHitGeometry, "function");
	assert.equal(typeof scene.NativeSceneOverlay, "function");

	const css = await import("../client/src/plotting.css.js");
	assert.equal(typeof css.plottingCss, "string");
	assert.ok(css.plottingCss.length > 1000);
	assert.ok(css.plottingCss.includes(".ib-plotting"));
	assert.ok(css.plottingCss.includes(".ib-plot-editor"));
	assert.ok(css.plottingCss.includes(".ib-plot-origin-connection"));

	const output = await import("../client/src/plot-output-panel.js");
	assert.equal(typeof output.PlotOutputPanel, "function");

	const guide = await import("../client/src/plot-guide.js");
	assert.equal(typeof guide.PlotGuide, "function");

	const progressCss = await import("../client/src/plot-progress.css.js");
	assert.equal(typeof progressCss.plotProgressCss, "string");
	assert.ok(progressCss.plotProgressCss.includes(".ib-plot-progress-card"));
	assert.ok(progressCss.plotProgressCss.includes(".ib-plot-startup-check"));

	const outputCss = await import("../client/src/plot-output.css.js");
	assert.equal(typeof outputCss.plotOutputCss, "string");
	assert.ok(outputCss.plotOutputCss.includes(".ib-plot-preset"));
	assert.ok(outputCss.plotOutputCss.includes(".ib-plot-artifact-file"));

	const guideCss = await import("../client/src/plot-guide.css.js");
	assert.equal(typeof guideCss.plotGuideCss, "string");
	assert.ok(guideCss.plotGuideCss.includes(".ib-plot-guide-layer"));
	assert.ok(guideCss.plotGuideCss.includes(".ib-plot-guide-spotlight"));
});

test("客户端入口注册工作台、课题面板与样式", async () => {
	calls.styles.length = 0;
	calls.workbench.length = 0;
	calls.projectPanels.length = 0;

	const entry = await import("../client/src/entry.js");
	const components = await import("../client/src/studio/view.js");
	assert.deepEqual(entry.inject, []);
	assert.equal(typeof entry.apply, "function");

	const effects = [];
	entry.apply({
		effect(fn, label) {
			effects.push({ fn, label });
			return () => {};
		}
	});
	for (const effect of effects) effect.fn();

	assert.equal(calls.styles.length, 1);
	assert.equal(calls.styles[0].id, "ib-plotting-plugin-styles");
	assert.equal(calls.styles[0].css, (await import("../client/src/studio/style.js")).css);
	assert.match(calls.styles[0].css, /\.pym1/);
	const bundle = source("client/index.js");
	assert.match(bundle, /plot_studio/);
	assert.doesNotMatch(bundle, /历史 Origin 图稿|返回 Python 绘图|LegacyPanel|plot_records_list|plot_origin_connection|ib-plot-guide-layer/);

	assert.equal(calls.projectPanels.length, 1);
	assert.equal(calls.projectPanels[0].id, "plotting");
	assert.equal(calls.projectPanels[0].pluginId, "plotting");
	assert.equal(calls.projectPanels[0].label, "科研绘图");
	assert.equal(calls.projectPanels[0].render, components.PlottingPanel);

	assert.equal(calls.workbench.length, 1);
	const module = calls.workbench[0];
	assert.equal(module.id, "plotting");
	assert.equal(module.pluginId, "plotting");
	assert.equal(module.override, true);
	assert.equal(module.label, "科研绘图");
	assert.equal(module.icon, "chart");
	assert.equal(module.caption, "Python 科研绘图、AI 局部修改与导出");
	assert.equal(module.order, 50);
	assert.equal(typeof module.render, "function");
	assert.equal(module.render(), null);
});

test("迁移组件不再引用母包客户端内部文件", () => {
	for (const relative of [
		"client/src/components-plotting.js",
		"client/src/plot-editor-controls.js",
		"client/src/plot-image-editor.js",
		"client/src/plot-layout-editor.js",
		"client/src/plot-live-preview.js",
		"client/src/plot-native-scene.js",
		"client/src/plot-progress-view.js",
		"client/src/plot-startup-diagnostics.js",
		"client/src/plot-output-panel.js",
		"client/src/plot-guide.js"
	]) {
		const text = source(relative);
		assert.equal(text.includes("dsh-lab-agent/client-sdk"), true, `${relative} 应使用 client-sdk`);
		for (const internal of ["'./h.js'", "'./lib.js'", "'./file-encoding.js'", "'./reading-context-menu.js'"]) {
			assert.equal(text.includes(internal), false, `${relative} 仍引用 ${internal}`);
		}
	}
});

test("样式文件由子插件独立维护", () => {
	assert.ok(source("client/src/plotting.css.js").length > 0);
	assert.equal(existsSync(path("../dsh-lab-agent/client/src/plotting.css.js")), false);
});

test("M3 提问选项选中态与向导样式保持一致", async () => {
	const { plottingCss } = await import("../client/src/plotting.css.js");
	assert.ok(plottingCss.includes(".ib-m3-option[data-chosen=true]"));
	assert.ok(plottingCss.includes(".ib-m3-dialog"));
	assert.ok(plottingCss.includes(".ib-m3-alert-badge"));
	assert.ok(plottingCss.includes(".ib-m3-segmented"));
	const text = source("client/src/components-plotting.js");
	assert.match(text, /'data-chosen':chosen/);
	assert.match(text, /'aria-pressed':chosen/);
	assert.doesNotMatch(text, /AI 重新推荐|已选 · AI 推荐|AI 已给出图型排序/);
});

test("绘图向导采用三步 M3 引导流程，成图与退出微调自动保存并支持待处理提醒", () => {
	const text = source("client/src/components-plotting.js");
	assert.match(text, /数据与参考/);
	assert.match(text, /AI 补充提问/);
	assert.match(text, /成图与微调/);
	assert.match(text, /function PlotManualEditor/);
	assert.match(text, /className:'ib-m3-alert-badge'/);
	assert.match(text, /plotNeedsAttention/);
	assert.match(text, /className:'ib-m3-segmented'/);
	assert.match(text, /embeddedAutoSave:true/);
	const studio = source("client/src/studio/view.js");
	assert.match(studio, /show\(await command\(\{ \.\.\.current, op: 'edit', patch \}\)\)/);
	assert.match(studio, /requestId: retry.current.id/);
	assert.match(text, /detailAction\('adjust',ready\?'框选与微调':'继续引导'/);
	assert.match(studio, /show\(await rpc\(\{ op: 'read', id \}\), true\)/);
	assert.match(text, /下载 PNG/);
	assert.match(text, /下载 PDF/);
	assert.doesNotMatch(text, /保存 Origin 工程/);
	const controls = source("client/src/plot-editor-controls.js");
	assert.match(controls, /误差棒列（±Y Error）/);
	assert.match(controls, /yErrCols/);
});

test("微调画布只在标题栏保留缩放，并支持滚轮调整", () => {
	const text = source("client/src/components-plotting.js");
	assert.match(text, /const ZOOM_LEVELS=\[0,25,33,50,67,75,90,100,110,125,150,175,200,250,300\]/);
	assert.match(text, /const ZOOM_STEPS=ZOOM_LEVELS\.slice\(1\)/);
	assert.match(text, /ZOOM_STEPS\.find\(value=>value>current\+\.5\)/);
	assert.match(text, /\.reverse\(\)\.find\(value=>value<current-\.5\)/);
	assert.match(text, /className:'ib-plot-head-actions'/);
	assert.match(text, /className:'ib-plot-zoom'/);
	assert.match(text, /'aria-label':'画布缩放'/);
	assert.match(text, /addEventListener\('wheel',wheel,\{passive:false\}\)/);
	assert.doesNotMatch(text, /className:'ib-plot-canvas-toolbar'/);
	assert.doesNotMatch(text, /刷新图片/);
	assert.doesNotMatch(text, /模板与产物/);
	assert.doesNotMatch(text, /原始像素/);
});

test("滚轮缩放以指针为锚点，切换档位时保持视口中心", () => {
	const text = source("client/src/components-plotting.js");
	assert.match(text, /zoomAnchor\.current=\{rx:\(node\.scrollLeft\+px-originX\)\/Math\.max\(1,box\?\.width\|\|1\)/);
	assert.match(text, /node\.scrollLeft=Math\.max\(0,originX\+anchor\.rx\*\(box\?\.width\|\|0\)-anchor\.px\)/);
	assert.match(text, /useLayoutEffect\(\(\)=>\{const node=viewport\.current;if\(!node\)return;let anchor=zoomAnchor\.current/);
	assert.match(text, /const px=before\.viewWidth\/2/);
	assert.match(text, /useLayoutEffect\(\(\)=>\{captureView\(\);\}\);/);
	assert.match(text, /requestAnimationFrame\(captureView\)/);
});

test("summarizeOriginDiagnostics 仅在存在真实异常时标记 hasProblem，忽略已连通时的捆绑 Python 提示", async () => {
	const { summarizeOriginDiagnostics } = await import("../client/src/plot-startup-diagnostics.js");
	const healthy = summarizeOriginDiagnostics({ connected: true }, { status: "ready", origin: { product: "2025b" }, bridge: { state: "ready" }, issues: [], suggestions: [] });
	assert.equal(healthy.hasProblem, false);
	assert.equal(healthy.label, "Origin 已连接");
	assert.equal(healthy.productLine, "Origin 2025b · MCP 已连接");

	const bundledHintOnly = summarizeOriginDiagnostics(
		{ connected: true },
		{
			status: "degraded",
			bridge: { state: "ready" },
			python: { originMcp: true },
			issues: [{ code: "origin_mcp_missing_bundled", message: "bundled missing" }],
			suggestions: ["ignore"]
		}
	);
	assert.equal(bundledHintOnly.hasProblem, false);
	assert.equal(bundledHintOnly.label, "Origin 已连接");
	assert.deepEqual(bundledHintOnly.issues, []);

	const disconnected = summarizeOriginDiagnostics({ connected: false, error: "refused" }, null);
	assert.equal(disconnected.hasProblem, true);
	assert.equal(disconnected.label, "Origin 未连接");
	assert.equal(disconnected.tone, "danger");

	const { buildOriginDiagnosticReport } = await import("../lib/origin-diagnostics.js");
	const backendStoppedReport = buildOriginDiagnosticReport({
		trigger: "startup",
		origin: { installed: true, product: "2025b", version: "10.2.0", executable: "C:\\Program Files\\OriginLab\\Origin2025b\\Origin64.exe", comReady: true, supported: true },
		python: { available: true, path: "C:\\Users\\demo\\lab-agent\\.venv\\Scripts\\python.exe", version: "3.11.9", originMcp: true, originMcpVersion: "0.1.4", missingDependencies: [], bundled: { present: true, path: "C:\\Program Files\\TokenWorks\\python.exe", originMcp: false } },
		bridge: { state: "not_running", address: "127.0.0.1:47631", statusFile: { running: false, message: "stopped" } },
		workspace: { writable: true, path: "C:\\Users\\demo\\ws" }
	});
	const bridgeStoppedOnly = summarizeOriginDiagnostics(
		{ connected: false, error: "Origin bridge is unavailable at 127.0.0.1:47631: timed out" },
		backendStoppedReport
	);
	assert.equal(bridgeStoppedOnly.hasProblem, true);
	assert.equal(bridgeStoppedOnly.originInstalled, true);
	assert.equal(bridgeStoppedOnly.hideRawError, true);
	assert.match(bridgeStoppedOnly.summary, /一键修复并启动 Origin/);
	assert.deepEqual(bridgeStoppedOnly.issues, []);
	assert.deepEqual(bridgeStoppedOnly.suggestions, []);

	const originMissing = summarizeOriginDiagnostics(
		{ connected: false, error: "timed out" },
		buildOriginDiagnosticReport({
			trigger: "startup",
			origin: { installed: false },
			python: { available: true, originMcp: true, missingDependencies: [] },
			bridge: { state: "not_running", address: "127.0.0.1:47631" },
			workspace: { writable: true, path: "C:\\Users\\demo\\ws" }
		})
	);
	assert.equal(originMissing.hasProblem, true);
	assert.equal(originMissing.originInstalled, false);
	assert.equal(originMissing.hideRawError, true);
	assert.match(originMissing.summary, /前往安装指引/);
	assert.deepEqual(originMissing.issues, []);
	assert.deepEqual(originMissing.suggestions, []);

	const busy = summarizeOriginDiagnostics({ connected: false, busy: true }, null);
	assert.equal(busy.hasProblem, false);
	assert.equal(busy.label, "Origin 忙碌，等待响应");

	const recoveredFromStaleBridge = summarizeOriginDiagnostics(
		{ connected: true, bridgeVersion: "0.1.4" },
		{
			status: "blocked",
			bridge: { state: "not_running" },
			issues: [{ code: "bridge_not_running", message: "桥接未启动" }],
			suggestions: ["启动桥接"]
		}
	);
	assert.equal(recoveredFromStaleBridge.hasProblem, false);
	assert.equal(recoveredFromStaleBridge.label, "Origin 已连接");
	assert.deepEqual(recoveredFromStaleBridge.issues, []);

	const { originGuideLink } = await import("../client/src/plot-startup-diagnostics.js");
	assert.equal(originGuideLink(healthy, { docsUrl: "https://example.edu.cn/docs/origin" }).visible, false);
	const brokenLink = originGuideLink(disconnected, { docsUrl: "https://example.edu.cn/docs/origin" });
	assert.equal(brokenLink.visible, true);
	assert.equal(brokenLink.url, "https://example.edu.cn/docs/origin");
	assert.equal(originGuideLink(disconnected, { docsUrl: "javascript:alert(1)" }).visible, false);
});

test("参考图拖放只进入向导，不触发外层文件导入或拖放遮罩", async () => {
 const {wizardDragHandlers}=await import("../client/src/components-plotting.js");
 for(const type of ["onDragEnter","onDragOver","onDragLeave","onDrop"]){
  let prevented=false,stopped=false;
  wizardDragHandlers[type]({preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
  assert.ok(prevented && stopped,type);
 }
 const wizard=source("client/src/components-plotting.js").split("function PlotWizard(")[1].split("function PlotManualEditor(")[0];
 assert.ok(wizard.includes("className:'ib-plot-backdrop',...wizardDragHandlers"));
 assert.ok(wizard.includes("onDrop:e=>{containWizardDrag(e);if(!disabled&&e.dataTransfer.files?.[0])uploadReference(e.dataTransfer.files[0]);}"));
});

test("缩略图缩放按步长限制范围，预览优先使用独立草稿", async () => {
	const { thumbnailSize, unsavedPlot } = await import("../client/src/components-plotting.js");
	assert.deepEqual([null, "bad", 10, 253, 600].map(thumbnailSize), [240, 240, 120, 260, 480]);
	const saved = { origin: { path: "saved.opju" } };
	assert.equal(unsavedPlot({ saved, draft: saved }), false);
	assert.equal(unsavedPlot({ saved, draft: { origin: { path: "new.opju" } } }), true);
	assert.match(source("client/src/plotting.css.js"), /repeat\(auto-fill,/);
});

test("绘图库隐藏缩放控件并保留滚轮缩放，详情操作单列加高", () => {
	const client = source("client/src/components-plotting.js");
	const css = source("client/src/plotting.css.js");
	assert.doesNotMatch(client, /ib-plot-sizer|放大缩略图|缩小缩略图/);
	assert.match(client, /addEventListener\('wheel',wheel/);
	assert.match(client, /className:'ib-lit-detail-actions ib-plot-detail-actions'/);
	assert.match(client, /className:primary\?'ib-lit-primary':'ib-lit-secondary'/);
	assert.match(client, /detailAction\('redraw','AI 重绘',redraw,[^,]+,true,/);
	assert.match(client, /h\('path',\{d:detailIcons\[icon\]\}\)/);
	assert.doesNotMatch(css, /\.ib-plot-detail-actions\s*\{[^}]*grid-template-columns/);
});

test("绘图多选保留顺序，仅允许至少两张可用图进入排版", async () => {
	const { selectPlot, plotLayoutSelection } = await import("../client/src/components-plotting.js");
	const rows = [{id:"a",image:{}},{id:"b",workflow:{draft:{preview:{}}}},{id:"c"}];
	const one = selectPlot([], "b", false);
	assert.deepEqual(plotLayoutSelection(rows, one), []);
	const two = selectPlot(one, "a", true);
	assert.deepEqual(plotLayoutSelection(rows, two), ["b","a"]);
	assert.deepEqual(selectPlot(two,"a",true),one);
	assert.deepEqual(selectPlot(two,"a",false),["a"]);
	assert.deepEqual(plotLayoutSelection(rows, ["a","c"]), []);
	assert.deepEqual(plotLayoutSelection(rows, ["b","missing"]), []);
});

test("批量拖入文件夹不重复归类，拖入未分类移出文件夹", async () => {
	const { movePlots } = await import("../client/src/components-plotting.js");
	const folders = [{id:"one",items:["a","c"]},{id:"two",items:["b"]}];
	const moved = movePlots(folders,["a","b"],"two");
	assert.deepEqual(moved.map(f=>f.items),[["c"],["a","b"]]);
	assert.deepEqual(movePlots(moved,["a"],"unfiled")[1].items,["b"]);
	assert.equal(movePlots(folders,["a"],"missing"),folders);
	assert.deepEqual(folders[0].items,["a","c"]);
});

test("详情工具按钮保留可访问名称与独立的图标尺寸", () => {
	const client = source("client/src/components-plotting.js");
	const css = source("client/src/plotting.css.js");
	assert.match(client, /detailTool\('folder','打开所在文件夹'[\s\S]*detailTool\('close','关闭绘图详情'/);
	assert.match(client, /className:'ib-lit-mini-btn ib-plot-detail-tool'[^}]*'aria-label':label/);
	assert.match(css, /\.ib-plot-detail-tool\{[^}]*width:42px;height:42px;padding:0/);
	assert.match(css, /\.ib-plot-detail-tool svg\{[^}]*width:24px;height:24px/);
});

test("对比页同时列出绑定、增减系列、样式和位置变化", async () => {
	const { differences } = await import("../client/src/studio/review.js");
	const before = { x: 0, series: [{id:"s1",y:1,label:"样品A"},{id:"s2",y:2,label:"样品B",width:1}] };
	const after = { x: 1, titleX: 10, series: [{id:"s2",y:2,label:"样品B",width:3},{id:"s0",y:0,label:"时间"}] };
	const lines = differences(before,after,["时间","A","B"]);
	assert.ok(lines.includes("X 数据 · 时间 → A"));
	assert.ok(lines.includes("Y 数据 · B、时间"));
	assert.ok(lines.includes("移除系列 · 样品A"));
	assert.ok(lines.includes("新增系列 · 时间"));
	assert.ok(lines.includes("B / 线宽 · 1 → 3"));
	assert.ok(lines.includes("标题 右移 (pt) · 默认 → 10"));
	assert.deepEqual(differences(before,before,[]),[]);
});
