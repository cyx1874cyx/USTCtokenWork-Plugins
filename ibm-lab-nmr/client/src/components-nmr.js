import {useState,useEffect,useCallback,useRef} from 'react';
import {createPortal} from 'react-dom';
 import {
 h,
 KetcherEditorModal,
 ketcherRenderSmiles,
 SpinSvg,
 ReadingNoteSvg,
 EntryConversationButton,
 ReadingContextMenu,
 fileToBase64,
 nativeArtifact,
 openExternalUrl
} from 'dsh-lab-agent/client-sdk';
import {NmrInputZone} from './nmr-input-zone.js';
import {NmrSimulationSettings} from './nmr-simulation-settings.js';
import {NmrDeleteDialog} from './nmr-delete-dialog.js';
import {isNmrData,isNmrStructure,nmrDropFiles} from './nmr-files.js';
import {useMnovaStatus} from './use-mnova-status.js';
import {mnovaDiagnosticMeta,mnovaGuideLink} from './mnova-state.js';
import {cancelNmrProgress,useNmrProgress} from './progress/use-nmr-progress.js';
import {NmrProgressTray} from './progress/nmr-progress.js';
import {nmrAttentionFor,progressEntriesForTask,unassociatedProgressEntries} from './progress/state.js';
import {NmrAssistantDialog,NmrJournalDialog} from './journal/nmr-journal-dialog.js';
import {assistantGate,journalRows} from './journal/state.js';
import {NmrOnboarding} from './onboarding/nmr-onboarding.js';
import {browserStorage,readOnboardingState,shouldShowOnboarding,writeOnboardingState} from './onboarding/state.js';

const dataDrag=event=>Array.from(event.dataTransfer?.types||[]).includes('Files');
const artifactUrl=(projectId,row,slot)=>`/api/lab-artifacts?kind=characterization&projectId=${encodeURIComponent(projectId)}&taskId=${encodeURIComponent(row.id)}&slot=${slot}`;
const entryDate=row=>String(row.date||row.createdAt||'').slice(0,10);
const miniIcon=kind=>h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
 kind==='simulation'?h('path',{d:'M3 19h18M5 17h3l2-9 2 9h2l1-5 1 5h3M17 3v4M15 5h4'}):kind==='journal'?h('path',{d:'M6 3h9l3 3v15H6V3Zm3 5h6M9 12h6M9 16h4'}):kind==='ask'?h('path',{d:'M12 3a8 8 0 0 0-8 8c0 2.3 1 4.3 2.6 5.7L6 21l4.1-1.3c.6.1 1.2.2 1.9.2a8 8 0 1 0 0-16Zm0 12.2v.1M12 7.8a2.6 2.6 0 0 1 1.6 4.6c-.7.6-1.6 1-1.6 2'}):kind==='structure'?h('path',{d:'m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 3 5 3v6l-5 3-5-3V9l5-3Z'}):kind==='folder'?h('path',{d:'M3 7V5h6l2 2h10v12H3V7Zm0 3h18'}):
 h('path',{d:kind==='raw'?'M3 4v16h18M6 15h3l2-8 3 10 2-6h4':'M3 4v16h18M6 15h3l2-8 3 10 2-6h4M15 4l2 2 4-4'}));

function NmrStructure({row,projectId,call,large=false}){
 const [preview,setPreview]=useState({loading:true});
 useEffect(()=>{
  let alive=true;setPreview({loading:true});
  const work=async()=>{
   const source=await call('characterization_nmr_structure',{request:{projectId,taskId:row.id}});
   if(!source.source&&!source.image){if(alive)setPreview({message:source.message||'结构待补充'});return;}
   if(source.image){if(alive)setPreview({image:source.image});return;}
   const image=await ketcherRenderSmiles(source.source,{natural:true,preserveFormat:true});
   if(alive)setPreview(image?{image}:{message:'结构预览失败，可重新打开或补充 MOL / SMILES'});
  };
  void work().catch(error=>{if(alive)setPreview({message:error.message});});
  return()=>{alive=false;};
 },[call,projectId,row.id,row.structurePath,row.structureSha256,row.compound?.smiles]);
 return h('div',{className:'ib-nmr-molecule','data-large':large||undefined,'data-state':preview.loading?'loading':preview.image?'loaded':'missing'},preview.image?h('img',{src:preview.image,alt:row.compound?.name||row.title||'输入结构式'}):preview.loading?h(SpinSvg,null):h('span',null,preview.message));
}

function NmrSpectrumPreview({row,projectId,large=false}){
 const [state,setState]=useState({loading:false,kind:'empty',url:'',message:''});
 const hasSpectrum=Boolean(row?.artifacts?.spectrum||row?.spectrumPath);
 const hasReport=Boolean(row?.artifacts?.report||row?.reportPath);
 const version=encodeURIComponent(row?.updatedAt||row?.artifacts?.spectrum?.sha256||row?.artifacts?.report?.sha256||'current');
 useEffect(()=>{
  let alive=true;
  const controller=new AbortController();
  if(!hasSpectrum){
   setState({loading:false,kind:hasReport?'missing':'empty',url:'',message:hasReport?'当前条目未归档标峰谱图，可点击下方「标峰报告预览」查看分析报告。':''});
   return()=>{controller.abort();};
  }
  const spectrumPreviewUrl=artifactUrl(projectId,row,'spectrum-preview')+'&v='+version;
  setState({loading:true,kind:'loading',url:'',message:''});
  const probe=async()=>{
   let kind='';
   try{
    const response=await fetch(spectrumPreviewUrl,{method:'GET',cache:'no-store',signal:controller.signal});
    if(response.ok){
     const mime=String(response.headers.get('content-type')||'').toLowerCase();
     if(mime.startsWith('image/'))kind='image';
     else if(mime.startsWith('application/pdf'))kind='pdf';
    }
   }catch{}
   if(!alive)return;
   if(kind)setState({loading:false,kind,url:spectrumPreviewUrl,message:''});
   else if(hasReport)setState({loading:false,kind:'missing',url:'',message:'未找到标峰谱图预览文件，可点击下方「标峰报告预览」查看分析报告。'});
   else setState({loading:false,kind:'mnova-only',url:'',message:''});
  };
  void probe();
  return()=>{alive=false;controller.abort();};
 },[projectId,row?.id,hasSpectrum,hasReport,version]);
 if(state.loading)return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'loading'},h(SpinSvg,null),h('span',null,'正在加载标峰谱图预览…'));
 if(state.kind==='image')return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'loaded'},h('img',{src:state.url,alt:'标峰后核磁谱图'}));
 if(state.kind==='pdf')return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'loaded'},h('iframe',{title:'标峰后核磁谱图预览',src:state.url+'#toolbar=0&navpanes=0&view=FitH'}));
 if(state.kind==='missing')return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'empty'},h('span',null,state.message));
 if(state.kind==='mnova-only')return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'empty'},h('span',null,'标峰后 .mnova 已归档，可点击下方按钮在 Mnova 中打开查看。'));
 return h('div',{className:'ib-nmr-spectrum-preview','data-large':large||undefined,'data-state':'empty'},h('span',null,'完成核磁分析后，将在此显示标峰谱图与报告预览。'));
}

function MnovaDiagnosticButton({mnova}){
 const meta=mnovaDiagnosticMeta(mnova);
 const guide=mnovaGuideLink(mnova);
 const [open,setOpen]=useState(false);
 const wrapRef=useRef(null);
 const autoOpenedRef=useRef(false);
 useEffect(()=>{
  if(meta.hasProblem){
   if(!autoOpenedRef.current){autoOpenedRef.current=true;setOpen(true);}
  }else if(mnova.phase==='ready'){
   autoOpenedRef.current=false;setOpen(false);
  }
 },[meta.hasProblem,mnova.phase]);
 useEffect(()=>{
  if(!open)return;
  const onDown=event=>{if(wrapRef.current&&!wrapRef.current.contains(event.target))setOpen(false);};
  const onKey=event=>{if(event.key==='Escape')setOpen(false);};
  document.addEventListener('mousedown',onDown);
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('mousedown',onDown);document.removeEventListener('keydown',onKey);};
 },[open]);
 const installed=mnova.report?.mnova?.installed;
 const version=mnova.report?.mnova?.version;
 const statusLabel=mnova.loading&&!mnova.report?'检测中':mnova.phase==='ready'?'已就绪':installed===false?'未安装':meta.hasProblem?'连接异常':'部分可用';
 const latencyText=typeof mnova.latencyMs==='number'?`${mnova.latencyMs} ms`:'—';
 return h('div',{ref:wrapRef,className:'ib-nmr-diag-wrap','data-state':mnova.phase,'data-ibm-nmr-mnova-status':true,'data-nmr-guide':'mnova'},
  h('button',{type:'button',className:'ib-btn ib-nmr-diag-btn','data-tone':meta.tone,'aria-expanded':open,title:mnova.banner,onClick:()=>setOpen(v=>!v)},meta.label),
  open?h('div',{className:'ib-nmr-diag-popover',role:'dialog','aria-label':'Mnova 连接诊断'},
   h('div',{className:'ib-nmr-diag-head'},
    h('b',null,'Mnova 连接诊断'),
    h('button',{type:'button',className:'ib-nmr-diag-close','aria-label':'关闭',onClick:()=>setOpen(false)},'×')),
   h('p',{className:'ib-nmr-diag-detail'},'状态：'+statusLabel+(version?' · '+version:'')),
   h('p',{className:'ib-nmr-diag-detail'},'延时：'+latencyText),
   installed===false?h('p',{className:'ib-nmr-diag-detail'},'未检测到 Mnova，请先前往安装指引。'):null,
   mnova.error||mnova.report?.bridge?.error?h('p',{className:'ib-nmr-diag-detail',role:'status'},mnova.error||mnova.report?.bridge?.error):null,
   h('div',{className:'ib-nmr-diag-actions'},
    installed===false
     ? (guide.visible?h('button',{type:'button',className:'ib-btn','data-primary':'true',onClick:()=>{if(typeof openExternalUrl==='function')void openExternalUrl(guide.url);else window.open(guide.url,'_blank','noopener,noreferrer');}},'前往安装指引 ↗'):null)
     : h('button',{type:'button',className:'ib-btn','data-primary':meta.hasProblem?'true':undefined,disabled:mnova.testing,onClick:()=>void mnova.testBridge()},mnova.testing?'检测中…':(meta.hasProblem?'一键修复检测':'测试桥接')),
    h('button',{type:'button',className:'ib-btn',disabled:mnova.loading,onClick:()=>void mnova.refresh()},mnova.loading?'检测中…':'重新检测'),
    installed!==false&&meta.hasProblem&&guide.visible?h('button',{type:'button',className:'ib-btn',onClick:()=>{if(typeof openExternalUrl==='function')void openExternalUrl(guide.url);else window.open(guide.url,'_blank','noopener,noreferrer');}},'安装指引 ↗'):null)):null);
}

export function NmrPanel({projectId,call,onSubmitTask,onOpenConversation,onChanged,nmrRows=[],headerTarget=null,active=true}){
 const mnova=useMnovaStatus();
 const progress=useNmrProgress(projectId);
 const [simulation,setSimulation]=useState(false);
 const [deleteRow,setDeleteRow]=useState(null);
 const [deleteMode,setDeleteMode]=useState('all');
 const [journal,setJournal]=useState(null);
 const [assistant,setAssistant]=useState(null);
 const [onboardingStorage]=useState(()=>browserStorage());
 const [onboarding,setOnboarding]=useState(null);
 const [tasks,setTasks]=useState([]),[deletedIds,setDeletedIds]=useState(()=>new Set()),[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(true),[selectedId,setSelectedId]=useState(null);
 const [form,setForm]=useState(null),[preview,setPreview]=useState(null),[drawing,setDrawing]=useState(false),[busy,setBusy]=useState(false),[busyLabel,setBusyLabel]=useState(''),[dragging,setDragging]=useState(false),[menu,setMenu]=useState(null);
 const lock=useRef(false),dragDepth=useRef(0);
 const closeMenu=useCallback(()=>setMenu(null),[]);
 const refresh=useCallback(async()=>{const result=await call('characterization_list',{request:{projectId}});setTasks((result.tasks||[]).filter(row=>row.kind==='nmr'));setLoading(false);},[call,projectId]);
 useEffect(()=>{
  let alive=true,timer;
  const poll=async()=>{try{const result=await call('characterization_list',{request:{projectId}});if(alive){setTasks((result.tasks||[]).filter(row=>row.kind==='nmr'));setLoading(false);}}catch(reason){if(alive){setError(reason.message);setLoading(false);}}finally{if(alive)timer=setTimeout(poll,1500);}};
  void poll();return()=>{alive=false;clearTimeout(timer);};
 },[projectId,call]);
 useEffect(()=>{setForm(null);setPreview(null);setMenu(null);setDeleteRow(null);setJournal(null);setAssistant(null);setSelectedId(null);setDeletedIds(new Set());},[projectId]);
 useEffect(()=>{
  if(!projectId||!active){setOnboarding(null);return;}
  setOnboarding(shouldShowOnboarding(readOnboardingState(onboardingStorage,projectId))?{help:false}:null);
 },[projectId,onboardingStorage,active]);
 const closeOnboarding=status=>{if(status)writeOnboardingState(onboardingStorage,projectId,status);setOnboarding(null);};
 const run=async(work,label='')=>{if(lock.current)return;lock.current=true;setBusy(true);setBusyLabel(label);setError('');try{await work();}catch(reason){setError(reason.message);}finally{lock.current=false;setBusy(false);setBusyLabel('');}};
 const upload=async file=>{
  if(!file.size||file.size>25*1024*1024)throw Error('文件为空或超过 25 MB');
  const result=await call('project_file_upload',{request:{projectId,name:file.name,base64:await fileToBase64(file)}});
  const path=result.file?.sourcePath||result.file?.path;if(!path)throw Error('上传结果未返回文件路径');return path;
 };
 const newForm=row=>({id:row?.id||'nmr-'+crypto.randomUUID(),existing:!!row,dataFile:null,structureFile:null,title:row?.compound?.name||row?.title||'',inputPath:row?.inputPath||'',structurePath:row?.structurePath||'',compoundName:row?.compound?.name||'',smiles:row?.compound?.smiles||'',formula:row?.compound?.formula||'',casNumber:row?.compound?.casNumber||'',nucleus:row?.nucleus||'1H',deuteratedSolvent:row?.deuteratedSolvent||'',instructions:row?.instructions||'按输入结构完成 Mnova 核磁标峰，保存标峰后的可编辑核磁文件与分析报告。'});
 const save=async value=>call('characterization_nmr_save',{request:{projectId,taskId:value.id,title:value.title||value.compoundName,inputPath:value.inputPath||undefined,structurePath:value.structurePath||undefined,compound:{name:value.compoundName||value.title,smiles:value.smiles,formula:value.formula,casNumber:value.casNumber},nucleus:value.nucleus,deuteratedSolvent:value.deuteratedSolvent,instructions:value.instructions}});
 const start=async row=>{
  if(!mnova.canUseMnova)throw Error('未检测到 Mnova 或 Python 桥接；请先按面板提示安装/配置，再开始分析');
  const result=await call('characterization_nmr_start',{request:{projectId,taskId:row.id}});
  await refresh();
  try{await onSubmitTask(result.prompt,{taskId:row.id,attempt:result.task.attempt});}
  catch(reason){await call('characterization_dispatch_failed',{request:{projectId,taskId:row.id,attempt:result.task.attempt,error:reason.message}});await refresh();throw reason;}
 };
 const startSimulation=async(row,parameters)=>{
  setSimulation(false);
  if(!mnova.canUseMnova){setError('当前未检测到 Mnova：模拟设置可调整，但生成合成 FID 与自动标峰需要 Mnova。');return;}
  await run(async()=>{
   const result=await call('characterization_nmr_simulation_start',{request:{projectId,taskId:row.id,parameters}});
   await refresh();
   try{await onSubmitTask(result.prompt);}
   catch(reason){await call('characterization_nmr_simulation_dispatch_failed',{request:{projectId,taskId:row.id,jobId:result.job.id,error:reason.message}});await refresh();throw reason;}
  },'提交结构式模拟谱');
 };
 const ingest=(filesPromise,target,slot)=>{if(lock.current){void Promise.resolve(filesPromise).catch(()=>{});return;}return run(async()=>{
  const files=Array.from(await filesPromise),data=files.filter(file=>isNmrData(file.name)),structures=files.filter(file=>isNmrStructure(file.name));
  if(!files.length)return;
  if(slot==='data'&&(files.length!==1||data.length!==1))throw Error('核磁原始数据区域请选择一个 FID ZIP、Mnova、JCAMP 文件或拖入完整 FID 文件夹');
  if(slot==='structure'&&(files.length!==1||structures.length!==1))throw Error('分子结构式区域请选择一个 MOL、SDF、CDXML 等结构文件或 PNG/JPG 等结构图片，或点击绘制');
  if(data.length+structures.length!==files.length)throw Error('请拖入 FID 目录/ZIP、Mnova、JCAMP 或结构文件/图片');
  if(data.length>1||structures.length>1)throw Error('一次导入一组核磁数据与对应结构；请分别导入多组数据，避免结构配错');
  const value=target?.compoundName!==undefined?{...target}:newForm(target);
  value.title||=(data[0]||structures[0]).name.replace(/\.[^.]+$/,'');
  if(data[0]){value.dataFile=data[0];value.inputPath='';}
  if(structures[0]){value.structureFile=structures[0];value.structurePath='';value.smiles='';}
  setForm(value);
 },'导入 FID/.mnova 与结构文件');};
 const field=(key,label)=>h('label',{className:'ib-field'},h('span',null,label),h('input',{value:form[key],disabled:busy,onChange:event=>setForm(old=>({...old,[key]:event.target.value}))}));
 const dataReady=!!(form?.dataFile||form?.inputPath),structureReady=!!(form?.structureFile||form?.structurePath||form?.smiles.trim());
 const saveForm=()=>run(async()=>{
  if(!structureReady)throw Error('请先选择分子结构式');
  const value={...form};
  if(value.dataFile)value.inputPath=await upload(value.dataFile);
  if(value.structureFile)value.structurePath=await upload(value.structureFile);
  await save(value);setForm(null);await refresh();
 },'上传并登记核磁输入');
 const selectedName=(file,path)=>file?.name||path?.split(/[\\/]/).at(-1)||'';
 const openMnova=(row,slot)=>run(async()=>{
  if(!mnova.canUseMnova)throw Error('未检测到 Mnova 或 Python 桥接；请先按面板提示安装/配置');
  const result=await nativeArtifact('openMnova',{url:artifactUrl(projectId,row,slot)})
   ||await call('characterization_nmr_open',{request:{projectId,taskId:row.id,slot}});
  if(!result)throw Error('无法在 Mnova 中打开核磁文件');
  setNotice('已在 Mnova 中打开'+(slot==='raw'?'输入核磁文件':slot==='simulation'?'模拟谱文件':'标峰后的核磁文件'));
 },'打开 Mnova 文件');
 const openFolder=row=>run(async()=>{
  const result=await nativeArtifact('openNmrFolder',{url:artifactUrl(projectId,row,'folder')})
   ||await call('characterization_nmr_open_folder',{request:{projectId,taskId:row.id}});
  if(!result)throw Error('无法打开条目文件夹');
 },'打开条目文件夹');
 const remove=(ids,mode='all')=>{const row=rows.find(row=>row.id===ids[0]);if(row){setDeleteMode(mode);setDeleteRow(row);}};
 const confirmRemove=deleteFiles=>void run(async()=>{
  const targetId=deleteRow.id;
  const result=await call('characterization_remove',{request:{projectId,taskId:targetId,kind:'nmr',deleteFiles,mode:deleteMode}});
  setDeleteRow(null);
  if(deleteMode!=='outputs'){
   setDeletedIds(old=>{const next=new Set(old);next.add(targetId);return next;});
   setTasks(old=>old.filter(row=>row.id!==targetId));
   setSelectedId(old=>old===targetId?null:old);
  }
  await refresh();
  void onChanged?.({quiet:true});
  setNotice((deleteMode==='outputs'?'所选产出文件已删除，条目已保留。':'条目及其登记文件已删除。')+(result.removed?.missingFiles?.length?` ${result.removed.missingFiles.length} 个文件原本不存在。`:''));
 },'删除核磁条目');
 const rows=[...tasks,...nmrRows.filter(row=>!deletedIds.has(row.id)&&!tasks.some(task=>task.id===row.id)).map(row=>({...row,status:row.status==='prepared'?'completed':row.status,artifacts:{spectrum:row.spectrumPath?{path:row.spectrumPath}:undefined,report:row.reportPath?{path:row.reportPath}:undefined}}))];
 const exportRows=journalRows(rows);
 const progressRow=entry=>rows.find(row=>row.id===entry.refs?.taskId);
 const cancelProgress=entry=>{const row=progressRow(entry);if(!row)return;return run(async()=>{
  await cancelNmrProgress(projectId,entry,row.attempt);
  await Promise.all([refresh(),progress.refresh()]);
 },'停止核磁任务');};
 const retryProgress=entry=>{const row=progressRow(entry);if(!row)return;
  if(entry.kind==='nmr-simulation'){
   if(row.simulationJob?.parameters)return startSimulation(row,row.simulationJob.parameters);
   setSimulation(row);return;
  }
  if(row.status==='failed')return run(()=>start(row),'重试核磁分析');
 };
 const stageFor=taskId=>progress.tasks.find(entry=>entry.kind==='nmr-task'&&entry.refs?.taskId===taskId)?.stage?.label;
 const statusLabelOf=row=>row.status==='completed'?'已完成':row.status==='draft'?'待补全':row.status==='failed'?'失败':['queued','running'].includes(row.status)?(stageFor(row.id)||'正在分析'):row.status;
 const openStructure=row=>{if(!row.structurePath&&!row.compound?.smiles&&row.status==='draft')setForm(newForm(row));else setPreview({row,kind:'structure'});};
 const detailAction=(label,icon,ready,onClick,disabled=false,title=label)=>h('button',{type:'button',className:'ib-nmr-detail-btn','data-ready':ready?'true':'false',disabled:disabled||busy,title,onClick},icon,h('span',null,label));
 const selectedRow=rows.find(row=>row.id===selectedId)||rows[0]||null;
 const selectedProgressEntries=selectedRow?progressEntriesForTask(progress.snapshot,selectedRow.id):[];
 const unassociatedProgress=unassociatedProgressEntries(progress.snapshot,rows.map(row=>row.id));
 const toolbarActions=h('span',{className:'ib-nmr-main-actions ib-md3'},
  h(MnovaDiagnosticButton,{mnova}),
  h('button',{type:'button',className:'ib-md3-btn ib-md3-btn-tonal',disabled:busy,onClick:()=>setOnboarding({help:true})},'新手指引'),
  h('button',{type:'button',className:'ib-md3-btn ib-md3-btn-filled','data-primary':'true','data-nmr-guide':'new',disabled:busy,onClick:()=>setForm(newForm())},'＋ 新建条目'));
 const detailNode=selectedRow?h('aside',{className:'ib-nmr-detail','aria-label':'核磁详情','data-nmr-guide':'detail'},
  h('div',{className:'ib-nmr-detail-head'},
   h('h2',null,'核磁详情'),
   h('div',{className:'ib-nmr-detail-head-right'},
    h('span',{className:'ib-nmr-status-chip','data-status':selectedRow.status},statusLabelOf(selectedRow)),
    h('button',{type:'button',className:'ib-nmr-head-folder-btn',disabled:busy,title:'打开条目文件夹','aria-label':'打开条目文件夹',onClick:()=>void openFolder(selectedRow)},miniIcon('folder')))),
  h('div',{className:'ib-nmr-detail-lead'},
   h('h3',null,selectedRow.compound?.name||selectedRow.title||selectedRow.name),
   h('div',{className:'ib-nmr-detail-meta'},
    selectedRow.compound?.formula?h('span',null,selectedRow.compound.formula):null,
    selectedRow.compound?.casNumber?h('span',null,'CAS '+selectedRow.compound.casNumber):null,
    selectedRow.nucleus?h('span',null,selectedRow.nucleus):null,
    selectedRow.deuteratedSolvent?h('span',null,selectedRow.deuteratedSolvent):null,
    h('time',{dateTime:entryDate(selectedRow)||undefined},entryDate(selectedRow)?'日期：'+entryDate(selectedRow):'日期未记录')),
   selectedRow.assessment?.summary?h('p',{className:'ib-nmr-detail-summary'},selectedRow.assessment.summary):null,
   selectedRow.error?h('div',{className:'ib-error',role:'alert'},selectedRow.error):null,
   selectedRow.simulationJob?.status==='failed'?h('div',{className:'ib-error',role:'alert'},'模拟失败：'+selectedRow.simulationJob.error):null,
   selectedRow.simulationJob?.status==='cancelled'?h('p',{className:'ib-muted'},'模拟谱已取消，可在下方进度中重试'):null,
   selectedRow.simulationJob?.status==='completed'&&(selectedRow.simulationJob.assignmentSummary?.unresolved||selectedRow.simulationJob.assignmentSummary?.unmatched)?h('p',{className:'ib-muted'},`模拟谱部分标注：${selectedRow.simulationJob.assignmentSummary.assigned} 处已标，${selectedRow.simulationJob.assignmentSummary.unresolved} 个峰及 ${selectedRow.simulationJob.assignmentSummary.unmatched} 个环境待确认`):null),
  h(NmrProgressTray,{entries:selectedProgressEntries.length?selectedProgressEntries:unassociatedProgress,variant:'detail',title:'任务进度',error:progress.error,local:busy&&busyLabel?{title:busyLabel,subtitle:'面板操作',stage:'执行中'}:undefined,onCancel:cancelProgress,onRetry:retryProgress,onOpenConversation,busy}),
  ['draft','failed','queued','running'].includes(selectedRow.status)?h('button',{type:'button',className:'ib-nmr-analysis ib-nmr-detail-primary','data-active':['queued','running'].includes(selectedRow.status)?'true':'false',disabled:busy||(!['queued','running'].includes(selectedRow.status)&&!mnova.canUseMnova),
   title:['queued','running'].includes(selectedRow.status)?'单击终止分析':mnova.canUseMnova?'开始分析':'未检测到 Mnova，无法开始分析',
   onClick:()=>void run(async()=>{
    if(['queued','running'].includes(selectedRow.status)){await cancelNmrProgress(projectId,{kind:'nmr-task',refs:{taskId:selectedRow.id}},selectedRow.attempt);await refresh();await progress.refresh();}
    else if(!selectedRow.inputPath||!selectedRow.structurePath&&!selectedRow.compound?.smiles)setForm(newForm(selectedRow));
    else await start(selectedRow);
   },['queued','running'].includes(selectedRow.status)?'停止核磁分析':'启动核磁分析')},['queued','running'].includes(selectedRow.status)?h(SpinSvg,null):null,['queued','running'].includes(selectedRow.status)?(stageFor(selectedRow.id)||'正在分析（点击停止）'):'开始核磁分析'):null,
  h('div',{className:'ib-nmr-detail-section'},
   h('div',{className:'ib-nmr-detail-section-head'},
    h('b',null,'结构预览'),
    h('button',{type:'button',className:'ib-nmr-mini-link',onClick:()=>openStructure(selectedRow)},(!selectedRow.structurePath&&!selectedRow.compound?.smiles&&selectedRow.status==='draft')?'补充结构':'放大查看')),
   h('div',{className:'ib-nmr-detail-card',onClick:()=>openStructure(selectedRow)},h(NmrStructure,{row:selectedRow,projectId,call}))),
  h('div',{className:'ib-nmr-detail-section'},
   h('div',{className:'ib-nmr-detail-section-head'},
    h('b',null,'标峰谱图预览'),
    selectedRow.artifacts?.spectrum?h('button',{type:'button',className:'ib-nmr-mini-link',onClick:()=>setPreview({row:selectedRow,kind:'spectrum'})},'放大查看'):null),
   h(NmrSpectrumPreview,{row:selectedRow,projectId})),
  h('div',{className:'ib-nmr-detail-section','data-nmr-guide':'actions'},
   h('div',{className:'ib-nmr-detail-section-head'},h('b',null,'操作')),
   h('div',{className:'ib-nmr-detail-actions'},
    detailAction(['queued','running'].includes(selectedRow.simulationJob?.status)?'模拟中…':'模拟谱 · Mnova',['queued','running'].includes(selectedRow.simulationJob?.status)?h(SpinSvg,null):miniIcon('simulation'),!!selectedRow.simulationArtifact,()=>selectedRow.simulationArtifact?void openMnova(selectedRow,'simulation'):setSimulation(selectedRow),(!selectedRow.structurePath&&!selectedRow.compound?.smiles)||['queued','running'].includes(selectedRow.simulationJob?.status)||(!!selectedRow.simulationArtifact&&!mnova.canUseMnova)),
    detailAction('输入结构式',miniIcon('structure'),!!selectedRow.structurePath||!!selectedRow.compound?.smiles,()=>openStructure(selectedRow)),
    detailAction('原始核磁 · Mnova',miniIcon('raw'),!!selectedRow.inputPath||!!selectedRow.fidPath,()=>selectedRow.inputPath||selectedRow.fidPath?void openMnova(selectedRow,'raw'):setForm(newForm(selectedRow)),(!!selectedRow.inputPath||!!selectedRow.fidPath)&&!mnova.canUseMnova),
    detailAction('标峰文件 · Mnova',miniIcon('spectrum'),!!selectedRow.artifacts?.spectrum,()=>void openMnova(selectedRow,'spectrum'),!selectedRow.artifacts?.spectrum||!mnova.canUseMnova),
    detailAction('标峰报告预览',h(ReadingNoteSvg,null),!!selectedRow.artifacts?.report,()=>setPreview({row:selectedRow,kind:'report'}),!selectedRow.artifacts?.report),
    detailAction('期刊格式文本',miniIcon('journal'),!!selectedRow.journalData?.peaks?.length,()=>setJournal({mode:'entry',row:selectedRow}),!selectedRow.journalData?.peaks?.length,selectedRow.journalData?.peaks?.length?'复制/预览该条目的期刊格式核磁文本':'尚未登记峰表；完成分析时由科研助手从 Mnova 登记')
   ))
 ):null;
 return h('section',{className:'ib-nmr-panel ib-md3 ib-literature-drop','data-dragging':dragging?'true':undefined,'aria-label':'核磁解析，支持拖入核磁数据与结构文件',
  onDragEnter:event=>{if(dataDrag(event)){event.preventDefault();event.stopPropagation();dragDepth.current++;setDragging(true);}},
  onDragOver:event=>{if(dataDrag(event)){event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='copy';}},
  onDragLeave:event=>{if(dataDrag(event)){event.preventDefault();event.stopPropagation();if(--dragDepth.current<=0){dragDepth.current=0;setDragging(false);}}},
  onDrop:event=>{if(!dataDrag(event))return;event.preventDefault();event.stopPropagation();dragDepth.current=0;setDragging(false);const target=tasks.find(row=>row.id===event.target.closest?.('[data-nmr-id]')?.dataset.nmrId&&row.status==='draft');const files=nmrDropFiles(event.dataTransfer);void ingest(files,target);}
 },headerTarget?createPortal(toolbarActions,headerTarget):h('div',{className:'ib-group-head'},h('h3',null,'核磁解析'),toolbarActions,h('span',{className:'ib-group-count'},`${rows.length} 条`)),
 simulation?h(NmrSimulationSettings,{key:simulation.id,row:simulation,onClose:()=>setSimulation(false),onGenerate:parameters=>void startSimulation(simulation,parameters)}):null,
 deleteRow?h(NmrDeleteDialog,{row:deleteRow,mode:deleteMode,busy,error,onCancel:()=>{setDeleteRow(null);setError('');},onDelete:confirmRemove}):null,
 error?h('div',{className:'ib-error',role:'alert'},error):null,notice?h('p',{className:'ib-muted',role:'status'},notice):null,
 dragging?h('div',{className:'ib-literature-drop-label',role:'status'},'松开以选择核磁输入文件'):null,
 h('div',{className:'ib-nmr-workbench','data-has-detail':detailNode?'true':'false'},
  h('div',{className:'ib-nmr-catalog','data-nmr-guide':'catalog'},
   rows.length?h('div',{className:'ib-nmr-list',role:'listbox','aria-label':'核磁条目列表'},rows.map(row=>{
    const selected=selectedRow?.id===row.id;
    const attention=nmrAttentionFor(progress.snapshot,row);
    const activeEntries=progressEntriesForTask(progress.snapshot,row.id).filter(entry=>entry.state==='running'||entry.state==='queued');
    return h('article',{key:row.id,className:'ib-nmr-entry'+(selected?' ib-nmr-entry-selected':''),'data-nmr-id':row.id,'data-status':row.status,'data-selected':selected?'true':undefined,'data-attention':attention?.tone,role:'option','aria-selected':selected,tabIndex:0,title:row.status==='draft'?'单击查看详情，双击编辑输入':'单击查看核磁详情',
     onClick:()=>setSelectedId(row.id),
     onDoubleClick:event=>{if(!event.target.closest('button')&&row.status==='draft')setForm(newForm(row));},
     onKeyDown:event=>{if(event.target===event.currentTarget&&event.key==='Enter'){if(row.status==='draft')setForm(newForm(row));else setSelectedId(row.id);}},
     onContextMenu:event=>{event.preventDefault();setSelectedId(row.id);setMenu({x:event.clientX,y:event.clientY,reportIds:[row.id]});}
    },
     attention?h('span',{className:'ib-nmr-attention-badge','data-tone':attention.tone,title:attention.title,'aria-label':attention.title},'!'):null,
     h(NmrStructure,{row,projectId,call}),
     h('div',{className:'ib-nmr-identity'},
      h('div',{className:'ib-nmr-identity-head'},
       h('b',null,row.compound?.name||row.title||row.name),
       h('span',{className:'ib-nmr-status-chip','data-status':row.status},statusLabelOf(row))),
      h('div',{className:'ib-nmr-identity-meta'},
       row.compound?.formula?h('span',null,row.compound.formula):null,
       row.compound?.casNumber?h('span',null,'CAS '+row.compound.casNumber):null,
       h('time',{className:'ib-nmr-date',dateTime:entryDate(row)||undefined},entryDate(row)?'日期：'+entryDate(row):'日期未记录')),
      activeEntries.length?h('div',{className:'ib-nmr-inline-progress'},h(SpinSvg,null),h('span',null,activeEntries[0].stage?.label||'正在处理…')):null));
   })):h('div',{className:'ib-lit-empty'},loading?'正在读取核磁条目…':'点击右上角「＋ 新建条目」，选择核磁原始数据和分子结构式。')),
  detailNode),
 form?createPortal(h('div',{className:'ib-overlay ib-nmr-modal-backdrop ib-md3'},h('section',{className:'ib-nmr-form',role:'dialog','aria-modal':true,'aria-label':'核磁条目输入',onDragOver:event=>{if(dataDrag(event)){event.preventDefault();event.stopPropagation();}},onDrop:event=>{if(dataDrag(event)){event.preventDefault();event.stopPropagation();void ingest(nmrDropFiles(event.dataTransfer),form);}}},
 h('h3',null,form.existing?'补全核磁输入':'新建核磁条目'),
 h('div',{className:'ib-nmr-input-zones'},
  h(NmrInputZone,{kind:'data',name:selectedName(form.dataFile,form.inputPath),busy,onFiles:files=>void ingest(files,form,'data')}),
  h(NmrInputZone,{kind:'structure',name:selectedName(form.structureFile,form.structurePath),drawn:!!form.smiles.trim(),busy,onFiles:files=>void ingest(files,form,'structure'),onDraw:()=>setDrawing(true)})),
 h('div',{className:'ib-form-grid'},field('compoundName','化合物名称（可选）'),field('nucleus','谱核')),
 h('details',{className:'ib-nmr-more-inputs'},h('summary',null,'更多信息'),h('div',{className:'ib-form-grid'},field('formula','分子式（可选）'),field('casNumber','CAS 号（若有）'),field('deuteratedSolvent','氘代溶剂'),field('smiles','结构 SMILES')),h('label',{className:'ib-field'},'分析要求',h('textarea',{value:form.instructions,disabled:busy,onChange:event=>setForm(old=>({...old,instructions:event.target.value}))}))),
 error?h('div',{className:'ib-error',role:'alert'},error):null,
 h('div',{className:'ib-form-foot'},h('span',{className:'ib-nmr-input-progress',role:'status'},`已选择 ${Number(dataReady)+Number(structureReady)} / 2 项（结构必选）`),h('button',{className:'ib-md3-btn ib-md3-btn-text',type:'button',disabled:busy,onClick:()=>{setForm(null);setError('');}},'取消'),h('button',{className:'ib-md3-btn ib-md3-btn-filled',type:'button',disabled:busy||!structureReady,onClick:()=>void saveForm()},busy?'正在创建…':form.existing?'保存输入':'新建条目')))),document.body):null,
 drawing&&form?createPortal(h('div',{className:'ib-overlay ib-nmr-drawing'},h(KetcherEditorModal,{entry:{name:form.compoundName||form.title||'目标结构',smiles:form.smiles},onSave:smiles=>{if(!smiles?.trim()){setError('请先绘制分子结构');return;}setForm(old=>({...old,smiles,structurePath:'',structureFile:null}));setDrawing(false);setError('');},onCancel:()=>setDrawing(false)})),document.body):null,
 preview?createPortal(h('div',{className:'ib-overlay ib-nmr-modal-backdrop ib-md3',onClick:event=>{if(event.target===event.currentTarget)setPreview(null);}},h('section',{className:'ib-nmr-preview',role:'dialog','aria-modal':true,'aria-label':preview.kind==='structure'?'输入结构式预览':preview.kind==='spectrum'?'标峰谱图预览':'标峰报告预览'},h('header',null,h('b',null,preview.row.compound?.name||preview.row.title),h('button',{type:'button',className:'ib-md3-btn ib-md3-btn-text',onClick:()=>setPreview(null)},'关闭')),preview.kind==='structure'?h(NmrStructure,{row:preview.row,projectId,call,large:true}):preview.kind==='spectrum'?h(NmrSpectrumPreview,{row:preview.row,projectId,large:true}):h('iframe',{title:'核磁标峰报告',src:artifactUrl(projectId,preview.row,'report')+'&preview=1&v='+encodeURIComponent(preview.row.updatedAt||'current')}))),document.body):null,
 journal?createPortal(h(NmrJournalDialog,{key:`journal-${journal.mode}-${journal.row?.id||'all'}`,mode:journal.mode,row:journal.row,rows,onClose:()=>setJournal(null),notify:setNotice}),document.body):null,
 assistant?createPortal(h(NmrAssistantDialog,{key:`assistant-${assistant.id}`,projectId,row:assistant,onSubmitTask,onOpenConversation,onClose:()=>setAssistant(null),notify:setNotice}),document.body):null,
 active&&onboarding?createPortal(h(NmrOnboarding,{projectId,mnova,help:onboarding.help,onClose:closeOnboarding}),document.body):null,
 menu?(()=>{
  const row=rows.find(item=>item.id===menu.reportIds?.[0]);
  const sessionId=row?.sessionId||row?.conversationSessionId;
  const gate=row?assistantGate(row,{onSubmitTask,onOpenConversation}):{enabled:false};
  const extraItems=[
   sessionId&&onOpenConversation?{label:'打开条目对话',onSelect:()=>void Promise.resolve(onOpenConversation(sessionId)).catch(reason=>setError(reason?.message||String(reason)))}:null,
   row&&gate.enabled?{label:'异常峰位问科研助手',onSelect:()=>setAssistant(row)}:null
  ].filter(Boolean);
  return h(ReadingContextMenu,{menu,onClose:closeMenu,onDelete:ids=>remove(ids,'all'),onDeleteOutputs:ids=>remove(ids,'outputs'),extraItems,label:'核磁条目操作'});
 })():null
 );
}
