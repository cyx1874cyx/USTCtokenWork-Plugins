/**
 * D5 核磁统一进度模型（自包含纯函数）。
 *
 * 只依赖 JavaScript 内置能力，不读取存储、不调用 Cordis，便于单测与前端复用。
 * 进度不是业务事实来源：任务行与模拟任务行仍是唯一事实，这里只把
 * 「任务状态 + 当前操作阶段」投影成稳定的 TaskProgress 形状。
 */

export const NMR_PROGRESS_SCHEMA = "ibm-lab-nmr/progress/v1";
export const NMR_PROGRESS_PATH = "/api/lab-nmr-progress";

export const PROGRESS_STATES = Object.freeze(["queued", "running", "waiting", "succeeded", "failed", "cancelled"]);
export const TERMINAL_STATES = new Set(["succeeded", "failed", "cancelled"]);

export const PROGRESS_STATE_LABELS = Object.freeze({
	queued: "排队中",
	running: "执行中",
	waiting: "等待处理",
	succeeded: "已完成",
	failed: "失败",
	cancelled: "已取消"
});

export const SUCCEEDED_VISIBLE_MS = 10 * 60 * 1000;
export const FAILED_VISIBLE_MS = 24 * 60 * 60 * 1000;
export const CANCELLED_VISIBLE_MS = 10 * 60 * 1000;
export const STALL_AFTER_MS = 45_000;

/**
 * 实际会发生的阶段序列。阶段不等于底层实现细节：
 *   - process 对应一次 mnova_process_1d（基线/相位/峰位由 Mnova 内部完成）；
 *   - prepare / annotate 对应结构与标峰写入；
 *   - simulation 对应合成 FID、Mnova 准备、标峰与登记。
 * 没有真实事件时不会把阶段逐个伪造成「已完成」。
 */
export const STAGE_PLANS = Object.freeze({
	import: Object.freeze([
		{ key: "copy", label: "导入文件" },
		{ key: "materialize", label: "解包并识别 FID/.mnova" },
		{ key: "metadata", label: "读取采集元数据" }
	]),
	preflight: Object.freeze([
		{ key: "python", label: "定位科学 Python 环境" },
		{ key: "dataset", label: "读取数据与采集参数" },
		{ key: "mnova", label: "检查 Mnova 工作区" }
	]),
	process: Object.freeze([
		{ key: "baseline-phase", label: "基线/相位校正与峰位识别" }
	]),
	prepare: Object.freeze([
		{ key: "prepare", label: "读取结构与谱图，生成指认依据" }
	]),
	annotate: Object.freeze([
		{ key: "annotate", label: "写入积分/标峰并核验" }
	]),
	simulation: Object.freeze([
		{ key: "structure", label: "解析结构" },
		{ key: "synthetic-fid", label: "生成合成 FID" },
		{ key: "prepare", label: "Mnova 准备模拟谱" },
		{ key: "annotate", label: "写入模拟峰归属" },
		{ key: "register", label: "登记模拟产物" }
	])
});

export const OPERATION_KINDS = Object.freeze({
	import: { label: "核磁输入导入", subtitle: "导入" },
	preflight: { label: "核磁环境预检", subtitle: "预检" },
	process: { label: "Mnova 一维处理", subtitle: "基线/相位" },
	prepare: { label: "结构与谱图准备", subtitle: "指认准备" },
	annotate: { label: "积分与标峰写入", subtitle: "标峰积分" },
	simulation: { label: "结构式模拟谱", subtitle: "模拟谱" }
});

export function stagePlan(kind) {
	return (STAGE_PLANS[kind] ?? []).map((stage) => ({ ...stage }));
}

export function normalizeProgressState(value, fallback = "queued") {
	const key = String(value ?? "").trim().toLowerCase();
	if (PROGRESS_STATES.includes(key)) return key;
	const aliases = {
		draft: "queued",
		pending: "queued",
		prepared: "queued",
		completed: "succeeded",
		success: "succeeded",
		error: "failed",
		canceled: "cancelled"
	};
	return aliases[key] ?? fallback;
}

export function isTerminalState(state) {
	return TERMINAL_STATES.has(normalizeProgressState(state));
}

function toTimestamp(value) {
	if (value === undefined || value === null || value === "") return undefined;
	if (typeof value === "number" && Number.isFinite(value)) return value;
	const parsed = Date.parse(String(value));
	return Number.isFinite(parsed) ? parsed : undefined;
}

function isoOrUndefined(value) {
	const parsed = toTimestamp(value);
	return parsed === undefined ? undefined : new Date(parsed).toISOString();
}

function currentStage(stages = []) {
	const running = stages.find((stage) => stage.state === "running");
	if (running) return running;
	const queued = stages.find((stage) => stage.state === "queued");
	if (queued) return queued;
	return stages.at(-1);
}

export function stageProgress(stages = []) {
	const total = stages.length;
	const completed = stages.filter((stage) => stage.state === "succeeded").length;
	const active = currentStage(stages);
	if (!total) return { mode: "indeterminate" };
	return {
		mode: "determinate",
		percent: active?.state === "succeeded" ? 100 : Math.round((completed / total) * 100),
		completed,
		total,
		unit: "stage"
	};
}

/** 新建一次操作；所有阶段先排队，第一个阶段立即运行。 */
export function createOperation({
	id,
	projectId,
	taskId,
	kind,
	title,
	stages = stagePlan(kind),
	attempt,
	startedAt = new Date().toISOString()
} = {}) {
	const plan = stages.map((stage, index) => ({ ...stage, state: index === 0 ? "running" : "queued" }));
	return {
		id: String(id),
		projectId: String(projectId ?? ""),
		taskId: taskId ? String(taskId) : undefined,
		kind,
		title: String(title || OPERATION_KINDS[kind]?.label || kind),
		state: "running",
		stages: plan,
		stageKey: plan[0]?.key,
		attempt,
		startedAt,
		updatedAt: startedAt,
		finishedAt: undefined,
		error: undefined
	};
}

/** 推进到指定阶段：之前的阶段标记完成，当前阶段运行。 */
export function advanceOperation(operation, stageKey, at = new Date().toISOString()) {
	const index = operation.stages.findIndex((stage) => stage.key === stageKey);
	if (index < 0) return operation;
	const stages = operation.stages.map((stage, position) => ({
		...stage,
		state: position < index ? "succeeded" : position === index ? "running" : "queued"
	}));
	return { ...operation, stages, stageKey, state: "running", updatedAt: at };
}

/** 结束操作；succeed 会把未完成阶段全部标记完成。 */
export function settleOperation(operation, state, { error, at = new Date().toISOString() } = {}) {
	const normalized = normalizeProgressState(state, "failed");
	const stages = operation.stages.map((stage) => {
		if (normalized === "succeeded") return { ...stage, state: "succeeded" };
		if (stage.state === "running") return { ...stage, state: normalized };
		return stage;
	});
	return {
		...operation,
		state: normalized,
		stages,
		updatedAt: at,
		finishedAt: at,
		error: normalized === "failed" && error ? String(error).slice(0, 1000) : undefined
	};
}

export function deriveLiveness({ state, updatedAt, now = Date.now(), stallAfterMs = STALL_AFTER_MS } = {}) {
	const normalized = normalizeProgressState(state, "unknown");
	if (isTerminalState(normalized) || normalized === "waiting") return { state: "unknown", ageMs: undefined };
	const updated = toTimestamp(updatedAt);
	if (updated === undefined) return { state: "unknown", ageMs: undefined };
	const ageMs = Math.max(0, now - updated);
	return { state: ageMs > stallAfterMs ? "stalled" : "active", ageMs, stallAfterMs };
}

function stageOf(stages) {
	const active = currentStage(stages);
	const index = stages.findIndex((stage) => stage.key === active?.key);
	return active ? { key: active.key, label: active.label, ...(index >= 0 ? { index, total: stages.length } : {}) } : undefined;
}

function errorOf(message, code, retryable = true) {
	return message ? { code, message: String(message), retryable, at: new Date().toISOString() } : undefined;
}

function visibleAge(state, finishedAt, now) {
	const age = Math.max(0, now - (toTimestamp(finishedAt) ?? now));
	if (state === "failed") return age <= FAILED_VISIBLE_MS;
	if (state === "cancelled") return age <= CANCELLED_VISIBLE_MS;
	return age <= SUCCEEDED_VISIBLE_MS;
}

export function operationEntry(operation, now = Date.now()) {
	const state = normalizeProgressState(operation.state);
	const stage = stageOf(operation.stages);
	const progress = stageProgress(operation.stages);
	const meta = OPERATION_KINDS[operation.kind] ?? { label: operation.kind, subtitle: operation.kind };
	return {
		schema: NMR_PROGRESS_SCHEMA,
		id: `operation:${operation.id}`,
		kind: "operation",
		operationKind: operation.kind,
		projectId: operation.projectId,
		title: operation.title,
		subtitle: meta.subtitle,
		state,
		stage,
		stages: operation.stages.map((item) => ({ ...item })),
		progress,
		startedAt: operation.startedAt,
		updatedAt: operation.updatedAt,
		finishedAt: operation.finishedAt,
		liveness: deriveLiveness({ state, updatedAt: operation.updatedAt, now }),
		error: operation.error ? errorOf(operation.error, `${operation.kind}-failed`) : undefined,
		refs: operation.taskId ? { taskId: operation.taskId, operationId: operation.id } : { operationId: operation.id },
		attempt: operation.attempt,
		actions: { cancel: !isTerminalState(state), retry: false },
		attached: Boolean(operation.taskId),
		visible: !isTerminalState(state) || visibleAge(state, operation.finishedAt, now)
	};
}

/** 任务行投影；activeOperation 用来覆盖正在进行的阶段。 */
export function taskEntry(row, activeOperation, now = Date.now()) {
	if (!row?.id) return null;
	const state = normalizeProgressState(row.status, "queued");
	const stages = activeOperation?.stages?.length ? activeOperation.stages : [];
	const stage = stageOf(stages) ?? {
		key: `task:${state}`,
		label: state === "queued"
			? (row.status === "draft" ? "等待提交分析" : "等待分析")
			: state === "running" ? "分析中"
				: state === "succeeded" ? "分析完成" : state === "failed" ? "分析失败" : "分析已取消"
	};
	const progress = stageProgress(stages);
	return {
		schema: NMR_PROGRESS_SCHEMA,
		id: `nmr-task:${row.id}`,
		kind: "nmr-task",
		projectId: row.projectId,
		title: row.compound?.name || row.title || row.id,
		subtitle: "核磁分析",
		state,
		stage,
		stages: stages.map((item) => ({ ...item })),
		progress: stages.length ? progress : { mode: "indeterminate" },
		startedAt: activeOperation?.startedAt ?? row.updatedAt,
		updatedAt: activeOperation?.updatedAt ?? row.updatedAt,
		finishedAt: isTerminalState(state) ? row.updatedAt : undefined,
		liveness: deriveLiveness({ state, updatedAt: activeOperation?.updatedAt ?? row.updatedAt, now }),
		error: row.error ? errorOf(row.error, "nmr-task-failed") : undefined,
		session: row.sessionId || row.conversationSessionId ? { id: row.sessionId || row.conversationSessionId, role: "main" } : undefined,
		refs: { taskId: row.id },
		attempt: row.attempt,
		actions: {
			cancel: ["queued", "running"].includes(row.status),
			retry: state === "failed",
			openSession: Boolean(row.sessionId || row.conversationSessionId)
		},
		attached: false,
		visible: (row.status !== "draft" || Boolean(activeOperation))
			&& (!isTerminalState(state) || visibleAge(state, row.updatedAt, now))
	};
}

/** 模拟任务投影；与主任务共用 taskId，但独立取消/重试。 */
export function simulationEntry(row, activeOperation, now = Date.now()) {
	const job = row?.simulationJob;
	if (!row?.id || !job?.id) return null;
	const state = normalizeProgressState(job.status, "queued");
	const stages = activeOperation?.stages?.length ? activeOperation.stages : [];
	const stage = stageOf(stages) ?? {
		key: `simulation:${job.status}`,
		label: job.status === "queued"
			? "等待生成模拟谱"
			: job.status === "running" ? "正在生成模拟谱"
				: job.status === "completed" ? "模拟谱已完成"
					: job.status === "cancelled" ? "模拟谱已取消" : "模拟谱失败"
	};
	const progress = stageProgress(stages);
	return {
		schema: NMR_PROGRESS_SCHEMA,
		id: `nmr-simulation:${row.id}:${job.id}`,
		kind: "nmr-simulation",
		projectId: row.projectId,
		title: row.compound?.name || row.title || row.id,
		subtitle: "结构式模拟谱",
		state,
		stage,
		stages: stages.map((item) => ({ ...item })),
		progress: stages.length ? progress : { mode: "indeterminate" },
		startedAt: activeOperation?.startedAt ?? row.updatedAt,
		updatedAt: activeOperation?.updatedAt ?? row.updatedAt,
		finishedAt: isTerminalState(state) ? row.updatedAt : undefined,
		liveness: deriveLiveness({ state, updatedAt: activeOperation?.updatedAt ?? row.updatedAt, now }),
		error: job.error ? errorOf(job.error, "nmr-simulation-failed") : undefined,
		refs: { taskId: row.id, jobId: job.id },
		attempt: job.attempt,
		actions: {
			cancel: !isTerminalState(state),
			retry: state === "failed" || state === "cancelled"
		},
		attached: false,
		visible: !isTerminalState(state) || visibleAge(state, row.updatedAt, now)
	};
}

const STATE_RANK = Object.freeze({ running: 0, waiting: 1, queued: 2, failed: 3, succeeded: 4, cancelled: 5 });

export function sortProgress(entries = []) {
	return [...entries].sort((a, b) => (STATE_RANK[a.state] ?? 9) - (STATE_RANK[b.state] ?? 9)
		|| (toTimestamp(b.updatedAt) ?? 0) - (toTimestamp(a.updatedAt) ?? 0)
		|| String(a.title).localeCompare(String(b.title)));
}
