/** Results-first workbench. All planning and writing interaction lives in the research conversation. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { h, injectStyle, when, openSubagentChat } from 'dsh-lab-agent/client-sdk';
import { PHASE_LABELS, RUN_STATUS_LABELS, STAGE_LABELS, createReviewApi, flattenSections, reviewErrorMessage } from './review-api.js';
import { reviewCss } from './review.css.js';
import { reviewWorkbenchCss } from './review-workbench.css.js';
import { ReviewWorkbench } from './review-workbench.js';
import { ProposalWorkbench } from './review-proposal-workbench.js';
import { activeSectionRevisions, reviewConversationPrompt } from './review-display.js';
import { ReadingContextMenu } from '../reading-context-menu.js';

const TONES = { running: 'run', waiting_material: 'warn', failed: 'danger', completed: 'ok' };
function readStored(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }
function writeStored(key, value) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* optional storage */ } }
function announceCount() { window.dispatchEvent(new CustomEvent('ib-review-count-changed')); }

export function ReviewTabCount({ projectId, call }) {
	const [count, setCount] = useState(null);
	useEffect(() => {
		let active = true;
		const load = () => void call('review_list', { request: { projectId } }).then(result => {
			if (active) setCount((Array.isArray(result) ? result : result?.reviews ?? result?.tasks ?? []).length);
		}).catch(() => { if (active) setCount(null); });
		load();
		window.addEventListener('ib-review-count-changed', load);
		return () => { active = false; window.removeEventListener('ib-review-count-changed', load); };
	}, [projectId, call]);
	return count === null ? null : h('span', null, count);
}

export function ReviewPanel({ projectId, call, notify, onStartReviewChat, onShowChat, onChanged, onOpenReadingFolder, onOpenEntryConversation }) {
	const api = useMemo(() => createReviewApi(call, projectId), [call, projectId]);
	const [tasks, setTasks] = useState([]);
	const [listError, setListError] = useState('');
	const [listLoading, setListLoading] = useState(true);
	const [activeId, setActiveId] = useState('');
	const [snapshot, setSnapshot] = useState(null);
	const [taskError, setTaskError] = useState('');
	const [selectedId, setSelectedId] = useState('');
	const [bodies, setBodies] = useState({});
	const [chatBusy, setChatBusy] = useState(false);
	const [createBusy, setCreateBusy] = useState(false);
	const [cardMenu, setCardMenu] = useState(null);
	const creationId = useRef(null);
	const loadGeneration = useRef(0);
	const refreshRef = useRef(null);
	// 恢复最近综述时只切换一次对话，避免轮询刷新重复触发入口。
	const entryRestored = useRef('');
	useEffect(() => injectStyle('ib-review-styles', reviewCss), []);
	useEffect(() => injectStyle('ib-review-workbench-styles', reviewWorkbenchCss), []);
	useEffect(() => {
		let disposed = false;
		api.list().then(rows => {
			if (disposed) return;
			setTasks(rows); setListError('');
			const saved = readStored(`ib-review-active:${projectId}`);
			if (rows.some(row => row.id === saved)) setActiveId(saved);
		}).catch(error => { if (!disposed) setListError(reviewErrorMessage(error)); })
			.finally(() => { if (!disposed) setListLoading(false); });
		return () => { disposed = true; };
	}, [api, projectId]);

	const reloadList = useCallback(async () => {
		setListLoading(true);
		try { setTasks(await api.list()); setListError(''); }
		catch (error) { setListError(reviewErrorMessage(error)); }
		finally { setListLoading(false); }
	}, [api]);

	// Serialized polling also runs while the assistant is clarifying requirements (draft status).
	// Each task has its own generation; late responses cannot replace a newly opened task.
	useEffect(() => {
		const generation = ++loadGeneration.current;
		let disposed = false, timer, inFlight;
		setSnapshot(null); setTaskError(''); setBodies({});
		if (!activeId) { refreshRef.current = null; return undefined; }
		writeStored(`ib-review-active:${projectId}`, activeId);
		setSelectedId(readStored(`ib-review-section:${projectId}:${activeId}`));
		const refresh = () => {
			if (disposed) return Promise.resolve();
			if (inFlight) return inFlight;
			clearTimeout(timer);
			inFlight = (async () => {
				try {
					const [review, outline, revisions, download, papers, proposalData, directionReports] = await Promise.all([
						api.get(activeId), api.getOutline(activeId), api.listRevisions(activeId), api.getDownloadList(activeId), api.listPapers(activeId),
						api.getProposal(activeId).catch(() => null), api.listDirectionReports(activeId).catch(() => ({ reports: [], submittedCount: 0 }))
					]);
					if (disposed || generation !== loadGeneration.current) return;
					setSnapshot({ review, outline, revisions: revisions.revisions ?? [], download, papers: papers.papers ?? [], proposalData, reports: directionReports.reports ?? [] });
					setTaskError('');
					// 工作台按顶层章节联动；选中项校验为顶层章节，否则回退到第一章。
					setSelectedId(current => {
						const chapters = outline.sections ?? [];
						return chapters.some(row => row.id === current) ? current : (chapters[0]?.id ?? '');
					});
				} catch (error) { if (!disposed) setTaskError(reviewErrorMessage(error)); }
			})().finally(() => {
				inFlight = null;
				if (!disposed) timer = setTimeout(refresh, 4000);
			});
			return inFlight;
		};
		refreshRef.current = refresh;
		void refresh();
		return () => { disposed = true; clearTimeout(timer); if (refreshRef.current === refresh) refreshRef.current = null; };
	}, [api, activeId, projectId]);

	// 点击“文献综述”直接恢复到最近任务后，科研助手也要停在该综述已绑定的对话上；
	// 未绑定对话的综述不自动新建，仍由点击综述条目或「科研助手」显式发起。
	useEffect(() => {
		const review = snapshot?.review;
		if (!review?.sessionId || entryRestored.current === review.id) return;
		entryRestored.current = review.id;
		void onOpenEntryConversation?.(review.id);
	}, [snapshot?.review?.id, snapshot?.review?.sessionId]);

	const openConversation = async (reviewId, prompt = '') => {
		if (!onStartReviewChat) throw new Error('科研助手入口暂不可用，请重新打开课题');
		onShowChat?.();
		return onStartReviewChat(reviewId, prompt, Boolean(prompt));
	};
	const talk = async () => {
		if (chatBusy) return;
		setChatBusy(true);
		try {
			await openConversation(activeId, snapshot?.review.sessionId ? '' : reviewConversationPrompt(activeId, snapshot?.review.stage));
			await refreshRef.current?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setChatBusy(false); }
	};
	const createTask = async () => {
		if (createBusy) return;
		setCreateBusy(true);
		try {
			creationId.current ||= crypto.randomUUID();
			const result = await api.create({ title: '新综述', rawRequest: '我想新建一项文献综述，请先与我明确研究主题、目标和边界。', requestId: creationId.current });
			creationId.current = null;
			setActiveId(result.reviewId);
			entryRestored.current = result.reviewId;
			announceCount(); onChanged?.();
			await reloadList();
			try { await openConversation(result.reviewId, reviewConversationPrompt(result.reviewId)); }
			catch (error) { notify(`任务已保存，科研助手未能启动：${reviewErrorMessage(error)}。可点击「科研助手」重试。`); }
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setCreateBusy(false); }
	};
	const back = () => {
		setActiveId(''); writeStored(`ib-review-active:${projectId}`, ''); void reloadList();
	};
	const deleteTask = async task => {
		if (!window.confirm(`确定删除综述「${task.title}」吗？\n将删除其大纲、正文、证据、关联的检索条目及其候选文献，以及绑定的精读文件夹；文件夹内的精读条目转为未分类。\n精读报告与已下载文件保留；仍被其他综述使用的检索条目与文件夹不会删除。`)) return;
		try {
			const result = await api.delete(task.id);
			if (activeId === task.id) { setActiveId(''); writeStored(`ib-review-active:${projectId}`, ''); }
			announceCount(); onChanged?.();
			await reloadList();
			const cascaded = result?.cascaded;
			const extra = cascaded ? `（级联删除检索条目 ${cascaded.searchTaskIds?.length || 0} 个、精读文件夹 ${cascaded.folderIds?.length || 0} 个）` : '';
			notify(`已删除综述「${task.title}」${extra}`);
		} catch (error) { notify(reviewErrorMessage(error)); }
	};
	const select = id => {
		setSelectedId(id); writeStored(`ib-review-section:${projectId}:${activeId}`, id);
	};
	const submitted = useMemo(() => activeSectionRevisions(snapshot?.revisions ?? []), [snapshot?.revisions]);
	const sections = useMemo(() => flattenSections(snapshot?.outline.sections ?? []), [snapshot?.outline]);
	const refresh = () => refreshRef.current?.();
	const openModuleChat = async section => {
		try { await openSubagentChat({ parentSessionId: section.parentSessionId, childSessionId: section.workerSessionId, mode: 'continuable' }); }
		catch (error) { notify(reviewErrorMessage(error)); }
	};
	const openDirectionChat = async report => {
		try { await openSubagentChat({ parentSessionId: snapshot?.review?.sessionId, childSessionId: report?.workerSessionId, mode: 'continuable' }); }
		catch (error) { notify(reviewErrorMessage(error)); }
	};
	// 正文 md 以 git 为唯一来源；读取全部顶层章节（大纲子标题与纸张预览共用），随轮询刷新，丢弃迟到响应。
	const chapterIds = (snapshot?.outline?.sections ?? []).map(row => row.id).join(',');
	useEffect(() => {
		if (!activeId || !chapterIds) return undefined;
		let disposed = false;
		const ids = chapterIds.split(',');
		void Promise.all(ids.map(id => api.readSectionBody(activeId, id).catch(() => '')))
			.then(texts => { if (!disposed) setBodies(Object.fromEntries(ids.map((id, index) => [id, texts[index]]))); });
		return () => { disposed = true; };
	}, [api, activeId, chapterIds, snapshot]);

	if (!activeId) return h('div', { className: 'ib-review-root', 'data-lit-guide': 'review-root', 'aria-label': '文献综述' },
		h('div', { className: 'ib-review-list-head', 'data-lit-guide': 'review-head' }, h('h2', null, '文献综述'),
			h('span', { className: 'ib-review-chip' }, `${tasks.length} 个任务`),
			h('button', { type: 'button', className: 'ib-review-btn', disabled: listLoading, onClick: () => void reloadList() }, '刷新'),
			h('button', { type: 'button', className: 'ib-review-btn', 'data-primary': true, 'data-lit-guide': 'review-create', disabled: createBusy, onClick: () => void createTask() }, createBusy ? '正在打开科研助手…' : '＋ 新建综述')),
		listError ? h('div', { className: 'ib-review-error', role: 'alert' }, listError) : null,
		h('div', { className: 'ib-review-list-body', 'data-lit-guide': 'review-list' },
			listLoading ? h('div', { className: 'ib-review-empty' }, '正在读取综述任务…') : !tasks.length
				? h('div', { className: 'ib-review-empty' }, '新建综述后，在科研助手中讨论研究主题。大纲、正文和待获取文献会在这里逐步呈现。')
				: h('div', { className: 'ib-review-cards' }, tasks.map(task => h('article', {
					key: task.id, className: 'ib-review-card', title: '右键打开任务操作菜单',
					onClick: event => { if (event.target.closest('button')) return; setActiveId(task.id); entryRestored.current = task.id; void onOpenEntryConversation?.(task.id); },
					onContextMenu: event => { event.preventDefault(); setCardMenu({ x: event.clientX, y: event.clientY, task }); }
				},
					h('div', { className: 'ib-review-card-head' }, h('b', { className: 'ib-review-card-title' }, task.title),
						h('span', { className: 'ib-review-chip', 'data-tone': TONES[task.runStatus] ?? 'muted' }, PHASE_LABELS[task.phase] ?? '需求澄清')),
					h('div', { className: 'ib-review-card-meta' }, STAGE_LABELS[task.stage] ?? '全文写作', ' · ', RUN_STATUS_LABELS[task.runStatus], ' · ', when(task.updatedAt)),
					h('div', { className: 'ib-review-card-actions' }, h('button', { type: 'button', className: 'ib-review-btn', onClick: () => setActiveId(task.id) }, '查看进展'))))),
		cardMenu ? h(ReadingContextMenu, {
			menu: cardMenu, label: '综述任务操作',
			items: [{ label: '删除综述…', onSelect: () => void deleteTask(cardMenu.task) }],
			onClose: () => setCardMenu(null)
		}) : null));

	if (snapshot?.review?.stage === 'proposal') return h(ProposalWorkbench, {
		review: snapshot.review, snapshot, proposalData: snapshot.proposalData ?? null, reports: snapshot.reports ?? [],
		sections, api, projectId, notify, onBack: back, onTalk: talk, chatBusy, createBusy,
		onOpenDirectionChat: openDirectionChat, onOpenReadingFolder, onRefresh: refresh, taskError, onRetry: refresh
	});

	return h(ReviewWorkbench, {
		review: snapshot?.review ?? null, snapshot, sections, submitted, bodies, selectedId,
		onSelect: select, onBack: back, onTalk: talk, chatBusy, createBusy, api, projectId, notify,
		onOpenModuleChat: openModuleChat, onOpenReadingFolder, onRefresh: refresh, taskError, onRetry: refresh
	});
}
