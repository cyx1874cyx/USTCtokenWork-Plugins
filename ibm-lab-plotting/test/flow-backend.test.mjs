import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
const { plotWorkflowSchema } = await import("../src/plot/workspace.js");

const column = (index, name, type) => ({
	index,
	name,
	type,
	count: 3,
	missing: 0,
	unique: 3,
	min: type === "number" ? 0 : null,
	max: type === "number" ? 10 : null,
	monotonic: type === "number"
});
const profile = {
	sheets: ["数据"],
	sheet: "数据",
	headerRow: 0,
	rows: 3,
	columns: [column(0, "Time", "number"), column(1, "Current", "number"), column(2, "Voltage", "number"), column(3, "Sample", "category")],
	sample: [[1, 2, 3, "a"]],
	warnings: [],
	normalizedPath: "C:/proj/科研绘图/data.csv"
};
const raw = { path: "C:/proj/科研绘图/raw.csv", fileName: "raw.csv", sha256: "a".repeat(64), byteLength: 10 };

function hostWith(initial) {
	let row = initial;
	const host = {
		...plotWorkspaceMethods,
		plotStarting: new Set(),
		plotJobs: new Map(),
		plotClosed: false,
		async plotEntry() { return row; },
		async get() { return row; },
		async plotStore(_id, patch) {
			row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, ...patch }) };
			return row;
		},
		async plotRender(args) {
			host.renderCalls.push(args);
			return { record: row };
		},
		renderCalls: []
	};
	return { host, rowRef: () => row };
}

test("plotSelect 保存第一步的 X/Y 选择并拒绝无效列", async () => {
	const { host, rowRef } = hostWith({
		id: "plot-flow-1",
		projectId: "proj-1",
		topic: "测试图",
		workflow: { version: 1, status: "inspected", stage: "数据预览已就绪", revision: 0, headerRow: 0, raw, profile }
	});
	const result = await host.plotSelect({ projectId: "proj-1", id: "plot-flow-1", xCol: 0, yCols: [1, 2], intent: "观察变化" });
	assert.deepEqual(result.record.workflow.selection, { sheet: "数据", headerRow: 0, xCol: 0, yCols: [1, 2], intent: "观察变化" });
	assert.equal(rowRef().workflow.status, "inspected");

	await assert.rejects(() => host.plotSelect({ projectId: "proj-1", id: "plot-flow-1", xCol: 0, yCols: [3] }), /数值列/);
	await assert.rejects(() => host.plotSelect({ projectId: "proj-1", id: "plot-flow-1", xCol: 1, yCols: [1] }), /X 列/);
	await assert.rejects(() => host.plotSelect({ projectId: "proj-1", id: "plot-flow-1", sheet: "其他", xCol: 0, yCols: [1] }), /工作表/);
});

test("plotCompose 应用模板与 AI 样式后交给渲染队列", async () => {
	const { host, rowRef } = hostWith({
		id: "plot-flow-2",
		projectId: "proj-1",
		topic: "测试图",
		workflow: {
			version: 1, status: "recommended", stage: "请选择图型与模板", revision: 2, headerRow: 0, raw, profile,
			selection: { xCol: 0, yCols: [1, 2], intent: "" }
		}
	});
	await host.plotCompose({
		projectId: "proj-1", id: "plot-flow-2", revision: 2,
		plan: { kind: "line_symbol", xCol: 0, yCols: [1, 2], templateId: "ibm-standard", style: { legendX: 0.2, series: [{ column: 1, color: "#FF0000" }] } }
	});
	const row = rowRef();
	assert.equal(row.workflow.plan.templateId, "ibm-standard");
	assert.equal(row.workflow.exportSettings.dpi, 600);
	assert.equal(row.workflow.spec.widthCm, 9);
	assert.equal(row.workflow.spec.pageFit, "tight");
	assert.equal(row.workflow.spec.legendX, 0.2);
	assert.equal(row.workflow.spec.series.find((item) => item.column === 1).color, "#FF0000");
	assert.equal(row.workflow.spec.yLabel, "Value");
	assert.equal(host.renderCalls.length, 1);
	assert.equal(host.renderCalls[0].revision, 3);
	assert.equal(host.renderCalls[0].spec.kind, "line_symbol");
});

test("plotCompose 拒绝过期 revision 与超出已选列的图型", async () => {
	const { host } = hostWith({
		id: "plot-flow-3",
		projectId: "proj-1",
		topic: "测试图",
		workflow: {
			version: 1, status: "recommended", stage: "请选择图型与模板", revision: 1, headerRow: 0, raw, profile,
			selection: { xCol: 0, yCols: [1, 2], intent: "" }
		}
	});
	await assert.rejects(() => host.plotCompose({ projectId: "proj-1", id: "plot-flow-3", revision: 0, plan: { kind: "line", xCol: 0, yCols: [1] } }), /条目已更新/);
	await assert.rejects(() => host.plotCompose({ projectId: "proj-1", id: "plot-flow-3", revision: 1, plan: { kind: "line", xCol: 3, yCols: [1] } }), /数值列/);
	assert.equal(host.renderCalls.length, 0);
});

function inspectHostWith(sheetProfiles) {
	const workspace = sheetProfiles.workspace;
	const inspectArgs = [];
	const runtime = {
		async plot(_projectId, action, args) {
			assert.equal(action, "inspect");
			inspectArgs.push(args);
			const sheet = args.sheet ?? "数据";
			return { ...sheetProfiles.build(sheet), sheet, headerRow: args.headerRow };
		}
	};
	const { host, rowRef } = hostWith(sheetProfiles.row);
	host.ctx = {
		get: (name) => name === "ibmRuntime" ? runtime : undefined,
		ibmCore: {
			requireProject() {},
			async ensureProjectWorkspace() { return { path: workspace }; }
		}
	};
	return { host, rowRef, inspectArgs };
}

async function inspectFixture() {
	const workspace = await mkdtemp(join(tmpdir(), "plot-flow-"));
	const source = join(workspace, "raw.csv");
	await writeFile(source, "a,b\n1,2\n");
	const data = await readFile(source);
	return {
		workspace,
		row: {
			id: "plot-flow-4",
			projectId: "proj-1",
			topic: "测试图",
			workflow: {
				version: 1, status: "inspected", stage: "数据预览已就绪", revision: 0, headerRow: 0,
				raw: { path: source, fileName: "raw.csv", sha256: createHash("sha256").update(data).digest("hex"), byteLength: data.length },
				profile
			}
		}
	};
}

test("plotRecommend 省略工作表时沿用已确认的 profile 工作表", async () => {
	const fixture = await inspectFixture();
	const { host, rowRef, inspectArgs } = inspectHostWith({
		...fixture,
		build: (sheet) => ({ ...profile, sheets: ["数据", "第二页"], sheet, normalizedPath: "C:/proj/科研绘图/data-2.csv" }),
		row: { ...fixture.row, workflow: { ...fixture.row.workflow, profile: { ...profile, sheets: ["数据", "第二页"], sheet: "第二页" }, selection: { xCol: 0, yCols: [1], intent: "" } } }
	});
	try {
		await host.plotRecommend({ projectId: "proj-1", id: "plot-flow-4", inspectOnly: true });
		await host.plotJobs.get("plot-flow-4")?.job;
		assert.equal(inspectArgs[0].sheet, "第二页");
		assert.equal(rowRef().workflow.profile.sheet, "第二页");
		assert.deepEqual(rowRef().workflow.selection.yCols, [1]);
	} finally {
		await rm(fixture.workspace, { recursive: true, force: true });
	}
});

test("plotRecommend 预览新工作表时清除不再兼容的旧选择而不是拒绝预览", async () => {
	const fixture = await inspectFixture();
	const { host, rowRef } = inspectHostWith({
		...fixture,
		build: (sheet) => sheet === "新表"
			? { ...profile, columns: [column(0, "Name", "category"), column(1, "Label", "category")], sheet }
			: profile,
		row: { ...fixture.row, workflow: { ...fixture.row.workflow, selection: { xCol: 0, yCols: [1], intent: "" } } }
	});
	try {
		await host.plotRecommend({ projectId: "proj-1", id: "plot-flow-4", sheet: "新表", headerRow: 0, inspectOnly: true });
		await host.plotJobs.get("plot-flow-4")?.job;
		assert.equal(rowRef().workflow.profile.sheet, "新表");
		assert.equal(rowRef().workflow.status, "inspected");
		assert.equal(rowRef().workflow.selection, undefined);
	} finally {
		await rm(fixture.workspace, { recursive: true, force: true });
	}
});

test("client 确认数据列后请求推荐时带上已确认的工作表", async () => {
	const source = await readFile(fileURLToPath(new URL("../client/src/components-plotting.js", import.meta.url)), "utf8");
	assert.match(source, /plot_workspace_recommend[^\n]+sheet:profile\?\.sheet,headerRow:w\.headerRow/);
});
