import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildSearchChain,
	phaseTimeline,
	subagentsFromReview,
	summarizeCaptureQueue
} from "../lib/progress/scenarios.js";
import { projectCaptureQueue } from "../lib/progress/projections.js";

test("phaseTimeline marks past/current/pending and preview failure", () => {
	const running = phaseTimeline("reading-report", "render", { state: "running" });
	assert.deepEqual(running.map((phase) => phase.status), ["done", "done", "active", "pending", "pending"]);

	const previewFailed = phaseTimeline("reading-report", "preview", { state: "waiting", failedKey: "preview" });
	assert.deepEqual(previewFailed.map((phase) => phase.status), ["done", "done", "done", "failed", "pending"]);

	const done = phaseTimeline("presentation", "review", { state: "succeeded" });
	assert.equal(done.every((phase) => phase.status === "done"), true);
	assert.equal(phaseTimeline("unknown", "x").length, 0);
});

test("buildSearchChain shows skips, active channel and hit counts", () => {
	const chain = buildSearchChain({
		attempts: [
			{ channel: "wos", code: "missing-key", message: "未配置 WoS API Key" },
			{ channel: "scopus", code: "timeout", message: "Scopus 超时" }
		],
		active: "open"
	});
	assert.equal(chain[0].status, "skipped");
	assert.equal(chain[1].status, "failed");
	assert.equal(chain[2].status, "active");
	assert.equal(chain[3].status, "pending");

	const hit = buildSearchChain({
		attempts: [{ channel: "wos", code: "missing-key", message: "未配置" }],
		result: { channel: "scopus", fetched: 12, added: 9, total: 30 }
	});
	assert.equal(hit[1].status, "hit");
	assert.equal(hit[1].hits, 12);
	assert.equal(hit[1].total, 30);
	assert.equal(hit[2].status, "skipped");
	assert.equal(hit[3].status, "skipped");
});

test("subagentsFromReview keeps latest run per package with latest step", () => {
	const raw = {
		workPackages: {
			wp1: { id: "wp1", reviewId: "r1", title: "方向 A" },
			wp2: { id: "wp2", reviewId: "r1", title: "方向 B" },
			wp3: { id: "wp3", reviewId: "r1", title: "已完成" }
		},
		workerRuns: {
			run1: { id: "run1", reviewId: "r1", workPackageId: "wp1", status: "failed", attempt: 1, lastProgressAt: "2026-01-01T00:00:00.000Z" },
			run2: { id: "run2", reviewId: "r1", workPackageId: "wp1", status: "running", attempt: 2, lastProgressAt: "2026-01-01T00:05:00.000Z" },
			run3: { id: "run3", reviewId: "r1", workPackageId: "wp2", status: "running", attempt: 1, lastProgressAt: "2026-01-01T00:04:00.000Z" },
			run4: { id: "run4", reviewId: "r1", workPackageId: "wp3", status: "succeeded", attempt: 1 }
		},
		steps: {
			step1: { id: "step1", reviewId: "r1", workPackageId: "wp1", kind: "search", status: "succeeded", createdAt: "2026-01-01T00:01:00.000Z" },
			step2: { id: "step2", reviewId: "r1", workPackageId: "wp1", kind: "extract", status: "running", createdAt: "2026-01-01T00:05:00.000Z" }
		}
	};
	const agents = subagentsFromReview(raw, "r1");
	assert.equal(agents.length, 2);
	assert.equal(agents[0].id, "run2");
	assert.equal(agents[0].stepKind, "extract");
	assert.equal(agents[0].stepLabel, "提取");
	assert.equal(agents[1].title, "方向 B");
});

test("summarizeCaptureQueue reports total progress, expiry and recent archive", () => {
	const now = Date.parse("2026-01-01T01:00:00.000Z");
	const rows = [
		{ task: { id: "t1", projectId: "p1", status: "armed", expiresAt: "2026-01-01T01:10:00.000Z", createdAt: "2026-01-01T00:50:00.000Z", updatedAt: "2026-01-01T00:55:00.000Z" }, view: { phase: "queued" } },
		{ task: { id: "t2", projectId: "p1", status: "armed", expiresAt: "2026-01-01T01:20:00.000Z", createdAt: "2026-01-01T00:51:00.000Z", updatedAt: "2026-01-01T00:56:00.000Z" }, view: { phase: "downloading" } },
		{ task: { id: "t3", projectId: "p1", status: "completed", bundleTitle: "Paper C", createdAt: "2026-01-01T00:30:00.000Z", updatedAt: "2026-01-01T00:59:00.000Z" }, view: { phase: "completed" } },
		{ task: { id: "t4", projectId: "p1", status: "failed", error: "无权限", createdAt: "2026-01-01T00:31:00.000Z", updatedAt: "2026-01-01T00:58:00.000Z" }, view: { phase: "failed" } }
	];
	const queue = summarizeCaptureQueue(rows, now);
	assert.equal(queue.state, "running");
	assert.equal(queue.active, 2);
	assert.equal(queue.completed, 1);
	assert.equal(queue.failed, 1);
	assert.equal(queue.total, 4);
	assert.equal(queue.nextExpiresAt, "2026-01-01T01:10:00.000Z");
	assert.equal(queue.recent[0].title, "Paper C");
	assert.equal(queue.items.length, 2);

	assert.equal(summarizeCaptureQueue([
		{ task: { id: "x0", status: "failed", error: "无权限", createdAt: "2026-01-01T00:50:00.000Z", updatedAt: "2026-01-01T00:59:00.000Z" }, view: { phase: "failed" } }
	], now), null, "单篇失败由任务行自己表达");
	const allFailed = summarizeCaptureQueue([
		{ task: { id: "x1", status: "failed", error: "无权限", createdAt: "2026-01-01T00:50:00.000Z", updatedAt: "2026-01-01T00:59:00.000Z" }, view: { phase: "failed" } },
		{ task: { id: "x2", status: "failed", error: "已过期", createdAt: "2026-01-01T00:51:00.000Z", updatedAt: "2026-01-01T00:58:00.000Z" }, view: { phase: "expired" } }
	], now);
	assert.equal(allFailed.state, "failed");

	const task = projectCaptureQueue(queue, "p1", now);
	assert.equal(task.kind, "capture-queue");
	assert.equal(task.progress.completed, 1);
	assert.equal(task.meta.recent.length, 2);
});

test("summarizeCaptureQueue hides empty history", () => {
	assert.equal(summarizeCaptureQueue([], Date.now()), null);
	const old = [{ task: { id: "t1", status: "completed", updatedAt: "2020-01-01T00:00:00.000Z", createdAt: "2020-01-01T00:00:00.000Z" }, view: { phase: "completed" } }];
	assert.equal(summarizeCaptureQueue(old, Date.parse("2026-01-01T00:00:00.000Z")), null);
});
