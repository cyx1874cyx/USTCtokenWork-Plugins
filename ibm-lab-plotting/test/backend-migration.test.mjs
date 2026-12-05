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
