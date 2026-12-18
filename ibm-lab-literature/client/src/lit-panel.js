import { ReadingNoteSvg, OverviewSvg, TranslateSvg, PresentationSvg } from "./reading-action-icons.js";
import { EntryConversationButton, readingConversationId } from "./entry-conversation.js";
import { ReadingLinkUpload } from "./reading-link-upload.js";
import { ReadingContextMenu } from "./reading-context-menu.js";
import { useReadingInteractions } from "./reading-interactions.js";
/**
 * 文献页面板（子插件自有实现）。
 *
 * 由母包 components-project.js 抽出：文献列表 / 检索记录 / 精读条目 / 捕获状态。
 * 只依赖 dsh-lab-agent/client-sdk 提供的宿主能力，以及公开导出的纯规则函数。
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { linkIntakePrompt } from './reading-link-upload.js';
import { SearchTasksPanel } from './search-tasks-panel.js';
import { JournalCover } from './journal-cover.js';
import { SEARCH_DRAG_TYPE } from './reading-interactions.js';
import { ReviewPanel, ReviewTabCount } from './review/review-panel.js';
import { TaskProgressList, useTaskProgress, taskProgressCss } from './progress/task-progress.js';
import { literatureAttentionFor, literatureTasksFor, unassociatedTasksFor } from './progress/literature-attention.js';
import { LitOnboardingGuide } from './lit-onboarding-guide.js';
import { markLitOnboardingStageDone, shouldAutoStartLitStage } from './lit-onboarding-state.js';
import {
	h, useProjectViewValue, useProjectViewScroll, fileToBase64, SpinSvg, BookSvg, SiSvg, TemplateLibrary,
	saveRis, downloadVerifiedBinary, downloadOfficeArtifact, openOfficeArtifact, openPdfPreview,
	openExternalUrl, openInEdgeViaShell,
	openReader,
	revealSavedPathViaDesktop, when, statusOf
} from "dsh-lab-agent/client-sdk";
import { translationPrompt } from "./translation-prompt.js";
import { publicationCitation, usableShortCitation } from "../../lib/literature/citation.js";

const bridgeFailureNotice = bridge => {
 const reason = bridge?.installError || bridge?.reason || "";
 if (reason === "unsupported-platform") return "浏览器捕获仅支持 Windows";
 return reason ? `浏览器捕获自动注册失败：${reason}；请检查安全软件是否拦截注册表写入` : "浏览器捕获未能自动启用，请重启应用后重试";
};

function NonPaperNotice({notice,onDismiss}) {
 useEffect(()=>{const timer=setTimeout(()=>onDismiss(notice.id),3000);return()=>clearTimeout(timer);},[notice.id,onDismiss]);
 return h('div',{className:'ib-non-paper-notice',role:'alert'},h('b',null,'该文件不是论文或补充材料'),h('div',null,notice.name),notice.reason?h('small',null,notice.reason):null);
}

// 精读条目的文件与产物操作保持可见；删除通过右键菜单提供。

// WebVPN 会话状态 → 捕获提示文案/色调。桌面壳按 `WebVpnSessionState`
// （kebab-case）返回 state；这里把「加载出版社页 / 等待下载 / 归档中」映射成
// 用户能看懂的过程提示，避免一直停在「已布防」这种没有阶段感的文案。
const formatCaptureBytes = (bytes) => {
	if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
	if (bytes < 1024) return `${Math.round(bytes)} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export function bundleIndex(bundles = []) {
			const index = {};
			for (const bundle of bundles) index[bundle.id] = bundle.title;
			return index;
		}
export function bundleRecordIndex(bundles = []) {
			const index = {};
			for (const bundle of bundles) index[bundle.id] = bundle;
			return index;
		}

function JournalMetricTiles({ journal, call }) {
	const storageKey = journal ? `ib-lit-journal-metrics:${journal}` : '';
	const readStored = () => {
		if (!storageKey) return undefined;
		try {
			const raw = localStorage.getItem(storageKey);
			if (!raw) return undefined;
			const value = JSON.parse(raw);
			return value && Number(value.impactFactor) > 0 ? value : undefined;
		} catch { return undefined; }
	};
	const [data, setData] = useState(readStored);
	const [loading, setLoading] = useState(false);
	const load = useCallback(async (force = false) => {
		if (!journal) { setData(null); return; }
		const stored = readStored();
		if (stored && !force) { setData(stored); return; }
		setLoading(true);
		try {
			const value = await call('tasks_journal_metrics', { request: { journal } });
			const next = value ?? null;
			setData(next);
			if (next?.impactFactor && storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
		} catch { setData((old) => old ?? null); }
		finally { setLoading(false); }
	}, [journal, call, storageKey]);
	useEffect(() => {
		const stored = readStored();
		if (stored) { setData(stored); if (stored.top == null) void load(true); return; }
		setData(undefined);
		void load();
	}, [journal]);
	const missing = !data || Number(data.impactFactor) <= 0 || data.top == null;
	const box = (label, value, tone) => h('div', { className: 'ib-lit-metric-box', 'data-tone': tone }, h('span', null, label), h('b', null, value));
	return h('div', {
		className: 'ib-lit-metrics',
		'data-missing': missing ? 'true' : undefined,
		title: missing ? '点击获取期刊指标' : undefined,
		onClick: (event) => { event.stopPropagation(); if (missing && !loading) void load(true); }
	},
		box('影响因子', data === undefined ? '…' : data ? data.impactFactor : '—', 'if'),
		box('中科院分区', data === undefined ? '…' : data?.casTier ? data.casTier + '区' : '待核实', 'cas'),
		box('TOP期刊', data === undefined ? '…' : data?.top === true ? '是' : data?.top === false ? '否' : '待核实', 'top'));
}
function DatabaseRow({ id, name, value, status, cloudAuthorized = false, call, projectId, onChange, onSaved, onMessage, keyless = false }) {
	const usingCloud = cloudAuthorized && !String(value || '').trim();
	return h('div', { className: 'ib-db-db' },
		h('div', { className: 'ib-db-name' },
			h('span', { className: 'ib-db-dot', 'data-ok': status ? (status.ok ? 'true' : 'false') : 'pending' }),
			h('b', null, name),
			usingCloud ? h('span', { className: 'ib-db-cloud-pill' }, '实验室已授权') : null),
		h('div', { className: 'ib-db-keyline' },
			h('input', {
				className: 'ib-db-input',
				type: 'text',
				value: keyless ? '' : (value || ''),
				placeholder: keyless ? '无需 Key' : usingCloud ? '已由实验室自动授权（留空即使用，可输入个人 Key 覆盖）' : 'API Key（可留空）',
				disabled: keyless,
				onChange: keyless ? undefined : onChange
			}),
			keyless ? null : h('button', { type: 'button', className: 'ib-lit-link-submit', onClick: async () => {
				try {
					await call('search_tasks_save_database_key', { request: { projectId, database: id, apiKey: value || '' } });
					await onSaved();
					onMessage(`${name} 已保存`);
				} catch (error) { onMessage(error.message); }
			} }, '保存')));
}
const BATCH_HINT_CSS = `.ib-capture-failures{margin-top:4px;display:flex;flex-direction:column;gap:2px;font-size:11px;color:var(--ib-danger,#a33);word-break:break-word}
.ib-capture-failure{line-height:1.4}
.ib-capture-recent{margin-top:4px;font-size:11px;opacity:.8;word-break:break-word}
.ib-db-cloud{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;margin-bottom:8px;border-radius:8px;border:1px solid var(--ib-line,#d8dee6);background:var(--ib-surface-alt,rgba(15,23,42,.03));font-size:12px}
.ib-db-cloud[data-matched="true"]{border-color:rgba(16,185,129,.35);background:rgba(16,185,129,.08)}
.ib-db-cloud-pill{margin-left:6px;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:500;background:rgba(16,185,129,.14);color:#047857}
.ib-db-modal-overlay{position:fixed !important;inset:0 !important;z-index:9200 !important;display:flex !important;align-items:center !important;justify-content:center !important;padding:48px 16px 16px !important;box-sizing:border-box;background:rgba(15,23,42,.38);-webkit-app-region:no-drag}
.ib-db-dialog{width:min(540px,calc(100vw - 32px)) !important;max-height:calc(100vh - 64px) !important;display:flex !important;flex-direction:column !important;overflow:hidden !important;box-sizing:border-box;-webkit-app-region:no-drag}
.ib-db-dialog .ib-lit-link-head{flex-shrink:0;display:flex;align-items:flex-start;gap:10px}
.ib-db-dialog .ib-lit-link-head-copy{flex:1 1 auto;min-width:0}
.ib-db-dialog .ib-lit-link-close{flex:0 0 auto;min-width:32px;min-height:32px;cursor:pointer;-webkit-app-region:no-drag}
.ib-db-dialog .ib-db-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding-top:10px;padding-bottom:12px}
.ib-db-dialog .ib-db-db{margin-bottom:8px}
.ib-db-dialog .ib-db-keyline{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ib-db-dialog .ib-db-input{flex:1 1 200px;min-width:0}
.ib-db-dialog .ib-db-actions{position:sticky;bottom:0;padding-top:8px;background:var(--ib-bg,#fff);border-top:1px solid var(--ib-hair,rgba(15,23,42,.08));margin-top:8px}
.ib-lit-toolbar{flex-wrap:wrap;max-width:100%}
.ib-lit-workbench{min-width:0;max-width:100%;overflow-x:hidden}
.ib-lit-templates-dialog{width:min(1020px,calc(100vw - 32px)) !important;height:min(760px,calc(100vh - 64px)) !important;max-height:calc(100vh - 64px) !important;display:flex;flex-direction:column;background:var(--ib-bg,#fff);border:1px solid var(--ib-line,#d8dee6);border-radius:14px;overflow:hidden;box-sizing:border-box;-webkit-app-region:no-drag}`;
export function LitPanel({ projectId, searches, reports, bundles, presentations, call, notify, onRequestArtifact, onOpenConversation, onChanged, headerTarget = null, onHideChat = null, onShowChat = null, onStartSearchChat = null, onStartReviewChat = null, sessionList, searchRevision, active = true }) {
			const titleByBundle = bundleIndex(bundles);
			const bundleById = bundleRecordIndex(bundles);
			const presentationByReport = {};
			for (const item of (presentations || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
				if (!(item.reportId in presentationByReport)) presentationByReport[item.reportId] = item;
			}
			useEffect(()=>{const style=document.createElement('style');style.setAttribute('data-ib-task-progress','');style.textContent=taskProgressCss+BATCH_HINT_CSS;document.head.append(style);return()=>style.remove();},[]);
			const { tasks: progressTasks, now: progressNow, refresh: refreshProgress } = useTaskProgress({ projectId, call, active });
			const [busy, setBusy] = useState({});
			const [overview, setOverview] = useState({});
			const [litGuideStage, setLitGuideStage] = useState(null);
			const [expandedSearch, setExpandedSearch] = useProjectViewValue(projectId, 'expanded-search', '');
			const [folders,setFolders]=useState([]),[selectedFolder,setSelectedFolder]=useProjectViewValue(projectId,'reading-folder','all'),[importingRis,setImportingRis]=useState(false);
			const [foldersLoaded,setFoldersLoaded]=useState(false);
			const literatureRoot=useRef(null);
            const [entryMenu,setEntryMenu]=useState(null);
            const closeEntryMenu=useCallback(()=>setEntryMenu(null),[]);
            useEffect(()=>setEntryMenu(null),[projectId,selectedFolder]);
            useEffect(()=>{setEntryMenu(menu=>menu&&menu.reportIds.some(id=>!reports.some(report=>report.id===id))?null:menu);},[reports]);
			useProjectViewScroll(literatureRoot,projectId,selectedFolder,foldersLoaded);
			const risPicker=useRef(null),risDragDepth=useRef(0);
			const [risDragging,setRisDragging]=useState(false);
			const pdfPicker=useRef(null),attachPicker=useRef(null),dragDepth=useRef(0);
			const [attachTarget,setAttachTarget]=useState(null);
			const [attaching,setAttaching]=useState(false);
			// 批量获取：{ taskIds, total, completed }，由扩展按队列逐篇捕获。
			const [batchHint,setBatchHint]=useState(null);
			const [pdfUploads,setPdfUploads]=useState([]),[pdfDragging,setPdfDragging]=useState(false);
			const [rejectionNotices,setRejectionNotices]=useState([]);
			const seenRejections=useRef(new Set(bundles.filter(row=>row.pdfIntake?.status==='rejected').map(row=>row.id+':'+row.pdfIntake.updatedAt)));
			const dismissRejection=useCallback(id=>setRejectionNotices(previous=>previous.filter(row=>row.id!==id)),[]);
			const showRejection=useCallback(bundle=>{
				seenRejections.current.add(bundle.id+':'+bundle.pdfIntake.updatedAt);
				setRejectionNotices(previous=>[...previous,{id:crypto.randomUUID(),name:bundle.pdfIntake.originalFileName,reason:bundle.pdfIntake.error}]);
			},[]);
			useEffect(()=>{
				for(const bundle of bundles)if(bundle.pdfIntake?.status==='rejected'&&!seenRejections.current.has(bundle.id+':'+bundle.pdfIntake.updatedAt))showRejection(bundle);
			},[bundles,showRejection]);
			const [locateRequest,setLocateRequest]=useState(null);
			const canLocate=!!locateRequest&&reports.some(report=>report.bundleId===locateRequest.bundleId);
			useEffect(()=>{
				if(!locateRequest||!canLocate)return undefined;
				let timer,node;
				const frame=requestAnimationFrame(()=>{
					node=Array.from(literatureRoot.current?.querySelectorAll('[data-bundle-id]')??[]).find(row=>row.dataset.bundleId===locateRequest.bundleId);
					if(!node)return;
					node.scrollIntoView({block:'center',behavior:'smooth'});
					node.removeAttribute('data-located');void node.offsetWidth;node.setAttribute('data-located','true');
					timer=setTimeout(()=>node.removeAttribute('data-located'),2600);
				});
				return()=>{cancelAnimationFrame(frame);clearTimeout(timer);node?.removeAttribute('data-located');};
			},[locateRequest,canLocate,selectedFolder]);
			const uploadPdfs=async files=>{
				const incoming=Array.from(files??[]),valid=incoming.filter(file=>/\.(pdf|docx)$/i.test(file.name));
				if(valid.length!==incoming.length)notify('仅支持 PDF、DOCX 文献，其他文件已跳过');
				const queued=valid.map(file=>({id:crypto.randomUUID(),file}));
				setPdfUploads(previous=>[...previous,...queued.map(({id,file})=>({id,name:file.name}))]);
				const batchId=crypto.randomUUID();
				let batchIndex=0;
				for(const {id,file} of queued){let uploadId;try{
					const folderId=!['all','unfiled'].includes(selectedFolder)?selectedFolder:undefined;
					const batch={id:batchId,total:queued.length,index:batchIndex++};
					// 分块上传：整份文件不再进单个 base64 请求，也不设大小上限。
					const begin=await call('tasks_reading_pdf_upload_begin',{request:{projectId,name:file.name,batch}});
					uploadId=begin.uploadId;
					const chunkBytes=Math.max(1024*1024,Number(begin.chunkBytes)||4*1024*1024);
					for(let offset=0,index=0;offset<file.size;offset+=chunkBytes,index+=1){
						const slice=file.slice(offset,Math.min(file.size,offset+chunkBytes));
						await call('tasks_reading_pdf_upload_chunk',{request:{projectId,uploadId,index,base64:await fileToBase64(slice)}});
					}
					const result=await call('tasks_reading_pdf_upload_finish',{request:{projectId,uploadId,folderId}});
					uploadId=null;
					if(result.rejected){showRejection(result.bundle);await onChanged?.();continue;}
					setPdfUploads(previous=>previous.map(row=>row.id===id?{...row,bundleId:result.bundle.id}:row));
					await onChanged?.();
					if(result.reused){setSelectedFolder('all');setLocateRequest({bundleId:result.bundle.id,nonce:crypto.randomUUID()});notify('该文件已登记，已定位到原条目');}
				}catch(error){if(uploadId)await call('tasks_reading_pdf_upload_abort',{request:{projectId,uploadId}}).catch(()=>{});notify(file.name+'：'+error.message);}finally{setPdfUploads(previous=>previous.filter(row=>row.id!==id));}}
				if(pdfPicker.current)pdfPicker.current.value='';
			};
			const retryIntake=async target=>{
				const bundleId=typeof target==='string'?target:target?.bundleId;
				if(!bundleId)return;
				try{
					await call('tasks_reading_pdf_retry',{request:{projectId,bundleId}});
					await onChanged?.();
				}catch(error){notify(error.message);}
			};
			// 详情里的「上传」= 本地选择文件：正文走同一个入库/合并链路，
			// SI 直接归档到当前条目（已有 SI 时确认后备份替换）。
			const pickLocalFile=(event,bundle,kind)=>{event.stopPropagation();if(!bundle||attaching)return;setAttachTarget({bundleId:bundle.id,kind});requestAnimationFrame(()=>attachPicker.current?.click());};
			const attachLocalFile=async file=>{
				const target=attachTarget;
				setAttachTarget(null);
				if(attachPicker.current)attachPicker.current.value='';
				if(!file||!target)return;
				setAttaching(true);
				try{
					if(target.kind==='pdf'){
						if(!/\.pdf$/i.test(file.name))throw Error('正文请选择 PDF 文件');
						await uploadPdfs([file]);
					}else{
						if(!/\.(pdf|docx)$/i.test(file.name))throw Error('补充材料请选择 PDF 或 DOCX 文件');
						const base64=await fileToBase64(file);
						const request={projectId,bundleId:target.bundleId,name:file.name,base64,replace:false};
						try{await call('tasks_reading_si_upload',{request});}
						catch(error){
							if(!/已有 SI/.test(String(error?.message))||!window.confirm('该条目已有补充材料，仍要替换吗？（旧文件会保留备份）'))throw error;
							await call('tasks_reading_si_upload',{request:{...request,replace:true}});
						}
						await onChanged?.();
						notify('补充材料已归档到当前条目');
					}
				}catch(error){notify(error.message);}
				finally{setAttaching(false);}
			};
			const startBatchCapture=async bundleIds=>{
				const unique=[...new Set((bundleIds??[]).filter(id=>id&&!bundleById[id]?.pdfPath))];
				if(!unique.length){notify('所选条目都已有正文，无需获取');return;}
				try{
					const result=await call('manual_capture_browser_batch',{request:{projectId,bundleIds:unique}});
					if(result?.needsBridge){notify(bridgeFailureNotice(result.bridge));return;}
					if(!result?.ok){notify(result?.error||'批量获取正文失败');return;}
					const items=result.batch?.items??[],skipped=result.batch?.skipped??[],deferredCount=Number(result.batch?.deferredCount)||0,limit=Number(result.batch?.limit)||200;
					setBatchHint({taskIds:items.map(item=>item.taskId),total:items.length,completed:0,failed:[],recent:[]});
					window.open(result.handoffUrl,'_blank');
					notify(`已开始批量获取 ${items.length} 篇正文${skipped.length?`（跳过 ${skipped.length} 篇）`:''}${deferredCount>0?`；单次上限 ${limit} 篇，剩余 ${deferredCount} 篇可在完成后继续`:''}；可在浏览器扩展中查看队列`);
				}catch(error){notify(error.message);}
			};
			const batchCaptureReports=reportIds=>startBatchCapture((reportIds??[]).map(id=>reports.find(report=>report.id===id)?.bundleId));
			useEffect(()=>{
				const taskIds=batchHint?.taskIds;
				if(!taskIds?.length)return undefined;
				let disposed=false,timer;
				const terminalStatus=new Set(['completed','failed','expired','cancelled']);
				const terminalPhase=new Set(['completed','failed','expired','cancelled','error','heartbeat-lost','orphaned','window-closed','stalled','access-denied','not-found','page-error']);
				const poll=async()=>{
					try{
						const result=await call('manual_capture_list',{request:{projectId}});
						if(disposed)return;
						const rows=new Map((result?.tasks??[]).map(row=>[row.id,row]));
						const mine=taskIds.map(id=>rows.get(id)).filter(Boolean);
						const done=mine.filter(row=>terminalStatus.has(row.status)||terminalPhase.has(row.view?.phase)).length;
						const failed=mine.filter(row=>['failed','expired'].includes(row.status)||terminalPhase.has(row.view?.phase)&&!['completed','cancelled'].includes(row.view?.phase))
							.map(row=>({taskId:row.id,title:row.bundleTitle||row.fileName||row.id,reason:row.error||row.view?.message||'获取失败'})).slice(0,5);
						const recent=mine.filter(row=>row.status==='completed'||row.view?.phase==='completed')
							.map(row=>({taskId:row.id,title:row.bundleTitle||row.fileName||row.id})).slice(0,3);
						const expiries=mine.filter(row=>!terminalStatus.has(row.status)&&!terminalPhase.has(row.view?.phase)).map(row=>Date.parse(row.expiresAt)).filter(value=>Number.isFinite(value)&&value>Date.now());
						setBatchHint(current=>current&&current.taskIds===taskIds?{...current,completed:done,failed,recent,nextExpiresAt:expiries.length?new Date(Math.min(...expiries)).toISOString():undefined}:current);
						if(done>=taskIds.length){
							notify(`批量获取结束：${taskIds.length} 篇已处理`);
							void onChanged();
							timer=setTimeout(()=>setBatchHint(current=>current?.taskIds===taskIds?null:current),8000);
							return;
						}
					}catch{/* 临时查询失败继续等待 */}
					timer=setTimeout(()=>void poll(),3000);
				};
				void poll();
				return()=>{disposed=true;clearTimeout(timer);};
			},[batchHint?.taskIds,call,onChanged,projectId,notify]);
			const [hintNow,setHintNow]=useState(Date.now());
			useEffect(()=>{
				if(!batchHint?.nextExpiresAt)return undefined;
				const timer=setInterval(()=>setHintNow(Date.now()),1000);
				return()=>clearInterval(timer);
			},[batchHint?.nextExpiresAt]);
			const hintCountdown=(()=>{const expires=Date.parse(batchHint?.nextExpiresAt??'');if(!Number.isFinite(expires))return '';const left=expires-hintNow;if(left<=0)return '已过期';const seconds=Math.floor(left/1000);return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');})();
			const pdfDragEvent=event=>{if(!Array.from(event.dataTransfer.types??[]).includes('Files'))return false;event.preventDefault();event.stopPropagation();return true;};
			const [folderEditor,setFolderEditor]=useState(null);
			const [folderGroups,setFolderGroups]=useState([]),[openFolderGroups,setOpenFolderGroups]=useState([]);
			const loadFolders=useCallback(()=>call('tasks_reading_folders',{request:{projectId}}).then(result=>{setFolders(result.folders??[]);setFoldersLoaded(true);}).catch(error=>notify(error.message)),[call,projectId,notify]);
			useEffect(()=>{void loadFolders();},[projectId,reports,searchRevision,loadFolders]);
			// 综述→文件夹关联只存于 review store;分组为投影,插件停用时退化为平铺文件夹。
			const loadFolderGroups=useCallback(()=>call('review_grouping',{request:{projectId}}).then(result=>setFolderGroups(result?.groups||[])).catch(()=>setFolderGroups([])),[call,projectId]);
			useEffect(()=>{void loadFolderGroups();},[projectId,reports,searchRevision,loadFolderGroups]);
			const revealedFolder=useRef("");
			useEffect(()=>{if(!selectedFolder||revealedFolder.current===selectedFolder)return;const group=folderGroups.find(row=>(row.folderIds||[]).includes(selectedFolder));if(!group)return;revealedFolder.current=selectedFolder;setOpenFolderGroups(old=>old.includes(group.reviewId)?old:[...old,group.reviewId]);},[selectedFolder,folderGroups]);
			useEffect(()=>{if(foldersLoaded&&selectedFolder!=='all'&&selectedFolder!=='unfiled'&&!folders.some(folder=>folder.id===selectedFolder))setSelectedFolder('unfiled');},[foldersLoaded,folders,selectedFolder,setSelectedFolder]);
			const folderAction=async(action,request)=>{try{await call(action,{request:{projectId,...request}});await loadFolders();onChanged?.();return true;}catch(error){notify(error.message);return false;}};
			const createFolder=()=>setFolderEditor({name:''});
			const deleteFolder=async()=>{if(!folderMenu)return;const target=folderMenu;setFolderMenu(null);if(!window.confirm('删除分组「'+target.name+'」？其中的文献会移到「未分类」。'))return;if(await folderAction('tasks_reading_folder_delete',{id:target.id})&&selectedFolder===target.id)setSelectedFolder('unfiled');};
			const submitLink = async (event) => {
				event.preventDefault();
				if (linkBusy) return;
				setLinkBusy(true);
				setLinkError('');
				try {
					const prompt = linkIntakePrompt(projectId, linkUrl);
					await onRequestArtifact(prompt, true);
					setLinkOpen(false);
					setLinkUrl('');
					notify('已启动链接解析，校验并登记后条目会自动显示');
				} catch (reason) {
					setLinkError(reason?.message || '解析任务启动失败，请重试');
				} finally {
					setLinkBusy(false);
				}
			};
			const saveFolderEditor=async()=>{const clean=String(folderEditor?.name??'').trim();if(!clean){notify('请输入分组名称');return;}if(await folderAction('tasks_reading_folder_save',{name:clean})){setFolderEditor(null);notify('已创建分组：'+clean);}};
			const createFolderPrompt=async()=>{const name=window.prompt('新分组名称');const clean=String(name??'').trim();if(!clean)return;if(await folderAction('tasks_reading_folder_save',{name:clean}))notify('已创建分组：'+clean);};
			const importRisFiles=async files=>{const incoming=Array.from(files??[]),valid=incoming.filter(file=>/\.ris$/i.test(file.name));if(valid.length!==incoming.length)notify('检索记录区域仅支持 RIS 文件，其他文件已跳过');if(!valid.length)return;setImportingRis(true);try{for(const file of valid){try{if(file.size>2*1024*1024)throw Error('RIS 文件不能超过 2 MB');const result=await call('tasks_search_import_ris',{request:{projectId,fileName:file.name,base64:await fileToBase64(file)}});notify(`${result.reused?'已登记过此 RIS，复用原记录':'RIS 导入成功'}：${result.run.results.length} 篇，去重 ${result.duplicateCount} 条`);}catch(error){notify(file.name+'：'+error.message);}}await onChanged?.();}finally{setImportingRis(false);if(risPicker.current)risPicker.current.value='';}};
			const readingReports=reports.filter(report=>bundleById[report.bundleId]?.pdfIntake?.status!=='rejected');
			const filteredReports=readingReports.filter(report=>selectedFolder==='all'||(selectedFolder==='unfiled'?!report.folderId:report.folderId===selectedFolder));
			const pendingIntakeReports=filteredReports.filter(report=>['queued','running'].includes(bundleById[report.bundleId]?.pdfIntake?.status));
			const readyFilteredReports=filteredReports.filter(report=>!pendingIntakeReports.some(row=>row.id===report.id));
			const uploadingRows=pdfUploads.filter(row=>!row.bundleId||!reports.some(report=>report.bundleId===row.bundleId));
			// 批量入库：同一批次显示已完成/总数与单篇失败原因；全部成功后自动收起。
			const intakeBatch=(()=>{
				let latest=null;
				for(const bundle of bundles){const intake=bundle?.pdfIntake,batch=intake?.batch;if(!batch?.id)continue;const at=Date.parse(batch.at??intake.updatedAt??0)||0;if(!latest||at>latest.at)latest={id:batch.id,total:Number(batch.total)||0,at};}
				if(!latest)return null;
				const rows=[];
				// 包含被判定为非论文而删除精读条目的 bundle，失败原因才不会在批量进度里消失。
				for(const bundle of bundles){const intake=bundle?.pdfIntake;if(intake?.batch?.id!==latest.id)continue;rows.push({id:bundle.id,bundleId:bundle.id,name:intake.originalFileName||bundle.title||bundle.id,status:intake.status,error:intake.error});}
				const done=rows.filter(row=>row.status==='completed').length;
				const failed=rows.filter(row=>['failed','rejected'].includes(row.status));
				const active=rows.filter(row=>['queued','running'].includes(row.status)).length;
				if(!active&&(!failed.length||Date.now()-latest.at>2*60*60*1000))return null;
				return {id:latest.id,total:latest.total,done,failed,active};
			})();
			const readingInteraction=useReadingInteractions({projectId,reports:readingReports,visibleReports:filteredReports,bundles:bundleById,root:literatureRoot,call,notify,onChanged,onContextMenu:setEntryMenu,setFolder:setSelectedFolder,onLocate:report=>{if(report)setLocateRequest({bundleId:report.bundleId,nonce:crypto.randomUUID()});}});
			const folderGroupById=new Map();for(const group of folderGroups)for(const id of group.folderIds||[])if(!folderGroupById.has(id))folderGroupById.set(id,group);
			const folderCountOf=folder=>reports.filter(row=>folder.id==='all'||(folder.id==='unfiled'?!row.folderId:row.folderId===folder.id)).length;
			const folderChip=folder=>h('button',{key:folder.id,type:'button',className:'ib-lit-folder',...readingInteraction.folderProps(folder),'data-active':selectedFolder===folder.id?'true':undefined,onClick:()=>{readingInteraction.clear();setSelectedFolder(folder.id);},onContextMenu:(event)=>{if(folder.id==='all')return;event.preventDefault();event.stopPropagation();setFolderMenu({x:event.clientX,y:event.clientY,id:folder.id,name:folder.name});}},folder.name,h('span',null,folderCountOf(folder)));
			// 同一综述的精读文件夹合并为一个可展开合并文件夹;成员文件夹保留拖拽/右键/选中。
			const folderStripNodes=()=>{const nodes=[folderChip({id:'all',name:'全部'}),folderChip({id:'unfiled',name:'未分类'})];const seen=new Set();for(const folder of folders){const group=folderGroupById.get(folder.id);if(!group){nodes.push(folderChip(folder));continue;}if(seen.has(group.reviewId))continue;seen.add(group.reviewId);const members=folders.filter(row=>folderGroupById.get(row.id)?.reviewId===group.reviewId);const open=openFolderGroups.includes(group.reviewId);const total=members.reduce((sum,row)=>sum+folderCountOf(row),0);nodes.push(h('div',{key:'group-'+group.reviewId,className:'ib-lit-folder-group','data-open':open?'true':undefined},h('button',{type:'button',className:'ib-lit-folder ib-lit-folder-group-head','data-active':members.some(row=>row.id===selectedFolder)?'true':undefined,'aria-expanded':open,title:open?'收起该综述的精读文件夹':'展开该综述的精读文件夹',onClick:()=>setOpenFolderGroups(old=>old.includes(group.reviewId)?old.filter(id=>id!==group.reviewId):[...old,group.reviewId])},h('span',{className:'ib-lit-folder-group-caret','aria-hidden':'true'},open?'▾':'▸'),group.title||'未命名综述',h('span',null,total)),open?h('div',{className:'ib-lit-folder-group-items'},members.map(folderChip)):null));}return nodes;};
			const [machineReviews, setMachineReviews] = useState({});
			const [preview, setPreview] = useState(null); // { kind: "report" | "ppt", report, presentation? }
			const [litTab, setActiveLitTab] = useState('reading');
			const [detailLang, setDetailLang] = useState('zh');
			const [searchTaskCount, setSearchTaskCount] = useState(0);
			const [searchDropActive, setSearchDropActive] = useState(false);
			const searchDragStart = useRef(null);
			useEffect(() => {
				const reset = () => { searchDragStart.current = null; setSearchDropActive(false); };
				// 行内 dragstart 会 stopPropagation，必须用捕获阶段才能记录起点。
				const onStart = (event) => { searchDragStart.current = event.clientX; };
				window.addEventListener('dragstart', onStart, true);
				window.addEventListener('dragend', reset, true);
				window.addEventListener('drop', reset);
				return () => { window.removeEventListener('dragstart', onStart, true); window.removeEventListener('dragend', reset, true); window.removeEventListener('drop', reset); };
			}, []);
			const isSearchDrag = (event) => Array.from(event.dataTransfer?.types ?? []).includes(SEARCH_DRAG_TYPE);
			// 检索记录里误松手不应加入精读：只有把条目拖过结果列表中线进入左半区
			// 才生效；若起点本身在左半区，则需再明显左移一段，避免轻微抖动误加。
			const searchDropArmed = (event) => {
				if (!isSearchDrag(event)) return false;
				if (litTab !== 'search') return true;
				const list = event.currentTarget?.querySelector?.('.ib-st-main') ?? document.querySelector('.ib-st-main');
				const rect = list?.getBoundingClientRect?.();
				if (!rect || !rect.width) return true;
				const mid = rect.left + rect.width / 2;
				if (event.clientX >= mid) return false;
				const startX = searchDragStart.current;
				if (startX === null) return true;
				if (startX >= mid) return true;
				return startX - event.clientX >= rect.width * 0.1;
			};
			// 越过中线后即使拖出检索面板（侧栏、页头等）松手也要加入精读，
			// 在窗口层接管投放，避免离开面板后 drop 丢失。
			useEffect(() => {
				if (litTab !== 'search') return undefined;
				const onOver = (event) => {
					if (!isSearchDrag(event) || !searchDropArmed(event)) return;
					event.preventDefault();
					event.dataTransfer.dropEffect = 'copy';
					setSearchDropActive(true);
				};
				const onDrop = (event) => {
					if (!isSearchDrag(event) || !searchDropArmed(event)) return;
					event.preventDefault();
					event.stopPropagation();
					searchDragStart.current = null;
					dropSearchCandidates(event);
				};
				window.addEventListener('dragover', onOver, true);
				window.addEventListener('drop', onDrop, true);
				return () => { window.removeEventListener('dragover', onOver, true); window.removeEventListener('drop', onDrop, true); };
			}, [litTab]);
			const dropSearchCandidates = (event) => {
				if (!isSearchDrag(event)) return;
				event.preventDefault(); event.stopPropagation(); setSearchDropActive(false);
				let payload; try { payload = JSON.parse(event.dataTransfer.getData(SEARCH_DRAG_TYPE)); } catch { return; }
				if (payload.projectId !== projectId || !Array.isArray(payload.candidateIds) || !payload.candidateIds.length) return;
				void (async () => {
					try {
						const result = await call("search_tasks_add_to_reading", { request: { projectId, taskId: payload.taskId, candidateIds: payload.candidateIds } });
						notify(`已加入精读 ${result?.succeeded || 0} 篇${result?.failed ? `，失败 ${result.failed} 篇` : ""}`);
						setActiveLitTab('reading');
						await onChanged?.();
					} catch (error) { notify(error.message); }
				})();
			};
			useEffect(() => {
				if (!projectId) return undefined;
				void call("search_tasks_list", { request: { projectId } }).then((result) => setSearchTaskCount((result?.tasks || []).length)).catch(() => {});
				return undefined;
			}, [projectId, call]);
	const [databaseOpen, setDatabaseOpen] = useState(false);
			const [databaseKey, setDatabaseKey] = useState('');
	const [databaseWosKey, setDatabaseWosKey] = useState('');
	const [databaseWosBusy, setDatabaseWosBusy] = useState('');
	const [databaseWosMessage, setDatabaseWosMessage] = useState('');
	const [databaseKeys, setDatabaseKeys] = useState({});
	const [databaseCloud, setDatabaseCloud] = useState(null);
	const [databaseCloudAuthorized, setDatabaseCloudAuthorized] = useState([]);
	const [databaseAccessCode, setDatabaseAccessCode] = useState('');
	const [databaseSyncing, setDatabaseSyncing] = useState(false);
	const [databaseStatus, setDatabaseStatus] = useState({});
	const [databaseTesting, setDatabaseTesting] = useState(false);
			const [databaseBusy, setDatabaseBusy] = useState('');
			const [databaseMessage, setDatabaseMessage] = useState('');
			const [publicSources, setPublicSources] = useState([{id:'openalex',ok:true,message:'公开库 · 无需 Key'},{id:'crossref',ok:true,message:'公开库 · 无需 Key'},{id:'pubmed',ok:true,message:'公开库 · 无需 Key'},{id:'arxiv',ok:true,message:'公开库 · 无需 Key'}]);
			const [selectedReportId, setSelectedReportId] = useState(() => { try { return localStorage.getItem('ib-lit-selected:' + projectId) || ''; } catch { return ''; } });
			const [watchReading, setWatchReading] = useState(false);
			const [watchPpt, setWatchPpt] = useState(false);
			useEffect(() => { if (litTab === 'search') onShowChat?.(); }, [litTab]);
			useEffect(() => { try { if (selectedReportId) localStorage.setItem('ib-lit-selected:' + projectId, selectedReportId); else localStorage.removeItem('ib-lit-selected:' + projectId); } catch { /* ignore */ } }, [selectedReportId, projectId]);
			const [metricsByJournal, setMetricsByJournal] = useState({});
			const metricsRequested = useRef(new Set());
			const [folderMenu, setFolderMenu] = useState(null);
			const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
			const [linkOpen, setLinkOpen] = useState(false);
			const [linkUrl, setLinkUrl] = useState('');
			const [linkBusy, setLinkBusy] = useState(false);
			const [linkError, setLinkError] = useState('');
			useEffect(() => {
				if (!uploadMenuOpen) return undefined;
				const close = () => setUploadMenuOpen(false);
				document.addEventListener('mousedown', close);
				return () => document.removeEventListener('mousedown', close);
			}, [uploadMenuOpen]);
			useEffect(() => {
				if (!folderMenu) return undefined;
				const close = () => setFolderMenu(null);
				document.addEventListener('mousedown', close);
				return () => document.removeEventListener('mousedown', close);
			}, [folderMenu]);
			const [templatesOpen, setTemplatesOpen] = useState(false);
			const [noteTemplates,setNoteTemplates]=useState([]);
			const [noteTemplateId,setNoteTemplateId]=useProjectViewValue(projectId,'reading-template','');
			useEffect(()=>{let alive=true;void call('note_templates_list',{request:{kind:'note'}}).then(result=>{if(alive)setNoteTemplates(result.templates??[]);}).catch(()=>{});return()=>{alive=false;};},[call]);
			useEffect(() => {
				if (!databaseOpen && !linkOpen && !templatesOpen) return undefined;
				const onKey = (event) => {
					if (event.key !== 'Escape') return;
					if (databaseOpen) setDatabaseOpen(false);
					if (linkOpen) setLinkOpen(false);
					if (templatesOpen) setTemplatesOpen(false);
				};
				document.addEventListener('keydown', onKey);
				return () => document.removeEventListener('keydown', onKey);
			}, [databaseOpen, linkOpen, templatesOpen]);
			const [reviewVisible, setReviewVisible] = useState(false);
			const [approval, setApproval] = useState(null); // { stage: "confirm" | "approved", detail }
			// 文献捕获：{ bundleId, kind, taskId } —— Nature 自动点击，其他出版社等待人工点击。
			const [captureHint, setCaptureHint] = useState(null);
			const [captureStopping, setCaptureStopping] = useState(false);
			// 正文/SI 正在交给外部 Edge 打开（key: `${kind}:${report.id}`）。
			const [opening, setOpening] = useState({});
			// 桌面模式不在普通 iBM 页面注入扩展。服务端是捕获状态的唯一事实来源，
			// 布防后轮询任务，完成时刷新当前课题的文件状态。
			useEffect(() => {
				const taskId = captureHint?.taskId;
				if (!taskId) return undefined;
				let disposed = false;
				let timer;
				const poll = async () => {
					try {
						const result = await call("manual_capture_get", { request: { taskId } });
						if (disposed) return;
						const task = result?.task;
						// 外部浏览器任务不经过桌面壳，view 的排队推导不适用；只按状态补归档中提示。
						if (task?.status === "uploading") {
							setCaptureHint((current) => current?.taskId === taskId && current.route === "browser"
								? { ...current, phase: { text: "正在归档到课题…", tone: "busy", progress: true } }
								: current);
						}
						if (task?.status === "completed") {
							setCaptureHint((current) => current?.taskId === taskId
								? { ...current, route: "complete", phase: { text: "下载并归档完成 · " + formatCaptureBytes(task.size), tone: "complete", progress: true, complete: true } }
								: current);
							notify("文献捕获完成，文件已归档到课题，按钮已点亮");
							void onChanged();
							timer = setTimeout(() => setCaptureHint((current) => current?.taskId === taskId ? null : current), 5000);
							return;
						}
						if (["failed", "expired", "cancelled"].includes(task?.status)) {
							setCaptureHint(null);
							notify(`文献捕获失败：${task?.error || "任务未完成"}`);
							return;
						}
					} catch { /* 临时查询失败时继续等待，服务端恢复后会再次检查 */ }
					timer = setTimeout(() => void poll(), 1500);
				};
				void poll();
				return () => { disposed = true; clearTimeout(timer); };
			}, [captureHint?.taskId, call, onChanged]);
			const cancelCapture = async (event) => {
				event?.stopPropagation?.();
				const taskId = captureHint?.taskId;
				if (!taskId || captureStopping) return;
				const pendingHint = captureHint;
				setCaptureStopping(true);
				// 先卸载轮询，避免服务端返回 cancelled 时又弹一条“捕获失败”。
				setCaptureHint(null);
				try {
					await call("manual_capture_cancel", { request: { taskId, reason: "用户手动终止文献下载" } });
					notify("已终止此下载任务。");
				} catch (reason) {
					setCaptureHint(pendingHint);
					notify(reason?.message || "终止下载失败，请重试");
				} finally {
					setCaptureStopping(false);
				}
			};
			// 布防提示条在列表行与详情面板共用：用户从「自动获取/上传」进入的外部
			// 浏览器布防状态必须常驻可见，并能就地终止或重建。
			const captureHintNode = (bundleId) => (captureHint?.bundleId === bundleId ? h("div", { className: "ib-capture-hint", "data-tone": captureHint?.phase?.tone || "waiting" },
				h("div", { className: "ib-capture-head" },
					h("div", { className: "ib-capture-label" }, captureHint?.phase?.text || `已布防：等待下一次 ${captureHint.kind === "pdf" ? "PDF" : "SI"} 下载…`),
					!captureHint?.phase?.complete ? h("button", { className: "ib-capture-stop", disabled: captureStopping, onClick: (event) => void cancelCapture(event) }, captureStopping ? "终止中…" : "终止下载") : null
				),
				captureHint?.phase?.progress ? h("div", { className: "ib-capture-progress", "data-complete": captureHint.phase.complete ? "true" : undefined, role: "progressbar", "aria-label": "文献下载进度", "aria-valuenow": captureHint.phase.complete ? 100 : undefined, "aria-valuetext": captureHint.phase.text }, h("i", null)) : null
			) : null);
			const armCaptureFor = async (event, bundle, kind) => {
				event.stopPropagation();
				const request = { projectId, bundleId: bundle.id, kind };
				try {
					if (globalThis[Symbol.for("ibm.lab.host-skin")] !== "tokenworks" && (await call("desktop_status")).available) {
						const result = await call("desktop_browser", { request: { action: "capture", ...request } });
						setCaptureHint({ ...request, route: "scientific", taskId: result.task.id });
						notify("请在科研浏览器中点击正文或补充材料下载。");
						return;
					}
					if (captureHint?.route === "browser" && captureHint.taskId) {
						await call("manual_capture_cancel", { request: { taskId: captureHint.taskId, reason: "重新发起文献获取" } });
					}
					const result = await call("manual_capture_browser", { request });
					if (result.needsBridge) { notify(bridgeFailureNotice(result.bridge)); return; }
					if (!result.handoffUrl || !result.task?.id) throw new Error("下载任务缺少浏览器地址，请刷新后重试");
					setCaptureHint({ ...request, route: "browser", taskId: result.task.id });
					window.open(result.handoffUrl, "_blank", "noopener");
					notify("请在浏览器中点击出版社的下载入口。");
				} catch (reason) { notify(reason?.message || "创建下载任务失败"); }
			};
			const markBusy = (key, value) => setBusy((old) => ({ ...old, [key]: value }));
			const run = async (key, work) => {
				if (busy[key]) return;
				markBusy(key, true);
				try { await work(); }
				catch (reason) { notify(reason.message || "操作失败"); }
				finally { markBusy(key, false); }
			};
			const risFor = (search) => run(`ris:${search.id}`, async () => {
				const result = await call("tasks_search_ris", { request: { runId: search.id } });
				const saved = await saveRis(result.ris.fileName, result.ris.text);
				if (saved.cancelled) { notify("已取消保存 RIS"); return; }
				notify(`${saved.native ? "已保存" : "已开始下载"} ${result.ris.fileName}（${result.ris.count} 条文献）`);
			});
			// 综述：把「写综述」变成一次带完整指令的任务对话，产物由 Agent 用
			// lab_tasks_register_review / lab_tasks_register_review_presentation 落到检索条目。
			const reviewArtifactUrl = (search, variant) => `/api/lab-artifacts?kind=${variant === "ppt" ? "review-ppt" : "review"}&runId=${encodeURIComponent(search.id)}`;
			const writeReview = (search) => run(`review:${search.id}`, async () => {
				const inputs = await call("tasks_review_inputs", { request: { runId: search.id, projectId: search.projectId } });
				const prompt = [
					`请对文献检索条目「${inputs.title || search.title || search.query || search.id}」撰写一篇文献综述。`,
					`第一步：调用 lab_tasks_get_review_inputs（runId=${search.id}），它返回 contractPath=${inputs.contractPath}；用 read 把这份「综述生成契约」完整读完（较长时用 offset/limit 分段）。`,
					`第二步：严格按契约的章节骨架写综述；按主题归类组织，禁止逐篇罗列摘要；每个论断标注来源文献。`,
					`第三步：只允许引用本次检索到的 ${inputs.resultCount} 条文献（契约中有清单），不得引入未检索到的内容。`,
					`第四步：写完后调用 lab_tasks_register_review（runId=${search.id}）登记；若需要汇报 PPT，再按 PPT 模板构建并调用 lab_tasks_register_review_presentation 登记。`
				].join("\n");
				onRequestArtifact(prompt);
			});
			const openReview = (search, variant) => {
				const url = reviewArtifactUrl(search, variant);
				const opened = window.open(url, "_blank");
				if (!opened) notify("浏览器拦截了综述窗口，请允许弹出窗口后重试");
			};
			const deleteSearch = (search) => {
				if (!window.confirm(`确定删除检索记录“${search.title || search.query || search.id}”吗？`)) return;
				void run(`delete-search:${search.id}`, async () => {
					await call("tasks_search_delete", { request: { runId: search.id, projectId: search.projectId } });
					if (expandedSearch === search.id) setExpandedSearch(null);
					notify("检索记录已删除");
					await onChanged();
				});
			};
            const deleteReports = ids => {
                if(busy['delete-reading-entries'])return;
                const targets=readingReports.filter(report=>ids.includes(report.id));
                if(!targets.length)return;
                const first=targets[0],bundle=bundleById[first.bundleId]||{};
                const name=first.titleZh||bundle.title||first.shortCitation||first.id;
                const label=targets.length>1?`选中的 ${targets.length} 篇精读条目`:`精读条目“${name}”`;
                if(!window.confirm(`确定删除${label}吗？关联的精读报告、PPT 和本地文献归档也会一并删除。`))return;
                void run('delete-reading-entries',async()=>{
                    try{
                        for(const report of targets){
                            if(captureHint?.bundleId===report.bundleId){
                                if(captureHint.taskId && captureHint.route !== "complete") await call("manual_capture_cancel", {request:{taskId:captureHint.taskId,reason:"删除文献条目"}});
                                setCaptureHint(null);
                            }
                            if(preview?.report?.id===report.id)setPreview(null);
                            await call('tasks_report_delete',{request:{reportId:report.id,projectId}});
                            setOverview(old=>{const next={...old};delete next[report.id];return next;});
                        }
                        notify('精读条目已删除');
                    }finally{await onChanged();}
                });
            };
			const openOverview = (report) => run(`ov:${report.id}`, async () => {
				if (!(report.id in overview)) {
					const result = await call("tasks_overview", { request: { reportId: report.id } });
					setOverview((old) => ({ ...old, [report.id]: result.overview.summary }));
				} else {
					setOverview((old) => { const n = { ...old }; delete n[report.id]; return n; });
				}
			});
			const reviewPanel = (detail, title) => {
				if (!detail) return null;
				const findings = detail.findings || [];
				return h("div", { className: "ib-review-detail" },
					h("div", { className: "ib-review-detail-head" }, h("b", null, title), h("span", null, detail.ok ? "未发现明显问题" : "提醒项（不阻断审核）")),
					findings.length ? h("div", { className: "ib-review-findings" }, findings.map((finding, index) => h("div", { className: "ib-review-finding", "data-level": finding.level || finding.severity, key: `${finding.code || "item"}-${index}` }, h("i", null, finding.level || finding.severity || "info"), h("span", null, `${finding.code ? `${finding.code}：` : ""}${finding.message || ""}`)))) : h("div", { className: "ib-lit-note" }, detail.summary?.summary || "暂无结构化评审条目。")
				);
			};
			const reviewContext = (target = preview) => target?.kind === "ppt"
				? { key: `ppt:${target.presentation.id}`, request: { runId: target.presentation.id }, row: target.presentation }
				: { key: `report:${target.report.id}`, request: { reportId: target.report.id }, row: target?.report };
			const ensureMachineReview = async (target = preview) => {
				const context = reviewContext(target);
				if (machineReviews[context.key]) return machineReviews[context.key];
				let detail;
				try {
					const result = await call("tasks_review_details", { request: context.request });
					detail = result.review;
				} catch (reason) {
					// 自查不可用也不能变成人审门禁；把失败本身作为提醒展示。
					detail = { ok: false, findings: [{ level: "warning", code: "SELF_CHECK_UNAVAILABLE", message: reason.message || "自动自查详情暂时不可用，请以人工检查为准。" }] };
				}
				setMachineReviews((old) => ({ ...old, [context.key]: detail }));
				return detail;
			};
			const openPreview = (target) => {
				const isPpt = target.kind === "ppt";
				const key = `${isPpt ? "open-ppt" : "open-report"}:${target.report.id}`;
				void run(key, async () => {
					await openReader({projectId:target.report.projectId,bundleId:target.report.bundleId,kind:'pdf',mode:isPpt?'ppt':'report'});
				});
			};
			const closePreview = () => { setPreview(null); setReviewVisible(false); setApproval(null); };
			const toggleMachineReview = () => {
				if (reviewVisible) { setReviewVisible(false); return; }
				const context = reviewContext();
				void run(`mr:${context.key}`, async () => { await ensureMachineReview(); setReviewVisible(true); });
			};
			const downloadReport = (report) => run(`rep:${report.id}`, async () => {
				const saved = await downloadOfficeArtifact(`/api/lab-artifacts?kind=report&format=docx&reportId=${encodeURIComponent(report.id)}`);
				notify(saved.native ? `报告下载成功\n保存位置：${saved.filePath || saved.fileName}` : `报告下载已开始：${saved.fileName}`);
			});
			const downloadPpt = (report) => run(`ppt:${report.id}`, async () => {
				const saved = await downloadOfficeArtifact(`/api/lab-artifacts?kind=ppt&reportId=${encodeURIComponent(report.id)}`);
				notify(saved.native ? `PPT 下载成功\n保存位置：${saved.filePath || saved.fileName}` : `PPT 下载已开始：${saved.fileName}`);
			});
			const rejectArtifact = () => {
				const context = reviewContext();
				void run(`reject:${context.key}`, async () => {
					const note = window.prompt(preview.kind === "ppt" ? "请输入 PPT 退回修改意见（可留空）：" : "请输入报告退回修改意见（可留空）：", "");
					if (note === null) return;
					if (preview.kind === "ppt") await call("tasks_presentation_review", { request: { fields: { runId: preview.presentation.id, decision: "rejected", note } } });
					else await call("tasks_report_review", { request: { fields: { reportId: preview.report.id, decision: "rejected", note } } });
					notify(preview.kind === "ppt" ? "文献 PPT 已退回修改" : "精读报告已退回修改");
					await onChanged();
					closePreview();
				});
			};
			const beginApproval = () => {
				const context = reviewContext();
				void run(`approve-check:${context.key}`, async () => {
					const detail = await ensureMachineReview();
					setReviewVisible(true);
					setApproval({ stage: "confirm", detail });
				});
			};
			const confirmApproval = () => {
				const target = preview;
				const context = reviewContext(target);
				void run(`approve:${context.key}`, async () => {
					let updated;
					if (target.kind === "ppt") {
						const result = await call("tasks_presentation_review", { request: { fields: { runId: target.presentation.id, decision: "approved", note: "已在预览页人工确认自查提醒与分页版式" } } });
						updated = result.run;
						setPreview((old) => old ? { ...old, presentation: updated } : old);
					} else {
						const result = await call("tasks_report_review", { request: { fields: { reportId: target.report.id, decision: "approved", note: "已在预览页人工确认自查提醒与分页版式" } } });
						updated = result.report;
						setPreview((old) => old ? { ...old, report: updated } : old);
					}
					setApproval((old) => ({ ...old, stage: "approved" }));
					notify(target.kind === "ppt" ? "文献 PPT 已人工审阅通过，可立即下载" : "精读报告已人工审阅通过，可立即下载");
					await onChanged();
				});
			};
			const parseJournalCitation = (...values) => {
				const pattern = /\*?([A-Z][A-Za-z.&' -]*?)\*?\s+(\d+[A-Za-z]?)\s*[,：:]\s*([A-Za-z]?\d+(?:\s*[-–—]\s*[A-Za-z]?\d+)?)\s*(?:\((\d{4})\)|,\s*(\d{4}))/g;
				for (const value of values) {
					const matches = [...String(value || "").matchAll(pattern)];
					const match = matches.at(-1);
					if (!match) continue;
					const journal = match[1].trim();
					const pages = match[3].replace(/\s*[-–—]\s*/g, "–");
					const suffix = ` ${match[2]}, ${pages} (${match[4] || match[5]}).`;
					return { journal, suffix, text: `${journal}${suffix}` };
				}
				return null;
			};
			const citationOf = (report) => parseJournalCitation(report.shortCitation) || publicationCitation(bundleById[report.bundleId]) || parseJournalCitation(titleByBundle[report.bundleId]);
			const shortOf = (report) => citationOf(report)?.text || usableShortCitation(report.shortCitation) || titleByBundle[report.bundleId] || report.titleZh || `精读报告 ${report.id.slice(0, 12)}`;
			const shortNode = (report) => {
				const citation = citationOf(report);
				return citation ? h(React.Fragment, null, h("i", null, citation.journal), citation.suffix) : shortOf(report);
			};
			const zhOf = (report) => report.titleZh || shortOf(report);
			const paperCitation = (paper) => {
				const journal = paper.journal || paper.source || (paper.arxivId ? "arXiv" : "未知来源");
				const pages = paper.pages ? String(paper.pages).replace(/(\d)\s*-\s*(\d)/g, "$1–$2") : "";
				const bibliographic = `${paper.volume ? ` ${paper.volume}` : ""}${pages ? `${paper.volume ? ", " : " "}${pages}` : ""}${paper.year ? ` (${paper.year})` : ""}.`;
				const description = String(paper.shortDescriptionZh || "摘要待提炼").replace(/[（）()\s]/g, "").slice(0, 9);
				const target = paper.pdfUrl || paper.landingUrl || (paper.doi ? `https://doi.org/${paper.doi}` : undefined);
				// PDF / SI 按钮：已登记本地文件（bundle 或全文下载队列）→ 可下载；否则跳转 DOI 页面。
				const doiUrl = paper.doi ? `https://doi.org/${encodeURIComponent(paper.doi)}` : (paper.landingUrl || paper.pdfUrl || undefined);
				const pdfReady = !!paper.localPdfUrl;
				const siReady = !!paper.localSiUrl;
				const openExternal = (event, url) => { event.stopPropagation(); if (url) void openExternalUrl(url).catch((reason) => notify(reason.message)); };
				const saveFile = (event, url) => { event.stopPropagation(); void downloadVerifiedBinary(url).then((name) => notify(`已保存并校验 ${name}`)).catch((reason) => notify(reason.message)); };
				// 与精读条目一致：检索条目交给外部 Edge 时也显示"正在打开"，失败必须 toast。
				const searchKey = paper.doi || paper.pmid || paper.arxivId || paper.id || paper.title;
				const searchOpenKey = (kind) => `${kind}:search:${searchKey}`;
				const openSearchInSidebar = (event, kind, url) => {
					event.stopPropagation();
					if (opening[searchOpenKey(kind)]) return;
					setOpening((old) => ({ ...old, [searchOpenKey(kind)]: true }));
					void openReader({projectId,bundleId:new URL(url,location.origin).searchParams.get('bundleId'),kind})
						.catch((reason) => notify(`无法打开${kind === "pdf" ? "正文 PDF" : "SI PDF"}：${reason?.message ?? reason}`))
						.finally(() => setOpening((old) => { const next = { ...old }; delete next[searchOpenKey(kind)]; return next; }));
				};
				return h("article", { className: "ib-search-paper", key: paper.doi || paper.pmid || paper.arxivId || paper.id || paper.title },
					h("div", { className: "ib-search-citation" }, h("i", null, journal), bibliographic, h("span", null, `（${description}）`), target ? h("a", { href: target, target: "_blank", rel: "noopener noreferrer", onClick: (event) => event.stopPropagation() }, paper.pdfUrl ? "PDF" : "原文") : null),
					h("small", { title: paper.title }, paper.title),
					h("div", { className: "ib-search-actions" },
						h("button", { className: "ib-icon-btn", "data-ready": pdfReady ? "true" : "false", "data-opening": opening[searchOpenKey("pdf")] ? "true" : undefined, disabled: !!opening[searchOpenKey("pdf")], title: opening[searchOpenKey("pdf")] ? "正在打开正文 PDF…" : (pdfReady ? "在侧栏阅读正文 PDF" : "未提交 PDF · 点击前往 DOI 页面"), onClick: (event) => pdfReady ? openSearchInSidebar(event, "pdf", paper.localPdfUrl) : openExternal(event, doiUrl), "aria-label": "PDF 原文" }, h(BookSvg, null)),
						h("button", { className: "ib-icon-btn", "data-ready": siReady ? "true" : "false", "data-opening": opening[searchOpenKey("si")] ? "true" : undefined, disabled: !!opening[searchOpenKey("si")], title: opening[searchOpenKey("si")] ? "正在打开 SI PDF…" : (siReady ? "在侧栏打开 SI 补充材料" : "未提交 SI · 点击前往 DOI 页面"), onClick: (event) => siReady ? openSearchInSidebar(event, "si", paper.localSiUrl) : openExternal(event, doiUrl), "aria-label": "SI 补充材料" }, h(SiSvg, null))
					)
				);
			};
			const previewRow = preview?.kind === "ppt" ? preview?.presentation : preview?.report;
			const previewContext = preview ? reviewContext(preview) : null;
			const previewDetail = previewContext ? machineReviews[previewContext.key] : null;
			const previewApproved = previewRow?.review?.status === "approved";
			const downloadPreviewArtifact = () => preview?.kind === "ppt" ? downloadPpt(preview.report) : downloadReport(preview.report);
			const approvalNode = approval ? h("div", { className: "ib-approval-shade" },
				h("section", { className: "ib-approval-card", role: approval.stage === "approved" ? "status" : "alertdialog", "aria-label": approval.stage === "approved" ? "审核通过" : "审核通过二次确认" },
					approval.stage === "approved" ? h(React.Fragment, null,
						h("div", { className: "ib-approval-ok" }, h("strong", null, "审核通过"), h("span", null, `${preview?.kind === "ppt" ? "PPTX" : "DOCX"} 已开放下载；你也可以关闭此页面后继续在预览窗口下载。`)),
						h("div", { className: "ib-approval-actions" },
							h("button", { className: "ib-preview-btn", onClick: () => setApproval(null) }, "返回预览"),
							h("button", { className: "ib-preview-btn", "data-primary": true, disabled: busy[preview?.kind === "ppt" ? `ppt:${preview?.report.id}` : `rep:${preview?.report.id}`], onClick: () => void downloadPreviewArtifact() }, preview?.kind === "ppt" ? "下载PPT" : "下载DOCX")
						)
					) : h(React.Fragment, null,
						h("h3", null, "审核通过前请确认自查提醒"),
						h("p", null, "自动自查仅供参考，不构成通过门限。请结合上方实际分页预览人工判断；点击确认后将锁定当前文件版本并开放下载。"),
						reviewPanel(approval.detail, preview?.kind === "ppt" ? "PPT 自动自查提醒" : "报告自动自查提醒"),
						h("div", { className: "ib-approval-actions" },
							h("button", { className: "ib-preview-btn", onClick: () => setApproval(null) }, "返回继续检查"),
							h("button", { className: "ib-preview-btn", "data-primary": true, disabled: busy[`approve:${previewContext?.key}`], onClick: confirmApproval }, busy[`approve:${previewContext?.key}`] ? "提交中…" : "二次确认并通过")
						)
					)
				)
			) : null;
			const previewNode = preview ? h(React.Fragment, null,
				h("div", { className: "ib-preview-backdrop", onClick: closePreview }),
				h("aside", { className: "ib-preview-drawer", role: "dialog", "aria-modal": "true", "aria-label": preview.kind === "ppt" ? "PPT 人工审核预览" : "DOCX 人工审核预览" },
					h("div", { className: "ib-preview-head" },
						h("div", { className: "ib-preview-title" }, h("b", null, preview.kind === "ppt" ? `${shortOf(preview.report)} · 文献汇报 PPT` : `${shortOf(preview.report)} · 精读报告`), h("small", null, preview.kind === "ppt" ? "实际 PPTX 经 LibreOffice 渲染的分页预览" : "实际 DOCX 经 LibreOffice 渲染的分页预览")),
						h("span", { className: "ib-preview-state" }, statusOf(previewRow)),
						h("button", { className: "ib-preview-btn", onClick: closePreview, "aria-label": "关闭预览" }, "关闭")
					),
					h("iframe", { className: "ib-preview-frame", title: preview.kind === "ppt" ? "PPT 分页预览" : "Word 分页预览", src: `/api/lab-artifacts?preview=1&kind=${preview.kind === "ppt" ? "ppt" : "report"}&format=docx&reportId=${encodeURIComponent(preview.report.id)}&v=${encodeURIComponent(previewRow?.artifactSha256 || previewRow?.updatedAt || "current")}` }),
					reviewVisible ? h("div", { className: "ib-preview-review" }, reviewPanel(previewDetail, preview.kind === "ppt" ? "PPT 自动自查提醒（仅供参考）" : "报告自动自查提醒（仅供参考）")) : null,
					h("div", { className: "ib-preview-foot" },
						h("div", { className: "ib-preview-foot-note" }, previewRow?.status === "under-review" ? "请逐页检查内容与版式；审核通过时会先弹出自查提醒供二次确认。" : (previewApproved ? "该版本已人工审核通过，可在此直接下载原文件。" : "该版本已退回，Agent 修订并重新暂存后可再次审核。")),
						h("button", { className: "ib-preview-btn", disabled: busy[`mr:${previewContext?.key}`], onClick: toggleMachineReview }, busy[`mr:${previewContext?.key}`] ? "加载中…" : (reviewVisible ? "收起提醒" : "自查提醒")),
						h("button", { className: "ib-preview-btn", disabled: !previewApproved || busy[preview.kind === "ppt" ? `ppt:${preview.report.id}` : `rep:${preview.report.id}`], onClick: () => void downloadPreviewArtifact(), title: previewApproved ? "下载已人工审核的原文件" : "人工审核通过后开放下载" }, preview.kind === "ppt" ? "下载PPT" : "下载DOCX"),
						previewRow?.status === "under-review" ? h("button", { className: "ib-preview-btn", "data-danger": true, disabled: busy[`reject:${previewContext?.key}`], onClick: rejectArtifact }, "退回修改") : null,
						previewRow?.status === "under-review" ? h("button", { className: "ib-preview-btn", "data-primary": true, disabled: busy[`approve-check:${previewContext?.key}`], onClick: beginApproval }, busy[`approve-check:${previewContext?.key}`] ? "读取自查…" : "审核通过") : null
					),
					approvalNode
				)
			) : null;
			const selectedReport = readingReports.find((row) => row.id === selectedReportId) || null;
			const selectedBundle = selectedReport ? (bundleById[selectedReport.bundleId] || {}) : null;
			const selectedPdfUrl = selectedBundle?.pdfPath && /\.pdf$/i.test(selectedBundle.pdfPath) ? `/api/lab-artifacts?kind=pdf&bundleId=${encodeURIComponent(selectedBundle.id)}` : undefined;
			const selectedSiUrl = selectedBundle?.siPath ? `/api/lab-artifacts?kind=si&bundleId=${encodeURIComponent(selectedBundle.id)}` : undefined;
			const selectedTranslation = selectedReport ? (selectedBundle.translations ?? []).filter((row) => row.kind === 'pdf' && (!selectedBundle.pdfSha256 || row.sourceSha256 === selectedBundle.pdfSha256)).at(-1) : null;
			const selectedTranslationDone = selectedTranslation?.status === 'completed';
			const selectedTranslationBusy = ['queued', 'running'].includes(selectedTranslation?.status);
			const selectedTranslationFailed = selectedTranslation?.status === 'failed';
			const selectedTranslationPaused = selectedTranslation?.status === 'paused';
			const selectedTranslationCancelled = selectedTranslation?.status === 'cancelled';
			const selectedTranslationStarting = busy[`translation:${selectedBundle?.id}`];
			const completedBlocks = selectedTranslation?.completedBlocks ?? 0;
			const totalBlocks = selectedTranslation?.totalBlocks ?? 0;
			const selectedTranslationPercent = selectedTranslationBusy && selectedTranslation.phase !== 'extracting' && totalBlocks > 0
				? Math.min(100, Math.floor(completedBlocks / totalBlocks * 100))
				: undefined;
			const selectedTranslationStage = selectedTranslationPercent === undefined
				? selectedTranslation?.stage || '进行中…'
				: `进行中 · ${completedBlocks}/${totalBlocks} 段`;
			const showDetail = litTab === 'reading' && Boolean(selectedReport);
			const selectedPresentation = selectedReport ? presentationByReport[selectedReport.id] : null;
			const selectedReadingDone = Boolean(selectedReport?.docxPath);
			const selectedPptDone = Boolean(selectedPresentation?.pptxPath);
			useEffect(() => {
				if (!watchReading) return undefined;
				const timer = setInterval(() => onChanged?.(), 8000);
				const stop = setTimeout(() => setWatchReading(false), 10 * 60 * 1000);
				return () => { clearInterval(timer); clearTimeout(stop); };
			}, [watchReading, onChanged]);
			useEffect(() => {
				if (!watchPpt) return undefined;
				const timer = setInterval(() => onChanged?.(), 8000);
				const stop = setTimeout(() => setWatchPpt(false), 10 * 60 * 1000);
				return () => { clearInterval(timer); clearTimeout(stop); };
			}, [watchPpt, onChanged]);
			useEffect(() => {
				if (!active || !showDetail || !selectedTranslationBusy || !onChanged) return undefined;
				let disposed = false;
				const poll = async () => {
					try {
						await onChanged({ background: true });
					} catch {
						// Retry on the next tick while the detail remains visible.
					} finally {
						if (!disposed) timer = setTimeout(poll, 4000);
					}
				};
				let timer = setTimeout(poll, 4000);
				return () => { disposed = true; clearTimeout(timer); };
			}, [active, showDetail, selectedReportId, selectedTranslationBusy, selectedTranslation?.id, onChanged]);
			useEffect(() => { if (selectedReadingDone) setWatchReading(false); }, [selectedReadingDone]);
			useEffect(() => { if (selectedPptDone) setWatchPpt(false); }, [selectedPptDone]);
			const startReadingNote = () => {
				if (!selectedReport || !selectedPdfUrl) return;
				if (selectedReadingDone) { openPreview({ kind: 'report', report: selectedReport }); return; }
				setWatchReading(true);
				void onRequestArtifact(selectedReadingPrompt, true, undefined, undefined, { reportId: selectedReport.id }).catch(() => {});
			};
			const startPpt = () => {
				if (!selectedReport || !selectedPdfUrl) return;
				if (selectedPptDone) { openPreview({ kind: 'ppt', report: selectedReport, presentation: selectedPresentation }); return; }
				setWatchPpt(true);
				void onRequestArtifact(selectedPptPrompt, true, undefined, undefined, { reportId: selectedReport.id }).catch(() => {});
			};
			const selectedPublisherUrl = selectedBundle?.doi ? `https://doi.org/${encodeURIComponent(selectedBundle.doi)}` : (selectedBundle?.sourceUrl && /^https:/i.test(selectedBundle.sourceUrl) ? selectedBundle.sourceUrl : undefined);
			const citationFor = (report, bundle) => citationOf(report) || publicationCitation(bundle);
			const journalAbbrevOf = (bundle = {}, report = null) => citationFor(report, bundle)?.journal || bundle.journalAbbrev || bundle.journal || 'PREPRINT';
			const citationTextOf = (bundle = {}, report = null) => {
				const citation = citationFor(report, bundle);
				return citation ? citation.text.replace(/\.$/u, '') : [bundle.journal || bundle.journalAbbrev, bundle.year].filter(Boolean).join(' · ');
			};
			const coverOf = (bundle = {}, report = null, large = false) => {
				const journal = String(journalAbbrevOf(bundle, report) || 'PREPRINT');
				const token = String(journal.split(/[^\p{L}\p{N}]+/u)[0] || 'PREPRINT').toUpperCase();
				const label = /^NATURE/.test(token) ? 'NAT' : token.slice(0, 6);
				return h(JournalCover, { journal, call, projectId, fallback: label, large });
			};const metricsKeyOf = (report, bundle) => String(bundle?.journal || citationFor(report, bundle)?.journal || '').trim();
			const metricBox = (label, value, tone) => h('div', { className: 'ib-lit-metric-box', 'data-tone': tone }, h('span', null, label), h('b', null, value));
			const openSelectedPdf = (event) => {
				event.stopPropagation();
				if (!selectedBundle) return;
				if (!selectedPdfUrl) { pickLocalFile(event, selectedBundle, 'pdf'); return; }
				void openReader({ projectId, bundleId: selectedBundle.id, kind: 'pdf' }).catch((reason) => notify('无法打开正文 PDF：' + (reason?.message ?? reason)));
				};
			const selectedReadingPrompt = selectedReport ? `请精读文献「${selectedReport.titleZh || selectedBundle.title || selectedReport.id}」（bundleId: ${selectedReport.bundleId || selectedBundle.id || "未登记"}，reportId: ${selectedReport.id}）。先读取本课题已归档的 PDF/SI 和当前阅读笔记模板，按模板完成精读报告，并调用 lab_tasks_register_report 登记到该 reportId。` + (noteTemplateId ? `\n使用阅读笔记模板：${noteTemplateId}（调用 lab_tasks_get_reading_inputs 时传 noteTemplateId，登记报告时沿用该模板）。` : '') : '';
			const selectedPptPrompt = selectedReport ? `请为文献「${selectedReport.titleZh || selectedBundle.title || selectedReport.id}」（reportId: ${selectedReport.id}）制作汇报 PPT。先读取已归档 PDF/SI、已有精读报告和当前 PPT 模板，按模板生成 PPTX，并调用 lab_tasks_register_presentation 登记。` : '';
			const startTranslation = async (event, bundle) => {
				event.stopPropagation();
				const req = { projectId, bundleId: bundle.id, kind: 'pdf' };
				const busyKey = `translation:${req.bundleId}`;
				if (busy[busyKey]) return;
				let created;
				markBusy(busyKey, true);
				try {
					const result = await call('tasks_translation_create', { request: req });
					created = result;
					void onChanged?.({ background: true });
					if (result.translation.status === 'completed') await openReader({ ...req, mode: 'zh' });
					else if (result.readyToCompose) { await call('tasks_translation_finish', { request: { ...req, translationId: result.translation.id } }); await openReader({ ...req, mode: 'zh' }); }
					else if (!result.reused) await onRequestArtifact(translationPrompt(req, result.translation.id), true, { ...req, translationId: result.translation.id });
					else notify('此翻译任务已在进行，可在文献详情查看进度。');
				} catch (error) {
					if (created && !created.reused && !created.readyToCompose) await call('tasks_translation_cancel', { request: { ...req, translationId: created.translation.id } }).catch(() => {});
					notify('翻译启动失败：' + error.message);
				} finally {
					markBusy(busyKey, false);
					void onChanged?.({ background: true });
				}
			};
			// 点击条目即切换科研助手对话；助手窗口开合状态不影响会话绑定。
			const openEntryConversation=(sessionId,entryIdentity)=>{Promise.resolve(onOpenConversation?.(sessionId,entryIdentity,{reveal:false})).catch(reason=>notify?.('无法切换科研助手对话：'+(reason?.message??reason)));};
			const openProgressSession=(task)=>{
				const identity=task?.kind==='reading-report'&&task.refs?.reportId?{kind:'reading',reportId:task.refs.reportId,bundleId:task.refs.bundleId}:null;
				Promise.resolve(onOpenConversation?.(task?.session?.id,identity,{reveal:true})).catch(reason=>notify?.('无法定位科研助手会话：'+(reason?.message??reason)));
			};
			const openProgressTask=(task)=>{
				if(!task)return;
				if(['reading-report','presentation'].includes(task.kind)&&task.refs?.reportId){setActiveLitTab('reading');setSelectedReportId(task.refs.reportId);return;}
				if(task.kind==='review'){setActiveLitTab('review');return;}
				if(task.kind==='search'||task.kind==='search-task'){setActiveLitTab('search');return;}
				if(task.kind==='translation'&&task.refs?.bundleId){void openReader({projectId,bundleId:task.refs.bundleId,kind:task.refs.kind==='si'?'si':'pdf',mode:'zh'}).catch(reason=>notify?.('无法打开译文：'+(reason?.message??reason)));return;}
				notify?.('该任务暂不支持在文献面板内打开');
			};
			const retryProgressTask=async(task)=>{
				switch(task.kind){
					case 'pdf-intake':
						await call('tasks_reading_pdf_retry',{request:{projectId,bundleId:task.refs?.bundleId}});notify?.('已重新触发文献识别');break;
					case 'prepare-paper':{
						const bundle=bundles.find(row=>row.id===task.refs?.bundleId);
						if(!bundle?.pdfPath)throw new Error('该文献缺少可重试的 PDF 源文件');
						await call('tasks_bundle_create',{request:{fields:{projectId,bundleId:bundle.id,pdfPath:bundle.pdfPath,siPath:bundle.siPath,title:bundle.title,doi:bundle.doi,journal:bundle.journal}}});
						notify?.('已重新开始解析文献');break;
					}
					case 'translation':{
						const req={projectId,bundleId:task.refs?.bundleId,kind:task.refs?.kind==='si'?'si':'pdf'};
						const result=await call('tasks_translation_create',{request:req});
						const translation=result?.translation;
						if(!translation?.id)throw new Error('翻译任务未能重新建立');
						if(translation.status==='completed'){notify?.('翻译已完成');break;}
						if(result.readyToCompose){await call('tasks_translation_finish',{request:{...req,translationId:translation.id}});notify?.('已重新完成译文合成');break;}
						if(result.reused){notify?.('翻译任务已在进行');break;}
						await onRequestArtifact?.(translationPrompt(req,translation.id),true,{...req,translationId:translation.id});
						notify?.('已重新启动翻译');break;
					}
					case 'reading-report':
						await onRequestArtifact?.(`请重试精读文献「${task.title}」（bundleId: ${task.refs?.bundleId||'未登记'}，reportId: ${task.refs?.reportId}）。先读取本课题已归档的 PDF/SI 和当前阅读笔记模板，按模板完成精读报告，并调用 lab_tasks_register_report 登记到该 reportId。`,true,undefined,undefined,{reportId:task.refs?.reportId});break;
					case 'presentation':
						await onRequestArtifact?.(`请为文献「${task.title}」（reportId: ${task.refs?.reportId}）重新制作汇报 PPT。先读取已归档 PDF/SI、已有精读报告和当前 PPT 模板，按模板生成 PPTX，并调用 lab_tasks_register_presentation 登记。`,true,undefined,undefined,{reportId:task.refs?.reportId});break;
					case 'capture':
						await call('manual_capture_recreate',{request:{taskId:task.refs?.captureId,reason:'用户在任务进度中点击重试'}});notify?.('已重新排队获取文献');break;
					case 'download':
						await call('literature_download_retry',{request:{id:task.refs?.downloadId}});notify?.('已重新尝试下载');break;
					case 'review':
						await call('review_retry_step',{request:{projectId,reviewId:task.refs?.reviewId,workPackageId:task.refs?.workPackageId}});notify?.('已重试综述失败步骤');break;
					default:notify?.('请在对应面板中重新发起该任务');return;
				}
				void refreshProgress?.();
			};
			const cancelProgressTask=async(task)=>{
				switch(task.kind){
					case 'capture':await call('manual_capture_cancel',{request:{taskId:task.refs?.captureId}});break;
					case 'download':await call('literature_download_cancel',{request:{id:task.refs?.downloadId}});break;
					case 'translation':await call('tasks_translation_cancel',{request:{projectId,bundleId:task.refs?.bundleId,kind:task.refs?.kind==='si'?'si':'pdf',translationId:task.refs?.translationId}});break;
					case 'review':await call('review_cancel',{request:{projectId,reviewId:task.refs?.reviewId}});break;
					default:notify?.('该任务不支持取消');return;
				}
				notify?.('任务已取消');
				void refreshProgress?.();
			};
			const selectedProgressTasks = showDetail ? literatureTasksFor(progressTasks, selectedReport, selectedBundle) : [];
			const unassociatedProgressTasks = unassociatedTasksFor(progressTasks);
			const detailNode = showDetail ? h('aside', { className: 'ib-lit-detail', 'aria-label': '文献详情', 'data-lit-guide': 'detail' },
				h('div', { className: 'ib-lit-detail-head' }, h('h2', null, '文献详情')),
				h('div', { className: 'ib-lit-detail-lead' },
					coverOf(selectedBundle, selectedReport, true),
					h('div', { className: 'ib-lit-detail-title' },
						h('div', { className: 'ib-lit-detail-title-row' },
							h('h3', null, detailLang === 'en' ? (selectedBundle.title || selectedReport.titleZh || selectedReport.id) : (selectedReport.titleZh || selectedBundle.title || selectedReport.id)),
							h('button', { type: 'button', className: 'ib-st-lang', title: '切换中英文', onClick: () => setDetailLang((value) => value === 'zh' ? 'en' : 'zh') }, detailLang === 'zh' ? 'EN' : '中文')),
						h('div', { className: 'ib-lit-detail-cite' },
							h('span', null, citationTextOf(selectedBundle, selectedReport) || '未登记期刊'),
							selectedPublisherUrl ? h('a', { href: selectedPublisherUrl, target: '_blank', rel: 'noopener noreferrer', title: '打开原文网站', onClick: (event) => event.stopPropagation() }, '↗') : null))),
				h('section', { className: 'ib-lit-detail-intro' },
					h('h4', null, detailLang === 'en' ? 'Abstract' : '简介'),
					h('p', null, detailLang === 'en' ? (selectedBundle.abstract || selectedReport.summary || '暂无简介；可开始阅读后在阅读器中查看 AI 概览。') : (selectedReport.summaryZh || selectedReport.shortDescriptionZh || selectedReport.summary || selectedBundle.summaryZh || selectedBundle.abstract || '暂无简介；可开始阅读后在阅读器中查看 AI 概览。'))),
				h('section', { className: 'ib-lit-detail-section' },
					h('div', { className: 'ib-lit-detail-section-head' }, h('h4', null, '文件')),
					h('div', { className: 'ib-lit-file-row' }, h('span', { className: 'ib-lit-file-icon' }, '▤'), h('div', null, h('b', null, '原文 PDF'), h('small', null, selectedPdfUrl ? '已上传' : '未上传')), h('i', { className: 'ib-lit-dot', 'data-ready': selectedPdfUrl ? 'true' : 'false' }),
						h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: attaching, title: selectedPdfUrl ? '打开正文' : '从本地选择 PDF 上传', onClick: selectedPdfUrl ? openSelectedPdf : (event) => pickLocalFile(event, selectedBundle, 'pdf') }, selectedPdfUrl ? '打开' : '上传'),
						h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: Boolean(selectedPdfUrl), title: selectedPdfUrl ? '已有正文' : '在浏览器中打开出版社页面并捕获正文', onClick: (event) => { if (selectedBundle) armCaptureFor(event, selectedBundle, 'pdf'); } }, '从网页获取')),
					h('div', { className: 'ib-lit-file-row' }, h('span', { className: 'ib-lit-file-icon' }, '▤'), h('div', null, h('b', null, '补充材料 (SI)'), h('small', null, selectedSiUrl ? '已上传' : '未上传')), h('i', { className: 'ib-lit-dot', 'data-ready': selectedSiUrl ? 'true' : 'false' }),
						h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: attaching, title: selectedSiUrl ? '打开补充材料' : '从本地选择 PDF/DOCX 上传', onClick: selectedSiUrl ? (event) => { event.stopPropagation(); void openReader({ projectId, bundleId: selectedBundle.id, kind: 'si' }).catch((reason) => notify(reason.message)); } : (event) => pickLocalFile(event, selectedBundle, 'si') }, selectedSiUrl ? '打开' : '上传'),
						h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: Boolean(selectedSiUrl), title: selectedSiUrl ? '已有补充材料' : '在浏览器中打开出版社页面并捕获补充材料', onClick: (event) => { if (selectedBundle) armCaptureFor(event, selectedBundle, 'si'); } }, '从网页获取'))),
					captureHintNode(selectedBundle?.id),
				h('section', { className: 'ib-lit-detail-section' },
					h('div', { className: 'ib-lit-detail-section-head' }, h('h4', null, '翻译')),
					h('div', { className: 'ib-lit-file-row' },
						h('span', { className: 'ib-lit-file-icon' }, '文'),
						h('div', null, h('b', null, '全文翻译'),
							h('small', { title: selectedTranslation?.error || selectedTranslation?.stage },
								selectedTranslationDone ? '已完成' : selectedTranslationBusy ? selectedTranslationStage : selectedTranslationFailed ? '翻译失败，可重试' : selectedTranslationPaused ? '翻译已暂停，可继续' : selectedTranslationCancelled ? '翻译已取消' : '待翻译')),
						h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: !selectedPdfUrl || selectedTranslationBusy || selectedTranslationStarting, onClick: (event) => selectedTranslationDone ? void openReader({ projectId, bundleId: selectedBundle.id, kind: 'pdf', mode: 'zh' }).catch((reason) => notify(reason.message)) : void startTranslation(event, selectedBundle) },
							selectedTranslationDone ? '查看译文' : selectedTranslationBusy ? '翻译中…' : selectedTranslationStarting ? '启动中…' : selectedTranslationPaused ? '继续翻译' : selectedTranslationFailed || selectedTranslationCancelled ? '重试翻译' : '开始翻译')),
					selectedTranslationBusy ? h('div', { className: 'ib-lit-translate-progress', role: 'progressbar', 'aria-label': '翻译进度', 'aria-valuenow': selectedTranslationPercent, 'data-indeterminate': selectedTranslationPercent === undefined ? 'true' : undefined },
						h('i', { style: selectedTranslationPercent === undefined ? undefined : { width: `${selectedTranslationPercent}%` } })) : null),
				selectedProgressTasks.length > 0 ? h('section', { className: 'ib-lit-detail-section', 'aria-label': '任务进度' },
					h('div', { className: 'ib-lit-detail-section-head' }, h('h4', null, `任务进度（${selectedProgressTasks.length}）`)),
					h(TaskProgressList, { tasks: selectedProgressTasks, now: progressNow, variant: 'detail', notify, onOpenSession: openProgressSession, onRetry: retryProgressTask, onCancel: cancelProgressTask, onOpenTask: openProgressTask })) : null,
				h('div', { className: 'ib-lit-detail-actions' },
					h('button', { type: 'button', className: 'ib-lit-primary', disabled: !selectedPdfUrl, title: selectedPdfUrl ? '开始阅读' : '未获取正文，暂时无法阅读', onClick: openSelectedPdf }, h(BookSvg, null), selectedPdfUrl ? '开始阅读' : '在线浏览'),
					h('button', { type: 'button', className: 'ib-lit-secondary', 'data-done': selectedReadingDone ? 'true' : 'false', disabled: !selectedPdfUrl, onClick: startReadingNote }, h(ReadingNoteSvg, null), selectedReadingDone ? '查看阅读笔记' : '阅读笔记'),
					h('button', { type: 'button', className: 'ib-lit-secondary', 'data-done': selectedPptDone ? 'true' : 'false', disabled: !selectedPdfUrl, onClick: startPpt }, h(PresentationSvg, null), selectedPptDone ? '查看 PPT' : '生成 PPT'))) : null;
			const tabGuideStage = litTab === 'search' ? 'search' : litTab === 'review' ? 'review' : 'catalog';
			const litGuideBlocked = !active || templatesOpen || databaseOpen || linkOpen || uploadMenuOpen;
			useEffect(() => {
				if (litGuideStage && litGuideStage !== tabGuideStage) {
					setLitGuideStage(null);
					return undefined;
				}
				if (litGuideBlocked || litGuideStage || !shouldAutoStartLitStage(tabGuideStage)) return undefined;
				let timer = 0;
				const attempt = () => {
					if (!shouldAutoStartLitStage(tabGuideStage)) return;
					if (typeof document !== 'undefined' && document.querySelector('.ib-guide-layer')) {
						timer = setTimeout(attempt, 600);
						return;
					}
					setLitGuideStage(tabGuideStage);
				};
				timer = setTimeout(attempt, 260);
				return () => clearTimeout(timer);
			}, [litGuideBlocked, litGuideStage, tabGuideStage]);
			const finishLitGuide = useCallback((stage) => {
				markLitOnboardingStageDone(stage || tabGuideStage);
				setLitGuideStage(null);
			}, [tabGuideStage]);
			const toolbarNode = h('div', { className: 'ib-lit-toolbar' },
						h('button', { type: 'button', className: 'ib-act', 'data-lit-guide-trigger': tabGuideStage, title: '重新查看当前页面新手指引', onClick: () => setLitGuideStage(tabGuideStage) }, '? 新手指引'),
						h('button', { className: 'ib-act', 'data-lit-guide': 'templates', onClick: () => setTemplatesOpen(true) }, '▤ 模板管理'),
						h('button', { className: 'ib-act', disabled: importingRis, onClick: () => risPicker.current?.click() }, '↑ 上传 RIS'),
						h('div', { className: 'ib-lit-upload-wrap', 'data-lit-guide': 'upload' },
							h('button', { className: 'ib-act ib-act-primary', 'aria-expanded': uploadMenuOpen, onClick: () => setUploadMenuOpen((value) => !value) }, '+ 上传文献'),
							uploadMenuOpen ? h('div', { className: 'ib-lit-upload-menu', onMouseDown: (event) => event.stopPropagation() },
								h('button', { type: 'button', onClick: () => { setUploadMenuOpen(false); setLinkOpen(true); } }, '从链接导入'),
								h('button', { type: 'button', onClick: () => { setUploadMenuOpen(false); pdfPicker.current?.click(); } }, '从本地文件导入')) : null),
						h('input', { type: 'file', accept: '.ris', multiple: true, hidden: true, ref: risPicker, onChange: (event) => void importRisFiles(event.target.files) }),
						h('input', { ref: pdfPicker, type: 'file', accept: '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document', multiple: true, hidden: true, onChange: (event) => void uploadPdfs(event.target.files) }),
						h('input', { ref: attachPicker, type: 'file', accept: '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document', hidden: true, onChange: (event) => void attachLocalFile(event.target.files?.[0]) }), h('button', { type: 'button', className: 'ib-act', 'data-lit-guide': 'database', onClick: () => { setDatabaseOpen(true); setDatabaseMessage(''); setDatabaseStatus({}); void call('search_tasks_database_keys', { request: { projectId } }).then((value) => { setDatabaseKeys(value?.keys || {}); setDatabaseCloud(value?.cloud || null); setDatabaseCloudAuthorized(value?.cloudAuthorized || []); }).catch(() => {}); void call('search_tasks_test_databases', { request: { projectId } }).then((value) => { setDatabaseStatus(Object.fromEntries((value?.results || []).map((row) => [row.id, row]))); if (value?.cloud) setDatabaseCloud(value.cloud); if (Array.isArray(value?.cloudAuthorized)) setDatabaseCloudAuthorized(value.cloudAuthorized); }).catch(() => {}); setPublicSources([{id:'openalex',ok:true,message:'公开库 · 无需 Key'},{id:'crossref',ok:true,message:'公开库 · 无需 Key'},{id:'pubmed',ok:true,message:'公开库 · 无需 Key'},{id:'arxiv',ok:true,message:'公开库 · 无需 Key'}]); void call('search_tasks_public_sources_test').then((result) => setPublicSources(result?.publicSources || [])).catch(() => {}); } }, '⚙ 数据库管理'))

			return h(React.Fragment, null, headerTarget ? createPortal(toolbarNode, headerTarget) : null, h('div', { className: 'ib-lit ib-lit-workbench', 'data-toolbar-in-header': headerTarget ? 'true' : undefined, ref: literatureRoot },
				h('section', { className: 'ib-lit-catalog', 'data-dragging': pdfDragging ? 'true' : undefined,
				'aria-label': '精读文献，支持拖入 PDF、DOCX', onDragEnter: (event) => { if (isSearchDrag(event)) { if (!searchDropArmed(event)) { setSearchDropActive(false); return; } event.preventDefault(); setSearchDropActive(true); return; } if (pdfDragEvent(event)) { dragDepth.current++; setPdfDragging(true); } }, onDragOver: (event) => { if (isSearchDrag(event)) { if (!searchDropArmed(event)) { setSearchDropActive(false); return; } event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setSearchDropActive(true); return; } if (pdfDragEvent(event)) event.dataTransfer.dropEffect = 'copy'; }, onDragLeave: (event) => { if (isSearchDrag(event)) { if (!event.currentTarget.contains(event.relatedTarget)) setSearchDropActive(false); return; } if (pdfDragEvent(event) && --dragDepth.current <= 0) { dragDepth.current = 0; setPdfDragging(false); } }, onDrop: (event) => { if (isSearchDrag(event)) { const armed = searchDropActive || searchDropArmed(event); searchDragStart.current = null; setSearchDropActive(false); if (!armed) return; dropSearchCandidates(event); return; } if (!pdfDragEvent(event)) return; dragDepth.current = 0; setPdfDragging(false); void uploadPdfs(event.dataTransfer.files); } },
				pdfDragging ? h('div', { className: 'ib-lit-drop-overlay', role: 'status' }, '松开以导入文献（PDF、DOCX）') : null,
				searchDropActive ? h('div', { className: 'ib-lit-drop-overlay', role: 'status' }, '松开以加入精读') : null,
					headerTarget ? null : toolbarNode,
					h('div', { className: 'ib-lit-tabs', 'data-lit-guide': 'tabs', 'data-drop-search': litTab === 'search' && searchDropActive ? 'true' : undefined },
						h('button', { type: 'button', className: 'ib-lit-tab', 'data-active': litTab === 'reading' ? 'true' : undefined, 'data-drop-search': searchDropActive ? 'true' : undefined, title: '可将检索条目拖到此处加入精读', onClick: () => setActiveLitTab('reading'), onDragOver: (event) => { if (!isSearchDrag(event)) return; event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'copy'; setSearchDropActive(true); }, onDragLeave: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchDropActive(false); }, onDrop: dropSearchCandidates }, '精读文献 ', h('span', null, readingReports.length)),
						h('button', { type: 'button', className: 'ib-lit-tab', 'data-lit-guide': 'tab-search', 'data-active': litTab === 'search' ? 'true' : undefined, onClick: () => { onHideChat?.(); setActiveLitTab('search'); } }, '检索记录 ', h('span', null, searchTaskCount)), h('button', { type: 'button', className: 'ib-lit-tab', 'data-active': litTab === 'review' ? 'true' : undefined, onClick: () => { onHideChat?.(); setActiveLitTab('review'); } }, '文献综述 ', h(ReviewTabCount, { projectId, call }))),
				h('div', { hidden: litTab !== 'search' }, h(SearchTasksPanel, { projectId, call, notify, onRequestArtifact, onChanged, onCount: setSearchTaskCount, revision: searchRevision, onShowChat, onStartSearchChat, onOpenEntryConversation: task => openEntryConversation(null, { kind: 'search', taskId: task.id }), onOpenReviewEntry: reviewId => openEntryConversation(null, { kind: 'review', reviewId }) })),
					litTab === 'review' ? h(ReviewPanel, { projectId, call, notify, sessionList, onStartReviewChat, onShowChat, onChanged, onOpenConversation, onOpenEntryConversation: reviewId => openEntryConversation(null, { kind: 'review', reviewId }), onOpenReadingFolder: (folderId) => { readingInteraction.clear(); setSelectedFolder(folderId); setActiveLitTab('reading'); } }) : litTab === 'reading' ? h(React.Fragment, null,
						h('div', { className: 'ib-lit-folders', 'data-lit-guide': 'folders' }, folderStripNodes(), folderEditor ? h('input', { className: 'ib-lit-folder-input', autoFocus: true, value: folderEditor.name, maxLength: 80, placeholder: '分组名称', onChange: (event) => setFolderEditor({ ...folderEditor, name: event.target.value }), onKeyDown: (event) => { if (event.key === 'Escape') { event.preventDefault(); setFolderEditor(null); } else if (event.key === 'Enter') { event.preventDefault(); void saveFolderEditor(); } } }) : h('button', { type: 'button', className: 'ib-lit-folder ib-lit-folder-add', title: '新建分组', onClick: createFolder }, '+')),
						batchHint ? h('div', { className: 'ib-capture-hint', 'data-tone': batchHint.completed >= batchHint.total ? 'complete' : 'waiting', role: 'status' },
							h('div', { className: 'ib-capture-head' },
								h('div', { className: 'ib-capture-label' }, `批量获取正文：已完成 ${batchHint.completed}/${batchHint.total}${batchHint.nextExpiresAt ? ` · 监听剩余 ${hintCountdown}` : ''}${batchHint.failed?.length ? ` · 失败 ${batchHint.failed.length}` : ''}（点击扩展图标可查看队列并跳过无法获取的文献）`),
								h('button', { className: 'ib-capture-stop', onClick: () => setBatchHint(null) }, '关闭提示')),
							batchHint.failed?.length ? h('div', { className: 'ib-capture-failures' }, batchHint.failed.map((row) => h('div', { key: row.taskId, className: 'ib-capture-failure' }, `${row.title}：${row.reason}`))) : null,
							batchHint.recent?.length ? h('div', { className: 'ib-capture-recent' }, '最近归档：' + batchHint.recent.map((row) => row.title).join('、')) : null) : null,
						intakeBatch ? h('div', { className: 'ib-capture-hint', 'data-tone': intakeBatch.active || intakeBatch.failed.length ? 'waiting' : 'complete', role: 'status' },
							h('div', { className: 'ib-capture-head' },
								h('div', { className: 'ib-capture-label' }, `批量入库：已完成 ${intakeBatch.done}/${intakeBatch.total}${intakeBatch.active ? `，正在识别 ${intakeBatch.active} 篇` : ''}${intakeBatch.failed.length ? `，失败 ${intakeBatch.failed.length} 篇` : ''}`),
								intakeBatch.failed.length ? h('button', { className: 'ib-capture-stop', onClick: () => intakeBatch.failed.forEach((row) => void retryIntake(row.bundleId)) }, '重试失败项') : null),
							intakeBatch.failed.length ? h('div', { className: 'ib-capture-failures' }, intakeBatch.failed.map((row) => h('div', { key: row.id, className: 'ib-capture-failure' }, `${row.name}：${row.error || (row.status === 'rejected' ? '非论文文件' : '识别失败')}`))) : null) : null,
						unassociatedProgressTasks.length ? h(TaskProgressList, {
							tasks: unassociatedProgressTasks,
							now: progressNow,
							variant: 'detail',
							title: '下载与入库任务',
							maxVisible: 3,
							onOpenSession: openProgressSession,
							onOpenTask: openProgressTask,
							onRetry: retryProgressTask,
							onCancel: cancelProgressTask,
							onRefresh: refreshProgress,
							notify
						}) : null,
						(uploadingRows.length || pendingIntakeReports.length) ? h('div', { className: 'ib-lit-list ib-lit-cards' }, [...uploadingRows.map((row) => h('div', { key: 'upload-' + row.id, className: 'ib-lit-card ib-lit-card-loading', role: 'status', 'aria-busy': 'true' }, h('span', { className: 'ib-lit-loading-spinner' }, h(SpinSvg, null)), h('div', { className: 'ib-lit-card-copy' }, h('b', { className: 'ib-lit-title' }, row.name), h('div', { className: 'ib-lit-meta' }, '正在上传…')))), ...pendingIntakeReports.map((report) => { const bundle = bundleById[report.bundleId] || {}; return h('div', { key: 'intake-' + report.id, className: 'ib-lit-card ib-lit-card-loading', role: 'status', 'aria-busy': 'true' }, h('span', { className: 'ib-lit-loading-spinner' }, h(SpinSvg, null)), h('div', { className: 'ib-lit-card-copy' }, h('b', { className: 'ib-lit-title' }, bundle.pdfIntake?.originalFileName || report.titleZh || bundle.title || report.id), h('div', { className: 'ib-lit-meta' }, (bundle.pdfIntake?.stage || '正在识别文献') + '…'))); })]) : null,
													h('div', { className: 'ib-lit-list ib-lit-cards', role: 'listbox', 'aria-label': '精读文献条目', 'data-lit-guide': 'catalog-list' }, (readyFilteredReports.length || uploadingRows.length || pendingIntakeReports.length) ? readyFilteredReports.map((report) => {
							const bundle = bundleById[report.bundleId] || {};
							const selected = selectedReport?.id === report.id;
							const metrics = metricsByJournal[metricsKeyOf(report, bundle)];
							const attention = literatureAttentionFor(progressTasks, report, bundle);
							return h('div', { key: report.id, ...readingInteraction.rowProps(report), className: 'ib-lit-card' + (selected ? ' ib-lit-card-detail' : ''), 'data-attention': attention?.tone, onClick: (event) => { if (event.target.closest('button')) return; readingInteraction.rowProps(report).onClick(event); const compact = (literatureRoot.current?.clientWidth || 0) < 900; if (compact && !document.querySelector('.ib-wb')?.hasAttribute('data-chat-hidden')) onHideChat?.(); setSelectedReportId(report.id); if (!event.ctrlKey && !event.metaKey && !event.shiftKey) openEntryConversation(readingConversationId(report, bundle), { kind: 'reading', reportId: report.id, bundleId: bundle.id }); } },
								attention ? h('span', { className: 'ib-lit-attention-badge', 'data-tone': attention.tone, title: attention.title, 'aria-label': attention.title }, '!') : null,
								coverOf(bundle, report),
								h('div', { className: 'ib-lit-card-copy' },
									h('b', { className: 'ib-lit-title' }, report.titleZh || bundle.title || report.id),
									h('div', { className: 'ib-lit-card-cite' }, h('span', { className: 'ib-lit-cite-text' }, citationTextOf(bundle, report) || '未登记期刊'), metrics?.field || metrics?.subfield ? h('span', { className: 'ib-lit-field-pill' }, metrics.field || metrics.subfield) : null)),
								h(JournalMetricTiles, { journal: metricsKeyOf(report, bundle), call }));
						}) : ((uploadingRows.length || pendingIntakeReports.length) ? null : h('div', { className: 'ib-lit-empty' }, '尚无精读条目。上传或拖入 PDF，或在对话中登记文献。')))) : h('div', { className: 'ib-lit-search-list' }, searches.length ? searches.slice().reverse().map((search) => h('div', { key: search.id, className: 'ib-lit-card ib-lit-search-card' }, h('div', { className: 'ib-lit-card-copy' }, h('b', { className: 'ib-lit-title' }, search.title || search.query || search.id), h('div', { className: 'ib-lit-meta' }, `${(search.results || []).length} 篇 · ${when(search.updatedAt || search.createdAt)}`)), h('button', { type: 'button', className: 'ib-lit-mini-btn', onClick: (event) => { event.stopPropagation(); setExpandedSearch((value) => value === search.id ? '' : search.id); } }, expandedSearch === search.id ? '收起' : '查看'))) : h('div', { className: 'ib-lit-empty' }, '暂无检索记录。'))),
				detailNode), folderMenu ? h('div', { className: 'ib-lit-folder-menu', style: { left: folderMenu.x, top: folderMenu.y }, onMouseDown: (event) => event.stopPropagation() },
					h('button', { type: 'button', onClick: () => { const target = folderMenu; setFolderMenu(null); void startBatchCapture(reports.filter(report => target.id === 'unfiled' ? !report.folderId : report.folderId === target.id).map(report => report.bundleId)); } }, '批量从浏览器获取正文'),
					h('button', { type: 'button', onClick: () => void deleteFolder() }, '删除分组')) : null,
				databaseOpen && typeof document !== 'undefined' && document.body ? createPortal(h('div', { className: 'ib-lit-link-modal ib-db-modal-overlay', onClick: (event) => { if (event.target === event.currentTarget) setDatabaseOpen(false); } },
					h('section', { className: 'ib-lit-link-dialog ib-db-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': '数据库管理', onClick: (event) => event.stopPropagation() },
						h('header', { className: 'ib-lit-link-head' }, h('span', { className: 'ib-lit-link-icon' }, '⚙'), h('div', { className: 'ib-lit-link-head-copy' }, h('h2', null, '数据库管理'), h('p', null, '配置检索数据库的访问凭据；密钥保存在本机后端配置中。')), h('button', { type: 'button', className: 'ib-lit-link-close', 'aria-label': '关闭', onClick: () => setDatabaseOpen(false) }, '×')),
						h('div', { className: 'ib-db-body' },
							databaseCloud?.message ? h('div', { className: 'ib-db-cloud', 'data-matched': databaseCloud.matched ? 'true' : 'false', role: 'status', style: { flexWrap: 'wrap' } },
								h('span', { style: { flex: '1 1 200px' } }, databaseCloud.message),
								databaseCloud.status === 'access-code-required' ? h('input', {
									type: 'password',
									className: 'ib-db-input',
									style: { width: '160px', padding: '4px 8px', fontSize: '12px' },
									value: databaseAccessCode,
									placeholder: '输入实验室授权码',
									onChange: (event) => setDatabaseAccessCode(event.target.value)
								}) : null,
								h('button', { type: 'button', className: 'ib-lit-mini-btn', disabled: databaseSyncing, onClick: async () => {
									setDatabaseSyncing(true); setDatabaseMessage('');
									try {
										const req = { projectId, forceRefresh: true, ...(databaseCloud.status === 'access-code-required' && databaseAccessCode.trim() ? { accessCode: databaseAccessCode.trim() } : {}) };
										const synced = await call('search_tasks_database_keys', { request: req });
										setDatabaseKeys(synced?.keys || {});
										setDatabaseCloud(synced?.cloud || null);
										setDatabaseCloudAuthorized(synced?.cloudAuthorized || []);
										if (synced?.cloud?.status === 'authorized') setDatabaseAccessCode('');
										const tested = await call('search_tasks_test_databases', { request: { projectId } });
										setDatabaseStatus(Object.fromEntries((tested?.results || []).map((row) => [row.id, row])));
										setDatabaseMessage(synced?.cloud?.status === 'authorized' ? '实验室授权已生效' : '实验室授权状态已刷新');
									} catch (error) { setDatabaseMessage(error.message); }
									finally { setDatabaseSyncing(false); }
								} }, databaseSyncing ? '同步中…' : (databaseCloud.status === 'access-code-required' ? '验证授权' : '刷新授权'))) : null,
							[['scopus', 'Scopus / Elsevier'], ['wos', 'Web of Science'], ['openalex', 'OpenAlex'], ['semanticscholar', 'Semantic Scholar'], ['core', 'CORE'], ['pubmed', 'PubMed'], ['crossref', 'Crossref', true], ['arxiv', 'arXiv', true]].map(([id, name, keyless]) => h(DatabaseRow, {
								key: id, id, name, keyless, value: databaseKeys[id] || '', status: databaseStatus[id], cloudAuthorized: databaseCloudAuthorized.includes(id), call, projectId,
								onChange: (event) => setDatabaseKeys((previous) => ({ ...previous, [id]: event.target.value })),
								onSaved: async () => { const tested = await call('search_tasks_test_databases', { request: { projectId } }); setDatabaseStatus(Object.fromEntries((tested?.results || []).map((row) => [row.id, row]))); if (tested?.cloud) setDatabaseCloud(tested.cloud); if (Array.isArray(tested?.cloudAuthorized)) setDatabaseCloudAuthorized(tested.cloudAuthorized); },
								onMessage: setDatabaseMessage
							})),							databaseMessage ? h('div', { className: 'ib-db-message', role: 'status' }, databaseMessage) : null,
							h('div', { className: 'ib-db-actions' },
								h('button', { type: 'button', className: 'ib-lit-link-submit', disabled: databaseTesting, onClick: async () => {
									setDatabaseTesting(true); setDatabaseMessage('');
									try {
										const tested = await call('search_tasks_test_databases', { request: { projectId } });
										setDatabaseStatus(Object.fromEntries((tested?.results || []).map((row) => [row.id, row])));
										setDatabaseMessage('连接测试完成');
									} catch (error) { setDatabaseMessage(error.message); }
									finally { setDatabaseTesting(false); }
								} }, databaseTesting ? '测试中…' : '测试全部连接'))
					)
				)), document.body) : null,
				linkOpen && typeof document !== 'undefined' && document.body ? createPortal(h('div', { className: 'ib-lit-link-modal ib-db-modal-overlay', onClick: (event) => { if (event.target === event.currentTarget) setLinkOpen(false); } }, h('section', { className: 'ib-lit-link-dialog ib-db-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': '从链接导入文献', onClick: (event) => event.stopPropagation() }, h('header', { className: 'ib-lit-link-head' }, h('span', { className: 'ib-lit-link-icon' }, h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }, h('path', { d: 'M10 13a5 5 0 0 0 7.07 0l2-2a5 5 0 0 0-7.07-7.07l-1.1 1.1' }), h('path', { d: 'M14 11a5 5 0 0 0-7.07 0l-2 2a5 5 0 0 0 7.07 7.07l1.1-1.1' }))), h('div', { className: 'ib-lit-link-head-copy' }, h('h2', null, '从链接导入'), h('p', null, '支持 DOI、出版商链接或微信公众号文章链接')), h('button', { type: 'button', className: 'ib-lit-link-close', 'aria-label': '关闭', onClick: () => setLinkOpen(false) }, '×')), h('form', { className: 'ib-lit-link-form ib-db-body', onSubmit: submitLink }, h('label', { className: 'ib-lit-link-label', htmlFor: 'ib-lit-link-url' }, '文献链接'), h('div', { className: 'ib-lit-link-field' }, h('input', { id: 'ib-lit-link-url', type: 'text', required: true, autoFocus: true, value: linkUrl, placeholder: '粘贴 DOI 或文章链接', onChange: (event) => setLinkUrl(event.target.value) }), h('span', { className: 'ib-lit-link-divider', 'aria-hidden': 'true' }), h('button', { type: 'button', className: 'ib-lit-link-paste', onClick: async () => { try { const text = await navigator.clipboard.readText(); if (text) setLinkUrl(text.trim()); } catch { notify('无法读取剪贴板，请手动粘贴链接'); } } }, '▤ 粘贴')), h('div', { className: 'ib-lit-link-hint' }, '例如：10.xxxx/xxxxx 或 https://…'), linkError ? h('div', { className: 'ib-lit-link-error', role: 'alert' }, linkError) : null, h('footer', { className: 'ib-lit-link-actions' }, h('button', { type: 'button', className: 'ib-lit-link-cancel', onClick: () => setLinkOpen(false) }, '取消'), h('button', { type: 'submit', className: 'ib-lit-link-submit', disabled: linkBusy || !linkUrl.trim() }, linkBusy ? '正在解析…' : '开始解析 →'))))), document.body) : null,
				entryMenu ? h(ReadingContextMenu, { menu: entryMenu, onClose: closeEntryMenu, onDelete: deleteReports,
					extraItems: [{ label: entryMenu.reportIds.length > 1 ? `批量从浏览器获取正文（${entryMenu.reportIds.length} 篇）` : '从浏览器获取正文', onSelect: () => void batchCaptureReports(entryMenu.reportIds) }] }) : null,
				templatesOpen && typeof document !== 'undefined' && document.body ? createPortal(h('div', { className: 'ib-db-modal-overlay', role: 'presentation', onClick: (event) => { if (event.target === event.currentTarget) setTemplatesOpen(false); } }, h('section', { className: 'ib-lit-templates-dialog', role: 'dialog', 'aria-modal': 'true', onClick: (event) => event.stopPropagation() }, h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 20px', borderBottom: '1px solid var(--ib-hair)', flexShrink: 0 } }, h('b', null, '模板管理'), h('button', { type: 'button', className: 'ib-btn', style: { marginLeft: 'auto', flexShrink: 0 }, onClick: () => setTemplatesOpen(false) }, '关闭')), h('div', { style: { padding: '16px 20px', overflow: 'auto', flex: '1 1 auto', minHeight: 0 } }, h(TemplateLibrary, { call, projectId, sections: ['notes', 'proposal', 'skeleton', 'final', 'ppt'], onStartAgentChat: onRequestArtifact ? (prompt) => onRequestArtifact(prompt, true) : null, onCloseModal: () => setTemplatesOpen(false) })))), document.body) : null, previewNode,
				typeof document !== 'undefined' && document.body ? createPortal(h(LitOnboardingGuide, { stage: litGuideStage, active: Boolean(litGuideStage) && !litGuideBlocked, onFinish: finishLitGuide, onSkip: finishLitGuide }), document.body) : null);
			return h(React.Fragment, null, h("div", { className: "ib-lit", ref: literatureRoot },
				// ── 分组一：检索记录 ────────────────────────────────────────────────
				// 视觉改版：不再套「文献资料」外层大框与重复标题、不再写布局
				// 说明文字；分组标题 + 条目列表直接铺在内容区，靠留白与细分隔线区分。
				h("section", { className: "ib-lit-group ib-search-drop ib-literature-drop", key: "searches", 'data-dragging':risDragging?'true':undefined, 'aria-label':'检索记录，支持拖入 RIS',
					onDragEnter:event=>{if(pdfDragEvent(event)){risDragDepth.current++;setRisDragging(true);}},
					onDragOver:event=>{if(pdfDragEvent(event))event.dataTransfer.dropEffect='copy';},
					onDragLeave:event=>{if(pdfDragEvent(event)&&--risDragDepth.current<=0){risDragDepth.current=0;setRisDragging(false);}},
					onDrop:event=>{if(!pdfDragEvent(event))return;risDragDepth.current=0;setRisDragging(false);void importRisFiles(event.dataTransfer.files);}
				},
					h("div", { className: "ib-group-head" },
						h("h3", null, "检索记录"),
						h('button',{className:'ib-act',disabled:importingRis,onClick:()=>risPicker.current?.click()},importingRis?'正在导入…':'上传 RIS'),
						h('input',{type:'file',accept:'.ris',multiple:true,hidden:true,ref:risPicker,'aria-label':'上传检索 RIS',onChange:event=>void importRisFiles(event.target.files)}),
						h("span", { className: "ib-group-count" }, `${searches.length} 条`)),
					risDragging?h('div',{className:'ib-literature-drop-label',role:'status'},'松开以导入 RIS'):null,
					searches.length ? h("div", { className: "ib-lit-list" }, searches.slice().reverse().map((search) => {
						const resultCount = (search.results || []).length;
						const expanded = expandedSearch === search.id;
						return h("div", { className: "ib-lit-item", key: search.id },
						// 人工审核要求：点击检索条目不得跳转到对应对话，因此整行不再是可点区域。
						h("div", { className: "ib-lit-row" },
							h("div", { className: "ib-lit-main" },
								h("b", { className: "ib-lit-title" }, search.title || search.query || search.id),
								h("div", { className: "ib-lit-meta" }, `${resultCount} 篇 · ${search.importedRis ? "人工 RIS 导入 · " : ""}${(search.queries || [search.query]).filter(Boolean).length} 轮查询 · OA ${(search.results || []).filter((row) => row.isOa === true).length} · ${(search.sources || []).join("/") || "未知来源"}${(search.sourceFailures || []).length ? ` · ${search.sourceFailures.length} 个源降级` : ""} · ${when(search.updatedAt || search.createdAt)}`)),
							h("div", { className: "ib-lit-acts" },
								// 主入口只有一个：查看文献（= 展开本会话全部去重文献）
								h("button", { className: "ib-act", "data-kind": "accent", disabled: !resultCount, onClick: (event) => { event.stopPropagation(); setExpandedSearch((value) => value === search.id ? '' : search.id); }, title: "展开本会话的全部去重文献" }, expanded ? "收起文献" : "查看文献"),
								// 写综述 / 打开综述 / 导出 RIS / 删除全部平铺在右侧，不收起、不弹层。
								h("button", { className: "ib-act", "data-ready": search.review?.status === "ready" ? "true" : undefined, disabled: !!busy[`review:${search.id}`] || !resultCount, onClick: (event) => { event.stopPropagation(); void writeReview(search); }, title: search.review?.status === "ready" ? "已有综述：重新生成或覆盖提交" : "在当前课题工作区新建对话，按综述模板写这篇综述" }, busy[`review:${search.id}`] ? "…" : (search.review?.status === "ready" ? "重写综述" : "写综述")),
								search.review?.status === "ready" ? h("button", { className: "ib-act", "data-kind": "reading", "data-done": "true", onClick: (event) => { event.stopPropagation(); openReview(search, "report"); }, title: "打开综述报告（Markdown）" }, "打开综述") : null,
								search.reviewPresentation?.status === "ready" ? h("button", { className: "ib-act", "data-kind": "ppt", "data-done": "true", onClick: (event) => { event.stopPropagation(); openReview(search, "ppt"); }, title: "打开综述汇报 PPT" }, "打开综述 PPT") : null,
								h("button", { className: "ib-act", disabled: !!busy[`ris:${search.id}`] || !resultCount, onClick: (event) => { event.stopPropagation(); void risFor(search); }, title: "导出本会话去重文献的 RIS 并写入磁盘" }, busy[`ris:${search.id}`] ? "…" : "导出 RIS"),
								h("button", { className: "ib-act ib-act-danger", disabled: !!busy[`delete-search:${search.id}`], onClick: (event) => { event.stopPropagation(); deleteSearch(search); }, title: "删除这条检索记录" }, busy[`delete-search:${search.id}`] ? "…" : "删除"))
						),
						expanded ? h("div", { className: "ib-search-results", role: "list", "aria-label": `${search.title || "检索"}的全部文献` }, (search.results || []).map(paperCitation)) : null
					); })) : h("div", { className: "ib-lit-empty" }, "对话中的文献检索结果会按会话整理到这里。")
				),
				// ── 分组二：精读文献 ────────────────────────────────────────────────
				h("section", { className: "ib-lit-group ib-reading-drop ib-literature-drop", key: "reports", 'data-dragging':pdfDragging?'true':undefined, 'aria-label':'精读文献，支持拖入 PDF、DOCX',
					onDragEnter:event=>{if(pdfDragEvent(event)){dragDepth.current++;setPdfDragging(true);}},
					onDragOver:event=>{if(pdfDragEvent(event))event.dataTransfer.dropEffect='copy';},
					onDragLeave:event=>{if(pdfDragEvent(event)&&--dragDepth.current<=0){dragDepth.current=0;setPdfDragging(false);}},
					onDrop:event=>{if(!pdfDragEvent(event))return;dragDepth.current=0;setPdfDragging(false);void uploadPdfs(event.dataTransfer.files);}
				},
					h("div", { className: "ib-group-head" },
						h("h3", null, "精读文献"),
						h('button',{className:'ib-act',onClick:()=>pdfPicker.current?.click()},'上传文献'),
						h(ReadingLinkUpload,{projectId,onRequestArtifact,notify,onSubmitted:()=>setSelectedFolder('all')}),
						h('input',{ref:pdfPicker,type:'file',accept:'.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document',multiple:true,hidden:true,'aria-label':'上传精读文献',onChange:event=>void uploadPdfs(event.target.files)}),
						h('button',{className:'ib-act',onClick:createFolder},'+ 文件夹'),
						noteTemplates.length?h('select',{className:'ib-act','aria-label':'精读模板',title:'快速读懂使用的精读模板',value:noteTemplateId,onChange:event=>setNoteTemplateId(event.target.value),style:{maxWidth:190}},h('option',{value:''},'默认精读模板'),noteTemplates.map(row=>h('option',{key:row.id,value:row.id},row.name))):null,
						h('button',{className:'ib-act',onClick:()=>setTemplatesOpen(true),title:'管理文献精读、综述写作、申请书版式与 PPT 制作模板'},'模板管理'),
						h("span", { className: "ib-group-count" }, `${readingReports.length} 篇`)),
					rejectionNotices.length?h('div',{className:'ib-non-paper-notices'},rejectionNotices.map(notice=>h(NonPaperNotice,{key:notice.id,notice,onDismiss:dismissRejection}))):null,
					pdfDragging?h('div',{className:'ib-literature-drop-label',role:'status'},'松开以导入文献（PDF、DOCX）'):null,
					pdfUploads.filter(row=>!row.bundleId||!reports.some(report=>report.bundleId===row.bundleId)).map(row=>h('div',{key:row.id,className:'ib-lit-item ib-pdf-processing','data-intake-state':'uploading',role:'status','aria-busy':true},h(SpinSvg,null),h('div',null,h('b',null,row.name),h('div',null,'正在上传文献…')))),
					folderEditor?h('form',{className:'ib-folder-editor',style:{display:'flex',gap:8,marginBottom:12},onSubmit:event=>{event.preventDefault();void folderAction('tasks_reading_folder_save',folderEditor).then(ok=>{if(ok)setFolderEditor(null);});}},h('input',{value:folderEditor.name,maxLength:80,autoFocus:true,'aria-label':'文件夹名称',placeholder:'文件夹名称，例如：核酸递送',onChange:event=>setFolderEditor({...folderEditor,name:event.target.value})}),h('button',{className:'ib-act',type:'submit'},'保存文件夹'),h('button',{className:'ib-act',type:'button',onClick:()=>setFolderEditor(null)},'取消')):null,
					h('div',{className:'ib-reading-folders',style:{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12}},[{id:'all',name:'全部'},{id:'unfiled',name:'未分类'},...folders].map(folder=>h('button',{key:folder.id,className:'ib-act',...readingInteraction.folderProps(folder),'data-selected':selectedFolder===folder.id?'true':undefined,style:selectedFolder===folder.id?{background:'var(--ib-accent-soft)',color:'var(--ib-accent-ink)'}:undefined,onClick:()=>{readingInteraction.clear();setSelectedFolder(folder.id);}},`${folder.id==='all'?'':'📁 '}${folder.name} (${reports.filter(row=>folder.id==='all'||(folder.id==='unfiled'?!row.folderId:row.folderId===folder.id)).length})`)),folders.some(row=>row.id===selectedFolder)?h(React.Fragment,null,h('button',{className:'ib-act',onClick:()=>{setFolderEditor({id:selectedFolder,name:folders.find(row=>row.id===selectedFolder).name});}},'重命名'),h('button',{className:'ib-act',onClick:()=>{if(window.confirm('删除该分类文件夹？其中的文献将移到“未分类”，保留报告及归档文件。')){void folderAction('tasks_reading_folder_delete',{id:selectedFolder}).then(ok=>{if(ok)setSelectedFolder('unfiled');});}}},'删除文件夹')):null),
					filteredReports.length ? h("div", { className: "ib-lit-list",role:'listbox','aria-label':'精读文献条目','aria-multiselectable':true }, filteredReports.map((report) => {
						const presentation = presentationByReport[report.id];
						const bundle = bundleById[report.bundleId] || {};
						const intake=bundle.pdfIntake;
						if(['queued','running'].includes(intake?.status))return h('div',{className:'ib-lit-item ib-pdf-processing',key:report.id,'data-intake-state':intake.status,'data-bundle-id':bundle.id,role:'status','aria-busy':true},h(SpinSvg,null),h('div',null,h('b',null,intake.originalFileName),h('div',null,intake.stage+'…')));
						const awaitingPdf = bundle.acquisitionStatus === "awaiting-pdf";
						const hasMainText = !awaitingPdf && /\.(pdf|docx)$/i.test(bundle.pdfPath || '');
						const publisherUrl = bundle.doi
							? `https://doi.org/${encodeURIComponent(bundle.doi)}`
							: (() => {
								if (bundle.sourceType === "wechat" || !bundle.sourceUrl) return undefined;
								try {
									const url = new URL(bundle.sourceUrl);
									return url.protocol === "https:" ? url.href : undefined;
								} catch { return undefined; }
							})();
						// legacy source-map-only 行把 JSON 存在 pdfPath：不当作可下载 PDF。
						const bundlePdfUrl = bundle.pdfPath && /\.pdf$/i.test(bundle.pdfPath) ? `/api/lab-artifacts?kind=pdf&bundleId=${encodeURIComponent(bundle.id)}` : undefined;
						const bundleSiUrl = bundle.siPath ? `/api/lab-artifacts?kind=si&bundleId=${encodeURIComponent(bundle.id)}` : undefined;
						const bundleSiIsPdf = /\.pdf$/i.test(bundle.siPath || "");
						const bundleSiIsZip = /\.zip$/i.test(bundle.siPath || "");
						const openKey = (kind) => `${kind}:${report.id}`;
						/** 正文/SI 在侧栏阅读；期间显示"正在打开"，失败必须 toast，不得静默。 */
						const openEntryInSidebar = (event, kind, url) => {
							event.stopPropagation();
							if (opening[openKey(kind)]) return;
							setOpening((old) => ({ ...old, [openKey(kind)]: true }));
							void openReader({projectId,bundleId:bundle.id,kind})
								.catch((reason) => notify(`无法打开${kind === "pdf" ? "正文 PDF" : "SI PDF"}：${reason?.message ?? reason}`))
								.finally(() => setOpening((old) => { const next = { ...old }; delete next[openKey(kind)]; return next; }));
						};
						const downloadBundleFile = (event, url) => { event.stopPropagation(); void downloadVerifiedBinary(url).then((name) => notify(`已保存并校验 ${name}`)).catch((reason) => notify(reason.message)); };
						const revealBundleFile = (event, path) => { event.stopPropagation(); void revealSavedPathViaDesktop(path).catch((reason) => notify(reason.message)); };
						// 作者/期刊/年份/DOI 只放进详情，不再作为常驻状态行显示。
						const metadata = [
							(bundle.authors || []).length ? bundle.authors.join(", ") : null,
							bundle.journal,
							bundle.year,
							bundle.doi ? `DOI ${bundle.doi}` : null
						].filter(Boolean).join(" · ");
						// 中文副标题：没有译文时保留可识别的原标题，绝不编造译名。
						const zhTitle = report.titleZh || bundle.title || null;
						// 翻译、精读、PPT 保持固定名称，以完成产物决定按钮颜色。
						const readingDone = Boolean(report.docxPath);
						const translation=(bundle.translations??[]).filter(row=>row.kind==='pdf'&&(!bundle.pdfSha256||row.sourceSha256===bundle.pdfSha256)).at(-1);
						const translationDone = translation?.status === 'completed';
						const translationBusy = ['queued', 'running'].includes(translation?.status);
						const translationStarting = Boolean(busy[`translation:${bundle.id}`]);
						const readingBusy = Boolean(busy[`open-report:${report.id}`]);
						const pptDone = Boolean(presentation?.pptxPath);
						const pptBusy = Boolean(busy[`open-ppt:${report.id}`]);
						const paperName = report.titleZh || bundle.title || zhOf(report) || report.id;
						const readingPrompt = `请精读文献「${paperName}」（bundleId: ${report.bundleId || bundle.id || "未登记"}，reportId: ${report.id}）。先读取本课题已归档的 PDF/SI 和当前阅读笔记模板，按模板完成精读报告，并调用 lab_tasks_register_report 登记到该 reportId。`+(noteTemplateId?`\n使用阅读笔记模板：${noteTemplateId}（调用 lab_tasks_get_reading_inputs 时传 noteTemplateId，登记报告时沿用该模板）。`:'');
						const pptPrompt = `请为文献「${paperName}」（reportId: ${report.id}）制作汇报 PPT。先读取已归档 PDF/SI、已有精读报告和当前 PPT 模板，按模板生成 PPTX，并调用 lab_tasks_register_presentation 登记。`;
						const attention = literatureAttentionFor(progressTasks, report, bundle);
						return h("div", { className: "ib-lit-item", key: report.id, 'data-intake-state':intake?.status, 'data-bundle-id':bundle.id, 'data-attention': attention?.tone, ...readingInteraction.rowProps(report),
							onClick:(event)=>{readingInteraction.rowProps(report).onClick(event);if(event.ctrlKey||event.metaKey||event.shiftKey||event.target.closest('button,input,select,textarea,a,[contenteditable=true]'))return;openEntryConversation(readingConversationId(report,bundle),{kind:'reading',reportId:report.id,bundleId:bundle.id});} },
							attention ? h('span', { className: 'ib-lit-attention-badge', 'data-tone': attention.tone, title: attention.title, 'aria-label': attention.title }, '!') : null,
							// 同尺寸图标保持可见，窄容器将操作区移到标题下方。
							h("div", { className: "ib-lit-row" },
								h("div", { className: "ib-lit-main" },
									h("b", { className: "ib-lit-title ib-citation", title: shortOf(report) }, shortNode(report)),
									zhTitle ? h("div", { className: "ib-lit-zh", title: zhTitle }, zhTitle) : null,
									intake?.status==='failed'?h('div',{className:'ib-pdf-intake-error',role:'alert'},h('span',null,intake.error||'文献信息识别失败'),h('button',{className:'ib-act',disabled:!!busy['pdf-retry:'+bundle.id],onClick:()=>void run('pdf-retry:'+bundle.id,async()=>{await call('tasks_reading_pdf_retry',{request:{projectId,bundleId:bundle.id}});await onChanged?.();})},'重新识别')):null,
								),
								h("div", { className: "ib-lit-acts ib-reading-acts" },
									h("div", { className: "ib-reading-act-row", "data-row": "files" },
									// 次级操作：PDF / SI 一律是图标按钮——已归档点亮、未归档灰着，
									// 点灰的就去出版社页面布防捕获。不写字（原来的样式）。
									h("button", {
										className: "ib-icon-btn", "data-ready": bundlePdfUrl ? "true" : "false", "data-opening": opening[openKey("pdf")] ? "true" : undefined,
										disabled: !!opening[openKey("pdf")],
										title: opening[openKey("pdf")] ? "正在打开正文 PDF…" : (bundlePdfUrl
											? "在侧栏阅读正文 PDF"
											: (publisherUrl ? "尚未获取原文 · 点击前往出版社页面并布防捕获下载" : "尚未获取原文 · 未登记 DOI/出版社页面")),
										onClick: (event) => bundlePdfUrl ? openEntryInSidebar(event, "pdf", bundlePdfUrl) : armCaptureFor(event, bundle, "pdf"), "aria-label": "正文 PDF / 获取原文"
									}, h(BookSvg, null)),
									h("button", {
										className: "ib-icon-btn", "data-ready": bundleSiUrl ? "true" : "false", "data-opening": opening[openKey("si")] ? "true" : undefined,
										disabled: !!opening[openKey("si")],
										title: opening[openKey("si")] ? "正在打开 SI…" : (bundleSiUrl
											? "在侧栏打开 SI 补充材料"
											: (publisherUrl ? "尚未获取 SI · 点击前往出版社页面并布防捕获下载" : "尚未获取 SI · 未登记 DOI/出版社页面")),
										onClick: (event) => bundleSiUrl ? openEntryInSidebar(event, "si", bundleSiUrl) : armCaptureFor(event, bundle, "si"), "aria-label": "SI 补充材料 / 获取 SI"
									}, h(SiSvg, null)),
									// 简介（约 200 字，篇幅要求是给 Agent 的，不写进按钮文案）。
									h("button", { className: "ib-icon-btn", 'aria-label':report.id in overview?'收起简介':'简介', 'aria-expanded':report.id in overview, 'aria-busy':!!busy[`ov:${report.id}`], 'data-active':report.id in overview?'true':undefined, disabled: !!busy[`ov:${report.id}`], onClick: () => void openOverview(report), title: report.id in overview?'收起简介':awaitingPdf ? "展开已提取的元数据摘要" : "展开文献概览" }, busy[`ov:${report.id}`] ? h(SpinSvg,null) : h(OverviewSvg,null))
									),
									h("div", { className: "ib-reading-act-row", "data-row": "artifacts" },
									h('button', {
										className: 'ib-icon-btn', 'aria-label':'翻译', 'data-kind': 'translation', 'data-done': translationDone ? 'true' : 'false', 'data-busy': translationBusy ? 'true' : undefined,
										'aria-busy': translationBusy || translationStarting, disabled: !bundlePdfUrl || translationBusy || translationStarting, onClick: (event) => void startTranslation(event, bundle),
										title: translationBusy ? '翻译进行中，可在文献详情查看进度' : translationDone ? '在侧栏阅读已完成的中文译文' : '全文翻译并在侧栏进行中文/双栏对照阅读'
									}, translationBusy ? h(SpinSvg, null) : h(TranslateSvg,null)),
									h("button", {
										className: "ib-icon-btn", "aria-label":"精读", "data-kind": "reading", "data-done": readingDone ? "true" : "false", "data-busy": readingBusy ? "true" : undefined, "aria-busy": readingBusy,
										disabled: !hasMainText || readingBusy,
										onClick: () => readingDone ? openPreview({ kind: "report", report }) : void onRequestArtifact(readingPrompt,true,undefined,undefined,{reportId:report.id}).catch(()=>{}),
										title: !hasMainText ? "请先上传或获取论文正文，再进行精读" : readingDone ? "打开已生成的精读报告" : "立即发送精读任务到科研助手"
									}, readingBusy ? h(SpinSvg, null) : h(ReadingNoteSvg,null)),
									h("button", {
										className: "ib-icon-btn", "aria-label":"PPT", "data-kind": "ppt", "data-done": pptDone ? "true" : "false", "data-busy": pptBusy ? "true" : undefined, "aria-busy": pptBusy,
										disabled: !hasMainText || pptBusy,
										onClick: () => pptDone ? openPreview({ kind: "ppt", report, presentation }) : void onRequestArtifact(pptPrompt,true,undefined,undefined,{reportId:report.id}).catch(()=>{}),
										title: !hasMainText ? "请先上传或获取论文正文，再制作 PPT" : pptDone ? "打开已生成的汇报 PPT" : "立即发送 PPT 任务到科研助手"
									}, pptBusy ? h(SpinSvg, null) : h(PresentationSvg,null)),
									h(EntryConversationButton,{sessionId:readingConversationId(report,bundle),onOpen:sessionId=>onOpenConversation(sessionId,{kind:'reading',reportId:report.id,bundleId:bundle.id}),notify})
									)
								)
							),
							captureHintNode(bundle.id) || ((opening[openKey("pdf")] || opening[openKey("si")]) ? h("div", { className: "ib-capture-hint" }, `正在在外部 Microsoft Edge 中打开${opening[openKey("pdf")] ? "正文 PDF" : "SI PDF"}…`) : null),
							// 详情：作者/期刊/年份/DOI + 概览，全部按需展开，不占常驻空间。
							report.id in overview ? h("div", { className: "ib-lit-overview" },
								metadata ? h("small", { className: "ib-lit-overview-meta" }, metadata) : null,
								h("b", null, awaitingPdf ? "已提取的元数据摘要" : "文献概览（约 200 字）"),
								overview[report.id] ?? "加载中…",
								h("small", { className: "ib-lit-overview-time" }, `登记于 ${when(report.createdAt)}`)) : null
						);
					})) : !pdfUploads.length?h("div", { className: "ib-lit-empty" }, "尚无精读条目。上传或拖入 PDF，或在对话中登记文献。") : null
				)
			), entryMenu?h(ReadingContextMenu,{menu:entryMenu,onClose:closeEntryMenu,onDelete:deleteReports}):null, templatesOpen?h('div',{role:'presentation',onClick:event=>{if(event.target===event.currentTarget)setTemplatesOpen(false);},style:{position:'fixed',inset:0,zIndex:9000,display:'grid',placeItems:'center',background:'rgba(15,23,42,0.35)',padding:'24px',WebkitAppRegion:'no-drag'}},h('section',{role:'dialog','aria-modal':'true','aria-label':'文献模板管理','data-literature-templates':true,style:{width:'min(1020px,68vw)',height:'65vh',maxHeight:'65vh',display:'flex',flexDirection:'column',overflow:'hidden',background:'var(--ib-bg)',border:'1px solid var(--ib-line)',borderRadius:'14px',padding:0,boxSizing:'border-box',WebkitAppRegion:'no-drag'}},h('div',{style:{display:'flex',alignItems:'center',gap:8,padding:'12px 20px',borderBottom:'1px solid var(--ib-hair)',flex:'0 0 auto',WebkitAppRegion:'no-drag'}},h('div',{style:{fontSize:12,color:'rgba(18,60,51,.72)'}},'iBM Lab / 文献阅读 / 模板管理'),h('button',{type:'button',className:'ib-btn','data-primary':true,'aria-label':'关闭','title':'关闭',onPointerDown:event=>{event.preventDefault();event.stopPropagation();setTemplatesOpen(false);},onClick:event=>{event.stopPropagation();setTemplatesOpen(false);},style:{marginLeft:'auto',height:34,padding:'0 18px',borderRadius:8,fontSize:12.5,lineHeight:1,WebkitAppRegion:'no-drag'}},'关闭')),h('div',{style:{flex:1,minHeight:0,overflow:'auto',padding:'16px 20px',WebkitAppRegion:'no-drag'}},h(TemplateLibrary,{call,projectId,sections:['notes','proposal','skeleton','final','ppt'],onStartAgentChat:onRequestArtifact?(prompt)=>onRequestArtifact(prompt,true):null,onCloseModal:()=>setTemplatesOpen(false)})))):null, previewNode);
		}
