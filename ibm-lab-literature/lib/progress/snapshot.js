/**
 * 汇总一个课题当前可见的 TaskProgress。
 *
 * 所有数据都从现有持久化行投影；这里不改任何任务状态。
 */

import { listSearchTasks } from "../search-tasks-core.js";
import {
	compareTaskProgress,
	isProgressVisible
} from "./model.js";
import {
	projectCapture,
	projectCaptureQueue,
	projectDownload,
	projectPdfIntake,
	projectPreparePaper,
	projectPresentation,
	projectReadingReport,
	projectReview,
	projectSearchRun,
	projectSearchTask,
	projectTranslation
} from "./projections.js";
import { summarizeCaptureQueue } from "./scenarios.js";

function pushVisible(list, task, now) {
	if (task && isProgressVisible(task, now)) list.push(task);
}

function valuesOf(map) {
	return map && typeof map === "object" ? Object.values(map) : [];
}

export async function collectProjectTaskProgress(service, projectId, { now = Date.now() } = {}) {
	const core = service.ctx.ibmCore;
	const tasks = [];

	for (const run of service.listSearchRuns(projectId)) {
		pushVisible(tasks, projectSearchRun(run, now), now);
	}

	try {
		const store = await listSearchTasks(core, projectId);
		for (const task of store.tasks ?? []) {
			// 只展示真正启动过的检索任务，避免把所有草稿任务都当成“排队中”。
			const progressState = task.taskProgress?.state;
			if (progressState === "queued" || (!progressState && task.status === "draft")) continue;
			pushVisible(tasks, projectSearchTask(task, now), now);
		}
	} catch {
		// 检索任务存储暂时不可读时，其它任务仍应显示。
	}

	const bundles = service.listBundles(projectId);
	const bundlesById = new Map(bundles.map((row) => [row.id, row]));
	const reports = service.listReadingReports(projectId);
	const reportsById = new Map(reports.map((row) => [row.id, row]));

	for (const bundle of bundles) {
		if (bundle.pdfIntake) pushVisible(tasks, projectPdfIntake(bundle, now), now);
		// 默认 pending 的 bundle 不应产生“等待解析”噪声；只展示已启动/失败/刚完成的任务。
		const prepareActive = ["running", "failed", "succeeded"].includes(bundle.status) || Boolean(bundle.taskProgress?.startedAt);
		if (prepareActive) pushVisible(tasks, projectPreparePaper(bundle, now), now);
		for (const row of bundle.translations ?? []) pushVisible(tasks, projectTranslation(bundle, row, now), now);
	}

	for (const report of reports) {
		// ensureReadingEntry 会为每篇上传文献建一条 pending 报告；未启动的精读不进入任务进度。
		const queuedOnly = !report.taskProgress || report.taskProgress.state === "queued";
		const active = ["running", "under-review", "failed"].includes(report.status);
		if (!queuedOnly || active) pushVisible(tasks, projectReadingReport(report, now), now);
	}
	for (const presentation of service.listPresentationRuns(projectId)) {
		pushVisible(tasks, projectPresentation(presentation, reportsById.get(presentation.reportId), now), now);
	}

	try {
		const capture = service.ctx.get("labCapture");
		const rows = (capture?.listTaskViews?.(projectId) ?? []).map(({ task, view }) => {
			const bundle = task.bundleId ? bundlesById.get(task.bundleId) : undefined;
			return { task: { ...task, bundleTitle: bundle?.title }, view };
		});
		for (const { task, view } of rows) {
			pushVisible(tasks, projectCapture(task, view, now), now);
		}
		// 队列总进度、下一次监听过期与最近归档：只从同一份任务视图派生，不另建状态。
		const queue = summarizeCaptureQueue(rows, now);
		if (queue) pushVisible(tasks, projectCaptureQueue(queue, projectId, now), now);
	} catch {
		// 捕获服务未启用时忽略。
	}

	try {
		const literature = service.ctx.get("labLiterature");
		const jobs = literature?.listDownloads?.({ limit: 200, projectId })?.jobs ?? [];
		for (const job of jobs) {
			if (job.projectId && job.projectId !== projectId) continue;
			if (!job.projectId) continue;
			pushVisible(tasks, projectDownload(job, now), now);
		}
	} catch {
		// 下载服务未启用时忽略。
	}

	try {
		const raw = await service.reviewStore().snapshot(projectId);
		for (const review of valuesOf(raw.reviews)) {
			if (review.projectId !== projectId || review.archived) continue;
			pushVisible(tasks, projectReview(review, raw, now), now);
		}
	} catch {
		// 综述服务尚未初始化或未启用时忽略。
	}

	tasks.sort(compareTaskProgress);
	return tasks;
}
