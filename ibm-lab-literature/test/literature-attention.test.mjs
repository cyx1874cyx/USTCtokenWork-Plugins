import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	isSearchTaskInProgress,
	literatureAttentionFor,
	literatureTasksFor,
	mergeImmediateProgressTasks,
	searchTasksProgressFor,
	unassociatedTasksFor
} from "../client/src/progress/literature-attention.js";
import { taskProgressCss } from "../client/src/progress/task-progress.css.js";

test("literatureTasksFor matches tasks by reportId or bundleId", () => {
	const tasks = [
		{ id: "t1", kind: "reading-report", state: "waiting", refs: { reportId: "r1", bundleId: "b1" } },
		{ id: "t2", kind: "translation", state: "running", refs: { bundleId: "b1" } },
		{ id: "t3", kind: "translation", state: "failed", refs: { bundleId: "b2" } }
	];
	const matched = literatureTasksFor(tasks, { id: "r1", bundleId: "b1" }, { id: "b1" });
	assert.deepEqual(matched.map((t) => t.id), ["t1", "t2"]);
});

test("literatureAttentionFor flags waiting, stalled and failed items with danger priority", () => {
	const report = { id: "r1", bundleId: "b1" };
	const bundle = { id: "b1" };
	assert.equal(literatureAttentionFor([{ id: "t1", kind: "translation", state: "running", liveness: { state: "alive" }, refs: { bundleId: "b1" } }], report, bundle), null);

	const stalled = literatureAttentionFor([
		{ id: "t0", kind: "translation", state: "running", liveness: { state: "stalled", silentMs: 120000 }, stage: { label: "翻译全文" }, refs: { bundleId: "b1" } }
	], report, bundle);
	assert.equal(stalled.tone, "warn");
	assert.equal(stalled.count, 1);
	assert.match(stalled.title, /翻译全文/);

	const warn = literatureAttentionFor([
		{ id: "t1", kind: "reading-report", state: "waiting", waiting: { reason: "等待人工审核" }, refs: { reportId: "r1" } }
	], report, bundle);
	assert.equal(warn.tone, "warn");
	assert.equal(warn.count, 1);
	assert.match(warn.title, /等待人工审核/);

	const danger = literatureAttentionFor([
		{ id: "t1", kind: "reading-report", state: "waiting", waiting: { reason: "等待人工审核" }, refs: { reportId: "r1" } },
		{ id: "t2", kind: "translation", state: "failed", error: { message: "网络超时" }, refs: { bundleId: "b1" } }
	], report, bundle);
	assert.equal(danger.tone, "danger");
	assert.equal(danger.count, 2);
	assert.match(danger.title, /网络超时/);
});

test("unassociatedTasksFor keeps active/failed downloads without literature refs", () => {
	const tasks = [
		{ id: "d1", kind: "download", state: "running", refs: { downloadId: "dl-1" } },
		{ id: "d2", kind: "download", state: "failed", refs: { downloadId: "dl-2" } },
		{ id: "d3", kind: "download", state: "succeeded", refs: { downloadId: "dl-3" } },
		{ id: "d4", kind: "download", state: "cancelled", refs: { downloadId: "dl-4" } },
		{ id: "r1", kind: "reading-report", state: "waiting", refs: { reportId: "rep-1" } },
		{ id: "rev1", kind: "review", state: "failed", refs: { reviewId: "rev-1" } },
		{ id: "s1", kind: "search-task", state: "running", refs: { searchTaskId: "st-1" } }
	];
	assert.deepEqual(unassociatedTasksFor(tasks).map((t) => t.id), ["d1", "d2"]);
});

test("taskProgressCss does not misuse text token --ib-soft as card background", () => {
	assert.equal(taskProgressCss.includes("var(--ib-soft"), false);
	assert.match(taskProgressCss, /\.ib-lit-attention-badge/);
	assert.match(taskProgressCss, /\[data-variant=detail\]/);
	assert.match(taskProgressCss, /\.ib-st-loading-center/);
	assert.match(taskProgressCss, /\.ib-st-loading-bar/);
});

test("searchTasksProgressFor matches search-task and search runs for active task", () => {
	const tasks = [
		{ id: "st1", kind: "search-task", state: "running", refs: { searchTaskId: "search-1" } },
		{ id: "st2", kind: "search-task", state: "running", refs: { searchTaskId: "search-2" } },
		{ id: "sr1", kind: "search", state: "running", refs: { searchRunId: "search-1" } },
		{ id: "r1", kind: "reading-report", state: "running", refs: { reportId: "search-1" } }
	];
	assert.deepEqual(searchTasksProgressFor(tasks, { id: "search-1" }).map((t) => t.id), ["st1", "sr1"]);
	assert.deepEqual(searchTasksProgressFor(tasks, null), []);
});

test("isSearchTaskInProgress detects active search without flagging idle draft", () => {
	const draft = { id: "s1", status: "draft", candidates: [] };
	assert.equal(isSearchTaskInProgress(draft, [{ id: "st1", kind: "search-task", state: "queued", stage: { key: "queued" }, refs: { searchTaskId: "s1" } }], ""), false);
	assert.equal(isSearchTaskInProgress(draft, [], "search"), true);
	assert.equal(isSearchTaskInProgress({ ...draft, taskProgress: { state: "running" } }, [], ""), true);
	assert.equal(isSearchTaskInProgress(draft, [{ id: "st1", kind: "search-task", state: "running", refs: { searchTaskId: "s1" } }], ""), true);
	assert.equal(isSearchTaskInProgress({ id: "s2", status: "ready" }, [{ id: "st2", kind: "search-task", state: "succeeded", refs: { searchTaskId: "s2" } }], ""), false);
});

test("mergeImmediateProgressTasks surfaces newly-started running tasks immediately without duplicates", () => {
	const all = [
		{ id: "t-new", kind: "search-task", state: "running" },
		{ id: "t-draft", kind: "search-task", state: "queued" },
		{ id: "t-old", kind: "translation", state: "running" }
	];
	const visible = [{ id: "t-old", kind: "translation", state: "running" }];
	assert.deepEqual(mergeImmediateProgressTasks(all, visible).map((t) => t.id), ["t-new", "t-old"]);
});

test("clicking reading or search entries hides assistant chat and shows progress in frontend", () => {
	const litPanelSrc = readFileSync(new URL("../client/src/lit-panel.js", import.meta.url), "utf8");
	const searchPanelSrc = readFileSync(new URL("../client/src/search-tasks-panel.js", import.meta.url), "utf8");
	assert.doesNotMatch(litPanelSrc, /onOpenEntryConversation:\s*task\s*=>/);
	assert.doesNotMatch(litPanelSrc, /openEntryConversation\(\s*readingConversationId/);
	assert.match(litPanelSrc, /progressTasks:\s*displayProgressTasks/);
	assert.doesNotMatch(searchPanelSrc, /onOpenEntryConversation\?\.\(task\)/);
	assert.doesNotMatch(searchPanelSrc, /onOpenReviewEntry\?\.\(group\.reviewId\)/);
	assert.match(searchPanelSrc, /SearchLoadingState/);
	assert.match(searchPanelSrc, /ib-st-loading-center/);
});
