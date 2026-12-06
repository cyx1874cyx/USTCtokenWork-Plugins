import assert from "node:assert/strict";
import { test } from "node:test";
import { CHAPTER_STAGES, buildChapterProgress } from "../client/src/review/chapter-progress.js";

function wp(id, sectionId, status, extra = {}) {
	return { id, sectionIds: [sectionId], status, title: id, deleted: false, updatedAt: "2026-12-06T01:00:00.000Z", ...extra };
}

test("buildChapterProgress projects five stages, per-chapter stats and global summary", () => {
	const now = Date.parse("2026-12-06T02:00:00.000Z");
	const chapters = [
		{ id: "s1", title: "方法", children: [{ id: "s1-1", title: "样本" }] },
		{ id: "s2", title: "结果" },
		{ id: "s3", title: "讨论" },
		{ id: "s4", title: "结论" },
		{ id: "s5", title: "引言" }
	];
	const workPackages = [
		wp("w1", "s1", "running", { lastProgressAt: "2026-12-06T01:59:00.000Z" }),
		wp("w3", "s3", "waiting_material"),
		wp("w4", "s4", "failed"),
		wp("w5", "s5", "ready")
	];
	const revisions = new Map([
		["s1", null],
		["s2", { sectionId: "s2", stale: true, blocks: [{ citationRefs: [{ paperId: "p2" }] }], citationRefs: [] }]
	]);
	const progress = buildChapterProgress({
		chapters,
		workPackages,
		revisions,
		bodies: { s1: "样本与方法进展", s2: "结果稳定" },
		papers: [
			{ paperId: "p1", sectionIds: ["s1-1"], material: { status: "ready" } },
			{ paperId: "p2", sectionIds: ["s2"], material: { status: "missing" } }
		],
		download: { items: [{ paperId: "p3", sectionIds: ["s3"] }] },
		now
	});
	const byId = new Map(progress.rows.map((row) => [row.id, row]));
	assert.equal(CHAPTER_STAGES.length, 5);
	assert.equal(byId.get("s1").stage.key, "drafting");
	assert.equal(byId.get("s1").readCount, 1);
	assert.deepEqual(byId.get("s1").sectionIds, ["s1", "s1-1"]);
	assert.equal(byId.get("s1").wordCount, 7);
	assert.equal(byId.get("s1").citationCount, 0);
	assert.equal(byId.get("s2").stage.key, "submitted");
	assert.equal(byId.get("s2").stage.stale, true);
	assert.equal(byId.get("s2").citationCount, 1);
	assert.equal(byId.get("s3").stage.key, "reading");
	assert.equal(byId.get("s3").waitingCount, 1);
	assert.equal(byId.get("s4").stage.key, "search");
	assert.equal(byId.get("s4").retryable, true);
	assert.equal(byId.get("s5").stage.key, "search");
	assert.equal(progress.summary.stageCounts.search, 2);
	assert.equal(progress.summary.stageCounts.drafting, 1);
	assert.equal(progress.summary.submittedCount, 1);
	assert.equal(progress.summary.concurrency, 1);
	assert.equal(progress.summary.retryableCount, 1);
	assert.equal(progress.summary.readPaperCount, 1);
	assert.equal(progress.summary.wordCount, 11);
	assert.equal(progress.summary.citationCount, 1);
	assert.equal(progress.summary.percent, 44);
});

test("buildChapterProgress flags stalled running packages after the threshold", () => {
	const now = Date.parse("2026-12-06T03:00:00.000Z");
	const workPackages = [wp("w1", "s1", "running", { lastProgressAt: "2026-12-06T02:40:00.000Z" })];
	const progress = buildChapterProgress({
		chapters: [{ id: "s1", title: "方法" }],
		workPackages,
		revisions: new Map(),
		bodies: {},
		papers: [],
		now,
		stallAfterMs: 5 * 60 * 1000
	});
	assert.equal(progress.rows[0].stalled, true);
	assert.equal(progress.summary.stalledWorkPackageCount, 1);
	assert.equal(progress.summary.percent, 35);
});

test("buildChapterProgress handles empty outlines", () => {
	const progress = buildChapterProgress({});
	assert.deepEqual(progress.rows, []);
	assert.equal(progress.summary.percent, 0);
	assert.equal(progress.summary.chapterCount, 0);
});
