/**
 * B1 统一任务进度组件（自包含，不依赖 A5）。
 *
 * 对外契约：
 *   TaskProgressList({ tasks, now, variant, onOpenSession, onRetry, onCancel, onOpenTask })
 * A5 落地后可以只替换本文件/样式，数据仍是 TaskProgress[]，
 * 或继续使用 TaskProgressTray/TaskProgressPanel 的远端适配。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { EntryConversationButton } from "../entry-conversation.js";
import { taskProgressCss } from "./task-progress.css.js";

export const DEFAULT_MIN_VISIBLE_MS = 2000;
const SUCCEEDED_VISIBLE_MS = 10 * 60 * 1000;
const CANCELLED_VISIBLE_MS = 5 * 60 * 1000;
const FAILED_VISIBLE_MS = 24 * 60 * 60 * 1000;

export const TASK_STATE_LABELS = Object.freeze({
	queued: "排队中",
	running: "执行中",
	waiting: "等待用户介入",
	succeeded: "已完成",
	failed: "失败",
	cancelled: "已取消"
});

const STATE_TONES = Object.freeze({
	queued: "muted",
	running: "run",
	waiting: "warn",
	succeeded: "ok",
	failed: "danger",
	cancelled: "muted"
});

export function taskStateLabel(state) {
	return TASK_STATE_LABELS[state] ?? "处理中";
}

export function taskStateTone(state) {
	return STATE_TONES[state] ?? "muted";
}

function timeOf(value) {
	if (!value) return undefined;
	const parsed = Date.parse(String(value));
	return Number.isFinite(parsed) ? parsed : undefined;
}

export function formatDuration(ms) {
	const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
	if (seconds < 60) return `${seconds} 秒`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分`;
	const hours = Math.floor(minutes / 60);
	return minutes % 60 ? `${hours} 小时 ${minutes % 60} 分` : `${hours} 小时`;
}

export function formatBytes(bytes) {
	const value = Number(bytes);
	if (!Number.isFinite(value) || value <= 0) return "";
	if (value < 1024) return `${value} B`;
	if (value < 1048576) return `${(value / 1024).toFixed(1)} KB`;
	if (value < 1073741824) return `${(value / 1048576).toFixed(1)} MB`;
	return `${(value / 1073741824).toFixed(2)} GB`;
}

function relativeAge(ms) {
	const value = Math.max(0, Number(ms) || 0);
	if (value < 5000) return "刚刚";
	if (value < 60000) return `${Math.floor(value / 1000)} 秒前`;
	if (value < 3600000) return `${Math.floor(value / 60000)} 分钟前`;
	return `${Math.floor(value / 3600000)} 小时前`;
}

/** 与服务端 isProgressVisible 保持同一口径；客户端额外执行 >2s 才显示。 */
export function taskIsVisible(task, now = Date.now(), minVisibleMs = DEFAULT_MIN_VISIBLE_MS) {
	if (!task?.state) return false;
	const started = timeOf(task.startedAt ?? task.updatedAt) ?? now;
	const finished = timeOf(task.finishedAt ?? task.updatedAt) ?? now;
	if (["queued", "running", "waiting"].includes(task.state)) return now - started >= minVisibleMs;
	if (task.state === "succeeded") return now - started >= minVisibleMs && now - finished <= SUCCEEDED_VISIBLE_MS;
	if (task.state === "failed") return now - finished <= FAILED_VISIBLE_MS;
	if (task.state === "cancelled") return now - finished <= CANCELLED_VISIBLE_MS;
	return false;
}

/**
 * 文献插件远端适配层：项目级任务列表，刷新/切标签页后从服务端重建。
 * A5 接管后可把本 hook 换成 A5 store，组件本身不需要变。
 */
export function useTaskProgress({ projectId, call, active = true, intervalMs = 2500, minVisibleMs = DEFAULT_MIN_VISIBLE_MS } = {}) {
	const [snapshot, setSnapshot] = useState({ tasks: [], revision: null, error: "" });
	const [now, setNow] = useState(() => Date.now());
	const alive = useRef(true);
	const sequence = useRef(0);

	const refresh = useCallback(async () => {
		if (!projectId || !call) return null;
		const current = ++sequence.current;
		try {
			// 侧栏适配层会把第二个参数原样转发给远端方法；母包的 panel 适配层也能接受
			// 顶层 projectId，因此这里不再包一层 request。
			const result = await call("literature_task_progress", { projectId });
			if (!alive.current || current !== sequence.current) return null;
			const next = {
				tasks: Array.isArray(result?.tasks) ? result.tasks : [],
				revision: result?.revision ?? null,
				error: ""
			};
			setSnapshot(next);
			return next;
		} catch (error) {
			if (alive.current && current === sequence.current) setSnapshot((previous) => ({ ...previous, error: error?.message ?? String(error) }));
			return null;
		}
	}, [projectId, call]);

	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
		};
	}, []);

	// 切换课题时立即清空旧列表并让在途响应失效，避免在 B 课题里操作 A 的任务。
	useEffect(() => {
		sequence.current += 1;
		setSnapshot({ tasks: [], revision: null, error: "" });
	}, [projectId]);

	useEffect(() => {
		if (!projectId || !call || !active) return undefined;
		let cancelled = false;
		let timer;
		const run = async () => {
			await refresh();
			if (!cancelled) timer = setTimeout(run, intervalMs);
		};
		run();
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [projectId, call, active, intervalMs, refresh]);

	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, []);

	const tasks = useMemo(() => snapshot.tasks.filter((task) => taskIsVisible(task, now, minVisibleMs)), [snapshot.tasks, now, minVisibleMs]);
	return { tasks, allTasks: snapshot.tasks, revision: snapshot.revision, error: snapshot.error, now, refresh };
}

function elapsedText(task, now) {
	const started = timeOf(task.startedAt ?? task.updatedAt);
	if (!started) return "";
	const terminal = ["succeeded", "failed", "cancelled"].includes(task.state);
	const finished = terminal ? timeOf(task.finishedAt ?? task.updatedAt) : now;
	const elapsed = Math.max(0, (finished ?? now) - started);
	if (task.state === "queued") return `已排队 ${formatDuration(elapsed)}`;
	if (task.state === "waiting") return `已等待 ${formatDuration(elapsed)}`;
	if (task.state === "running") return `已执行 ${formatDuration(elapsed)}`;
	return `耗时 ${formatDuration(elapsed)}`;
}

function progressSummary(task) {
	const progress = task.progress ?? {};
	if (Number.isFinite(Number(progress.percent))) return `进度 ${Math.round(Number(progress.percent))}%`;
	if (progress.unit === "byte" && Number(progress.completed) > 0) {
		return `${formatBytes(progress.completed)}${Number(progress.total) > 0 ? ` / ${formatBytes(progress.total)}` : ""}`;
	}
	if (Number(progress.total) > 0 && Number(progress.completed) >= 0) return `${progress.completed} / ${progress.total}`;
	return "";
}

const TIMELINE_STATUS_LABELS = Object.freeze({
	done: "已完成",
	active: "进行中",
	failed: "失败",
	skipped: "已跳过",
	cancelled: "已取消",
	pending: "待执行"
});

function countdownText(expiresAt, now) {
	const expires = timeOf(expiresAt);
	if (!expires) return "";
	const left = expires - now;
	if (left <= 0) return "已过期";
	const seconds = Math.floor(left / 1000);
	const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
	const ss = String(seconds % 60).padStart(2, "0");
	return `${mm}:${ss}`;
}

function TaskTimeline({ timeline }) {
	const phases = Array.isArray(timeline) ? timeline : [];
	if (!phases.length) return null;
	return h("div", { className: "ib-task-timeline", role: "list", "aria-label": "任务阶段" },
		phases.map((phase, index) => h("span", {
			key: phase.key,
			className: "ib-task-timeline-chip",
			"data-status": phase.status,
			role: "listitem",
			title: `${phase.label}：${TIMELINE_STATUS_LABELS[phase.status] ?? phase.status}`
		}, index ? h("i", { "aria-hidden": true }, "›") : null, phase.label))
	);
}

function SearchChain({ chain }) {
	const rows = Array.isArray(chain) ? chain : [];
	if (!rows.length) return null;
	return h("div", { className: "ib-task-chain", role: "list", "aria-label": "检索降级链" },
		rows.map((row) => h("div", { key: row.id, className: "ib-task-chain-row", "data-status": row.status, role: "listitem" },
			h("span", { className: "ib-task-chain-name" }, row.label),
			h("span", { className: "ib-task-chain-status" },
				row.status === "hit"
					? `命中${Number.isFinite(Number(row.hits)) ? ` ${row.hits} 篇` : ""}${Number.isFinite(Number(row.total)) ? ` · 累计 ${row.total}` : ""}`
					: row.status === "active" ? "检索中"
						: row.status === "skipped" ? `跳过：${row.reason ?? row.code ?? "未配置"}`
							: row.status === "failed" ? `失败：${row.reason ?? row.code ?? ""}`
								: "待检索")
		))
	);
}

function SubagentList({ agents, now }) {
	const rows = Array.isArray(agents) ? agents : [];
	if (!rows.length) return null;
	return h("div", { className: "ib-task-subagents", role: "list", "aria-label": "并发子智能体" },
		rows.map((agent) => h("div", { key: agent.id, className: "ib-task-subagent", "data-status": agent.status, role: "listitem" },
			h("span", { className: "ib-task-subagent-name", title: agent.title }, agent.title),
			h("span", { className: "ib-task-subagent-step" }, agent.stepLabel ? `${agent.stepLabel} · ${agent.stepStatus ?? ""}`.trim() : agent.status === "failed" ? "执行失败" : "执行中"),
			agent.error ? h("span", { className: "ib-task-subagent-error", title: agent.error }, agent.error) : null,
			agent.lastProgressAt ? h("span", { className: "ib-task-subagent-age" }, `${relativeAge(now - (timeOf(agent.lastProgressAt) ?? now))}进展`) : null
		))
	);
}

function QueueDetail({ task, now }) {
	const items = Array.isArray(task.meta?.items) ? task.meta.items : [];
	const recent = Array.isArray(task.meta?.recent) ? task.meta.recent : [];
	const next = task.meta?.nextExpiresAt;
	return h("div", { className: "ib-task-queue" },
		items.length ? h("div", { className: "ib-task-queue-items", role: "list", "aria-label": "队列中的捕获任务" },
			items.map((item) => h("div", { key: item.taskId, className: "ib-task-queue-row", role: "listitem" },
				h("span", { className: "ib-task-queue-name", title: item.title }, item.title),
				h("span", null, item.phase === "queued" ? "排队" : item.phase === "waiting-login" ? "待登录" : item.phase === "verification" ? "待人机验证" : item.phase),
				item.expiresAt ? h("span", { className: "ib-task-queue-expiry" }, `监听 ${countdownText(item.expiresAt, now)}`) : null
			))) : null,
		next ? h("div", { className: "ib-task-queue-next" }, `最近一次监听将在 ${countdownText(next, now)} 后过期`) : null,
		recent.length ? h("div", { className: "ib-task-queue-recent" },
			h("span", null, "最近归档："),
			recent.map((item) => h("span", { key: item.taskId, "data-state": item.state, title: item.error ?? "" }, item.title)).reduce((nodes, node) => nodes.length ? [...nodes, "、", node] : [node], []))
			: null
	);
}

function TaskRow({ task, now, actions }) {
	const state = task.state;
	const stage = task.stage?.label ?? task.stage?.key ?? "";
	const percent = Number.isFinite(Number(task.progress?.percent)) ? Math.max(0, Math.min(100, Number(task.progress.percent))) : undefined;
	const indeterminate = state === "running" && percent === undefined;
	const liveness = task.liveness?.state;
	const heartbeatAge = now - (timeOf(task.heartbeatAt ?? task.lastProgressAt ?? task.updatedAt) ?? now);
	const progressAge = now - (timeOf(task.lastProgressAt ?? task.updatedAt) ?? now);
	const waiting = task.waiting?.message;
	const error = task.error?.message;
	const summary = progressSummary(task);
	const stalled = liveness === "stalled" && ["queued", "running"].includes(state);
	const metaText = stage || (state === "waiting" ? "等待后续处理" : "正在执行");
	const batch = task.meta?.batch;
	const batchText = batch?.total && Number.isInteger(Number(batch.index)) ? `批次 ${Number(batch.index) + 1}/${batch.total}` : "";
	const roundText = Number.isInteger(Number(task.meta?.round)) ? `第 ${Number(task.meta.round)} 轮` : "";
	const expiresAt = task.meta?.expiresAt;
	const listening = expiresAt && !["succeeded", "failed", "cancelled"].includes(state) ? countdownText(expiresAt, now) : "";
	const transition = task.meta?.transition;
	const transitionText = transition?.toStage === "fulltext"
		? `全文转场：继承 ${transition.stats?.paperCount ?? 0} 篇文献 / ${transition.stats?.mappedReportCount ?? 0} 份方向报告，初始化 ${transition.stats?.workPackageCount ?? 0} 个工作包`
		: "";

	return h("div", { className: "ib-task-progress-item", "data-state": state, "data-liveness": liveness ?? "unknown" },
		h("div", { className: "ib-task-progress-row" },
			h("span", { className: "ib-task-progress-kind" }, task.subtitle ?? task.kind ?? "任务"),
			h("span", { className: "ib-task-progress-title", title: task.title }, task.title || task.id),
			h("span", { className: "ib-task-progress-chip", "data-tone": taskStateTone(state) }, taskStateLabel(state)),
			stalled ? h("span", { className: "ib-task-progress-chip", "data-tone": "warn", title: `最近一次心跳/进展在 ${relativeAge(heartbeatAge)}` }, "疑似卡死") : null
		),
		h("div", { className: "ib-task-progress-meta" },
			h("span", { className: "ib-task-progress-stage", title: metaText }, metaText),
			h("span", null, elapsedText(task, now)),
			summary ? h("span", null, summary) : null,
			batchText ? h("span", null, batchText) : null,
			roundText ? h("span", null, roundText) : null,
			transitionText ? h("span", { title: "申请书定稿 → 全文写作转场" }, transitionText) : null,
			listening ? h("span", { title: "文献浏览器监听剩余时间" }, `监听 ${listening}`) : null,
			state === "running" && !stalled && progressAge > 5000 ? h("span", { title: "最近一次真实进展" }, `${relativeAge(progressAge)}有进展`) : null
		),
		h(TaskTimeline, { timeline: task.meta?.timeline }),
		h(SearchChain, { chain: task.meta?.searchChain }),
		h(SubagentList, { agents: task.meta?.subagents, now }),
		task.meta?.queue ? h(QueueDetail, { task, now }) : null,
		percent !== undefined || indeterminate
			? h("div", { className: "ib-task-progress-bar", "data-indeterminate": indeterminate ? "true" : "false" },
				h("i", { style: percent === undefined ? undefined : { width: `${percent}%` } })
			)
			: null,
		waiting ? h("div", { className: "ib-task-progress-wait" }, h("span", null, "等待："), h("span", null, waiting)) : null,
		task.meta?.previewError ? h("div", { className: "ib-task-progress-wait", title: task.meta.previewError }, h("span", null, "Office 预览失败："), h("span", null, task.meta.previewError)) : null,
		error ? h("div", { className: "ib-task-progress-error", title: task.error?.code ?? "" }, h("span", null, "失败原因："), h("span", null, error)) : null,
		actions ? h("div", { className: "ib-task-progress-actions" }, actions) : null
	);
}

/**
 * 纯展示组件。A5 可以直接传 tasks/now，也可以复用 TaskProgressTray 的远端适配。
 */
export function TaskProgressList({
	tasks = [],
	now = Date.now(),
	variant = "panel",
	title = "任务进度",
	emptyText = "暂无可显示的任务",
	maxVisible = 6,
	error = "",
	onOpenSession,
	onRetry,
	onCancel,
	onOpenTask,
	onRefresh,
	notify
}) {
	const [busy, setBusy] = useState("");
	const [expanded, setExpanded] = useState(false);
	const list = Array.isArray(tasks) ? tasks : [];
	const visible = list.slice(0, expanded ? list.length : maxVisible);
	const hidden = Math.max(0, list.length - visible.length);

	const run = async (task, action, handler) => {
		if (!handler || busy) return;
		const key = `${task.id}:${action}`;
		setBusy(key);
		try {
			await handler(task);
			await onRefresh?.();
		} catch (failure) {
			notify?.(failure?.message ?? String(failure));
		} finally {
			setBusy("");
		}
	};

	if (!visible.length && !error) return null;

	return h("div", { className: "ib-task-progress", "data-variant": variant },
		title !== null ? h("div", { className: "ib-task-progress-head" },
			h("span", null, title),
			h("small", null, error ? "进度同步失败" : `${list.length} 个任务`)
		) : null,
		error && !visible.length ? h("div", { className: "ib-task-progress-empty" }, error) : null,
		h("div", { className: "ib-task-progress-list" }, visible.map((task) => {
			const sessionId = task.actions?.openSession && task.session?.role !== "background" ? task.session?.id : null;
			const disabled = Boolean(busy);
			const actions = [
				sessionId && onOpenSession ? h(EntryConversationButton, {
					key: "session",
					sessionId,
					onOpen: () => onOpenSession?.(task),
					notify
				}) : null,
				task.actions?.openTask && onOpenTask
					? h("button", { key: "open", type: "button", className: "ib-task-progress-btn", disabled, onClick: () => run(task, "open", onOpenTask) }, "查看")
					: null,
				task.actions?.retry && onRetry
					? h("button", { key: "retry", type: "button", className: "ib-task-progress-btn", "data-primary": "true", disabled, onClick: () => run(task, "retry", onRetry) }, busy === `${task.id}:retry` ? "重试中…" : "重试")
					: null,
				task.actions?.cancel && onCancel
					? h("button", { key: "cancel", type: "button", className: "ib-task-progress-btn", disabled, onClick: () => run(task, "cancel", onCancel) }, "取消")
					: null,
				task.session?.role === "background" && task.refs?.bundleId
					? h("span", { key: "background", className: "ib-task-progress-chip" }, "后台任务")
					: null
			];
			return h(TaskRow, { key: task.id, task, now, actions });
		})),
		hidden > 0 || (expanded && list.length > maxVisible)
			? h("div", { className: "ib-task-progress-more" },
				h("button", { type: "button", className: "ib-task-progress-btn", onClick: () => setExpanded((value) => !value) }, expanded ? "收起任务" : `展开全部（另有 ${hidden} 个）`)
			)
			: null
	);
}

/** 插件内可直接使用的紧凑托盘：负责远端轮询，展示交给 TaskProgressList。 */
export function TaskProgressTray({ projectId, call, active = true, intervalMs = 2500, minVisibleMs = DEFAULT_MIN_VISIBLE_MS, maxVisible = 3, ...rest }) {
	const progress = useTaskProgress({ projectId, call, active, intervalMs, minVisibleMs });
	return h(TaskProgressList, {
		...rest,
		tasks: progress.tasks,
		now: progress.now,
		error: progress.error,
		variant: "tray",
		maxVisible,
		onRefresh: progress.refresh
	});
}

/** 课题面板里的完整列表。 */
export function TaskProgressPanel({ projectId, call, active = true, intervalMs = 2500, minVisibleMs = DEFAULT_MIN_VISIBLE_MS, maxVisible = 10, ...rest }) {
	const progress = useTaskProgress({ projectId, call, active, intervalMs, minVisibleMs });
	return h(TaskProgressList, {
		...rest,
		tasks: progress.tasks,
		now: progress.now,
		error: progress.error,
		variant: "panel",
		maxVisible,
		onRefresh: progress.refresh
	});
}

export { taskProgressCss };
