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

function initialRow() {
	return {
		id: "plot-arrange-1",
		projectId: "proj-1",
		topic: "测试图",
		workflow: plotWorkflowSchema.parse({
			version: 1, status: "editing", stage: "Origin 最终图已生成，请核对", revision: 3,
			headerRow: 0, raw, profile, spec, renderedSpec: spec, draft
		})
	};
}

function agentHandle({ patches = [], events = [], messages, onFollowup = null }) {
	return {
		agent: {
			followup(message) {
				messages.push(message);
				const patch = patches.length ? patches.shift() : {};
				onFollowup?.(patch);
				events.push({ type: "assistant/message", data: { message: { content: [{ type: "text", text: JSON.stringify({ reason: "调整", patch }) }] } } });
				events.push({ type: "turn/end", data: { reason: { kind: "completed" } } });
			},
			async whenIdle() {},
			session: { snapshotEvents: () => events }
		},
		async dispose() {}
	};
}

function arrangeHost({ withModel = true, patches = [], fakeRender = false } = {}) {
	let row = initialRow();
	const events = [];
	const restrictCalls = [], messages = [];
	const agents = {
		async create({ setup }) {
			const ctx = {
				tools: { restrict(filter) { restrictCalls.push(filter.allow); }, presentAs() {} },
				systemPrompt: { section() {}, getSectionOrder() { return 1; } }
			};
			setup(ctx);
			return agentHandle({
				patches,
				events, messages,
				onFollowup: fakeRender ? (patch) => {
					if (!Object.keys(patch).length) return;
					const merged = { ...row.workflow.renderedSpec, ...patch };
					row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, spec: merged, renderedSpec: merged, revision: row.workflow.revision + 1 }) };
				} : null
			});
		}
	};
	const host = {
		...plotWorkspaceMethods,
		plotClosed: false,
		plotStarting: new Set(),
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
	if (fakeRender) {
		host.plotRender = async ({ spec: next }) => {
			row = { ...row, workflow: plotWorkflowSchema.parse({ ...row.workflow, spec: next, renderedSpec: next, status: "editing", stage: "Origin 最终图已生成，请核对", revision: row.workflow.revision + 1 }) };
			return { record: row };
		};
	}
	return { host, restrictCalls, messages };
}

test("未配置 AI 模型时跳过自动完善并说明原因", async () => {
	const { host } = arrangeHost({ withModel: false });
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "skipped");
	assert.equal(host.row().workflow.autoStyle.status, "skipped");
	assert.match(host.row().workflow.autoStyle.reason, /未配置 AI 模型/);
});

test("自动完善不向 Agent 开放工具，仅要求返回 JSON 补丁", async () => {
	const { host, restrictCalls } = arrangeHost();
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "skipped");
	assert.deepEqual(restrictCalls[0], []);
	assert.equal(host.row().workflow.autoStyle.status, "skipped");
	assert.match(host.row().workflow.autoStyle.reason, /可直接使用/);
});

test("Agent 返回标题与坐标轴补丁后自动重绘并标记已应用", async () => {
	const { host } = arrangeHost({ fakeRender: true, patches: [{ title: "电流随时间变化", yLabel: "电流 (A)", yAxis: { scale: "linear", min: 0, max: 12, step: 4, decimals: 1 } }, {}] });
	const result = await host.plotAutoArrange({ projectId: "proj-1", id: "plot-arrange-1" });
	assert.equal(result.status, "applied");
	const workflow = host.row().workflow;
	assert.equal(workflow.autoStyle.status, "applied");
	assert.match(workflow.stage, /可直接使用的图稿/);
	assert.equal(workflow.renderedSpec.title, "电流随时间变化");
	assert.equal(workflow.renderedSpec.yLabel, "电流 (A)");
	assert.equal(workflow.renderedSpec.yAxis.max, 12);
	assert.equal(workflow.renderedSpec.yAxis.decimals, 1);
});

test("自动完善期间拒绝用户保存、数据映射修改与手动编辑", async () => {
	const { host } = arrangeHost();
	host.row().workflow = plotWorkflowSchema.parse({ ...host.row().workflow, autoStyle: { status: "running", at: new Date().toISOString() } });
	await assert.rejects(() => host.plotRender({ projectId: "proj-1", id: "plot-arrange-1", spec, revision: 3, save: true }), /自动排版/);
	await assert.rejects(() => host.plotRender({ projectId: "proj-1", id: "plot-arrange-1", spec: { ...spec, kind: "scatter" }, revision: 3 }), /数据映射/);
	await assert.rejects(() => host.plotEdit({ projectId: "proj-1", id: "plot-arrange-1", spec, revision: 3 }), /自动排版/);
	await assert.rejects(() => host.plotDiscard({ projectId: "proj-1", id: "plot-arrange-1", revision: 3 }), /自动排版/);
});

test("客户端在完善期间显示忙碌状态与提示", async () => {
	const source = readFileSync(fileURLToPath(new URL("../client/src/components-plotting.js", import.meta.url)), "utf8");
	assert.match(source, /const workflowBusy=w=>busyStatus\.has\(w\?\.status\)\|\|w\?\.autoStyle\?\.status==='running'/);
	assert.match(source, /AI 正在分析数据结构并整理补充提问/);
});

const {figureBrief,designCandidate}=await import('../lib/figure-design.js');
const {plotSpecSchema}=await import('../src/plot/workspace.js');

test('设计建议使用实际选中列、模板和图型，示例可通过 Origin 配置校验',()=>{
 const wide={...profile,columns:Array.from({length:21},(_,i)=>column(i,'Sample_'+i))};
 for(const kind of ['line','line_symbol','scatter','bar','column','histogram','box']){
  const current=plotSpecSchema.parse({...spec,kind,yCols:kind==='histogram'?[20]:[19,20]});
  const brief=figureBrief(current,wide,'journal-example');
  assert.match(brief,/journal-example/);
  assert.match(brief,/Sample_20/);
  assert.doesNotMatch(brief,/Sample_13/);
  const patch=JSON.parse(brief.split('\n').find(line=>line.startsWith('可选系列')).split('。').at(-1));
  assert.deepEqual(designCandidate(current,patch,wide).yCols,current.yCols);
 }
});

test('局部修改保留模板与系列设置，防止隐藏数据、改尺度和分箱',()=>{
 const current=plotSpecSchema.parse({...spec,series:[{column:1,label:'Sample',symbolKind:3}]});
 const result=designCandidate(current,{series:[{column:1,color:'#16639A'}],xAxis:{step:2}},profile);
 assert.equal(result.xAxis.tickSize,32);
 assert.equal(result.series[0].label,'Sample');
 assert.equal(result.series[0].symbolKind,3);
 for(const patch of [{yAxis:{max:8}},{xAxis:{scale:'log10'}},{series:[{column:1,visible:false}]},{series:[{column:1,opacity:0}]}])
  assert.throws(()=>designCandidate(current,patch,profile));
 assert.throws(()=>designCandidate({...current,kind:'histogram'},{series:[{column:1,binWidth:2}]},profile),/分箱/);
 const positive={...profile,columns:[column(0,'t'),{...column(1,'i'),min:5}]};
 assert.throws(()=>designCandidate({...current,kind:'bar'},{xAxis:{min:4}},positive),/零基线/);
});

test('裁掉数据的补丁触发重试，第二次返回的样式生效',async()=>{
 const {host}=arrangeHost({fakeRender:true,patches:[{yAxis:{max:4}},{series:[{column:1,color:'#16639A'}]},{}]});
 const result=await host.plotAutoArrange({projectId:'proj-1',id:'plot-arrange-1'});
 assert.equal(result.status,'applied');
 assert.equal(host.row().workflow.renderedSpec.series[0].color,'#16639A');
 assert.notEqual(host.row().workflow.renderedSpec.yAxis.max,4);
});

test('自动读图使用设计 Skill，不混入手动排版工具，复核只针对新图',async()=>{
 const {host,messages}=arrangeHost({fakeRender:true,patches:[{lineWidth:2},{}]});
 await host.plotAutoArrange({projectId:'proj-1',id:'plot-arrange-1'});
 const prompts=messages.map(message=>JSON.stringify(message));
 assert.match(prompts[0],/第一眼看数据/);
 assert.match(prompts[0],/点线图/);
 assert.match(prompts[0],/不支持读图/);
 assert.doesNotMatch(prompts[0],/lab_plot_editor_apply|read_image/);
 assert.match(prompts[1],/仅修正剩余问题/);
});

test('参考模式两轮都同时提供初稿与截图，保护尺寸、图例和轴标题',async()=>{
 const {host,messages}=arrangeHost({patches:[{widthCm:17,xLabel:'论文轴',series:[{column:1,label:'论文组',color:'#114488'}]},{}]});
 const original=host.ctx.get;
 host.ctx.get=name=>name==='llm'?{resolveModelInfo:async()=>({inputModalities:['image']})}:name==='attachments'?{saveImages:async()=>[{id:'draft-png'}]}:original(name);
 host.plotArtifactFile=async()=>({buffer:Buffer.from('draft')});
 host.plotRender=async({spec})=>host.plotStore(null,{renderedSpec:spec,spec});
 const result=await host.plotAutoArrange({projectId:'proj-1',id:'plot-arrange-1',reference:{id:'paper-png'}});
 assert.equal(result.status,'applied');
 assert.equal(messages.length,2);
 for(const message of messages)assert.match(JSON.stringify(message),/draft-png.*paper-png/);
 const styled=host.row().workflow.renderedSpec;
 assert.equal(styled.widthCm,9);
 assert.equal(styled.xLabel,'Time');
 assert.equal(styled.series[0].label,undefined);
 assert.equal(styled.series[0].color,'#114488');
});

test("详情重绘即使没有样式补丁也生成独立草稿，保留已保存工程", async () => {
	const { host } = arrangeHost();
	const { projectId, id, workflow } = host.row();
	await host.plotStore(id, { saved: draft, savedSpec: workflow.spec, status: "completed" });
	const request = { projectId, id, revision: workflow.revision, redraw: true };
	await assert.rejects(host.plotCompose({ ...request, revision: 2 }), /更新/);
	host.plotRender = async ({ spec, save }) => {
		assert.ok(!save);
		await host.plotStore(id, { spec, renderedSpec: spec, draft: { ...draft, origin: artifact("new.opju") }, revision: 4, status: "editing" });
	};
	const { record } = await host.plotCompose(request);
	assert.equal(record.workflow.autoStyle.status, "running");
	const { job } = host.plotArrangeJobs.get(id);
	await assert.rejects(host.plotCompose(request), /自动排版/);
	assert.equal((await job).status, "applied");
	assert.equal(host.row().workflow.saved.origin.path, draft.origin.path);
	assert.equal(host.row().workflow.draft.origin.fileName, "new.opju");
	assert.equal(host.plotArrangeJobs.size, 0);
});

test("未配置模型时拒绝重绘，不修改现有图稿", async () => {
	const { host } = arrangeHost({ withModel: false });
	const { projectId, id, workflow } = host.row();
	await assert.rejects(host.plotCompose({ projectId, id, revision: workflow.revision, redraw: true }), /配置 AI 模型/);
	assert.equal(host.row().workflow, workflow);
});
