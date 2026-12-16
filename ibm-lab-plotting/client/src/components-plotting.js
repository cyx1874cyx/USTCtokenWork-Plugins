import {frameRatio,readableDraft} from '../../src/plot/readable.js';
import {useState,useEffect,useLayoutEffect,useCallback,useRef} from 'react';
import {createPortal} from 'react-dom';
import {h,fileToBase64,openOfficeArtifact,downloadVerifiedBinary,ReadingContextMenu,openExternalUrl} from 'dsh-lab-agent/client-sdk';
import {chartCatalog,plotSpecSchema,materializeNumericAxes,validatePlotSelection,selectionChartChoices} from '../../src/plot/workspace.js';
import {DEFAULT_TEMPLATE_ID,PLOT_TEMPLATES} from '../../src/plot/templates.js';
import {defaultSelection} from '../../src/plot/plan.js';
import {BufferedEditorProperties} from './plot-editor-controls.js';
import {LivePlotPreview} from './plot-live-preview.js';
import {PlotStageProgress} from './plot-progress-view.js';
import {loadPlotStartupDiagnostics,originGuideLink,summarizeOriginDiagnostics} from './plot-startup-diagnostics.js';
import {NativeSceneOverlay} from './plot-native-scene.js';
import {ImageEntryEditor,imageArtifact} from './plot-image-editor.js';
import {layoutSource} from '../../src/plot/layout.js';
import {LayoutPicker,LayoutEditor,layoutArtifact} from './plot-layout-editor.js';
import {PlotGuide} from './plot-guide.js';
import {choosePreviewSurface,LOCAL_PREVIEW_BOUNDARY} from '../../src/plot/preview.js';
import {markPlotGuideDone,shouldAutoStartPlotGuide} from '../../src/plot/onboarding.js';

const busyStatus=new Set(['analyzing','recommending','generating','saving']);
const workflowBusy=w=>busyStatus.has(w?.status)||w?.autoStyle?.status==='running';
const ZOOM_LEVELS=[0,25,33,50,67,75,90,100,110,125,150,175,200,250,300];
const ZOOM_STEPS=ZOOM_LEVELS.slice(1);
const artifact=(projectId,row,slot)=>`/api/lab-artifacts?kind=plotting&projectId=${encodeURIComponent(projectId)}&recordId=${encodeURIComponent(row.id)}&slot=${slot}&v=${encodeURIComponent(slot==='quick-preview'?row.workflow?.quickPreview?.sha256||'':slot==='working-preview'?row.workflow?.workingPreview?.sha256||'':slot.startsWith('draft-')?row.workflow?.draft?.preview.sha256||'':row.workflow?.saved?.preview.sha256||'')}${slot==='quick-preview'?'&r='+encodeURIComponent(row.workflow?.quickPreview?.renderId||''):''}`;
const chartName=kind=>chartCatalog.find(row=>row.id===kind)?.name||'科研绘图';
const dateText=value=>value?new Date(value).toLocaleString('zh-CN',{hour12:false}):'尚未保存';
const typeName={number:'数值',category:'类别',date:'日期',empty:'空列'};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const button=(label,click,disabled=false,primary=false,extra={})=>h('button',{type:'button',className:'ib-btn',onClick:click,disabled,'data-primary':primary||undefined,...extra},label);

export function ChartGlyph({kind}){
 const points='16,49 29,39 42,43 55,23 70,17';
 return h('svg',{viewBox:'0 0 86 64',width:86,height:64,fill:'none',stroke:'currentColor',strokeWidth:2,'aria-hidden':true},
  h('path',{d:'M11 8v47h66',opacity:.35}),
  ['line','line_symbol'].includes(kind)?h('polyline',{points,strokeWidth:2.5}):null,
  ['scatter','line_symbol'].includes(kind)?[[16,49],[29,39],[42,43],[55,23],[70,17]].map(([cx,cy],i)=>h('circle',{key:i,cx,cy,r:3,fill:'currentColor',stroke:'none'})):null,
  ['column','histogram'].includes(kind)?[23,37,46,32,18].map((height,i)=>h('rect',{key:i,x:16+i*11,y:54-height,width:kind==='histogram'?10:7,height,fill:'currentColor',stroke:'none',opacity:.5+i*.1})):null,
  kind==='bar'?[36,52,28,45].map((width,i)=>h('rect',{key:i,x:12,y:13+i*10,width,height:6,fill:'currentColor',stroke:'none',opacity:.55+i*.1})):null,
  kind==='box'?[23,42,61].map((x,i)=>h('g',{key:i},h('path',{d:`M${x} 12v36m-5-36h10m-10 36h10`}),h('rect',{x:x-6,y:22+i*2,width:12,height:15,fill:'var(--ib-panel)'}),h('path',{d:`M${x-6} 29h12`}))):null);
}

export function OriginConnection({projectId,call,guideTarget=null}){
 const [status,setStatus]=useState(null),[diag,setDiag]=useState(null),[checking,setChecking]=useState(false),[installing,setInstalling]=useState(false),[installFeedback,setInstallFeedback]=useState(null),[details,setDetails]=useState(false);
 const probe=useRef(null),wrapRef=useRef(null),autoOpenedRef=useRef(false),projectRef=useRef(projectId);
 projectRef.current=projectId;
 useEffect(()=>{
  let alive=true,timer,pending=false,wasConnected=null;
  const checkDiag=async(force=false)=>{
   try{
    const report=await loadPlotStartupDiagnostics({call,projectId,trigger:force?'retry':'startup',useCache:!force});
    if(alive)setDiag(report);
   }catch{}
  };
  const check=async(force=false)=>{
   if(pending)return;pending=true;if(alive)setChecking(true);
   try{
    const result=await call('plot_origin_connection',{request:{projectId,force}});
    const normalized=typeof result.connected==='boolean'||result.busy?result:{connected:false,error:'连接诊断未返回状态'};
    const recovered=normalized.connected===true&&wasConnected===false;
    wasConnected=normalized.connected===true;
    if(alive)setStatus(normalized);
    if(force||recovered)await checkDiag(true);
   }
   catch(error){wasConnected=false;if(alive)setStatus({connected:false,error:error.message,checkedAt:new Date().toISOString()});if(force)await checkDiag(true);}
   finally{pending=false;if(alive)setChecking(false);}
  };
  probe.current=check;setStatus(null);setDiag(null);setInstalling(false);setInstallFeedback(null);autoOpenedRef.current=false;setDetails(false);
  void checkDiag(false);
  const poll=async()=>{if(document.visibilityState!=='hidden')await check();if(alive)timer=setTimeout(poll,5000);};void poll();
  return()=>{alive=false;clearTimeout(timer);if(probe.current===check)probe.current=null;};
 },[projectId,call]);
 const installBridge=async()=>{
  if(installing)return;
  const target=projectId;
  setInstalling(true);setInstallFeedback(null);
  try{
   const started=Date.now();
   const res=await call('plot_origin_install_bridge',{request:{projectId:target,force:true,launch:true}});
   if(projectRef.current!==target)return;
   if(res?.connected){
    setStatus({connected:true,bridgeVersion:String(res.bridgeVersion||''),originPid:res.originPid,busy:false,checkedAt:new Date().toISOString(),latencyMs:Date.now()-started});
    setInstallFeedback(null);
    setDetails(false);
   }else if(res?.originInstalled===false){
    setInstallFeedback({ok:false,text:'未检测到 Origin，请先前往安装指引。'});
   }else{
    setInstallFeedback({ok:true,text:'已拉起 Origin，如仍在启动请稍候点击「立即检查」。'});
   }
   void probe.current?.(true);
  }catch(error){
   if(projectRef.current!==target)return;
   setInstallFeedback({ok:false,text:'启动失败：'+(error?.message||String(error))});
  }finally{if(projectRef.current===target)setInstalling(false);}
 };
 const summary=summarizeOriginDiagnostics(status,diag);
 const guide=originGuideLink(summary,diag);
 useEffect(()=>{
  if(summary.hasProblem){
   if(!autoOpenedRef.current){autoOpenedRef.current=true;setDetails(true);}
  }else if(status?.connected===true||summary.effectiveStatus==='ready'){
   autoOpenedRef.current=false;setDetails(false);
  }
 },[summary.hasProblem,status?.connected,summary.effectiveStatus]);
 useEffect(()=>{
  if(!details)return;
  const onDown=event=>{if(wrapRef.current&&!wrapRef.current.contains(event.target))setDetails(false);};
  const onKey=event=>{if(event.key==='Escape')setDetails(false);};
  document.addEventListener('mousedown',onDown);
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('mousedown',onDown);document.removeEventListener('keydown',onKey);};
 },[details]);
 const connLabel=!status?'检查中':status.connected?'已连接':status.busy?'忙碌，等待响应':'未连接';
 const latencyText=typeof status?.latencyMs==='number'?`${status.latencyMs} ms`:'—';
 return h('div',{ref:wrapRef,className:'ib-plot-origin-connection','data-connected':status?.connected,'data-tone':summary.tone,'data-plot-guide':guideTarget||undefined,'aria-label':'Origin 连接状态'},
  button(summary.label,()=>setDetails(v=>!v),false,false,{'aria-expanded':details,title:summary.summary||'Origin 连接诊断，每 5 秒检查'}),
  details?h('div',{className:'ib-plot-origin-details',role:'dialog','aria-label':'Origin 连接诊断'},
   h('div',{className:'ib-plot-origin-head'},h('b',null,'Origin 连接诊断'),h('button',{type:'button',className:'ib-plot-origin-close','aria-label':'关闭',onClick:()=>setDetails(false)},'×')),
   h('p',null,'状态：'+connLabel+(status?.connected&&status?.bridgeVersion?' · 桥接 '+status.bridgeVersion:'')),
   h('p',null,'延时：'+latencyText),
   installFeedback?h('p',{className:installFeedback.ok?'ib-plot-notice':'ib-error',role:'status'},installFeedback.text):null,
   !installFeedback&&summary.originInstalled===false?h('p',null,'未检测到 Origin，请先前往安装指引。'):null,
   h('div',{className:'ib-plot-origin-actions'},
    summary.originInstalled===false
     ? (guide.visible?button('前往安装指引 ↗',()=>{if(typeof openExternalUrl==='function')void openExternalUrl(guide.url);else window.open(guide.url,'_blank','noopener,noreferrer');},false,true):null)
     : (!status?.connected?button(installing?'正在启动 Origin…':'一键修复并启动 Origin',()=>void installBridge(),installing||checking,true):null),
    button(checking?'检查中…':'立即检查',()=>void probe.current?.(true),checking||installing),
    summary.originInstalled!==false&&!status?.connected&&guide.visible?button('安装指引 ↗',()=>{if(typeof openExternalUrl==='function')void openExternalUrl(guide.url);else window.open(guide.url,'_blank','noopener,noreferrer');},false,false):null)):null);
}

export function PlottingPanel({projectId,call,onRefineConversation,headerTarget=null,progressAdapter=null,active=true}){
 const [rows,setRows]=useState([]),[legacy,setLegacy]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [layoutPicker,setLayoutPicker]=useState(false),[layoutOnly,setLayoutOnly]=useState(false),[openId,setOpenId]=useState(null),[editId,setEditId]=useState(null),[previewId,setPreviewId]=useState(null),[newPlot,setNewPlot]=useState(false),[uploading,setUploading]=useState(false),[drag,setDrag]=useState(false);
 const [picked,setPicked]=useState([]);
 const [entryMenu,setEntryMenu]=useState(null),deleteLock=useRef(false);
 const [activeGuide,setActiveGuide]=useState(null),guideSeen=useRef(new Set()),activeGuideRef=useRef(null);activeGuideRef.current=activeGuide;
 const openGuide=useCallback(context=>{if(!context)return;guideSeen.current.add(context);setActiveGuide(context);},[]);
 const requestGuide=useCallback(context=>{
  if(!context||activeGuideRef.current)return;
  if(guideSeen.current.has(context)||!shouldAutoStartPlotGuide(context))return;
  guideSeen.current.add(context);
  setTimeout(()=>{if(!activeGuideRef.current)setActiveGuide(context);},220);
 },[]);
 const finishGuide=useCallback(()=>{const context=activeGuideRef.current;if(context)markPlotGuideDone(context);setActiveGuide(null);},[]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3000);return()=>clearTimeout(timer);},[notice]);
 const fileInput=useRef(null),uploadLock=useRef(false),depth=useRef(0),finalizing=useRef(null),composing=useRef(null),projectRef=useRef(projectId);
 projectRef.current=projectId;
 const refresh=useCallback(async()=>{
  const [plots,tasks]=await Promise.all([call('plot_records_list',{request:{projectId}}),call('characterization_list',{request:{projectId}}).catch(()=>({tasks:[]}))]);
  if(projectRef.current!==projectId)return;
  setRows(plots.records||[]);setLegacy((tasks.tasks||[]).filter(row=>row.kind==='plot'&&!(plots.records||[]).some(item=>item.id===row.id)));setLoading(false);
 },[call,projectId]);
 useEffect(()=>{
  let alive=true,timer;
  const poll=async()=>{try{if(alive)await refresh();}catch(reason){if(alive){setError(reason.message);setLoading(false);}}finally{if(alive)timer=setTimeout(poll,1600);}};
  void poll();return()=>{alive=false;clearTimeout(timer);};
 },[refresh]);
 useEffect(()=>{setPicked([]);setRows([]);setLegacy([]);setLoading(true);setLayoutPicker(false);setLayoutOnly(false);setOpenId(null);setEditId(null);setPreviewId(null);setNewPlot(false);setEntryMenu(null);setError('');setNotice('');finalizing.current=null;composing.current=null;setActiveGuide(null);guideSeen.current=new Set();},[projectId]);
 useEffect(()=>{
  const pending=finalizing.current;if(!pending)return;
  const row=rows.find(row=>row.id===pending.id);
  if(row?.workflow?.operation===pending.operation&&row.workflow.status==='completed'){
   finalizing.current=null;setOpenId(null);setEditId(null);setPreviewId(null);setLayoutOnly(false);setNotice('绘图已保存，原始数据、图片预览与 Origin 工程已归入条目。');
  }
  else if(row?.workflow?.operation===pending.operation&&row.workflow.status==='editing'&&row.workflow.error){finalizing.current=null;setNotice('检测到文字重叠或裁切，正式工程未替换；请调整画布并重新生成。');}
  else if(row?.workflow?.operation===pending.operation&&row.workflow.status==='failed'){finalizing.current=null;setError('保存失败：'+(row.workflow.error||'Origin 未能完成保存，请重试。'));}
 },[rows]);
 useEffect(()=>{
  const pending=composing.current;if(!pending)return;
  const row=rows.find(row=>row.id===pending.id),w=row?.workflow;
  if(!w)return;
  if(w.status==='failed'){composing.current=null;return;}
  if(!w.draft||w.autoStyle?.status==='running'||workflowBusy(w))return;
  composing.current=null;setOpenId(null);setPreviewId(pending.id);
  setNotice(w.autoStyle?.status==='applied'?'AI 已生成可直接使用的图稿，可在条目中保存或微调。':w.autoStyle?.status==='failed'?'图稿已生成；AI 完善未完成，可微调后保存。':'图稿已生成，可在条目中保存或微调。');
 },[rows]);
 const run=async work=>{setError('');try{await work();}catch(reason){setError(reason.message);}};
 const remove=async ids=>{
  const id=ids[0],row=[...rows,...legacy].find(item=>item.id===id);if(!row||deleteLock.current)return;
  if(!window.confirm(`确认删除绘图条目“${row.topic||row.title||id}”？\n\n课题目录中的原始数据、已归档工程和关联对话会保留。`))return;
  deleteLock.current=true;const target=projectId;setError('');
  try{
   const isPlotRecord=rows.some(item=>item.id===id);
   if(isPlotRecord)await call('plot_records_remove',{request:{id,projectId}});
   else await call('characterization_remove',{request:{taskId:id,projectId,kind:'plot'}});
   if(projectRef.current!==target)return;
   setRows(old=>old.filter(item=>item.id!==id));setLegacy(old=>old.filter(item=>item.id!==id));
   if(openId===id)setOpenId(null);if(previewId===id)setPreviewId(null);if(finalizing.current?.id===id)finalizing.current=null;
   setNotice('绘图条目已删除；原始数据、已归档工程和关联对话已保留。');await refresh();
  }catch(reason){if(projectRef.current===target)setError(reason.message);}finally{deleteLock.current=false;}
 };
 const upload=async files=>{
  if(uploadLock.current)return;
  if(!files.length||files.length>20){setError('每次请选择 1–20 个文件，每个文件生成一个条目。');return;}
  for(const file of files){if(!/\.(csv|tsv|txt|xlsx|xls|png|jpe?g|webp|tiff?|bmp|gif)$/i.test(file.name)){setError('请选择 CSV、Excel 或 PNG、JPEG、WebP、TIFF、BMP、GIF 图片');return;}if(!file.size||file.size>25*1024*1024){setError(file.name+'：文件为空或超过 25 MB');return;}}
  uploadLock.current=true;setUploading(true);setError('');const target=projectId;
  try{
   const failures=[];let latest;
   for(const file of files){if(projectRef.current!==target)break;try{
    const result=await call('plot_workspace_upload',{request:{projectId,name:file.name,base64:await fileToBase64(file),inspectOnly:true}});
    if(projectRef.current!==target)return;latest=result.record;setRows(old=>[result.record,...old.filter(row=>row.id!==result.record.id)]);
   }catch(reason){failures.push(file.name+'：'+reason.message);}}
   if(projectRef.current!==target)return;
   if(latest){setNewPlot(false);if(files.length===1)setOpenId(latest.id);else setNotice('已导入文件，每个文件已生成独立条目。');await refresh();}
   if(failures.length)setError(failures.join('；'));
  }catch(reason){if(projectRef.current===target)setError(reason.message);}finally{uploadLock.current=false;setUploading(false);}
 };
 const queue=async(id,spec,save=false,localPreviewBase64,confirmRefinement=false)=>{
  const row=rows.find(row=>row.id===id),result=await call('plot_workspace_render',{request:{projectId,id,spec,revision:row.workflow.revision,save,...(localPreviewBase64?{localPreviewBase64}:{}),...(confirmRefinement?{confirmRefinement:true}:{})}});
  setRows(old=>old.map(item=>item.id===id?result.record:item));
  if(save)finalizing.current={id,operation:result.record.workflow.operation};
  return result;
 };
 const compose=async(id,plan,reference)=>{
  const row=rows.find(row=>row.id===id),result=await call('plot_workspace_compose',{request:{projectId,id,plan,referenceBase64:reference?.base64,referenceRatio:reference?.ratio,revision:row.workflow.revision}});
  composing.current={id};setRows(old=>old.map(item=>item.id===id?result.record:item));return result;
 };
 const saveDraft=async row=>{const spec=row.workflow?.renderedSpec??row.workflow?.spec;if(!spec)throw Error('图稿尚未生成');await queue(row.id,spec,true);};
 const modify=row=>{if(row.workflow?.draft||row.workflow?.saved){setLayoutOnly(false);setEditId(row.id);return;}setLayoutOnly(false);setOpenId(row.id);};
 const openFile=async(row,application)=>{
  await call('plot_workspace_open',{request:{projectId,id:row.id,application}});
  if(application!=='folder'&&projectRef.current===projectId)setNotice('已请求 '+application+' 打开临时副本。要保留修改，请另存为。');
 };
 const redraw=async row=>{
  if(uploadLock.current)return;
  uploadLock.current=true;setUploading(true);
  try{
   const {record}=await call('plot_workspace_upload',{request:{projectId,sourceId:row.id,inspectOnly:true}});
   if(projectRef.current!==projectId)return;
   setRows(old=>[record,...old.filter(item=>item.id!==record.id)]);
   setLayoutOnly(false);setNewPlot(false);setOpenId(record.id);
  }finally{uploadLock.current=false;setUploading(false);}
 };
 const list=[...rows,...legacy].sort((a,b)=>(b.layout?.savedAt||b.image?.savedAt||b.workflow?.savedAt||b.createdAt||'').localeCompare(a.layout?.savedAt||a.image?.savedAt||a.workflow?.savedAt||a.createdAt||''));
 const progressFor=row=>typeof progressAdapter==='function'?progressAdapter({row,projectId,call}):(row.workflow?.plotProgress??row.plotProgress??null);
 const current=rows.find(row=>row.id===openId),manualRow=rows.find(row=>row.id===editId),hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 const guideContext=current?(current.layout?'layout':current.image?'image':'wizard'):(!loading&&!newPlot&&!layoutPicker&&!previewId?'panel':null);
 useEffect(()=>{
  if(!active||!guideContext||activeGuide)return;
  if(guideSeen.current.has(guideContext))return;
  if(!shouldAutoStartPlotGuide(guideContext)){guideSeen.current.add(guideContext);return;}
  const timer=setTimeout(()=>{if(!activeGuideRef.current){guideSeen.current.add(guideContext);setActiveGuide(guideContext);}},260);
  return()=>clearTimeout(timer);
 },[active,guideContext,activeGuide,loading]);
 useEffect(()=>{if(activeGuide==='panel'&&(current||newPlot||layoutPicker||previewId))setActiveGuide(null);},[activeGuide,current,newPlot,layoutPicker,previewId]);
 const createLayout=async(ids,name)=>{const result=await call('plot_layout_create',{request:{projectId,ids,name}});if(!result.record?.layout)throw Error('未返回有效版面');setRows(old=>[result.record,...old.filter(r=>r.id!==result.record.id)]);setLayoutPicker(false);setOpenId(result.record.id);};
 const layoutIds=plotLayoutSelection(rows,picked);
 const canLayout=!uploading&&layoutIds.length>=2;
 const actions=h('span',{className:'ib-plot-main-actions'},h(OriginConnection,{projectId,call,guideTarget:'panel-origin'}),button('指引',()=>openGuide(guideContext||'panel')),button('多面板排版',()=>setLayoutPicker(true),!canLayout,canLayout,{title:'按住 Ctrl 选择 2–60 张已生成的图','data-plot-guide':'panel-layout'}),button(uploading?'正在导入…':'＋ 新建绘图',()=>{setError('');setNewPlot(true);},uploading,true,{'data-plot-guide':'panel-new'}));
 return h('section',{className:'ib-plotting','data-task-kind':'plot','data-dragging':drag||undefined,
  onDragEnter:e=>{if(!hasFiles(e))return;e.preventDefault();e.stopPropagation();depth.current++;setDrag(true);},
  onDragOver:e=>{if(hasFiles(e)){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';}},
  onDragLeave:e=>{if(!hasFiles(e)&&!drag)return;e.preventDefault();e.stopPropagation();if(--depth.current<=0){depth.current=0;setDrag(false);}},
  onDrop:e=>{if(!hasFiles(e))return;e.preventDefault();e.stopPropagation();depth.current=0;setDrag(false);void upload(Array.from(e.dataTransfer.files||[]));}},
  headerTarget?createPortal(actions,headerTarget):h('div',{className:'ib-plot-toolbar'},h('div',null,h('h2',null,'科研绘图'),h('p',null,'导入数据生成 Origin 图，或拖入图片进行裁剪、旋转与归档。')),actions),
  error?h('div',{className:'ib-error',role:'alert'},error):null,notice?h('p',{className:'ib-plot-notice',role:'status'},notice):null,
  h('input',{ref:fileInput,type:'file',hidden:true,multiple:true,accept:'.csv,.tsv,.txt,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,.gif',onChange:e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)void upload(files);}}),
  loading?h('p',{className:'ib-muted'},'正在读取绘图条目…'):!list.length?h('button',{className:'ib-plot-empty','data-plot-guide':'panel-empty',onClick:()=>setNewPlot(true)},h(ChartGlyph,{kind:'line_symbol'}),h('b',null,'创建第一张科研图'),h('span',null,'拖入 CSV / Excel 或图片，也可点击选择文件')):
   h(PlotGallery,{key:projectId,projectId,list,picked,setPicked,run,modify,progressFor,onMenu:setEntryMenu,onPreview:setPreviewId,onRedraw:redraw,openFile}),
  entryMenu?h(ReadingContextMenu,{menu:entryMenu,label:'绘图条目操作',onClose:()=>setEntryMenu(null),onDelete:ids=>void remove(ids)}):null,
  drag?h('div',{className:'ib-plot-drop-hint'},'松开以导入文件并创建条目'):null,
  newPlot?createPortal(h('div',{className:'ib-plot-backdrop'},h('section',{className:'ib-plot-import',role:'dialog','aria-modal':true,'aria-label':'新建绘图'},h('header',null,h('h3',null,'新建绘图'),button('关闭',()=>setNewPlot(false),uploading)),h('ol',{className:'ib-plot-import-steps'},h('li',null,'1  导入数据或图片'),h('li',null,'2  数据选图 / 图片编辑'),h('li',null,'3  调整图片 · 保存与导出')),h('button',{className:'ib-plot-upload-zone',disabled:uploading,onClick:()=>fileInput.current?.click()},h(ChartGlyph,{kind:'line_symbol'}),h('strong',null,uploading?'正在导入文件…':'拖入数据文件，或点击选择'),h('span',null,'CSV、Excel、PNG、JPEG、WebP、TIFF、BMP、GIF · 单文件不超过 25 MB')),error?h('p',{role:'alert',className:'ib-error'},error):null,h('p',{className:'ib-muted'},'数据文件可选择工作表及表头行；图片直接进入裁剪、旋转编辑。每个文件生成一个条目，原文件保留。'))),document.body):null,
  previewId&&rows.some(row=>row.id===previewId)?createPortal(h(PlotImagePreview,{row:rows.find(row=>row.id===previewId),projectId,onClose:()=>setPreviewId(null),onEdit:()=>{setPreviewId(null);setLayoutOnly(false);setEditId(previewId);},onSave:()=>void run(()=>saveDraft(rows.find(row=>row.id===previewId)))}),document.body):null,
  layoutPicker?createPortal(h(LayoutPicker,{rows,projectId,initialIds:layoutIds,onClose:()=>setLayoutPicker(false),onChoose:createLayout}),document.body):null,
  current?createPortal(current.layout?h(LayoutEditor,{key:projectId+current.id,row:current,rows,projectId,call,onRequestGuide:requestGuide,onOpenGuide:openGuide,onClose:()=>setOpenId(null),onSaved:record=>setRows(old=>old.map(item=>item.id===record.id?record:item))}):current.image?h(ImageEntryEditor,{key:projectId+current.id,row:current,projectId,call,onRequestGuide:requestGuide,onOpenGuide:openGuide,onClose:()=>setOpenId(null),onSaved:record=>{setRows(old=>old.map(item=>item.id===record.id?record:item));setOpenId(null);setNotice('图片已保存。');}}):h(PlotWizard,{key:projectId+current.id+layoutOnly,layoutOnly,row:current,projectId,call,onCompose:(plan,reference)=>compose(current.id,plan,reference),onClose:()=>{setOpenId(null);setLayoutOnly(false);},onRefresh:refresh}),document.body):null,
  manualRow?createPortal(h(PlotManualEditor,{key:projectId+manualRow.id,row:manualRow,projectId,call,onClose:()=>setEditId(null),onSave:(spec,localPreviewBase64,confirmRefinement)=>queue(manualRow.id,spec,true,localPreviewBase64,confirmRefinement),onDiscard:async()=>{await call('plot_workspace_discard',{request:{projectId,id:manualRow.id,revision:manualRow.workflow.revision}});await refresh();setEditId(null);if(!manualRow.workflow.saved)setOpenId(manualRow.id);}}),document.body):null,
  h(PlotGuide,{context:activeGuide,active:active&&!!activeGuide,onFinish:finishGuide,onSkip:finishGuide}));
}

const gallerySizeKey='ibm-plot-thumbnail-size';
export const thumbnailSize=value=>Math.max(120,Math.min(480,Math.round((Number(value)||240)/20)*20));
export const unsavedPlot=w=>!!w?.draft&&(!w.saved||w.draft.origin.path!==w.saved.origin.path);
function thumbnail(row,projectId){
 const w=row.workflow;
 if(row.layout)return layoutArtifact(projectId,row,'preview');
 if(row.image)return imageArtifact(projectId,row,'preview');
 if(w?.draft?.preview||w?.saved?.preview)return artifact(projectId,row,unsavedPlot(w)?'draft-preview':'preview');
 return null;
}
const plotDragType='application/x-ibm-plot-items';
const builtins=[{id:'all',name:'全部'},{id:'unfiled',name:'未分类'}];
export function plotLayoutSelection(rows,ids){
 if(ids.length<2||ids.length>60)return [];
 const sources=new Set(rows.filter(layoutSource).map(row=>row.id));
 return ids.every(id=>sources.has(id))?ids:[];
}
export function selectPlot(ids,id,multiple){
 if(!multiple)return ids.length===1&&ids[0]===id?[]:[id];
 return ids.includes(id)?ids.filter(value=>value!==id):[...ids,id];
}
export function movePlots(folders,ids,target){
 if(target!=='unfiled'&&!folders.some(f=>f.id===target))return folders;
 const moved=new Set(ids);
 return folders.map(f=>{
  const keep=f.items.filter(id=>!moved.has(id));
  return {...f,items:f.id===target?[...keep,...moved]:keep};
 });
}
function readFolders(key){
 const folders=JSON.parse(localStorage.getItem(key)||'[]');
 if(!Array.isArray(folders)||folders.some(f=>!f||typeof f.id!=='string'||typeof f.name!=='string'||!Array.isArray(f.items)))throw Error('绘图文件夹数据异常');
 return folders;
}
function PlotFolders({folders,save,active,choose,dragging,endDrag}){
 const [editing,edit]=useState(null),[hover,setHover]=useState(null),[error,setError]=useState('');
 const begin=(folder=null)=>{setError('');edit(folder||{name:''});};
 const finish=()=>{edit(null);setError('');};
 const submit=e=>{
  e.preventDefault();
  const name=editing.name.trim();
  if(!name||[...builtins,...folders].some(f=>f.id!==editing.id&&f.name===name)){setError('请填写不重复的文件夹名称');return;}
  const id=editing.id||crypto.randomUUID();
  if(save(old=>editing.id?old.map(f=>f.id===id?{...f,name}:f):[...old,{id,name,items:[]}]))finish();
 };
 const remove=()=>{
  if(!window.confirm('删除文件夹「'+editing.name+'」？其中的图将移到未分类。'))return;
  if(save(old=>old.filter(f=>f.id!==editing.id))){if(active===editing.id)choose('unfiled');finish();}
 };
 return h('div',{className:'ib-plot-folders','aria-label':'绘图文件夹'},
  ...[...builtins,...folders].map(({id,name,items})=>{
   const accepts=e=>id!=='all'&&dragging.current.length&&Array.from(e.dataTransfer.types).includes(plotDragType);
   return h('button',{key:id,type:'button',className:'ib-lit-folder','data-active':active===id,'aria-pressed':active===id,
    title:name+(items?' · 右键重命名或删除':''),'data-drop-folder':hover===id&&dragging.current.length>0,
    onClick:()=>{finish();choose(id);},
    onContextMenu:e=>{if(items){e.preventDefault();e.stopPropagation();begin({id,name});}},
    onDragOver:e=>{if(accepts(e)){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';setHover(id);}},
    onDragLeave:()=>setHover(null),
    onDrop:e=>{
     if(!accepts(e))return;
     e.preventDefault();e.stopPropagation();
     const ids=dragging.current;
     if(id!==active&&save(old=>movePlots(old,ids,id)))choose(active);
     setHover(null);endDrag();
    }},name);
  }),
  editing?h('form',{className:'ib-plot-folder-edit',onSubmit:submit},
   h('input',{className:'ib-lit-folder-input',autoFocus:true,maxLength:80,placeholder:'文件夹名称',value:editing.name,onChange:e=>edit({...editing,name:e.target.value}),onKeyDown:e=>{if(e.key==='Escape'){e.stopPropagation();finish();}}}),
   h('button',{type:'submit',className:'ib-lit-folder'},'确定'),button('取消',finish),editing.id?button('删除文件夹',remove):null,
   error?h('span',{role:'alert'},error):null):button('＋',()=>begin(),false,false,{'aria-label':'新建文件夹',title:'新建文件夹'}));
}
function PlotGallery({projectId,list,picked,setPicked,run,modify,progressFor,onMenu,onPreview,onRedraw,openFile}){
 const [size,setSize]=useState(()=>{try{return thumbnailSize(localStorage.getItem(gallerySizeKey));}catch{return 240;}});
 const root=useRef(null),activeTile=useRef(null),dragging=useRef([]);
 const key='ibm-plot-folders:'+projectId;
 const [folders,setFolders]=useState(()=>{try{return readFolders(key);}catch{return [];}}),[active,setActive]=useState('all'),[warning,warn]=useState('');
 const choose=id=>{setActive(id);setPicked([]);};
 const save=change=>{
  try{
   const next=change(readFolders(key));
   localStorage.setItem(key,JSON.stringify(next));setFolders(next);warn('');return true;
  }catch{warn('无法保存绘图文件夹，请检查本地存储。');return false;}
 };
 const membership=new Map();
 for(const folder of folders)for(const id of folder.items)membership.set(id,folder.id);
 const visible=list.filter(item=>active==='all'||(membership.get(item.id)||'unfiled')===active);
 const available=new Set(visible.map(item=>item.id));
 const selection=picked.filter(id=>available.has(id));
 useEffect(()=>{if(selection.length!==picked.length)setPicked(selection);},[picked,visible]);
 const selected=selection.at(-1),row=visible.find(item=>item.id===selected);
 const endDrag=()=>{dragging.current=[];};
 useEffect(()=>{try{localStorage.setItem(gallerySizeKey,String(size));}catch{}},[size]);
 useEffect(()=>{
  const node=root.current;
  const wheel=e=>{
   if(!e.ctrlKey&&!e.metaKey||!e.deltaY)return;
   e.preventDefault();e.stopPropagation();
   setSize(old=>thumbnailSize(old-Math.sign(e.deltaY)*20));
  };
  node.addEventListener('wheel',wheel,{passive:false});
  return()=>node.removeEventListener('wheel',wheel);
 },[]);
 useLayoutEffect(()=>{
  if(!activeTile.current?.offsetWidth)return;
  activeTile.current.scrollIntoView({block:'nearest',inline:'nearest'});
 },[selected,size]);
 const close=()=>{
  const tile=activeTile.current;setPicked([]);
  requestAnimationFrame(()=>tile?.focus());
 };
 return h('div',{className:'ib-plot-browser',ref:root,'data-detail':!!row,style:{'--plot-tile-size':size+'px'},onKeyDown:e=>{if(e.key==='Escape'&&row&&!e.defaultPrevented){e.stopPropagation();close();}}},
  h('div',{className:'ib-plot-library'},
   h(PlotFolders,{folders,save,active,choose,dragging,endDrag}),
   warning?h('p',{role:'alert'},warning):null,
   !visible.length?h('p',{className:'ib-muted'},'此文件夹为空，可从“全部”拖入绘图。'):null,
   h('div',{className:'ib-plot-grid'},...visible.map(item=>{
    const title=item.topic||item.title||'未命名绘图',src=thumbnail(item,projectId),chosen=selection.includes(item.id);
    return h('button',{key:item.id,type:'button',ref:item.id===selected?activeTile:null,className:'ib-plot-tile',title,'aria-pressed':chosen,draggable:true,
     onDragStart:e=>{
      dragging.current=chosen?selection:[item.id];e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(plotDragType,projectId);
     },onDragEnd:endDrag,
     onClick:e=>setPicked(selectPlot(selection,item.id,e.ctrlKey||e.metaKey)),
     onContextMenu:e=>{e.preventDefault();e.stopPropagation();onMenu({x:e.clientX,y:e.clientY,reportIds:[item.id]});}},
     h('span',{className:'ib-plot-sheet'},src?h('img',{src,alt:'',loading:'lazy',draggable:false}):h(ChartGlyph,{kind:item.workflow?.spec?.kind||'line_symbol'})),
     h('span',{className:'ib-plot-caption'},title));
   }))),
  row?h(PlotDetails,{key:row.id,row,projectId,run,modify,progress:progressFor(row),onPreview,onRedraw,openFile,close}):
   h('aside',{className:'ib-plot-detail ib-plot-placeholder'},h('b',null,'绘图详情'),h('p',null,'选择绘图查看详情'),h('small',null,'按住 Ctrl 多选绘图进行排版')));
}

const detailIcons={
 data:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11',
 origin:'M3 3v18h18M6 15l5-6 4 3 6-8',
 adjust:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 redraw:'M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8ZM19 2v5m-2.5-2.5h5M19 17v4m-2-2h4',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 image:'M3 4h18v16H3zM3 17l5-5 4 4 4-6 5 6M8 8h.1',
 layout:'M3 4h18v16H3zM11 4v16M11 12h10'
};
function detailAction(icon,label,onClick,disabled=false,primary=false,title){
 return h('button',{type:'button',className:primary?'ib-lit-primary':'ib-lit-secondary','data-done':primary?undefined:!disabled,disabled,onClick,title},
  h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
   h('path',{d:detailIcons[icon]})),label);
}

function detailTool(icon,label,onClick,disabled=false){
 return h('button',{type:'button',className:'ib-lit-mini-btn ib-plot-detail-tool','data-icon':icon,title:label,'aria-label':label,onClick,disabled},
  h('svg',{width:24,height:24,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
   h('path',{d:icon==='folder'?'M2 18V6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v2M2 18l2.5-7H22l-2.4 7.4A2.3 2.3 0 0 1 17.4 20H4a2 2 0 0 1-2-2Z':'M5 5l14 14M19 5 5 19'})));
}

function PlotDetails({row,projectId,run,modify,progress,onPreview,onRedraw,openFile,close}){
 const [starting,setStarting]=useState(false),pane=useRef(null);
 useLayoutEffect(()=>{if(getComputedStyle(pane.current).position==='sticky'){pane.current.focus({preventScroll:true});pane.current.scrollIntoView({block:'nearest'});}},[]);
 const w=row.workflow,spec=w?.renderedSpec||w?.spec,src=thumbnail(row,projectId),title=row.topic||row.title||'未命名绘图';
 const processing=workflowBusy(w)||starting,ready=!!(w?.draft||w?.saved),saved=!!w?.saved;
 const legacyUrl=`/api/lab-artifacts?kind=characterization&projectId=${encodeURIComponent(projectId)}&taskId=${encodeURIComponent(row.id)}&slot=origin`;
 const external=app=>void run(async()=>{setStarting(true);try{await openFile(row,app);}finally{setStarting(false);}});
 const origin=()=>w?external('Origin'):void run(()=>openOfficeArtifact(legacyUrl,'origin'));
 const open=()=>row.image||row.layout?modify(row):ready?onPreview(row.id):w?modify(row):origin();
 const download=url=>void run(()=>downloadVerifiedBinary(url,{silentCancel:true}));
 const redraw=()=>void run(async()=>{setStarting(true);try{await onRedraw(row);}finally{setStarting(false);}});
 const fields=[
  ['类型',row.layout?'多面板排版':row.image?row.image.format+' 图片':spec?chartName(spec.kind):w?'待设置':'历史绘图'],
  ['尺寸',row.image?row.image.saved.width+' × '+row.image.saved.height+' px':spec?spec.widthCm+' × '+spec.heightCm+' cm':null],
  ['数据',w?.raw?.fileName],
  [row.layout||row.image?'修改时间':w?.savedAt?'保存时间':'创建时间',dateText(row.layout?.savedAt||row.image?.savedAt||w?.savedAt||row.createdAt)]
 ];
 return h('aside',{className:'ib-plot-detail',ref:pane,tabIndex:-1,'aria-label':'绘图详情'},
  h('div',{className:'ib-plot-detail-head'},h('h2',null,'绘图详情'),
   h('div',{className:'ib-plot-detail-tools'},
    detailTool('folder','打开所在文件夹',()=>external('folder'),starting||!(w||row.image||row.layout||row.artifactPath||row.artifacts?.origin)),
    detailTool('close','关闭绘图详情',close))),
  src?h('button',{type:'button',className:'ib-plot-detail-picture',onClick:open,disabled:processing,'aria-label':'预览 '+title},h('img',{src,alt:title})):null,
  h('h3',null,title),
  h('dl',null,...fields.filter(([,v])=>v).map(([key,value])=>h('div',{key},h('dt',null,key),h('dd',null,value)))),
  w?h('p',{className:'ib-plot-detail-status',role:'status'},w.status==='failed'?w.error:w.autoStyle?.status==='failed'&&!processing?w.autoStyle.reason:w.stage,
   unsavedPlot(w)&&!processing?' · 点击大图预览并保存草稿':''):null,
  progress&&(processing||progress.status==='running'||progress.status==='failed'||typeof progress.read==='function')?h(PlotStageProgress,{progress,compact:true}):null,
  h('div',{className:'ib-lit-detail-actions ib-plot-detail-actions'},...(row.layout?[
   detailAction('download','下载 PNG',()=>download(layoutArtifact(projectId,row,'layout-png'))),
   detailAction('download','下载 PDF',()=>download(layoutArtifact(projectId,row,'pdf'))),
   detailAction('layout','修改排版',()=>modify(row),false,true)
  ]:row.image?[
   detailAction('image','原始图片',()=>download(imageArtifact(projectId,row,'raw'))),
   detailAction('download','下载图片',()=>download(imageArtifact(projectId,row,'image-export'))),
   detailAction('adjust','修改图片',()=>modify(row),false,true)
  ]:[
   detailAction('data','原始数据',()=>external('Excel'),!w?.raw||starting,false,'用 Excel 打开原始数据副本'),
   detailAction('origin','Origin 工程',origin,starting||(w?!saved&&!w.draft&&!w.originData:!row.artifactPath&&!row.artifacts?.origin),false,'用 Origin 打开工程副本'),
   detailAction('adjust',ready?'手动微调':'继续设置',()=>modify(row),!w||processing),
   detailAction('redraw','AI 重绘',redraw,!w?.raw||processing,true,'使用原始数据重新开始新建绘图流程，保留原条目')
  ])));
}

function PlotImagePreview({row,projectId,onClose,onEdit,onSave}){
 const [error,setError]=useState('');
 useEffect(()=>{const key=e=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[onClose]);
 const download=slot=>{setError('');void downloadVerifiedBinary(artifact(projectId,row,slot),{silentCancel:true}).catch(error=>setError(error.message));};
 return h('div',{className:'ib-plot-backdrop'},h('section',{className:'ib-plot-wizard ib-plot-image-preview',role:'dialog','aria-modal':true,'aria-label':'绘图图片预览'},h('header',{className:'ib-plot-wizard-head'},h('div',null,h('b',null,row.topic),h('small',null,unsavedPlot(row.workflow)?'草稿预览，尚未确认保存':'绘制时间 '+dateText(row.workflow.savedAt))),button('关闭',onClose)),error?h('p',{className:'ib-error',role:'alert'},error):null,h('div',{className:'ib-plot-image-scroll'},row.workflow.saved||row.workflow.draft?h('img',{src:artifact(projectId,row,unsavedPlot(row.workflow)?'draft-preview':'preview'),alt:row.topic}):h('div',{className:'ib-plot-local-full'},h('p',null,'本地草图，非验收图'),h(LivePlotPreview,{url:artifact(projectId,row,'data'),spec:row.workflow.spec,profile:row.workflow.profile,selected:'',onSelect:()=>{},change:()=>{},disabled:true}))),h('footer',{className:'ib-plot-editor-foot'},h('span',null,row.workflow.saved||row.workflow.draft?'Origin 原生图':'本地草图，非验收图'),button('下载 PNG',()=>download(unsavedPlot(row.workflow)?'draft-preview':'preview'),!row.workflow.saved&&!row.workflow.draft),button('下载 PDF',()=>download(unsavedPlot(row.workflow)?'draft-pdf':'pdf'),!row.workflow.saved&&!row.workflow.draft),button('编辑画布',onEdit),unsavedPlot(row.workflow)?button('保存 Origin 工程',onSave,false,true):null)));
}

// React portals bubble through PlottingPanel. Keep its import overlay and
// file importer out of the entire wizard, including disabled drop targets.
function containWizardDrag(event){
 event.preventDefault();
 event.stopPropagation();
}
export const wizardDragHandlers={
 onDragEnter:containWizardDrag,onDragOver:containWizardDrag,
 onDragLeave:containWizardDrag,onDrop:containWizardDrag
};

async function preparePlotReference(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请上传 PNG、JPEG 或 WebP 截图');
 if(file.size>12*1024*1024)throw Error('参考图请小于 12 MB，建议裁剪到单幅图');
 const bitmap=await createImageBitmap(file).catch(()=>{throw Error('无法读取截图，请重新选择图片');});
 try{
  const canvas=document.createElement('canvas');
  for(const limit of [1800,1200,900]){
   const scale=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(blob&&blob.size<=4*1024*1024)return {name:file.name||'粘贴的截图',ratio:frameRatio(ctx.getImageData(0,0,canvas.width,canvas.height)),base64:await fileToBase64(blob)};
  }
  throw Error('截图过大，请裁剪后重试');
 }finally{bitmap.close();}
}

function PlotWizard({row,layoutOnly=false,projectId,call,onCompose,onClose,onRefresh}){
 const w=row.workflow,profile=w.profile,busy=workflowBusy(w);
 const initial=w.selection??(profile?defaultSelection(profile):{xCol:undefined,yCols:[]});
 const [step,setStep]=useState(profile&&w.status!=='inspected'?2:1),[selected,setSelected]=useState(null),[templateId,setTemplateId]=useState(w.plan?.templateId??DEFAULT_TEMPLATE_ID);
 const [selection,setSelection]=useState({xCol:initial.xCol,yCols:[...initial.yCols]});
 const [sheet,setSheet]=useState(w.sheet||''),[header,setHeader]=useState(w.headerRow+1),[intent,setIntent]=useState(initial.intent??''),[error,setError]=useState(''),[submitting,setSubmitting]=useState(false),[submitted,setSubmitted]=useState(false);
 const [topic,setTopic]=useState(row.topic);
 useEffect(()=>{if(profile&&w.status==='inspected')setStep(1);},[profile?.normalizedPath]);
 useEffect(()=>{if(w.status==='failed')setSubmitted(false);},[w.status]);
 useEffect(()=>{if(profile)setSheet(profile.sheet);},[profile?.sheet]);
 useEffect(()=>{setHeader(w.headerRow+1);},[w.headerRow]);
 useEffect(()=>{if(!profile)return;const next=w.selection??defaultSelection(profile);setSelection({xCol:next.xCol,yCols:[...next.yCols]});},[profile?.normalizedPath]);
 let choices=[];try{choices=profile&&selection.yCols.length?selectionChartChoices(profile,[],selection):[];}catch{choices=[];}
 const choicesKey=JSON.stringify(choices.map(choice=>[choice.kind,choice.xCol,choice.yCols,choice.templateId]));
 const dataSelectionDirty=Boolean(profile&&(sheet!==profile.sheet||Number(header)-1!==w.headerRow));
 useEffect(()=>{setSelected(choices[0]?{...choices[0]}:null);},[choicesKey]);
 const [reference,setReference]=useState(null),referenceInput=useRef(null);
 const lock=useRef(false);
 const run=async work=>{if(lock.current)return;lock.current=true;setSubmitting(true);setError('');try{await work();}catch(reason){setError(reason.message);}finally{lock.current=false;setSubmitting(false);}};
 const disabled=busy||submitting;
 const inspect=()=>void run(async()=>{await call('plot_workspace_recommend',{request:{projectId,id:row.id,sheet:sheet||undefined,headerRow:Number(header)-1,intent,inspectOnly:true}});await onRefresh();});
 const uploadReference=file=>void run(async()=>setReference(await preparePlotReference(file)));
 useEffect(()=>{
  if(step!==2||disabled||submitted)return;
  const paste=e=>{const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith('image/'));if(file){e.preventDefault();uploadReference(file);}};
  document.addEventListener('paste',paste);return()=>document.removeEventListener('paste',paste);
 },[step,disabled,submitted]);
 const choose=()=>void run(async()=>{
  if(dataSelectionDirty||!selection.yCols.length)return;
  await call('plot_workspace_select',{request:{projectId,id:row.id,sheet:profile.sheet,headerRow:w.headerRow,xCol:selection.xCol,yCols:selection.yCols,intent}});
  await onRefresh();setStep(2);
 });
 const begin=()=>void run(async()=>{
  await call('plot_records_update',{request:{id:row.id,patch:{topic:topic.trim()||row.topic}}});
  await onCompose(reference?undefined:{kind:selected.kind,xCol:selected.xCol,yCols:selected.yCols,templateId},reference);
  setSubmitted(true);await onRefresh();
 });
 const closeRef=useRef(onClose);closeRef.current=onClose;
 useEffect(()=>{const escape=e=>{if(e.key==='Escape'){e.stopPropagation();closeRef.current();}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[]);
 return h('div',{className:'ib-plot-backdrop',...wizardDragHandlers},h('section',{className:'ib-plot-wizard',role:'dialog','aria-modal':true,'aria-label':'科研绘图向导'},
  h('header',{className:'ib-plot-wizard-head'},h('div',null,h('b',null,layoutOnly?'多面板排版 · '+row.topic:row.topic),h('small',null,w.raw.fileName)),button(busy?'稍后查看':'关闭',onClose,submitting)),
  !layoutOnly?h('nav',{className:'ib-plot-steps','data-plot-guide':'wizard-steps','aria-label':'绘图步骤'},...['数据预处理','图型与模板'].map((label,i)=>h('button',{key:i,'data-active':step===i+1,disabled:disabled||submitted||i===1&&(!profile||!selection.yCols.length||dataSelectionDirty),onClick:()=>{if(i===1&&step===1)choose();else setStep(i+1);}},h('span',null,i+1),label))):null,
  (error||w.error)?h('div',{className:'ib-error',role:'alert'},error||w.error):null,
  busy?h('div',{className:'ib-plot-job',role:'status'},h('span',{className:'ib-plot-spinner'}),w.stage):null,
  submitting&&reference&&step===2?h('div',{className:'ib-plot-job',role:'status'},h('span',{className:'ib-plot-spinner'}),'正在读取参考图并生成图稿…'):null,
  busy&&w.plotProgress?h('div',{style:{padding:'0 22px 10px'}},h(PlotStageProgress,{progress:w.plotProgress})):null,
  submitted?h('div',{className:'ib-plot-plan-note',role:'status'},'AI 正在生成并完善图稿，完成后会自动返回条目；也可以关闭此窗口稍后查看。'):null,
  step===1?h('div',{className:'ib-plot-data','data-plot-guide':'wizard-data'},h('h3',null,'1. 数据预处理'),h('div',{className:'ib-plot-data-file'},h('b',null,w.raw.fileName),h('span',null,(w.raw.byteLength/1024).toFixed(1)+' KB'),button('下载原始数据',()=>void run(()=>downloadVerifiedBinary(artifact(projectId,row,'raw'),{silentCancel:true})))),
   h('div',{className:'ib-plot-form-grid'},h('label',null,'绘图名称',h('input',{value:topic,onChange:e=>setTopic(e.target.value),disabled})),
    h('label',null,'工作表',h('select',{value:sheet,disabled:disabled||!!w.draft,onChange:e=>setSheet(e.target.value)},...(profile?.sheets||[sheet||'读取中']).map(name=>h('option',{key:name,value:name},name)))),
    h('label',null,'表头所在行（0 表示无表头）',h('input',{type:'number',min:0,max:101,value:header,disabled:disabled||!!w.draft,onChange:e=>setHeader(e.target.value)}))),
   h('label',{className:'ib-plot-intent'},'绘图目的（可选）',h('textarea',{value:intent,onChange:e=>setIntent(e.target.value),disabled:disabled||!!w.draft,placeholder:'例如：比较各样本的分布，或观察随时间的变化趋势'})),
   profile?h(DataProfile,{profile}):null,
   profile?h(SelectionMapping,{profile,selection,disabled:disabled||!!w.draft,onChange:patch=>setSelection(old=>({...old,...patch}))}):null,
   !busy&&dataSelectionDirty?h('div',{className:'ib-plot-native-warning',role:'status'},'工作表或「表头所在行」已修改，请先点击下方「预览所选数据」重新识别数据列。'):null,
   !busy&&profile&&!profile.columns.some(col=>col.type==='number'&&col.count>0)&&!dataSelectionDirty?h('div',{className:'ib-plot-native-warning',role:'status'},'当前表头设置下未识别到数值列。若前几行为仪器参数、标题或单位说明，请调整上方「表头所在行」（例如改为 2）后点击「预览所选数据」。'):null,
   !busy&&profile&&selection.yCols.length===0?h('div',{className:'ib-plot-native-warning',role:'status'},'请至少选择一个数值列作为 Y。'):null,
   h('footer',null,button('预览所选数据',inspect,disabled||!!w.draft,dataSelectionDirty),button('下一步：选择图型与模板',choose,disabled||!!w.draft||!selection.yCols.length||dataSelectionDirty,true))):null,
  step===2?h('div',{className:'ib-plot-choose','data-plot-guide':'wizard-choose'},
   h('h3',null,'2. 选择图型与模板，或使用参考图'),
   h('div',{className:'ib-plot-reference','data-active':!!reference,onDrop:e=>{containWizardDrag(e);if(!disabled&&!submitted&&e.dataTransfer.files[0])uploadReference(e.dataTransfer.files[0]);}},
    h('input',{hidden:true,type:'file',accept:'image/png,image/jpeg,image/webp',ref:referenceInput,onChange:e=>{const file=e.target.files[0];e.target.value='';if(file)uploadReference(file);}}),
    reference?h('img',{src:'data:image/png;base64,'+reference.base64,alt:'参考图预览'}):null,
    h('div',null,h('b',null,reference?reference.name:'论文参考图（可选）'),
     h('p',null,reference?'已按参考图模式设置，无需另选图型或尺寸。生成时将截图发给当前视觉模型，按坐标框比例换算尺寸，默认宽 9 cm。':'上传、拖入或按 Ctrl+V 粘贴单幅论文截图，可跳过图型和尺寸选择。支持 PNG、JPEG、WebP。'),
     reference?h('p',null,'仅参考样式，绘图数据来自第一步。建议裁掉图注和其他子图。'):null),
    button(reference?'更换截图':'上传参考图',()=>referenceInput.current?.click(),disabled||submitted),
    reference?button('移除',()=>{setReference(null);setError('');},disabled||submitted):null),
   reference?null:choices.length?h('div',{className:'ib-plot-recommendations'},...choices.map(choice=>h('button',{key:choice.kind,className:'ib-plot-choice','data-selected':selected?.kind===choice.kind,disabled,onClick:()=>setSelected({...choice}),'aria-pressed':selected?.kind===choice.kind},h(ChartGlyph,{kind:choice.kind}),h('div',null,h('b',null,chartName(choice.kind)),h('p',null,chartCatalog.find(chart=>chart.id===choice.kind)?.description))))):!busy?h('div',{className:'ib-plot-empty'},h('p',null,'当前已选列没有可用图型，请返回第一步调整 X/Y。')):null,
   h('div',{className:'ib-plot-mapping'},h('h4',null,'已确认的数据列'),h('p',null,`X：${selection.xCol!==undefined?profile?.columns[selection.xCol]?.name??'—':'未指定'}；Y：${selection.yCols.map(col=>profile?.columns[col]?.name).filter(Boolean).join('、')}`),
    !reference&&selected?.kind==='histogram'?h('label',null,'直方图数据列',h('select',{value:selected.yCols[0],disabled,onChange:e=>setSelected(old=>({...old,yCols:[Number(e.target.value)]}))},...selection.yCols.map(col=>h('option',{key:col,value:col},profile?.columns[col]?.name??String(col))))):null,
    h('p',{className:'ib-muted'},'保留输入行顺序与缺失值。此操作不执行平滑、拟合或统计检验。')),
   !reference&&h('div',{className:'ib-plot-templates'},h('h4',null,'绘图模板'),...PLOT_TEMPLATES.map(template=>h('button',{key:template.id,type:'button',className:'ib-plot-template','data-selected':templateId===template.id,'aria-pressed':templateId===template.id,disabled,onClick:()=>setTemplateId(template.id)},h('b',null,template.name),templateId===template.id?h('em',null,'已选'):null,h('p',null,template.description),h('small',null,`${template.exportSettings.dpi} dpi · ${template.exportSettings.formats.join(' / ')}`)))),
   h('footer',null,button('返回第一步',()=>setStep(1),disabled||submitted),button(submitted?'AI 正在生成…':reference?'按参考图生成':'生成可用图稿',begin,disabled||(!reference&&!selected)||submitted,true,{'data-plot-guide':'wizard-begin'}))):null));
}

function PlotManualEditor({row,projectId,call,onClose,onSave,onDiscard}){
 const w=row.workflow,processing=workflowBusy(w),[error,setError]=useState(''),[zoom,setZoom]=useState(0);
 const run=async work=>{setError('');try{await work();}catch(reason){setError(reason.message);}};
 return h('div',{className:'ib-plot-backdrop'},h('section',{className:'ib-plot-wizard',role:'dialog','aria-modal':true,'aria-label':'微调图稿'},
  h('header',{className:'ib-plot-wizard-head'},h('div',null,h('b',null,'微调 · '+(row.topic||'图稿')),h('small',null,'可选步骤：AI 图稿已生成，可直接保存；仅需要时调整细节')),h('div',{className:'ib-plot-head-actions'},h('label',{className:'ib-plot-zoom'},'缩放',h('select',{'aria-label':'画布缩放',value:zoom,onChange:event=>setZoom(Number(event.target.value))},...ZOOM_LEVELS.map(value=>h('option',{key:value,value},value?value+'%':'适合画布')))),button('关闭',onClose))),
  error?h('div',{className:'ib-error',role:'alert'},error):null,
  h(PlotCanvas,{key:'canvas',row,projectId,call,zoom,onZoom:setZoom,onSave:(spec,localPreviewBase64,confirmRefinement)=>run(()=>onSave(spec,localPreviewBase64,confirmRefinement)),disabled:processing,renderDisabled:processing,onDiscard:()=>run(()=>onDiscard())})
 ));
}

function DataProfile({profile,autoOpenWarnings=false}){
 return h('div',{className:'ib-plot-profile'},h('p',null,`${profile.rows} 行 · ${profile.columns.length} 列`),h('div',{className:'ib-plot-table-scroll'},h('table',null,h('thead',null,h('tr',null,...profile.columns.map(col=>h('th',{key:col.index},col.name,h('small',null,typeName[col.type]))))),h('tbody',null,...profile.sample.map((row,i)=>h('tr',{key:i},...row.map((value,j)=>h('td',{key:j},value===null?'—':String(value)))))))),profile.warnings.length?h('details',{open:autoOpenWarnings||undefined},h('summary',null,`数据提示（${profile.warnings.length}）`),...profile.warnings.map((text,i)=>h('p',{key:i},text))):null);
}

function SelectionMapping({profile,selection,onChange,disabled}){
 const numeric=profile.columns.filter(col=>col.type==='number'&&col.count>0),all=profile.columns.filter(col=>col.count>0);
 const toggle=index=>onChange({yCols:selection.yCols.includes(index)?selection.yCols.filter(i=>i!==index):[...selection.yCols,index]});
 return h('div',{className:'ib-plot-mapping ib-plot-selection'},h('h4',null,'选择需要绘制的数据列'),
  h('div',{className:'ib-plot-selection-grid'},
   h('label',null,'X 数据列（可选）',h('select',{'aria-label':'X 数据列',value:selection.xCol??'',disabled,onChange:e=>{const value=e.target.value===''?undefined:Number(e.target.value);onChange({xCol:value,yCols:value===undefined?selection.yCols:selection.yCols.filter(i=>i!==value)});}},h('option',{value:''},'不指定 X'),...all.map(col=>h('option',{key:col.index,value:col.index},col.name)))),
   h('fieldset',{disabled},h('legend',null,'Y 数据列（数值列，可多选）'),...numeric.map(col=>h('label',{key:col.index,className:'ib-plot-check'},h('input',{type:'checkbox',checked:selection.yCols.includes(col.index),onChange:()=>toggle(col.index)}),col.name)))),
  h('p',{className:'ib-muted'},'X 不能同时作为 Y；直方图只使用一个 Y，箱线图不使用 X。'));
}

function PlotCanvas({row,layoutOnly=false,projectId,call,onSave,onDiscard,disabled,renderDisabled,zoom=0,onZoom}){
 const w=row.workflow;
 const draftKey='ibm-plot-local:'+projectId+':'+row.id;
 const [spec,setSpec]=useState(()=>{try{const local=JSON.parse(localStorage.getItem(draftKey)||'null');if(local?.revision===w.revision)return plotSpecSchema.parse(local.spec);}catch{/* An invalid local draft falls back to the archived spec. */}return plotSpecSchema.parse(w.spec||w.savedSpec||{kind:'line',xCol:0,yCols:[1]});}),[selected,setSelected]=useState(layoutOnly?'layout':'canvas'),[history,setHistory]=useState([]),[future,setFuture]=useState([]),[error,setError]=useState('');
 const viewport=useRef(null),[imageRatio]=useState(1),[fitWidth,setFitWidth]=useState(450);
 const zoomAnchor=useRef(null),viewSnapshot=useRef(null);
 const [autoBusy,setAutoBusy]=useState(false),[previewBusy,setPreviewBusy]=useState(false),editLock=useRef(false),expectedPreview=useRef(null);
 const captureView=()=>{const node=viewport.current;if(!node)return;const paper=node.querySelector('.ib-plot-paper'),rect=node.getBoundingClientRect(),box=paper?.getBoundingClientRect();viewSnapshot.current={left:node.scrollLeft,top:node.scrollTop,viewWidth:node.clientWidth,viewHeight:node.clientHeight,paperX:box?box.left-rect.left+node.scrollLeft:0,paperY:box?box.top-rect.top+node.scrollTop:0,paperWidth:box?.width||1,paperHeight:box?.height||1};};
 useEffect(()=>{const node=viewport.current;if(!node)return;captureView();node.addEventListener('scroll',captureView,{passive:true});return()=>node.removeEventListener('scroll',captureView);},[]);
 useEffect(()=>{const node=viewport.current;if(!node||typeof onZoom!=='function')return;const wheel=event=>{event.preventDefault();const paper=node.querySelector('.ib-plot-paper'),rect=node.getBoundingClientRect(),box=paper?.getBoundingClientRect(),fitPct=box?box.width/Math.max(1,node.clientWidth-40)*100:100,current=zoom>0?zoom:fitPct,next=event.deltaY<0?ZOOM_STEPS.find(value=>value>current+.5):[...ZOOM_STEPS].reverse().find(value=>value<current-.5);if(next===undefined||next===zoom)return;const px=event.clientX-rect.left,py=event.clientY-rect.top,originX=box?box.left-rect.left+node.scrollLeft:0,originY=box?box.top-rect.top+node.scrollTop:0;zoomAnchor.current={rx:(node.scrollLeft+px-originX)/Math.max(1,box?.width||1),ry:(node.scrollTop+py-originY)/Math.max(1,box?.height||1),px,py};onZoom(next);};node.addEventListener('wheel',wheel,{passive:false});return()=>node.removeEventListener('wheel',wheel);},[zoom,onZoom]);
 useLayoutEffect(()=>{const node=viewport.current;if(!node)return;let anchor=zoomAnchor.current;zoomAnchor.current=null;if(!anchor){const before=viewSnapshot.current;if(!before)return;const px=before.viewWidth/2,py=before.viewHeight/2;anchor={rx:(before.left+px-before.paperX)/Math.max(1,before.paperWidth),ry:(before.top+py-before.paperY)/Math.max(1,before.paperHeight),px,py};}const paper=node.querySelector('.ib-plot-paper'),rect=node.getBoundingClientRect(),box=paper?.getBoundingClientRect(),originX=box?box.left-rect.left+node.scrollLeft:0,originY=box?box.top-rect.top+node.scrollTop:0;node.scrollLeft=Math.max(0,originX+anchor.rx*(box?.width||0)-anchor.px);node.scrollTop=Math.max(0,originY+anchor.ry*(box?.height||0)-anchor.py);},[zoom]);
 useLayoutEffect(()=>{captureView();});
 disabled=disabled||autoBusy;renderDisabled=renderDisabled||autoBusy;
 const lockPreview=()=>{editLock.current=true;expectedPreview.current=null;previewRequest.current.seq++;previewRequest.current.edited=true;previewRequest.current.lastHash='';setQuickError('');setPreviewBusy(true);};
 const unlockPreview=()=>{editLock.current=false;expectedPreview.current=null;setPreviewBusy(false);};
 const [specHash,setSpecHash]=useState(null),[nativePixels,setNativePixels]=useState(false),[imageWidth,setImageWidth]=useState(1800),[retryPreview,setRetryPreview]=useState(0);
 const previewRequest=useRef({clientId:crypto.randomUUID(),seq:0,edited:false,lastHash:''}),[quickError,setQuickError]=useState(''),[cachedPreview,setCachedPreview]=useState(null),currentHash=useRef(null);currentHash.current=specHash;
 let specText;try{specText=JSON.stringify(materializeNumericAxes(validatePlotSelection(plotSpecSchema.parse(spec),w.profile),w.profile));}catch{specText=JSON.stringify(spec);}
 useEffect(()=>{let active=true;setSpecHash(null);if(globalThis.crypto?.subtle)void crypto.subtle.digest('SHA-256',new TextEncoder().encode(specText)).then(bytes=>{if(active)setSpecHash([...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join(''));});return()=>{active=false;};},[specText]);
 useEffect(()=>{
  const request=previewRequest.current;
  if(!request.edited||!specHash||w.pendingRefinement||w.status==='saving'||request.lastHash===specHash)return;
  const timer=setTimeout(()=>{
   const parsed=plotSpecSchema.safeParse(spec);if(!parsed.success){setQuickError('请完成有效参数后重试');unlockPreview();return;}
   request.lastHash=specHash;const seq=++request.seq;let deadline;
   const work=call('plot_workspace_preview',{request:{projectId,id:row.id,spec:parsed.data,clientId:request.clientId,requestSeq:seq,wait:true}});
   void Promise.race([work,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('预览更新超时，可继续编辑或重试')),30000);})]).then(result=>{
    if(request.seq!==seq||currentHash.current!==specHash)return;
    setQuickError('');if(result.preview){expectedPreview.current=result.preview.renderId;setCachedPreview(result.preview);}
    else{unlockPreview();setQuickError(result.stale?'预览已被更新，请重试':'Origin 未返回预览图片');}
   }).catch(error=>{if(request.seq===seq&&currentHash.current===specHash){request.lastHash='';setQuickError(error.message);unlockPreview();}}).finally(()=>clearTimeout(deadline));
  },request.legendMove?40:250);return()=>clearTimeout(timer);
 },[call,projectId,row.id,specText,specHash,w.pendingRefinement,w.status,retryPreview]);
 useEffect(()=>{const node=viewport.current;if(!node)return;const fit=()=>setFitWidth(Math.max(100,Math.min(node.clientWidth-40,(node.clientHeight-56)*imageRatio)));fit();const observer=new ResizeObserver(fit);observer.observe(node);return()=>observer.disconnect();},[imageRatio]);
 const baseline=useRef(w.revision),serverSpec=useRef(w.spec),specRef=useRef(spec);specRef.current=spec;
 useEffect(()=>{if(baseline.current!==w.revision||!same(serverSpec.current,w.spec)){baseline.current=w.revision;serverSpec.current=w.spec;previewRequest.current.seq++;previewRequest.current.edited=false;previewRequest.current.lastHash='';setCachedPreview(null);unlockPreview();if(w.spec){setSpec(plotSpecSchema.parse(w.spec));setHistory([]);setFuture([]);}}},[w.revision,w.spec]);
 useEffect(()=>{try{if(same(spec,w.spec))localStorage.removeItem(draftKey);else localStorage.setItem(draftKey,JSON.stringify({revision:w.revision,spec}));}catch{/* Storage quota/privacy settings must not interrupt editing. */}},[spec,w.revision,w.spec,draftKey]);
 const onlyLegendMoved=(a,b)=>same({...a,legendX:b.legendX,legendY:b.legendY},b);
 const change=patch=>{if(disabled||same({...specRef.current,...patch},specRef.current))return;lockPreview();previewRequest.current.legendMove=Object.keys(patch).every(k=>k==='legendX'||k==='legendY');setNativePixels(false);setHistory(old=>[...old,specRef.current].slice(-50));setFuture([]);setSpec(old=>({...old,...patch}));};
 const execute=async(save,confirmRefinement=false)=>{
  try{const parsed=plotSpecSchema.parse(spec);if(!parsed.yCols.length)throw Error('至少选择一个 Y 数据列');setError('');await onSave(parsed,undefined,confirmRefinement);}
  catch(reason){setError(reason.issues?.[0]?.message||reason.message);}
 };
 const image=w.draft||w.saved,meta=image?.previewMeta,fresh=!!w.draft&&(meta?!!specHash&&meta.specHash===specHash:same(spec,plotSpecSchema.parse(w.renderedSpec||w.savedSpec||w.spec))),progress=w.workingPreview&&specHash===w.workingPreview.specHash?w.workingPreview:null,currentQuick=!w.pendingRefinement?(cachedPreview?.specHash===specHash?cachedPreview:w.quickPreview?.specHash===specHash?w.quickPreview:null):null;
 // Keep the last completed render on screen while the next edit is pending.
 // A preview for the current spec still takes precedence over the final image.
 const quick=currentQuick||(!fresh&&!w.pendingRefinement?(cachedPreview||w.quickPreview):null),quickRow=quick?{...row,workflow:{...w,quickPreview:quick}}:row;
 // 已有 Origin 真图时全程留在 Origin 真图上，后台增量刷新后无缝替换；仅无 Origin 图时回落离线草图。
 const surface=choosePreviewSurface({pending:!w.pendingRefinement&&(previewBusy||(!image&&!progress&&!quick)),hasProfile:!!w.profile,hasImage:!!(image||progress||quick),hasFinal:!!image,hasError:!!quickError,hasCurrent:!!currentQuick});
 const objectName=selected.startsWith('axis-title:')?selected.slice(11).toUpperCase()+' 坐标轴标题':selected.startsWith('ticks:')?selected.slice(6).toUpperCase()+' 轴数字刻度':selected.startsWith('series')?'数据系列':selected.startsWith('note:')?'标注':{canvas:'画布',x:'X 坐标轴',y:'Y 坐标轴',title:'图标题',legend:'图例',annotations:'文字与标注',layout:'多面板排版'}[selected];
 return h('div',{className:'ib-plot-editor','data-native-pixels':nativePixels||undefined,'aria-busy':previewBusy},
  nativePixels?h('p',{className:'ib-muted'},'按图片像素宽度显示；浏览器缩放和设备像素比可能影响屏幕截图，逐像素验证应比较导出文件。'):null,
  error?h('p',{className:'ib-error',role:'alert'},error):null,
  quickError||w.quickStatus?.error?h('p',{className:'ib-plot-native-warning',role:'status'},'快速预览不可用：'+(quickError||w.quickStatus.error)+'；保留上次图片。',button('重试预览',()=>{lockPreview();setRetryPreview(value=>value+1);},disabled)):null,
  image?.pixelVerification?.equal===false?h('p',{className:'ib-plot-native-warning',role:'status'},'本次进度图与最终图的像素不同；请以最终导出图为准。'):null,
  image?.readback?.layoutFallback?h('p',{className:'ib-plot-native-warning',role:'status'},image.readback.layoutFallback):null,
  w.pendingRefinement?h('p',{className:'ib-plot-native-warning',role:'status'},'精修候选尚未保存。请核对文字是否重叠、裁切以及整体可读性；位置分数不能证明视觉效果改善。'):null,
  image?.readback?.collision?.legendOverlap&&!currentQuick?h('p',{className:'ib-plot-native-warning',role:'alert'},'图例可能遮挡数据，请将图例拖到空白区域。'):null,
  image?.readback?.collision?.status==='detected'&&!currentQuick?h('p',{className:'ib-plot-native-warning',role:'alert'},'估算检测到坐标轴文字重叠或裁切，不能保存此图，请调整并重新生成。'):null,


  h('div',{className:'ib-plot-editor-body'},h('div',{className:'ib-plot-object-tree','aria-label':'图形对象'},h('b',null,'图形对象'),...(layoutOnly?[["layout","多面板排版"]]:[["canvas","画布"],["title","图标题"],["x","X 坐标轴"],["y","Y 坐标轴"],["series","数据系列"],...spec.yCols.map(col=>['series:'+col,w.profile?.columns[col]?.name||'系列 '+col]),["legend","图例"],["annotations","文字与标注"]]).map(([id,name])=>h('button',{key:id,'data-selected':selected===id||(['x','y'].includes(id)&&[id,'ticks:'+id,'axis-title:'+id].includes(selected)),onClick:()=>setSelected(id)},name))),
   h('div',{className:'ib-plot-canvas-scroll',ref:viewport},h('div',{className:'ib-plot-paper',style:{width:nativePixels?imageWidth+'px':zoom?zoom+'%':fitWidth+'px'}},surface==='local'?h('div',{className:'ib-plot-live-surface'},h('p',{className:'ib-plot-live-note'},LOCAL_PREVIEW_BOUNDARY),h(LivePlotPreview,{url:artifact(projectId,row,'data'),spec,profile:w.profile,selected,onSelect:layoutOnly?()=>{}:setSelected,change,disabled,onError:message=>{setQuickError(message);unlockPreview();}})):(image||progress||quick)?h('figure',null,h('div',{className:'ib-plot-native-frame',style:{opacity:previewBusy?.92:1,transition:'opacity .12s ease',pointerEvents:undefined},'aria-busy':previewBusy},previewBusy?h('span',{className:'ib-plot-sync-badge',role:'status'},'Origin 同步中…'):null,h('img',{src:artifact(projectId,quick?quickRow:row,progress?'working-preview':quick?'quick-preview':w.draft?'draft-preview':'preview'),alt:'Origin 绘图',draggable:false,onLoad:e=>{setImageWidth(e.currentTarget.naturalWidth||1800);requestAnimationFrame(captureView);if(expectedPreview.current&&new URL(e.currentTarget.src).searchParams.get('r')===expectedPreview.current)unlockPreview();},onError:()=>{if(editLock.current){setQuickError('Origin 图片加载失败，请重试');unlockPreview();}},style:{width:'100%',height:'auto'}}),!nativePixels&&!progress&&!w.pendingRefinement&&(quick?.scene||image?.scene)?.layers?.length?h(NativeSceneOverlay,{profile:w.profile,previewBusy,shown:quick?spec:(w.renderedSpec||w.savedSpec||spec),scene:quick?.scene||image.scene,canvas:quick?.canvas||(!quick?image.canvas:undefined),spec,selected,onSelect:layoutOnly?()=>{}:setSelected,change,disabled,panelEditing:layoutOnly}):null)):h('p',{role:'status'},'Origin 正在生成图片…'))),
   h('aside',{className:'ib-plot-properties'},h('h4',null,objectName),h(BufferedEditorProperties,{selected,spec,change,profile:w.profile,disabled,scene:quick?.scene||image?.scene,onSelect:setSelected}),
   )),
  h('footer',{className:'ib-plot-editor-foot'},!layoutOnly&&!w.pendingRefinement?button('整理坐标轴',()=>change(readableDraft(spec,w.profile)),disabled||previewBusy,false,{title:'按全部数据整理范围、字号和线宽。跨度达到千倍的频率轴可能改用对数刻度，可撤销。'}):null,w.status==='failed'&&w.error?h('span',{className:'ib-error',role:'alert'},'保存 / 绘图失败：'+w.error):null,h('span',null,w.savedAt?'上次保存 '+dateText(w.savedAt):'初版尚未确认保存'),button(w.saved?'放弃本次修改':'重新选择图样式',onDiscard,renderDisabled),w.pendingRefinement&&fresh?button('确认精修候选并保存',()=>execute(true,true),renderDisabled,true,{'data-plot-guide':'canvas-save'}):button('保存 Origin 工程',()=>execute(true),renderDisabled,true,{'data-plot-guide':'canvas-save'})));
}
