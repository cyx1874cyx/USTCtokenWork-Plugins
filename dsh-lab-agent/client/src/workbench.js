import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { h } from './h.js';
import { Project } from './components-project.js';
import { Templates } from './components-templates.js';
import { useProjectViewValue } from './project-view-state.js';
import { currentDesktopSessionId } from './desktop-client.js';
import { BRAND_ICON } from './brand-icon.js';
import { chooseProjectFile, createProjectFile } from './project-file-home.js';
import { ProjectOverview, CreateProjectModal } from './project-overview.js';
import { addConversationDrop, isFileDrag } from './workbench-file-drop.js';
import {KnowledgePanel} from './components-knowledge.js';
import {taskEntryIdentity} from './project-task-session.js';
import {listWorkbenchModules, subscribeWorkbenchModules} from './module-registry.js';
import {subscribePluginSwitches, isPluginEnabled, hydratePluginSwitches, setPluginEnabled} from './plugin-switches.js';
import {enterNormalMode} from './mode.js';
import {WorkbenchAccount} from './workbench-account.js';
import {OnboardingGuide} from './onboarding-guide.js';
import {markOnboardingStageDone, shouldAutoStartStage} from './onboarding-state.js';

export const WORKBENCH_MODULES = [
 { id: 'literature', label: '文献阅读', icon: 'book', caption: '检索、阅读与整理研究文献' },
 { id: 'knowledge', label: 'RAG 知识库', icon: 'layers', caption: '基于知识库资料回答，支持连续追问与来源核对' },
 { id: 'reagents', label: '试剂管理', icon: 'flask', caption: '化学试剂、生物试剂与细胞清单检索' },
 { id: 'characterization', label: '核磁解析', icon: 'wave', caption: '核磁数据、结构与谱图解析' },
 { id: 'plotting', label: '科研绘图', icon: 'chart', caption: 'Python 科研绘图、AI 局部修改与导出' },
 { id: 'polishing', label: '论文润色', icon: 'pen', caption: '功能规划中' },
];
const paths = {
 book: 'M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H4V4Zm9 3a3 3 0 0 1 3-3h5v15h-4a4 4 0 0 0-4 2',
 layers: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 flask: 'M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
 file: 'M14 3H5v18h14V8l-5-5Zm0 0v6h5M8 13h8M8 17h6',
 wave: 'M2 13h4l2-8 3 15 3-17 3 12h5',
 chart: 'M4 3v17h17M7 15l4-5 4 3 5-8',
 route: 'M5 3v10a4 4 0 0 0 4 4h10M15 13l4 4-4 4M5 9h14M15 5l4 4-4 4',
 pen: 'm4 16 12-12 4 4L8 20l-5 1 1-5ZM13 7l4 4',
 home: 'M3 11 12 3l9 8M5 10v10h14V10',
};
function Icon({ name }) {
 return h('svg', { viewBox: '0 0 24 24', width: 19, height: 19, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[name] || paths.file }));
}

// 宿主侧栏「科研模式」入口的镜像：同样的两行结构与留白，只换文案。
function NormalModeSwitch() {
 const [hover, setHover] = useState(false);
 return h('button', {
  type: 'button', className: 'ib-wb-mode-switch', title: '普通模式', 'aria-label': '普通模式', 'data-shell-mode': 'normal', 'data-onboarding-target': 'mode-switch',
  onClick: enterNormalMode,
  onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false),
  style: { display: 'flex', alignItems: 'center', gap: 10, width: 'calc(100% - 16px)', margin: '2px 8px 4px', boxSizing: 'border-box', padding: '6px 8px',
   border: 0, borderRadius: 8, cursor: 'pointer', font: 'inherit', textAlign: 'left',
   background: hover ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent', color: 'var(--dsw-alias-label-primary)' },
 },
  h('span', { style: { display: 'flex', color: 'var(--dsw-alias-state-business-primary)' } }, h(Icon, { name: 'home' })),
  h('span', { className: 'ib-wb-mode-copy', style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 } },
   h('span', { style: { fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, '普通模式'),
   h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, '回到词元工坊普通界面')));
}

/** 解析宿主原生文件夹打开器：优先 DSH 0.3+ 的 desktopFiles.open，回退 0.2.x 的 session.openWorkspacePath。 */
export function resolveNativeFolderOpener(ctx) {
 let desktopFiles = null;
 try { desktopFiles = ctx?.get?.('remote.desktopFiles') ?? ctx?.remote?.desktopFiles ?? null; } catch { /* 旧宿主没有该服务。 */ }
 if (typeof desktopFiles?.open === 'function') {
  return (request, signal) => desktopFiles.open(request, signal);
 }
 let session = null;
 try { session = ctx?.get?.('remote.session') ?? ctx?.remote?.session ?? null; } catch { /* 旧宿主没有该服务。 */ }
 if (typeof session?.openWorkspacePath === 'function') {
  return (request, signal) => session.openWorkspacePath(request, signal);
 }
 return null;
}

// This controller is also the destination of existing project/desktop entry points.
// UI state stays in React; the host's conversation and resource slots stay resident.
export function createWorkbenchController() {
 let project = null;
 const storageKey = 'ib-workbench:last-project';
 try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && typeof saved.id === 'string' && typeof saved.name === 'string') project = saved;
 } catch { /* Storage is optional; the real project is loaded by its id. */ }
 const listeners = new Set();
 const chatListeners = new Set();
 return {
  get: () => project,
  open(value) {
   project = value;
   try { if (value) localStorage.setItem(storageKey, JSON.stringify({ id: value.id, name: value.name || value.id })); else localStorage.removeItem(storageKey); } catch { /* Keep the in-memory selection. */ }
   for (const listener of listeners) listener(project);
  },
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  showChat() { for(const listener of chatListeners)listener(); },
  onShowChat(listener) { chatListeners.add(listener);return()=>chatListeners.delete(listener); },
 };
}

function PolishingPlaceholder() {
 return h('section', { className: 'ib-wb-writing' },
  h('h2', null, '论文润色'),
  h('p', null, '此功能正在规划中，暂不可用。'));
}

/**
 * 设置类弹窗：模板管理、插件设置共用。
 * 点击遮罩或 Esc 关闭，避免把工作台整页顶掉。
 */
function SettingsModal({ title, onClose, children }) {
 useEffect(() => {
  const onKey = event => { if (event.key === 'Escape') onClose(); };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
 }, [onClose]);
 return h('div', { role: 'presentation', onClick: event => { if (event.target === event.currentTarget) onClose(); }, style: { position: 'fixed', inset: 0, zIndex: 9000, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,0.35)', padding: '24px' } },
  h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, 'data-settings-modal': title, style: { width: 'min(1080px,92vw)', maxHeight: 'calc(100vh - 48px)', overflow: 'auto', background: 'var(--ib-bg)', border: '1px solid var(--ib-line)', borderRadius: '14px', padding: '16px 20px', boxSizing: 'border-box', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' } },
   h('header', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' } }, h('h2', { style: { margin: 0 } }, title), h('button', { className: 'ib-btn', 'data-modal-close': true, onClick: onClose }, '关闭')),
   h('div', { 'data-plugin-settings-page': title === '插件设置' ? true : undefined }, children)));
}

/**
 * 可选功能：左侧研究工具底部的「+」打开。
 * 右栏是未添加功能，点击加入左侧；左栏点击移回右侧，拖动可调整顺序。
 * 所有变更都是硬启停（改写 profile 装配），关闭时询问是否立即重启。
 */
function OptionalFeatures({ call, onClose, onChange, onAdd, installingId }) {
 const [data, setData] = useState(null);
 const [error, setError] = useState('');
 const [busy, setBusy] = useState(false);
 const [dirty, setDirty] = useState(false);
 const [askRestart, setAskRestart] = useState(false);
 const [restarting, setRestarting] = useState(false);
 const [dragId, setDragId] = useState(null);
 useEffect(() => {
  let alive = true;
  Promise.resolve(call('plugins_list')).then(value => { if (alive) setData(value); }).catch(reason => { if (alive) setError(reason.message); });
  return () => { alive = false; };
 }, [call]);
 const added = data?.plugins.filter(row => row.enabled) ?? [];
 const optional = data?.plugins.filter(row => !row.enabled) ?? [];
 const mutate = async (method, payload) => {
  setBusy(true); setError('');
  try { const value = await call(method, payload); setData(value); onChange?.(value); setDirty(true); }
  catch (reason) { setError(reason.message); }
  finally { setBusy(false); }
 };
 const close = () => { if (dirty) setAskRestart(true); else onClose(); };
 const restart = async () => {
  setRestarting(true);
  try { if (globalThis.desktopNext?.command) { await globalThis.desktopNext.command({ type: 'restart' }); return; } } catch { /* fall through */ }
  globalThis.location.reload();
 };
 const reorderBefore = targetId => {
  const ids = added.map(row => row.id);
  const from = ids.indexOf(dragId);
  const to = ids.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return undefined;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  return ids;
 };
 const add = async row => {
  await onAdd?.(row);
  try { const value = await call('plugins_list'); setData(value); onChange?.(value); } catch { /* 结果已由工作台提示。 */ }
 };
 const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '12px 14px', border: '1px solid var(--ib-line)', borderRadius: '10px', background: 'var(--ib-panel)', cursor: 'pointer', textAlign: 'left', width: '100%', color: 'var(--ib-text)', font: 'inherit' };
 return h('div', { role: 'presentation', onClick: event => { if (event.target === event.currentTarget) close(); }, style: { position: 'fixed', inset: 0, zIndex: 9000, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,0.35)', padding: '24px' } },
  h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '可选功能', 'data-optional-features-modal': true, style: { width: 'min(900px,94vw)', maxHeight: 'calc(100vh - 48px)', overflow: 'auto', background: 'var(--ib-bg)', border: '1px solid var(--ib-line)', borderRadius: '14px', padding: '16px 20px', boxSizing: 'border-box', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' } },
   h('header', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' } }, h('h2', { style: { margin: 0 } }, '可选功能'), h('button', { className: 'ib-btn', 'data-modal-close': true, disabled: busy, onClick: close }, '完成')),
   h('p', { style: { margin: '0 0 14px', color: 'var(--ib-soft)', fontSize: '14px' } }, '点击右侧功能添加到左侧；点击左侧移回右侧；拖动左侧条目可调整顺序。所有更改在重启应用后生效。'),
   error ? h('p', { role: 'alert', className: 'ib-error' }, error) : null,
   h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: '18px' } },
    h('div', null,
     h('h3', { style: { margin: '0 0 10px', fontSize: '15px' } }, `已添加（${added.length}）`),
     h('div', { style: { display: 'grid', gap: '8px' } }, added.length === 0 ? h('p', { style: { color: 'var(--ib-soft)' } }, '还没有添加功能') : added.map(row => h('div', {
      key: row.id, draggable: true, 'data-added': row.id,
      onDragStart: () => setDragId(row.id),
      onDragOver: event => event.preventDefault(),
      onDrop: event => { event.preventDefault(); const order = reorderBefore(row.id); if (order) void mutate('plugins_set_order', { order }); setDragId(null); },
      onDragEnd: () => setDragId(null),
      onClick: () => void mutate('plugins_set_enabled', { id: row.id, enabled: false }),
      style: { ...rowStyle, opacity: dragId === row.id ? 0.5 : 1, cursor: 'grab' }
     }, h('span', null, h('b', null, row.name, row.currentVersion ? h('small', { style: { marginLeft: '6px', fontWeight: 400, color: 'var(--ib-soft)' } }, `v${row.currentVersion}`) : null), h('small', { style: { display: 'block', color: 'var(--ib-soft)' } }, row.detail)), h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 } }, row.updateAvailable ? h('button', { type: 'button', className: 'ib-btn', 'data-primary': true, disabled: busy || installingId === row.id, onClick: event => { event.stopPropagation(); void add(row); } }, installingId === row.id ? '更新中…' : `更新到 ${row.availableVersion}`) : null, h('span', { style: { color: 'var(--ib-soft)', fontSize: '13px' } }, '移除')))))),
    h('div', null,
     h('h3', { style: { margin: '0 0 10px', fontSize: '15px' } }, `可选功能（${optional.length}）`),
     h('div', { style: { display: 'grid', gap: '8px' } }, optional.length === 0 ? h('p', { style: { color: 'var(--ib-soft)' } }, '全部功能都已添加') : optional.map(row => {
      const installing = installingId === row.id;
      return h('button', {
       key: row.id, type: 'button', 'data-optional': row.id, disabled: busy || installing,
       onClick: () => void add(row),
       style: rowStyle
      }, h('span', null, h('b', null, row.name), h('small', { style: { display: 'block', color: 'var(--ib-soft)' } }, row.detail)), h('span', { style: { color: 'var(--ib-accent-ink)' } }, installing ? '添加中…' : '添加'));
     })))),
   askRestart ? h('div', { role: 'presentation', style: { position: 'fixed', inset: 0, zIndex: 9100, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,0.45)', padding: '24px' } },
    h('section', { role: 'alertdialog', 'aria-label': '是否立即重启', 'data-restart-prompt': true, style: { width: 'min(420px,92vw)', background: 'var(--ib-bg)', borderRadius: '12px', padding: '20px', border: '1px solid var(--ib-line)', boxShadow: '0 16px 40px rgba(0,0,0,0.3)' } },
     h('h3', { style: { marginTop: 0 } }, '可选功能已更新'),
     h('p', null, '更改需要重启应用后生效。是否立即重启？'),
     h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'flex-end' } },
      h('button', { className: 'ib-btn', disabled: restarting, onClick: () => { setAskRestart(false); onClose(); } }, '稍后'),
      h('button', { className: 'ib-btn', 'data-primary': true, disabled: restarting, onClick: () => void restart() }, restarting ? '正在重启…' : '立即重启')))) : null));
}

export function Workbench({ renderSlot, usePanelInfo, runtime, hostFallback = false }) {
 const { controller, call, ctx, layout, sidebarRight, launchProject, deleteProject } = runtime;
 const [project, setProject] = useState(controller.get);
 const [moduleId, setModuleId] = useProjectViewValue(project?.id || '_home', 'workbench-module', 'literature');
 // 最近课题只持久化 id 和名称；重新进入时补全工作区路径等完整信息。
 useEffect(() => {
  if (!project?.id || project.workspacePath) return;
  let alive = true;
  call('projects_get', { request: { id: project.id } })
   .then(value => { if (alive && value?.project) controller.open(value.project); else if (alive && value && !value.project) controller.open(null); })
   .catch(reason => { if (alive && /not found/i.test(String(reason?.message ?? reason))) controller.open(null); });
  return () => { alive = false; };
 }, [controller, call, project?.id, project?.workspacePath]);
 // 首次打开且尚未选择课题时，自动选中默认项目空间（或首个已有课题），让研究工具立即可用。
 useEffect(() => {
  if (project?.id) return;
  let alive = true;
  call('projects_list')
   .then(value => {
    if (!alive || currentProject.current) return;
    const rows = Array.isArray(value?.projects) ? value.projects : [];
    const target = rows.find(row => row.id?.startsWith('project-default-') || row.name === '默认项目空间') || rows[0];
    if (target) controller.open(target);
   })
   .catch(() => {});
  return () => { alive = false; };
 }, [controller, call, project?.id]);
 // 插件自带模块（由各自 client bundle 通过注册表登记）。
 // 默认内置优先；插件声明 override:true 时接管同名内置页面（迁移期语义）。
 const [pluginModules, setPluginModules] = useState(() => listWorkbenchModules());
 const [pluginOrder, setPluginOrder] = useState([]);
 useEffect(() => subscribeWorkbenchModules(() => setPluginModules(listWorkbenchModules())), []);
 // 软启停：切换后立即重算可见模块（隐藏/恢复入口）。
 useEffect(() => subscribePluginSwitches(() => setPluginModules(listWorkbenchModules())), []);
 // 可选功能（子插件）的启用状态与顺序来自宿主；首屏缓存只用于避免闪烁。
 useEffect(() => {
  let alive = true;
  Promise.resolve(call('plugins_list')).then(value => {
   if (!alive || !value) return;
   hydratePluginSwitches(value.plugins);
   setPluginRows(Array.isArray(value.plugins) ? value.plugins : []);
   setPluginOrder(Array.isArray(value.order) ? value.order : []);
  }).catch(() => {});
  return () => { alive = false; };
 }, [call]);
 const pluginById = new Map(pluginModules.map(item => [item.id, item]));
 // 软停用的插件连同其接管的内置页面一起隐藏（避免"停用后仍是旧版页面"的错觉）。
 const MODULE_PLUGINS = { literature: 'literature', knowledge: 'knowledge', reagents: 'reagents', characterization: 'nmr', plotting: 'plotting', polishing: 'polishing' };
 const allModules = [
  ...WORKBENCH_MODULES.map(builtin => pluginById.get(builtin.id)?.override === true ? pluginById.get(builtin.id) : builtin),
  ...pluginModules.filter(item => !WORKBENCH_MODULES.some(builtin => builtin.id === item.id))
 ].filter(item => !MODULE_PLUGINS[item.id] || isPluginEnabled(MODULE_PLUGINS[item.id]))
  .sort((left, right) => {
   const indexOf = item => { const id = MODULE_PLUGINS[item.id] ?? item.id; const index = pluginOrder.indexOf(id); return index < 0 ? 999 : index; };
   return indexOf(left) - indexOf(right);
  });
 const module = allModules.find(item => item.id === moduleId) || allModules[0] || WORKBENCH_MODULES[0];
 const pluginPanel = pluginModules.find(item => item.id === module.id && typeof item.render === 'function' && (item.override === true || !WORKBENCH_MODULES.some(builtin => builtin.id === item.id)));
 const pageTitle = project ? module.label : '科研项目';
 const [chatHidden, setChatHidden] = useProjectViewValue('_layout', 'chat-hidden', false);
 const [overview, setOverview] = useState(true);
 const [workspaceEntered, setWorkspaceEntered] = useState(false);
 const [pluginRows, setPluginRows] = useState([]);
 const [createOpen, setCreateOpen] = useState(false);
 const [notice, setNotice] = useState('');
 const [installingId, setInstallingId] = useState('');
 const [installRestart, setInstallRestart] = useState(false);
 const [installRestarting, setInstallRestarting] = useState(false);
 const overviewActive = overview || !project;
 useEffect(() => { if (!overviewActive) setWorkspaceEntered(true); }, [overviewActive]);
 const installedPlugins = new Set(pluginRows.filter(row => row.installed).map(row => row.id));
 const navModules = pluginRows.length ? allModules.filter(item => { const key = MODULE_PLUGINS[item.id]; return !key || installedPlugins.has(key); }) : allModules;
 const [chatWidth, setChatWidth] = useProjectViewValue('_layout', 'chat-width', 380);
 const [templates, setTemplates] = useState(false);
 const [optionalOpen, setOptionalOpen] = useState(false);
 const [activeGuide, setActiveGuide] = useState(null);
 const [openingProject, setOpeningProject] = useState(false);
 const [chatDragging, setChatDragging] = useState(false);
 const [resourceWidth, setResourceWidth] = useState(800);
 const [error, setError] = useState('');
 const [selection, setSelection] = useState('');
 const [knowledgeHeaderTarget,setKnowledgeHeaderTarget]=useState(null);
 const [plottingHeaderTarget,setPlottingHeaderTarget]=useState(null);
 const [characterizationHeaderTarget,setCharacterizationHeaderTarget]=useState(null);
 const [literatureHeaderTarget,setLiteratureHeaderTarget]=useState(null);
 const centerRef = useRef(null);
 // 开始页与模块页共用一个滚动容器，切换后回到顶部，避免沿用上一页的滚动位置。
 useEffect(() => {
  const frame = requestAnimationFrame(() => {
   const content = centerRef.current?.querySelector('.ib-wb-content:not([hidden])');
   if (content) content.scrollTop = 0;
  });
  return () => cancelAnimationFrame(frame);
 }, [overviewActive, moduleId]);
 const activePanel = usePanelInfo(info => info.activePanelId);
 const knowledgeActive=Boolean(project&&module.id==='knowledge'&&!templates&&!activePanel);
 const chatVisible=Boolean(project)&&!overviewActive&&!chatHidden&&!knowledgeActive;
 const [activeSessionId,setActiveSessionId]=useState(()=>currentDesktopSessionId(ctx.sessions));
 useEffect(()=>ctx.sessions.list.subscribe(()=>setActiveSessionId(currentDesktopSessionId(ctx.sessions))),[ctx]);
 const currentProject = useRef(project);
 currentProject.current = project;
 useEffect(() => controller.subscribe(setProject), [controller]);
 useEffect(() => controller.onShowChat(()=>setChatHidden(false)), [controller,setChatHidden]);
 useEffect(() => {
  const hide = () => setChatHidden(true);
  window.addEventListener('ibm-lab:hide-chat', hide);
  return () => window.removeEventListener('ibm-lab:hide-chat', hide);
 }, [setChatHidden]);
 useEffect(() => {
  const originalTitle = document.title;
  document.title = 'iBM Lab';
  let revision = 0;
  let lastSession;
  let initialized = false;
  const resolveProject = async () => {
   if (!currentProject.current) return;
   const sessionId = currentDesktopSessionId(ctx.sessions);
   if (initialized && sessionId === lastSession) return;
   initialized = true; lastSession = sessionId;
   const current = ++revision;
   if (!sessionId) return;
   try {
    const result = await call('projects_by_session', { request: { sessionId } });
    if (current !== revision || !currentProject.current) return;
    if (result.project?.id && result.project.id !== currentProject.current?.id) controller.open(result.project);
   } catch { /* An unbound conversation must remain usable. */ }
  };
  void resolveProject();
  const unsubscribe = ctx.sessions.list.subscribe(() => { void resolveProject(); });
  return () => { revision++; unsubscribe(); if (document.title === 'iBM Lab') document.title = originalTitle; };
 }, [controller, ctx, call]);
 useEffect(() => {
  const element = centerRef.current;
  const observer = new ResizeObserver(entries => setResourceWidth(Math.round(entries[0].contentRect.width)));
  observer.observe(element);
  return () => observer.disconnect();
 }, []);
 // 宿主关闭侧栏时立刻撤掉 data-sidebar-right-open，但面板本身还在用 0.3s 平移滑出。
 // 这里留住分栏，让面板从右侧列内滑走，而不是先跳成整页再滑动。
 useEffect(() => {
  const root = centerRef.current;
  if (!root) return;
  const isOpen = () => root.querySelector('[data-sidebar-right-panel][data-sidebar-right-open="true"]') !== null;
  let timer = 0;
  let open = isOpen();
  if (open) root.dataset.ibGuide = 'open';
  const sync = () => {
   const next = isOpen();
   if (next === open) return;
   open = next;
   clearTimeout(timer);
   if (open) { root.dataset.ibGuide = 'open'; return; }
   root.dataset.ibGuide = 'closing';
   const panel = root.querySelector('[data-sidebar-right-panel]');
   const raw = panel ? getComputedStyle(panel).getPropertyValue('--ds-transition-duration-slow').trim() : '';
   const ms = raw.endsWith('ms') ? parseFloat(raw) : raw.endsWith('s') ? parseFloat(raw) * 1000 : 300;
   timer = setTimeout(() => { if (root.dataset.ibGuide === 'closing') delete root.dataset.ibGuide; }, (Number.isFinite(ms) ? ms : 300) + 40);
  };
  const observer = new MutationObserver(sync);
  observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['data-sidebar-right-open'] });
  return () => {
   clearTimeout(timer);
   delete root.dataset.ibGuide;
   observer.disconnect();
  };
 }, []);
 useEffect(() => { setSelection(''); }, [project?.id, module.id]);
 const closeResources = useCallback(() => {
  if (sidebarRight.isExpanded()) sidebarRight.toggleExpanded();
 }, [sidebarRight]);
 const navigate = id => {
  layout.selectPanel(null); closeResources(); setTemplates(false); setModuleId(id); if (['literature', 'characterization', 'plotting'].includes(id)) setProjectTab(id); setError(''); setNotice(''); setOverview(false); setWorkspaceEntered(true);
 };
 const onTask = async (target, options = {}) => {
  setOverview(false);
  const keepChatClosed = Boolean(options.keepChatClosed) && chatHidden;
  if (!options.keepChatClosed) setChatHidden(false);
  setError('');
  const context = `当前课题：${target.name || target.id}（${target.id}）。当前工作区：${module.label}。\n`;
  try {
   return await launchProject(target, { ...options, freshSession: !taskEntryIdentity(options), prompt: context + (options.prompt || '请先读取课题工作区中的「项目记忆.md」，协助我继续当前工作。') });
  } finally {
   // 条目点击只切换会话：对话原本收起时，启动流程结束后仍保持收起。
   if (keepChatClosed) setChatHidden(true);
  }
 };
 const openKnowledgeChat=async(settings,{fresh=false}={})=>{
  if(!fresh){
   const saved=await call('knowledge_chat_state',{request:{projectId:project.id}});
   if(saved.sessionId){
    try{return await ctx.sessions.using(saved.sessionId,{source:'controllerOperation'},async()=>{ctx.uiWorkspace.openSession(saved.sessionId);return saved;});}
    catch { /* A deleted conversation is replaced with a new knowledge session. */ }
   }
  }
  const created=await launchProject(project,{freshSession:true,preserveDraft:true,knowledge:settings});
  return call('knowledge_chat_state',{request:{projectId:project.id,sessionId:created.sessionId}});
 };
 const openProject = async target => {
  layout.selectPanel(null); closeResources(); setTemplates(false); setError(''); setNotice(''); setOpeningProject(true); setOverview(false);
  try { await launchProject(target, { reuseCurrent: true, preserveDraft: true }); }
  catch (reason) { setError(reason.message); }
  finally { setOpeningProject(false); }
 };
 const openAssistantChat = async () => {
  if (!project) { setError('请先打开或新建课题，再打开科研助手对话。'); return; }
  if (openingProject) return;
  setError(''); setOpeningProject(true); setChatHidden(false);
  try {
   await launchProject(project, { reuseCurrent: true, preserveDraft: true });
  } catch (reason) { setError(reason.message); }
  finally { setOpeningProject(false); setChatHidden(false); }
 };
 const refreshPlugins = async () => {
  const value = await call('plugins_list');
  setPluginRows(Array.isArray(value.plugins) ? value.plugins : []);
  hydratePluginSwitches(value.plugins);
  return value;
 };
 const addPluginTool = async row => {
  if (row?.enabled && !row.updateAvailable) { setNotice(`${row.name} 已添加。`); return; }
  setInstallingId(row.id);
  setError('');
  setNotice(`正在下载并添加 ${row.name}…`);
  try {
   const started = await call('plugins_install', { id: row.id });
   if (started?.status === 'already-installed') {
    setPluginEnabled(row.id, true);
    await refreshPlugins();
    setNotice(`${row.name} 已安装并启用。`);
    return;
   }
   if (started?.status === 'enabled') {
    setPluginEnabled(row.id, true);
    await refreshPlugins();
    setNotice(`${row.name} 已启用，重启应用后生效。`);
    setInstallRestart(true);
    return;
   }
   if (started?.status !== 'installing' || !started.requestId) throw new Error('添加未启动');
   let settled;
   for (let attempt = 0; attempt < 600; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    const value = await call('plugins_install_status', { requestId: started.requestId });
    if (value?.status === 'done') { settled = value; break; }
    if (value?.status === 'failed') throw new Error(value.error || '安装失败');
   }
   if (!settled) throw new Error('安装超时，请稍后重新打开工作台查看状态');
   setPluginEnabled(row.id, true);
   await refreshPlugins();
   setNotice(`${row.name} 已安装并启用，重启应用后生效。`);
   setInstallRestart(true);
  } catch (reason) {
   setError(reason.message);
   setNotice('');
  } finally {
   setInstallingId('');
  }
 };
 const restartApp = async () => {
  setInstallRestarting(true);
  try {
   if (globalThis.desktopNext?.command) { await globalThis.desktopNext.command({ type: 'restart' }); return; }
  } catch { /* 回退到页面刷新。 */ }
  globalThis.location.reload();
 };
 const createProject = async name => {
  setError(''); setNotice('');
  const created = await createProjectFile(call, name);
  if (created) await openProject(created);
  return created;
 };
 const openProjectFolder = async () => {
  const path = project?.workspacePath;
  if (!path) return;
  setError(''); setNotice('');
  try {
   const opener = resolveNativeFolderOpener(ctx);
   if (!opener) throw new Error('当前宿主版本不支持打开本地文件夹');
   const result = await opener({ path }, new AbortController().signal);
   if (!result?.ok) throw new Error(result?.error?.message || '宿主未能打开课题文件夹');
   setNotice(`已在资源管理器中打开课题文件夹：${path}`);
  } catch (reason) {
   try {
    await navigator.clipboard.writeText(path);
    setNotice(`无法直接打开资源管理器（${reason?.message ?? reason}），已复制路径：${path}`);
   } catch { setError(`无法打开课题文件夹：${reason?.message ?? reason}`); }
  }
 };
 useEffect(() => {
  const reopen = (event) => {
   const target = currentProject.current;
   if (!target) return;
   const task = launchProject(target, { freshSession: true, preserveDraft: true });
   if (event?.detail) event.detail.promise = task;
  };
  window.addEventListener('ibm-lab:reopen-workspace', reopen);
  return () => window.removeEventListener('ibm-lab:reopen-workspace', reopen);
 }, []);
 const resize = event => {
  if (event.button !== 0) return;
  event.preventDefault();
  const element = event.currentTarget, start = event.clientX, width = Math.max(320, Math.min(chatWidth, window.innerWidth * .5));
  element.setPointerCapture(event.pointerId);
  const move = next => setChatWidth(Math.round(Math.max(320, Math.min(620, window.innerWidth * .5, width + start - next.clientX))));
  const end = () => { element.removeEventListener('pointermove', move); element.removeEventListener('lostpointercapture', end); };
  element.addEventListener('pointermove', move); element.addEventListener('lostpointercapture', end, { once: true });
 };
 const quoteSelection = () => {
  if (project && selection) void onTask(project, { prompt: `请结合当前课题解释以下选中的内容：\n\n${selection}` }).catch(reason => setError(reason.message));
 };
 const [projectTab, setProjectTab] = useProjectViewValue(project?.id || '_home', 'workbench-project-tab', 'literature');
 useEffect(() => { if (['literature', 'characterization', 'plotting'].includes(module.id)) setProjectTab(module.id); }, [module.id, setProjectTab]);
 const guideBlocked = createOpen || optionalOpen || templates || installRestart || openingProject || Boolean(activePanel);
 const targetGuideStage = overviewActive ? 'overview' : project ? 'workspace' : null;
 useEffect(() => {
  if (guideBlocked || !targetGuideStage) return;
  if (activeGuide && activeGuide !== targetGuideStage) setActiveGuide(null);
  if (!shouldAutoStartStage(targetGuideStage)) return;
  const timer = setTimeout(() => {
   if (shouldAutoStartStage(targetGuideStage)) setActiveGuide(targetGuideStage);
  }, 180);
  return () => clearTimeout(timer);
 }, [guideBlocked, targetGuideStage, activeGuide]);
 const finishGuide = useCallback(stage => {
  if (stage) markOnboardingStageDone(stage);
  setActiveGuide(null);
 }, []);
 // The host listens on document for drops. Claim chat files during capture and
 // stop unclaimed workbench files during bubble, after module drop handlers ran.
 const chatDrag = event => {
  if (!isFileDrag(event)) return;
  const inChat = Boolean(event.target.closest?.('.ib-wb-chat'));
  setChatDragging(inChat); event.preventDefault();
  if (inChat) { event.stopPropagation(); event.dataTransfer.dropEffect = 'copy'; }
 };
 const chatDrop = event => {
  if (!isFileDrag(event)) return;
  setChatDragging(false);
  if (!event.target.closest?.('.ib-wb-chat')) return;
  event.preventDefault(); event.stopPropagation();
  try { addConversationDrop(ctx, event.dataTransfer.files); setError(''); }
  catch (reason) { setError(reason.message); }
 };
 const stopUnclaimedDrop = event => { if (isFileDrag(event)) { event.preventDefault(); event.stopPropagation(); } };
 // 插件面板的宿主插槽：项目页需要的会话、页头操作区与问答入口都由母包提供，
 // 插件只负责自己的业务视图（不 import 母包内部组件）。
 const schoolHost = globalThis[Symbol.for('ibm.lab.host-skin')] === 'tokenworks' || hostFallback;
 const effectiveProjectTab = ['literature', 'characterization', 'plotting'].includes(module.id) ? module.id : projectTab;
 const businessVisible = !overviewActive && !activePanel;
 const pluginProps = {
  call, project, ctx, activeSessionId, active: businessVisible,
  headerTarget: module.id === 'knowledge' ? knowledgeHeaderTarget : module.id === 'plotting' ? plottingHeaderTarget : null,
  conversation: knowledgeActive ? renderSlot('main', {}, { entryKey: 'conversation' }) : null,
  openChat: module.id === 'knowledge' ? openKnowledgeChat : undefined
 };
 return h('div', { className: 'ib-wb', 'data-knowledge':knowledgeActive||undefined, 'data-chat-hidden': overviewActive || chatHidden || knowledgeActive || undefined, style: { '--ib-wb-chat-width': `${Math.max(320, Math.min(chatWidth, 620))}px` },
  onDragEnterCapture:chatDrag,onDragOverCapture:chatDrag,onDropCapture:chatDrop,
  onDragLeaveCapture:event=>{if(isFileDrag(event)&&!event.relatedTarget?.closest?.('.ib-wb-chat'))setChatDragging(false);},
  onDragEnter:stopUnclaimedDrop,onDragOver:stopUnclaimedDrop,onDragLeave:stopUnclaimedDrop,onDrop:stopUnclaimedDrop
 },
  h('div', { className:'ib-wb-titlebar','aria-hidden':true }),
  h('header', { className: 'ib-wb-top' },
   h('button', { className: 'ib-wb-brand', 'data-onboarding-target': 'workspace-brand', onClick: () => { setOverview(true); layout.selectPanel(null); closeResources(); setTemplates(false); setError(''); setNotice(''); requestAnimationFrame(() => { const content = centerRef.current?.querySelector('.ib-wb-content:not([hidden])'); if (content) content.scrollTop = 0; }); } }, h('span', { className: 'ib-wb-brand-mark' }, h('img', { src: BRAND_ICON, alt: '', 'aria-hidden': true })), 'iBM Lab'),
   project ? h('span', { className: 'ib-wb-top-divider' }) : null,
   project ? h('div', { className: 'ib-wb-current-project', title: project.name, 'aria-label': '当前课题' }, h('span', null, '当前课题'), h('strong', null, project.name)) : null,
   h('span', { className: 'ib-wb-top-spacer' }),
   project && !overviewActive ? h('button', {
    type: 'button', className: 'ib-wb-guide-btn', 'data-onboarding-trigger': 'workspace',
    title: '重新查看工作台新手指引',
    onClick: () => setActiveGuide('workspace'),
   }, '新手指引') : null,
   // 顶栏入口：对话收起时打开，对话展开时关闭（课题概览页由页面自己提供新建/选择入口）。
   schoolHost && project && !overviewActive ? h('button', {
    type: 'button', className: 'ib-btn ib-wb-open-chat', 'data-ibm-open-chat': true,
    'data-onboarding-target': 'workspace-chat-toggle',
    'data-chat-open': chatVisible ? 'true' : undefined,
    title: chatVisible ? '关闭当前课题的科研助手对话' : '打开当前课题的科研助手对话',
    onClick: chatVisible ? () => setChatHidden(true) : openAssistantChat,
    style: { marginRight: 10, whiteSpace: 'nowrap' },
   }, chatVisible ? '关闭科研助手对话' : '打开科研助手对话') : null),
  h('aside', { className: 'ib-wb-nav', 'aria-label': '科研功能', 'data-onboarding-target': 'workspace-nav' },
   h('div', { className: 'ib-wb-nav-label' }, '研究工具'),
   pluginRows.length && !installedPlugins.size ? h('div', { className: 'ib-wb-nav-hint' }, '尚未安装子插件') : null,
   h('nav', { hidden: !project }, navModules.map(item => h('button', { key: item.id, className: 'ib-wb-nav-item', 'data-module': item.id, 'aria-current': !overviewActive && module.id === item.id && !templates ? 'page' : undefined, title: item.label, onClick: () => navigate(item.id) }, h(Icon, { name: item.icon }), h('span', null, item.label))),
    h('button', { className: 'ib-wb-nav-item', 'data-optional-features': true, title: '添加可选功能', onClick: () => setOptionalOpen(true) }, h('span', { style: { fontSize: '22px', lineHeight: 1, width: '19px', textAlign: 'center' }, 'aria-hidden': true }, '+'), h('span', null, '添加可选功能'))),
   h('div', { className: 'ib-wb-nav-bottom' },
    // 与宿主侧栏「科研模式」按钮对应：回到词元工坊的普通界面。
    // 独立 iBM 桌面端没有宿主按钮，也不显示这一项；root 兜底挂载（学校官网包）
    // 无论适配层是否就绪都必须保留这个出口，避免卡在科研界面。
    h(NormalModeSwitch),
    // 宿主账户入口与普通模式的侧栏左下角保持一致。
    globalThis[Symbol.for('ibm.lab.host-skin')] === 'tokenworks' ? h(WorkbenchAccount, { ctx }) : null)),
  h('main', { className: 'ib-wb-center', ref: centerRef, 'aria-label': project ? '业务工作区' : '欢迎页', onMouseUp: () => { const selected = window.getSelection(); if (selected && centerRef.current?.contains(selected.anchorNode)) setSelection(String(selected).trim().slice(0, 6000)); } },
   h('div', { className: 'ib-wb-page-head', hidden: !project || overviewActive }, h('div', null, h('div', { className: 'ib-wb-breadcrumb' }, '工作台', h('span', null, '/'), pageTitle), h('h1', null, pageTitle), h('p', null, project ? module.caption : '创建或打开工程文件，继续你的研究工作')),knowledgeActive?h('div',{className:'ib-wb-page-actions',ref:setKnowledgeHeaderTarget}):null,module.id==='plotting'&&!templates&&!activePanel?h('div',{className:'ib-wb-page-actions',ref:setPlottingHeaderTarget}):null,module.id==='characterization'&&!templates&&!activePanel?h('div',{className:'ib-wb-page-actions',ref:setCharacterizationHeaderTarget}):null,module.id==='literature'&&!templates&&!activePanel?h('div',{className:'ib-lit-head-slot',ref:setLiteratureHeaderTarget}):null),
   error ? h('div', { className: 'ib-wb-alert', role: 'alert' },
    h('span', { style: { flex: 1, minWidth: 0, wordBreak: 'break-word' } }, error),
    schoolHost ? h('button', { type: 'button', className: 'ib-btn', 'data-ibm-normal-escape': true, onClick: enterNormalMode, style: { marginLeft: 12, whiteSpace: 'nowrap' } }, '回到普通模式') : null) : null,
   notice ? h('div', { className: 'ib-wb-alert', role: 'status' }, notice) : null,
   openingProject ? h('div', { className: 'ib-wb-alert', role: 'status' }, '正在打开课题工作区与对话…') : null,
   overviewActive ? h('div', { className: 'ib-wb-content ib-overlay ib-wb-overview' }, h(ProjectOverview, { project, rows: pluginRows, onAdd: addPluginTool, onRefreshPlugins: refreshPlugins, installingId, onCreate: () => setCreateOpen(true), onChoose: () => void chooseProjectFile(call, openProject), onOpenFolder: openProjectFolder, onStartGuide: () => setActiveGuide('overview'), call })) : null,
   h('div', { className: 'ib-wb-content ib-overlay ib-wb-business', hidden: !businessVisible },
    project && workspaceEntered ? h('div', { className: 'ib-wb-project-holder' },
     h('div', { className: 'ib-wb-project-seat', hidden: !['literature', 'characterization', 'plotting'].includes(module.id) }, h(Project, { key: project.id, project, call, activeTab: effectiveProjectTab, visible: businessVisible && ['literature', 'characterization', 'plotting'].includes(module.id), workbench: true, plottingHeaderTarget, characterizationHeaderTarget, literatureHeaderTarget, onHideChat: () => setChatHidden(true), onShowChat: () => setChatHidden(false), onBack: () => controller.open(null), onDelete: deleteProject, onStartChat: onTask })),
     pluginPanel ? h(pluginPanel.render, { key: pluginPanel.id, ...pluginProps }) : module.id === 'polishing' ? h(PolishingPlaceholder) : module.id==='reagents'?h('div', { className: 'ib-empty', role: 'status' }, '试剂管理插件尚未就绪，请安装或启用 @ibm-lab/reagents。'):null,
     module.id==='knowledge' ? h(KnowledgePanel,{key:project.id,project,call,openChat:openKnowledgeChat,activeSessionId,headerTarget:knowledgeHeaderTarget,conversation:knowledgeActive?renderSlot('main',{}, {entryKey:'conversation'}):null}) : null) : null),
   project && templates ? h(SettingsModal, { title: '模板管理', onClose: () => setTemplates(false) }, h(Templates, { call, onBack: () => setTemplates(false) })) : null,
   project && optionalOpen ? h(OptionalFeatures, { call, onClose: () => setOptionalOpen(false), onAdd: addPluginTool, installingId, onChange: value => { hydratePluginSwitches(value.plugins); setPluginRows(Array.isArray(value.plugins) ? value.plugins : []); setPluginOrder(Array.isArray(value.order) ? value.order : []); setPluginModules(listWorkbenchModules()); } }) : null,
   project && activePanel ? h('div', { className: 'ib-wb-global' }, h('button', { className: 'ib-wb-back ib-btn', onClick: () => layout.selectPanel(null) }, '← 返回工作区'), renderSlot('main', {}, { entryKey: activePanel })) : null,
   h('div', { className: 'ib-wb-resources', 'data-rightbar-col': true, hidden: !project || overviewActive }, renderSlot('rightbar', { width: resourceWidth, viewportWidth: Math.max(800, window.innerWidth), canShow: Boolean(project) }))),
  h('div', { className: 'ib-wb-resize', hidden: !project || overviewActive, role: 'separator', 'aria-label': '调整对话宽度', 'aria-orientation': 'vertical', tabIndex: 0, onPointerDown: resize, onPointerUp: event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }, onKeyDown: event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setChatWidth(width => Math.max(320, Math.min(620, width + (event.key === 'ArrowLeft' ? 24 : -24)))); } } }),
  h('aside', { className: 'ib-wb-chat', 'aria-label': 'LLM 对话', 'data-onboarding-target': 'workspace-chat', 'data-dragging':chatDragging?'true':undefined, hidden: !project || overviewActive || chatHidden || knowledgeActive },
   h('div', { className: 'ib-wb-chat-empty', hidden: Boolean(project) }, '打开或新建项目后，在这里与科研助手协作。'),
   h('div', { className: 'ib-wb-conversation', hidden: !project },knowledgeActive?null:renderSlot('main', {}, { entryKey: 'conversation' }))),
  createOpen ? h(CreateProjectModal, { onClose: () => setCreateOpen(false), onCreate: createProject }) : null,
  installRestart ? h('div', { role: 'presentation', style: { position: 'fixed', inset: 0, zIndex: 9200, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,0.45)', padding: '24px' } },
   h('section', { role: 'alertdialog', 'aria-label': '子插件安装完成', 'data-install-restart-prompt': true, style: { width: 'min(420px,92vw)', background: 'var(--ib-bg)', borderRadius: '12px', padding: '20px', border: '1px solid var(--ib-line)', boxShadow: '0 16px 40px rgba(0,0,0,0.3)' } },
    h('h3', { style: { marginTop: 0 } }, '子插件已安装'),
    h('p', null, '重启应用后子插件才会加载。是否立即重启？'),
    h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'flex-end' } },
     h('button', { className: 'ib-btn', disabled: installRestarting, onClick: () => setInstallRestart(false) }, '稍后'),
     h('button', { className: 'ib-btn', 'data-primary': true, disabled: installRestarting, onClick: () => void restartApp() }, installRestarting ? '正在重启…' : '立即重启')))) : null,
  h(OnboardingGuide, { stage: activeGuide, active: Boolean(activeGuide) && !guideBlocked, onFinish: finishGuide, onSkip: finishGuide }),
  h('div', { className: 'ib-wb-overlays', 'data-shell-overlay': true }, renderSlot('shell.overlay', {})),
  h('div', { className: 'ib-wb-leading' }, renderSlot('shell.leading', {})));
}

// 工作台整棵子树出错时不能把宿主界面一起带走：给出错误信息并保留一个
// 硬出口（直接写模式开关，不经过工作台内部状态）。
class WorkbenchFrameBoundary extends Component {
	constructor(props) { super(props); this.state = { error: null }; }
	static getDerivedStateFromError(error) { return { error }; }
	render() {
		if (!this.state.error) return this.props.children;
		return h('div', {
			className: 'ib-wb-crash',
			style: { position: 'fixed', inset: 0, zIndex: 9300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: '56px 24px 24px', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)', font: 'inherit' },
		},
		h('h1', { style: { margin: 0, fontSize: 20, fontWeight: 600 } }, '科研工作台加载失败'),
		h('p', { style: { margin: 0, maxWidth: 720, fontSize: 13, color: 'var(--dsw-alias-label-secondary)', wordBreak: 'break-word', textAlign: 'center' } }, String(this.state.error?.message ?? this.state.error)),
		h('button', {
			type: 'button', onClick: enterNormalMode,
			style: { padding: '8px 18px', borderRadius: 8, border: 0, cursor: 'pointer', font: 'inherit', color: '#fff', background: 'var(--dsw-alias-state-business-primary)' },
		}, '返回普通模式'));
	}
}

export function registerWorkbench(ctx, runtime) {
 return ctx.slots.register({
  name: 'lab.workbench',
 }, ({ frame }) => h(WorkbenchFrameBoundary, null, h(Workbench, { ...frame, runtime })));
}

// 学校官网安装包（0.2.204.599）的官方 AppFrame 没有 lab.workbench 子槽位。
// 兜底：以更低优先级注册一个 root 入口顶替 AppFrame，并共享原入口的 children 声明，
// 这样 renderSlot / usePanelInfo 与槽位版拿到的完全一致；普通模式整个入口会被摘掉。
export function registerRootWorkbench(ctx, runtime) {
 const base = ctx.slots.entries('root')[0];
 if (!base || !base.children) throw new Error('宿主 root 入口尚未就绪');
 const Frame = props => h(WorkbenchFrameBoundary, null, h(Workbench, { renderSlot: props.renderSlot, usePanelInfo: props.usePanelInfo, runtime, hostFallback: true }));
 const dispose = ctx.slots.register({ name: 'root', priority: -100 }, Frame);
 const entry = ctx.slots.entries('root').find(item => item.component === Frame);
 if (!entry) { dispose(); throw new Error('root 兜底入口注册失败'); }
 entry.children = base.children;
 return () => { if (entry.children === base.children) delete entry.children; dispose(); };
}
