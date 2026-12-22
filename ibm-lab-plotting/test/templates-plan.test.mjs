import assert from "node:assert/strict";
import { test } from "node:test";

const { PLOT_TEMPLATES, DEFAULT_TEMPLATE_ID, plotTemplateById } = await import("../src/plot/templates.js");
const { buildPlanSpec, mergeStylePatch, normalizePlan, planRecommendationPrompt, defaultSelection } = await import("../src/plot/plan.js");
const { plotStylePatchSchema, selectionChartChoices, validateSelection } = await import("../src/plot/workspace.js");

const column = (index, name, type = "number", extra = {}) => ({
	index,
	name,
	type,
	count: 3,
	missing: 0,
	unique: 3,
	min: type === "number" ? 0 : null,
	max: type === "number" ? 10 : null,
	monotonic: type === "number",
	...extra
});
const profile = {
	rows: 3,
	columns: [column(0, "Time"), column(1, "Current"), column(2, "Voltage"), column(3, "Sample", "category")]
};
const selection = { xCol: 0, yCols: [1, 2] };

test("模板目录包含课题组标准与期刊预设，默认使用课题组标准", () => {
	assert.equal(DEFAULT_TEMPLATE_ID, "ibm-standard");
	assert.equal(PLOT_TEMPLATES.filter((row) => row.source === "group").length, 1);
	assert.ok(PLOT_TEMPLATES.filter((row) => row.source === "journal").length >= 6);
	const group = plotTemplateById("ibm-standard");
	assert.equal(group.specPatch.widthCm, 9);
	assert.equal(group.specPatch.pageFit, "tight");
	assert.equal(group.specPatch.fontSize, 32);
	assert.equal(group.specPatch.titleSize, 36);
	assert.equal(group.specPatch.xAxis.tickSize, 32);
	assert.equal(group.specPatch.yAxis.tickSize, 32);
	assert.equal(group.exportSettings.dpi, 600);
	const nature = plotTemplateById("nature-single");
	assert.equal(nature.specPatch.widthCm, 8.9);
	assert.equal(nature.specPatch.fontSize, 8);
	assert.equal(nature.specPatch.xAxis.tickSize, 8);
});

test("样式补丁白名单拒绝坐标范围与数据字段", () => {
	assert.equal(plotStylePatchSchema.safeParse({ legendX: 0.2 }).success, true);
	assert.equal(plotStylePatchSchema.safeParse({ scale: "log10" }).success, false);
	assert.equal(plotStylePatchSchema.safeParse({ min: 0 }).success, false);
	assert.equal(plotStylePatchSchema.safeParse({ title: "改写标题" }).success, false);
	assert.equal(plotStylePatchSchema.safeParse({ annotations: [] }).success, false);
});

test("方案合成应用模板与 AI 样式，并从数据生成轴范围", () => {
	const { plan, template } = normalizePlan({
		kind: "line_symbol",
		xCol: 0,
		yCols: [1],
		templateId: "nature-single",
		style: { legendX: 0.2, lineWidth: 2.5, series: [{ column: 1, color: "#FF0000" }] }
	}, profile, selection);
	const { spec, exportSettings } = buildPlanSpec({ profile, plan, template, topic: "测试图" });
	assert.equal(spec.title, "测试图");
	assert.equal(spec.xLabel, "Time");
	assert.equal(spec.yLabel, "Current");
	assert.equal(spec.widthCm, 8.9);
	assert.equal(spec.legendX, 0.2);
	assert.equal(spec.lineWidth, 2.5);
	assert.equal(spec.series.find((row) => row.column === 1).color, "#FF0000");
	assert.equal(spec.xAxis.min, 0);
	assert.equal(spec.xAxis.max, 10);
	assert.equal(exportSettings.dpi, 600);
});

test("模板决定画布与字号，AI 样式不能覆盖", () => {
	const { plan, template } = normalizePlan({
		kind: "line_symbol",
		xCol: 0,
		yCols: [1],
		templateId: "ibm-standard",
		style: { fontSize: 8, titleSize: 9, widthCm: 20, heightCm: 15, pageFit: "border", xAxis: { tickSize: 10, color: "#333333" } }
	}, profile, selection);
	const { spec } = buildPlanSpec({ profile, plan, template, topic: "测试图" });
	assert.equal(spec.widthCm, 9);
	assert.equal(spec.heightCm, 8);
	assert.equal(spec.fontSize, 32);
	assert.equal(spec.titleSize, 36);
	assert.equal(spec.pageFit, "tight");
	assert.equal(spec.xAxis.tickSize, 32);
	assert.equal(spec.xAxis.tickFont, "Arial");
	assert.equal(spec.xAxis.color, "#333333");
});

test("方案归一化把列限制在第一步选择内，并跳过无效样式", () => {
	const { plan, warning } = normalizePlan({
		kind: "line",
		xCol: 0,
		yCols: [1, 2, 99],
		templateId: "missing-template",
		style: { legendX: 0.3, title: "不允许" }
	}, profile, selection);
	assert.deepEqual(plan.yCols, [1, 2]);
	assert.equal(plan.templateId, "ibm-standard");
	assert.match(warning, /Y 列/);
	assert.match(warning, /模板/);
	assert.match(warning, /样式/);
	assert.equal(plan.style, undefined);

	const histogram = normalizePlan({ kind: "histogram", yCols: [1, 2] }, profile, selection);
	assert.deepEqual(histogram.plan.yCols, [1]);
	assert.equal(histogram.plan.xCol, undefined);

	const box = normalizePlan({ kind: "box", xCol: 0, yCols: [1, 2] }, profile, selection);
	assert.equal(box.plan.xCol, undefined);
});

test("第一步选择校验与图型过滤", () => {
	assert.throws(() => validateSelection({ xCol: 0, yCols: [3] }, profile), /数值列/);
	assert.throws(() => validateSelection({ xCol: 1, yCols: [1] }, profile), /X 列/);
	assert.deepEqual(validateSelection(selection, profile), { xCol: 0, yCols: [1, 2] });
	const choices = selectionChartChoices(profile, [], selection);
	assert.ok(choices.length > 0);
	assert.ok(choices.every((choice) => choice.yCols.every((col) => [1, 2].includes(col))));
	assert.equal(choices.some((choice) => choice.kind === "histogram" && choice.yCols.length === 1), true);

	const categorySelection = { xCol: 3, yCols: [1, 2] };
	const categoryChoices = selectionChartChoices(profile, [], categorySelection);
	assert.equal(categoryChoices.some((choice) => ["line", "line_symbol", "scatter"].includes(choice.kind)), false);

	const noX = selectionChartChoices(profile, [], { yCols: [1, 2] });
	assert.ok(noX.length > 0);
	assert.ok(noX.every((choice) => ["box", "histogram", "violin", "heatmap"].includes(choice.kind)));
});

test("推荐提示包含模板目录与已选列，不包含本地路径", () => {
	const prompt = planRecommendationPrompt({ ...profile, normalizedPath: "/private/data.csv", normalizedSha256: "a".repeat(64) }, "观察变化", selection);
	assert.match(prompt, /ibm-standard/);
	assert.match(prompt, /nature-single/);
	assert.match(prompt, /<selection>/);
	assert.equal(prompt.includes("/private/data.csv"), false);
	assert.equal(prompt.includes("a".repeat(64)), false);
});

test("默认选择按类别优先或数值列生成", () => {
	assert.deepEqual(defaultSelection(profile), { xCol: 3, yCols: [0, 1, 2] });
	const numericOnly = { columns: [column(0, "X"), column(1, "Y")] };
	assert.deepEqual(defaultSelection(numericOnly), { xCol: 0, yCols: [1] });
});

test("局部样式补丁按列合并系列，不覆盖其他系列", () => {
	const spec = { series: [{ column: 1, color: "#000000" }, { column: 2, color: "#0000FF" }] };
	const next = mergeStylePatch(spec, { series: [{ column: 1, lineWidth: 4 }] });
	assert.equal(next.series.find((row) => row.column === 1).color, "#000000");
	assert.equal(next.series.find((row) => row.column === 1).lineWidth, 4);
	assert.equal(next.series.find((row) => row.column === 2).color, "#0000FF");
});
