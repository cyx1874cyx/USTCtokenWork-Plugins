/**
 * B1 统一任务进度模型（自包含，不依赖 A5）。
 *
 * 这里只放纯函数与常量：六态、liveness 派生、TaskProgress 构造、心跳/停滞档位、
 * task.* 事件。不要在这里读取存储或调用 Cordis。
 */

export const TASK_STATES = Object.freeze(["queued", "running", "waiting", "succeeded", "failed", "cancelled"]);
export const TASK_LIVENESS = Object.freeze(["active", "stalled", "unknown"]);
export const TERMINAL_STATES = new Set(["succeeded", "failed", "cancelled"]);

export const TASK_STATE_LABELS = Object.freeze({
	queued: "排队中",
	running: "执行中",
	waiting: "等待用户介入",
	succeeded: "已完成",
	failed: "失败",
	cancelled: "已取消"
});

export const TASK_LIVENESS_LABELS = Object.freeze({
	active: "正常执行",
	stalled: "疑似卡死",
	unknown: "状态未知"
});

export const DEFAULT_MIN_VISIBLE_MS = 2000;
export const SUCCEEDED_VISIBLE_MS = 10 * 60 * 1000;
export const FAILED_VISIBLE_MS = 24 * 60 * 60 * 1000;

/** 不同任务类别的心跳/停滞档位；A5 可整体替换，但不要在各任务里散落魔法数。 */
export const PROGRESS_PROFILES = Object.freeze({
	tool: Object.freeze({ heartbeatMs: 5_000, staleAfterMs: 20_000, stallAfterMs: 30_000 }),
	compute: Object.freeze({ heartbeatMs: 10_000, staleAfterMs: 45_000, stallAfterMs: 120_000 }),
	browser: Object.freeze({ heartbeatMs: 10_000, staleAfterMs: 60_000, stallAfterMs: 60_000 }),
	review: Object.freeze({ heartbeatMs: 30_000, staleAfterMs: 120_000, stallAfterMs: 300_000 })
});

const PROFILE_BY_KIND = Object.freeze({
	search: "tool",
	"search-task": "tool",
	"pdf-intake": "compute",
	"prepare-paper": "compute",
	"reading-report": "tool",
	presentation: "compute",
	translation: "compute",
	capture: "browser",
	download: "browser",
	review: "review"
});

const GENERIC_STATE_MAP = Object.freeze({
	pending: "queued",
	draft: "queued",
	queued: "queued",
	armed: "queued",
	running: "running",
	uploading: "running",
	downloading: "running",
	"resolving-oa": "running",
	"opening-publisher": "running",
	"locating-pdf": "running",
	"under-review": "waiting",
	waiting: "waiting",
	waiting_material: "waiting",
	paused: "waiting",
	"waiting-login": "waiting",
	"verification-required": "waiting",
	"supplement-pending": "waiting",
	supplement_pending: "waiting",
	succeeded: "succeeded",
	completed: "succeeded",
	ready: "succeeded",
	answered: "succeeded",
	generated: "succeeded",
	failed: "failed",
	rejected: "failed",
	"no-access": "failed",
	expired: "failed",
	stalled: "failed",
	"heartbeat-lost": "failed",
	cancelled: "cancelled",
	canceled: "cancelled"
});

export function isTerminalState(state) {
	return TERMINAL_STATES.has(state);
}

export function normalizeTaskState(value, fallback = "queued") {
	const key = String(value ?? "").trim().toLowerCase().replace(/\s+/g, "_");
	return GENERIC_STATE_MAP[key] ?? (TASK_STATES.includes(key) ? key : fallback);
}

export function profileNameForKind(kind) {
	return PROFILE_BY_KIND[kind] ?? "tool";
}

export function profileForKind(kind) {
	return PROGRESS_PROFILES[profileNameForKind(kind)];
}

function toTimestamp(value) {
	if (value === undefined || value === null || value === "") return undefined;
	if (typeof value === "number" && Number.isFinite(value)) return value;
	const parsed = Date.parse(String(value));
	return Number.isFinite(parsed) ? parsed : undefined;
}

function isoOrUndefined(value) {
	if (!value) return undefined;
	const parsed = toTimestamp(value);
	return parsed === undefined ? undefined : new Date(parsed).toISOString();
}

/**
 * 心跳只证明“进程还活着”，不证明“业务在前进”。
 * running 超过阈值只返回 stalled，绝不在这里改成 failed。
 */
export function deriveLiveness({ state, heartbeatAt, lastProgressAt, now = Date.now(), profile } = {}) {
	const normalized = normalizeTaskState(state, "unknown");
	if (isTerminalState(normalized) || normalized === "waiting") {
		return { state: "unknown", ageMs: undefined, idleMs: undefined, staleAfterMs: profile?.staleAfterMs };
	}
	const current = typeof now === "number" ? now : toTimestamp(now) ?? Date.now();
	const heartbeat = toTimestamp(heartbeatAt);
	const progress = toTimestamp(lastProgressAt);
	const effectiveHeartbeat = heartbeat ?? progress;
	if (effectiveHeartbeat === undefined) {
		return { state: "unknown", ageMs: undefined, idleMs: progress === undefined ? undefined : Math.max(0, current - progress), staleAfterMs: profile?.staleAfterMs };
	}
	const ageMs = Math.max(0, current - effectiveHeartbeat);
	const idleMs = progress === undefined ? undefined : Math.max(0, current - progress);
	const staleAfterMs = profile?.staleAfterMs ?? PROGRESS_PROFILES.tool.staleAfterMs;
	const stallAfterMs = profile?.stallAfterMs ?? staleAfterMs;
	const stalled = ageMs > staleAfterMs || (idleMs !== undefined && idleMs > stallAfterMs);
	return {
		state: stalled ? "stalled" : "active",
		ageMs,
		idleMs,
		staleAfterMs
	};
}

/** 统一 TaskProgress 构造：所有字段都可缺省，列表端拿到的形状稳定。 */
export function createTaskProgress(input = {}, now = Date.now()) {
	const kind = input.kind ?? "search";
	const state = normalizeTaskState(input.state ?? input.status, "queued");
	const profile = input.profile ?? profileForKind(kind);
	const updatedAt = isoOrUndefined(input.updatedAt) ?? new Date(now).toISOString();
	const startedAt = isoOrUndefined(input.startedAt);
	const finishedAt = isoOrUndefined(input.finishedAt) ?? (isTerminalState(state) ? updatedAt : undefined);
	const lastProgressAt = isoOrUndefined(input.lastProgressAt) ?? updatedAt;
	const heartbeatAt = isoOrUndefined(input.heartbeatAt) ?? lastProgressAt;
	const liveness = input.liveness ?? deriveLiveness({ state, heartbeatAt, lastProgressAt, now, profile });
	return {
		schemaVersion: 1,
		id: String(input.id ?? `${kind}:unknown`),
		domain: "literature",
		kind,
		projectId: String(input.projectId ?? ""),
		parentId: input.parentId,
		title: String(input.title ?? ""),
		subtitle: input.subtitle,
		state,
		stage: input.stage ? { ...input.stage } : undefined,
		progress: input.progress ? { ...input.progress } : undefined,
		startedAt,
		updatedAt,
		lastProgressAt,
		heartbeatAt,
		finishedAt,
		liveness,
		waiting: input.waiting ? { ...input.waiting } : undefined,
		error: input.error ? { ...input.error } : undefined,
		session: input.session ? { ...input.session } : undefined,
		refs: input.refs ? { ...input.refs } : undefined,
		attempt: input.attempt,
		maxAttempts: input.maxAttempts,
		cancellable: Boolean(input.cancellable),
		actions: {
			openSession: Boolean(input.actions?.openSession),
			openTask: Boolean(input.actions?.openTask),
			retry: Boolean(input.actions?.retry),
			cancel: Boolean(input.actions?.cancel)
		},
		meta: input.meta ? { ...input.meta } : undefined,
		revision: input.revision
	};
}

/** 服务端写现有记录时使用的最小侵入字段：row.taskProgress = {...}。 */
export function stampTaskProgress(target, patch = {}, now = new Date()) {
	if (!target || typeof target !== "object") return target;
	const at = now instanceof Date ? now.toISOString() : new Date(toTimestamp(now) ?? Date.now()).toISOString();
	const { lastProgress, heartbeat, ...fields } = patch;
	const previous = target.taskProgress && typeof target.taskProgress === "object" ? target.taskProgress : {};
	const next = { ...previous, ...fields, updatedAt: at };
	if (!next.startedAt && next.state === "running") next.startedAt = at;
	if (lastProgress !== false) next.lastProgressAt = at;
	if (heartbeat !== false) next.heartbeatAt = at;
	if (TERMINAL_STATES.has(next.state)) {
		if (!next.finishedAt) next.finishedAt = at;
	} else {
		// 重试/恢复后不能沿用上一次终态的结束时间。
		next.finishedAt = undefined;
	}
	// 失败原因和等待原因只在对应状态保留，避免恢复后继续显示旧错误。
	if (next.state !== "failed") next.error = undefined;
	if (next.state !== "waiting") next.waiting = undefined;
	target.taskProgress = next;
	return target;
}

export function taskProgressEvent(type, task, extra = {}) {
	const at = new Date().toISOString();
	return {
		type,
		taskId: task.id,
		kind: task.kind,
		projectId: task.projectId,
		at,
		state: task.state,
		stage: task.stage,
		...extra
	};
}

/** 列表可见性：活动任务全显示；终态只保留近期，避免历史任务淹没面板。 */
export function isProgressVisible(task, now = Date.now(), { minVisibleMs = DEFAULT_MIN_VISIBLE_MS } = {}) {
	if (!task) return false;
	const state = normalizeTaskState(task.state);
	if (!isTerminalState(state)) return true;
	const current = typeof now === "number" ? now : Date.now();
	const finished = toTimestamp(task.finishedAt) ?? toTimestamp(task.updatedAt) ?? current;
	const age = Math.max(0, current - finished);
	if (state === "failed") return age <= FAILED_VISIBLE_MS;
	if (state === "succeeded") {
		const started = toTimestamp(task.startedAt ?? task.createdAt);
		if (started !== undefined && current - started < minVisibleMs) return true;
		return age <= SUCCEEDED_VISIBLE_MS;
	}
	return age <= SUCCEEDED_VISIBLE_MS;
}

const STATE_RANK = Object.freeze({ running: 0, waiting: 1, queued: 2, failed: 3, succeeded: 4, cancelled: 5 });

export function compareTaskProgress(a, b) {
	return (STATE_RANK[a.state] ?? 9) - (STATE_RANK[b.state] ?? 9)
		|| (toTimestamp(b.lastProgressAt) ?? 0) - (toTimestamp(a.lastProgressAt) ?? 0)
		|| String(a.title).localeCompare(String(b.title));
}
