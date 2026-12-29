import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { JournalCover } from "./journal-cover.js";
import { SEARCH_DRAG_TYPE } from "./reading-interactions.js";
import { TaskProgressList, formatDuration } from "./progress/task-progress.js";
import { isSearchTaskInProgress, searchTasksProgressFor } from "./progress/literature-attention.js";

const emptyTask = () => ({ id: "", title: "", requirement: "", rounds: [], candidates: [], messages: [], createdAt: "", updatedAt: "", status: "draft" });
function SearchMetrics({ journal, call }) {
	const storageKey = journal ? `ib-lit-journal-metrics:${journal}` : "";
	const read = () => { try { const raw = localStorage.getItem(storageKey); const value = raw ? JSON.parse(raw) : null; return value && Number(value.impactFactor) > 0 ? value : undefined; } catch { return undefined; } };
	const [data, setData] = useState(read);
	useEffect(() => {
		if (!journal) return undefined;
		const cached = read();
		if (cached) { setData(cached); return undefined; }
		let active = true;
		void call("tasks_journal_metrics", { request: { journal } }).then((value) => {
			if (!active || !value) return;
			setData(value);
			try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* ignore */ }
		}).catch(() => {});
		return () => { active = false; };
	}, [journal, call]);
	return h("div", { className: "ib-lit-metrics ib-st-metrics" },
		h("div", { className: "ib-lit-metric-box", "data-tone": "if" }, h("span", null, "影响因子"), h("b", null, data ? data.impactFactor : "…")),
		h("div", { className: "ib-lit-metric-box", "data-tone": "cas" }, h("span", null, "中科院分区"), h("b", null, data?.casTier ? data.casTier + "区" : "待核实")),
		h("div", { className: "ib-lit-metric-box", "data-tone": "top" }, h("span", null, "TOP期刊"), h("b", null, data?.top === true ? "是" : data?.top === false ? "否" : "待核实")));
}
const DETAIL_LABELS = ["研究对象", "场景", "材料与方法", "必须条件", "排除条件", "时间范围", "文献类型", "排序偏好"];
function requirementSections(text) {
	const value = String(text || "").trim();
	if (!value) return [];
	const expression = new RegExp(`(${DETAIL_LABELS.join("|")})[：:]`, "g");
	const matches = [...value.matchAll(expression)];
	if (!matches.length) return [{ label: "研究需求", value }];
	return matches.map((match, index) => ({
		label: match[1],
		value: value.slice(match.index + match[0].length, matches[index + 1]?.index ?? value.length).trim().replace(/^[；;，,\s]+|[；;，,\s]+$/g, "")
	})).filter((section) => section.value);
}
export function SearchTaskDetail({ task, lastRound, progressTasks = [], progressNow = Date.now(), onRetryProgress, onCancelProgress, onRefreshProgress, notify }) {
	if (!task) return h("div", { className: "ib-st-empty big" }, "选择或新建检索任务");
	const formulas = (task.rounds || []).filter((round) => round.query);
	const list = Array.isArray(progressTasks) ? progressTasks : [];
	return h("div", { className: "ib-st-task-detail" },
		h("div", { className: "ib-st-task-stats" }, `第${task.rounds?.length || 0}轮 · 候选 ${task.candidates?.length || 0} 篇${lastRound ? ` · 本轮新增 ${lastRound.newCount || 0}` : ""}`),
		list.length > 0 ? h("section", { className: "ib-st-detail-section", "aria-label": "任务进度" },
			h(TaskProgressList, {
				tasks: list,
				now: progressNow,
				variant: "detail",
				title: "任务进度",
				maxVisible: 4,
				onRetry: onRetryProgress,
				onCancel: onCancelProgress,
				onRefresh: onRefreshProgress,
				notify
			})
		) : null,
		requirementSections(task.requirement).map((section) => h("section", { key: section.label, className: "ib-st-detail-section" }, h("h4", null, section.label), h("p", null, section.value))),
		h("section", { className: "ib-st-detail-section" },
			h("h4", null, "检索式"),
			formulas.length ? formulas.map((round) => h("div", { key: round.id || round.query, className: "ib-st-formula" }, h("b", null, round.label || `第${round.index || ""}轮`), h("code", null, round.query))) : h("p", null, task.query || "尚未生成检索式。")
		)
	);
}

export function SearchLoadingState({ task, progressTask, now = Date.now() }) {
	const stageLabel = progressTask?.stage?.label || task?.taskProgress?.stage?.label || "正在检索文献…";
	const rawPercent = Number(progressTask?.progress?.percent ?? task?.taskProgress?.progress?.percent);
	const percent = Number.isFinite(rawPercent) ? Math.max(0, Math.min(100, Math.round(rawPercent))) : undefined;
	const startedRaw = progressTask?.startedAt ?? task?.taskProgress?.startedAt ?? task?.updatedAt;
	const startedMs = startedRaw ? Date.parse(String(startedRaw)) : NaN;
	const elapsed = Number.isFinite(startedMs) ? formatDuration(Math.max(0, now - startedMs)) : "";
	const chain = Array.isArray(progressTask?.meta?.searchChain) ? progressTask.meta.searchChain : [];
	const metaParts = [
		elapsed ? `已执行 ${elapsed}` : "",
		percent !== undefined ? `进度 ${percent}%` : "",
		"检索结果将在获取后自动展示"
	].filter(Boolean);
	return h("div", { className: "ib-st-loading-center", role: "status", "aria-busy": "true", "data-search-loading": "true" },
		h("div", { className: "ib-st-loading-card" },
			h("div", { className: "ib-st-loading-title" }, stageLabel),
			h("div", {
				className: "ib-st-loading-bar",
				role: "progressbar",
				"aria-label": stageLabel,
				"aria-valuemin": 0,
				"aria-valuemax": 100,
				"aria-valuenow": percent,
				"data-indeterminate": percent === undefined ? "true" : "false"
			}, h("i", { style: percent === undefined ? undefined : { width: `${percent}%` } })),
			h("div", { className: "ib-st-loading-meta" }, metaParts.join(" · ")),
			chain.length ? h("div", { className: "ib-st-loading-chain" },
				h("div", { className: "ib-task-chain", role: "list", "aria-label": "检索来源进度" },
					chain.map((row) => h("div", { key: row.id, className: "ib-task-chain-row", "data-status": row.status, role: "listitem" },
						h("span", { className: "ib-task-chain-name" }, row.label),
						h("span", { className: "ib-task-chain-status" },
							row.status === "hit"
								? `命中${Number.isFinite(Number(row.hits)) ? ` ${row.hits} 篇` : ""}`
								: row.status === "active" ? "检索中"
									: row.status === "skipped" ? `跳过：${row.reason ?? row.code ?? "未配置"}`
										: row.status === "failed" ? `失败：${row.reason ?? row.code ?? ""}`
											: "待检索")
					))
				)
			) : null
		)
	);
}const basisLabel = (value) => value === "fulltext" ? "全文方法" : value === "abstract" ? "摘要" : "标题";
const recLabel = (value) => value === "priority" ? "优先阅读" : value === "support" ? "补充参考" : "";
const journalIF = (journal) => {
	if (!journal) return 0;
	try { const raw = localStorage.getItem(`ib-lit-journal-metrics:${journal}`); const value = raw ? JSON.parse(raw) : null; return value && Number(value.impactFactor) > 0 ? Number(value.impactFactor) : 0; } catch { return 0; }
};

function reasonsFor(paper) {
	const raw = paper?.reasons ?? paper?.matchReason ?? "";
	const list = Array.isArray(raw) ? raw : String(raw).split(/\n|[；;]/).map((item) => item.trim()).filter(Boolean);
	return [0, 1, 2].map((index) => list[index] || "暂无补充");
}
function createRisText(task, candidates) {
	const lines = [];
	for (const paper of candidates) {
		lines.push("TY  - JOUR");
		for (const author of paper.authors || []) lines.push(`AU  - ${author}`);
		if (paper.title) lines.push(`TI  - ${paper.title}`);
		if (paper.journal) lines.push(`JO  - ${paper.journal}`);
		if (paper.year) lines.push(`PY  - ${paper.year}`);
		if (paper.doi) lines.push(`DO  - ${paper.doi}`);
		if (paper.abstract) lines.push(`AB  - ${paper.abstract}`);
		lines.push("ER  -", "");
	}
	return lines.join("\n");
}

export function downloadSearchRis(result) {
	const blob = new Blob([result.text || ""], { type: "application/x-research-info-systems" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = result.fileName || "search.ris";
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function SearchPaperContent({ paper, call, showOriginalTitle, detail, badge, onTitle }) {
	return h(React.Fragment, null,
			h(JournalCover, { journal: paper.journal, call, fallback: String((paper.journal || "PREPRINT").split(/\s+/)[0] || "PREPRINT").slice(0, 6) }),
			h("div", { className: "ib-st-paper-copy" },
				h("button", { type: "button", className: "ib-st-title", onClick: () => onTitle() }, showOriginalTitle ? (paper.title || "未命名文献") : (paper.titleZh || paper.title || "未命名文献")),
				h("div", { className: "ib-st-meta" }, [paper.journal, paper.year].filter(Boolean).join(" · ") || "来源未知", paper.addedToReading ? h("span", { className: "ib-st-added" }, "已加入精读") : null),
				h("ul", { className: "ib-st-reasons" }, h("li", null, reasonsFor(paper)[0])),
				detail
			),
			h("div", { className: "ib-st-paper-side" },
				badge ?? (recLabel(paper.recommendation) ? h("span", { className: "ib-st-rec", "data-kind": paper.recommendation }, `★ ${recLabel(paper.recommendation)}`) : null),
				h(SearchMetrics, { journal: paper.journal, call })
			));
}

export function SearchTasksPanel({ projectId, call, notify, onRequestArtifact, onChanged, onCount, onHideChat, onShowChat, onStartSearchChat, progressTasks = [], progressNow = Date.now(), onRetryProgress, onCancelProgress, onRefreshProgress, revision }) {
	const [tasks, setTasks] = useState([]);
	const [activeId, setActiveId] = useState("");
	const [taskQuery, setTaskQuery] = useState("");
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState("");
	const [roundFilter, setRoundFilter] = useState("");
	const [onlyPriority, setOnlyPriority] = useState(false);
	const [sortBy, setSortBy] = useState("relevance");
	const [metricsTick, setMetricsTick] = useState(0);
	const [readingFolders, setReadingFolders] = useState([]);
	const [readingFolderId, setReadingFolderId] = useState("");
	const selectAllRef = useRef(null);
	const [expanded, setExpanded] = useState("");
	const [selectedPaperId, setSelectedPaperId] = useState('');
	const [showOriginalTitle, setShowOriginalTitle] = useState(false);
	const [detailLang, setDetailLang] = useState("zh");
	const [composer, setComposer] = useState("");
	const [newTask, setNewTask] = useState(null);
	const [message, setMessage] = useState("");
	const [taskGroups, setTaskGroups] = useState([]);
	const [openGroupIds, setOpenGroupIds] = useState([]);

	const active = tasks.find((task) => task.id === activeId) || tasks[0] || null;
	const candidates = active?.candidates || [];
	// 选择态与精读条目一致：本地会话态，默认单选、Ctrl/⌘ 多选、Shift 范围选。
	const [selectedIds, setSelectedIds] = useState([]);
	const [draggingIds, setDraggingIds] = useState([]);
	const selectAnchor = useRef(null);
	const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
	useEffect(() => {
		const ids = new Set(candidates.map((row) => row.id));
		setSelectedIds((old) => old.every((id) => ids.has(id)) ? old : old.filter((id) => ids.has(id)));
	}, [candidates]);
	const choose = (event, id) => {
		const ids = visible.map((row) => row.id);
		if (event.shiftKey) {
			event.preventDefault();
			const start = ids.indexOf(selectAnchor.current), end = ids.indexOf(id);
			const range = start < 0 ? [id] : ids.slice(Math.min(start, end), Math.max(start, end) + 1);
			setSelectedIds((old) => event.ctrlKey || event.metaKey ? [...new Set([...old, ...range])] : range);
			if (start < 0) selectAnchor.current = id;
		} else if (event.ctrlKey || event.metaKey) {
			setSelectedIds((old) => old.includes(id) ? old.filter((value) => value !== id) : [...old, id]);
			selectAnchor.current = id;
		} else {
			setSelectedIds([id]);
			selectAnchor.current = id;
		}
	};
	const lastRound = active?.rounds?.at(-1);
	const visible = useMemo(() => {
		const round = roundFilter ? (active?.rounds || []).find((row) => row.id === roundFilter) : null;
		const filtered = candidates.filter((paper) => {
			if (round && !round.candidateIds?.includes(paper.id)) return false;
			if (onlyPriority && paper.recommendation !== "priority") return false;
			return true;
		});
		const rank = { priority: 0, support: 1, "": 2 };
		return filtered.slice().sort((a, b) => {
			if (sortBy === "year") return (Number(b.year) || 0) - (Number(a.year) || 0);
			if (sortBy === "if") return journalIF(b.journal) - journalIF(a.journal);
			return (rank[a.recommendation] ?? 2) - (rank[b.recommendation] ?? 2);
		});
	}, [candidates, roundFilter, onlyPriority, sortBy, metricsTick, active?.rounds]);

	const allVisibleSelected = visible.length > 0 && visible.every((paper) => selected.has(paper.id));
	const someVisibleSelected = visible.some((paper) => selected.has(paper.id));

	useEffect(() => {
		if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
	}, [someVisibleSelected, allVisibleSelected]);

	useEffect(() => {
		if (sortBy !== "if" || !candidates.length) return undefined;
		const journals = [...new Set(candidates.map((paper) => paper.journal).filter(Boolean))];
		const missing = journals.filter((journal) => journalIF(journal) <= 0);
		if (!missing.length) return undefined;
		let alive = true;
		void Promise.all(missing.map((journal) => call("tasks_journal_metrics", { request: { journal } }).then((value) => {
			if (value) { try { localStorage.setItem(`ib-lit-journal-metrics:${journal}`, JSON.stringify(value)); } catch { /* ignore */ } }
		}).catch(() => {}))).then(() => { if (alive) setMetricsTick((tick) => tick + 1); });
		return () => { alive = false; };
	}, [sortBy, active?.id, candidates.length, call]);

	const syncedCovers = useRef("");
	const selectedPaper = candidates.find((paper) => paper.id === selectedPaperId) || null;
	const detailTitle = selectedPaper ? (detailLang === "en" ? selectedPaper.title : selectedPaper.titleZh || selectedPaper.title) : "";
	const detailAbstract = selectedPaper ? (detailLang === "en" ? selectedPaper.abstract : selectedPaper.summaryZh || selectedPaper.abstract) : "";
	const load = useCallback(async (preserve = "", quiet = false) => {
		if (!quiet) setLoading(true);
		try {
			const result = await call("search_tasks_list", { request: { projectId } });
			const rows = result?.tasks || [];
			setTasks(rows);
			setActiveId(current => rows.some(row => row.id === (preserve || current)) ? (preserve || current) : (result?.activeTaskId || rows[0]?.id || ""));
			onCount?.(rows.length);
		} catch (error) { notify?.(error.message); }
		finally { setLoading(false); }
	}, [call, projectId, notify]);

	useEffect(() => { void load("", true); }, [load, revision]);

	const loadFolders = useCallback(async () => {
		try {
			const result = await call("tasks_reading_folders", { request: { projectId } });
			setReadingFolders(result?.folders || []);
		} catch (error) { notify?.(error.message); }
	}, [call, projectId, notify]);

	useEffect(() => { void loadFolders(); }, [loadFolders, revision]);

	// 综述关联只存于 review store：分组是投影，插件停用时静默退化为平铺列表。
	const loadGroups = useCallback(async () => {
		try {
			const result = await call("review_grouping", { request: { projectId } });
			setTaskGroups(result?.groups || []);
		} catch { setTaskGroups([]); }
	}, [call, projectId]);

	useEffect(() => { void loadGroups(); }, [loadGroups, revision]);

	useEffect(() => { if (active) setComposer(active.requirement || ""); setSelectedPaperId(""); setSelectedIds([]); selectAnchor.current = null; }, [active?.id]);

	const save = async (task, quiet = false) => {
		const result = await call("search_tasks_save", { request: { projectId, task } });
		const saved = result?.task;
		if (saved) {
			setTasks((old) => [saved, ...old.filter((row) => row.id !== saved.id)]);
			setActiveId(saved.id);
			if (!quiet) notify?.("检索任务已保存");
		}
		return saved;
	};

	const createTask = async () => {
		const title = String(newTask?.title || "").trim();
		const requirement = String(newTask?.requirement || "").trim();
		if (!title) { setMessage("请填写任务标题"); return; }
		try {
			const task = await save({ ...emptyTask(), id: `search-${Date.now().toString(36)}`, title, requirement }, true);
			setNewTask(null);
			setMessage("");
			notify?.("已创建检索任务");
			onShowChat?.();
			if (onRequestArtifact) {
				const prompt = `我刚在文献检索中创建了任务「${title}」（taskId: ${task.id}，projectId: ${projectId}）。当前需求：${requirement || "尚未填写"}。请先在科研助手里帮我细化检索需求：确认研究对象、材料/方法、必须条件、排除条件、时间范围、期望文献类型和排序偏好；一次只问最关键的问题，不要现在就开始检索。等我确认细化后的需求，再翻译成英文检索术语并调用 lab_search_task_primary 检索，然后用 lab_search_task_update_candidates 回写中文标题、摘要总结、匹配理由和推荐级别。`;
				if (onStartSearchChat) await onStartSearchChat(prompt, true, { taskId: task.id });
				else await onRequestArtifact(prompt, true);
			}
		} catch (error) { setMessage(error.message); }
	};
	const runSearch = async (withPrompt = false) => {
		if (!active) return;
		const prompt = withPrompt ? String(composer || "").trim() : active.requirement || active.title;
		if (!prompt) { setMessage("请先填写研究需求或检索式"); return; }
		setBusy("search");
		setMessage("");
		try {
			const result = await call("search_tasks_scopus_search", { request: { projectId, taskId: active.id, query: prompt, limit: 50 } });
			if (result?.task) {
				setTasks((old) => [result.task, ...old.filter((row) => row.id !== result.task.id)]);
				setActiveId(result.task.id);
			}
			const channel = { wos: "WoS", scopus: "Scopus", open: "开放库", web: "网页搜索" }[result?.database] || result?.database || "检索";
			notify?.(`${channel} 返回 ${result?.fetched || 0} 篇，新增 ${result?.added || 0} 篇`);
		} catch (error) {
			setMessage(error.message);
			notify?.(error.message);
		} finally { setBusy(""); }
	};

	const retryFromMessages = async () => {
		if (!active) return;
		const prompt = String(composer || "").trim();
		if (!prompt) { setMessage("请补充本轮需求"); return; }
		const next = { ...active, requirement: prompt, messages: [...(active.messages || []), { role: "user", text: prompt, at: new Date().toISOString() }] };
		await save(next, true);
		await runSearch(true);
	};

	// Candidate-level edits use the single-candidate patch RPC so a stale
	// whole-task save cannot clobber concurrent Agent writes; the authoritative
	// task returned by the backend reconciles the optimistic update.
	const reconcile = (saved) => { if (saved) setTasks((old) => [saved, ...old.filter((row) => row.id !== saved.id)]); };
	const patchCandidate = async (paper, patch, optimistic) => {
		reconcile(optimistic);
		try {
			const result = await call("search_tasks_patch_candidate", { request: { projectId, taskId: active.id, candidateId: paper.id, patch } });
			reconcile(result?.task);
		} catch (error) {
			reconcile(active);
			notify?.(error.message);
		}
	};

	const setFeedback = async (paper, feedback) => {
		const nextFeedback = paper.feedback === feedback ? "" : feedback;
		const optimistic = { ...active, candidates: candidates.map((row) => row.id === paper.id ? { ...row, feedback: nextFeedback } : row) };
		await patchCandidate(paper, { feedback: nextFeedback }, optimistic);
	};

	const clearSelection = () => { setSelectedIds([]); selectAnchor.current = null; };

	const toggleSelectAll = () => {
		if (!visible.length) return;
		setSelectedIds(allVisibleSelected ? [] : visible.map((paper) => paper.id));
		selectAnchor.current = null;
	};

	const exportRis = async () => {
		const ids = [...selected];
		const result = await call("search_tasks_export_ris", { request: { projectId, taskId: active.id, candidateIds: ids.length ? ids : visible.map((row) => row.id) } });
		downloadSearchRis(result);
	};

	const addToReading = async () => {
		if (!active || selected.size === 0) return;
		setBusy("reading");
		try {
			const result = await call("search_tasks_add_to_reading", { request: { projectId, taskId: active.id, candidateIds: [...selected], ...(readingFolderId ? { folderId: readingFolderId } : {}) } });
			notify?.(`已加入精读 ${result?.succeeded || 0} 篇${result?.failed ? `，失败 ${result.failed} 篇` : ""}`);
			await load(active.id);
			onChanged?.();
		} catch (error) { notify?.(error.message); }
		finally { setBusy(""); }
	};

	const paperNode = (paper, index) => {
		const detail = expanded === paper.id ? h("div", { className: "ib-st-detail" },
			paper.abstract ? h("p", null, paper.abstract) : h("p", { className: "muted" }, "该记录未返回摘要。"),
			h("div", null, paper.authors?.join(", ") || "作者未获取"),
			h("div", null, paper.doi ? h("a", { href: `https://doi.org/${paper.doi}`, target: "_blank", rel: "noreferrer" }, `DOI: ${paper.doi}`) : "无 DOI"),
			paper.sourceUrl ? h("a", { href: paper.sourceUrl, target: "_blank", rel: "noreferrer" }, "来源链接") : null
		) : null;
		return h("article", {
			key: paper.id, role: "option", tabIndex: 0, className: "ib-st-paper",
			"data-added": paper.addedToReading ? "true" : undefined,
			"data-selected": selected.has(paper.id) ? "true" : undefined,
			"data-dragging-entry": draggingIds.includes(paper.id) ? "true" : undefined,
			"aria-selected": selected.has(paper.id),
			draggable: true,
			onClick: (event) => { if (event.target.closest("input,label,a")) return; onHideChat?.(); choose(event, paper.id); setSelectedPaperId(paper.id); },
			onKeyDown: (event) => { if (event.target !== event.currentTarget) return; if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(event, paper.id); setSelectedPaperId(paper.id); } else if (event.key === "Escape") { event.preventDefault(); clearSelection(); } },
			onDragStart: (event) => {
				if (event.target.closest("input,label,a")) { event.preventDefault(); return; }
				event.stopPropagation();
				const ids = selected.has(paper.id) ? [...selected] : [paper.id];
				if (!selected.has(paper.id)) { setSelectedIds(ids); selectAnchor.current = paper.id; }
				event.dataTransfer.setData(SEARCH_DRAG_TYPE, JSON.stringify({ projectId, taskId: active.id, candidateIds: ids }));
				event.dataTransfer.effectAllowed = "copy";
				setDraggingIds(ids);
			},
			onDragEnd: () => setDraggingIds([])
		},
			h("label", { className: "ib-st-check" }, h("input", { type: "checkbox", checked: selected.has(paper.id), onClick: (event) => { event.stopPropagation(); choose(event, paper.id); }, onChange: () => {} }), h("span", null, String(index + 1).padStart(2, "0"))),
			h(SearchPaperContent, { paper, call, showOriginalTitle, detail, onTitle: () => setSelectedPaperId(paper.id) })
		);
	useEffect(() => {
		if (!active || !candidates.length) return;
		const journals = [...new Set(candidates.map((paper) => paper.journal).filter(Boolean))];
		if (!journals.length) return;
		const signature = active.id + ":" + journals.sort().join("|");
		if (syncedCovers.current === signature) return;
		syncedCovers.current = signature;
		void call("journal_covers_sync", { request: { journals } }).catch(() => {});
	}, [active?.id, candidates.length, call]);

	};const filteredTasks = tasks.filter((task) => !taskQuery || task.title.toLowerCase().includes(taskQuery.toLowerCase()));
	const taskGroupById = useMemo(() => {
		const map = new Map();
		for (const group of taskGroups) for (const id of group.searchTaskIds || []) if (!map.has(id)) map.set(id, group);
		return map;
	}, [taskGroups]);
	const revealedActive = useRef("");
	useEffect(() => {
		if (!active || revealedActive.current === active.id) return;
		const group = taskGroupById.get(active.id);
		if (!group) return;
		revealedActive.current = active.id;
		setOpenGroupIds((old) => old.includes(group.reviewId) ? old : [...old, group.reviewId]);
	}, [active?.id, taskGroupById]);
	const activeProgressTasks = useMemo(() => searchTasksProgressFor(progressTasks, active), [progressTasks, active]);
	const isSearching = useMemo(() => isSearchTaskInProgress(active, activeProgressTasks, busy), [active, activeProgressTasks, busy]);
	const handleRetryProgress = useCallback(async (task) => {
		if (task?.kind === "search-task" && active && task.refs?.searchTaskId === active.id) {
			await runSearch(false);
			await onRefreshProgress?.();
			return;
		}
		await onRetryProgress?.(task);
	}, [active, onRetryProgress, onRefreshProgress, runSearch]);
	useEffect(() => {
		if (revision !== undefined && !isSearching) return undefined;
		const timer = setInterval(() => { const activeEl = document.activeElement; if (busy || (activeEl && activeEl.matches("input,textarea,select,[contenteditable=true]"))) return; void load(active?.id || "", true); }, 2500);
		return () => clearInterval(timer);
	}, [active?.id, busy, load, revision, isSearching]);

	const activeRoundCount = active?.rounds?.length || 0;

	const taskNode = (task) => h("button", {
		key: task.id, type: "button", className: "ib-st-task", "data-active": task.id === active?.id ? "true" : undefined,
		// 点击检索记录条目仅在前端切换任务并展示进度，不唤出科研助手对话界面。
		onClick: () => { setActiveId(task.id); setExpanded(""); onHideChat?.(); }, onContextMenu: async (event) => { event.preventDefault(); event.stopPropagation(); if (!window.confirm(`删除检索任务「${task.title || "未命名任务"}」？`)) return; try { await call("search_tasks_delete", { request: { projectId, taskId: task.id } }); notify?.("已删除检索任务"); await load(); void loadGroups(); } catch (error) { notify?.(error.message); } }
	}, h("span", { className: "ib-st-task-icon" }, "▤"), h("span", { className: "ib-st-task-copy" }, h("b", null, task.title || "未命名任务")));
	// 同一综述的检索条目合并为一个可展开条目;搜索时平铺以保证命中可见。
	const groupedTaskNodes = () => {
		const seen = new Set();
		const nodes = [];
		for (const task of filteredTasks) {
			const group = taskQuery ? null : taskGroupById.get(task.id);
			if (!group) { nodes.push(taskNode(task)); continue; }
			if (seen.has(group.reviewId)) continue;
			seen.add(group.reviewId);
			const members = filteredTasks.filter((row) => taskGroupById.get(row.id)?.reviewId === group.reviewId);
			const open = openGroupIds.includes(group.reviewId);
			nodes.push(h("div", { key: `group-${group.reviewId}`, className: "ib-st-task-group", "data-open": open ? "true" : undefined },
				h("button", { type: "button", className: "ib-st-task-group-head", "aria-expanded": open, title: open ? "收起该综述的检索条目" : "展开该综述的检索条目", onClick: () => setOpenGroupIds((old) => open ? old.filter((id) => id !== group.reviewId) : [...old, group.reviewId]) },
					h("span", { className: "ib-st-task-group-caret", "aria-hidden": "true" }, open ? "▾" : "▸"),
					h("span", { className: "ib-st-task-group-copy" }, h("b", null, group.title || "未命名综述")),
					h("span", { className: "ib-st-task-group-count" }, String(members.length))),
				open ? h("div", { className: "ib-st-task-group-items" }, members.map(taskNode)) : null));
		}
		return nodes;
	};

	return h("div", { className: "ib-st" },
		h("aside", { className: "ib-st-tasks", "data-lit-guide": "search-tasks" },
			h("header", { className: "ib-st-tasks-head" }, h("b", null, "检索任务"), h("button", { type: "button", className: "ib-st-add", "data-lit-guide": "search-new", title: "新建任务", onClick: () => setNewTask({ title: "", requirement: "" }) }, "+")),
			h("label", { className: "ib-st-search" }, h("span", { "aria-hidden": "true" }, "⌕"), h("input", { value: taskQuery, placeholder: "搜索任务", onChange: (event) => setTaskQuery(event.target.value) })),
			h("div", { className: "ib-st-task-list" }, loading ? h("div", { className: "ib-st-empty" }, "加载中…") : filteredTasks.length === 0 ? h("div", { className: "ib-st-empty" }, "暂无检索任务") : groupedTaskNodes())
		),
		h("main", { className: "ib-st-main", "data-lit-guide": "search-main" },
			active ? h(React.Fragment, null,
				h("header", { className: "ib-st-head" },
					h("h2", null, active.title || "未命名检索任务"),
					h("div", { className: "ib-st-head-right" },
						h("span", { className: "ib-st-count" }, `候选文献 ${candidates.length}`),
						h("button", { type: "button", className: "ib-st-link", onClick: () => setSelectedPaperId("") }, "检索策略"))),
				h("div", { className: "ib-st-toolbar" },
					h("label", { className: "ib-st-selectall" }, h("input", { ref: selectAllRef, type: "checkbox", checked: allVisibleSelected, onChange: () => void toggleSelectAll() }), h("span", null, "全选")),
					h("span", { className: "ib-st-toolbar-sep", "aria-hidden": "true" }),
					h("label", { className: "ib-st-roundselect" }, h("span", null, "轮次"), h("select", { value: roundFilter, onChange: (event) => setRoundFilter(event.target.value) }, h("option", { value: "" }, "全部轮次"), (active.rounds || []).map((round, index) => h("option", { key: round.id, value: round.id }, `第${round.index || index + 1}轮`)))),
					h("label", { className: "ib-st-priority" }, h("input", { type: "checkbox", checked: onlyPriority, onChange: (event) => setOnlyPriority(event.target.checked) }), h("span", null, "仅优先阅读")),
					h("span", { className: "ib-st-spacer" }),
					h("button", { type: "button", className: "ib-st-chip", "data-active": !showOriginalTitle ? "true" : undefined, onClick: () => setShowOriginalTitle((value) => !value) }, showOriginalTitle ? "显示译文" : "翻译标题"),
					h("label", { className: "ib-st-sort" }, h("svg", { className: "ib-st-sort-icon", width: "14", height: "14", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, h("path", { d: "M22 3H2l8 9.46V19l4 2v-8.54L22 3z" })), h("select", { value: sortBy, onChange: (event) => setSortBy(event.target.value), title: "排序方式" }, h("option", { value: "relevance" }, "相关性排序"), h("option", { value: "year" }, "年份排序"), h("option", { value: "if" }, "IF 排序")))),
				h("div", { className: "ib-st-candidates", "data-lit-guide": "search-candidates", role: "listbox", "aria-label": "检索候选文献", "aria-multiselectable": true },
					visible.length === 0
						? (candidates.length === 0 && isSearching
							? h(SearchLoadingState, { task: active, progressTask: activeProgressTasks[0] || null, now: progressNow })
							: candidates.length > 0
								? h("div", { className: "ib-st-empty big" }, "当前筛选条件下无匹配文献。")
								: activeProgressTasks.some((row) => row.state === "failed")
									? h("div", { className: "ib-st-loading-center" },
										h("div", { className: "ib-st-loading-card" },
											h(TaskProgressList, { tasks: activeProgressTasks, now: progressNow, variant: "detail", title: "检索任务状态", maxVisible: 2, onRetry: handleRetryProgress, onCancel: onCancelProgress, onRefresh: onRefreshProgress, notify })
										)
									)
									: h("div", { className: "ib-st-empty big" }, active.requirement ? "尚无候选文献，发起检索后将在此显示加载进度与结果。" : "先补充研究需求，再开始检索。"))
						: h(React.Fragment, null,
							isSearching && activeProgressTasks.length > 0
								? h("div", { className: "ib-st-inline-progress" },
									h(TaskProgressList, { tasks: activeProgressTasks, now: progressNow, variant: "detail", title: null, maxVisible: 2, onRetry: handleRetryProgress, onCancel: onCancelProgress, onRefresh: onRefreshProgress, notify })
								)
								: null,
							visible.map(paperNode))),
				h("footer", { className: "ib-st-batch", "data-lit-guide": "search-batch" }, h("span", null, `已选 ${selected.size} 篇`), h("button", { type: "button", className: "ib-st-link", onClick: () => void clearSelection(), disabled: selected.size === 0 }, "清空"), h("span", { className: "ib-st-spacer" }), h("button", { type: "button", className: "ib-st-secondary", onClick: () => void exportRis() }, "导出 RIS"), h("label", { className: "ib-st-roundselect" }, h("span", null, "精读文件夹"), h("select", { value: readingFolderId, onChange: (event) => setReadingFolderId(event.target.value), title: "加入精读的目标文件夹" }, h("option", { value: "" }, "未分类"), readingFolders.map((folder) => h("option", { key: folder.id, value: folder.id }, folder.name)))), h("button", { type: "button", className: "ib-st-primary", onClick: () => void addToReading(), disabled: selected.size === 0 || busy === "reading" }, busy === "reading" ? "加入中…" : `加入精读 (${selected.size})`))
			) : h("div", { className: "ib-st-empty big" }, "选择或新建检索任务"),
			message ? h("div", { className: "ib-st-error" }, message) : null
		),
		h("aside", { className: "ib-st-detail-pane" },
			selectedPaper ? h(React.Fragment, null,
				h("div", { className: "ib-st-detail-head" },
					h(JournalCover, { journal: selectedPaper.journal, call, fallback: String((selectedPaper.journal || "PREPRINT").split(/\s+/)[0] || "PREPRINT").slice(0, 6), large: true }),
					h("div", { className: "ib-st-detail-copy" }, h("div", { className: "ib-st-detail-title-row" }, h("h3", null, detailTitle || "未命名文献"), h("button", { type: "button", className: "ib-st-lang", onClick: () => setDetailLang((value) => value === "zh" ? "en" : "zh") }, detailLang === "zh" ? "EN" : "中文")), h("p", null, [selectedPaper.journal, selectedPaper.year].filter(Boolean).join(" · ") || "来源未知"))
				),
				h("section", { className: "ib-st-detail-section" }, h("h4", null, "摘要"), h("p", null, detailAbstract || "该记录未返回摘要。")),
				h("section", { className: "ib-st-detail-section" }, h("h4", null, "作者"), h("p", null, selectedPaper.authors?.join(", ") || "作者未获取")),
				h("section", { className: "ib-st-detail-section" }, h("h4", null, "来源"), h("p", null, selectedPaper.doi ? h("a", { href: `https://doi.org/${selectedPaper.doi}`, target: "_blank", rel: "noreferrer" }, `DOI: ${selectedPaper.doi}`) : "无 DOI"), selectedPaper.sourceUrl ? h("a", { href: selectedPaper.sourceUrl, target: "_blank", rel: "noreferrer" }, "打开来源链接") : null),
			 ) : h(SearchTaskDetail, { task: active, lastRound, progressTasks: activeProgressTasks, progressNow, onRetryProgress: handleRetryProgress, onCancelProgress, onRefreshProgress, notify })
		),
		newTask ? h("div", { className: "ib-st-modal", onClick: (event) => { if (event.target === event.currentTarget) setNewTask(null); } }, h("section", { className: "ib-st-dialog" }, h("h3", null, "新建检索任务"), h("label", null, "任务标题", h("input", { autoFocus: true, value: newTask.title, placeholder: "例如：不同成分血栓的体外制备", onChange: (event) => setNewTask({ ...newTask, title: event.target.value }) })), h("label", null, "研究需求", h("textarea", { value: newTask.requirement, placeholder: "描述研究对象、材料、方法、必须条件和排除条件…", onChange: (event) => setNewTask({ ...newTask, requirement: event.target.value }) })), h("div", { className: "ib-st-dialog-actions" }, h("button", { type: "button", className: "ib-st-link", onClick: () => setNewTask(null) }, "取消"), h("button", { type: "button", className: "ib-st-primary", onClick: () => void createTask() }, "创建任务")))) : null
	);
}
