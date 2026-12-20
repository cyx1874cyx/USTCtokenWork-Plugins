import test from "node:test";
import assert from "node:assert/strict";
import { guardReviewTasks, splitInput, INPUT_BYTES } from "../lib/review/task-budget.js";
import { selectReadyWorkPackages, reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { applyEdits, editChapters, auditChapters } from "../lib/review/editorial.js";
import { queueRevisions } from "../lib/review/restart.js";
import { buildFulltextWorkPackageSpecs } from "../lib/review/fulltext-transition.js";
import { reviewEvidenceMethods } from "../lib/review/evidence.js";
import { generationState } from "../client/src/review/review-generation.js";

test("450k guard includes history and next message, unrelated conversations unaffected", async () => {
	let hook;
	guardReviewTasks({ on: (_, fn) => { hook = fn; }, get: () => ({ measure: () => ({ totalTokens: INPUT_BYTES }), estimateMessage: () => 1 }) });
	const agent = { session: { header: { id: "regular" } } };
	const messages = [{ content: [{ text: "普通任务" }] }];
	const decision = { kind: "enter", messages };
	const reject = { kind: "reject" };
	assert.equal(await hook({ agent }, async () => reject), reject);
	assert.equal(await hook({ agent }, async () => decision), decision);
	messages[0].content[0].text = "【综述任务 r】";
	assert.equal(await hook({ agent, signal: { aborted: true } }, () => decision), decision);
	await assert.rejects(hook({ agent, messages: [] }, () => decision), /450K/);
	const worker = { session: { id: "session-review-worker" } };
	await assert.rejects(hook({ agent: worker }, () => decision), /450K/);
	const continuation = { kind: "enter", messages: [] };
	assert.equal(await hook({ agent: worker }, () => continuation), continuation);
	const text = "a文献🚀".repeat(30);
	assert.equal(splitInput(text, 7).join(""), text);
});

test("second-level writers partition headings, wait for evidence and retry independently", () => {
	const sections = [{ id: "a" }, { id: "b", parentId: "a" }, { id: "c", parentId: "a" }, { id: "d", parentId: "c" }];
	const specs = buildFulltextWorkPackageSpecs({ sections, splitSections: true, config: { targetWordCount: 6000 } });
	assert.deepEqual(specs.map(w => w.sectionIds), [["a","b"],["c","d"]]);
	const reader = { id: "read", unit: "read", status: "failed" };
	const writer = { id: "write", unit: "write", dependencies: ["read"], status: "ready" };
	const rows = [reader, writer];
	assert.deepEqual(selectReadyWorkPackages(rows), []);
	reader.status = "ready";
	assert.deepEqual(selectReadyWorkPackages(rows), [reader]);
	reader.status = "succeeded";
	assert.deepEqual(selectReadyWorkPackages(rows), [writer]);
	assert.match(generationState({ review: { stage: "fulltext", runStatus: "running" }, outline: { workPackages: rows } }).label, /分节撰写/);
});

test("one read feeds multiple sections with only scoped evidence", async () => {
	const w = { id: "w", reviewId: "r", unit: "read", paperId: "p", sectionIds: ["a","b"], status: "running" };
	const material = { status: "ready", sourceLevel: "fulltext", mdPath: "paper.md", materialHash: "hash", bundleId: "bundle" };
	const raw = { reviews: { r: { stage: "fulltext", outlineVersion: 1 } }, papers: { p: { id: "p", material } },
		workPackages: { w }, sections: { a: { id: "a", reviewId: "r", title: "A" }, b: { id: "b", reviewId: "r", title: "B" } },
		evidence: {}, gaps: {}, revisions: {} };
	let calls = 0;
	const reading = { getMaterial: async () => material, ensureGeneralReading: async () => ({ readingResultId: "entry" }),
		extractEvidence: async (_, { questions }) => {
			calls++;
			assert.equal(questions.length, 3);
			return [{ claim: "C", sourceExcerpt: "extract", sourceLocator: { page: 1 } }];
		} };
	const service = { ...reviewEvidenceMethods, ...reviewOrchestratorMethods, reviewAdapters: () => ({ reading }),
		reviewStore: () => ({ snapshot: async () => structuredClone(raw), mutate: async (_, fn) => fn(raw) }),
		requireReview: db => db.reviews.r, emitReviewEvent() {} };
	await service.reviewPrepareReading("proj", "r", w);
	await service.reviewPrepareReading("proj", "r", w);
	assert.equal(calls, 1);
	raw.evidence.extra = { reviewId: "r", paperId: "other", sourceLevel: "fulltext" };
	raw.workPackages.x = { id: "x", reviewId: "r", unit: "write", sectionIds: ["b"], paperIds: ["p"] };
	const ctx = await service.reviewGetSectionContext({ projectId: "proj", reviewId: "r", workPackageId: "x" });
	assert.deepEqual(ctx.evidence.map(e => e.claim), ["C"]);
	assert.equal(ctx.papers[0].excerpt, null);
});

test("batch revisions are atomic, target writers only and reject stale annotations", () => {
	const review = { id: "r" };
	const raw = { workPackages: { w: { reviewId: "r", unit: "write", sectionIds: ["a"], inputVersion: 1 },
		other: { reviewId: "r", unit: "write", sectionIds: ["b"], status: "succeeded" } },
		revisions: { rev: { id: "v", sectionId: "a", reviewId: "r" } } };
	const note = { sectionId: "a", revision: "v", quote: "text", note: "revise" };
	assert.throws(() => queueRevisions(raw, review, [note, { ...note, revision: "old" }]));
	assert.equal(raw.workPackages.w.inputVersion, 1);
	assert.equal(queueRevisions(raw, review, [note, note]).tasks, 1);
	assert.equal(raw.workPackages.w.changes.length, 2);
	assert.equal(raw.workPackages.other.status, "succeeded");
});

test("chapter edit and three independent audits preserve data and citations", async () => {
	const inputs = [{ revisionId: "r", sectionId: "a", title: "A", content: "sample 15 [1]", blocks: [{}], citationRefs: [] }];
	const calls = [];
	const run = async (_, __, task) => {
		calls.push(task);
		return task.includes("只审查") ? { issues: ["wording"] } : { edits: [{ id: "a", before: "sample", after: "study" }] };
	};
	const raw = { sections: { a: {} }, evidence: {} };
	const reports = await editChapters({}, {}, raw, inputs, {}, run);
	const audit = await auditChapters({}, {}, raw, reports, {}, run);
	assert.equal(calls.length, 5);
	assert.equal(audit[0].checks.length, 3);
	assert.equal(applyEdits(inputs, [{ id: "a", before: "15 [1]", after: "14 [2]" }])[0].applied, false);
	assert.equal(inputs[0].content, "study 15 [1]");
});

test("large evidence and correction requests remain bounded without dropping excerpts", async () => {
	const text = "证据".repeat(80000);
	const raw = { evidence: [{ reviewId: "r", sourceLevel: "fulltext", paperId: "p", sourceExcerpt: text }] };
	const seen = { audit: "", correction: "" };
	const run = async (_, __, task, input) => {
		assert.ok(Buffer.byteLength(task + JSON.stringify(input)) < INPUT_BYTES - 4096);
		const audit = task.includes("只审查");
		for (const card of input.cards ?? []) seen[audit ? "audit" : "correction"] += card.sourceExcerpt;
		return audit ? { issues: ["核查"] } : { edits: [] };
	};
	const part = [{ citationRefs: [{ paperId: "p" }] }];
	const [report] = await auditChapters({}, { id: "r" }, raw, [{ part, body: () => [{ text: "短章节" }] }], {}, run);
	assert.ok(report.checks.length > 3);
	assert.equal(seen.audit, text);
	assert.equal(seen.correction, text);
});

test("batch audits rebuild section text between sequential corrections", async () => {
	const card = (id, paperId) => ({
		id, reviewId: "r", paperId, claim: "c", sourceExcerpt: "x".repeat(150000),
		sourceLocator: { page: 1 }, conditions: "", deprecated: false, needsReview: false, sourceLevel: "fulltext"
	});
	const raw = { evidence: { e1: card("e1", "p1"), e2: card("e2", "p2") } };
	const part = [{ sectionId: "s1", title: "章", content: "alpha beta gamma", citationRefs: [{ paperId: "p1" }, { paperId: "p2" }], blocks: [{ text: "alpha beta gamma" }] }];
	const entry = {
		chapter: "章", summary: "", changes: [], sessionId: "s", part,
		body: () => part.map(row => ({ id: row.sectionId, title: row.title, text: row.content, refs: row.citationRefs }))
	};
	const seen = [];
	const run = async (_, __, task, input) => {
		if (task.includes("只审查")) {
			const ids = (input.cards ?? []).map(row => row.id);
			if (ids.includes("e1")) return { issues: ["修正A"], sessionId: "a1" };
			if (ids.includes("e2")) return { issues: ["修正B"], sessionId: "a2" };
			return { issues: [], sessionId: "g" };
		}
		const issue = input.checks[0].issues[0];
		const text = input.sections[0].text;
		seen.push({ issue, text });
		if (issue === "修正A") return { edits: [{ id: "s1", before: "alpha beta", after: "alpha BETA" }], sessionId: "c1" };
		if (text.includes("alpha BETA gamma")) return { edits: [{ id: "s1", before: "BETA gamma", after: "BETA GAMMA" }], sessionId: "c2" };
		return { edits: [{ id: "s1", before: "beta gamma", after: "BETA GAMMA" }], sessionId: "c2" };
	};
	const [report] = await auditChapters({}, { id: "r" }, raw, [entry], { label: "" }, run);
	assert.deepEqual(seen.map(row => row.issue), ["修正A", "修正B"]);
	assert.match(seen[1].text, /alpha BETA gamma/);
	assert.equal(part[0].content, "alpha BETA GAMMA");
	assert.equal(report.corrections.length, 2);
	assert.ok(report.corrections.every(row => row.applied));
});

test("merged subtopics stay with the parent writer regardless of sibling position", () => {
	const sections = [
		{ id: "a" },
		{ id: "b", parentId: "a", writingMode: "merged_into_parent" },
		{ id: "c", parentId: "a" },
		{ id: "d", parentId: "a" },
		{ id: "e", parentId: "a", writingMode: "merged_into_parent" },
		{ id: "f", parentId: "d", writingMode: "merged_into_parent" }
	];
	const split = rows => buildFulltextWorkPackageSpecs({
		sections: rows, splitSections: true, config: { targetWordCount: 6000 }
	}).map(w => w.sectionIds);
	assert.deepEqual(split(sections), [["a", "b", "c", "e"], ["d", "f"]]);
	assert.deepEqual(split(sections.slice(0, 3)), [["a", "b", "c"]]);
});
