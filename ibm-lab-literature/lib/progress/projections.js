/**
 * 现有文献任务 → 统一 TaskProgress 的纯投影。
 *
 * 输入都来自已经持久化的行；不读文件、不发请求。
 * 新增任务源时只需在这里加一个 project* 函数，客户端不需要理解各域状态枚举。
 */

import { createTaskProgress, normalizeTaskState, profileForKind } from "./model.js";
import { phaseTimeline, subagentsFromReview } from "./scenarios.js";
import { DIRECTION_STALL_MS, buildDirectionProgress } from "../review/direction-progress.js";

const iso = (value) => {
	if (!value) return undefined;
	const parsed = Date.parse(String(value));
	return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
};

const terminal = new Set(["succeeded", "failed", "cancelled"]);

function stage(key, label, index, total) {
	return { key, label, ...(Number.isFinite(index) ? { index } : {}), ...(Number.isFinite(total) ? { total } : {}) };
}

function errorOf(message, code, retryable = true) {
	return message ? { code, message: String(message), retryable, at: new Date().toISOString() } : undefined;
}

function waitingOf(reason, message, actionLabel) {
	return { reason, message, ...(actionLabel ? { actionLabel } : {}) };
}

function fromTaskProgress(row, fallback = {}) {
	const value = row?.taskProgress && typeof row.taskProgress === "object" ? row.taskProgress : {};
	return { ...fallback, ...value };
}

function mergeMeta(meta, extra) {
	const base = meta && typeof meta === "object" ? meta : {};
	return Object.keys(extra).length ? { ...base, ...extra } : (Object.keys(base).length ? base : undefined);
}

const PDF_INTAKE_PHASES = /(转换|解析)/i;
const PDF_INTAKE_METADATA = /(识别文献信息|核验发表|识别失败)/i;
const PDF_INTAKE_ARCHIVE = /(归档|文件名|关联|已入库)/i;
const PDF_INTAKE_QUEUE = /(等待|排队)/i;

/** 兼容旧数据：没有显式 phase 时按阶段文案推断，避免已持久化记录失去时间线。 */
function inferPdfIntakePhase(intake) {
	if (intake?.phase) return intake.phase;
	const text = String(intake?.stage ?? "");
	if (intake?.status === "completed") return "archive";
	if (intake?.status === "rejected") return "metadata";
	if (PDF_INTAKE_QUEUE.test(text)) return "dedupe";
	if (PDF_INTAKE_ARCHIVE.test(text)) return "archive";
	if (PDF_INTAKE_METADATA.test(text)) return "metadata";
	if (PDF_INTAKE_PHASES.test(text)) return "parse";
	return intake?.status === "running" ? "parse" : "dedupe";
}

/**
 * 精读报告/PPT 的阶段：优先使用服务端写入的 phase，
 * 旧记录按 status 与 stage.key 退化推断。
 */
function documentPhase(tp, state, { previewError } = {}) {
	if (tp.phase) return tp.phase;
	if (state === "queued") return "read";
	if (state === "running") {
		const key = tp.stage?.key;
		if (key === "render-docx" || key === "render-pptx") return "render";
		if (key === "office-preview") return "preview";
		if (key === "collect-inputs") return "read";
		return "organize";
	}
	if (state === "waiting") return previewError ? "preview" : "review";
	if (state === "succeeded") return "review";
	return "organize";
}

function documentTimeline(kind, phase, state, previewError) {
	return phaseTimeline(kind, phase, {
		state,
		failedKey: state === "failed" || (state === "waiting" && previewError) ? phase : undefined
	});
}

function withLivenessOverride(task, override) {
	if (!override) return task;
	return { ...task, liveness: { ...task.liveness, ...override } };
}

const SEARCH_STAGES = Object.freeze({
	queued: { key: "queued", label: "等待检索" },
	checking: { key: "checking-keys", label: "检查数据库配置" },
	wos: { key: "querying:wos", label: "正在检索 Web of Science" },
	scopus: { key: "querying:scopus", label: "正在检索 Scopus" },
	open: { key: "querying:open", label: "正在检索开放库" },
	web: { key: "querying:web", label: "正在网页搜索" },
	dedupe: { key: "dedupe", label: "正在去重与排序" },
	done: { key: "done", label: "检索完成" },
	failed: { key: "failed", label: "检索失败" }
});

export function projectSearchRun(run, now = Date.now()) {
	if (!run?.id) return null;
	const tp = fromTaskProgress(run);
	const state = normalizeTaskState(tp.state ?? run.status, "queued");
	const stageValue = tp.stage ?? (state === "running"
		? SEARCH_STAGES.dedupe
		: state === "succeeded" ? SEARCH_STAGES.done : state === "failed" ? SEARCH_STAGES.failed : SEARCH_STAGES.queued);
	return createTaskProgress({
		id: `search-run:${run.id}`,
		kind: "search",
		projectId: run.projectId,
		title: run.title || run.query || run.id,
		subtitle: "文献检索",
		state,
		stage: stageValue,
		startedAt: tp.startedAt ?? run.createdAt,
		updatedAt: run.updatedAt,
		lastProgressAt: tp.lastProgressAt ?? run.updatedAt,
		heartbeatAt: tp.heartbeatAt ?? run.updatedAt,
		finishedAt: tp.finishedAt,
		error: tp.error ?? errorOf(run.error, "search-failed", true),
		session: run.sessionId ? { id: run.sessionId, role: "main" } : undefined,
		refs: { searchRunId: run.id },
		actions: { openSession: Boolean(run.sessionId), retry: state === "failed" },
		meta: { progressText: run.progress, sourceFailures: run.sourceFailures ?? [] }
	}, now);
}

export function projectSearchTask(task, now = Date.now()) {
	if (!task?.id) return null;
	const tp = fromTaskProgress(task);
	const lastRound = Array.isArray(task.rounds) ? task.rounds.at(-1) : undefined;
	const inferred = task.status === "draft"
		? "queued"
		: task.status === "ready"
			? (lastRound?.status === "failed" && !(task.candidates ?? []).length ? "failed" : "succeeded")
			: (task.status === "failed" ? "failed" : "queued");
	const state = normalizeTaskState(tp.state ?? inferred, "queued");
	const stageValue = tp.stage ?? (state === "running"
		? SEARCH_STAGES.checking
		: state === "succeeded"
			? stage("done", lastRound ? `第 ${lastRound.index ?? ""} 轮完成`.trim() : "检索完成")
			: state === "failed" ? SEARCH_STAGES.failed : SEARCH_STAGES.queued);
	const roundError = lastRound?.status === "failed" ? lastRound.error : undefined;
	return createTaskProgress({
		id: `search-task:${task.id}`,
		kind: "search-task",
		projectId: task.projectId,
		title: task.title || task.requirement || task.id,
		subtitle: "检索任务",
		state,
		stage: stageValue,
		startedAt: tp.startedAt ?? task.createdAt,
		updatedAt: task.updatedAt,
		lastProgressAt: tp.lastProgressAt ?? task.updatedAt,
		heartbeatAt: tp.heartbeatAt ?? task.updatedAt,
		finishedAt: tp.finishedAt,
		error: tp.error ?? errorOf(roundError, "search-round-failed", true),
		session: task.sessionId ? { id: task.sessionId, role: "main" } : undefined,
		refs: { searchTaskId: task.id },
		actions: { openSession: Boolean(task.sessionId), retry: state === "failed" },
		meta: mergeMeta(tp.meta, {
			rounds: task.rounds?.length ?? 0,
			round: lastRound?.index,
			candidates: task.candidates?.length ?? 0,
			searchChain: Array.isArray(tp.meta?.searchChain) ? tp.meta.searchChain : undefined
		})
	}, now);
}

const INTAKE_STAGE_LABELS = Object.freeze({
	queued: "等待后台识别",
	running: "正在识别文献信息",
	completed: "文献信息识别完成",
	failed: "文献信息识别失败",
	rejected: "非论文文件，未加入精读文献"
});

export function projectPdfIntake(bundle, now = Date.now()) {
	const intake = bundle?.pdfIntake;
	if (!bundle?.id || !intake) return null;
	const state = normalizeTaskState(intake.status, "queued");
	const stageLabel = intake.stage || INTAKE_STAGE_LABELS[intake.status] || "文献识别";
	const startedAt = intake.startedAt ?? (intake.status === "running" ? intake.updatedAt : undefined) ?? intake.createdAt;
	const phase = inferPdfIntakePhase(intake);
	const batchTotal = Number(intake.batch?.total);
	const batchIndex = Number(intake.batch?.index);
	const batch = intake.batch?.id
		? {
			id: intake.batch.id,
			...(Number.isInteger(batchTotal) ? { total: batchTotal } : {}),
			...(Number.isInteger(batchIndex) ? { index: batchIndex } : {})
		}
		: undefined;
	return createTaskProgress({
		id: `pdf-intake:${bundle.id}`,
		kind: "pdf-intake",
		projectId: bundle.projectId,
		title: bundle.title || intake.originalFileName || bundle.id,
		subtitle: "PDF 入库识别",
		state,
		stage: stage("intake", stageLabel),
		startedAt,
		updatedAt: intake.updatedAt,
		lastProgressAt: intake.lastProgressAt ?? intake.updatedAt,
		heartbeatAt: intake.heartbeatAt ?? intake.updatedAt,
		finishedAt: intake.finishedAt,
		error: errorOf(intake.error, "pdf-intake-failed", true),
		session: intake.sessionId ? { id: intake.sessionId, role: "background" } : undefined,
		refs: { bundleId: bundle.id },
		attempt: intake.attempt,
		maxAttempts: 3,
		actions: { retry: state === "failed" },
		meta: {
			fileName: intake.originalFileName,
			kind: intake.kind,
			batch,
			phase,
			timeline: phaseTimeline("pdf-intake", phase, {
				state,
				failedKey: state === "failed" ? phase : undefined
			})
		}
	}, now);
}

export function projectPreparePaper(bundle, now = Date.now()) {
	if (!bundle?.id) return null;
	const tp = fromTaskProgress(bundle);
	const state = normalizeTaskState(tp.state ?? bundle.status, "queued");
	if (state === "succeeded" && !tp.startedAt) return null;
	const stageLabel = state === "running"
		? (bundle.progress || "正在生成文献结构化数据")
		: state === "succeeded" ? "文献结构化数据就绪" : state === "failed" ? "文献结构化数据生成失败" : "等待解析文献";
	return createTaskProgress({
		id: `prepare-paper:${bundle.id}`,
		kind: "prepare-paper",
		projectId: bundle.projectId,
		title: bundle.title || bundle.id,
		subtitle: "文献解析",
		state,
		stage: stage("prepare", stageLabel),
		startedAt: tp.startedAt ?? bundle.createdAt,
		updatedAt: bundle.updatedAt,
		lastProgressAt: tp.lastProgressAt ?? bundle.updatedAt,
		heartbeatAt: tp.heartbeatAt ?? bundle.updatedAt,
		finishedAt: tp.finishedAt,
		error: tp.error ?? errorOf(bundle.error, "prepare-paper-failed", true),
		refs: { bundleId: bundle.id },
		actions: { retry: state === "failed" },
		meta: {
			phase: state === "succeeded" ? "index" : "structure",
			timeline: phaseTimeline("prepare-paper", state === "succeeded" ? "index" : "structure", {
				state,
				failedKey: state === "failed" ? "structure" : undefined
			})
		}
	}, now);
}

export function projectReadingReport(report, now = Date.now()) {
	if (!report?.id) return null;
	const tp = fromTaskProgress(report);
	const state = normalizeTaskState(tp.state ?? report.status, "queued");
	const stageLabel = state === "waiting"
		? (report.progress?.includes?.("self-check") ? "自查完成，等待人工审核" : "等待人工审核")
		: state === "running" ? "正在生成精读报告"
			: state === "failed" ? "精读报告已退回或失败"
				: state === "succeeded" ? "精读报告已完成" : "等待精读";
	const waiting = state === "waiting"
		? waitingOf("human-review", stageLabel, "去审核")
		: undefined;
	let phase = documentPhase(tp, state, { previewError: report.previewError });
	// 预览失败后 validate 会把阶段写成 review；时间线仍应把预览标红，而不是误报审核失败。
	if (report.previewError && phase === "review" && state !== "succeeded") phase = "preview";
	const previewReady = Boolean(report.previewPdfPath) && !report.previewError;
	return createTaskProgress({
		id: `reading-report:${report.id}`,
		kind: "reading-report",
		projectId: report.projectId,
		title: report.titleZh || report.shortCitation || report.id,
		subtitle: "精读报告",
		state,
		stage: tp.stage ?? stage("reading-report", stageLabel),
		startedAt: tp.startedAt ?? report.createdAt,
		updatedAt: report.updatedAt,
		lastProgressAt: tp.lastProgressAt ?? report.updatedAt,
		heartbeatAt: tp.heartbeatAt ?? report.updatedAt,
		finishedAt: tp.finishedAt,
		waiting: tp.waiting ?? waiting,
		error: tp.error ?? errorOf(report.error, "reading-report-failed", true),
		session: report.sessionId ? { id: report.sessionId, role: "main" } : undefined,
		refs: { reportId: report.id, bundleId: report.bundleId },
		actions: { openSession: Boolean(report.sessionId), openTask: true, retry: state === "failed" },
		meta: {
			previewError: report.previewError,
			previewReady,
			phase,
			timeline: documentTimeline("reading-report", phase, state, report.previewError),
			reviewStatus: report.review?.status
		}
	}, now);
}

export function projectPresentation(presentation, report, now = Date.now()) {
	if (!presentation?.id) return null;
	const tp = fromTaskProgress(presentation);
	const state = normalizeTaskState(tp.state ?? presentation.status, "queued");
	const stageLabel = state === "waiting"
		? "PPT 已暂存，等待人工审核"
		: state === "running" ? "正在生成 PPT"
			: state === "failed" ? "PPT 已退回或失败"
				: state === "succeeded" ? "PPT 已完成" : "等待制作 PPT";
	const waiting = state === "waiting"
		? waitingOf("human-review", stageLabel, "去审核")
		: undefined;
	let phase = documentPhase(tp, state, { previewError: presentation.previewError });
	if (presentation.previewError && phase === "review" && state !== "succeeded") phase = "preview";
	const previewReady = Boolean(presentation.previewPdfPath) && !presentation.previewError;
	return createTaskProgress({
		id: `presentation:${presentation.id}`,
		kind: "presentation",
		projectId: presentation.projectId,
		title: report?.titleZh || report?.shortCitation || presentation.reportId,
		subtitle: "文献汇报 PPT",
		state,
		stage: tp.stage ?? stage("presentation", stageLabel),
		startedAt: tp.startedAt ?? presentation.createdAt,
		updatedAt: presentation.updatedAt,
		lastProgressAt: tp.lastProgressAt ?? presentation.updatedAt,
		heartbeatAt: tp.heartbeatAt ?? presentation.updatedAt,
		finishedAt: tp.finishedAt,
		waiting: tp.waiting ?? waiting,
		error: tp.error ?? errorOf(presentation.error, "presentation-failed", true),
		refs: { presentationId: presentation.id, reportId: presentation.reportId },
		actions: { openTask: true, retry: state === "failed" },
		meta: {
			previewError: presentation.previewError,
			previewReady,
			phase,
			timeline: documentTimeline("presentation", phase, state, presentation.previewError),
			reviewStatus: presentation.review?.status
		}
	}, now);
}

const TRANSLATION_STAGE_LABELS = Object.freeze({
	extracting: "正在准备文献文本",
	translating: "正在翻译全文",
	composing: "正在生成中文 PDF",
	completed: "中文 PDF 归档完成"
});

export function projectTranslation(bundle, row, now = Date.now()) {
	if (!bundle?.id || !row?.id) return null;
	const state = normalizeTaskState(row.status, "queued");
	const stageLabel = row.stage || TRANSLATION_STAGE_LABELS[row.phase] || "全文翻译";
	const total = Number(row.totalBlocks) || 0;
	const completed = Number(row.completedBlocks) || 0;
	const percent = row.phase !== "extracting" && total > 0
		? Math.max(0, Math.min(100, Math.floor((completed / total) * 100)))
		: undefined;
	return createTaskProgress({
		id: `translation:${row.id}`,
		kind: "translation",
		projectId: bundle.projectId,
		title: bundle.title || bundle.id,
		subtitle: "全文翻译",
		state,
		stage: stage("translation:" + (row.phase ?? row.status), stageLabel, total && completed ? completed : undefined, total || undefined),
		progress: {
			mode: percent === undefined ? "indeterminate" : "determinate",
			...(percent === undefined ? {} : { percent }),
			...(total ? { completed, total, unit: "block" } : {})
		},
		startedAt: row.startedAt ?? row.createdAt,
		updatedAt: row.updatedAt,
		lastProgressAt: row.lastProgressAt ?? row.updatedAt,
		heartbeatAt: row.heartbeatAt ?? row.updatedAt,
		finishedAt: row.finishedAt,
		waiting: state === "waiting" && row.status === "paused"
			? waitingOf("paused", row.stage || "翻译已暂停，可继续", "继续翻译")
			: undefined,
		error: errorOf(row.error, row.failureKind ?? "translation-failed", true),
		session: row.sessionId ? { id: row.sessionId, role: "main" } : undefined,
		refs: { bundleId: bundle.id, translationId: row.id, kind: row.kind ?? "pdf" },
		actions: { openSession: Boolean(row.sessionId), retry: ["failed", "cancelled", "paused"].includes(row.status) },
		meta: {
			phase: row.phase,
			failureKind: row.failureKind,
			pageCount: row.pageCount,
			timeline: phaseTimeline("translation", row.phase ?? (state === "succeeded" ? "completed" : "translating"), {
				state,
				failedKey: state === "failed" ? row.phase : undefined
			})
		}
	}, now);
}

const CAPTURE_PHASE_LABELS = Object.freeze({
	queued: "已排队，等待文献浏览器接管",
	"waiting-login": "等待机构登录",
	verification: "等待人机验证",
	"verification-required": "等待人机验证",
	ready: "正在打开出版社页面",
	navigating: "正在打开出版社页面",
	"checking-access": "正在检查文献访问权限",
	"waiting-download": "等待下载入口",
	downloading: "正在下载文件",
	saving: "正在保存文件",
	uploading: "正在归档到课题",
	completed: "下载完成",
	failed: "下载失败",
	expired: "下载任务已过期",
	cancelled: "下载任务已取消",
	error: "文献浏览器发生错误",
	"heartbeat-lost": "失去文献浏览器心跳",
	orphaned: "文献浏览器已释放任务",
	"window-closed": "文献浏览器窗口已关闭",
	stalled: "长时间没有进度，疑似卡住",
	"access-denied": "没有访问权限",
	"not-found": "未找到文献",
	"page-error": "出版社页面异常"
});

function captureState(task, view) {
	const phase = view?.phase;
	if (task?.status === "completed") return "succeeded";
	if (task?.status === "cancelled" || phase === "cancelled") return "cancelled";
	if (["failed", "expired", "error", "heartbeat-lost", "orphaned", "window-closed", "stalled", "access-denied", "not-found", "page-error"].includes(phase)) return "failed";
	if (phase === "waiting-login" || phase === "verification" || phase === "verification-required") return "waiting";
	if (view?.requiresUserAction) return "waiting";
	if (task?.status === "uploading" || ["downloading", "saving", "uploading", "navigating", "ready", "checking-access"].includes(phase)) return "running";
	return "queued";
}

function captureWaiting(task, view) {
	const phase = view?.phase;
	if (phase === "waiting-login") return waitingOf("login", "等待机构登录", "去登录");
	if (phase === "verification" || phase === "verification-required") return waitingOf("verification", "等待人机验证", "去验证");
	if (view?.archiveConflict) return waitingOf("archive-conflict", view.message || "条目已有同类型文件，无法覆盖", "查看");
	if (view?.requiresUserAction) return waitingOf("manual", view.message || "需要人工操作", "去处理");
	return undefined;
}

function captureTimelinePhase(phase) {
	if (["queued", "waiting-login", "verification", "verification-required", "expired", "cancelled"].includes(phase)) return "queue";
	if (["downloading", "saving", "failed", "error", "heartbeat-lost", "orphaned", "window-closed", "stalled"].includes(phase)) return "download";
	if (["uploading", "completed"].includes(phase)) return "archive";
	return "open";
}

export function projectCapture(task, view, now = Date.now()) {
	if (!task?.id) return null;
	const state = captureState(task, view);
	const phase = view?.phase ?? task.status;
	const stageLabel = CAPTURE_PHASE_LABELS[phase] ?? view?.message ?? "文献捕获";
	const totalBytes = Number(view?.progress?.totalBytes) || 0;
	const receivedBytes = Number(view?.progress?.receivedBytes) || 0;
	const percent = Number.isFinite(view?.progress?.percent) ? view.progress.percent : undefined;
	const raw = createTaskProgress({
		id: `capture:${task.id}`,
		kind: "capture",
		projectId: task.projectId,
		title: task.bundleTitle || task.fileName || task.publisherUrl || task.id,
		subtitle: `文献${task.kind === "si" ? "补充材料" : "正文"}捕获`,
		state,
		stage: stage(phase, stageLabel, view?.queuePosition ?? undefined, undefined),
		progress: {
			mode: percent === undefined ? "indeterminate" : "determinate",
			...(percent === undefined ? {} : { percent }),
			...(totalBytes ? { completed: receivedBytes, total: totalBytes, unit: "byte" } : {})
		},
		startedAt: task.createdAt,
		updatedAt: task.updatedAt,
		lastProgressAt: view?.progress?.idleSeconds !== undefined
			? new Date(now - Number(view.progress.idleSeconds) * 1000).toISOString()
			: task.updatedAt,
		heartbeatAt: task.updatedAt,
		finishedAt: state === "succeeded" || state === "failed" ? task.updatedAt : undefined,
		waiting: captureWaiting(task, view),
		error: errorOf(task.error || view?.message, task.reasonCode ?? phase, ["failed", "expired", "stalled", "heartbeat-lost", "orphaned", "window-closed"].includes(phase)),
		session: task.sessionId ? { id: task.sessionId, role: "main" } : undefined,
		refs: { bundleId: task.bundleId, captureId: task.id },
		attempt: task.attempt,
		actions: {
			openSession: Boolean(task.sessionId),
			retry: state === "failed",
			cancel: !["completed", "cancelled"].includes(task.status)
		},
		meta: {
			phase,
			queuePosition: view?.queuePosition,
			nextAction: view?.nextAction,
			kind: task.kind,
			expiresAt: task.expiresAt,
			timeline: phaseTimeline("capture", captureTimelinePhase(phase), {
				state,
				failedKey: state === "failed" ? captureTimelinePhase(phase) : undefined
			})
		}
	}, now);
	return withLivenessOverride(raw, phase === "stalled" ? { state: "stalled" } : undefined);
}

const DOWNLOAD_STAGE_LABELS = Object.freeze({
	queued: "已进入全文获取队列",
	"resolving-oa": "正在检查开放获取版本",
	"waiting-login": "等待机构登录",
	"opening-publisher": "正在打开出版社页面",
	"locating-pdf": "正在定位正文 PDF",
	downloading: "正在下载 PDF",
	completed: "全文下载完成",
	cancelled: "全文下载已取消",
	"no-access": "没有访问权限",
	"verification-required": "等待人机验证",
	failed: "全文下载失败"
});

function downloadTimelinePhase(state) {
	if (["queued", "resolving-oa"].includes(state)) return "resolve";
	if (["waiting-login", "verification-required", "opening-publisher", "no-access"].includes(state)) return "open";
	if (state === "completed") return "archive";
	return "download";
}

export function projectDownload(job, now = Date.now()) {
	if (!job?.id) return null;
	const state = normalizeTaskState(job.state, "queued");
	const stageLabel = DOWNLOAD_STAGE_LABELS[job.state] ?? job.message ?? "全文下载";
	return createTaskProgress({
		id: `download:${job.id}`,
		kind: "download",
		projectId: job.projectId ?? "",
		title: job.title || job.identifier || job.id,
		subtitle: "机构全文下载",
		state,
		stage: stage(job.state, stageLabel),
		startedAt: job.startedAt ?? job.createdAt,
		updatedAt: job.updatedAt,
		lastProgressAt: job.lastProgressAt ?? job.updatedAt,
		heartbeatAt: job.heartbeatAt ?? job.updatedAt,
		finishedAt: job.finishedAt ?? job.completedAt,
		waiting: job.state === "waiting-login"
			? waitingOf("login", "等待机构登录", "去登录")
			: job.state === "verification-required"
				? waitingOf("verification", "等待人机验证", "去验证")
				: undefined,
		error: ["failed", "no-access"].includes(job.state) ? errorOf(job.message, job.state, true) : undefined,
		refs: { downloadId: job.id },
		actions: { retry: ["failed", "no-access"].includes(job.state), cancel: !terminal.has(state) },
		meta: {
			message: job.message,
			sourceId: job.sourceId,
			timeline: phaseTimeline("download", downloadTimelinePhase(job.state), {
				state,
				failedKey: state === "failed" ? downloadTimelinePhase(job.state) : undefined
			})
		}
	}, now);
}

export function projectCaptureQueue(queue, projectId, now = Date.now()) {
	if (!queue || !projectId) return null;
	return createTaskProgress({
		id: `capture-queue:${projectId}`,
		kind: "capture-queue",
		projectId,
		title: "浏览器捕获队列",
		subtitle: "批量下载",
		state: queue.state,
		stage: stage("capture-queue", queue.stageLabel),
		progress: {
			mode: "determinate",
			percent: queue.total > 0 ? Math.round((queue.completed / queue.total) * 100) : undefined,
			completed: queue.completed,
			total: queue.total,
			unit: "item"
		},
		startedAt: queue.startedAt,
		updatedAt: queue.updatedAt ?? new Date(now).toISOString(),
		lastProgressAt: queue.updatedAt,
		// 队列是多个任务的聚合，单项心跳不能代表整队；避免误报“疑似卡死”。
		liveness: { state: "unknown" },
		finishedAt: queue.state === "succeeded" ? queue.updatedAt : undefined,
		actions: { retry: false },
		meta: {
			queue: true,
			nextExpiresAt: queue.nextExpiresAt,
			items: queue.items ?? [],
			recent: queue.recent ?? []
		}
	}, now);
}

const REVIEW_PHASE_LABELS = Object.freeze({
	clarification: "需求澄清",
	planning: "规划中",
	searching: "检索中",
	reading: "阅读与提取",
	synthesizing: "综合中",
	writing: "撰写中",
	integrating: "全文整合"
});

const PROPOSAL_STATE_LABELS = Object.freeze({
	researching: "方向调研中",
	reports_ready: "方向报告就绪",
	synthesizing: "跨方向综合",
	supplement_pending: "补检待恢复",
	supplementing: "定向补检",
	generating: "生成申请书",
	exporting: "导出申请书",
	completed: "申请书完成"
});

function valuesOf(map) {
	return map && typeof map === "object" ? Object.values(map) : [];
}

export function projectReview(review, raw, now = Date.now()) {
	if (!review?.id) return null;
	const state = normalizeTaskState(review.runStatus, "queued");
	const stageLabel = review.stage === "proposal"
		? (PROPOSAL_STATE_LABELS[review.proposalState] ?? "综述申请书")
		: (REVIEW_PHASE_LABELS[review.phase] ?? "综述执行");
	const workPackages = valuesOf(raw?.workPackages).filter((row) => row.reviewId === review.id && !row.deleted);
	const sections = valuesOf(raw?.sections).filter((row) => row.reviewId === review.id && !row.deleted);
	const runs = valuesOf(raw?.workerRuns).filter((row) => row.reviewId === review.id);
	const latestRun = runs.sort((a, b) => (Date.parse(b.lastProgressAt ?? b.updatedAt ?? 0) || 0) - (Date.parse(a.lastProgressAt ?? a.updatedAt ?? 0) || 0))[0];
	const failedPackages = workPackages.filter((row) => ["failed", "blocked"].includes(row.status));
	const runningPackages = workPackages.filter((row) => row.status === "running");
	const successful = workPackages.filter((row) => row.status === "succeeded").length;
	const total = workPackages.length || sections.length || 0;
	const percent = total > 0 ? Math.max(0, Math.min(100, Math.round((successful / total) * 100))) : undefined;
	const waiting = review.runStatus === "waiting_material"
		? waitingOf("material", "等待补充全文材料", "去上传")
		: review.runStatus === "paused"
			? waitingOf("paused", "综述已暂停，可继续", "继续")
			: review.proposalState === "supplement_pending"
				? waitingOf("supplement-approval", "补检待恢复：确认是否继续补检", "去确认")
				: review.runStatus === "draft"
					? waitingOf("requirements", "等待在科研助手中确认研究需求", "去讨论")
					: undefined;
	const failedRun = failedPackages.map((row) => runs.filter((run) => run.workPackageId === row.id).sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0))[0]).find(Boolean);
	// 重试必须落到真正有失败 worker run 的工作包；blocked 的依赖包本身可能从未启动。
	const latestRunOfPackage = (row) => runs.filter((run) => run.workPackageId === row.id).sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0))[0];
	const retryablePackage = failedPackages.find((row) => row.status === "failed" && latestRunOfPackage(row)?.status === "failed")
		?? failedPackages.find((row) => row.status === "failed")
		?? failedPackages.find((row) => latestRunOfPackage(row)?.status === "failed");
	const errorMessage = (retryablePackage ? latestRunOfPackage(retryablePackage)?.error?.message : undefined) || failedRun?.error?.message || failedPackages[0]?.error?.message;
	const lastProgressAt = [review.lastProgressAt, review.updatedAt, latestRun?.lastProgressAt, ...runningPackages.map((row) => row.lastProgressAt)]
		.filter(Boolean)
		.sort((a, b) => (Date.parse(b) || 0) - (Date.parse(a) || 0))[0];
	const transition = review.fulltextTransition && typeof review.fulltextTransition === "object"
		? {
			state: review.fulltextTransition.state ?? "completed",
			toStage: review.fulltextTransition.toStage ?? "fulltext",
			completedAt: review.fulltextTransition.completedAt,
			...(review.fulltextTransition.stats ? { stats: review.fulltextTransition.stats } : {})
		}
		: undefined;
	return createTaskProgress({
		id: `review:${review.id}`,
		kind: "review",
		projectId: review.projectId,
		title: review.title || review.id,
		subtitle: review.stage === "proposal" ? "文献综述 · 申请书" : "文献综述 · 全文写作",
		state,
		stage: stage(review.stage === "proposal" ? `proposal:${review.proposalState ?? "researching"}` : `review:${review.phase ?? "planning"}`, stageLabel, successful || undefined, total || undefined),
		progress: {
			mode: percent === undefined ? "indeterminate" : "determinate",
			...(percent === undefined ? {} : { percent }),
			...(total ? { completed: successful, total, unit: "work-package" } : {})
		},
		startedAt: review.startedAt ?? review.createdAt,
		updatedAt: review.updatedAt,
		lastProgressAt,
		heartbeatAt: review.heartbeatAt ?? latestRun?.lastProgressAt ?? review.updatedAt,
		finishedAt: review.completedAt,
		waiting,
		error: errorMessage ? errorOf(errorMessage, failedRun?.error?.code ?? "review-failed", true) : undefined,
		session: review.sessionId ? { id: review.sessionId, role: "main" } : undefined,
		refs: {
			reviewId: review.id,
			workPackageId: retryablePackage?.id ?? runningPackages[0]?.id,
			sectionId: sections[0]?.id
		},
		actions: {
			openSession: Boolean(review.sessionId),
			openTask: true,
			retry: state === "failed" || Boolean(retryablePackage)
		},
		meta: {
			stage: review.stage,
			phase: review.phase,
			proposalState: review.proposalState,
			failedWorkPackages: failedPackages.map((row) => {
				const run = latestRunOfPackage(row);
				return { id: row.id, title: row.title, status: row.status, error: row.error ?? null, progress: buildDirectionProgress(raw, review.id, row, run) };
			}),
			runningWorkPackages: runningPackages.map((row) => {
				const run = latestRunOfPackage(row);
				const progress = buildDirectionProgress(raw, review.id, row, run);
				const at = progress?.lastProgressAt ?? progress?.updatedAt ?? null;
				const atMs = at ? Date.parse(at) : NaN;
				return { id: row.id, title: row.title, lastProgressAt: progress?.lastProgressAt ?? row.lastProgressAt ?? null, progress, stalled: Number.isFinite(atMs) && now - atMs > DIRECTION_STALL_MS };
			}),
			subagents: subagentsFromReview(raw, review.id, { now }),
			transition,
			timeline: transition ? phaseTimeline("fulltext-transition", "work-packages", { state: "succeeded" }) : undefined
		}
	}, now);
}
