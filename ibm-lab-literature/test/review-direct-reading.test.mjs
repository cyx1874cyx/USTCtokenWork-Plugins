import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestEvidence, sharedCard, withReadingRetries } from "../lib/review/reading-card.js";
import { reviewMethods } from "../lib/review/index.js";
import { selectReadyWorkPackages } from "../lib/review/orchestrator.js";

const row = { claim: "A", sourceExcerpt: "Observed values were 42" };

test("one direct model call, lowest effort, no tools, no ungrounded excerpts", async () => {
	const llm = { async prepareCall(route, signal, configure) {
		assert.equal(Object.hasOwn(route, "maxTokens"), false);
		const config = configure(route, { reasoning: { efforts: [{ id: "off" }, { id: "high" }] } });
		return { config, async *stream(options) {
			assert.equal(options.reasoningEffort, "off");
			assert.equal(options.messages.length, 1);
			assert.equal(options.tools, undefined);
			assert.equal(options.sessionId, undefined);
			yield { type: "text-delta", index: 0, text: JSON.stringify([row, { claim: "bad", sourceExcerpt: "unsupported" }]) };
			yield { type: "finish", reason: { kind: "stop" } };
		} };
	} };
	const ctx = { get(key) {
		if (key === "llm") return llm;
		assert.equal(key, "agentDefaultModel");
		return { currentSelection: () => ({ provider: "test", model: "model" }) };
	} };
	const rows = await requestEvidence(ctx, { markdown: row.sourceExcerpt, paper: { title: "T" }, sourceLevel: "fulltext", signal: new AbortController().signal });
	assert.deepEqual(rows.map(r => r.claim), ["A"]);
});

test("reader card reuse requires matching text, old notes must have actual quotations", async t => {
	const root = await mkdtemp(join(tmpdir(), "review-cards-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	let calls = 0;
	const options = { root, digest: "a".repeat(64), text: row.sourceExcerpt, generate: async () => { calls++; return [row]; } };
	await sharedCard({ ...options, note: JSON.stringify({ evidence: [row] }) });
	assert.equal((await sharedCard(options))[0].claim, "A");
	assert.equal(calls, 0);
	await sharedCard({ ...options, text: "Updated " + row.sourceExcerpt });
	assert.equal(calls, 1);
});

test("reader retry bound and cancellation", async () => {
	let n = 0;
	await assert.rejects(withReadingRetries(async () => { n++; throw Error("network"); }, undefined, 1), { code: "DEPENDENCY_UNAVAILABLE" });
	assert.equal(n, 4);
	const c = new AbortController();
	await assert.rejects(withReadingRetries(async () => { c.abort(); }, c.signal, 1), { name: "AbortError" });
});

test("old paused projects migrate to scoped dependencies and resume only unfinished readers", async () => {
	const raw = { reviews: { r: { id: "r", stage: "fulltext", runStatus: "paused" } }, steps: {}, workerRuns: {}, gaps: {}, workPackages: {} };
	const rows = raw.workPackages;
	for (let i = 0; i < 12; i++) rows[i] = { id: String(i), unit: "read", reviewId: "r", paperId: "p" + i, status: "ready" };
	rows[0].status = "succeeded";
	rows[1].status = "paused";
	Object.assign(rows[2], { status: "failed", error: { code: "DEPENDENCY_UNAVAILABLE" } });
	rows.writer = { id: "writer", unit: "write", reviewId: "r", status: "blocked", paperIds: ["p0", "p1"], dependencies: Object.keys(rows) };
	const launched = [];
	const service = { ...reviewMethods, reviewStore: () => ({ mutate: async (_, fn) => fn(raw), snapshot: async () => raw }),
		emitReviewEvent() {}, reviewAdapters: () => ({ worker: {} }), reviewSupplementGaps: null,
		_reviewStartWorker: async (_, id, claim) => { launched.push(claim); } };
	const args = { projectId: "p", reviewId: "r" };
	await service.reviewResume(args);
	assert.equal(launched.length, 8);
	assert.deepEqual(rows.writer.dependencies, ["0","1"]);
	assert.equal(rows[0].status, "succeeded");
	assert.equal(rows[2].status, "running");
	await service._reviewHandleError("p", "r", launched.find(c => c.workPackage.id === "1").run.id, Error("bad PDF"));
	assert.equal(rows.writer.status, "running");
	assert.equal(raw.gaps[rows[1].readingGapId].status, "unresolved");
	assert.equal((await service.reviewPause(args)).runStatus, "paused");
	assert.equal((await service.reviewResume({ ...args, readerConcurrency: 2 })).runStatus, "running");
	assert.equal(Object.values(rows).filter(w => w.unit === "read" && w.status === "running").length, 2);
	assert.equal(selectReadyWorkPackages([rows[1], { ...rows.writer, status: "ready", dependencies: ["1"] }]).length, 0);
});
