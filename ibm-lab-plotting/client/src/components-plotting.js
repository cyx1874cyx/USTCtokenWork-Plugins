import {frameRatio,readableDraft} from '../../src/plot/readable.js';
import {useState,useEffect,useLayoutEffect,useCallback,useRef} from 'react';
import {createPortal} from 'react-dom';
import {h,fileToBase64,openOfficeArtifact,downloadVerifiedBinary,ReadingContextMenu,openExternalUrl} from 'dsh-lab-agent/client-sdk';
import {chartCatalog,plotSpecSchema,materializeNumericAxes,validatePlotSelection} from '../../src/plot/workspace.js';
import {plotNeedsAttention} from '../../src/plot/guided.js';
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

export {plotNeedsAttention};

const busyStatus=new Set(['analyzing','recommending','generating','saving']);
const workflowBusy=w=>busyStatus.has(w?.status)||w?.autoStyle?.status==='running';
const ZOOM_LEVELS=[0,25,33,50,67,75,90,100,110,125,150,175,200,250,300];
const ZOOM_STEPS=ZOOM_LEVELS.slice(1);
const artifact=(projectId,row,slot)=>`/api/lab-artifacts?kind=plotting&projectId=${encodeURIComponent(projectId)}&recordId=${encodeURIComponent(row.id)}&slot=${slot}&v=${encodeURIComponent((slot==='image-source'||slot==='guided-reference')?row.workflow?.guided?.referenceFile?.sha256||'':slot==='quick-preview'?row.workflow?.quickPreview?.sha256||'':slot==='working-preview'?row.workflow?.workingPreview?.sha256||'':slot.startsWith('draft-')?row.workflow?.draft?.preview.sha256||'':row.workflow?.saved?.preview.sha256||'')}${slot==='quick-preview'?'&r='+encodeURIComponent(row.workflow?.quickPreview?.renderId||''):''}`;
const chartName=kind=>chartCatalog.find(row=>row.id===kind)?.name||'科研绘图';
const dateText=value=>value?new Date(value).toLocaleString('zh-CN',{hour12:false}):'尚未保存';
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

import { Studio } from './studio/view.js';

export function PlottingPanel(props){
 const [legacy,setLegacy]=useState(false);
 return legacy?h('div',{style:{height:'100%',overflow:'auto'}},
 h('button',{onClick:()=>setLegacy(false)},'返回 Python 绘图'),h(LegacyPanel,props)):
 h(Studio,{...props,key:props.projectId,onLegacy:()=>setLegacy(true)});
}

function LegacyPanel({projectId,call,onRefineConversation,headerTarget=null,progressAdapter=null,active=true}){
 const [rows,setRows]=useState([]),[legacy,setLegacy]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[snackbar,setSnackbar]=useState('');
 const [layoutPicker,setLayoutPicker]=useState(false),[openId,setOpenId]=useState(null),[openMode,setOpenMode]=useState('annotate'),[editId,setEditId]=useState(null),[previewId,setPreviewId]=useState(null),[newPlot,setNewPlot]=useState(false),[uploading,setUploading]=useState(false),[drag,setDrag]=useState(false);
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
 useEffect(()=>{if(!snackbar)return;const timer=setTimeout(()=>setSnackbar(''),2400);return()=>clearTimeout(timer);},[snackbar]);
 const showSnack=useCallback(msg=>{if(msg)setSnackbar(msg);},[]);

 const fileInput=useRef(null),uploadLock=useRef(false),depth=useRef(0),projectRef=useRef(projectId);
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
 useEffect(()=>{setPicked([]);setRows([]);setLegacy([]);setLoading(true);setLayoutPicker(false);setOpenId(null);setOpenMode('annotate');setEditId(null);setPreviewId(null);setNewPlot(false);setEntryMenu(null);setError('');setNotice('');setSnackbar('');setActiveGuide(null);guideSeen.current=new Set();},[projectId]);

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
   if(openId===id)setOpenId(null);if(editId===id)setEditId(null);if(previewId===id)setPreviewId(null);
   setNotice('绘图条目已删除；原始数据、已归档工程和关联对话已保留。');await refresh();
  }catch(reason){if(projectRef.current===target)setError(reason.message);}finally{deleteLock.current=false;}
 };

 const upload=async files=>{
  if(uploadLock.current)return;
  if(!files.length||files.length>20){setError('每次请选择 1–20 个文件，每个文件生成一个条目。');return;}
  for(const file of files){if(!/\.(csv|tsv|txt|xlsx|xls|png|jpe?g|webp|tiff?|bmp|gif)$/i.test(file.name)){setError('请选择 CSV、TXT、TSV、Excel 或 PNG、JPEG、WebP、TIFF、BMP、GIF 图片');return;}if(!file.size||file.size>25*1024*1024){setError(file.name+'：文件为空或超过 25 MB');return;}}
  uploadLock.current=true;setUploading(true);setError('');const target=projectId;
  try{
   const failures=[];let latest;
   for(const file of files){if(projectRef.current!==target)break;try{
    const result=await call('plot_workspace_upload',{request:{projectId,name:file.name,base64:await fileToBase64(file),guided:true}});
    if(projectRef.current!==target)return;latest=result.record;setRows(old=>[result.record,...old.filter(row=>row.id!==result.record.id)]);
   }catch(reason){failures.push(file.name+'：'+reason.message);}}
   if(projectRef.current!==target)return;
   if(latest){setNewPlot(false);if(files.length===1){setOpenMode('annotate');setOpenId(latest.id);}else setNotice('已导入文件，每个文件已生成独立条目。');await refresh();}
   if(failures.length)setError(failures.join('；'));
  }catch(reason){if(projectRef.current===target)setError(reason.message);}finally{uploadLock.current=false;setUploading(false);}
 };

 const autoSaveSpec=useCallback(async(id,spec,revision)=>{
  const targetRow=rows.find(r=>r.id===id);
  const rev=revision??targetRow?.workflow?.revision;
  if(rev===undefined)return;
  try{
   const result=await call('plot_workspace_render',{request:{projectId,id,spec,revision:rev,save:true,autoSave:true}});
   if(projectRef.current===projectId&&result?.record){
    setRows(old=>old.map(item=>item.id===id?result.record:item));
    showSnack('微调修改已自动保存至 Origin 工程');
   }
  }catch(reason){
   if(projectRef.current===projectId)setError('自动保存失败：'+reason.message);
  }
 },[call,projectId,rows,showSnack]);

 const modify=(row,mode='annotate')=>{
  setOpenMode(mode);
  setOpenId(row.id);
 };
 const openFile=async(row,application)=>{
  await call('plot_workspace_open',{request:{projectId,id:row.id,application}});
  if(application!=='folder'&&projectRef.current===projectId)setNotice('已请求 '+application+' 打开临时副本。要保留修改，请另存为。');
 };
 const redraw=async row=>{
  if(uploadLock.current)return;
  uploadLock.current=true;setUploading(true);
  try{
   const {record}=await call('plot_workspace_upload',{request:{projectId,sourceId:row.id,guided:true}});
   if(projectRef.current!==projectId)return;
   setRows(old=>[record,...old.filter(item=>item.id!==record.id)]);
   setNewPlot(false);setOpenMode('annotate');setOpenId(record.id);
  }finally{uploadLock.current=false;setUploading(false);}
 };

 const list=[...rows,...legacy].sort((a,b)=>(b.layout?.savedAt||b.image?.savedAt||b.workflow?.savedAt||b.createdAt||'').localeCompare(a.layout?.savedAt||a.image?.savedAt||a.workflow?.savedAt||a.createdAt||''));
 const progressFor=row=>typeof progressAdapter==='function'?progressAdapter({row,projectId,call}):(row.workflow?.plotProgress??row.plotProgress??null);
 const current=rows.find(row=>row.id===openId),manualRow=rows.find(row=>row.id===editId),hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 const guideContext=(current||newPlot)?(current?.layout?'layout':current?.image?'image':'wizard'):(!loading&&!layoutPicker&&!previewId?'panel':null);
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
 const actions=h('span',{className:'ib-plot-main-actions'},h(OriginConnection,{projectId,call,guideTarget:'panel-origin'}),button('指引',()=>openGuide(guideContext||'panel')),button('多面板排版',()=>setLayoutPicker(true),!canLayout,canLayout,{title:'按住 Ctrl 选择 2–60 张已生成的图','data-plot-guide':'panel-layout'}),button(uploading?'正在导入…':'＋ 新建绘图',()=>{setError('');setOpenId(null);setNewPlot(true);},uploading,true,{'data-plot-guide':'panel-new'}));

 return h('section',{className:'ib-plotting','data-task-kind':'plot','data-dragging':drag||undefined,
  onDragEnter:e=>{if(!hasFiles(e))return;e.preventDefault();e.stopPropagation();depth.current++;setDrag(true);},
  onDragOver:e=>{if(hasFiles(e)){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';}},
  onDragLeave:e=>{if(!hasFiles(e)&&!drag)return;e.preventDefault();e.stopPropagation();if(--depth.current<=0){depth.current=0;setDrag(false);}},
  onDrop:e=>{if(!hasFiles(e))return;e.preventDefault();e.stopPropagation();depth.current=0;setDrag(false);void upload(Array.from(e.dataTransfer.files||[]));}},
  headerTarget?createPortal(actions,headerTarget):h('div',{className:'ib-plot-toolbar'},h('div',null,h('h2',null,'科研绘图'),h('p',null,'导入数据生成 Origin 图，或拖入图片进行裁剪、旋转与归档。')),actions),
  error?h('div',{className:'ib-error',role:'alert'},error):null,
  notice?h('p',{className:'ib-plot-notice',role:'status'},notice):null,
  snackbar?createPortal(h('div',{className:'ib-m3-snackbar',role:'status'},snackbar),document.body):null,
  h('input',{ref:fileInput,type:'file',hidden:true,multiple:true,accept:'.csv,.tsv,.txt,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,.gif',onChange:e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)void upload(files);}}),
  loading?h('p',{className:'ib-muted'},'正在读取绘图条目…'):!list.length?h('button',{className:'ib-plot-empty','data-plot-guide':'panel-empty',onClick:()=>setNewPlot(true)},h(ChartGlyph,{kind:'line_symbol'}),h('b',null,'创建第一张科研图'),h('span',null,'导入实验数据、填写绘图描述或上传参考图片')):
   h(PlotGallery,{key:projectId,projectId,list,picked,setPicked,run,modify,progressFor,onMenu:setEntryMenu,onPreview:setPreviewId,onRedraw:redraw,openFile}),
  entryMenu?h(ReadingContextMenu,{menu:entryMenu,label:'绘图条目操作',onClose:()=>setEntryMenu(null),onDelete:ids=>void remove(ids)}):null,
  drag?h('div',{className:'ib-plot-drop-hint'},'松开以导入文件并创建条目'):null,
  previewId&&rows.some(row=>row.id===previewId)?createPortal(h(PlotImagePreview,{row:rows.find(row=>row.id===previewId),projectId,onClose:()=>setPreviewId(null),onEdit:()=>{const id=previewId;setPreviewId(null);setOpenMode('annotate');setOpenId(id);}}),document.body):null,
  layoutPicker?createPortal(h(LayoutPicker,{rows,projectId,initialIds:layoutIds,onClose:()=>setLayoutPicker(false),onChoose:createLayout}),document.body):null,
  newPlot&&!current?createPortal(h(PlotWizard,{key:projectId+':new',row:null,projectId,call,initialStep3Mode:'annotate',onRecordCreated:record=>{setRows(old=>[record,...old.filter(r=>r.id!==record.id)]);setNewPlot(false);setOpenMode('annotate');setOpenId(record.id);},onRecordUpdated:record=>setRows(old=>old.map(r=>r.id===record.id?record:r)),onAutoSaveSpec:autoSaveSpec,onSnack:showSnack,onClose:()=>setNewPlot(false),onRefresh:refresh}),document.body):null,
  current?createPortal(current.layout?h(LayoutEditor,{key:projectId+current.id,row:current,rows,projectId,call,onRequestGuide:requestGuide,onOpenGuide:openGuide,onClose:()=>setOpenId(null),onSaved:record=>setRows(old=>old.map(item=>item.id===record.id?record:item))}):current.image?h(ImageEntryEditor,{key:projectId+current.id,row:current,projectId,call,onRequestGuide:requestGuide,onOpenGuide:openGuide,onClose:()=>setOpenId(null),onSaved:record=>{setRows(old=>old.map(item=>item.id===record.id?record:item));setOpenId(null);setNotice('图片已保存。');}}):h(PlotWizard,{key:projectId+current.id,row:current,projectId,call,initialStep3Mode:openMode,onRecordCreated:record=>{setRows(old=>[record,...old.filter(r=>r.id!==record.id)]);setOpenId(record.id);},onRecordUpdated:record=>setRows(old=>old.map(r=>r.id===record.id?record:r)),onAutoSaveSpec:autoSaveSpec,onSnack:showSnack,onClose:()=>setOpenId(null),onRefresh:refresh}),document.body):null,
  manualRow?createPortal(h(PlotManualEditor,{key:projectId+manualRow.id,row:manualRow,projectId,call,onAutoSaveSpec:autoSaveSpec,onClose:()=>setEditId(null)}),document.body):null,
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
    const alert=plotNeedsAttention(item),itemBusy=workflowBusy(item.workflow);
    return h('button',{key:item.id,type:'button',ref:item.id===selected?activeTile:null,className:'ib-plot-tile','data-needs-attention':alert.attention||undefined,title:alert.attention?`${title}（${alert.reason}）`:title,'aria-pressed':chosen,draggable:true,
     onDragStart:e=>{
      dragging.current=chosen?selection:[item.id];e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(plotDragType,projectId);
     },onDragEnd:endDrag,
     onClick:e=>setPicked(selectPlot(selection,item.id,e.ctrlKey||e.metaKey)),
     onDoubleClick:e=>{if(!e.ctrlKey&&!e.metaKey&&item.workflow)modify(item,'annotate');},
     onContextMenu:e=>{e.preventDefault();e.stopPropagation();onMenu({x:e.clientX,y:e.clientY,reportIds:[item.id]});}},
     alert.attention?h('span',{className:'ib-m3-alert-badge',title:alert.reason,'aria-label':'需要处理：'+alert.reason},'!'):itemBusy?h('span',{className:'ib-m3-busy-badge',title:item.workflow?.stage||'正在处理…'}):null,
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
 const w=row.workflow,spec=w?.savedSpec||w?.renderedSpec||w?.spec,src=thumbnail(row,projectId),title=row.topic||row.title||'未命名绘图';
 const processing=workflowBusy(w)||starting,ready=!!(w?.draft||w?.saved),saved=!!w?.saved;
 const alert=plotNeedsAttention(row);
 const legacyUrl=`/api/lab-artifacts?kind=characterization&projectId=${encodeURIComponent(projectId)}&taskId=${encodeURIComponent(row.id)}&slot=origin`;
 const external=app=>void run(async()=>{setStarting(true);try{await openFile(row,app);}finally{setStarting(false);}});
 const origin=()=>w?external('Origin'):void run(()=>openOfficeArtifact(legacyUrl,'origin'));
 const open=()=>row.image||row.layout?modify(row):ready?onPreview(row.id):w?modify(row,'annotate'):origin();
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
  w?h('p',{className:'ib-plot-detail-status',role:'status'},alert.attention?('! '+alert.reason):(w.autoStyle?.status==='failed'&&!processing?w.autoStyle.reason:w.stage)):null,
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
   detailAction('adjust',ready?'框选与微调':'继续引导',()=>modify(row,ready?'annotate':'annotate'),!w||processing,ready?false:alert.attention),
   detailAction('redraw','AI 重绘',redraw,!w?.raw||processing,true,'使用原始数据重新开始三步引导流程，保留原条目')
  ])));
}

function PlotImagePreview({row,projectId,onClose,onEdit}){
 const [error,setError]=useState('');
 useEffect(()=>{const key=e=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[onClose]);
 const download=slot=>{setError('');void downloadVerifiedBinary(artifact(projectId,row,slot),{silentCancel:true}).catch(error=>setError(error.message));};
 return h('div',{className:'ib-plot-backdrop'},h('section',{className:'ib-plot-wizard ib-plot-image-preview',role:'dialog','aria-modal':true,'aria-label':'绘图图片预览'},h('header',{className:'ib-plot-wizard-head'},h('div',null,h('b',null,row.topic),h('small',null,'自动保存于 '+dateText(row.workflow.savedAt))),button('关闭',onClose)),error?h('p',{className:'ib-error',role:'alert'},error):null,h('div',{className:'ib-plot-image-scroll'},row.workflow.saved||row.workflow.draft?h('img',{src:artifact(projectId,row,unsavedPlot(row.workflow)?'draft-preview':'preview'),alt:row.topic}):null),h('footer',{className:'ib-plot-editor-foot'},h('span',null,'Origin 原生图'),button('下载 PNG',()=>download(unsavedPlot(row.workflow)?'draft-preview':'preview'),!row.workflow.saved&&!row.workflow.draft),button('下载 PDF',()=>download(unsavedPlot(row.workflow)?'draft-pdf':'pdf'),!row.workflow.saved&&!row.workflow.draft),button('框选与微调',onEdit,false,true))));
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

function inferInitialWizardStep(w){
 if(!w)return 1;
 if(w.saved||w.draft||w.guided?.phase==='building'||w.guided?.phase==='ready')return 3;
 if(w.guided?.phase==='asking'||w.guided?.phase==='questions'||w.status==='recommending'||w.status==='recommended')return 2;
 return 1;
}

/**
 * Material Design 3 恒定尺寸三步引导工作台：
 * 1. 数据与参考（左上导入原始数据、左下描述小框、右侧可选参考图）
 * 2. AI 补充提问（全区无外框、选项垂直排列、作答后左右平滑平移、仅保留底部圆点）
 * 3. 成图与微调（M3 分段按钮切换「框选批注 AI 返修」与「手动微调」；生成完即自动保存，退出微调亦自动保存）
 */
function PlotWizard({row,projectId,call,initialStep3Mode='annotate',onRecordCreated,onRecordUpdated,onAutoSaveSpec,onSnack,onClose,onRefresh}){
 const w=row?.workflow;
 const busy=workflowBusy(w);
 const [step,setStep]=useState(()=>inferInitialWizardStep(w));
 const [step3Mode,setStep3Mode]=useState(initialStep3Mode==='manual'?'manual':'annotate');
 const [topic,setTopic]=useState(row?.topic||'');
 const [description,setDescription]=useState(w?.guided?.description||w?.selection?.intent||'');
 const [localRef,setLocalRef]=useState(null);
 const [refCleared,setRefCleared]=useState(false);
 const [questions,setQuestions]=useState(()=>w?.guided?.questions||[]);
 const [activeQ,setActiveQ]=useState(()=>{
  const qs=w?.guided?.questions||[];
  const idx=qs.findIndex(q=>!q.answered);
  return idx>=0?idx:(w?.guided?.activeQuestionIdx||0);
 });
 const [boxes,setBoxes]=useState([]);
 const [draftBox,setDraftBox]=useState(null);
 const [draftBoxText,setDraftBoxText]=useState('');
 const [zoom,setZoom]=useState(0);
 const [manualDirty,setManualDirty]=useState(false);
 const [submitting,setSubmitting]=useState(false);
 const [error,setError]=useState('');

 const dataFileInput=useRef(null),refFileInput=useRef(null),stageRef=useRef(null),liveBoxRef=useRef(null);
 const lock=useRef(false),slideTimer=useRef(null),dirtySpecRef=useRef(null),wasGeneratingRef=useRef(false);

 // 当后台任务（AI 生成提问 / AI 首次绘图 / AI 框选返修）完成时自动同步步骤与提示
 useEffect(()=>{
  if(!w)return;
  if(w.guided?.questions?.length&&!questions.length){
   setQuestions(w.guided.questions);
   const firstUnans=w.guided.questions.findIndex(q=>!q.answered);
   setActiveQ(firstUnans>=0?firstUnans:(w.guided.activeQuestionIdx||0));
  }else if(w.guided?.questions?.length&&w.status==='recommended'&&step===2){
   setQuestions(w.guided.questions);
  }
  if(w.status==='generating'||w.status==='saving'){
   wasGeneratingRef.current=true;
  }else if(wasGeneratingRef.current&&w.status==='completed'&&w.saved){
   wasGeneratingRef.current=false;
   setStep(3);
   onSnack?.(w.stage?.includes('返修')?'AI 已完成返修并自动保存':'AI 图稿已生成并自动保存');
  }
 },[w?.status,w?.revision,w?.guided?.phase]);

 useEffect(()=>()=>clearTimeout(slideTimer.current),[]);

 const run=async work=>{
  if(lock.current)return;
  lock.current=true;setSubmitting(true);setError('');
  try{await work();}catch(reason){setError(reason.message);}
  finally{lock.current=false;setSubmitting(false);}
 };
 const disabled=busy||submitting;

 // 退出手动微调或关闭窗口时，若有未保存的手动微调参数，立即自动保存至 Origin 工程
 const flushManualAutoSave=useCallback(()=>{
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  const dirty=dirtySpecRef.current;
  if(!row?.id||!w||!dirty)return;
  const baseSpec=w.savedSpec||w.renderedSpec||w.spec;
  if(baseSpec&&same(dirty,baseSpec)){
   dirtySpecRef.current=null;setManualDirty(false);
   return;
  }
  const specToSave=dirty;
  dirtySpecRef.current=null;
  setManualDirty(false);
  void onAutoSaveSpec?.(row.id,specToSave,w.revision);
 },[row?.id,w,onAutoSaveSpec]);

 const handleExit=useCallback(()=>{
  if(step===3&&(step3Mode==='manual'||dirtySpecRef.current)){
   flushManualAutoSave();
   onClose();
   return;
  }
  if(row?.id&&w&&!busy){
   if(step===1&&!w.saved&&!w.draft){
    void call('plot_workspace_select',{request:{
     guidedAction:'setup',projectId,id:row.id,
     topic:topic.trim()||row.topic,description,
     ...(localRef?{referenceBase64:localRef.base64,referenceRatio:localRef.ratio}:{}),
     ...(refCleared?{clearReference:true}:{})
    }}).then(res=>{if(res?.record)onRecordUpdated?.(res.record);}).catch(()=>{});
   }else if(step===2&&questions.length&&!w.saved&&!w.draft){
    void call('plot_workspace_select',{request:{
     guidedAction:'answer',projectId,id:row.id,questions,activeQuestionIdx:activeQ
    }}).then(res=>{if(res?.record)onRecordUpdated?.(res.record);}).catch(()=>{});
   }
  }
  onClose();
 },[step,step3Mode,flushManualAutoSave,onClose,row,w,busy,call,projectId,topic,description,localRef,refCleared,questions,activeQ,onRecordUpdated]);

 const closeRef=useRef(handleExit);closeRef.current=handleExit;
 useEffect(()=>{
  const escape=e=>{if(e.key==='Escape'){e.stopPropagation();closeRef.current();}};
  document.addEventListener('keydown',escape);
  return()=>document.removeEventListener('keydown',escape);
 },[]);

 // 第一步支持 Ctrl+V 粘贴论文参考图
 const uploadReference=file=>void run(async()=>{
  const prepared=await preparePlotReference(file);
  setLocalRef(prepared);
  setRefCleared(false);
 });
 useEffect(()=>{
  if(step!==1||disabled)return;
  const paste=e=>{
   const file=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith('image/'));
   if(file){e.preventDefault();uploadReference(file);}
  };
  document.addEventListener('paste',paste);
  return()=>document.removeEventListener('paste',paste);
 },[step,disabled]);

 // 第一步导入或更换原始数据文件
 const handleDataFile=file=>void run(async()=>{
  if(!file)return;
  if(!/\.(csv|tsv|txt|xlsx|xls|png|jpe?g|webp|tiff?|bmp|gif)$/i.test(file.name))throw Error('请选择 CSV、TXT、TSV、Excel 或图片文件');
  if(!file.size||file.size>25*1024*1024)throw Error('文件为空或超过 25 MB');
  const base64=await fileToBase64(file);
  const res=await call('plot_workspace_upload',{request:{
   projectId,name:file.name,base64,guided:true,
   ...(row?.id&&!w?.saved&&!w?.draft?{replaceId:row.id}:{}),
   description
  }});
  let nextRecord=res.record;
  if(!topic.trim())setTopic(nextRecord.topic||'');
  if(localRef&&nextRecord?.workflow){
   const setupRes=await call('plot_workspace_select',{request:{
    guidedAction:'setup',projectId,id:nextRecord.id,
    topic:topic.trim()||nextRecord.topic,description,
    referenceBase64:localRef.base64,referenceRatio:localRef.ratio
   }});
   if(setupRes?.record)nextRecord=setupRes.record;
   setLocalRef(null);
  }
  onRecordCreated?.(nextRecord);
  await onRefresh?.();
 });

 // 第一步 -> 第二步：触发 AI 分析原始数据、描述与参考图并生成提问
 const goStep2Ask=()=>void run(async()=>{
  if(!row?.id)throw Error('请先导入实验数据文件');
  const res=await call('plot_workspace_recommend',{request:{
   guidedAction:'ask',projectId,id:row.id,
   topic:topic.trim()||row.topic,description,
   ...(localRef?{referenceBase64:localRef.base64,referenceRatio:localRef.ratio}:{}),
   ...(refCleared?{clearReference:true}:{})
  }});
  setLocalRef(null);setRefCleared(false);
  if(res?.record)onRecordUpdated?.(res.record);
  setStep(2);
  await onRefresh?.();
 });

 // 第二步选择选项后保存并自动向左平滑平移到下一题
 const chooseAnswer=(qIdx,optVal)=>{
  const nextQs=questions.map((q,i)=>i===qIdx?{...q,answer:optVal,answered:true}:q);
  setQuestions(nextQs);
  const nextActive=qIdx<nextQs.length-1?qIdx+1:qIdx;
  if(row?.id){
   void call('plot_workspace_select',{request:{
    guidedAction:'answer',projectId,id:row.id,questions:nextQs,activeQuestionIdx:nextActive
   }}).then(res=>{if(res?.record)onRecordUpdated?.(res.record);}).catch(()=>{});
  }
  if(qIdx<nextQs.length-1){
   clearTimeout(slideTimer.current);
   slideTimer.current=setTimeout(()=>setActiveQ(qIdx+1),200);
  }
 };

 const updateQuestionNote=(qIdx,note)=>{
  setQuestions(old=>old.map((q,i)=>i===qIdx?{...q,note}:q));
 };

 // 第二步 -> 第三步：根据提问答案提取数据列、生成 Origin 图稿并立即自动保存
 const startGuidedBuild=()=>void run(async()=>{
  if(!row?.id||!questions.length)return;
  const answeredAll=questions.map(q=>({...q,answered:true}));
  setQuestions(answeredAll);
  wasGeneratingRef.current=true;
  const res=await call('plot_workspace_compose',{request:{
   guidedAction:'build',projectId,id:row.id,
   topic:topic.trim()||row.topic,questions:answeredAll
  }});
  if(res?.record)onRecordUpdated?.(res.record);
  setStep(3);setStep3Mode('annotate');
  await onRefresh?.();
 });

 // 第三步：切换「框选批注」与「手动微调」（从手动微调切出时自动保存）
 const switchStep3Mode=nextMode=>{
  if(nextMode===step3Mode)return;
  if(step3Mode==='manual'&&dirtySpecRef.current){
   flushManualAutoSave();
  }
  setDraftBox(null);setDraftBoxText('');
  setStep3Mode(nextMode);
 };

 // 第三步：框选批注指针拖拽交互
 const dragOriginRef=useRef(null);
 const toStagePct=e=>{
  const node=stageRef.current;
  if(!node)return {x:0,y:0};
  const rect=node.getBoundingClientRect();
  return {
   x:Math.max(0,Math.min(100,((e.clientX-rect.left)/Math.max(1,rect.width))*100)),
   y:Math.max(0,Math.min(100,((e.clientY-rect.top)/Math.max(1,rect.height))*100))
  };
 };
 const onStageDown=e=>{
  if(disabled||e.button!==0)return;
  const p=toStagePct(e);
  dragOriginRef.current=p;
  stageRef.current?.setPointerCapture?.(e.pointerId);
  const live=liveBoxRef.current;
  if(live){
   live.style.display='block';
   live.style.left=p.x+'%';live.style.top=p.y+'%';
   live.style.width='0%';live.style.height='0%';
  }
 };
 const onStageMove=e=>{
  const start=dragOriginRef.current,live=liveBoxRef.current;
  if(!start||!live)return;
  const p=toStagePct(e);
  live.style.left=Math.min(start.x,p.x)+'%';
  live.style.top=Math.min(start.y,p.y)+'%';
  live.style.width=Math.abs(p.x-start.x)+'%';
  live.style.height=Math.abs(p.y-start.y)+'%';
 };
 const onStageUp=e=>{
  const start=dragOriginRef.current,live=liveBoxRef.current;
  if(!start)return;
  dragOriginRef.current=null;
  if(live)live.style.display='none';
  const p=toStagePct(e);
  const bw=Math.abs(p.x-start.x),bh=Math.abs(p.y-start.y);
  if(bw<3.5||bh<3.5)return;
  setDraftBox({id:'box-'+crypto.randomUUID().slice(0,8),x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:bw,h:bh});
  setDraftBoxText('');
 };

 const confirmDraftBox=()=>{
  const txt=draftBoxText.trim();
  if(!draftBox||!txt)return;
  setBoxes(old=>[...old,{...draftBox,text:txt}]);
  setDraftBox(null);setDraftBoxText('');
 };

 const submitBoxRework=()=>void run(async()=>{
  if(!row?.id||!w||!boxes.length)return;
  wasGeneratingRef.current=true;
  const res=await call('plot_workspace_compose',{request:{
   guidedAction:'rework',projectId,id:row.id,revision:w.revision,boxes
  }});
  setBoxes([]);setDraftBox(null);setDraftBoxText('');
  if(res?.record)onRecordUpdated?.(res.record);
  await onRefresh?.();
 });

 const hasData=Boolean(w?.raw);
 const hasStoredRef=Boolean(!refCleared&&w?.guided?.referenceFile);
 const hasAnyRef=Boolean(localRef||hasStoredRef);
 const hasPlotReady=Boolean(w?.saved||w?.draft);
 const rawLines=w?.guided?.rawPreview?.rawLines||[];
 const sheetsCount=w?.guided?.rawPreview?.sheets?.length||0;

 const gotoStep=target=>{
  if(target===step)return;
  if(step===3&&step3Mode==='manual'&&dirtySpecRef.current)flushManualAutoSave();
  setStep(target);
 };

 // ── Step 1 Body & Footer ──
 const renderStep1Body=()=>h('div',{className:'ib-m3-step1','data-plot-guide':'wizard-data'},
  h('div',{className:'ib-m3-step1-left'},
   h('div',{className:'ib-m3-zone ib-m3-zone-grow'},
    h('div',{className:'ib-m3-zone-head'},
     h('div',null,
      h('h3',null,'导入实验数据'),
      h('p',null,'支持各类仪器原始导出文件，表头、单位行与数据列由 AI 自动判读'))),
    h('input',{ref:dataFileInput,type:'file',hidden:true,accept:'.csv,.tsv,.txt,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,.gif',onChange:e=>{const f=e.target.files?.[0];e.target.value='';if(f)handleDataFile(f);}}),
    !hasData
     ?h('div',{className:'ib-m3-dropzone','data-disabled':disabled||undefined,role:'button',tabIndex:0,
       onClick:()=>{if(!disabled)dataFileInput.current?.click();},
       onKeyDown:e=>{if((e.key==='Enter'||e.key===' ')&&!disabled){e.preventDefault();dataFileInput.current?.click();}},
       onDrop:e=>{containWizardDrag(e);if(!disabled&&e.dataTransfer.files?.[0])handleDataFile(e.dataTransfer.files[0]);}},
      h('div',{className:'ib-m3-drop-icon'},
       h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round'},
        h('path',{d:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'}),h('polyline',{points:'17 8 12 3 7 8'}),h('line',{x1:12,y1:3,x2:12,y2:15}))),
      h('strong',null,submitting?'正在读取文件…':'拖入原始数据文件，或点击上传'),
      h('span',null,'CSV · TXT · TSV · XLSX · XLS'))
     :h('div',{className:'ib-m3-file-card',onDrop:e=>{containWizardDrag(e);if(!disabled&&!hasPlotReady&&e.dataTransfer.files?.[0])handleDataFile(e.dataTransfer.files[0]);}},
      h('div',{className:'ib-m3-file-meta'},
       h('div',{className:'ib-m3-file-info'},
        h('div',{className:'ib-m3-file-badge'},
         h('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2},
          h('path',{d:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'}),h('polyline',{points:'14 2 14 8 20 8'}))),
        h('div',{style:{minWidth:0}},
         h('div',{className:'ib-m3-file-title',title:w.raw.fileName},w.raw.fileName),
         h('div',{className:'ib-m3-file-sub'},`${(w.raw.byteLength/1024).toFixed(1)} KB`+(sheetsCount>1?` · ${sheetsCount} 个工作表`:'')))),
       !hasPlotReady?h('button',{type:'button',className:'ib-m3-btn-tonal ib-m3-btn-sm',disabled,onClick:()=>dataFileInput.current?.click()},'更换文件'):null),
      h('div',{className:'ib-m3-raw-peek'},
       rawLines.length?rawLines.slice(0,5).join('\n'):`${w.raw.fileName} 已导入，点击下一步由 AI 读取各表内容并生成补充问题。`))),
   h('div',{className:'ib-m3-zone ib-m3-zone-desc'},
    h('div',{className:'ib-m3-zone-head'},h('h3',null,'你想画什么图 / 这是什么数据')),
    h('textarea',{className:'ib-m3-textarea',value:description,disabled,onChange:e=>setDescription(e.target.value),placeholder:'例如：三种不同 pH 下胶束在 24h 内的累积释放率对比，需要计算复孔误差棒…'}))),
  h('div',{className:'ib-m3-zone',onDrop:e=>{containWizardDrag(e);if(!disabled&&e.dataTransfer.files?.[0])uploadReference(e.dataTransfer.files[0]);}},
   h('div',{className:'ib-m3-zone-head'},
    h('div',null,
     h('h3',null,'参考图片 ',h('span',{style:{fontWeight:400,fontSize:'12px',opacity:.75}},'（可选）')),
     h('p',null,'对齐目标文献的配色、框线与版式比例')),
    hasAnyRef?h('button',{type:'button',className:'ib-m3-btn-text ib-m3-btn-sm',style:{color:'var(--m3-error)'},disabled,onClick:()=>{setLocalRef(null);setRefCleared(true);}},'移除'):null),
   h('input',{ref:refFileInput,type:'file',hidden:true,accept:'image/png,image/jpeg,image/webp',onChange:e=>{const f=e.target.files?.[0];e.target.value='';if(f)uploadReference(f);}}),
   !hasAnyRef
    ?h('div',{className:'ib-m3-dropzone','data-disabled':disabled||undefined,role:'button',tabIndex:0,
      onClick:()=>{if(!disabled)refFileInput.current?.click();},
      onKeyDown:e=>{if((e.key==='Enter'||e.key===' ')&&!disabled){e.preventDefault();refFileInput.current?.click();}}},
     h('div',{className:'ib-m3-drop-icon','data-secondary':true},
      h('svg',{width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round'},
       h('rect',{width:18,height:18,x:3,y:3,rx:2,ry:2}),h('circle',{cx:9,cy:9,r:2}),h('path',{d:'m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'}))),
     h('strong',null,'拖入、点击上传或 Ctrl+V 粘贴截图'),
     h('span',null,'PNG · JPEG · WebP'))
    :h('div',{className:'ib-m3-ref-preview',onClick:()=>{if(!disabled)refFileInput.current?.click();},title:'点击更换参考图片',style:{cursor:disabled?'default':'pointer'}},
     h('img',{src:localRef?('data:image/png;base64,'+localRef.base64):artifact(projectId,row,'image-source'),alt:'参考图片'}))));

 // ── Step 2 Body (Full-Bleed Vertical Options + Horizontal Slide, NO Top Progress Bar) ──
 const renderStep2Body=()=>{
  if(busy&&!questions.length){
   return h('div',{className:'ib-m3-center-wait','data-plot-guide':'wizard-choose'},
    h('div',{className:'ib-m3-spinner'}),
    h('div',{style:{fontWeight:600,fontSize:'15px'}},w?.stage||'AI 正在分析数据结构并整理补充提问…'),
    h('div',{style:{fontSize:'12.5px',opacity:.72}},'可在此等候，也可点击右上角关闭稍后回来处理（提问就绪后条目左上角将标记 ! 提醒）'));
  }
  if(!questions.length){
   return h('div',{className:'ib-m3-center-wait','data-plot-guide':'wizard-choose'},
    h('div',{style:{fontSize:'14px'}},'尚未生成补充提问，请点击下方重新分析'),
    h('button',{type:'button',className:'ib-m3-btn-filled',disabled:!hasData||disabled,onClick:goStep2Ask},'生成补充提问'));
  }
  const totalQ=questions.length;
  const clampedIdx=Math.max(0,Math.min(totalQ-1,activeQ));
  return h('div',{className:'ib-m3-step2','data-plot-guide':'wizard-choose'},
   h('div',{className:'ib-m3-slide-track',style:{transform:`translateX(-${clampedIdx*100}%)`}},
    ...questions.map((q,idx)=>h('div',{key:q.id||idx,className:'ib-m3-slide'},
     h('div',null,
      h('div',{className:'ib-m3-q-top'},
       h('span',{className:'ib-m3-q-cat'},`${idx+1} / ${totalQ} · ${q.category||'补充确认'}`),
       h('div',{className:'ib-m3-q-nav'},
        h('button',{type:'button',className:'ib-m3-btn-text ib-m3-btn-sm',disabled:idx===0||disabled,onClick:()=>setActiveQ(Math.max(0,idx-1))},'← 上一题'),
        h('button',{type:'button',className:'ib-m3-btn-text ib-m3-btn-sm',disabled:idx===totalQ-1||disabled,onClick:()=>setActiveQ(Math.min(totalQ-1,idx+1))},'下一题 →'))),
      h('h2',{className:'ib-m3-q-title'},q.title),
      q.subtitle?h('p',{className:'ib-m3-q-sub'},q.subtitle):null),
     h('div',{className:'ib-m3-options'},
      ...(q.options||[]).map(opt=>{
       const chosen=Boolean(q.answered&&q.answer===opt.value);
       return h('button',{key:opt.value,type:'button',className:'ib-m3-option','data-chosen':chosen||undefined,'aria-pressed':chosen,disabled,onClick:()=>chooseAnswer(idx,opt.value)},
        h('span',{className:'ib-m3-option-radio'},chosen?h('svg',{width:12,height:12,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:3,strokeLinecap:'round',strokeLinejoin:'round'},h('polyline',{points:'20 6 9 17 4 12'})):null),
        h('div',{className:'ib-m3-option-text'},
         h('div',{className:'ib-m3-option-label'},opt.label),
         opt.desc?h('div',{className:'ib-m3-option-desc'},opt.desc):null));
      })),
     h('div',null,
      h('input',{type:'text',className:'ib-m3-note-input',value:q.note||'',disabled,onChange:e=>updateQuestionNote(idx,e.target.value),onKeyDown:e=>{
       if(e.key==='Enter'){
        e.preventDefault();
        const nextQs=questions.map((item,i)=>i===idx?{...item,answered:true}:item);
        setQuestions(nextQs);
        if(idx<totalQ-1)setActiveQ(idx+1);
       }
      },placeholder:'补充其他要求（可选，按 Enter 进入下一题）…'}))))));
 };

 // ── Step 3 Body (Mode A: Region-Box Annotation Rework | Mode B: Embedded Manual Fine-Tuning) ──
 const renderStep3Body=()=>{
  if(!row||!w)return null;
  if(busy&&!hasPlotReady){
   return h('div',{className:'ib-m3-center-wait'},
    h('div',{className:'ib-m3-spinner'}),
    h('div',{style:{fontWeight:600,fontSize:'15px'}},w.stage||'正在调用 Origin 生成并自动归档图稿…'),
    w.workingPreview?h('img',{src:artifact(projectId,row,'working-preview'),alt:'进度预览',style:{maxHeight:'340px',borderRadius:'12px',boxShadow:'0 2px 10px rgba(0,0,0,.08)'}}):null);
  }
  if(step3Mode==='manual'){
   return h('div',{className:'ib-m3-manual-host'},
    h(PlotCanvas,{
     key:'guided-canvas-'+row.id,
     row,
     projectId,
     call,
     zoom,
     onZoom:setZoom,
     embeddedAutoSave:true,
     onDirtySpecChange:nextSpec=>{dirtySpecRef.current=nextSpec;setManualDirty(true);},
     onSave:async spec=>{await onAutoSaveSpec?.(row.id,spec,w.revision);},
     onDiscard:()=>{},
     disabled:busy,
     renderDisabled:busy
    }));
  }
  const previewSrc=w.workingPreview&&busy
   ?artifact(projectId,row,'working-preview')
   :artifact(projectId,row,unsavedPlot(w)?'draft-preview':'preview');
  return h('div',{className:'ib-m3-annot-grid'},
   h('div',{className:'ib-m3-canvas-well'},
    busy?h('div',{className:'ib-m3-center-wait'},
     h('div',{className:'ib-m3-spinner'}),
     h('div',{style:{fontWeight:600,fontSize:'14px'}},w.stage||'Origin 正在按批注重新渲染并自动保存…'))
    :h('div',{ref:stageRef,className:'ib-m3-annot-stage',onPointerDown:onStageDown,onPointerMove:onStageMove,onPointerUp:onStageUp},
     h('img',{src:previewSrc,alt:row.topic||'Origin 图稿',draggable:false}),
     ...boxes.map((b,i)=>h('div',{key:b.id,className:'ib-m3-annot-box',style:{left:b.x+'%',top:b.y+'%',width:b.w+'%',height:b.h+'%'}},
      h('span',{className:'ib-m3-annot-num'},i+1))),
     draftBox?h('div',{className:'ib-m3-draft-box',style:{left:draftBox.x+'%',top:draftBox.y+'%',width:draftBox.w+'%',height:draftBox.h+'%'}}):null,
     h('div',{ref:liveBoxRef,className:'ib-m3-draft-box',style:{display:'none'}}))),
   h('div',{className:'ib-m3-annot-side'},
    h('div',{style:{display:'flex',flexDirection:'column',gap:'12px'}},
     h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between'}},
      h('h3',{style:{margin:0,fontSize:'14px',fontWeight:600}},'区域批注'),
      boxes.length?h('button',{type:'button',className:'ib-m3-btn-text ib-m3-btn-sm',style:{color:'var(--m3-error)'},disabled,onClick:()=>setBoxes([])},'清空'):null),
     draftBox?h('div',{className:'ib-m3-draft-card'},
      h('textarea',{className:'ib-m3-textarea',rows:2,autoFocus:true,value:draftBoxText,onChange:e=>setDraftBoxText(e.target.value),onKeyDown:e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();confirmDraftBox();}},placeholder:'描述该框选区域的修改要求，例如：图例移到右下角…'}),
      h('div',{style:{display:'flex',justifyContent:'flex-end',gap:'8px',marginTop:'8px'}},
       h('button',{type:'button',className:'ib-m3-btn-text ib-m3-btn-sm',onClick:()=>{setDraftBox(null);setDraftBoxText('');}},'取消'),
       h('button',{type:'button',className:'ib-m3-btn-filled ib-m3-btn-sm',disabled:!draftBoxText.trim(),onClick:confirmDraftBox},'添加批注'))):null,
     !boxes.length&&!draftBox
      ?h('p',{style:{margin:0,fontSize:'12.5px',lineHeight:1.6,color:'var(--m3-on-surface-variant)'}},'在左侧图稿上按住鼠标左键拖拽框选需要修改的区域，添加一条或多条批注后交由 AI 返修重绘（重绘完成自动保存）。')
      :h('div',{style:{display:'flex',flexDirection:'column',gap:'8px'}},
       ...boxes.map((b,idx)=>h('div',{key:b.id,className:'ib-m3-annot-item'},
        h('div',{style:{display:'flex',alignItems:'flex-start',gap:'8px',minWidth:0}},
         h('span',{className:'ib-m3-annot-idx'},idx+1),
         h('span',{style:{wordBreak:'break-word',lineHeight:1.45}},b.text)),
        h('button',{type:'button',className:'ib-m3-icon-btn',style:{width:'24px',height:'24px'},'aria-label':'删除批注',onClick:()=>setBoxes(old=>old.filter((_,i)=>i!==idx))},'✕'))))),
    h('button',{type:'button',className:'ib-m3-btn-filled',style:{width:'100%'},disabled:disabled||!boxes.length,onClick:submitBoxRework},busy?'正在返修…':'提交 AI 返修')));
 };

 // ── Dynamic Footer for Steps 1, 2, 3 ──
 const renderFooter=()=>{
  if(step===1){
   return h('footer',{className:'ib-m3-foot'},
    h('span',{style:{fontSize:'12.5px',color:'var(--m3-on-surface-variant)'}},hasData?'原始文件已就绪，点击下一步由 AI 分析数据结构与待确认项':'请先导入原始实验数据'),
    h('button',{type:'button',className:'ib-m3-btn-filled','data-plot-guide':'wizard-begin',disabled:!hasData||disabled,onClick:goStep2Ask},
     h('span',null,'下一步'),
     h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round'},h('path',{d:'M5 12h14'}),h('path',{d:'m12 5 7 7-7 7'}))));
  }
  if(step===2){
   const totalQ=questions.length;
   const clampedIdx=Math.max(0,Math.min(Math.max(0,totalQ-1),activeQ));
   return h('footer',{className:'ib-m3-foot'},
    h('button',{type:'button',className:'ib-m3-btn-text',disabled,onClick:()=>gotoStep(1)},'上一步'),
    totalQ?h('div',{className:'ib-m3-dots',role:'tablist','aria-label':'提问进度'},
     ...questions.map((q,i)=>h('button',{key:q.id||i,type:'button',className:'ib-m3-dot','data-active':i===clampedIdx||undefined,'data-answered':q.answered||undefined,title:q.category||`问题 ${i+1}`,'aria-label':`问题 ${i+1}`,onClick:()=>setActiveQ(i)}))):h('div',null),
    h('div',{style:{display:'flex',alignItems:'center',gap:'10px'}},
     h('button',{type:'button',className:'ib-m3-btn-tonal',disabled:disabled||!questions.length,onClick:startGuidedBuild},'按推荐值直接生成'),
     h('button',{type:'button',className:'ib-m3-btn-filled','data-plot-guide':'wizard-begin',disabled:disabled||!questions.length,onClick:startGuidedBuild},'开始绘图')));
  }
  const isAnnot=step3Mode==='annotate';
  const downloadSlot=slot=>{if(!row||!hasPlotReady)return;setError('');void downloadVerifiedBinary(artifact(projectId,row,slot),{silentCancel:true}).catch(e=>setError(e?.message||String(e)));};
  return h('footer',{className:'ib-m3-foot'},
   h('div',{className:'ib-m3-segmented',role:'group','aria-label':'调整模式'},
    h('button',{type:'button',className:'ib-m3-seg-btn','data-active':isAnnot||undefined,onClick:()=>switchStep3Mode('annotate')},
     isAnnot?h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.5,strokeLinecap:'round',strokeLinejoin:'round'},h('polyline',{points:'20 6 9 17 4 12'})):null,
     h('span',null,'框选批注')),
    h('button',{type:'button',className:'ib-m3-seg-btn','data-active':!isAnnot||undefined,onClick:()=>switchStep3Mode('manual')},
     !isAnnot?h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2.5,strokeLinecap:'round',strokeLinejoin:'round'},h('polyline',{points:'20 6 9 17 4 12'})):null,
     h('span',null,'手动微调'))),
   h('div',{style:{display:'flex',alignItems:'center',gap:'8px'}},
    hasPlotReady?h('button',{type:'button',className:'ib-m3-btn-text',disabled:submitting,onClick:()=>downloadSlot(unsavedPlot(w)?'draft-preview':'preview')},'下载 PNG'):null,
    hasPlotReady?h('button',{type:'button',className:'ib-m3-btn-text',disabled:submitting,onClick:()=>downloadSlot(unsavedPlot(w)?'draft-pdf':'pdf')},'下载 PDF'):null,
    h('button',{type:'button',className:'ib-m3-btn-filled','data-plot-guide':'wizard-begin',onClick:handleExit},'完成')));
 };

 const stepsMeta=[
  {num:1,label:'数据与参考',reachable:true},
  {num:2,label:'AI 补充提问',reachable:Boolean(hasData&&(questions.length||w?.status==='recommending'||w?.status==='recommended'||hasPlotReady))},
  {num:3,label:'成图与微调',reachable:Boolean(hasPlotReady||w?.status==='generating')}
 ];

 return h('div',{className:'ib-plot-backdrop',...wizardDragHandlers},
  h('section',{className:'ib-m3-dialog',role:'dialog','aria-modal':true,'aria-label':'科研绘图向导'},
   h('header',{className:'ib-m3-head'},
    h('div',{className:'ib-m3-head-left'},
     h('input',{type:'text',className:'ib-m3-topic-input','aria-label':'绘图名称',value:topic,disabled,placeholder:'未命名绘图',onChange:e=>setTopic(e.target.value),onBlur:()=>{
      if(row?.id&&topic.trim()&&topic.trim()!==row.topic){
       void call('plot_records_update',{request:{id:row.id,patch:{topic:topic.trim()}}}).then(res=>{if(res?.record)onRecordUpdated?.(res.record);}).catch(()=>{});
      }
     }})),
    h('nav',{className:'ib-m3-tabs','data-plot-guide':'wizard-steps','aria-label':'绘图步骤'},
     ...stepsMeta.map(s=>h('button',{key:s.num,type:'button',className:'ib-m3-tab','data-active':step===s.num||undefined,disabled:!s.reachable||submitting,onClick:()=>gotoStep(s.num)},
      h('span',{className:'ib-m3-tab-num'},s.num),
      h('span',null,s.label)))),
    h('div',{className:'ib-m3-head-right'},
     step===3&&step3Mode==='manual'?h('div',{className:'ib-plot-head-actions'},
      h('label',{className:'ib-plot-zoom'},'缩放',
       h('select',{'aria-label':'画布缩放',value:zoom,onChange:event=>setZoom(Number(event.target.value))},
        ...ZOOM_LEVELS.map(value=>h('option',{key:value,value},value?value+'%':'适合画布'))))):null,
     step===3&&hasPlotReady?h('span',{className:'ib-m3-chip','data-tone':manualDirty?'pending':undefined},manualDirty?'实时预览中':'✓ 已自动保存'):null,
     h('button',{type:'button',className:'ib-m3-icon-btn','aria-label':'关闭',title:'关闭（未完成引导可在列表继续）',onClick:handleExit},
      h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round'},h('path',{d:'M18 6 6 18M6 6l12 12'}))))),
   (error||w?.error)?h('div',{className:'ib-m3-error-bar',role:'alert'},error||w.error):null,
   h('div',{className:'ib-m3-body'},
    step===1?renderStep1Body():step===2?renderStep2Body():renderStep3Body()),
   renderFooter()));
}

function PlotManualEditor({row,projectId,call,onAutoSaveSpec,onClose}){
 const w=row.workflow,processing=workflowBusy(w),[zoom,setZoom]=useState(0),dirtySpecRef=useRef(null);
 const closeAndAutoSave=()=>{
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  const dirty=dirtySpecRef.current;
  if(dirty&&!same(dirty,w.savedSpec||w.renderedSpec||w.spec)){
   void onAutoSaveSpec?.(row.id,dirty,w.revision);
  }
  onClose();
 };
 return h('div',{className:'ib-plot-backdrop'},h('section',{className:'ib-m3-dialog',role:'dialog','aria-modal':true,'aria-label':'微调图稿'},
  h('header',{className:'ib-m3-head'},
   h('div',{className:'ib-m3-head-left'},h('b',null,'微调 · '+(row.topic||'图稿'))),
   h('div',{className:'ib-plot-head-actions'},
    h('label',{className:'ib-plot-zoom'},'缩放',h('select',{'aria-label':'画布缩放',value:zoom,onChange:event=>setZoom(Number(event.target.value))},...ZOOM_LEVELS.map(value=>h('option',{key:value,value},value?value+'%':'适合画布')))),
    h('button',{type:'button',className:'ib-m3-icon-btn','aria-label':'关闭',onClick:closeAndAutoSave},'✕'))),
  h('div',{className:'ib-m3-body'},
   h('div',{className:'ib-m3-manual-host'},
    h(PlotCanvas,{key:'canvas',row,projectId,call,zoom,onZoom:setZoom,embeddedAutoSave:true,onDirtySpecChange:s=>{dirtySpecRef.current=s;},onSave:spec=>onAutoSaveSpec?.(row.id,spec,w.revision),disabled:processing,renderDisabled:processing,onDiscard:closeAndAutoSave})))));
}

function PlotCanvas({row,layoutOnly=false,projectId,call,onSave,onDiscard,disabled,renderDisabled,zoom=0,onZoom,embeddedAutoSave=false,onDirtySpecChange=null}){
 const w=row.workflow;
 const draftKey='ibm-plot-local:'+projectId+':'+row.id;
 const [spec,setSpec]=useState(()=>{try{const local=JSON.parse(localStorage.getItem(draftKey)||'null');if(local?.revision===w.revision)return plotSpecSchema.parse(local.spec);}catch{/* An invalid local draft falls back to the archived spec. */}return plotSpecSchema.parse(w.spec||w.savedSpec||{kind:'line',xCol:0,yCols:[1]});}),[selected,setSelected]=useState(layoutOnly?'layout':'canvas'),[history,setHistory]=useState([]),[future,setFuture]=useState([]),[error,setError]=useState('');
 const viewport=useRef(null),[imageRatio]=useState(1),[fitWidth,setFitWidth]=useState(450);
 const zoomAnchor=useRef(null),viewSnapshot=useRef(null);
 const [autoBusy]=useState(false),[previewBusy,setPreviewBusy]=useState(false),editLock=useRef(false),expectedPreview=useRef(null);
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
 const change=patch=>{
  if(disabled||same({...specRef.current,...patch},specRef.current))return;
  const nextMerged={...specRef.current,...patch};
  specRef.current=nextMerged;
  onDirtySpecChange?.(nextMerged);
  lockPreview();
  previewRequest.current.legendMove=Object.keys(patch).every(k=>k==='legendX'||k==='legendY');
  setNativePixels(false);
  setHistory(old=>[...old,spec].slice(-50));
  setFuture([]);
  setSpec(nextMerged);
 };
 const execute=async(save,confirmRefinement=false)=>{
  try{const parsed=plotSpecSchema.parse(spec);if(!parsed.yCols.length)throw Error('至少选择一个 Y 数据列');setError('');await onSave(parsed,undefined,confirmRefinement);}
  catch(reason){setError(reason.issues?.[0]?.message||reason.message);}
 };
 const image=w.draft||w.saved,meta=image?.previewMeta,fresh=!!w.draft&&(meta?!!specHash&&meta.specHash===specHash:same(spec,plotSpecSchema.parse(w.renderedSpec||w.savedSpec||w.spec))),progress=w.workingPreview&&specHash===w.workingPreview.specHash?w.workingPreview:null,currentQuick=!w.pendingRefinement?(cachedPreview?.specHash===specHash?cachedPreview:w.quickPreview?.specHash===specHash?w.quickPreview:null):null;
 const quick=currentQuick||(!fresh&&!w.pendingRefinement?(cachedPreview||w.quickPreview):null),quickRow=quick?{...row,workflow:{...w,quickPreview:quick}}:row;
 const surface=choosePreviewSurface({pending:!w.pendingRefinement&&(previewBusy||(!image&&!progress&&!quick)),hasProfile:!!w.profile,hasImage:!!(image||progress||quick),hasFinal:!!image,hasError:!!quickError,hasCurrent:!!currentQuick});
 const objectName=selected.startsWith('axis-title:')?selected.slice(11).toUpperCase()+' 坐标轴标题':selected.startsWith('ticks:')?selected.slice(6).toUpperCase()+' 轴数字刻度':selected.startsWith('series')?'数据系列':selected.startsWith('note:')?'标注':{canvas:'画布',x:'X 坐标轴',y:'Y 坐标轴',title:'图标题',legend:'图例',annotations:'文字与标注',layout:'多面板排版'}[selected];
 return h('div',{className:'ib-plot-editor','data-native-pixels':nativePixels||undefined,'aria-busy':previewBusy},
  nativePixels?h('p',{className:'ib-muted'},'按图片像素宽度显示；浏览器缩放和设备像素比可能影响屏幕截图，逐像素验证应比较导出文件。'):null,
  error?h('p',{className:'ib-error',role:'alert'},error):null,
  quickError||w.quickStatus?.error?h('p',{className:'ib-plot-native-warning',role:'status'},'快速预览不可用：'+(quickError||w.quickStatus.error)+'；保留上次图片。',button('重试预览',()=>{lockPreview();setRetryPreview(value=>value+1);},disabled)):null,
  image?.pixelVerification?.equal===false?h('p',{className:'ib-plot-native-warning',role:'status'},'本次进度图与最终图的像素不同；请以最终导出图为准。'):null,
  image?.readback?.layoutFallback?h('p',{className:'ib-plot-native-warning',role:'status'},image.readback.layoutFallback):null,
  image?.readback?.collision?.legendOverlap&&!currentQuick?h('p',{className:'ib-plot-native-warning',role:'alert'},'图例可能遮挡数据，请将图例拖到空白区域。'):null,
  h('div',{className:'ib-plot-editor-body'},
   h('div',{className:'ib-plot-object-tree','aria-label':'图形对象'},h('b',null,'图形对象'),...(layoutOnly?[["layout","多面板排版"]]:[["canvas","画布"],["title","图标题"],["x","X 坐标轴"],["y","Y 坐标轴"],["series","数据系列"],...spec.yCols.map(col=>['series:'+col,w.profile?.columns[col]?.name||'系列 '+col]),["legend","图例"],["annotations","文字与标注"]]).map(([id,name])=>h('button',{key:id,'data-selected':selected===id||(['x','y'].includes(id)&&[id,'ticks:'+id,'axis-title:'+id].includes(selected)),onClick:()=>setSelected(id)},name))),
   h('div',{className:'ib-plot-canvas-scroll',ref:viewport},h('div',{className:'ib-plot-paper',style:{width:nativePixels?imageWidth+'px':zoom?zoom+'%':fitWidth+'px'}},surface==='local'?h('div',{className:'ib-plot-live-surface'},h('p',{className:'ib-plot-live-note'},LOCAL_PREVIEW_BOUNDARY),h(LivePlotPreview,{url:artifact(projectId,row,'data'),spec,profile:w.profile,selected,onSelect:layoutOnly?()=>{}:setSelected,change,disabled,onError:message=>{setQuickError(message);unlockPreview();}})):(image||progress||quick)?h('figure',null,h('div',{className:'ib-plot-native-frame',style:{opacity:previewBusy?.92:1,transition:'opacity .12s ease',pointerEvents:undefined},'aria-busy':previewBusy},previewBusy?h('span',{className:'ib-plot-sync-badge',role:'status'},'Origin 同步中…'):null,h('img',{src:artifact(projectId,quick?quickRow:row,progress?'working-preview':quick?'quick-preview':w.draft?'draft-preview':'preview'),alt:'Origin 绘图',draggable:false,onLoad:e=>{setImageWidth(e.currentTarget.naturalWidth||1800);requestAnimationFrame(captureView);if(expectedPreview.current&&new URL(e.currentTarget.src).searchParams.get('r')===expectedPreview.current)unlockPreview();},onError:()=>{if(editLock.current){setQuickError('Origin 图片加载失败，请重试');unlockPreview();}},style:{width:'100%',height:'auto'}}),!nativePixels&&!progress&&!w.pendingRefinement&&(quick?.scene||image?.scene)?.layers?.length?h(NativeSceneOverlay,{profile:w.profile,previewBusy,shown:quick?spec:(w.renderedSpec||w.savedSpec||spec),scene:quick?.scene||image.scene,canvas:quick?.canvas||(!quick?image.canvas:undefined),spec,selected,onSelect:layoutOnly?()=>{}:setSelected,change,disabled,panelEditing:layoutOnly}):null)):h('p',{role:'status'},'Origin 正在生成图片…'))),
   h('aside',{className:'ib-plot-properties'},h('h4',null,objectName),h(BufferedEditorProperties,{selected,spec,change,profile:w.profile,disabled,scene:quick?.scene||image?.scene,onSelect:setSelected}),
    !layoutOnly?h('div',{style:{marginTop:'12px'}},button('整理坐标轴',()=>change(readableDraft(spec,w.profile)),disabled||previewBusy,false,{title:'按全部数据整理范围、字号和线宽。'})):null)),
  embeddedAutoSave?null:h('footer',{className:'ib-plot-editor-foot'},button('关闭（自动保存）',()=>void execute(true),renderDisabled,true)));
}
