/**
 * B2 场景层：阶段时间线、检索降级链、综述子智能体与捕获队列的纯函数。
 *
 * 这里只有数据整形，不读写存储。projections 负责把结果放进 TaskProgress.meta，
 * 客户端只按 timeline / searchChain / subagents / queue 渲染。
 * B5 的统一进度模型可以直接复用本文件，不需要再实现一套场景规则。
 */

const FINAL_STATUSES = new Set(["succeeded", "failed", "cancelled"]);

import { DIRECTION_STALL_MS, buildDirectionProgress } from "../review/direction-progress.js";

function numberOrUndefined(value) {
	const number = Number(value);
	return Number.isFinite(number) ? number : undefined;
}

const PHASES = Object.freeze({
	"pdf-intake": Object.freeze([
		Object.freeze({ key: "dedupe", label: "查重" }),
		Object.freeze({ key: "parse", label: "解析文本" }),
		Object.freeze({ key: "metadata", label: "识别元数据" }),
		Object.freeze({ key: "archive", label: "归档入库" })
	]),
	"prepare-paper": Object.freeze([
		Object.freeze({ key: "parse", label: "解析文本" }),
		Object.freeze({ key: "structure", label: "生成结构化数据" }),
		Object.freeze({ key: "index", label: "建立检索索引" })
	]),
	"reading-report": Object.freeze([
		Object.freeze({ key: "read", label: "读取文献" }),
		Object.freeze({ key: "organize", label: "组织精读" }),
		Object.freeze({ key: "render", label: "渲染 DOCX" }),
		Object.freeze({ key: "preview", label: "Office 预览" }),
		Object.freeze({ key: "review", label: "人工审核" })
	]),
	presentation: Object.freeze([
		Object.freeze({ key: "read", label: "读取报告" }),
		Object.freeze({ key: "organize", label: "组织汇报" }),
		Object.freeze({ key: "render", label: "渲染 PPTX" }),
		Object.freeze({ key: "preview", label: "Office 预览" }),
		Object.freeze({ key: "review", label: "人工审核" })
	]),
	translation: Object.freeze([
		Object.freeze({ key: "extracting", label: "准备文本" }),
		Object.freeze({ key: "translating", label: "翻译全文" }),
		Object.freeze({ key: "composing", label: "生成 PDF" }),
		Object.freeze({ key: "completed", label: "归档完成" })
	]),
	capture: Object.freeze([
		Object.freeze({ key: "queue", label: "排队待命" }),
		Object.freeze({ key: "open", label: "打开页面" }),
		Object.freeze({ key: "download", label: "下载文件" }),
		Object.freeze({ key: "archive", label: "归档入库" })
	]),
	download: Object.freeze([
		Object.freeze({ key: "resolve", label: "解析来源" }),
		Object.freeze({ key: "open", label: "打开出版社" }),
		Object.freeze({ key: "download", label: "下载 PDF" }),
		Object.freeze({ key: "archive", label: "完成" })
	]),
	"fulltext-transition": Object.freeze([
		Object.freeze({ key: "config", label: "保存写作配置" }),
		Object.freeze({ key: "papers", label: "继承文献池" }),
		Object.freeze({ key: "reports", label: "映射方向报告" }),
		Object.freeze({ key: "outline", label: "继承章节骨架" }),
		Object.freeze({ key: "work-packages", label: "初始化全文工作包" })
	])
});

export function timelinePhases(kind) {
	return PHASES[kind] ?? [];
}

function phaseIndex(kind, key) {
	if (!key) return -1;
	return timelinePhases(kind).findIndex((phase) => phase.key === key);
}

/**
 * 阶段时间线。
 * - 已走过的阶段 done，当前阶段按任务状态标 active/failed/cancelled，后续 pending；
 * - failedKey 可单独把某个阶段标红（例如预览失败但任务在等待人工审核）；
 * - state=succeeded 时全部 done。
 */
export function phaseTimeline(kind, currentKey, { state = "running", failedKey, skippedKeys = [] } = {}) {
	const phases = timelinePhases(kind);
	if (!phases.length) return [];
	const skipped = new Set(skippedKeys);
	let current = phaseIndex(kind, currentKey);
	if (current < 0) current = 0;
	const failure = failedKey ? phaseIndex(kind, failedKey) : (state === "failed" ? current : -1);
	return phases.map((phase, index) => {
		let status;
		if (skipped.has(phase.key)) status = "skipped";
		else if (state === "succeeded") status = "done";
		else if (index === failure) status = "failed";
		else if (index < current) status = "done";
		else if (index === current) {
			status = state === "running" ? "active"
				: state === "waiting" ? "active"
					: state === "cancelled" ? "cancelled"
						: "pending";
		} else status = "pending";
		return { ...phase, status };
	});
}

export const SEARCH_CHANNELS = Object.freeze([
	Object.freeze({ id: "wos", label: "Web of Science" }),
	Object.freeze({ id: "scopus", label: "Scopus" }),
	Object.freeze({ id: "open", label: "开放库" }),
	Object.freeze({ id: "web", label: "网页搜索" })
]);

const SKIPPED_CODES = new Set(["missing-key", "config-error", "unavailable"]);

/**
 * 检索降级链：WoS → Scopus → 开放库 → 网页搜索。
 * attempts 来自 runSearchTaskWithFallback 实际尝试；result 是命中通道的返回值。
 */
export function buildSearchChain({ attempts = [], active, result } = {}) {
	const list = Array.isArray(attempts) ? attempts : [];
	const byChannel = new Map(list.map((row) => [String(row?.channel ?? ""), row]));
	const hitChannel = result?.channel ?? (result?.database === "open" ? "open" : result?.database);
	const hitIndex = hitChannel ? SEARCH_CHANNELS.findIndex((channel) => channel.id === hitChannel) : -1;
	const fetched = numberOrUndefined(result?.fetched ?? result?.round?.fetched);
	const added = numberOrUndefined(result?.added ?? result?.round?.added);
	const total = numberOrUndefined(result?.total ?? result?.round?.totalAvailable);
	return SEARCH_CHANNELS.map((channel, index) => {
		const attempt = byChannel.get(channel.id);
		if (channel.id === hitChannel) {
			return {
				...channel,
				status: "hit",
				...(fetched === undefined ? {} : { hits: fetched }),
				...(added === undefined ? {} : { added }),
				...(total === undefined ? {} : { total })
			};
		}
		if (channel.id === active) return { ...channel, status: "active" };
		if (attempt) {
			const skipped = SKIPPED_CODES.has(String(attempt.code ?? ""));
			return {
				...channel,
				status: skipped ? "skipped" : "failed",
				code: attempt.code,
				reason: attempt.message
			};
		}
		if (hitIndex >= 0 && index > hitIndex) {
			return { ...channel, status: "skipped", code: "short-circuited", reason: "前序来源已命中" };
		}
		return { ...channel, status: "pending" };
	});
}

const STEP_KIND_LABELS = Object.freeze({
	search: "检索",
	screen: "筛选",
	read: "阅读",
	extract: "提取",
	write: "撰写",
	verify: "校验",
	save: "保存检查点",
	checkpoint: "保存检查点"
});

const STEP_STATUS_LABELS = Object.freeze({
	pending: "待执行",
	running: "执行中",
	succeeded: "已完成",
	failed: "失败",
	blocked: "被阻塞"
});

function timeOf(value) {
	const parsed = Date.parse(String(value ?? ""));
	return Number.isFinite(parsed) ? parsed : 0;
}

function valuesOf(map) {
	return map && typeof map === "object" ? Object.values(map) : [];
}

/**
 * 综述并发子智能体：每个工作包取最新一次 worker run，再取其最新 step。
 * 只返回仍在运行或失败的代理，避免历史记录挤占进度面板。
 */
export function subagentsFromReview(raw, reviewId, { limit = 6, now = Date.now() } = {}) {
	if (!reviewId) return [];
	const runs = valuesOf(raw?.workerRuns).filter((run) => run?.reviewId === reviewId && run?.workPackageId);
	const latestByPackage = new Map();
	for (const run of runs) {
		const previous = latestByPackage.get(run.workPackageId);
		if (!previous
			|| (Number(run.attempt) || 0) > (Number(previous.attempt) || 0)
			|| (Number(run.attempt) || 0) === (Number(previous.attempt) || 0) && timeOf(run.lastProgressAt ?? run.updatedAt) > timeOf(previous.lastProgressAt ?? previous.updatedAt)) {
			latestByPackage.set(run.workPackageId, run);
		}
	}
	const packages = new Map(valuesOf(raw?.workPackages).map((row) => [row.id, row]));
	const steps = valuesOf(raw?.steps).filter((step) => step?.reviewId === reviewId && step?.workPackageId);
	const latestStep = new Map();
	for (const step of steps) {
		const previous = latestStep.get(step.workPackageId);
		if (!previous || timeOf(step.updatedAt ?? step.createdAt) > timeOf(previous.updatedAt ?? previous.createdAt)) {
			latestStep.set(step.workPackageId, step);
		}
	}
	return [...latestByPackage.values()]
		.filter((run) => ["running", "failed"].includes(run.status))
		.sort((a, b) => timeOf(b.lastProgressAt ?? b.updatedAt) - timeOf(a.lastProgressAt ?? a.updatedAt))
		.slice(0, Math.max(1, limit))
		.map((run) => {
			const step = latestStep.get(run.workPackageId);
			const workPackage = packages.get(run.workPackageId);
			const progress = workPackage ? buildDirectionProgress(raw, reviewId, workPackage, run) : null;
			const lastActivity = progress?.lastProgressAt ?? progress?.updatedAt ?? null;
			const lastMs = lastActivity ? Date.parse(lastActivity) : NaN;
			return {
				id: run.id,
				workPackageId: run.workPackageId,
				title: workPackage?.title || run.workPackageId,
				status: run.status,
				attempt: run.attempt,
				stepKind: step?.kind,
				stepLabel: STEP_KIND_LABELS[step?.kind] ?? step?.kind,
				stepStatus: STEP_STATUS_LABELS[step?.status] ?? step?.status,
				sessionId: run.sessionId ?? progress?.sessionId ?? undefined,
				lastProgressAt: progress?.lastProgressAt ?? run.lastProgressAt ?? run.updatedAt,
				error: run.error?.message ?? undefined,
				stage: progress?.stage ?? null,
				progressLabel: progress?.label ?? "",
				activity: progress?.activity ?? "",
				searches: progress?.searches ?? 0,
				papers: progress?.papers ?? 0,
				stalled: run.status === "running" && Number.isFinite(lastMs) && now - lastMs > DIRECTION_STALL_MS,
				progress
			};
		});
}

const CAPTURE_TERMINAL = new Set(["completed", "failed", "expired", "cancelled", "error", "heartbeat-lost", "orphaned", "window-closed", "stalled", "access-denied", "not-found", "page-error"]);
const CAPTURE_FAILED = new Set(["failed", "expired", "error", "heartbeat-lost", "orphaned", "window-closed", "stalled", "access-denied", "not-found", "page-error"]);

function capturePhaseOf(task, view) {
	if (task?.status === "completed") return "completed";
	if (task?.status === "cancelled") return "cancelled";
	return view?.phase ?? task?.status ?? "queued";
}

/**
 * 捕获/批量下载队列摘要：总进度、最近归档、下一次监听过期时间。
 * 只统计最近活跃的任务，历史队列不参与“已完成/总数”。
 */
export function summarizeCaptureQueue(rows, now = Date.now(), { recentMs = 30 * 60 * 1000 } = {}) {
	const list = Array.isArray(rows) ? rows : [];
	const entries = list.map(({ task, view }) => {
		const phase = capturePhaseOf(task, view);
		const terminal = CAPTURE_TERMINAL.has(phase) || CAPTURE_TERMINAL.has(String(task?.status ?? ""));
		return {
			taskId: task.id,
			title: task.bundleTitle || task.fileName || task.publisherUrl || task.id,
			phase,
			terminal,
			succeeded: phase === "completed" || task?.status === "completed",
			failed: CAPTURE_FAILED.has(phase),
			expiresAt: task?.expiresAt,
			updatedAt: task?.updatedAt ?? task?.createdAt,
			createdAt: task?.createdAt,
			error: task?.error || (CAPTURE_FAILED.has(phase) ? view?.message : undefined) || undefined,
			kind: task?.kind
		};
	});
	const active = entries.filter((entry) => !entry.terminal);
	const recent = entries
		.filter((entry) => entry.terminal && (entry.succeeded || entry.failed) && now - timeOf(entry.updatedAt) <= recentMs)
		.sort((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt));
	// 单篇任务已经由自己的进度行表达，只有批量（≥2）才额外生成队列汇总。
	if (active.length + recent.length < 2) return null;
	const completed = recent.filter((entry) => entry.succeeded).length;
	const failed = recent.filter((entry) => entry.failed).length;
	const total = active.length + completed + failed;
	const expiries = active.map((entry) => timeOf(entry.expiresAt)).filter((value) => value > now);
	const allWaiting = active.length > 0 && active.every((entry) => ["waiting-login", "verification", "verification-required"].includes(entry.phase));
	const state = active.length ? (allWaiting ? "waiting" : "running") : completed ? "succeeded" : "failed";
	const stageLabel = active.length
		? `队列 ${active.length} 个进行中${completed ? `，已完成 ${completed}` : ""}`
		: failed ? `队列结束：成功 ${completed}，失败 ${failed}` : `队列结束：已完成 ${completed}`;
	const relevant = [...active, ...recent];
	const startedAt = relevant.map((entry) => timeOf(entry.createdAt)).filter(Boolean).sort((a, b) => a - b)[0];
	const updatedAt = relevant.map((entry) => timeOf(entry.updatedAt)).filter(Boolean).sort((a, b) => b - a)[0];
	return {
		state,
		stageLabel,
		total,
		completed,
		failed,
		active: active.length,
		startedAt: startedAt ? new Date(startedAt).toISOString() : undefined,
		updatedAt: updatedAt ? new Date(updatedAt).toISOString() : undefined,
		nextExpiresAt: expiries.length ? new Date(Math.min(...expiries)).toISOString() : undefined,
		items: active.slice(0, 8).map((entry) => ({
			taskId: entry.taskId,
			title: entry.title,
			phase: entry.phase,
			expiresAt: entry.expiresAt,
			error: entry.error,
			kind: entry.kind
		})),
		recent: recent.slice(0, 3).map((entry) => ({
			taskId: entry.taskId,
			title: entry.title,
			state: entry.succeeded ? "succeeded" : "failed",
			error: entry.error,
			updatedAt: entry.updatedAt
		}))
	};
}

export function taskIsFinal(state) {
	return FINAL_STATUSES.has(String(state ?? ""));
}
