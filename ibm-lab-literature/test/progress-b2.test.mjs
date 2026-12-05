import assert from "node:assert/strict";
import { test } from "node:test";
import {
	projectPdfIntake,
	projectPresentation,
	projectReadingReport,
	projectSearchTask
} from "../lib/progress/projections.js";
import { collectProjectTaskProgress } from "../lib/progress/snapshot.js";
import { normalizeBatch } from "../lib/progress/batch.js";

const at = (msAgo = 0, now = Date.now()) => new Date(now - msAgo).toISOString();

test("pdf intake exposes batch position and archive timeline", () => {
	const now = Date.now();
	const running = projectPdfIntake({
		id: "bundle-1",
		projectId: "p1",
		title: "Paper",
		pdfIntake: {
			status: "running",
			stage: "正在识别文献信息",
			phase: "metadata",
			batch: { id: "batch-1", total: 4, index: 0 },
			startedAt: at(4_000, now),
			updatedAt: at(1_000, now)
		}
	}, now);
	assert.equal(running.meta.batch.id, "batch-1");
	assert.equal(running.meta.batch.total, 4);
	assert.equal(running.meta.batch.index, 0);
	assert.deepEqual(running.meta.timeline.map((row) => row.status), ["done", "done", "active", "pending"]);

	const completed = projectPdfIntake({
		id: "bundle-2",
		projectId: "p1",
		pdfIntake: { status: "completed", stage: "文献信息识别完成", updatedAt: at(1_000, now) }
	}, now);
	assert.equal(completed.meta.timeline.every((row) => row.status === "done"), true);
});

test("reading report timeline follows render/preview/review phases", () => {
	const now = Date.now();
	const rendering = projectReadingReport({
		id: "report-1",
		projectId: "p1",
		bundleId: "bundle-1",
		status: "running",
		taskProgress: { state: "running", phase: "render", stage: { key: "render-docx", label: "正在渲染 DOCX" }, startedAt: at(5_000, now) },
		updatedAt: at(1_000, now)
	}, now);
	assert.deepEqual(rendering.meta.timeline.map((row) => row.status), ["done", "done", "active", "pending", "pending"]);

	const previewFailed = projectReadingReport({
		id: "report-2",
		projectId: "p1",
		bundleId: "bundle-1",
		status: "under-review",
		previewError: "soffice 不可用",
		taskProgress: { state: "waiting", phase: "review", stage: { key: "human-review", label: "等待人工审核" } },
		updatedAt: at(1_000, now)
	}, now);
	assert.equal(previewFailed.meta.previewReady, false);
	assert.equal(previewFailed.meta.timeline[3].status, "failed");
	assert.equal(previewFailed.meta.timeline[4].status, "pending");
});

test("presentation timeline reaches review when waiting", () => {
	const task = projectPresentation({
		id: "ppt-1",
		projectId: "p1",
		reportId: "report-1",
		status: "under-review",
		updatedAt: at(1_000)
	}, { titleZh: "论文" });
	assert.equal(task.state, "waiting");
	assert.equal(task.meta.timeline[4].key, "review");
	assert.equal(task.meta.timeline[4].status, "active");
});

test("search task keeps persisted fallback chain", () => {
	const chain = [
		{ id: "wos", label: "Web of Science", status: "hit", hits: 5 },
		{ id: "scopus", label: "Scopus", status: "skipped", reason: "前序来源已命中" }
	];
	const task = projectSearchTask({
		id: "task-1",
		projectId: "p1",
		status: "ready",
		taskProgress: { state: "succeeded", meta: { searchChain: chain } },
		updatedAt: at(1_000)
	});
	assert.equal(task.meta.searchChain.length, 2);
	assert.equal(task.meta.searchChain[0].status, "hit");
});

test("normalizeBatch rejects malformed batch markers", () => {
	assert.equal(normalizeBatch(undefined), undefined);
	assert.equal(normalizeBatch({ id: "b", total: 0, index: 0 }), undefined);
	assert.equal(normalizeBatch({ id: "b", total: 2, index: 2 }), undefined);
	const batch = normalizeBatch({ id: "batch-1", total: 3, index: 1, extra: "drop" });
	assert.equal(batch.id, "batch-1");
	assert.equal(batch.total, 3);
	assert.equal(batch.index, 1);
	assert.equal(batch.extra, undefined);
	assert.ok(batch.at);
});

test("snapshot aggregates capture queue from the same task views", async () => {
	const now = Date.parse("2026-01-01T01:00:00.000Z");
	const rows = [
		{ task: { id: "cap-1", projectId: "p1", status: "armed", expiresAt: "2026-01-01T01:10:00.000Z", createdAt: "2026-01-01T00:50:00.000Z", updatedAt: "2026-01-01T00:55:00.000Z" }, view: { phase: "downloading", progress: { percent: 40 } } },
		{ task: { id: "cap-2", projectId: "p1", status: "completed", bundleTitle: "Paper", createdAt: "2026-01-01T00:30:00.000Z", updatedAt: "2026-01-01T00:59:00.000Z" }, view: { phase: "completed" } }
	];
	const service = {
		ctx: { ibmCore: {}, get: (name) => name === "labCapture" ? { listTaskViews: () => rows } : undefined },
		listSearchRuns: () => [],
		listBundles: () => [],
		listReadingReports: () => [],
		listPresentationRuns: () => [],
		reviewStore: async () => ({ reviews: {}, workPackages: {}, workerRuns: {}, steps: {}, sections: {} })
	};
	const tasks = await collectProjectTaskProgress(service, "p1", { now });
	const ids = tasks.map((task) => task.id);
	assert.ok(ids.includes("capture:cap-1"));
	assert.ok(ids.includes("capture:cap-2"));
	const queue = tasks.find((task) => task.id === "capture-queue:p1");
	assert.ok(queue);
	assert.equal(queue.progress.completed, 1);
	assert.equal(queue.meta.items.length, 1);
});
