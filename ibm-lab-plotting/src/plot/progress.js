/**
 * 绘图任务的四阶段进度模型（后端与前端共用，不依赖 Node 或 DOM）。
 *
 * 固定阶段：数据表解析 → 模板/脚本生成 → 渲染导出 → 拼图排版。
 * 事件结构保持稳定，客户端只消费 `plot-progress` 快照：
 *
 *   {
 *     type: "plot-progress", version: 1, jobId, projectId, recordId,
 *     status: "idle" | "running" | "done" | "failed",
 *     stage: "parse" | "template" | "render" | "compose" | null,
 *     progress: 0..1,
 *     stages: [{ id, label, status, progress, message, error, startedAt, finishedAt }],
 *     message, error, updatedAt
 *   }
 *
 * 每个阶段独立维护 idle/running/done/failed、progress 与 error。运行中允许
 * 重复更新同一阶段；`finish()` 会把未进入的阶段补为 done，保证任务完成时
 * 总体进度可以到达 100%。任何阶段失败都会保留其它阶段的真实状态。
 */

export const PLOT_PROGRESS_VERSION = 1;
export const PLOT_PROGRESS_EVENT = "plot-progress";

export const PLOT_PROGRESS_STAGE_IDS = Object.freeze(["parse", "template", "render", "compose"]);
export const PLOT_PROGRESS_STAGE_STATUSES = Object.freeze(["idle", "running", "done", "failed"]);

export const PLOT_PROGRESS_STAGES = Object.freeze([
	Object.freeze({ id: "parse", label: "数据表解析" }),
	Object.freeze({ id: "template", label: "模板/脚本生成" }),
	Object.freeze({ id: "render", label: "渲染导出" }),
	Object.freeze({ id: "compose", label: "拼图排版" })
]);

const STAGE_BY_ID = new Map(PLOT_PROGRESS_STAGES.map((stage) => [stage.id, stage]));
const STATUS_SET = new Set(PLOT_PROGRESS_STAGE_STATUSES);
const JOB_STATUSES = new Set(["idle", "running", "done", "failed"]);
const clamp = (value) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const isStageId = (value) => STAGE_BY_ID.has(value);

/** 由阶段进度求总体进度；四个阶段等权，状态 done 一律按 100% 计。 */
export function overallPlotProgress(stages = []) {
	if (!stages.length) return 0;
	const total = stages.reduce((sum, stage) => {
		if (stage?.status === "done") return sum + 1;
		if (stage?.status === "failed") return sum + clamp(stage.progress);
		return sum + clamp(stage?.progress);
	}, 0);
	return Number((total / stages.length).toFixed(4));
}

function emptyStage(id, now) {
	const definition = STAGE_BY_ID.get(id) ?? { id, label: id };
	return {
		id: definition.id,
		label: definition.label,
		status: "idle",
		progress: 0,
		message: "",
		error: null,
		startedAt: null,
		finishedAt: null
	};
}

/**
 * 创建一次绘图任务的进度跟踪器。
 * @param {{jobId?: string, projectId?: string, recordId?: string, now?: () => Date, onEvent?: (event: object) => void}} [options]
 */
export function createPlotProgress(options = {}) {
	const now = typeof options.now === "function" ? options.now : () => new Date();
	const listeners = new Set();
	let jobStatus = "idle";
	let activeStage = null;
	let message = "";
	let error = null;
	let updatedAt = now().toISOString();
	const stages = PLOT_PROGRESS_STAGE_IDS.map((id) => emptyStage(id, now));
	const byId = new Map(stages.map((stage) => [stage.id, stage]));

	const jobId = options.jobId ?? null;
	const projectId = options.projectId ?? null;
	const recordId = options.recordId ?? null;

	const emit = () => {
		const event = snapshot();
		for (const listener of [...listeners]) {
			try { listener(event); } catch { /* 一个监听器失败不能影响绘图任务 */ }
		}
		try { options.onEvent?.(event); } catch { /* 进度上报不能影响绘图任务 */ }
		return event;
	};

	const ensureStage = (id) => {
		if (!isStageId(id)) throw new TypeError(`未知绘图阶段：${id ?? "(空)"}`);
		return byId.get(id);
	};

	const touch = () => {
		updatedAt = now().toISOString();
	};

	const start = (id, text = "") => {
		const stage = ensureStage(id);
		if (stage.status !== "running") {
			stage.status = "running";
			stage.progress = Math.max(stage.progress, 0.01);
			stage.startedAt = stage.startedAt ?? updatedAt;
			stage.finishedAt = null;
			stage.error = null;
		}
		if (text) stage.message = text;
		jobStatus = "running";
		activeStage = id;
		message = text || stage.message || `${stage.label}进行中`;
		error = null;
		touch();
		emit();
		return snapshot();
	};

	const update = (id, patch = {}) => {
		const stage = ensureStage(id);
		const status = patch.status === undefined ? stage.status : (STATUS_SET.has(patch.status) ? patch.status : stage.status);
		if (status === "running") {
			jobStatus = "running";
			activeStage = id;
			stage.startedAt = stage.startedAt ?? updatedAt;
			stage.finishedAt = null;
		}
		stage.status = status;
		if (patch.progress !== undefined) stage.progress = status === "done" ? 1 : clamp(patch.progress);
		if (status === "done") stage.progress = 1;
		if (patch.message !== undefined) stage.message = String(patch.message).slice(0, 500);
		if (status === "failed") {
			stage.error = String(patch.error ?? patch.message ?? stage.error ?? "阶段失败").slice(0, 1000);
			stage.finishedAt = updatedAt;
			jobStatus = "failed";
			error = stage.error;
			message = stage.message || `${stage.label}失败`;
			activeStage = id;
		} else if (status === "done") {
			stage.finishedAt = updatedAt;
			stage.error = null;
			if (message === `${stage.label}进行中` || !message) message = stage.message || `${stage.label}完成`;
		} else if (status === "running") {
			message = patch.message ?? stage.message ?? `${stage.label}进行中`;
			error = null;
		}
		touch();
		emit();
		return snapshot();
	};

	const done = (id, text) => update(id, { status: "done", progress: 1, ...(text ? { message: text } : {}) });
	const fail = (reason, id = activeStage) => {
		const target = isStageId(id) ? id : PLOT_PROGRESS_STAGE_IDS.find((stageId) => byId.get(stageId).status === "running") ?? "render";
		const text = String(reason?.message ?? reason ?? "绘图任务失败").slice(0, 1000);
		update(target, { status: "failed", error: text });
	};
	const finish = (text = "") => {
		if (jobStatus === "failed") return snapshot();
		for (const id of PLOT_PROGRESS_STAGE_IDS) {
			const stage = byId.get(id);
			if (stage.status === "idle") {
				stage.status = "done";
				stage.progress = 1;
				stage.message = stage.message || "任务完成";
				stage.finishedAt = updatedAt;
			} else if (stage.status === "running") {
				stage.status = "done";
				stage.progress = 1;
				stage.finishedAt = updatedAt;
			}
		}
		jobStatus = "done";
		activeStage = null;
		error = null;
		message = text || "绘图任务完成";
		touch();
		emit();
		return snapshot();
	};

	const snapshot = () => ({
		type: PLOT_PROGRESS_EVENT,
		version: PLOT_PROGRESS_VERSION,
		jobId,
		projectId,
		recordId,
		status: jobStatus,
		stage: activeStage,
		progress: overallPlotProgress(stages),
		stages: stages.map((stage) => ({ ...stage })),
		message,
		error,
		updatedAt
	});

	const subscribe = (listener) => {
		if (typeof listener !== "function") throw new TypeError("listener 必须是函数");
		listeners.add(listener);
		return () => listeners.delete(listener);
	};

	return { start, update, done, fail, finish, snapshot, subscribe, get event() { return this.snapshot(); } };
}

/** 把任意来源的进度对象收敛成稳定结构；无法识别时返回 null。 */
export function normalizePlotProgress(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
	if (value.workflow && typeof value.workflow === "object") return progressFromWorkflow(value.workflow);
	const incoming = new Map(Array.isArray(value.stages) ? value.stages.filter((stage) => stage && isStageId(stage.id)).map((stage) => [stage.id, stage]) : []);
	if (!incoming.size && value.type !== PLOT_PROGRESS_EVENT) return null;
	const stages = PLOT_PROGRESS_STAGE_IDS.map((id) => {
		const base = emptyStage(id);
		const stage = incoming.get(id);
		if (!stage) return base;
		const status = STATUS_SET.has(stage.status) ? stage.status : "idle";
		return {
			...base,
			status,
			progress: status === "done" ? 1 : clamp(stage.progress),
			message: typeof stage.message === "string" ? stage.message.slice(0, 500) : "",
			error: stage.error == null ? null : String(stage.error).slice(0, 1000),
			startedAt: typeof stage.startedAt === "string" ? stage.startedAt : null,
			finishedAt: typeof stage.finishedAt === "string" ? stage.finishedAt : null
		};
	});
	return {
		type: PLOT_PROGRESS_EVENT,
		version: PLOT_PROGRESS_VERSION,
		jobId: value.jobId ?? null,
		projectId: value.projectId ?? null,
		recordId: value.recordId ?? null,
		status: JOB_STATUSES.has(value.status) ? value.status : "running",
		stage: isStageId(value.stage) ? value.stage : stages.find((stage) => stage.status === "running")?.id ?? null,
		progress: overallPlotProgress(stages),
		stages,
		message: typeof value.message === "string" ? value.message.slice(0, 500) : "",
		error: value.error == null ? null : String(value.error).slice(0, 1000),
		updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null,
		fallback: value.fallback === true
	};
}

/**
 * 为尚未写入阶段事件的旧记录生成兼容快照。
 * 只在确实处于处理中/失败状态时返回，避免给已完成条目制造“进度”。
 */
export function progressFromWorkflow(workflow) {
	if (!workflow || typeof workflow !== "object") return null;
	const explicit = workflow.plotProgress;
	if (explicit && explicit.type === PLOT_PROGRESS_EVENT) return normalizePlotProgress(explicit);
	const status = workflow.status;
	const stageText = String(workflow.stage || workflow.error || "");
	const parse = emptyStage("parse"), template = emptyStage("template"), render = emptyStage("render"), compose = emptyStage("compose");
	let jobStatus = "running", active = null;
	if (status === "analyzing") {
		Object.assign(parse, { status: "running", progress: 0.35, message: stageText || "正在解析数据表" }); active = "parse";
	} else if (status === "inspected") {
		// 数据预览已完成，不再有后台任务；不制造一个长期“运行中”的阶段。
		return null;
	} else if (status === "recommending") {
		Object.assign(parse, { status: "done", progress: 1 });
		Object.assign(template, { status: "running", progress: 0.4, message: stageText || "AI 正在推荐图样式" }); active = "template";
	} else if (status === "recommended") {
		return null;
	} else if (status === "generating" || status === "saving") {
		Object.assign(parse, { status: "done", progress: 1 });
		Object.assign(template, { status: "done", progress: 1 });
		Object.assign(render, { status: "running", progress: status === "saving" ? 0.72 : 0.45, message: stageText || "Origin 正在渲染" });
		if (status === "saving") Object.assign(compose, { status: "running", progress: 0.25, message: "正在回写并保存 Origin 工程" });
		active = "render";
	} else if (status === "failed") {
		const failedParse = /识别|解析|数据/.test(stageText), failedTemplate = /推荐|样式|模板|脚本/.test(stageText);
		if (failedParse) Object.assign(parse, { status: "failed", progress: 0.2, error: workflow.error || stageText });
		else {
			Object.assign(parse, { status: "done", progress: 1 });
			if (failedTemplate) Object.assign(template, { status: "failed", progress: 0.2, error: workflow.error || stageText });
			else {
				Object.assign(template, { status: "done", progress: 1 });
				Object.assign(render, { status: "failed", progress: 0.2, error: workflow.error || stageText });
			}
		}
		jobStatus = "failed";
		active = parse.status === "failed" ? "parse" : template.status === "failed" ? "template" : "render";
	} else {
		return null;
	}
	const stages = [parse, template, render, compose];
	return {
		type: PLOT_PROGRESS_EVENT,
		version: PLOT_PROGRESS_VERSION,
		jobId: workflow.operation ?? null,
		projectId: null,
		recordId: null,
		status: jobStatus,
		stage: active,
		progress: overallPlotProgress(stages),
		stages,
		message: stageText,
		error: workflow.error ?? null,
		updatedAt: null,
		fallback: true
	};
}

/** 一行摘要，便于日志或紧凑 UI。 */
export function formatPlotProgress(progress) {
	const normalized = normalizePlotProgress(progress);
	if (!normalized) return "暂无绘图进度";
	const active = normalized.stages.find((stage) => stage.status === "running")
		?? normalized.stages.find((stage) => stage.status === "failed")
		?? normalized.stages.find((stage) => stage.status === "done");
	const percent = Math.round(normalized.progress * 100);
	if (normalized.status === "failed") return `绘图失败${active ? ` · ${active.label}` : ""}：${normalized.error || active?.error || "未知错误"}`;
	if (normalized.status === "done") return `绘图完成 · ${percent}%`;
	return `${active?.label ?? "绘图任务"} · ${percent}%${active?.message ? ` · ${active.message}` : ""}`;
}
