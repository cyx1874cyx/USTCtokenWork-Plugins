import assert from "node:assert/strict";
import { test } from "node:test";
import {
	projectCapture,
	projectDownload,
	projectPdfIntake,
	projectReadingReport,
	projectReview,
	projectSearchRun,
	projectSearchTask,
	projectTranslation
} from "../lib/progress/projections.js";
import { ProgressLedger } from "../lib/progress/ledger.js";

const at = (msAgo = 0, now = Date.now()) => new Date(now - msAgo).toISOString();

test("search run projection maps failure to failed + retry + session", () => {
	const now = Date.now();
	const task = projectSearchRun({
		id: "run-1",
		projectId: "p1",
		query: "perovskite",
		status: "failed",
		error: "所有数据库均不可用",
		sessionId: "session-1",
		createdAt: at(5_000, now),
		updatedAt: at(1_000, now)
	}, now);
	assert.equal(task.kind, "search");
	assert.equal(task.state, "failed");
	assert.equal(task.error.message, "所有数据库均不可用");
	assert.equal(task.refs.searchRunId, "run-1");
	assert.equal(task.actions.retry, true);
	assert.equal(task.actions.openSession, true);
	assert.equal(task.session.id, "session-1");
});

test("search task projection treats empty failed round as failed", () => {
	const task = projectSearchTask({
		id: "task-1",
		projectId: "p1",
		title: "MOF 检索",
		status: "ready",
		rounds: [{ index: 2, status: "failed", error: "Scopus 超时" }],
		candidates: [],
		updatedAt: at(1_000)
	});
	assert.equal(task.state, "failed");
	assert.equal(task.error.message, "Scopus 超时");
	assert.equal(task.meta.rounds, 1);
});

test("pdf intake projection is background and retryable only after failure", () => {
	const now = Date.now();
	const running = projectPdfIntake({
		id: "bundle-1",
		projectId: "p1",
		title: "Paper",
		pdfIntake: { status: "running", stage: "正在识别第 2 页", sessionId: "bg-1", startedAt: at(4_000, now), updatedAt: at(1_000, now), attempt: 1 }
	}, now);
	assert.equal(running.state, "running");
	assert.equal(running.session.role, "background");
	assert.equal(running.actions.retry, false);

	const failed = projectPdfIntake({
		id: "bundle-2",
		projectId: "p1",
		pdfIntake: { status: "failed", error: "不是论文", updatedAt: at(1_000, now) }
	}, now);
	assert.equal(failed.state, "failed");
	assert.equal(failed.actions.retry, true);
	assert.equal(failed.error.code, "pdf-intake-failed");
});

test("reading report projection exposes human-review waiting and openTask", () => {
	const task = projectReadingReport({
		id: "report-1",
		projectId: "p1",
		bundleId: "bundle-1",
		titleZh: "钙钛矿综述",
		status: "under-review",
		sessionId: "session-1",
		updatedAt: at(2_000)
	});
	assert.equal(task.state, "waiting");
	assert.equal(task.waiting.reason, "human-review");
	assert.equal(task.actions.openTask, true);
	assert.equal(task.actions.openSession, true);
	assert.equal(task.refs.reportId, "report-1");
});

test("translation projection exposes determininate progress and retry for paused", () => {
	const task = projectTranslation({
		id: "bundle-1",
		projectId: "p1",
		title: "Paper"
	}, {
		id: "translation-1",
		kind: "pdf",
		status: "paused",
		phase: "translating",
		completedBlocks: 3,
		totalBlocks: 10,
		updatedAt: at(1_000)
	});
	assert.equal(task.state, "waiting");
	assert.equal(task.progress.percent, 30);
	assert.equal(task.actions.retry, true);
	assert.equal(task.refs.translationId, "translation-1");
	assert.equal(task.refs.kind, "pdf");
});

test("capture projection maps browser phases, bytes and stalled override", () => {
	const now = Date.now();
	const task = projectCapture({
		id: "capture-1",
		projectId: "p1",
		bundleId: "bundle-1",
		bundleTitle: "Paper",
		kind: "pdf",
		status: "running",
		sessionId: "session-1",
		createdAt: at(10_000, now),
		updatedAt: at(1_000, now)
	}, {
		phase: "downloading",
		progress: { receivedBytes: 52_428_800, totalBytes: 104_857_600, percent: 50 }
	}, now);
	assert.equal(task.state, "running");
	assert.equal(task.progress.percent, 50);
	assert.equal(task.actions.cancel, true);
	assert.equal(task.session.id, "session-1");

	const stalled = projectCapture({
		id: "capture-2",
		projectId: "p1",
		bundleId: "bundle-1",
		status: "armed",
		updatedAt: at(120_000, now)
	}, { phase: "stalled", message: "长时间没有进度" }, now);
	assert.equal(stalled.state, "failed");
	assert.equal(stalled.liveness.state, "stalled");
	assert.equal(stalled.error.code, "stalled");
});

test("download projection supports retry and cancel", () => {
	const task = projectDownload({
		id: "download-1",
		projectId: "p1",
		title: "Paper",
		state: "downloading",
		updatedAt: at(1_000)
	});
	assert.equal(task.state, "running");
	assert.equal(task.actions.cancel, true);
	assert.equal(task.actions.retry, false);

	const failed = projectDownload({ id: "download-2", projectId: "p1", state: "failed", message: "无权限", updatedAt: at(1_000) });
	assert.equal(failed.state, "failed");
	assert.equal(failed.actions.retry, true);
	assert.equal(failed.error.message, "无权限");
});

test("review projection derives work-package progress and retry from failed package", () => {
	const review = {
		id: "review-1",
		projectId: "p1",
		title: "综述",
		runStatus: "running",
		stage: "review",
		phase: "writing",
		sessionId: "session-1",
		startedAt: at(60_000),
		updatedAt: at(1_000)
	};
	const raw = {
		workPackages: {
			wp0: { id: "wp0", reviewId: "review-1", status: "blocked", error: { message: "依赖未完成" } },
			wp1: { id: "wp1", reviewId: "review-1", status: "succeeded" },
			wp2: { id: "wp2", reviewId: "review-1", status: "failed", error: { message: "worker 超时" } }
		},
		workerRuns: {
			run1: { id: "run1", reviewId: "review-1", workPackageId: "wp2", status: "failed", attempt: 1, error: { code: "DEPENDENCY_UNAVAILABLE", message: "worker 超时" } }
		},
		sections: {}
	};
	const task = projectReview(review, raw);
	assert.equal(task.kind, "review");
	assert.equal(task.state, "running");
	assert.equal(task.progress.percent, 33);
	assert.equal(task.error.message, "worker 超时");
	assert.equal(task.actions.retry, true);
	assert.equal(task.refs.workPackageId, "wp2");
});

test("ledger emits task events and advances revision only on changes", () => {
	const ledger = new ProgressLedger({ now: () => 1_000 });
	const task = {
		id: "search:1",
		kind: "search",
		projectId: "p1",
		state: "running",
		stage: { key: "query", label: "检索中" },
		liveness: { state: "active" }
	};
	const first = ledger.record("p1", [task]);
	assert.equal(first.events.length, 1);
	assert.equal(first.events[0].type, "task.started");
	const revision = first.revision;
	assert.equal(ledger.record("p1", [task]).events.length, 0, "无变化不产生事件");
	assert.equal(ledger.revision("p1"), revision);
	const moved = ledger.record("p1", [{ ...task, stage: { key: "dedupe", label: "去重" } }]);
	assert.equal(moved.events.some((event) => event.type === "task.stage_changed"), true);
	assert.notEqual(moved.revision, revision);
});
