import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { h, injectStyle, when } from 'dsh-lab-agent/client-sdk';
import { PHASE_LABELS, RUN_STATUS_LABELS, STAGE_LABELS, createReviewApi, flattenSections, reviewErrorMessage } from './review-api.js';
import { reviewCss } from './review.css.js';
import { reviewWorkbenchCss } from './review-workbench.css.js';
import { litMd3Css } from '../md3.css.js';
import { ReviewWorkbench } from './review-workbench.js';
import { draftKey, saveDrafts } from "./review-drafts.js";
import { requirementsPrompt } from "./review-flow.js";
import { generationState } from './review-generation.js';
import { useReviewGeneration } from './use-review-generation.js';
import { RevisionProvider } from './review-annotations.js';
import { ProposalWorkbench } from './review-proposal-workbench.js';
import { activeSectionRevisions } from './review-display.js';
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

export function ReviewPanel({ projectId, call, sessionList, notify, onStartReviewChat, onShowChat, onChanged, onOpenEntryConversation }) {
	const api = useMemo(() => createReviewApi(call, projectId), [call, projectId]);
	const [tasks, setTasks] = useState([]);
	const [listError, setListError] = useState('');
	const [listLoading, setListLoading] = useState(true);
	const [activeId, setActiveId] = useState('');
	const [snapshot, setSnapshot] = useState(null);
	const [taskError, setTaskError] = useState('');
	const [loaded, setLoaded] = useState(null);
	const [bodyError, setBodyError] = useState("");

	const [createBusy, setCreateBusy] = useState(false);
	const [cardMenu, setCardMenu] = useState(null);
	const creationId = useRef(null);
	const loadGeneration = useRef(0);
	const refreshRef = useRef(null);
	// 恢复最近综述时只切换一次对话，避免轮询刷新重复触发入口。
	const entryRestored = useRef('');
	useEffect(() => injectStyle('ib-review-styles', reviewCss), []);
	useEffect(() => injectStyle('ib-review-workbench-styles', reviewWorkbenchCss), []);
	useEffect(() => injectStyle('ib-review-md3-styles', litMd3Css), []);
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
		setSnapshot(null); setTaskError(''); setLoaded(null);
		if (!activeId) { refreshRef.current = null; return undefined; }
		writeStored(`ib-review-active:${projectId}`, activeId);
		let nextPollMs = 4000;
		const refresh = () => {
			if (disposed) return Promise.resolve();
			if (inFlight) return inFlight.then(refresh);
			clearTimeout(timer);
			inFlight = (async () => {
				try {
					const [review, outline, revisions, download, papers, proposalData, directionReports] = await Promise.all([
						api.get(activeId), api.getOutline(activeId), api.listRevisions(activeId), api.getDownloadList(activeId, false), api.listPapers(activeId),
						api.getProposal(activeId), api.listDirectionReports(activeId)
					]);
					if (disposed || generation !== loadGeneration.current) return;
					const idleProposal = review?.stage === "proposal" && (proposalData?.proposalState ?? review?.proposalState) === "completed";
					const idleFulltext = review?.stage === "fulltext" && ["completed", "paused", "failed", "cancelled"].includes(review?.runStatus);
					nextPollMs = (idleProposal || idleFulltext) ? 20000 : 4000;
					setSnapshot({ review, outline, revisions: revisions.revisions ?? [], download, papers: papers.papers ?? [], proposalData, reports: directionReports.reports ?? [] });
					setTaskError('');
				} catch (error) { if (!disposed) setTaskError(reviewErrorMessage(error)); }
			})().finally(() => {
				inFlight = null;
				if (!disposed) timer = setTimeout(refresh, nextPollMs);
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
		return onStartReviewChat(reviewId, prompt ? "【综述任务 " + reviewId + "】仅执行本次交付，按需读取产物，接近 450K 前保存进度并停止。\n" + prompt : "", Boolean(prompt));
	};
	const createTask = async () => {
		if (createBusy) return;
		setCreateBusy(true);
		try {
			creationId.current ||= crypto.randomUUID();
			const result = await api.create({ title: '新综述', rawRequest: '新综述', requirements: { topic: '' }, config: { panelPlanning: true }, requestId: creationId.current });
			creationId.current = null;
			setActiveId(result.reviewId);
			entryRestored.current = result.reviewId;
			announceCount(); onChanged?.();
			await reloadList();
			await openConversation(result.reviewId, requirementsPrompt(result.reviewId));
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
			saveDrafts(draftKey(projectId, task.id), {});
			if (activeId === task.id) { setActiveId(''); writeStored(`ib-review-active:${projectId}`, ''); }
			announceCount(); onChanged?.();
			await reloadList();
			const cascaded = result?.cascaded;
			const extra = cascaded ? `（级联删除检索条目 ${cascaded.searchTaskIds?.length || 0} 个、精读文件夹 ${cascaded.folderIds?.length || 0} 个）` : '';
			notify(`已删除综述「${task.title}」${extra}`);
		} catch (error) { notify(reviewErrorMessage(error)); }
	};
	const submitted = useMemo(() => activeSectionRevisions(snapshot?.revisions ?? []), [snapshot?.revisions]);
	const sections = useMemo(() => flattenSections(snapshot?.outline.sections ?? []), [snapshot?.outline]);
	const refresh = () => refreshRef.current?.();
	const { job, track } = useReviewGeneration(projectId, activeId, sessionList, refreshRef, notify);
	const send = (prompt, document = "outline", action = "生成") =>
		document === "requirements" ? openConversation(activeId, prompt) : track(document, action, () => openConversation(activeId, prompt), true);
	const workbenchApi = useMemo(() => ({
		...api,
		synthesizeProposal: (...args) => track("proposal", "生成", () => api.synthesizeProposal(...args)),
		startFulltext: (...args) => track("writing", "生成", () => api.startFulltext(...args)),
		integrate: (...args) => track("writing", "整合", () => api.integrate(...args))
	}), [api, track]);
	// 仅在正文版本或章节变化时读 Git，避免轮询打断连续选区。
	const bodyKeys = JSON.stringify(snapshot?.review.id === activeId && snapshot.review.stage === 'fulltext'
		? [...sections.filter(row => !row.parentId || submitted.has(row.id)).map(row => [row.id, submitted.get(row.id)?.id]), ...snapshot.revisions.filter(row => row.sectionId === null).slice(0, 1).map(row => [null, row.id])]
		: []);
	useEffect(() => {
		if (!activeId) return;
		let disposed = false, timer;
		const load = async () => {
			const rows = await Promise.allSettled(JSON.parse(bodyKeys).map(async ([id]) =>
				[id ?? '_integrated', await api.readSectionBody(activeId, id ?? undefined)]));
			if (disposed) return;
			const failure = rows.find(row => row.status === 'rejected');
			setLoaded({ activeId, bodyKeys, bodies: Object.fromEntries(rows.filter(row => row.status === 'fulfilled').map(row => row.value)) });
			setBodyError(failure ? reviewErrorMessage(failure.reason) : '');
			if (failure) timer = setTimeout(load, 5000);
		};
		void load();
		return () => { disposed = true; clearTimeout(timer); };
	}, [api, activeId, bodyKeys]);

	if (!activeId) return h('div', { className: 'ib-review-root', 'data-lit-guide': 'review-root', 'aria-label': '文献综述' },
		h('div', { className: 'ib-review-list-head', 'data-lit-guide': 'review-head' }, h('h2', null, '文献综述'),
			h('span', { className: 'ib-review-chip' }, `${tasks.length} 个任务`),
			h('button', { type: 'button', className: 'ib-review-btn', disabled: listLoading, onClick: () => void reloadList() }, '刷新'),
			h('button', { type: 'button', className: 'ib-review-btn', 'data-primary': true, 'data-lit-guide': 'review-create', disabled: createBusy, onClick: () => void createTask() }, createBusy ? '正在创建…' : '＋ 新建综述')),
		listError ? h('div', { className: 'ib-review-error', role: 'alert' }, listError) : null,
		h('div', { className: 'ib-review-list-body', 'data-lit-guide': 'review-list' },
			listLoading ? h('div', { className: 'ib-review-empty' }, '正在读取综述任务…') : !tasks.length
				? h('div', { className: 'ib-review-empty' }, '新建综述，填写研究需求后生成分节大纲。')
				: h('div', { className: 'ib-review-cards' }, tasks.map(task => h('article', {
					key: task.id, className: 'ib-review-card', title: '右键打开任务操作菜单',
					onClick: event => { if (event.target.closest('button')) return; setActiveId(task.id); entryRestored.current = task.id; void onOpenEntryConversation?.(task.id); },
					onContextMenu: event => { event.preventDefault(); setCardMenu({ x: event.clientX, y: event.clientY, task }); }
				},
					h('div', { className: 'ib-review-card-head' }, h('b', { className: 'ib-review-card-title' }, task.title),
						h('span', { className: 'ib-review-chip', 'data-tone': TONES[task.runStatus] ?? 'muted' }, PHASE_LABELS[task.phase] ?? '需求澄清')),
					h('div', { className: 'ib-review-card-meta' }, STAGE_LABELS[task.stage] ?? '全文写作', ' · ', ({pending:"待统稿",failed:"统稿失败",needs_review:"待核对",ready:"已完成"})[task.editorialStatus] ?? RUN_STATUS_LABELS[task.runStatus], ' · ', when(task.updatedAt)),
					h('div', { className: 'ib-review-card-actions' }, h('button', { type: 'button', className: 'ib-review-btn', onClick: () => setActiveId(task.id) }, '查看进展'))))),
		cardMenu ? h(ReadingContextMenu, {
			menu: cardMenu, label: '综述任务操作',
			items: [{ label: '删除综述…', onSelect: () => void deleteTask(cardMenu.task) }],
			onClose: () => setCardMenu(null)
		}) : null));

	if (!snapshot || snapshot.review.id !== activeId) return h('div', { className: 'ib-review-root' },
		h('button', { type: 'button', className: 'ib-review-btn', onClick: back }, '返回任务列表'), taskError || '正在读取综述…');
	const loadedCurrent = loaded?.activeId === activeId && loaded.bodyKeys === bodyKeys;
	const bodies = loadedCurrent ? loaded.bodies : {};
	const generation = generationState(snapshot, job);
	return h(RevisionProvider, { key: JSON.stringify([projectId, activeId]), projectId, reviewId: activeId },
		h(snapshot.review.stage === 'proposal' ? ProposalWorkbench : ReviewWorkbench, {
			key: activeId + ":" + (snapshot.review.restartVersion ?? 0),
			review: snapshot.review, snapshot: { ...snapshot, generation, loadingBodies: !loadedCurrent && bodyKeys !== "[]" }, sections, submitted, bodies, projectId,
			proposalData: snapshot.proposalData ?? null, reports: snapshot.reports ?? [],
			api: workbenchApi, notify, send, onBack: back, onRefresh: refresh,
			taskError: taskError || (snapshot.review.stage === 'fulltext' ? bodyError : '')
		}));
}
