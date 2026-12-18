import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { RealReadingAdapter } from "../lib/review/reading-adapter.js";
import { reviewEvidenceMethods } from "../lib/review/evidence.js";
import { reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { generationState } from "../client/src/review/review-generation.js";

function fixture() {
	const review = { id: "r", stage: "fulltext", runStatus: "failed", revision: 1 };
	const reader = { id: "a", reviewId: "r", unit: "read", status: "failed", paperId: "p", error: { code: "MATERIAL_MISSING" } };
	const raw = {
		workPackages: { a: reader },
		papers: { p: { id: "p", bundleId: "b", material: { materialHash: "hash" } } },
		evidence: {}, sections: {}, workerRuns: {}
	};
	const service = {
		reviewStore: () => ({ snapshot: () => raw, mutate: (id, fn) => fn(raw) }),
		requireReview: () => review, emitReviewEvent() {}, reviewSchedule() {}, reviewAdapters: () => ({})
	};
	return { raw, review, reader, service };
}

test("PDF-only reader converts before extraction, rejects empty text and reuses completed evidence", async () => {
	const { raw, review, reader, service } = fixture();
	review.runStatus = reader.status = "running";
	let text = "", calls = 0;
	const bundle = { projectId: "project", pdfSha256: "hash", pdfPath: fileURLToPath(import.meta.url) };
	const reading = new RealReadingAdapter({ ibmRuntime: {
		python: () => "python",
		convert: async path => { calls++; assert.equal(path, bundle.pdfPath); return { available: true, text }; }
	} }, { getBundle: () => bundle, ensureReadingEntry: async () => ({ id: "report" }) });
	reading.extractChunk = async (_, input) => {
		assert.equal(input.markdown, "PDF content");
		return [{ claim: "finding", sourceExcerpt: input.markdown }];
	};
	service.reviewAdapters = () => ({ reading });
	const prepare = () => reviewEvidenceMethods.reviewPrepareReading.call(service, "project", "r", reader);
	await assert.rejects(prepare(), { code: "PARSE_FAILED" });
	text = "PDF content";
	const result = await prepare();
	assert.equal(raw.evidence[result.evidenceIds[0]].sourceLevel, "fulltext");
	assert.equal((await prepare()).reused, 1);
	assert.equal(calls, 2);
});

test("batch retry schedules only retryable failed readers once and exposes failures in progress", async () => {
	const { raw, review, reader, service } = fixture();
	const rows = raw.workPackages;
	rows.b = { ...reader, id: "b", error: { code: "DEPENDENCY_UNAVAILABLE" } };
	rows.c = { ...reader, id: "c", unit: "write" };
	rows.d = { ...reader, id: "d", status: "succeeded" };
	rows.e = { ...reader, id: "e", reviewId: "other" };
	const outline = { workPackages: [reader, rows.b, rows.c, rows.d] };
	assert.match(generationState({ review: { ...review, runStatus: "running" }, outline }).label, /1 \/ 3 · 失败 2/);
	let schedules = 0;
	service.reviewSchedule = () => { schedules++; };
	const retry = () => reviewOrchestratorMethods.reviewRetryStep.call(service, { projectId: "project", reviewId: "r", failedReaders: true });
	assert.equal((await retry()).retried, 2);
	assert.equal(review.runStatus, "running");
	assert.deepEqual(Object.values(rows).map(w => w.status), ["ready", "ready", "failed", "succeeded", "failed"]);
	await assert.rejects(retry(), { code: "INVALID_ARGUMENT" });
	assert.equal(schedules, 1);
});
