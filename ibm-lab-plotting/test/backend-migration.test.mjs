import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { installHostStubs } from "./helpers/host-stubs.mjs";

installHostStubs();

const root = new URL("../", import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const source = (relative) => readFileSync(path(relative), "utf8");

const MODULES = [
	["../lib/plot-records.js", ["LabPlotRecordsService", "labPlotRecordsDomainSpec"]],
	["../lib/plot-workspace.js", ["plotWorkspaceMethods"]],
	["../lib/plot-images.js", ["plotImageMethods"]],
	["../lib/plot-layouts.js", ["plotLayoutMethods"]],
	["../lib/plotting-tool.js", ["registerPlotEditorTools"]],
	["../lib/origin-mcp.js", ["name", "inject", "apply"]],
	["../src/plot/models.js", ["plotRecordSchema", "todayLocal"]],
	["../src/plot/workspace.js", ["chartCatalog", "plotSpecSchema", "validatePlotSelection", "initialPlot"]],
	["../src/plot/editor.js", ["seriesPalettes", "seriesStyle", "updateSeries"]],
	["../src/plot/image.js", ["imageExtensions", "imageEditSchema", "imageRecordSchema"]],
	["../src/plot/layout.js", ["layoutDocSchema", "layoutRecordSchema", "gridObjects", "outsidePage"]],
	["../src/plot/refinement.js", ["refinementSchema", "applyOriginRefinement", "parseRefinementResponse"]],
	["../src/plot/consistency.js", ["checkOriginConsistency"]]
];

test("迁移模块可加载且保留原导出名", async () => {
	for (const [relative, names] of MODULES) {
		const module = await import(relative);
		for (const name of names) {
			assert.ok(name in module, `${relative} 缺少导出 ${name}`);
		}
	}
});

test("服务域定义与 RPC 方法形状保持", async () => {
	const { labPlotRecordsDomainSpec, LabPlotRecordsService } = await import("../lib/plot-records.js");
	assert.equal(labPlotRecordsDomainSpec.name, "lab_plot_records");
	assert.equal(labPlotRecordsDomainSpec.version, 0);
	assert.ok(labPlotRecordsDomainSpec.tables.plot_records);
	assert.equal(typeof LabPlotRecordsService, "function");
	assert.deepEqual(LabPlotRecordsService.inject, ["storageDomain", "ibmCore"]);

	const origin = await import("../lib/origin-mcp.js");
	assert.equal(origin.name, "lab-origin-mcp");
	assert.deepEqual(origin.inject, ["tools", "ibmRuntime"]);

	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	for (const method of [
		"plotConnection",
		"plotProgress",
		"plotOriginDiagnostics",
		"plotArtifactIndex",
		"plotRecommend",
		"plotPreview",
		"plotRender",
		"plotRefine",
		"plotDiscard",
		"plotEdit",
		"plotRestore"
	]) {
		assert.equal(typeof plotWorkspaceMethods[method], "function", `缺少 plotWorkspaceMethods.${method}`);
	}

	const { plotImageMethods } = await import("../lib/plot-images.js");
	assert.equal(typeof plotImageMethods.plotImageUpload, "function");
	assert.equal(typeof plotImageMethods.plotImageSave, "function");
	assert.equal(typeof plotImageMethods.plotImageArtifact, "function");

	const { plotLayoutMethods } = await import("../lib/plot-layouts.js");
	for (const method of ["plotLayoutCreate", "plotLayoutSave", "plotLayoutRestore", "plotLayoutArtifact"]) {
		assert.equal(typeof plotLayoutMethods[method], "function", `缺少 plotLayoutMethods.${method}`);
	}
});

test("Agent 工具注册函数保留工具名、参数和超时", async () => {
	const { registerPlotEditorTools } = await import("../lib/plotting-tool.js");
	const registered = [];
	registerPlotEditorTools({ tools: { register: (definition) => registered.push(definition) } });

	assert.equal(registered.length, 3);
	const byName = new Map(registered.map((tool) => [tool.name, tool]));
	assert.deepEqual([...byName.keys()].sort(), [
		"lab_plot_editor_apply",
		"lab_plot_editor_state",
		"lab_plot_origin_refine"
	]);
	// 使用本地替身时 parameters 是原始属性表；CI 中真实 defineTool 会编译成 JSON Schema。
	const parameter = (schema, name) => schema.properties ? schema.properties[name] : schema[name];
	const required = (schema, name) => schema.properties
		? (schema.required ?? []).includes(name)
		: parameter(schema, name)?.required === true;

	const state = byName.get("lab_plot_editor_state");
	assert.equal(required(state.parameters, "recordId"), false);
	assert.equal(state.timeoutMs, 120000);

	const apply = byName.get("lab_plot_editor_apply");
	assert.equal(required(apply.parameters, "recordId"), true);
	assert.equal(required(apply.parameters, "patch"), true);
	assert.equal(apply.timeoutMs, 120000);

	const refine = byName.get("lab_plot_origin_refine");
	assert.equal(required(refine.parameters, "recordId"), true);
	assert.equal(refine.timeoutMs, 300000);
});

test("关键 schema 默认值与图表目录保持", async () => {
	const { chartCatalog, plotSpecSchema, validatePlotSelection } = await import("../src/plot/workspace.js");
	assert.equal(chartCatalog.length, 7);
	assert.deepEqual(chartCatalog.map((row) => row.id), [
		"line",
		"line_symbol",
		"scatter",
		"column",
		"bar",
		"box",
		"histogram"
	]);

	const spec = plotSpecSchema.parse({ kind: "line", xCol: 0, yCols: [1] });
	assert.equal(spec.widthCm, 9);
	assert.equal(spec.heightCm, 8);
	assert.equal(spec.showLegend, true);
	assert.deepEqual(spec.layout, { mode: "single", columns: 2, gap: 8, labels: true, panels: [] });

	const profile = {
		columns: [
			{ index: 0, name: "time", type: "number", count: 3, missing: 0, unique: 3, min: 0, max: 2, monotonic: true },
			{ index: 1, name: "signal", type: "number", count: 3, missing: 0, unique: 3, min: 1, max: 3, monotonic: false }
		]
	};
	const selected = validatePlotSelection({ kind: "line", xCol: 0, yCols: [1] }, profile);
	assert.equal(selected.kind, "line");
	assert.deepEqual(selected.yCols, [1]);

	const { imageEditSchema } = await import("../src/plot/image.js");
	assert.deepEqual(imageEditSchema.parse({}).crop, { x: 0, y: 0, w: 1, h: 1 });

	const { layoutDocSchema } = await import("../src/plot/layout.js");
	const doc = layoutDocSchema.parse({});
	assert.equal(doc.page.w, 180);
	assert.equal(doc.page.h, 120);
	assert.deepEqual(doc.objects, []);

	const { plotRecordSchema } = await import("../src/plot/models.js");
	const record = plotRecordSchema.parse({
		id: "plot-1",
		projectId: "project-1",
		topic: "测试图",
		date: "2026-12-05",
		createdAt: "2026-12-05T00:00:00.000Z",
		updatedAt: "2026-12-05T00:00:00.000Z"
	});
	assert.equal(record.source, "manual");
});

test("未改动的迁移源码与母插件逐行一致，仅替换跨包 import", () => {
	const normalize = (value) => value.replaceAll("\r\n", "\n");
	// E5 有意改动了 plot-records / plot-workspace / plot-layouts 以接入四阶段进度，
	// 其余迁移文件继续保持 E2 的逐行一致契约。
	const files = [
		["lib/origin-mcp.js", [['"./capabilities.js"', '"dsh-lab-agent/capabilities"']]],
		["lib/plotting-tool.js", [
			["'./project-context.js'", "'dsh-lab-agent/project-context'"],
			["'../src/json-boundary.js'", "'dsh-lab-agent/json-boundary'"]
		]],
		["lib/plot-images.js", []],
		["src/plot/models.js", [['"../goal-profile.js"', '"dsh-lab-agent/goal-profile"']]],
		["src/plot/workspace.js", []],
		["src/plot/editor.js", []],
		["src/plot/image.js", []],
		["src/plot/layout.js", []],
		["src/plot/refinement.js", []],
		["src/plot/consistency.js", []]
	];

	for (const [relative, replacements] of files) {
		let expected = normalize(source(`../dsh-lab-agent/${relative}`));
		for (const [from, to] of replacements) expected = expected.replaceAll(from, to);
		assert.equal(normalize(source(relative)), expected, `${relative} 与母插件源码不一致`);
	}
});

test("plotRecommend 首次导入启用 autoHeader 并同步识别到的表头行", async () => {
	const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
	const { tmpdir } = await import("node:os");
	const { join } = await import("node:path");
	const { createHash } = await import("node:crypto");
	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	const { plotWorkflowSchema } = await import("../src/plot/workspace.js");

	const dir = mkdtempSync(join(tmpdir(), "ibm-plot-auto-header-"));
	try {
		const rawPath = join(dir, "5txsa0.csv");
		const content = Buffer.from("DateTime,2026/08/13 22:17:26,General conditions\nZ,Z,dz\n1.37E-01,1.37E-01,-1.38E+02\n");
		writeFileSync(rawPath, content);
		const sha256 = createHash("sha256").update(content).digest("hex");

		const inspectCalls = [];
		let row = {
			id: "plot-auto-1",
			projectId: "proj-1",
			workflow: {
				version: 1,
				status: "failed",
				stage: "待识别数据",
				revision: 0,
				headerRow: 0,
				raw: { path: rawPath, fileName: "5txsa0.csv", sha256, byteLength: content.length }
			}
		};

		const host = {
			...plotWorkspaceMethods,
			plotStarting: new Set(),
			plotJobs: new Map(),
			plotClosed: false,
			ctx: {
				get: (name) => name === "ibmRuntime" ? {
					async plot(_projectId, action, payload) {
						inspectCalls.push({ action, payload });
						return {
							sheets: ["数据"],
							sheet: "数据",
							headerRow: payload.autoHeader ? 1 : payload.headerRow,
							rows: 1,
							columns: [
								{ index: 0, name: "Z", type: "number", count: 1, missing: 0, unique: 1, min: 0.137, max: 0.137, monotonic: true },
								{ index: 1, name: "Z.1", type: "number", count: 1, missing: 0, unique: 1, min: 0.137, max: 0.137, monotonic: true },
								{ index: 2, name: "dz", type: "number", count: 1, missing: 0, unique: 1, min: -138, max: -138, monotonic: true }
							],
							sample: [[0.137, 0.137, -138]],
							warnings: [],
							normalizedPath: join(dir, "table.csv")
						};
					}
				} : null
			},
			async plotEntry() { return row; },
			async get() { return row; },
			async plotDirectory() { return dir; },
			async plotSafePath(_projectId, p) { return p; },
			async plotStore(_id, patch) {
				row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, ...patch }) };
				return row;
			}
		};

		await host.plotRecommend({ projectId: "proj-1", id: row.id, initial: true, inspectOnly: true });
		await host.plotJobs.get(row.id)?.job;
		assert.equal(inspectCalls.length, 1);
		assert.equal(inspectCalls[0].action, "inspect");
		assert.equal(inspectCalls[0].payload.autoHeader, true);
		assert.equal(inspectCalls[0].payload.headerRow, 0);
		assert.equal(row.workflow.headerRow, 1);
		assert.equal(row.workflow.profile.headerRow, 1);
		assert.equal(row.workflow.status, "inspected");

		// 用户手动指定表头行时不应触发自动跳行
		await host.plotRecommend({ projectId: "proj-1", id: row.id, headerRow: 0, initial: false, inspectOnly: true });
		await host.plotJobs.get(row.id)?.job;
		assert.equal(inspectCalls.length, 2);
		assert.equal(inspectCalls[1].payload.autoHeader, false);
		assert.equal(inspectCalls[1].payload.headerRow, 0);
		assert.equal(row.workflow.headerRow, 0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("LabPlotRecordsService.remove 校验课题归属并安全删除条目", async () => {
	const { LabPlotRecordsService } = await import("../lib/plot-records.js");
	const records = new Map([["plot-del-1", { id: "plot-del-1", projectId: "proj-a", topic: "demo" }]]);
	const deleted = [];
	const service = Object.create(LabPlotRecordsService.prototype);
	service.plotStarting = new Set();
	service.plotJobs = new Map();
	service.plotPreviews = new Map();
	service.plotPreviewCache = new Map([["proj-a:plot-del-1:v1", {}]]);
	service.plotProgressState = new Map([["plot-del-1", {}]]);
	service.table = {
		get: (id) => records.get(id),
		delete: async (id) => { records.delete(id); deleted.push(id); }
	};

	await assert.rejects(() => service.remove("plot-del-1", "proj-b"), /不属于当前课题/);
	assert.equal(records.has("plot-del-1"), true);

	assert.equal(await service.remove("plot-del-1", "proj-a"), true);
	assert.deepEqual(deleted, ["plot-del-1"]);
	assert.equal(service.plotPreviewCache.size, 0);
	assert.equal(service.plotProgressState.size, 0);
});

test("plotInstallOriginBridge 调用 runtime install-bridge 并清空连接缓存", async () => {
	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	const calls = [];
	const host = {
		...plotWorkspaceMethods,
		plotConnectionCache: { time: Date.now(), result: { connected: false } },
		ctx: {
			ibmCore: { requireProject: (id) => ({ id }) },
			get: (name) => name === "ibmRuntime" ? {
				async plot(projectId, action, payload) {
					calls.push({ projectId, action, payload });
					return { installed: true, version: "0.1.4", appsDir: "C:\\Apps" };
				}
			} : null
		}
	};
	const res = await host.plotInstallOriginBridge({ projectId: "proj-1", force: true });
	assert.equal(res.installed, true);
	assert.equal(res.version, "0.1.4");
	assert.equal(host.plotConnectionCache, null);
	assert.deepEqual(calls, [{ projectId: "proj-1", action: "install-bridge", payload: { force: true } }]);
});

test("plotInstallOriginBridge(launch=true) 自动修复桥接、直接拉起 Origin64.exe 并通过 .ogs 脚本连接就绪", async () => {
	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	const spawned = [];
	const written = [];
	let statusCalls = 0;
	const host = {
		...plotWorkspaceMethods,
		plotConnectionCache: { time: Date.now(), result: { connected: false } },
		ctx: {
			ibmCore: { requireProject: (id) => ({ id }) },
			get: (name) => name === "ibmRuntime" ? {
				async plot(_projectId, action) {
					if (action === "install-bridge") return { installed: true, version: "0.1.4", appsDir: "C:\\Users\\demo\\Apps" };
					if (action === "status") {
						statusCalls += 1;
						if (statusCalls < 3) throw new Error("timed out");
						return { bridgeVersion: "0.1.4", originPid: 4321 };
					}
					throw new Error("unexpected " + action);
				}
			} : null
		}
	};
	const launched = await host.plotInstallOriginBridge({
		projectId: "proj-1",
		force: true,
		launch: true,
		probeOrigin: async () => ({ installed: true, executable: "C:\\Program Files\\OriginLab\\Origin2025b\\Origin64.exe" }),
		exists: (p) => p.endsWith("start_bridge.py"),
		launcherDir: "C:\\Temp",
		writeLauncher: async (p, content) => { written.push({ p, content }); },
		spawnOrigin: (exe, args, opts) => {
			spawned.push({ exe, args, opts });
			return { on() {}, unref() {} };
		},
		pollAttempts: 5,
		pollIntervalMs: 50
	});
	assert.equal(launched.launched, true);
	assert.equal(launched.connected, true);
	assert.equal(launched.originInstalled, true);
	assert.equal(launched.bridgeVersion, "0.1.4");
	assert.equal(written.length, 1);
	assert.match(written[0].content, /run -pyf ".*start_bridge\.py";/);
	assert.equal(spawned.length, 1);
	assert.equal(spawned[0].exe, "C:\\Program Files\\OriginLab\\Origin2025b\\Origin64.exe");
	assert.equal(spawned[0].args[0], "-rs");
	assert.match(spawned[0].args[1], /^run\.section\([^\s]+ibm_origin_start\.ogs,Main\);$/);
	assert.equal(spawned[0].opts.detached, true);
	assert.equal(spawned[0].opts.cwd, "C:\\Program Files\\OriginLab\\Origin2025b");

	// 未安装 Origin 时不拉起进程，直接返回 originInstalled=false
	statusCalls = 0;
	const notInstalled = await host.plotInstallOriginBridge({
		projectId: "proj-1",
		force: true,
		launch: true,
		probeOrigin: async () => ({ installed: false, executable: null }),
		spawnOrigin: () => { throw new Error("should not spawn"); }
	});
	assert.equal(notInstalled.launched, false);
	assert.equal(notInstalled.originInstalled, false);
});
