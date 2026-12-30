import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { installHostStubs } from "./helpers/host-stubs.mjs";

installHostStubs();

const root = new URL("../", import.meta.url);
const source = (relative) => readFileSync(fileURLToPath(new URL(relative, root)), "utf8");

test("四阶段进度状态机：初始、运行、完成与稳定事件结构", async () => {
	const { createPlotProgress, PLOT_PROGRESS_STAGES, PLOT_PROGRESS_EVENT } = await import("../src/plot/progress.js");
	const events = [];
	const progress = createPlotProgress({
		jobId: "job-1",
		projectId: "project-1",
		recordId: "plot-1",
		now: () => new Date("2026-12-05T01:02:03.000Z"),
		onEvent: (event) => events.push(event)
	});
	const initial = progress.snapshot();
	assert.equal(initial.type, PLOT_PROGRESS_EVENT);
	assert.equal(initial.version, 1);
	assert.equal(initial.status, "idle");
	assert.equal(initial.progress, 0);
	assert.deepEqual(initial.stages.map((stage) => stage.id), PLOT_PROGRESS_STAGES.map((stage) => stage.id));
	assert.deepEqual(initial.stages.map((stage) => stage.status), ["idle", "idle", "idle", "idle"]);
	for (const stage of initial.stages) {
		assert.equal(stage.progress, 0);
		assert.equal(stage.error, null);
		assert.equal(typeof stage.label, "string");
	}

	progress.start("parse", "读取工作表");
	assert.equal(progress.snapshot().status, "running");
	assert.equal(progress.snapshot().stage, "parse");
	progress.update("parse", { progress: 0.5, message: "读取了一半" });
	assert.equal(progress.snapshot().stages[0].progress, 0.5);
	progress.done("parse");
	assert.equal(progress.snapshot().stages[0].status, "done");
	assert.equal(progress.snapshot().stages[0].progress, 1);

	const finished = progress.finish("任务完成");
	assert.equal(finished.status, "done");
	assert.equal(finished.progress, 1);
	assert.deepEqual(finished.stages.map((stage) => stage.status), ["done", "done", "done", "done"]);
	assert.equal(events.length > 0, true);
	assert.equal(events.at(-1).progress, 1);
});

test("阶段失败保留错误与其它阶段真实状态", async () => {
	const { createPlotProgress } = await import("../src/plot/progress.js");
	const progress = createPlotProgress({ jobId: "job-2" });
	progress.start("parse"); progress.done("parse");
	progress.start("template"); progress.done("template");
	progress.start("render");
	progress.update("render", { progress: 0.62 });
	progress.fail("Origin 未连接");
	const snapshot = progress.snapshot();
	assert.equal(snapshot.status, "failed");
	assert.equal(snapshot.stage, "render");
	assert.equal(snapshot.stages[2].status, "failed");
	assert.equal(snapshot.stages[2].error, "Origin 未连接");
	assert.equal(snapshot.stages[0].status, "done");
	assert.equal(snapshot.stages[1].status, "done");
	assert.equal(snapshot.stages[3].status, "idle");
	// 失败后 finish 不应把失败伪装成完成。
	assert.equal(progress.finish().status, "failed");
});

test("normalizePlotProgress 与旧 workflow 回退", async () => {
	const { normalizePlotProgress, progressFromWorkflow } = await import("../src/plot/progress.js");
	assert.equal(normalizePlotProgress(null), null);
	assert.equal(normalizePlotProgress({}), null);
	const generated = normalizePlotProgress({ type: "plot-progress", status: "running", stage: "render", stages: [{ id: "render", status: "running", progress: 2 }] });
	assert.equal(generated.stages[2].progress, 1);
	assert.equal(generated.stages.length, 4);
	assert.equal(generated.status, "running");

	const legacy = progressFromWorkflow({ status: "saving", stage: "正在回写并保存 Origin 工程", operation: "op-1" });
	assert.equal(legacy.status, "running");
	assert.equal(legacy.fallback, true);
	assert.equal(legacy.stages[0].status, "done");
	assert.equal(legacy.stages[1].status, "done");
	assert.equal(legacy.stages[2].status, "running");
	assert.equal(legacy.stages[3].status, "running");
	assert.equal(progressFromWorkflow({ status: "completed" }), null);
	assert.equal(progressFromWorkflow({ status: "inspected" }), null);

	const failed = progressFromWorkflow({ status: "failed", stage: "Origin 正在绘制预览", error: "端口未监听" });
	assert.equal(failed.status, "failed");
	assert.equal(failed.stages[2].status, "failed");
	assert.equal(failed.stages[0].status, "done");
	assert.equal(failed.stages[1].status, "done");
});

test("运行时桥接按 action 映射阶段并消费 preview 进度", async () => {
	const { createPlotRuntimeProgress, createPlotJobProgress, createPlotSessionProgress, stageForPlotAction } = await import("../lib/plot-runtime-progress.js");
	assert.equal(stageForPlotAction("inspect"), "parse");
	assert.equal(stageForPlotAction("prepare"), "template");
	assert.equal(stageForPlotAction("render"), "render");
	assert.equal(stageForPlotAction("layout"), "compose");
	assert.equal(stageForPlotAction("unknown"), "render");

	const job = createPlotJobProgress({ jobId: "job-3" });
	assert.equal(job.snapshot().stage, "render");
	job.preview({ path: "x" });
	const afterPreview = job.snapshot();
	assert.equal(afterPreview.stages[2].status, "running");
	assert.equal(afterPreview.stages[2].progress > 0.55, true);
	job.finish();
	assert.equal(job.snapshot().status, "done");

	const session = createPlotSessionProgress({ action: "layout", jobId: "job-4" });
	assert.equal(session.snapshot().stage, "compose");
	session.finish();
	assert.equal(session.snapshot().status, "done");
});

test("本地预览与 Origin 渲染边界选择", async () => {
	const { choosePreviewSurface, LOCAL_PREVIEW_BOUNDARY } = await import("../src/plot/preview.js");
	// 只要已有任意 Origin 渲染图，编辑等待期间仍保持在 Origin 真图上，不切回失真的本地草图。
	assert.equal(choosePreviewSurface({ pending: true, hasProfile: true, hasImage: true }), "origin");
	assert.equal(choosePreviewSurface({ pending: true, hasProfile: true, hasImage: true, hasCurrent: true }), "origin");
	assert.equal(choosePreviewSurface({ pending: true, hasImage: true, hasError: true }), "origin");
	assert.equal(choosePreviewSurface({ pending: false, hasImage: true, hasFinal: true }), "origin");
	// 仅在尚未获取 Origin 图时才展示离线本地草图。
	assert.equal(choosePreviewSurface({ pending: true, hasProfile: true }), "local");
	assert.equal(choosePreviewSurface({ pending: false, hasProfile: true }), "local");
	assert.equal(choosePreviewSurface({ pending: true }), "pending");
	assert.match(LOCAL_PREVIEW_BOUNDARY, /不替代 Origin/);
});

test("前端进度组件与轮询适配器可替换数据源、失败时回退", async () => {
	const { PlotStageProgress, createPollingPlotProgressSource, plotProgressFromRecord } = await import("../client/src/plot-progress-view.js");
	assert.equal(typeof PlotStageProgress, "function");
	const event = { type: "plot-progress", status: "running", stage: "render", progress: 0.5, stages: [{ id: "render", status: "running", progress: 0.5 }], message: "渲染中" };
	let calls = 0;
	const source = createPollingPlotProgressSource({
		call: async () => { calls += 1; return { progress: event }; },
		projectId: "project-1",
		recordId: "plot-1",
		getFallback: () => null
	});
	const fresh = await source.refresh();
	assert.equal(calls, 1);
	assert.equal(fresh.status, "running");
	assert.equal(fresh.progress > 0, true);

	let failingCalls = 0;
	const fallback = { type: "plot-progress", status: "failed", stage: "render", stages: [{ id: "render", status: "failed", progress: 0.2, error: "失败" }] };
	const degraded = createPollingPlotProgressSource({
		call: async () => { failingCalls += 1; throw Error("method not found"); },
		projectId: "project-1",
		recordId: "plot-1",
		getFallback: () => fallback
	});
	const first = await degraded.refresh();
	assert.equal(first.status, "failed");
	const second = await degraded.refresh();
	assert.equal(failingCalls, 1, "RPC 不可用后不再重复请求");
	assert.equal(second.status, "failed");

	assert.equal(plotProgressFromRecord({ workflow: { plotProgress: event } }).progress.status, "running");
});

test("启动检测优先 E4 诊断，RPC 缺失时回退连接状态且不抛错", async () => {
	const { loadPlotStartupDiagnostics, normalizeStartupDiagnostics } = await import("../client/src/plot-startup-diagnostics.js");
	const report = { status: "blocked", ok: false, summary: "Origin MCP 未监听", issues: [{ code: "BRIDGE_NOT_RUNNING" }], suggestions: ["启动 GUI 桥接服务"], origin: { product: "2025b" }, bridge: { state: "not_running" } };
	let methods = [];
	const diagnostics = await loadPlotStartupDiagnostics({
		projectId: "project-1",
		useCache: false,
		invoke: async (method) => { methods.push(method); return report; }
	});
	assert.deepEqual(methods, ["plot_origin_diagnostics"]);
	assert.equal(diagnostics.status, "blocked");
	assert.equal(diagnostics.source, "diagnostics");
	assert.equal(diagnostics.suggestions[0], "启动 GUI 桥接服务");

	methods = [];
	const fallback = await loadPlotStartupDiagnostics({
		projectId: "project-1",
		useCache: false,
		invoke: async (method) => {
			methods.push(method);
			if (method === "plot_origin_diagnostics") throw Error("unknown method");
			return { connected: false, error: "桥接未启动", checkedAt: "2026-12-05T00:00:00.000Z" };
		}
	});
	assert.deepEqual(methods, ["plot_origin_diagnostics", "plot_origin_connection"]);
	assert.equal(fallback.status, "blocked");
	assert.equal(fallback.source, "connection");
	assert.match(fallback.summary, /桥接未启动/);

	const failed = await loadPlotStartupDiagnostics({
		projectId: "project-1",
		useCache: false,
		invoke: async () => { throw Error("offline"); }
	});
	assert.equal(failed.status, "unknown");
	assert.equal(failed.source, "error");
	assert.match(failed.summary, /offline/);
	assert.equal(normalizeStartupDiagnostics(null).status, "unknown");
	const nested = normalizeStartupDiagnostics({ connected: false, diagnostic: report });
	assert.equal(nested.status, "blocked");
	assert.equal(nested.source, "diagnostics");
	assert.equal(nested.summary, "Origin MCP 未监听");
});

test("plotQueue 在任务开始/成功/失败时写入稳定进度快照", async () => {
	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	const makeStub = () => ({
		plotStarting: new Set(),
		plotJobs: new Map(),
		plotProgressState: new Map(),
		plotClosed: false,
		plotEntry: async () => ({ workflow: { revision: 0 } }),
		plotStore: async (id, fields) => ({ id, ...fields }),
		get: async () => ({ workflow: { operation: "operation-1" } }),
		update: async () => ({})
	});
	const success = makeStub();
	const started = await plotWorkspaceMethods.plotQueue.call(success, "project-1", "plot-1", "analyzing", async (_signal, progress) => {
		assert.equal(progress.snapshot().status, "running");
		progress.start("parse", "读取数据");
		assert.equal(success.plotProgressState.get("plot-1").stage, "parse");
		progress.update("parse", { progress: 0.5, message: "读取一半" });
		assert.equal(success.plotProgressState.get("plot-1").stages[0].progress, 0.5);
		progress.done("parse", "读取完成");
		assert.equal(success.plotProgressState.get("plot-1").stages[0].status, "done");
	});
	assert.equal(started.record.id, "plot-1");
	await success.plotJobs.get("plot-1").job;
	const completed = success.plotProgressState.get("plot-1");
	assert.equal(completed.status, "done");
	assert.equal(completed.progress, 1);
	assert.equal(completed.stages[0].status, "done");

	const failure = makeStub();
	await plotWorkspaceMethods.plotQueue.call(failure, "project-1", "plot-2", "analyzing", async (_signal, progress) => {
		progress.start("parse", "读取数据");
		throw Error("数据表损坏");
	});
	await failure.plotJobs.get("plot-2").job;
	const failed = failure.plotProgressState.get("plot-2");
	assert.equal(failed.status, "failed");
	assert.equal(failed.stages[0].status, "failed");
	assert.equal(failed.error, "数据表损坏");
});

test("后端暴露进度查询与 E4 启动诊断方法，Cordis 已挂载绘图入口", async () => {
	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	assert.equal(typeof plotWorkspaceMethods.plotProgress, "function");
	assert.equal(typeof plotWorkspaceMethods.plotOriginDiagnostics, "function");
	const text = source("lib/plot-workspace.js");
	assert.match(text, /createPlotRuntimeProgress/);
	assert.match(text, /startOriginDiagnostics/);
	assert.match(text, /progress\?\.start\('parse'/);
	assert.match(text, /progress\?\.done\('compose'/);
	assert.match(source("lib/plot-records.js"), /plotProgressState/);
	assert.match(source("lib/plot-layouts.js"), /action:'layout'/);
	const patch = source("cordis.patch.yml");
	assert.match(patch, /plot-records/);
	assert.match(patch, /plotting-tool|@ibm-lab\/plotting\/tools/);
	assert.doesNotMatch(patch, /origin-mcp/);
});

test("工作台直接读取项目图稿，读取失败显示错误并释放操作锁", () => {
	const text = source("client/src/studio/view.js");
	assert.match(text, /call\('plot_studio'/);
	assert.match(text, /setList\(\(await rpc\(\{ op: 'list' \}\)\).figures\)/);
	assert.match(text, /catch \(e\) \{\s*warn\(String\(e.message \|\| e\)/);
	assert.match(text, /finally \{\s*locked.current = false/);
	assert.doesNotMatch(text, /characterization_list|plot_records_list/);
});
