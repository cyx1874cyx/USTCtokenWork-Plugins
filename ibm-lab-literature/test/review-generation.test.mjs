import test from "node:test";
import assert from "node:assert/strict";
import { documentJob, generationState, showsGeneration, watchDocumentTurn } from "../client/src/review/review-generation.js";

test("revision masks only the requested document even after an intermediate save", () => {
	for (const document of ["outline", "proposal", "writing"]) {
		const job = documentJob(document, "返修");
		assert.match(job.label, /正在返修/);
		assert.equal(generationState({ review: { runStatus: "completed" } }, job), job);
		assert.equal(showsGeneration(job, document), true);
		assert.equal(showsGeneration(job, "preview"), document === "writing");
		assert.equal(showsGeneration(job, "requirements"), false);
	}
});

test("background jobs release the preview on completion or failure", () => {
	const state = review => generationState({ review });
	assert.equal(state({ proposalPending: true }).document, "proposal");
	assert.equal(state({ proposalState: "synthesizing" }).document, "proposal");
	assert.equal(state({ proposalState: "synthesizing", proposalProgress: { label: "阶段 2/2：生成详细大纲" } }).label, "Agent 正在阶段 2/2：生成详细大纲");
	assert.equal(state({ proposalPending: true, proposalError: "failed" }), null);
	assert.equal(state({ stage: "fulltext", runStatus: "running" }).document, "writing");
	for (const runStatus of ["completed", "failed", "paused", "cancelled"])
		assert.equal(state({ stage: "fulltext", runStatus }), null);
});

test("waits for the target session to stop, refreshes once and cleans up", () => {
	const byId = { target: { running: false }, other: { running: true } };
	const listeners = new Set();
	const list = { getSnapshot: () => ({ byId }), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
	let finished = 0;
	const watch = () => watchDocumentTurn(list, "target", () => finished++);
	function change(id, running) {
		byId[id].running = running;
		listeners.forEach(fn => fn());
	}
	watch();
	change("other", false);
	change("target", true);
	change("other", true);
	assert.equal(finished, 0);
	change("target", false);
	assert.equal(listeners.size, 0);
	change("target", true);
	const stop = watch();
	stop();
	change("target", false);
	assert.equal(finished, 1);
});
