import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
const { plotWorkflowSchema } = await import("../src/plot/workspace.js");

const column = (index, name, type = "number") => ({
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
	columns: [column(0, "Time"), column(1, "Current")],
	sample: [[1, 2]],
	warnings: [],
	normalizedPath: "C:/proj/科研绘图/data.csv"
};
const raw = { path: "C:/proj/科研绘图/raw.csv", fileName: "raw.csv", sha256: "a".repeat(64), byteLength: 10 };
const artifact = (name) => ({ path: `C:/proj/科研绘图/${name}`, fileName: name, sha256: "b".repeat(64), byteLength: 10 });
const draft = { preview: artifact("preview.png"), pdf: artifact("plot.pdf"), origin: artifact("plot.opju") };
const spec = {
	kind: "line_symbol", xCol: 0, yCols: [1], title: "测试图", xLabel: "Time", yLabel: "Current",
	widthCm: 9, heightCm: 8, fontSize: 32, titleSize: 36, pageFit: "tight", showLegend: true,
	xAxis: { scale: "linear", tickSize: 32 }, yAxis: { scale: "linear", tickSize: 32 }
};

function arrangeHost({ withModel = true, onFollowup = null } = {}) {
	let row = {
		id: "plot-arrange-1",
		projectId: "proj-1",
		topic: "测试图",
		workflow: plotWorkflowSchema.parse({
			version: 1, status: "editing", stage: "Origin 最终图已生成，请核对", revision: 3,
			headerRow: 0, raw, profile, spec, renderedSpec: spec, draft
		})
	};
	const restrictCalls = [];
	const agents = {
		async create({ setup }) {
			const ctx = {
				tools: { restrict(filter) { restrictCalls.push(filter.allow); }, presentAs() {} },
				systemPrompt: { section() {}, getSectionOrder() { return 1; } }
			};
			setup(ctx);
			return {
				agent: { followup() { onFollowup?.((patch) => { row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, ...patch }) }; }); }, async whenIdle() {} },
				async dispose() {}
			};
		}
	};
	const host = {
		...plotWorkspaceMethods,
		plotClosed: false,
		plotJobs: new Map(),
		plotArrangeJobs: new Map(),
		async plotEntry() { return row; },
		async get() { return row; },
		async plotStore(_id, patch) {
			row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, ...patch }) };
			return row;
		},
		ctx: {
			get(name) {
				if (name === "agents") return withModel ? agents : undefined;
				if (name === "agentDefaultModel") return withModel ? { currentSelection: () => ({ provider: "p", model: "m" }) } : undefined;
				return undefined;
			},
			ibmCore: { requireProject() { return { workspacePath: "C:/proj" }; } }
		},
		row: () => row
	};
	return { host, restrictCalls };
}

test("未配置 AI 模型时跳过自动排版并说明原因", async () => {
	const { host } = arrangeHost({ withModel: false });
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "skipped");
	assert.equal(host.row().workflow.autoStyle.status, "skipped");
	assert.match(host.row().workflow.autoStyle.reason, /未配置 AI 模型/);
});

test("自动排版只向受限 Agent 开放读取状态、应用修改与读图工具", async () => {
	const { host, restrictCalls } = arrangeHost();
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "skipped");
	assert.deepEqual(restrictCalls[0], ["lab_plot_editor_state", "lab_plot_editor_apply", "read_image"]);
	assert.equal(host.row().workflow.autoStyle.status, "skipped");
	assert.match(host.row().workflow.autoStyle.reason, /未发现/);
	assert.equal(host.row().workflow.status, "editing");
});

test("Agent 修改图稿后标记自动排版已应用", async () => {
	const { host } = arrangeHost({ onFollowup: (mutate) => mutate({ renderedSpec: { ...spec, legendX: 0.3 }, stage: "Origin 最终图已生成，请核对" }) });
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "applied");
	assert.equal(host.row().workflow.autoStyle.status, "applied");
	assert.match(host.row().workflow.stage, /AI 已自动完成排版/);
	assert.equal(host.row().workflow.renderedSpec.legendX, 0.3);
});

test("自动排版期间拒绝用户保存与手动修改", async () => {
	const { host } = arrangeHost();
	host.row().workflow = plotWorkflowSchema.parse({ ...host.row().workflow, autoStyle: { status: "running", at: new Date().toISOString() } });
	await assert.rejects(() => host.plotRender({ projectId: "proj-1", id: "plot-arrange-1", spec, revision: 3, save: true }), /自动排版/);
	await assert.rejects(() => host.plotRender({ projectId: "proj-1", id: "plot-arrange-1", spec: { ...spec, title: "改写标题" }, revision: 3 }), /只能调整版式/);
	await assert.rejects(() => host.plotEdit({ projectId: "proj-1", id: "plot-arrange-1", spec, revision: 3 }), /自动排版/);
	await assert.rejects(() => host.plotDiscard({ projectId: "proj-1", id: "plot-arrange-1", revision: 3 }), /自动排版/);
});

test("客户端在自动排版期间显示忙碌状态与提示", async () => {
	const source = readFileSync(fileURLToPath(new URL("../client/src/components-plotting.js", import.meta.url)), "utf8");
	assert.match(source, /const workflowBusy=w=>busyStatus\.has\(w\?\.status\)\|\|w\?\.autoStyle\?\.status==='running'/);
	assert.match(source, /AI 正在读图并按课题组规范调整版式/);
});
