import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {
 applyBoxReworkPatch,
 buildFallbackGuidedAnalysis,
 describeReworkBoxes,
 extractRawTextSnapshot,
 guidedReworkHeuristicPatch,
 isPlotWorkflowBusy,
 normalizeGuidedQuestionsResponse,
 plotNeedsAttention,
 profileWithErrorBounds,
 resolveColumnsAgainstProfile,
 resolveGuidedPlanFromAnswers
} from '../src/plot/guided.js';
import {readableDraft} from '../src/plot/readable.js';
import {plotSpecSchema,plotWorkflowSchema,validatePlotSelection} from '../src/plot/workspace.js';
import {plotWorkspaceMethods} from '../lib/plot-workspace.js';

const png1x1='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

const sampleProfile={
 sheet:'Sheet1',
 sheets:['Sheet1'],
 headerRow:0,
 rowCount:12,
 normalizedPath:'C:/proj/data.csv',
 columns:[
  {index:0,name:'Time (h)',type:'number',count:12,min:0,max:24,sample:['0','1','2']},
  {index:1,name:'Control',type:'number',count:12,min:10,max:30,sample:['10','20','30']},
  {index:2,name:'Control_SD',type:'number',count:12,min:1,max:2,sample:['1','1.5','2']},
  {index:3,name:'Treated',type:'number',count:12,min:12,max:45,sample:['12','28','45']},
  {index:4,name:'Treated_SD',type:'number',count:12,min:1.2,max:2.5,sample:['1.2','1.8','2.5']}
 ]
};

test('plotSpecSchema 与 validatePlotSelection 支持 openFrame 与 yErrCols',()=>{
 const spec=plotSpecSchema.parse({
  kind:'line_symbol',
  xCol:0,
  yCols:[1,3],
  yErrCols:{'1':2,'3':4},
  openFrame:true
 });
 assert.equal(spec.openFrame,true);
 assert.deepEqual(spec.yErrCols,{'1':2,'3':4});
 const checked=validatePlotSelection(spec,sampleProfile);
 assert.deepEqual(checked.yErrCols,{'1':2,'3':4});
 assert.throws(()=>validatePlotSelection({...spec,yErrCols:{'1':99}},sampleProfile),/误差/);
 assert.throws(()=>validatePlotSelection({...spec,kind:'bar'},sampleProfile),/当前图型不支持误差棒/);
 const wf150=plotWorkflowSchema.parse({
  version:1,status:'inspected',stage:'ok',revision:1,headerRow:150,
  raw:{path:'a.csv',fileName:'a.csv',sha256:'a'.repeat(64),byteLength:10},
  selection:{xCol:0,yCols:[1],headerRow:150}
 });
 assert.equal(wf150.selection.headerRow,150);
});

test('profileWithErrorBounds 为误差棒扩展初始 Y 轴包络，避免裁切误差范围',()=>{
 const errProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:4,normalizedPath:'C:/proj/e.csv',
  columns:[
   {index:0,name:'X',type:'number',count:4,min:0,max:3},
   {index:1,name:'Mean',type:'number',count:4,min:10,max:20},
   {index:2,name:'SD',type:'number',count:4,min:1,max:5}
  ]
 };
 const expanded=profileWithErrorBounds(errProfile,{'1':2});
 assert.equal(expanded.columns[1].min,5);
 assert.equal(expanded.columns[1].max,25);
 const spec=readableDraft(plotSpecSchema.parse({kind:'line_symbol',xCol:0,yCols:[1],yErrCols:{'1':2}}),errProfile);
 assert.ok(spec.yAxis.min<=5&&spec.yAxis.min>=0,`expected 0 <= yAxis.min <= 5, got ${spec.yAxis.min}`);
 assert.ok(spec.yAxis.max>=25&&spec.yAxis.max<=30,`expected 25 <= yAxis.max <= 30, got ${spec.yAxis.max}`);
});

test('buildFallbackGuidedAnalysis 按列名匹配误差列，不因列顺序错配误差棒',()=>{
 const reorderedProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:6,normalizedPath:'C:/proj/reordered.csv',
  columns:[
   {index:0,name:'Time',type:'number',count:6,min:0,max:5},
   {index:1,name:'Control',type:'number',count:6,min:10,max:20},
   {index:2,name:'Treated',type:'number',count:6,min:15,max:30},
   {index:3,name:'Treated_SD',type:'number',count:6,min:1,max:3},
   {index:4,name:'Control_SD',type:'number',count:6,min:0.5,max:1.5}
  ]
 };
 const fallback=buildFallbackGuidedAnalysis({profile:reorderedProfile});
 const colQ=fallback.questions[0];
 assert.deepEqual(colQ.options[0].effect.yCols,[1,2]);
 assert.deepEqual(colQ.options[0].effect.yErrCols,{'1':4,'2':3});

 const dupSdProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:6,normalizedPath:'C:/proj/dupsd.csv',
  columns:[
   {index:0,name:'Time',type:'number',count:6,min:0,max:5},
   {index:1,name:'Control',type:'number',count:6,min:10,max:20},
   {index:2,name:'SD',type:'number',count:6,min:0.5,max:1.5},
   {index:3,name:'Treated',type:'number',count:6,min:15,max:30},
   {index:4,name:'SD.1',type:'number',count:6,min:1,max:3}
  ]
 };
 const dupFb=buildFallbackGuidedAnalysis({profile:dupSdProfile});
 assert.deepEqual(dupFb.questions[0].options[0].effect.yCols,[1,3]);
 assert.deepEqual(dupFb.questions[0].options[0].effect.yErrCols,{'1':2,'3':4});

 const zhProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:6,normalizedPath:'C:/proj/zh.csv',
  columns:[
   {index:0,name:'时间(h)',type:'number',count:6,min:0,max:24},
   {index:1,name:'药物组',type:'number',count:6,min:10,max:80},
   {index:2,name:'药物组_标准差',type:'number',count:6,min:1,max:4},
   {index:3,name:'对照组',type:'number',count:6,min:5,max:40},
   {index:4,name:'对照组误差',type:'number',count:6,min:0.5,max:2}
  ]
 };
 const zhFb=buildFallbackGuidedAnalysis({profile:zhProfile});
 assert.deepEqual(zhFb.questions[0].options[0].effect.yCols,[1,3]);
 assert.deepEqual(zhFb.questions[0].options[0].effect.yErrCols,{'1':2,'3':4});

 const repMergedProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:6,normalizedPath:'C:/proj/rep.csv',
  columns:[
   {index:0,name:'Time',type:'number',count:6,min:0,max:10},
   {index:1,name:'Control',type:'number',count:6,min:10,max:20},
   {index:2,name:'Control (SD)',type:'number',count:6,min:1,max:2},
   {index:3,name:'Treated',type:'number',count:6,min:15,max:30},
   {index:4,name:'Treated (SD)',type:'number',count:6,min:1.5,max:3}
  ]
 };
 // 即使 AI 的 yCols 误填了合并前的旧索引 [1,2,3]，仍应按 replicateGroups 映射主列并绑定 SD 误差列
 const repMapped=resolveColumnsAgainstProfile({
  kind:'line_symbol',xCol:0,yCols:[1,2,3],errorBar:'sd_cap',
  extraction:{replicateGroups:[{name:'Control',cols:[1,2,3],includeSd:true},{name:'Treated',cols:[4,5,6],includeSd:true}]}
 },repMergedProfile);
 assert.deepEqual(repMapped.yCols,[1,3]);
 assert.deepEqual(repMapped.yErrCols,{'1':2,'3':4});

 // 若用户/AI 已给出合法的合并后列子集（如仅选 Control），应原样保留，不强行补入其他组
 const repSubset=resolveColumnsAgainstProfile({
  kind:'line_symbol',xCol:0,yCols:[1],errorBar:'sd_cap',
  extraction:{replicateGroups:[{name:'Control',cols:[1,2,3],includeSd:true},{name:'Treated',cols:[4,5,6],includeSd:true}]}
 },repMergedProfile);
 assert.deepEqual(repSubset.yCols,[1]);
 assert.deepEqual(repSubset.yErrCols,{'1':2});

 // 直方图显式选择 SD 列分析分布时不应被误差列过滤掉
 const histOnSd=resolveColumnsAgainstProfile({kind:'histogram',yCols:[2]},repMergedProfile);
 assert.deepEqual(histOnSd.yCols,[2]);
 assert.deepEqual(histOnSd.yErrCols,{});
});

test('类别 X 列不被静默替换，固定尺寸模板关闭参考图覆盖，返修新增误差棒重算轴范围',()=>{
 const catProfile={
  sheet:'Sheet1',sheets:['Sheet1'],headerRow:0,rows:4,normalizedPath:'C:/proj/cat.csv',
  columns:[
   {index:0,name:'Group',type:'category',count:4,min:null,max:null},
   {index:1,name:'Control',type:'number',count:4,min:10,max:20},
   {index:2,name:'Treated',type:'number',count:4,min:15,max:25},
   {index:3,name:'SD',type:'number',count:4,min:1,max:5}
  ]
 };
 const fb=buildFallbackGuidedAnalysis({profile:catProfile,hasReference:true});
 const kindQ=fb.questions.find(q=>q.id==='kind');
 assert.equal(kindQ.answer,'column');
 const tplQ=fb.questions.find(q=>q.id==='template');
 const doubleOpt=tplQ.options.find(o=>o.value==='nature-double');
 assert.equal(doubleOpt.effect.useReferenceStyle,false);

 const mapped=resolveColumnsAgainstProfile({kind:'line_symbol',xCol:0,yCols:[1,2],errorBar:'none'},catProfile);
 assert.equal(mapped.kind,'line_symbol');
 assert.equal(mapped.xCol,0);
 assert.deepEqual(mapped.yCols,[1,2]);

 const base=plotSpecSchema.parse({kind:'column',xCol:0,yCols:[1],yAxis:{min:10,max:20,step:2}});
 const reworked=applyBoxReworkPatch(base,{yErrCols:{'1':3}},catProfile);
 assert.ok(reworked.yAxis.min<=5,`expected reworked.yAxis.min <= 5, got ${reworked.yAxis.min}`);
 assert.ok(reworked.yAxis.max>=25,`expected reworked.yAxis.max >= 25, got ${reworked.yAxis.max}`);

 const switchedY=applyBoxReworkPatch(base,{yCols:[2]},catProfile);
 assert.ok(switchedY.yAxis.max>=25,`expected switchedY.yAxis.max >= 25, got ${switchedY.yAxis.max}`);

 const zeroMinBase=plotSpecSchema.parse({kind:'line_symbol',xCol:0,yCols:[1],yAxis:{scale:'linear',min:0,max:20,step:5}});
 const logSwitched=applyBoxReworkPatch(zeroMinBase,{yAxis:{scale:'log10'}},catProfile);
 assert.equal(logSwitched.yAxis.scale,'log10');
 assert.ok(logSwitched.yAxis.min>0);
});

test('plotNeedsAttention 正确区分待处理、忙碌与已完成条目',()=>{
 assert.equal(plotNeedsAttention({workflow:{status:'inspected',guided:{phase:'input',needsAttention:true}}}).attention,true);
 assert.equal(plotNeedsAttention({workflow:{status:'inspected',guided:{phase:'questions',needsAttention:true}}}).attention,true);
 assert.equal(plotNeedsAttention({workflow:{status:'failed',guided:{phase:'ready',needsAttention:false}}}).attention,true);
 assert.equal(plotNeedsAttention({workflow:{status:'analyzing',guided:{phase:'questions',needsAttention:true}}}).attention,false);
 assert.equal(plotNeedsAttention({workflow:{status:'generating',guided:{phase:'ready',needsAttention:true}}}).attention,false);
 assert.equal(plotNeedsAttention({workflow:{status:'completed',guided:{phase:'ready',needsAttention:false},saved:{preview:{path:'a.png'}}}}).attention,false);
 assert.equal(isPlotWorkflowBusy({status:'generating'}),true);
 assert.equal(isPlotWorkflowBusy({status:'completed',autoStyle:{status:'running'}}),true);
 assert.equal(isPlotWorkflowBusy({status:'completed'}),false);
});

test('extractRawTextSnapshot 与 buildFallbackGuidedAnalysis 能识别原始仪器数据并生成有序提问',()=>{
 const rawText=[
  'Instrument: CHI660E',
  'Date: 2026-12-21',
  '',
  'Z_prime, -Z_double_prime, Freq',
  '120.5, 45.2, 1000',
  '135.0, 58.1, 500'
 ].join('\n');
 const snap=extractRawTextSnapshot(Buffer.from(rawText,'utf8'),'chi_scan.txt');
 assert.equal(snap.rawLines.length,5);
 assert.match(snap.rawLines[0],/CHI660E/);

 const fallback=buildFallbackGuidedAnalysis({
  profile:sampleProfile,
  description:'不同时间点的累积释放对比，需要误差棒',
  hasReference:true
 });
 assert.ok(fallback.questions.length>=3);
 assert.ok(fallback.questions.every(q=>q.id&&q.title&&q.options.length>=2));

 const normalized=normalizeGuidedQuestionsResponse(fallback,{profile:sampleProfile,hasReference:true});
 assert.ok(normalized.questions.length>=2);

 const answeredQuestions=normalized.questions.map(q=>({...q,answer:q.options[0].value,answered:true}));
 const resolved=resolveGuidedPlanFromAnswers({
  questions:answeredQuestions,
  baseExtraction:normalized.extraction,
  hasReference:true
 });
 assert.ok(resolved.kind);
 assert.ok(Array.isArray(resolved.yCols)&&resolved.yCols.length>=1);
});

test('resolveColumnsAgainstProfile 按误差列与数值列解析 X/Y/误差列',()=>{
 const cols=resolveColumnsAgainstProfile(
  {kind:'line_symbol',xCol:0,yCols:[1,3],yErrCols:{'1':2,'3':4},errorBar:'sd'},
  sampleProfile
 );
 assert.equal(cols.xCol,0);
 assert.deepEqual(cols.yCols,[1,3]);
 assert.deepEqual(cols.yErrCols,{'1':2,'3':4});
});

test('框选批注描述、启发式补丁与安全合并正常工作',()=>{
 const boxes=[{id:'b1',x:65,y:12,w:25,h:18,text:'图例移到右下角，去掉顶部和右侧框线'}];
 const lines=describeReworkBoxes(boxes);
 assert.match(lines[0],/#1 框选区域/);
 assert.match(lines[0],/右下角/);

 const base=plotSpecSchema.parse({kind:'line_symbol',xCol:0,yCols:[1,3]});
 const patch=guidedReworkHeuristicPatch(base,boxes,'');
 assert.equal(patch.openFrame,true);
 assert.equal(patch.legendX,0.74);
 assert.equal(patch.legendY,0.78);

 const merged=applyBoxReworkPatch(base,patch,sampleProfile);
 assert.equal(merged.openFrame,true);
 assert.equal(merged.legendX,0.74);
 assert.equal(merged.xCol,0);
 assert.deepEqual(merged.yCols,[1,3]);
});

function createGuidedHost(workspace,rawSha){
 const state={
  row:{
   id:'plot-g-1',
   projectId:'proj-1',
   topic:'EIS 阻抗测试',
   workflow:plotWorkflowSchema.parse({
    version:1,
    status:'inspected',
    stage:'已上传数据',
    revision:1,
    headerRow:0,
    raw:{path:join(workspace,'data.csv'),fileName:'data.csv',sha256:rawSha,byteLength:64},
    guided:{phase:'input',description:'',questions:[],activeQuestionIdx:0,reworkBoxes:[],needsAttention:true}
   })
  },
  savedCount:0
 };
 const host=Object.create(plotWorkspaceMethods);
 host.plotJobs=new Map();
 host.plotStarting=new Set();
 host.plotProgressState=new Map();
 host.plotPreviews=new Map();
 host.get=async()=>state.row;
 host.plotEntry=async()=>state.row;
 host.plotDirectory=async()=>workspace;
 host.plotSafePath=async(_projectId,p)=>p;
 host.update=async(_id,patch)=>{
  state.row={...state.row,...patch};
  return state.row;
 };
 const runtime={
  plot:async(_projectId,cmd,payload)=>{
   if(cmd==='inspect'){
    return {...sampleProfile,rows:12,sample:[[0,10,1,12,1.2]],warnings:[],normalizedPath:join(workspace,'data.csv'),normalizedSha256:rawSha};
   }
   if(cmd==='prepare'){
    const dataOpju=join(workspace,'data-origin.opju');
    const buf=Buffer.from('opju-data');
    await writeFile(dataOpju,buf);
    return {path:dataOpju,fileName:'data-origin.opju',sha256:createHash('sha256').update(buf).digest('hex'),byteLength:buf.length};
   }
   if(cmd==='render'){
    state.savedCount+=1;
    const outDir=payload?.output||workspace;
    await mkdir(outDir,{recursive:true});
    const pngPath=join(outDir,`out-${state.savedCount}.png`);
    const pdfPath=join(outDir,`out-${state.savedCount}.pdf`);
    const opjuPath=join(outDir,`out-${state.savedCount}.opju`);
    const pngBuf=Buffer.from(png1x1,'base64');
    const pdfBuf=Buffer.from('%PDF-1.4\n%%EOF\n');
    const opjuBuf=Buffer.from('opju-mock');
    await writeFile(pngPath,pngBuf);
    await writeFile(pdfPath,pdfBuf);
    await writeFile(opjuPath,opjuBuf);
    return {
     origin:{path:opjuPath,fileName:`out-${state.savedCount}.opju`,sha256:createHash('sha256').update(opjuBuf).digest('hex'),byteLength:opjuBuf.length},
     pdf:{path:pdfPath,fileName:`out-${state.savedCount}.pdf`,sha256:createHash('sha256').update(pdfBuf).digest('hex'),byteLength:pdfBuf.length},
     preview:{path:pngPath,fileName:`out-${state.savedCount}.png`,sha256:createHash('sha256').update(pngBuf).digest('hex'),byteLength:pngBuf.length,width:800,height:600},
     scene:{page:{width:800,height:600},layers:[]}
    };
   }
   throw Error(`unexpected cmd ${cmd}`);
  }
 };
 host.ctx={
  get:key=>key==='ibmRuntime'?runtime:null,
  ibmCore:{
   requireProject:()=>({workspacePath:workspace}),
   ensureProjectWorkspace:async()=>({path:workspace})
  }
 };
 return {host,rowRef:()=>state.row,savedCount:()=>state.savedCount};
}

test('后端 plotGuidedSetup / Ask / Answer / Build / Rework 全链路自动保存并正确维护 needsAttention',async()=>{
 const workspace=await mkdtemp(join(tmpdir(),'ibm-plot-guided-'));
 try{
  const {createHash}=await import('node:crypto');
  const csv='Time (h),Control,Control_SD,Treated,Treated_SD\n0,10,1,12,1.2\n1,20,1.5,28,1.8\n';
  await writeFile(join(workspace,'data.csv'),csv);
  const rawSha=createHash('sha256').update(csv).digest('hex');
  const {host,rowRef}=createGuidedHost(workspace,rawSha);

  await host.plotGuidedSetup({
   projectId:'proj-1',
   id:'plot-g-1',
   topic:'释放动力学',
   description:'对比 Control 与 Treated 随时间变化',
   referenceBase64:png1x1,
   referenceRatio:1.33
  });
  assert.equal(rowRef().topic,'释放动力学');
  assert.ok(rowRef().workflow.guided.referenceFile?.path);
  assert.equal(rowRef().workflow.guided.needsAttention,true);

  await host.plotGuidedAsk({projectId:'proj-1',id:'plot-g-1',description:'对比 Control 与 Treated'});
  await host.plotJobs.get('plot-g-1')?.job;
  assert.equal(rowRef().workflow.guided.phase,'questions');
  assert.ok(rowRef().workflow.guided.questions.length>=2);
  assert.equal(rowRef().workflow.guided.needsAttention,true);

  const qs=rowRef().workflow.guided.questions.map((q,idx)=>idx===0?{...q,answer:q.options[0].value,answered:true,note:'去掉顶部和右侧框线，隐藏图例'}:q);
  await host.plotGuidedAnswer({
   projectId:'proj-1',
   id:'plot-g-1',
   questions:qs,
   activeQuestionIdx:1
  });
  assert.equal(rowRef().workflow.guided.questions[0].answer,qs[0].options[0].value);
  assert.equal(rowRef().workflow.guided.questions[0].answered,true);
  assert.equal(rowRef().workflow.guided.activeQuestionIdx,1);

  await host.plotGuidedBuild({projectId:'proj-1',id:'plot-g-1'});
  await host.plotJobs.get('plot-g-1')?.job;
  assert.equal(rowRef().workflow.status,'completed',rowRef().workflow.error);
  assert.equal(rowRef().workflow.guided.phase,'ready');
  assert.equal(rowRef().workflow.guided.needsAttention,false);
  assert.equal(rowRef().workflow.spec.openFrame,true);
  assert.equal(rowRef().workflow.spec.showLegend,false);
  assert.ok(rowRef().workflow.saved?.origin?.path);
  assert.ok(rowRef().workflow.saved?.preview?.path);

  await host.plotGuidedRework({
   projectId:'proj-1',
   id:'plot-g-1',
   boxes:[{id:'b1',x:60,y:10,w:30,h:20,text:'去掉顶右框线并把图例放右侧'}],
   prompt:'按批注调整'
  });
  await host.plotJobs.get('plot-g-1')?.job;
  assert.equal(rowRef().workflow.status,'completed');
  assert.equal(rowRef().workflow.guided.needsAttention,false);
  assert.equal(rowRef().workflow.spec.openFrame,true);
  assert.equal(rowRef().workflow.history.length,1);
  assert.deepEqual(rowRef().workflow.guided.reworkBoxes,[]);
 }finally{
  await rm(workspace,{recursive:true,force:true});
 }
});
