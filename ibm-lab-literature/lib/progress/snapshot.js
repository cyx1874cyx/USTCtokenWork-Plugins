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
		for (const task of store.tasks ?? []) pushVisible(tasks, projectSearchTask(task, now), now);
	} catch {
		// 检索任务存储暂时不可读时，其它任务仍应显示。
	}

	const bundles = service.listBundles(projectId);
	const bundlesById = new Map(bundles.map((row) => [row.id, row]));
	const reports = service.listReadingReports(projectId);
	const reportsById = new Map(reports.map((row) => [row.id, row]));

	for (const bundle of bundles) {
		if (bundle.pdfIntake) pushVisible(tasks, projectPdfIntake(bundle, now), now);
		const prepareActive = ["pending", "running", "failed"].includes(bundle.status) || bundle.taskProgress?.startedAt;
		if (prepareActive) pushVisible(tasks, projectPreparePaper(bundle, now), now);
		for (const row of bundle.translations ?? []) pushVisible(tasks, projectTranslation(bundle, row, now), now);
	}

	for (const report of reports) pushVisible(tasks, projectReadingReport(report, now), now);
	for (const presentation of service.listPresentationRuns(projectId)) {
		pushVisible(tasks, projectPresentation(presentation, reportsById.get(presentation.reportId), now), now);
	}

	try {
		const capture = service.ctx.get("labCapture");
		for (const { task, view } of capture?.listTaskViews?.(projectId) ?? []) {
			const bundle = task.bundleId ? bundlesById.get(task.bundleId) : undefined;
			pushVisible(tasks, projectCapture({ ...task, bundleTitle: bundle?.title }, view, now), now);
		}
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
