import test from "node:test";
import assert from "node:assert/strict";
import { literatureAttentionFor, literatureTasksFor } from "../client/src/progress/literature-attention.js";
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

test("taskProgressCss does not misuse text token --ib-soft as card background", () => {
	assert.equal(taskProgressCss.includes("var(--ib-soft"), false);
	assert.match(taskProgressCss, /\.ib-lit-attention-badge/);
	assert.match(taskProgressCss, /\[data-variant=detail\]/);
});
