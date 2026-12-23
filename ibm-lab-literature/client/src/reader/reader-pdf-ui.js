import React,{useEffect,useLayoutEffect,useRef,useState,useCallback,useSyncExternalStore} from 'react';
import ReactDOM from 'react-dom';
import { h, subscribeReaderRuntime } from 'dsh-lab-agent/client-sdk';
import { translationPrompt } from '../translation-prompt.js';
import {downloadVerifiedBinary,downloadOfficeArtifact} from 'dsh-lab-agent/client-sdk';
import {readerIdentity,readerRuntime,readerPreferredMode,loadPdf,pdfTypes,readerWorker,pdfResources,makeRange} from './reader-tab.js';
import {PdfFlow} from './reader-pdf-flow.js';
import {createPdfScrollSync} from './reader-scroll-sync.js';
import {PdfMaterial,ZipMaterial} from './reader-material.js';
import {runPdfSearch} from './reader-search.js';
import {ReaderAnnotations,annotationStyles} from './reader-annotations.js';
import {LitOnboardingGuide} from '../lit-onboarding-guide.js';
import {markLitOnboardingStageDone,shouldAutoStartLitStage} from '../lit-onboarding-state.js';
import pdfViewerStyles from 'dsh-lab-agent/client-vendor/pdfjs/web/pdf_viewer.css';
const decode=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));
const spinner=()=>h('span',{className:'ib-reader-spinner','aria-hidden':true});
const loading=label=>h('div',{className:'ib-reader-loading',role:'status'},spinner(),label);
const icons={minus:'M5 12h14',plus:'M5 12h14M12 5v14',hand:'M8 13V7a2 2 0 0 1 4 0v5V5a2 2 0 0 1 4 0v7V8a2 2 0 0 1 4 0v7c0 4-3 6-6 6h-2c-2 0-3-1-4-3l-4-5a2 2 0 0 1 3-2l1 2',text:'M5 5h14M12 5v14M8 19h8',region:'M4 8V5a1 1 0 0 1 1-1h3M20 8V5a1 1 0 0 0-1-1h-3M4 16v3a1 1 0 0 0 1 1h3M20 16v3a1 1 0 0 1-1 1h-3',download:'M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4',previous:'m14 6-6 6 6 6',next:'m10 6 6 6-6 6',search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4'};
const icon=name=>h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:icons[name]}));

export function ReaderBody({useTabInfo,renderFactorySlot,sessionId}){
 const { tab } = useTabInfo();
 const address = tab?.contentId;
 const runtime = useSyncExternalStore(subscribeReaderRuntime, readerRuntime);
 const request = readerIdentity(address);
 if (!request) return h("div", { role: "alert" }, "文献地址无效，请重新打开。");
 if (!runtime) return loading("正在连接课题阅读器…");
 return h(ReaderDocument, { key: address, address, request, runtime, renderFactorySlot, sessionId });
}

function ReaderDocument({address: key, request, runtime, renderFactorySlot, sessionId}) {
 const [state,setState]=useState({loading:true}),[doc,setDoc]=useState(null),[zhDoc,setZhDoc]=useState(null),[mode,setMode]=useState('original');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[refresh,setRefresh]=useState(0);
 const [materialRefresh,setMaterialRefresh]=useState(0);
 const [linked,setLinked]=useState(true),[annotationsLinked,setAnnotationsLinked]=useState(true),[stacked,setStacked]=useState(false),[hand,setHand]=useState(true),[textLayer,setTextLayer]=useState(false),[annotationsOn,setAnnotationsOn]=useState(true),[annotationDraft,setAnnotationDraft]=useState(null),[annotationQuestion,setAnnotationQuestion]=useState(''),[regionMode,setRegionMode]=useState(false),[tocSignal,setTocSignal]=useState(0);
 const selectTool=next=>{if(next==='region'){setHand(false);setTextLayer(false);setRegionMode(true);}else if(next==='text'){setHand(false);setTextLayer(true);setRegionMode(false);}else{setHand(true);setTextLayer(false);setRegionMode(false);}};
 const [zoom,setZoom]=useState({original:1,zh:1}),[pages,setPages]=useState({original:1,zh:1}),[viewLoading,setViewLoading]=useState({original:true,zh:false});
 const [wantTranslation,setWantTranslation]=useState(false),[translationAttempt,setTranslationAttempt]=useState(0),[zhError,setZhError]=useState('');
 const [materials,setMaterials]=useState([]),[choices,setChoices]=useState({original:'',zh:''}),[materialDocs,setMaterialDocs]=useState({}),[materialSources,setMaterialSources]=useState({});
 const [reviewDialog,setReviewDialog]=useState(null),[reviewLoading,setReviewLoading]=useState(''),[reviewSubmitting,setReviewSubmitting]=useState(false),[reviewError,setReviewError]=useState(''),[reviewNotice,setReviewNotice]=useState('');
 const reviewSeq=useRef(0);
 const [marginHost,setMarginHost]=useState(null);
 const [marginHostZh,setMarginHostZh]=useState(null);
 const [leaderHost,setLeaderHost]=useState(null);
 const [railHost,setRailHost]=useState(null);
 const [railHostZh,setRailHostZh]=useState(null);
 const [readerGuideOpen,setReaderGuideOpen]=useState(false);
 const finishReaderGuide=useCallback(()=>{markLitOnboardingStageDone('reader');setReaderGuideOpen(false);},[]);
 useEffect(()=>{
  if(state.loading||state.error||readerGuideOpen||!shouldAutoStartLitStage('reader'))return undefined;
  let timer=0;
  const attempt=()=>{
   if(!shouldAutoStartLitStage('reader'))return;
   if(typeof document!=='undefined'&&document.querySelector('.ib-guide-layer,.ib-lit-guide-layer')){timer=setTimeout(attempt,600);return;}
   setReaderGuideOpen(true);
  };
  timer=setTimeout(attempt,260);
  return()=>clearTimeout(timer);
 },[state.loading,state.error,readerGuideOpen]);
 const onDocument=useCallback((side,pdf,sourceKey='')=>{setMaterialDocs(old=>({...old,[side]:pdf}));setMaterialSources(old=>old[side]===sourceKey?old:{...old,[side]:sourceKey});},[]);
 const materialLabel=row=>row.officeKind==='docx'?'精读报告':row.officeKind==='pptx'?'PPT':row.translationId?(row.kind==='si'?'SI 翻译':'翻译'):row.kind==='si'?'SI':'原文',materialCategory=row=>row.officeKind==='docx'?'report':row.officeKind==='pptx'?'ppt':row.kind==='si'?(row.translationId?'siTranslation':'si'):row.translationId?'translation':'original',paneCategories=[['original','原文'],['translation','翻译'],['si','SI'],['siTranslation','SI 翻译'],['report','精读报告'],['ppt','PPT']].map(([key,label])=>({key,label,material:materials.filter(row=>materialCategory(row)===key).at(-1)}));
 const siMaterial=materials.find(row=>row.kind==='si'&&!row.translationId);
 const [host]=useState(()=>{const el=document.createElement('div');el.className='ib-reader-host';return el;});
 const slot=useRef(),left=useRef(),right=useRef(),fullscreen=useRef(),extraDocs=useRef(new Set()),leases=useRef(new Set()),ownsFullscreen=useRef(false);
 const paperAnchor=useRef({page:1,fraction:0}),searchSeq=useRef(0),panePdfRef=useRef();
 const preferences=useRef();preferences.current={mode,linked,pdfLinked:!materials.some(row=>Object.values(choices).includes(row.id)&&(row.format!=='pdf'||row.officeKind))};
 const scroll=useRef();if(!scroll.current)scroll.current=createPdfScrollSync({flowFor:side=>side==='zh'?right.current:left.current,linked:()=>preferences.current.mode==='dual'&&preferences.current.linked&&preferences.current.pdfLinked,
  onPosition:positions=>setPages(old=>old.original===positions.original.page&&old.zh===positions.zh.page?old:{original:positions.original.page,zh:positions.zh.page})});
 const call=(method,args)=>runtime.call(method,{request:args}),onError=useCallback(error=>setError(error.message??String(error)),[]);
 const onScroll=useCallback((side,flow)=>scroll.current.onScroll(side,flow),[]),onLayout=useCallback(side=>scroll.current.restore(side),[]);
 const onLoading=useCallback((side,value)=>setViewLoading(old=>old[side]===value?old:{...old,[side]:value}),[]);
 useEffect(()=>()=>{scroll.current.dispose();host.remove();},[host]);
 // 打开 PDF 预览时默认收起右侧科研助手对话，把宽度让给正文和页边批注。
 useEffect(()=>{if(state.format==='pdf')window.dispatchEvent(new Event('ibm-lab:hide-chat'));},[state.format]);
 // A stable portal host moves between sidebar and body; React keeps both panes alive.
 useLayoutEffect(()=>{
  host.dataset.fullscreen=String(mode==='dual');const destination=mode==='dual'?document.body:slot.current;if(destination&&host.parentElement!==destination)destination.append(host);
  if(mode==='dual'){scroll.current.restore('original');scroll.current.restore('zh');}else scroll.current.restore(mode==='zh'?'zh':'original');
  if(mode==='dual'&&fullscreen.current?.requestFullscreen&&!document.fullscreenElement){void fullscreen.current.requestFullscreen().then(()=>{
   if(preferences.current.mode==='dual'&&host.isConnected)ownsFullscreen.current=true;
   else if(document.fullscreenElement===fullscreen.current)void document.exitFullscreen().catch(()=>{});
  }).catch(()=>{});}
 },[mode,host]);
 useEffect(()=>{const opened=event=>{
  if(event.detail.address!==key)return;
  const preferred=readerPreferredMode(key);
  if(preferences.current.mode==='dual'&&(preferred==='original'||preferred==='dual'))setMaterialRefresh(value=>value+1);
  else setRefresh(value=>value+1);
 };window.addEventListener('ibm-reader-open',opened);return()=>window.removeEventListener('ibm-reader-open',opened);},[key]);
 useEffect(()=>{let alive=true;void call('tasks_reader_materials',request).then(result=>{
  if(!alive)return;
  const list=result.materials??[],panes=list.filter(row=>!row.officeKind),ids=new Set(list.map(row=>row.id)),base=request.kind??'pdf';
  const original=panes.find(row=>row.id===base)?.id??panes[0]?.id??list[0]?.id??'';
  const zh=panes.find(row=>row.translationId&&row.kind===base&&row.id!==original)?.id??panes.find(row=>row.id!==original)?.id??list.find(row=>row.id!==original)?.id??original;
  setMaterials(list);setChoices(old=>({original:ids.has(old.original)?old.original:original,zh:ids.has(old.zh)?old.zh:zh}));
 }).catch(error=>{if(alive)onError(error);});return()=>{alive=false;};},[key,refresh,materialRefresh,state.translation?.status]);
 useEffect(()=>{
  let alive=true,task,port,range,opened;scroll.current.reset();setState({loading:true});setDoc(null);setZhDoc(null);setMode(readerPreferredMode(key));setError('');setZhError('');setWantTranslation(false);setTranslationAttempt(0);setPages({original:1,zh:1});setZoom({original:1,zh:1});
  void(async()=>{
   await loadPdf();if(!alive)return;const {getDocument,PDFWorker,GlobalWorkerOptions}=pdfTypes(),workerUrl=readerWorker();GlobalWorkerOptions.workerSrc=workerUrl;
   opened=await call('tasks_reader_open',request);if(!alive){if(opened.lease)await call('tasks_reader_close',{...request,lease:opened.lease});return;}
   setState({...opened,sourceFormat:opened.format,archiveName:opened.fileName,loading:false});
   const preferred=readerPreferredMode(key);if(['report','ppt'].includes(preferred)||opened.translation?.status==='completed'){setMode(preferred);setWantTranslation(['zh','dual'].includes(preferred));}
   if(opened.format!=='pdf')return;
   port=new Worker(workerUrl,{type:'module'});range=makeRange(request,opened,runtime.call);range.onError=error=>{if(alive){onError(error);void task?.destroy();}};
   task=getDocument({range,rangeChunkSize:262144,disableAutoFetch:true,disableStream:true,worker:new PDFWorker({port}),...pdfResources(call)});
   const pdf=await task.promise;if(alive)setDoc(pdf);else await pdf.destroy();
  })().catch(error=>{if(alive)setState({loading:false,error:error.message});});
  return()=>{
   alive=false;range?.abort();void task?.destroy();port?.terminate();for(const pdf of extraDocs.current)void pdf.destroy().catch(()=>{});extraDocs.current.clear();
   if(readerRuntime()){for(const lease of leases.current)void call('tasks_reader_close',{...request,lease}).catch(()=>{});leases.current.clear();if(opened?.lease)void call('tasks_reader_close',{...request,lease:opened.lease}).catch(()=>{});}
   const owned=ownsFullscreen.current;ownsFullscreen.current=false;if(owned&&document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  };
 },[key,refresh]);
 const translation=state.translation,tid=translation?.id,readable=translation?.status==='completed'?translation:state.completedTranslation,readingId=readable?.id;
 useEffect(()=>{if(!tid)return;let alive=true,timer;const poll=async()=>{try{const result=await call('tasks_translation_read',{...request,translationId:tid,limit:1});if(!alive)return;setState(old=>({...old,translation:result.translation}));if(result.translation.status==='completed')return;}catch{/* Retry transient polling failures while this reader remains open. */}if(alive)timer=setTimeout(poll,1500);};void poll();return()=>{alive=false;clearTimeout(timer);};},[key,tid]);
 useEffect(()=>{
  if(state.loading||!wantTranslation||!readingId)return;
  let alive=true,task,range,opened,loaded=false;setError('');setZhError('');setZhDoc(null);
  void(async()=>{
   opened=await call('tasks_reader_open',{...request,translationId:readingId});if(!alive){await call('tasks_reader_close',{...request,lease:opened.lease});return;}
   leases.current.add(opened.lease);setState(old=>({...old,completedTranslation:opened.translation,translation:old.translation?.id===readingId?opened.translation:old.translation}));
   range=makeRange(request,opened,runtime.call);range.onError=error=>{if(alive){onError(error);setZhError(error.message);void task?.destroy();}};
   task=pdfTypes().getDocument({range,rangeChunkSize:262144,disableAutoFetch:true,disableStream:true,...pdfResources(call)});
   const pdf=await task.promise;if(alive){loaded=true;extraDocs.current.add(pdf);setZhDoc(pdf);}else await pdf.destroy();
  })().catch(error=>{if(alive){setZhError(error.message??String(error));onError(error);}});
  // Changing display mode no longer aborts an in-flight translation PDF load.
  return()=>{alive=false;if(!loaded){range?.abort();if(task)void task.destroy();if(opened?.lease&&leases.current.delete(opened.lease))void call('tasks_reader_close',{...request,lease:opened.lease}).catch(()=>{});}};
 },[key,refresh,readingId,wantTranslation,state.loading,translationAttempt]);
 const changeMode=next=>{
  reviewSeq.current+=1;setReviewDialog(null);setReviewLoading('');setReviewSubmitting(false);setReviewError('');setReviewNotice('');
  if(next==='zh'||next==='dual'){setWantTranslation(true);if(zhError)setTranslationAttempt(value=>value+1);}
  if(next===preferences.current.mode)return;
  setAnnotationDraft(null);setAnnotationQuestion('');
  const previous=preferences.current.mode,side=previous==='dual'?scroll.current.lastSide:previous==='zh'?'zh':'original';
  // SI 是另一份 PDF：进入时记住正文位置，离开 SI 时恢复，避免两份文档互相带偏页码。
  if(next==='si')paperAnchor.current=scroll.current.capture('original');
  const leavingSi=previous==='si'&&next!=='si',anchor=leavingSi?{...paperAnchor.current}:scroll.current.capture(side);
  // 离开 SI 时旧栏位仍是 SI 文档，不能把正文页码写进它的滚动条（会被 SI 总页数截断）。
  if(leavingSi){scroll.current.setAnchor('original',anchor);if(linked&&(next==='zh'||next==='dual'))scroll.current.setAnchor('zh',anchor);}
  else if(linked){const target=next==='zh'?'zh':'original';scroll.current.move(target,anchor,next==='dual');}
  if(['report','ppt','si'].includes(next)){setPages(old=>({...old,original:1}));scroll.current.move('original',{page:1,fraction:0});}preferences.current.mode=next;setViewLoading(old=>({...old,...(next==='dual'?{original:true,zh:true}:{[next==='zh'?'zh':'original']:true})}));setMode(next);
  if(next!=='dual'){const owned=ownsFullscreen.current;ownsFullscreen.current=false;if(owned&&document.fullscreenElement)void document.exitFullscreen().catch(()=>{});}
 };
 const exitDual=()=>changeMode(readingId?'zh':'original');
 useEffect(()=>{if(mode==='si'&&materials.length&&!siMaterial)changeMode('original');},[mode,materials.length,siMaterial]);
 useEffect(()=>{if(mode!=='dual')return;const keydown=event=>{if(event.key==='Escape')exitDual();};const exited=()=>{if(ownsFullscreen.current&&!document.fullscreenElement){ownsFullscreen.current=false;exitDual();}};window.addEventListener('keydown',keydown);document.addEventListener('fullscreenchange',exited);return()=>{window.removeEventListener('keydown',keydown);document.removeEventListener('fullscreenchange',exited);};},[mode,linked,zhError,readingId]);
 const translate=async(improve=false)=>{setBusy(true);let created;try{created=await call('tasks_translation_create',{...request,improve:improve===true});setState(old=>({...old,completedTranslation:old.translation?.status==='completed'?old.translation:old.completedTranslation,translation:created.translation}));if(created.translation.status==='completed'){if(preferences.current.mode!=='dual')changeMode('zh');}else if(created.readyToCompose){const done=await call('tasks_translation_finish',{...request,translationId:created.translation.id});setState(old=>({...old,translation:done.translation,completedTranslation:done.translation}));if(preferences.current.mode!=='dual'){setRefresh(n=>n+1);changeMode('zh');}}else if(!created.reused)await runtime.translate(request,created.translation.id,translationPrompt(request,created.translation.id));else setError('任务正在进行，请查看翻译对话。');}catch(error){if(created&&!created.reused&&!created.readyToCompose)await call('tasks_translation_cancel',{...request,translationId:created.translation.id}).catch(()=>{});onError(error);}finally{setBusy(false);}};
 const zoomTo=(side,value)=>{scroll.current.move(side,scroll.current.capture(side));setZoom(old=>linked?{original:value,zh:value}:{...old,[side]:value});};
 const zoomRef=useRef(zoom);zoomRef.current=zoom;
 // Ctrl/⌘+滚轮按工具栏同样的 0.25 档位缩放；steps 为正表示放大，用函数式更新避免连续滚轮事件丢步。
 const wheelZoom=(side,steps)=>{const direction=Math.sign(steps);if(!direction||(direction<0&&zoomRef.current[side]<=.5)||(direction>0&&zoomRef.current[side]>=3))return;scroll.current.move(side,scroll.current.capture(side));setZoom(old=>{const next=Math.max(.5,Math.min(3,Math.round((old[side]+steps*.25)*100)/100));return next===old[side]?old:linked?{original:next,zh:next}:{...old,[side]:next};});};
 const navigate=(side,number)=>{const d=panePdf(side),n=Math.max(1,Math.min(d?.numPages??1,number||1));scroll.current.move(side,{page:n,fraction:0});};
 const save=async side=>{const material=selected(side),kind=material?.kind??request.kind,translationId=material?.translationId??(side==='zh'&&!material?readingId:null);
  if(material?.officeKind)return downloadOfficeArtifact(`/api/lab-artifacts?kind=${material.officeKind==='docx'?'report&format=docx':'ppt'}&reportId=${encodeURIComponent(material.reportId)}`);
  return downloadVerifiedBinary(translationId?`/api/lab-artifacts?kind=translation&material=${kind}&projectId=${encodeURIComponent(request.projectId)}&bundleId=${encodeURIComponent(request.bundleId)}&translationId=${encodeURIComponent(translationId)}`:`/api/lab-artifacts?kind=${kind}&bundleId=${encodeURIComponent(request.bundleId)}`);};
 const downloadName=material=>material?.officeKind==='docx'?'精读报告（.docx）':material?.officeKind==='pptx'?'PPT（.pptx）':material?materialLabel(material):'当前文献';
 const search=async()=>{const request=++searchSeq.current,searchMode=mode,side=mode==='dual'?scroll.current.lastSide:mode==='zh'?'zh':'original',pdf=panePdf(side);if(!pdf||!query.trim())return;
  const current=()=>request===searchSeq.current&&preferences.current.mode===searchMode&&panePdfRef.current(side)===pdf;
  try{await runPdfSearch({pdf,from:pages[side],query,isCurrent:current,onFound:page=>navigate(side,page),onMissing:()=>setError('没有找到该文本')});}catch(error){if(current())onError(error);}
 };
 const button=(label,onClick,disabled=false,active=false,title=label)=>h('button',{type:'button',className:'ib-act','data-active':active||undefined,onClick,disabled,title,'aria-label':typeof title==='string'?title:undefined},label);
 const selected=side=>mode==='dual'?materials.find(row=>row.id===choices[side]):side==='original'&&mode==='si'?siMaterial:side==='original'&&['report','ppt'].includes(mode)?materials.find(row=>row.officeKind===(mode==='ppt'?'pptx':'docx')):null;
 const reviewStateOf=row=>row?.reviewStatus==='approved'||row?.status==='succeeded'?'approved':row?.reviewStatus==='rejected'||row?.status==='failed'?'rejected':row?.status==='under-review'?'pending':'';
 const reviewMaterial=mode==='report'||mode==='ppt'?selected('original'):null;
 const reviewState=reviewStateOf(reviewMaterial);
 const reviewKindLabel=row=>row?.officeKind==='pptx'?'PPT':'精读报告';
 const reviewRequest=row=>row?.officeKind==='pptx'?{runId:row.artifactId}:{reportId:row.reportId??row.artifactId};
 const closeReviewDialog=()=>{reviewSeq.current+=1;setReviewDialog(null);setReviewLoading('');setReviewSubmitting(false);setReviewError('');};
 const openReviewConfirm=async material=>{
  if(!material||reviewStateOf(material)!=='pending'||reviewLoading===material.id||reviewSubmitting)return;
  const seq=++reviewSeq.current;setReviewLoading(material.id);setReviewError('');setReviewNotice('');
  try{
   let detail;
   try{const result=await call('tasks_review_details',reviewRequest(material));detail=result.review;}catch(reason){detail={ok:false,findings:[{level:'warning',code:'SELF_CHECK_UNAVAILABLE',message:reason?.message||'自动自查详情暂时不可用，请以人工检查为准。'}]};}
   if(reviewSeq.current!==seq)return;
   setReviewDialog({material,detail});
  }catch(error){if(reviewSeq.current===seq)setReviewError(error?.message??String(error));}
  finally{if(reviewSeq.current===seq)setReviewLoading('');}
 };
 const approveReview=async()=>{
  const target=reviewDialog?.material;if(!target||reviewSubmitting)return;
  const seq=reviewSeq.current;setReviewSubmitting(true);setReviewError('');
  try{
   let updated;
   if(target.officeKind==='pptx')updated=(await call('tasks_presentation_review',{fields:{runId:target.artifactId,decision:'approved',note:'已在阅读器人工确认自查提醒与分页版式'}})).run;
   else updated=(await call('tasks_report_review',{fields:{reportId:target.reportId??target.artifactId,decision:'approved',note:'已在阅读器人工确认自查提醒与分页版式'}})).report;
   if(reviewSeq.current!==seq)return;
   setMaterials(old=>old.map(row=>row.id===target.id?{...row,status:updated?.status??'succeeded',reviewStatus:updated?.review?.status??'approved'}:row));
   setReviewDialog(null);setReviewNotice(`已完成${reviewKindLabel(target)}审核，当前文件版本已锁定并开放下载。`);setMaterialRefresh(value=>value+1);
  }catch(error){if(reviewSeq.current===seq)setReviewError(error?.message??String(error));}
  finally{if(reviewSeq.current===seq)setReviewSubmitting(false);}
 };
 const builtin=side=>{const material=selected(side);return !material||(side==='original'?material.id===(request.kind??'pdf')&&!material.translationId&&material.format==='pdf':Boolean(material.translationId)&&material.translationId===readingId&&material.kind===request.kind);};
 const panePdf=side=>builtin(side)?side==='zh'?zhDoc:doc:materialDocs[side];
 panePdfRef.current=panePdf;
 const activeAnnoSide=mode==='zh'?'zh':'original';
 const activeAnnoDoc=mode==='zh'?zhDoc:mode==='si'?materialDocs.original:(builtin('original')&&state.format==='pdf'?doc:null);
 const activeAnnoSource=mode==='si'?(materialSources.original||'si'):mode==='zh'?(request.kind==='si'?'si-zh':'zh'):(state.sourceFormat==='zip'&&Number.isInteger(state.zipEntryIndex)?'si-zip:'+state.zipEntryIndex:(request.kind==='si'?'si':'pdf'));
 const regionAvailable=Boolean(activeAnnoDoc)&&(mode==='original'||mode==='zh'||mode==='si'||(mode==='dual'&&builtin('original')));
 useEffect(()=>{setAnnotationDraft(null);setAnnotationQuestion('');},[activeAnnoSource]);
 useEffect(()=>{if(regionMode&&!regionAvailable)selectTool('hand');},[regionMode,regionAvailable]);
 const modeLoading=mode==='dual'?viewLoading.original||viewLoading.zh:viewLoading[mode==='zh'?'zh':'original'];
 const modeButton=(label,next,disabled=false)=>h('button',{type:'button',className:'ib-act','data-active':mode===next||undefined,'aria-busy':mode===next&&modeLoading||undefined,onClick:()=>changeMode(next),disabled},mode===next&&modeLoading?spinner():null,label);
 const controlSide=mode==='dual'?(scroll.current?.lastSide??'original'):mode==='zh'?'zh':'original';
 const controlPdf=panePdf(controlSide),controlMaterial=selected(controlSide),controlZoom=zoom[controlSide];
 const choosePane=(side,id)=>{if(choices[side]===id)return;setChoices(old=>({...old,[side]:id}));setPages(old=>({...old,[side]:1}));setMaterialDocs(old=>({...old,[side]:null}));scroll.current.move(side,{page:1,fraction:0},false);setViewLoading(old=>({...old,[side]:true}));};
 const paneTabs=side=>{
  const position=stacked?(side==='original'?'上':'下'):(side==='original'?'左':'右'),material=selected(side),downloadable=Boolean(material||panePdf(side)),downloadLabel='下载'+position+'栏'+downloadName(material);
  return h('div',{className:'ib-pane-materials',role:'group','data-pane':side,'aria-label':position+'栏阅读材料'},
   h('span',{className:'ib-pane-side','aria-hidden':true},position),
   paneCategories.map(({key,label,material:latest})=>{
    const active=Boolean(material&&materialCategory(material)===key),row=active?material:latest;
    return h('button',{key,type:'button',className:'ib-act','data-material':row?.id,'data-active':active||undefined,'data-missing':row?undefined:'true','aria-pressed':active,title:row?.label??label+'（暂无）',disabled:!row,onClick:row?()=>choosePane(side,row.id):undefined},label);
   }),
   h('button',{type:'button',className:'ib-act ib-pane-download',disabled:!downloadable,title:downloadLabel,'aria-label':downloadLabel,onClick:()=>void save(side).catch(onError)},icon('download')));
 };
 const pane=side=>{
  const active=mode==='dual'||mode===side||side==='original'&&(mode==='si'||['report','ppt'].includes(mode)),material=selected(side),props={side,zoom:zoom[side],active,scrollRef:side==='zh'?right:left,onScroll,onError,hand,textLayer,onLayout,onLoading,onWheelZoom:steps=>wheelZoom(side,steps),label:side==='zh'?'中文':mode==='si'?'SI':'原文'};
  const showAnno=side===activeAnnoSide&&regionAvailable;
  const body=h('div',{key:'body',className:'ib-pdf-body','aria-busy':active&&viewLoading[side]},
   h('div',{className:'ib-pdf-viewport'},
    builtin(side)?h(PdfFlow,{...props,doc:side==='zh'?zhDoc:doc,failed:side==='zh'&&!!zhError}):material?.format==='zip'?h(ZipMaterial,{key:material.id,material,request,onDocument,...props}):h(PdfMaterial,{key:material.id,material,request,onDocument,...props}),
    showAnno?h(ReaderAnnotations,{key:side+':'+activeAnnoSource,call,request,source:activeAnnoSource,doc:activeAnnoDoc,flowRef:side==='zh'?right:left,zoom:zoom[side],active,enabled:annotationsOn||regionMode||Boolean(annotationDraft)||textLayer,panelVisible:annotationsOn,annotationsLinked,textLayer,draft:annotationDraft,setDraft:setAnnotationDraft,draftQuestion:annotationQuestion,setDraftQuestion:setAnnotationQuestion,onCreated:()=>setAnnotationsOn(true),hand,regionMode,openTocSignal:tocSignal,page:pages[side],marginHost:side==='zh'?marginHostZh:marginHost,railHost:side==='zh'?railHostZh:railHost,onRegionDone:()=>selectTool('hand')}):null,
    h('span',{className:'ib-pdf-page-indicator'},pages[side]+' / '+(panePdf(side)?.numPages??'…'))),
   showAnno&&annotationsOn&&!annotationsLinked?h('div',{className:'ib-anno-detached-host',ref:side==='zh'?setMarginHostZh:setMarginHost}):null,
   showAnno?h('div',{className:'ib-anno-rail-host',ref:side==='zh'?setRailHostZh:setRailHost}):null);
  return h('section',{className:'ib-pdf-pane',key:side,'data-side':side,hidden:!active},mode==='dual'?paneTabs(side):null,body);
 };
 const sharedControls=[
  translation?.status!=='completed'?button(['queued','running'].includes(translation?.status)?'翻译中…':'翻译',()=>void translate(),busy||state.sourceFormat!=='pdf'||['queued','running'].includes(translation?.status)):null,
  ['queued','running'].includes(translation?.status)?button('取消翻译',async()=>{try{const result=await call('tasks_translation_cancel',{...request,translationId:tid});setState(old=>({...old,translation:result.translation}));}catch(error){onError(error);}}):null,
  mode==='dual'?h('label',{className:'ib-reader-check'},h('input',{type:'checkbox',checked:linked,onChange:e=>{const value=e.target.checked;preferences.current.linked=value;setLinked(value);if(value)scroll.current.move(scroll.current.lastSide,scroll.current.capture());}}),'关联'):null,
  mode==='dual'?h('label',{className:'ib-reader-check'},h('input',{type:'checkbox',checked:stacked,onChange:e=>{scroll.current.capture();setStacked(e.target.checked);}}),'上下'):null,
  h('span',{className:'ib-toolbar-divider'}),
  h('div',{className:'ib-toolbar-group ib-toolbar-modes','data-lit-guide':'reader-tools'},button(icon('hand'),()=>selectTool('hand'),false,hand&&!textLayer&&!regionMode,'抓手拖动（流畅浏览）'),button(icon('text'),()=>selectTool('text'),false,!hand&&textLayer&&!regionMode,'选择文字（临时加载文字层）'),button(icon('region'),()=>selectTool(regionMode?'hand':'region'),!regionAvailable,regionMode,'框选提问：拖动矩形截图给 AI')),
  h('span',{className:'ib-toolbar-divider'}),
  h('div',{className:'ib-toolbar-group'},button(icon('minus'),()=>zoomTo(controlSide,Math.max(.5,controlZoom-.25)),controlZoom<=.5,false,'缩小'),h('select',{'aria-label':'缩放',value:controlZoom,onChange:event=>zoomTo(controlSide,Number(event.target.value))},Array.from({length:11},(_,i)=>.5+i*.25).map(n=>h('option',{key:n,value:n},n===1?'适合宽度':Math.round(n*100)+'%'))),button(icon('plus'),()=>zoomTo(controlSide,Math.min(3,controlZoom+.25)),controlZoom>=3,false,'放大')),
  h('label',{className:'ib-reader-search'},icon('search'),h('input',{'aria-label':'查找 PDF 文本',placeholder:'查找文本',value:query,onChange:e=>setQuery(e.target.value),onKeyDown:e=>{if(e.key==='Enter')void search().catch(onError);}})),
  button(icon('search'),()=>void search().catch(onError),!controlPdf,'查找'),
  h('button',{type:'button',className:'ib-anno-toggle','data-lit-guide':'reader-anno','aria-pressed':annotationsOn?'true':'false',disabled:!regionAvailable,onClick:()=>setAnnotationsOn(value=>!value),title:'显示/隐藏批注'},'批注',h('i',{'data-on':annotationsOn?'true':'false'})),
  button(annotationsLinked?'批注独立滚动':'恢复批注联动',()=>setAnnotationsLinked(value=>!value),!regionAvailable||!annotationsOn,!annotationsLinked,annotationsLinked?'解除批注与正文滚动关联，让批注栏可独立上下滚动':'恢复批注跟随正文位置联动滚动'),
  h('div',{className:'ib-toolbar-group ib-toolbar-pages','data-lit-guide':'reader-pages'},button(icon('previous'),()=>navigate(controlSide,pages[controlSide]-1),!controlPdf||pages[controlSide]<=1,false,'上一页'),h('input',{'aria-label':'PDF 页码',type:'number',min:1,max:controlPdf?.numPages??1,value:pages[controlSide],onChange:event=>navigate(controlSide,Number(event.target.value))}),h('small',null,'/ '+(controlPdf?.numPages??'…')),button(icon('next'),()=>navigate(controlSide,pages[controlSide]+1),!controlPdf||pages[controlSide]>=controlPdf.numPages,false,'下一页')),
  mode==='dual'?null:button(icon('download'),()=>void save(controlSide).catch(onError),!controlPdf&&!controlMaterial,false,'下载'+downloadName(controlMaterial))
 ];
 const controls=mode==='dual'
  ?h('nav',{className:'ib-reader-controls ib-reader-controls-dual','data-lit-guide':'reader-controls','aria-label':'共享阅读工具'},...sharedControls)
  :h('nav',{className:'ib-reader-controls','data-lit-guide':'reader-controls','aria-label':'阅读工具栏'},h('div',{className:'ib-reader-tabs','data-lit-guide':'reader-tabs'},modeButton('原文','original'),modeButton('中文','zh',!readingId),request.kind==='si'?null:modeButton('SI','si',!siMaterial),modeButton('精读','report',!materials.some(row=>row.officeKind==='docx')),modeButton('PPT','ppt',!materials.some(row=>row.officeKind==='pptx'))),modeButton('双栏对照','dual',!materials.length),...sharedControls);
 const content=h('div',{ref:fullscreen,className:'ib-reader'+(mode==='dual'?' ib-reader-fullscreen':''),'data-reader-mode':mode,'data-anno':annotationsOn&&regionAvailable?'true':'false','data-anno-linked':annotationsLinked?'true':'false'},
  state.loading?loading('正在读取已归档文献…'):state.error&&!['report','ppt'].includes(mode)?h('div',{className:'ib-reader-error',role:'alert'},'无法打开文献：'+state.error):h(React.Fragment,null,
   h('header',{className:'ib-reader-header'},h('span',{title:state.title},state.title),h('div',{className:'ib-reader-header-actions'},
    reviewMaterial&&reviewState==='pending'?h('span',{className:'ib-reader-review-state','data-state':'pending',role:'status'},'待审核'):null,
    reviewMaterial&&reviewState==='rejected'?h('span',{className:'ib-reader-review-state','data-state':'rejected',role:'status'},'已退回修改'):null,
    reviewMaterial&&reviewState==='pending'?h('button',{type:'button',className:'ib-act ib-reader-review-confirm','data-primary':'true',disabled:reviewLoading===reviewMaterial.id||reviewSubmitting||Boolean(reviewDialog),onClick:()=>void openReviewConfirm(reviewMaterial),title:'确认已检查分页内容并完成审核'},reviewLoading===reviewMaterial.id?'读取自查…':'审核确认'):null,
    reviewMaterial&&reviewState==='approved'?h('button',{type:'button',className:'ib-act ib-reader-review-done',disabled:true},'审核已完成'):null,
    h('button',{type:'button',className:'ib-act','data-lit-guide-trigger':'reader',title:'重新查看阅读器新手指引',onClick:()=>setReaderGuideOpen(true)},'? 新手指引'),mode==='dual'?button('退出全屏',exitDual):null)),
   controls,
   error?h('div',{className:'ib-reader-error',role:'alert'},error):null,
   reviewNotice?h('div',{className:'ib-reader-status ib-reader-review-notice',role:'status'},reviewNotice):null,
   reviewError&&!reviewDialog?h('div',{className:'ib-reader-review-error',role:'alert'},'审核操作失败：'+reviewError):null,
   translation?.status==='failed'?h('small',{className:'ib-reader-status',role:'alert'},'翻译失败：'+(translation.error||translation.stage||'请重新翻译')):null,
   state.format==='pdf'||mode==='dual'||mode==='si'||['report','ppt'].includes(mode)?h('div',{className:'ib-pdf-panes','data-stacked':stacked&&mode==='dual'||undefined},pane('original'),pane('zh'),modeLoading?h('div',{className:'ib-reader-view-status',role:'status','aria-live':'polite'},spinner(),'正在加载'+(mode==='dual'?'对照视图':mode==='zh'?'译文':mode==='report'?'精读':mode==='ppt'?'PPT':mode==='si'?'SI':'原文')+'…'):null):null,
   state.format==='zip'&&mode!=='dual'&&!['report','ppt'].includes(mode)?h('div',{className:'ib-reader-files'},button('保存 SI',()=>void save('original').catch(onError)),h('p',null,'SI 文件列表'),(state.entries??[]).map(entry=>h('div',{key:entry.index},entry.name,' · '+Math.round(entry.bytes/1024)+' KB',entry.pdf?button('阅读 PDF',async()=>{try{const file=await call('tasks_reader_zip_pdf',{...request,index:entry.index}),pdf=await pdfTypes().getDocument({data:decode(file.base64),...pdfResources(call)}).promise;extraDocs.current.add(pdf);setDoc(pdf);setState(old=>({...old,format:'pdf',fileName:file.name,zipEntryIndex:entry.index}));}catch(error){onError(error);}}):null))):null,
   state.sourceFormat==='zip'&&state.format==='pdf'?button('返回 SI 文件列表',()=>{setDoc(null);void doc?.destroy().catch(()=>{});extraDocs.current.delete(doc);setState(old=>({...old,format:'zip',zipEntryIndex:undefined}));}):null,
   state.format==='unsupported'&&mode!=='dual'&&!['report','ppt'].includes(mode)?h('p',null,'此格式请保存后使用对应软件打开。',button('保存材料',()=>void save('original').catch(onError))):null,
   reviewDialog?h('div',{className:'ib-reader-review-shade',role:'presentation',onClick:event=>{if(event.target===event.currentTarget&&!reviewSubmitting)closeReviewDialog();}},
    h('section',{className:'ib-reader-review-card',role:'alertdialog','aria-modal':'true','aria-label':'审核确认'},
     h('h3',null,'确认完成'+reviewKindLabel(reviewDialog.material)+'审核'),
     h('p',null,'自动自查仅供参考，不构成通过门限。请结合当前分页预览人工判断；确认后将锁定当前文件版本并开放下载。'),
     h('div',{className:'ib-reader-review-detail'},
      h('div',{className:'ib-reader-review-detail-head'},h('b',null,reviewKindLabel(reviewDialog.material)+'自动自查提醒'),h('span',null,reviewDialog.detail?.ok?'未发现明显问题':'提醒项（不阻断审核）')),
      reviewDialog.detail?.findings?.length?h('div',{className:'ib-reader-review-findings'},reviewDialog.detail.findings.map((finding,index)=>h('div',{key:`${finding.code||'item'}-${index}`,className:'ib-reader-review-finding','data-level':finding.level||finding.severity||'info'},h('i',null,finding.level||finding.severity||'info'),h('span',null,`${finding.code?`${finding.code}：`:''}${finding.message||''}`)))):h('div',{className:'ib-reader-review-empty'},reviewDialog.detail?.summary?.summary||'暂无结构化评审条目。')),
     reviewError?h('div',{className:'ib-reader-review-error',role:'alert'},'审核失败：'+reviewError):null,
     h('div',{className:'ib-reader-review-actions'},
      h('button',{type:'button',className:'ib-act',disabled:reviewSubmitting,onClick:closeReviewDialog},'返回继续检查'),
      h('button',{type:'button',className:'ib-act ib-reader-review-submit','data-primary':'true',disabled:reviewSubmitting,onClick:()=>void approveReview()},reviewSubmitting?'提交中…':'确认完成审核')))):null),
  h(LitOnboardingGuide,{stage:'reader',active:readerGuideOpen,scopeRef:fullscreen,onFinish:finishReaderGuide,onSkip:finishReaderGuide}));
 return h(React.Fragment,null,h('div',{className:'ib-reader-mount'},h('div',{ref:slot,className:'ib-reader-slot',hidden:mode==='dual'}),mode==='dual'?h('div',{className:'ib-reader'},'材料对照已全屏打开',button('返回侧栏',exitDual)):null),ReactDOM.createPortal(content,host));
}

export const readerStyles=pdfViewerStyles+annotationStyles+`
.ib-reader-mount,.ib-reader-slot,.ib-reader-host{height:100%;min-height:0;min-width:0}.ib-reader-slot[hidden]{display:none}.ib-reader-host[data-fullscreen=true]{position:fixed;inset:0;z-index:2147483000}
.ib-reader{font-family:system-ui,Segoe UI,Microsoft YaHei,sans-serif;font-size:12px;display:flex;flex-direction:column;height:100%;min-height:0;background:#fff;color:#303744;overflow:hidden}
.ib-reader-fullscreen{position:fixed;inset:0;z-index:2147483000;width:100vw;height:100vh}
.ib-reader-header{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;border-bottom:1px solid #e1e5eb;gap:8px;min-height:30px;box-sizing:border-box}.ib-reader-header>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.ib-reader-header-actions{display:flex;align-items:center;gap:6px;flex:none}
.ib-reader-review-state{font-size:11px;line-height:1;padding:4px 7px;border-radius:999px;background:#fff4dd;color:#8a5a00;border:1px solid #f0d7a6;white-space:nowrap}
.ib-reader-review-state[data-state=rejected]{background:#fff0ee;color:#af3333;border-color:#f0c8c2}
.ib-reader-review-confirm{background:#177a70!important;color:#fff!important;border-color:#177a70!important;font-weight:600}
.ib-reader-review-confirm:hover{background:#13685f!important}
.ib-reader-review-confirm:disabled{background:#8bb8b2!important;border-color:#8bb8b2!important}
.ib-reader-review-done{background:#e8f5ef!important;color:#1d6b4f!important;border-color:#b8dcc9!important;font-weight:600;opacity:1!important}
.ib-reader-review-notice{color:#1d6b4f;background:#edf8f2;border-bottom:1px solid #d4ecdf}
.ib-reader-review-error{padding:6px 10px;color:#af3333;background:#fff0ee}
.ib-reader-review-shade{position:fixed;inset:0;z-index:2147483100;display:grid;place-items:center;padding:24px;background:#1b273680;backdrop-filter:blur(2px)}
.ib-reader-review-card{width:min(560px,100%);max-height:min(620px,86vh);overflow:auto;box-sizing:border-box;border:1px solid #dce1e8;border-radius:14px;background:#fff;color:#303744;padding:20px;box-shadow:0 24px 70px #00000038}
.ib-reader-review-card h3{margin:0 0 8px;font-size:16px}
.ib-reader-review-card>p{margin:0 0 14px;color:#5b6673;font-size:12px;line-height:1.65}
.ib-reader-review-detail{border:1px solid #dce1e8;border-radius:10px;background:#f8fafc;padding:12px}
.ib-reader-review-detail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.ib-reader-review-detail-head span{font-size:11px;color:#6a7380}
.ib-reader-review-findings{display:grid;gap:6px}
.ib-reader-review-finding{display:grid;grid-template-columns:52px 1fr;gap:8px;font-size:12px;line-height:1.55}
.ib-reader-review-finding i{font-style:normal;text-transform:uppercase;font-size:10px;color:#7a8796}
.ib-reader-review-finding[data-level=error] i{color:#af3333}.ib-reader-review-finding[data-level=warning] i{color:#8a5a00}
.ib-reader-review-empty{font-size:12px;color:#5b6673;line-height:1.6}
.ib-reader-review-card .ib-reader-review-error{margin-top:12px;border-radius:7px}
.ib-reader-review-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.ib-reader-review-actions .ib-act{height:32px;padding:0 12px;border:1px solid #dce1e8;border-radius:7px;font:inherit;cursor:pointer;background:#fff;color:#303744}
.ib-reader-review-actions .ib-reader-review-submit{background:#177a70;border-color:#177a70;color:#fff;font-weight:600}
.ib-reader-review-actions .ib-act:disabled{opacity:.55;cursor:default}
.ib-reader-controls,.ib-pdf-toolbar{display:flex;gap:5px;align-items:center;flex-wrap:wrap;padding:4px 6px;border-bottom:1px solid #e1e5eb;flex:none;background:#fff;min-height:30px;box-sizing:border-box}
.ib-reader-controls label{display:flex;align-items:center;gap:3px;white-space:nowrap}.ib-reader .ib-act{font:inherit;border:1px solid transparent;border-radius:3px;background:transparent;color:inherit;padding:3px 7px;cursor:pointer;white-space:nowrap}.ib-reader .ib-act:hover{background:#eef1f5}.ib-reader .ib-act[data-active=true]{background:#dde5ee;color:#21455e}.ib-reader button:disabled{opacity:.4;cursor:default}
.ib-reader input,.ib-reader select{font:inherit;background:#fff;color:inherit;border:1px solid #dce1e8;border-radius:3px;padding:3px;min-width:0}.ib-reader input[type=number]{width:42px}.ib-reader input[aria-label="查找 PDF 文本"]{width:85px}.ib-pdf-toolbar select{width:85px}.ib-pdf-language{font-weight:500;color:#6a7380;white-space:nowrap}.ib-pdf-toolbar small{white-space:nowrap}
.ib-office-material,.ib-office-sidebar{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden}.ib-pdf-panes[hidden]{display:none}.ib-pdf-toolbar .ib-material-select{width:150px;max-width:100%}.ib-pdf-panes{position:relative;display:flex;flex:1;min-height:0;min-width:0}.ib-pdf-panes[data-stacked=true]{flex-direction:column}.ib-pdf-pane{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;flex:1;border-right:1px solid #dce1e8}.ib-pdf-pane[hidden]{display:none}.ib-pdf-flow{position:relative;overflow:auto;flex:1;min-height:0;background:#f0f2f5;overscroll-behavior:contain;scrollbar-gutter:stable;scroll-behavior:auto;padding:12px;box-sizing:border-box;overflow-anchor:none}.ib-pdf-flow[data-hand=true]{cursor:grab;user-select:none}.ib-pdf-flow[data-hand=true]:active{cursor:grabbing}.ib-pdf-flow[data-hand=true] .ib-reader-text-layer{pointer-events:none}
.ib-pdf-page{position:relative;background:#fff;box-shadow:0 0 0 1px #e0e3e7,0 2px 5px #0000000b;margin:0 auto 14px;flex:none}.ib-pdf-page canvas{display:block;width:100%;height:100%}.ib-page-placeholder{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:8px;color:#73808e;background:#ffffffb3;pointer-events:none}.ib-pdf-page-indicator{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);padding:4px 12px;border-radius:4px;background:#56616bd9;color:white;pointer-events:none}.ib-reader-status,.ib-reader-error{padding:5px 10px}.ib-reader-error{color:#af3333;background:#fff0ee}.ib-reader-files{overflow:auto;padding:10px}.ib-reader-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:30px;text-align:center;color:#73808e}
.ib-reader-spinner{display:inline-block;width:12px;height:12px;flex:none;box-sizing:border-box;border:2px solid #b6c6d3;border-top-color:#34718e;border-radius:50%;animation:ib-reader-spin .8s linear infinite}.ib-act .ib-reader-spinner{margin-right:5px;vertical-align:-2px}.ib-reader-view-status{position:absolute;top:45px;right:20px;display:flex;align-items:center;gap:7px;padding:7px 10px;background:#fffffff0;border:1px solid #dce1e8;border-radius:5px;color:#597081;box-shadow:0 2px 8px #0000000c;pointer-events:none;z-index:2}@keyframes ib-reader-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.ib-reader-spinner{animation:none}}
.ib-pdf-toolbar{gap:8px;padding:8px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;min-height:48px}.ib-pdf-toolbar .ib-act{width:30px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:7px;color:#526277;flex:none}.ib-pdf-toolbar .ib-act:hover{background:#e7edf3;color:#1f5164}.ib-pdf-toolbar .ib-act[data-active=true]{background:var(--ib-accent-soft,#e0f1ef);color:var(--ib-accent-ink,#137c72);box-shadow:inset 0 0 0 1px var(--ib-accent-line,#c2e2df)}.ib-toolbar-group{display:flex;align-items:center;gap:3px;padding-right:8px;border-right:1px solid #dfe6ed;flex:none}.ib-toolbar-pages{border-right:0;padding-right:0;margin-left:auto;gap:5px}.ib-pdf-toolbar select{height:30px;border-radius:7px;background:#fff;padding:3px 7px;border-color:#dce4ec;cursor:pointer}.ib-pdf-toolbar .ib-material-select{width:128px}.ib-pdf-toolbar input[type=number]{height:28px;box-sizing:border-box;text-align:center;border-radius:7px;width:42px;appearance:textfield;-moz-appearance:textfield}.ib-pdf-toolbar input[type=number]::-webkit-inner-spin-button{appearance:none}.ib-pdf-toolbar small{color:#7a8796;min-width:24px}.ib-pdf-language{color:#33465b;font-weight:600;padding-right:4px;max-width:140px;overflow:hidden;text-overflow:ellipsis}.ib-pdf-toolbar .ib-act:focus-visible,.ib-pdf-toolbar select:focus-visible,.ib-pdf-toolbar input:focus-visible{outline:2px solid var(--ib-accent,#278c85);outline-offset:2px}@media(max-width:650px){.ib-pdf-toolbar{gap:5px;padding:6px}.ib-toolbar-group{padding-right:4px}.ib-pdf-toolbar .ib-act{width:27px}.ib-pdf-toolbar .ib-material-select{width:112px}.ib-toolbar-pages{margin-left:0}}
.ib-pdf-viewport{position:relative;flex:1;min-height:0;min-width:0}.ib-reader .ib-pdf-flow{position:absolute;inset:0;padding:0}.ib-reader .pdfViewer{padding:12px;box-sizing:border-box}.ib-reader .pdfViewer .page{margin:0 auto 14px;border:0;background:#fff;box-shadow:0 0 0 1px #e0e3e7,0 2px 5px #0000000b}.ib-reader{--loading-icon-delay:0s;color-scheme:light}
.ib-pdf-body{position:relative;display:flex;flex:1;min-height:0;min-width:0}.ib-pdf-viewport{position:relative;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}.ib-anno-margin{position:relative;width:340px;flex:none;border-left:1px solid #dce1e8;background:#f7f9fa;overflow:hidden;min-height:0;z-index:4}.ib-anno-leader-host{position:absolute;inset:0;pointer-events:none;z-index:3;overflow:hidden}.ib-anno-leader{width:100%;height:100%;overflow:visible;pointer-events:none}
.ib-reader[data-anno=true][data-anno-linked=true]:not([data-reader-mode=zh]) .ib-pdf-pane[data-side=original] .pdfViewer,.ib-reader[data-anno=true][data-anno-linked=true][data-reader-mode=zh] .ib-pdf-pane[data-side=zh] .pdfViewer{width:calc(100% - 510px)!important;margin-right:510px}
.ib-anno-detached-host{position:relative;width:min(510px,46%);min-width:280px;flex:none;height:100%;min-height:0;overflow:hidden;z-index:7}
.ib-anno-rail-host{position:absolute;right:0;top:0;bottom:0;width:58px;z-index:9;pointer-events:auto}
.ib-anno-inflow{position:absolute;left:0;top:0;width:100%;pointer-events:none;z-index:6}
.ib-reader .ib-pdf-flow{will-change:transform}
.ib-reader-controls{display:flex;align-items:center;gap:8px;padding:7px 12px;min-height:50px;flex-wrap:nowrap;overflow-x:auto;border-bottom:1px solid #e1e5eb;background:#fff;box-sizing:border-box}
.ib-reader-tabs{display:flex;align-items:center;gap:2px;flex:none}
.ib-reader-tabs .ib-act{height:34px;padding:0 12px;border-radius:6px;font-weight:600}
.ib-reader-tabs .ib-act[data-active=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-reader-controls .ib-act{height:32px;padding:0 9px;border-radius:6px;display:inline-flex;align-items:center;gap:5px;flex:none}
.ib-reader-controls .ib-act[data-active=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink);box-shadow:none}
.ib-reader-controls-dual{flex-wrap:wrap}
.ib-pane-materials{display:flex;align-items:center;flex-wrap:wrap;gap:2px;flex:none;padding:4px 6px;border-bottom:1px solid #e1e5eb}
.ib-reader .ib-pane-materials .ib-act{height:32px;padding:0 7px;border-radius:6px;font-weight:600;flex:none}
.ib-pane-materials .ib-act[data-active=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-pane-materials .ib-act[data-missing=true]{color:#9aa6b2;opacity:.55}
.ib-reader .ib-pane-materials .ib-pane-download{width:28px;padding:0;display:inline-grid;place-items:center;color:#526277}
.ib-pane-materials .ib-pane-download:disabled{color:#9aa6b2}
.ib-pane-side{font-size:11px;color:#7a8796;padding:0 2px;flex:none;white-space:nowrap}
.ib-reader-controls .ib-toolbar-group{border-right:0;padding-right:0;gap:3px;flex:none}
.ib-reader-controls .ib-toolbar-pages{margin-left:auto}
.ib-toolbar-divider{width:1px;height:22px;background:#e1e6ea;margin:0 3px;flex:none}
.ib-reader-search{display:flex;align-items:center;gap:6px;height:32px;border:1px solid #dce3e9;border-radius:6px;padding:0 8px;background:#fff;flex:none;color:#687684}
.ib-reader-search input{border:0!important;width:118px!important;height:28px!important;padding:0!important;background:transparent!important;outline:none!important}
.ib-reader-check{display:flex;align-items:center;gap:4px;font-size:11px;white-space:nowrap}
.ib-anno-toggle{height:32px;padding:0 9px;border:1px solid transparent;border-radius:6px;background:transparent;color:#35463f;display:inline-flex;align-items:center;gap:7px;font:inherit;cursor:pointer;white-space:nowrap;flex:none}
.ib-anno-toggle:hover{background:#f1f5f3}
.ib-anno-toggle i{width:30px;height:17px;border-radius:99px;background:#cbd7d2;position:relative;transition:background .15s}
.ib-anno-toggle i::after{content:'';position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#fff;transition:transform .15s}
.ib-anno-toggle i[data-on=true]{background:var(--ib-accent-ink)}
.ib-anno-toggle i[data-on=true]::after{transform:translateX(13px)}
.ib-pane-zip{display:flex;flex-direction:column;flex:1;min-height:0;min-width:0}.ib-pane-zip-bar{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid #e2e8f0;background:#f8fafc;flex:none}.ib-pane-zip-select{max-width:100%;height:28px;border:1px solid #dce4ec;border-radius:7px;background:#fff;padding:3px 7px;font:inherit;color:inherit}.ib-pane-zip>.ib-reader-error{margin:12px}
`;
