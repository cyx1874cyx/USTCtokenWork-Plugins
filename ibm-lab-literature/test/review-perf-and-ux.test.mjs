import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReviewStore } from "../lib/review/store.js";
import { DIRECTION_STALL_MS as BACKEND_STALL_MS } from "../lib/review/direction-progress.js";
import { DIRECTION_STALL_MS as FRONTEND_STALL_MS, directionProgressView } from "../client/src/review/review-direction-progress-model.js";
import { downloadListRows } from "../lib/review/materials.js";
import { toWosQuery } from "../lib/search-tasks-core.js";
import { RealReadingAdapter } from "../lib/review/reading-adapter.js";
import { normalizeV2EvidenceMarkers, verifyV2Text } from "../lib/review/compose-v2.js";
import { mkdir } from "node:fs/promises";

test("ReviewStore caches parsed snapshot by mtime+size, writes compact JSON, and invalidates on error", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-review-store-cache-"));
	try {
		const core = { ensureProjectWorkspace: async () => ({ path: dir }) };
		const store = new ReviewStore(core);
		await store.mutate("p1", disk => {
			disk.reviews.r1 = { id: "r1", projectId: "p1", title: "Cache Test" };
		});
		const rawText = await readFile(join(dir, "review-store.json"), "utf8");
		assert.ok(!rawText.includes("\n  "), "expected compact JSON without pretty-print indentation");

		const snap1 = await store.snapshot("p1");
		const snap2 = await store.snapshot("p1");
		assert.equal(snap1, snap2, "repeated snapshots without disk changes should hit in-memory cache");
		assert.equal(snap1.reviews.r1.title, "Cache Test");

		// Snapshot isolation: subsequent mutate must NOT mutate previously acquired snapshot references
		await store.mutate("p1", disk => {
			disk.reviews.r1.restartVersion = 2;
		});
		assert.equal(snap1.reviews.r1.restartVersion, undefined, "prior snapshot must remain isolated from later mutations");
		const snapAfterMutate = await store.snapshot("p1");
		assert.equal(snapAfterMutate.reviews.r1.restartVersion, 2);

		// Failed mutation must not pollute cache
		await assert.rejects(
			store.mutate("p1", disk => {
				disk.reviews.r1.title = "Corrupted";
				throw new Error("boom");
			}),
			/boom/
		);
		const snap3 = await store.snapshot("p1");
		assert.equal(snap3.reviews.r1.title, "Cache Test");

		// External disk modification invalidates cache
		const external = JSON.parse(rawText);
		external.reviews.r1.title = "External Update";
		await writeFile(join(dir, "review-store.json"), JSON.stringify(external) + "   ", "utf8");
		const snap4 = await store.snapshot("p1");
		assert.equal(snap4.reviews.r1.title, "External Update");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("DIRECTION_STALL_MS stays aligned at 240s across backend and frontend", () => {
	assert.equal(BACKEND_STALL_MS, 240_000);
	assert.equal(FRONTEND_STALL_MS, 240_000);
	const now = Date.parse("2026-12-26T12:00:00.000Z");
	const wp2MinAgo = { status: "running", progress: { stage: "searching", updatedAt: "2026-12-26T11:58:00.000Z" } };
	assert.equal(directionProgressView(wp2MinAgo, { now }).stalled, false);
	const wp5MinAgo = { status: "running", progress: { stage: "searching", updatedAt: "2026-12-26T11:55:00.000Z" } };
	assert.equal(directionProgressView(wp5MinAgo, { now }).stalled, true);
});

test("downloadListRows indexes paperLinks and sectionPaperLinks in O(N) while preserving sort and sections", () => {
	const raw = {
		reviews: { r1: { id: "r1", projectId: "p1", stage: "fulltext" } },
		sections: { s1: { id: "s1", reviewId: "r1", title: "Sec 1" }, s2: { id: "s2", reviewId: "r1", title: "Sec 2" } },
		searchLinks: { sl1: { id: "sl1", purpose: "机制检索" } },
		papers: {
			pA: { id: "pA", reviewId: "r1", title: "Paper A", doi: "10.1/a", createdAt: "2026-01-02T00:00:00Z", material: { status: "missing" } },
			pB: { id: "pB", reviewId: "r1", title: "Paper B", doi: "10.1/b", createdAt: "2026-01-01T00:00:00Z", material: { status: "missing" } },
			pC: { id: "pC", reviewId: "r1", title: "Paper C", doi: "10.1/c", createdAt: "2026-01-03T00:00:00Z", material: { status: "ready" } }
		},
		paperLinks: {
			plA: { id: "plA", reviewId: "r1", paperId: "pA", selection: "priority", priority: 10, searchLinkIds: ["sl1"] },
			plB: { id: "plB", reviewId: "r1", paperId: "pB", selection: "included", priority: 5 },
			plC: { id: "plC", reviewId: "r1", paperId: "pC", selection: "included", priority: 1 }
		},
		sectionPaperLinks: {
			sp1: { id: "sp1", reviewId: "r1", sectionId: "s1", paperId: "pA" },
			sp2: { id: "sp2", reviewId: "r1", sectionId: "s2", paperId: "pA" }
		}
	};
	const rows = downloadListRows(raw, "r1");
	assert.equal(rows.length, 2);
	assert.equal(rows[0].paperId, "pA");
	assert.deepEqual(rows[0].sectionIds, ["s1", "s2"]);
	assert.equal(rows[0].purpose, "机制检索");
	assert.equal(rows[1].paperId, "pB");
});

test("toWosQuery preserves parenthesized structured WoS queries and pushes down timeRange only for WoS", () => {
	assert.equal(
		toWosQuery("(TS=(microneedle)) AND PY=(2020-2026)"),
		"(TS=(microneedle)) AND PY=(2020-2026)"
	);
	assert.equal(
		toWosQuery("TS=(microneedle)", { from: 2020, to: 2026 }),
		"(TS=(microneedle)) AND PY=(2020-2026)"
	);
	assert.equal(
		toWosQuery("(TS=(thrombus) OR TI=(clot)) AND PY=(2016-2026)", { from: 2020, to: 2026 }),
		"(TS=(thrombus) OR TI=(clot)) AND PY=(2016-2026)"
	);
	assert.equal(toWosQuery("stroke thrombus impedance"), 'TS=("stroke" AND "thrombus" AND "impedance")');
});

test("RealReadingAdapter hits sharedCard before PDF conversion and persists converted markdown for getMaterial", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-reading-cache-"));
	try {
		const digestA = "a".repeat(64);
		const digestB = "b".repeat(64);
		const pdfA = join(dir, "a.pdf");
		const pdfB = join(dir, "b.pdf");
		await writeFile(pdfA, "%PDF-1.4 A");
		await writeFile(pdfB, "%PDF-1.4 B");
		await mkdir(join(dir, "review-reading-cards", "v1"), { recursive: true });
		await writeFile(join(dir, "review-reading-cards", "v1", `${digestA}.json`), JSON.stringify({
			digest: digestA,
			textHash: "c".repeat(64),
			hasSi: false,
			rows: [{ claim: "缓存结论", sourceExcerpt: "Cached verbatim sentence.", conditions: "n=50", sourceLocator: {}, relation: "supports", questionId: null }]
		}));
		let convertCalls = 0;
		const ctx = {
			ibmCore: { requireProject: () => ({ workspacePath: dir }) },
			ibmRuntime: {
				python: () => "python",
				convert: async () => {
					convertCalls += 1;
					return { available: true, text: "Converted fulltext paragraph with 95% accuracy in n=120 patients." };
				}
			}
		};
		const bundles = {
			bA: { id: "bA", projectId: "p1", pdfPath: pdfA, pdfSha256: digestA },
			bB: { id: "bB", projectId: "p1", pdfPath: pdfB, pdfSha256: digestB }
		};
		const lab = { config: {}, getBundle: id => bundles[id] };
		const adapter = new RealReadingAdapter(ctx, lab);
		adapter.extractChunk = async () => [{
			claim: "新转换全文结论（95% 准确率）",
			sourceExcerpt: "Converted fulltext paragraph with 95% accuracy in n=120 patients.",
			conditions: "n=120",
			sourceLocator: {},
			relation: "supports",
			questionId: null
		}];

		// 1. Cached card short-circuits PDF conversion
		const rowsA = await adapter.extractEvidence("p1", {
			paper: { id: "paperA", title: "Paper A" },
			sectionId: null,
			questions: [],
			sourceLevel: "fulltext",
			material: { bundleId: "bA", pdfPath: pdfA, materialHash: digestA }
		});
		assert.equal(convertCalls, 0, "cached general card should bypass runtime.convert");
		assert.equal(rowsA.length, 1);
		assert.equal(rowsA[0].claim, "缓存结论");

		// 2. Uncached PDF converts once, persists markdown cache, and getMaterial resolves mdPath
		const rowsB = await adapter.extractEvidence("p1", {
			paper: { id: "paperB", title: "Paper B" },
			sectionId: null,
			questions: [],
			sourceLevel: "fulltext",
			material: { bundleId: "bB", pdfPath: pdfB, materialHash: digestB }
		});
		assert.equal(convertCalls, 1);
		assert.equal(rowsB.length, 1);
		const matB = await adapter.getMaterial("p1", "paperB", { bundleId: "bB" });
		assert.ok(matB.mdPath && matB.mdPath.endsWith(`${digestB}.md`), `expected cached mdPath, got ${matB.mdPath}`);
		const savedMd = await readFile(matB.mdPath, "utf8");
		assert.match(savedMd, /95% accuracy/);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("normalizeV2EvidenceMarkers expands grouped/range/fullwidth E-citations while preserving bare numeric rejection", () => {
	assert.equal(normalizeV2EvidenceMarkers("多项研究证实[E1, E2; E3]与[E8, 9]一致。"), "多项研究证实[E1][E2][E3]与[E8][E9]一致。");
	assert.equal(normalizeV2EvidenceMarkers("连续范围[E4-E6]与【E7】以及[E10–11]。"), "连续范围[E4][E5][E6]与[E7]以及[E10][E11]。");
	// Oversized and unsafe-integer ranges are left untouched so verifyV2Text rejects them
	assert.equal(normalizeV2EvidenceMarkers("过大范围[E1-E30]。"), "过大范围[E1-E30]。");
	assert.equal(normalizeV2EvidenceMarkers("非安全整数[E9007199254740992-E9007199254740992]。"), "非安全整数[E9007199254740992-E9007199254740992]。");
	// Bare numeric citations remain untouched so verifyV2Text rejects them
	assert.equal(normalizeV2EvidenceMarkers("旧编号[1, 2]与[3]。"), "旧编号[1, 2]与[3]。");

	const allowed = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
	const normalized = normalizeV2EvidenceMarkers("综合结论[E1, E2; 3]与[E4-E6]以及【E7】。");
	assert.doesNotThrow(() => verifyV2Text(normalized, allowed));
	assert.throws(() => verifyV2Text(normalizeV2EvidenceMarkers("旧编号[1, 2]。"), allowed), /逐条 \[E数字\]/);
	assert.throws(() => verifyV2Text(normalizeV2EvidenceMarkers("过大范围[E1-E30]。"), allowed), /逐条 \[E数字\]/);
});
