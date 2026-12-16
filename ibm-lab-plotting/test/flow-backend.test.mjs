import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const { plotWorkspaceMethods, openPlotCopy } = await import("../lib/plot-workspace.js");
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

test("client 确认数据列时带上工作表，第二步无需推荐请求", async () => {
	const source = await readFile(fileURLToPath(new URL("../client/src/components-plotting.js", import.meta.url)), "utf8");
	assert.match(source, /plot_workspace_select[^\n]+sheet:profile\.sheet,headerRow:w\.headerRow/);
	const choose=source.slice(source.indexOf('const choose=()=>void run'),source.indexOf('const begin=()=>void run',source.indexOf('const choose=()=>void run')));
	assert.match(choose,/setStep\(2\)/);
	assert.doesNotMatch(choose,/plot_workspace_recommend/);
	assert.match(source,/onCompose\(reference\?undefined:/);
	assert.match(source,/!reference&&h\('div',\{className:'ib-plot-templates'/);
});

const {referencePlan}=await import('../lib/plot-reference.js');
const {selectionChartChoices}=await import('../src/plot/workspace.js');
const referenceBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
function referenceHost(answer,visual=true){
 const {host,rowRef}=hostWith({id:'ref',projectId:'p',topic:'测量',workflow:{
  version:1,status:'inspected',stage:'ready',revision:2,headerRow:0,profile,raw,selection:{xCol:0,yCols:[2,1]}
 }});
 const messages=[];
 const services={
  agentDefaultModel:{currentSelection:()=>({provider:'p',model:'model'})},
  llm:{resolveModelInfo:async()=>({inputModalities:visual?['image']:['text']})},
  attachments:{saveImages:async files=>{assert.equal(files[0].mediaType,'image/png');return [{id:'reference'}];}},
  agents:{create:async({setup})=>{
   setup({tools:{restrict:({allow})=>assert.deepEqual(allow,[])},systemPrompt:{section(){},getSectionOrder(){return 0;}}});
   return {dispose:async()=>{},agent:{followup:message=>messages.push(message),whenIdle:async()=>{},session:{snapshotEvents:()=>[
    {type:'assistant/message',data:{message:{content:[{type:'text',text:JSON.stringify(answer)}]}}},
    {type:'turn/end',data:{reason:{kind:'completed'}}}
   ]}}};
  }}
 };
 host.ctx={get:key=>services[key],ibmCore:{requireProject:()=>({workspacePath:'C:/proj'})}};
 return {host,rowRef,messages};
}

test('截图生成不要求 plan，按画框等比出图，忽略截图中其他映射和文字',async()=>{
 const {host,rowRef,messages}=referenceHost({kind:'scatter',aspectRatio:1.5,xCol:3,yCols:[1],title:'不要复制'});
 await host.plotCompose({projectId:'p',id:'ref',revision:2,referenceBase64});
 const {spec}=host.renderCalls[0];
 assert.deepEqual([spec.kind,spec.widthCm,spec.heightCm],['scatter',9,6]);
 assert.deepEqual(spec.yCols,[2,1]);
 assert.equal(spec.xCol,0);
 assert.equal(spec.title,'测量');
 assert.equal(messages.length,1);
 assert.ok(JSON.stringify(messages).includes('reference'));
 assert.ok(!JSON.stringify(rowRef()).includes(referenceBase64));
});

test('不能读图、错误文件、不兼容图型或不明确的多列直方图都不会偷偷改用其他图',async()=>{
 for(const [answer,visual,image] of [[{},false,referenceBase64],[{},true,'AAAA'],[{kind:'pie',aspectRatio:1},true,referenceBase64],[{kind:'histogram',aspectRatio:1},true,referenceBase64]]){
  const {host}=referenceHost(answer,visual);
  await assert.rejects(()=>host.plotCompose({projectId:'p',id:'ref',referenceBase64:image,revision:2}),/参考|截图/);
  assert.equal(host.renderCalls.length,0);
 }
});

test('参考图尺寸限制和手动模式均保留已选列顺序',()=>{
 const selection={xCol:0,yCols:[2,1]};
 assert.deepEqual(selectionChartChoices(profile,[],selection).find(c=>c.kind==='line').yCols,[2,1]);
 assert.deepEqual(referencePlan({kind:'line',aspectRatio:4},profile,selection).size,{widthCm:16,heightCm:4});
 assert.deepEqual(referencePlan({kind:'line',aspectRatio:0.2},profile,selection).size,{widthCm:6,heightCm:30});
 assert.throws(()=>referencePlan({kind:'line',aspectRatio:0},profile,selection),/比例/);
});

const {frameRatio,readableDraft,repairDraft}=await import('../src/plot/readable.js');
test('按截图内框确定比例，保留可用的线宽、颜色和对数尺度',()=>{
 const width=120,height=90,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let x=20;x<=100;x++)for(let y=10;y<=70;y++){
  if(x===20||x===100||y===10||y===70)data.fill(0,4*(y*width+x),4*(y*width+x)+3);
 }
 const ratio=frameRatio({width,height,data});
 assert.equal(ratio,80/60);
 const ref=referencePlan({kind:'line',aspectRatio:1.8,colors:['#112233','not a color'],lineWidth:1.2,xScale:'log10'},profile,{xCol:0,yCols:[2,1]},ratio);
 assert.equal(ref.size.heightCm,6.75);
 assert.deepEqual(ref.plan.style.series,[{column:2,color:'#112233'}]);
 assert.equal(ref.plan.style.lineWidth,1.2);
 assert.equal(ref.design.xScale,'log10');
 assert.equal(frameRatio({width,height,data:data.fill(255)}),undefined);
});
test('宽频数据初稿无需 AI 完善，参考线性轴优先，负值不能取对数',async()=>{
 const freq={...profile,rows:801,columns:[{...profile.columns[0],name:'Freq[Hz]',min:20,max:500000},{...profile.columns[1],min:.0582642,max:365.195}]};
 const {host}=referenceHost({kind:'line_symbol',aspectRatio:1.8});
 await host.plotStore('ref',{profile:freq,selection:{xCol:0,yCols:[1]}});
 await host.plotCompose({projectId:'p',id:'ref',revision:2,referenceBase64,referenceRatio:1.308});
 const {spec}=host.renderCalls[0];
 assert.equal(spec.heightCm,6.88);
 assert.equal(spec.xAxis.scale,'log10');
 assert.equal(spec.xAxis.step,1);
 assert.equal(spec.xAxis.format,'scientific');
 assert.ok(spec.xAxis.tickSize<=12);
 assert.deepEqual([spec.yAxis.min,spec.yAxis.max,spec.yAxis.step,spec.yAxis.decimals],[0,400,100,0]);
 const initial={...spec,xAxis:{scale:'linear'}};
 const linear=readableDraft(initial,freq,{xScale:'linear'});
 assert.equal(linear.xAxis.scale,'linear');
 assert.equal(linear.xAxis.step,100000);
 const negative={...freq,columns:[{...freq.columns[0],min:-20},freq.columns[1]]};
 assert.equal(readableDraft(initial,negative,{xScale:'log10'}).xAxis.scale,'linear');
 const retry=repairDraft(linear,{status:'detected',legendSuggestion:{legendX:.25,legendY:.8}});
 assert.equal(retry.xAxis.step,200000);
 assert.equal(retry.legendX,.25);
 assert.equal(linear.xAxis.step,100000);
});

test("详情打开限定应用和文件类型，桌面程序仅接收校验文件的独立副本", async () => {
	const { EventEmitter } = await import("node:events");
	for (const [application, fileName] of [["Excel","实验 & 1.csv"],["Excel","实验.xlsx"],["Origin","figure.opju"]]) {
		const buffer = Buffer.from("x,y");
		let launched;
		await openPlotCopy(application, { fileName, buffer }, async name => name, (exe,args,options) => {
			launched = { exe,args,options };
			const child = new EventEmitter();
			child.unref = () => {};
			queueMicrotask(() => child.emit("spawn"));
			return child;
		});
		const { exe,args,options } = launched;
		try {
			assert.equal(exe, application);
			assert.equal(args.length,1);
			assert.equal(options.shell,false);
			assert.equal(dirname(args[0]), options.cwd);
			assert.deepEqual(await readFile(args[0]), buffer);
		} finally {
			await rm(options.cwd, { recursive:true, force:true });
		}
	}
	await assert.rejects(openPlotCopy("Excel",{fileName:"bad.exe"}),/格式/);
	await assert.rejects(openPlotCopy("Origin",{fileName:"data.csv"}),/格式/);
});

test("详情打开按课题和应用选择归档文件，优先已保存工程", async () => {
	const host = { ...plotWorkspaceMethods, ctx:{ibmCore:{requireProject(){}}}, async get(){return { projectId:"p",workflow:{saved:{},draft:{}} };},
		async plotArtifactFile(id,project,slot){throw Error("slot="+slot);} };
	const open = (application, projectId="p") => host.plotOpen({id:"id",projectId,application});
	await assert.rejects(open("Excel"),/slot=raw/);
	await assert.rejects(open("Origin"),/slot=origin/);
	await assert.rejects(open("Origin","other"),/不属于/);
	await assert.rejects(open("cmd"),/不支持/);
});

test("AI 重绘从校验后的原件新建独立条目，重新进入数据预处理", async () => {
	const workspace = await mkdtemp(join(tmpdir(),"plot-restart-"));
	try {
		const buffer = Buffer.from("x,y\n1,2\n");
		const path = join(workspace,"test.csv");
		await writeFile(path,buffer);
		const original = {id:"old",projectId:"p",workflow:{raw:{path,fileName:"test.csv",byteLength:buffer.length,sha256:createHash("sha256").update(buffer).digest("hex")},saved:{},spec:{}}};
		let created;
		const host = { ...plotWorkspaceMethods, ctx:{ibmCore:{requireProject(){},async ensureProjectWorkspace(){return {path:workspace};}}},
			async get(id){return id==="old"?original:created;},
			async create(row){created=row;},async update(id,patch){assert.equal(id,created.id);Object.assign(created,patch);},
			async plotRecommend(request){return request;} };
		const request = {projectId:"p",sourceId:"old",inspectOnly:false,name:"wrong.csv",base64:"ignored"};
		const result = await host.plotUpload(request);
		assert.notEqual(result.id,original.id);
		assert.deepEqual(result,{projectId:"p",id:created.id,initial:true,inspectOnly:true});
		assert.notEqual(created.workflow.raw.path,path);
		assert.deepEqual(await readFile(created.workflow.raw.path),buffer);
		assert.equal(created.workflow.spec,undefined);
		assert.equal(created.workflow.saved,undefined);
		assert.deepEqual(original.workflow.saved,{});
		await assert.rejects(host.plotUpload({...request,projectId:"other"}),/不属于/);
		await writeFile(path,"changed");
		await assert.rejects(host.plotUpload(request),/外部修改/);
	} finally { await rm(workspace,{recursive:true,force:true}); }
});

test("详情文件夹只定位当前课题已存在的绘图、图片和组合版面目录", async () => {
	const workspace = await mkdtemp(join(tmpdir(),"plot-folder-"));
	try {
		let row={projectId:"p",workflow:{}};
		const host={...plotWorkspaceMethods,async get(){return row;},ctx:{ibmCore:{requireProject(){},async ensureProjectWorkspace(){return {path:workspace};}}}};
		const id="plot-123";
		await assert.rejects(host.plotFolderPath("p",id),/不存在/);
		const directory=await host.plotDirectory("p",id);
		for(const kind of ["workflow","image","layout"]){
			row={projectId:"p",[kind]:{}};
			assert.equal(await host.plotFolderPath("p",id),directory);
		}
		await assert.rejects(host.plotFolderPath("other",id),/不属于/);
		await assert.rejects(host.plotFolderPath("p","plot-../.."),/标识/);
		row={projectId:"p",artifactPath:"archive.opju"};
		assert.equal(await host.plotFolderPath("p",id),null);
	} finally { await rm(workspace,{recursive:true,force:true}); }
});
