import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createReviewPaper,
	createReviewSection,
	createReviewTask,
	reviewMethods
} from "../lib/review/index.js";

function createHarness(workspacePath) {
	const core = {
		requireProject(projectId) {
			return { id: projectId, workspacePath };
		},
		async ensureProjectWorkspace(projectId) {
			return { id: projectId, path: workspacePath };
		}
	};
	const service = Object.assign({
		ctx: { ibmCore: core, logger: { warn() {} } },
		listBundles() { return []; }
	}, reviewMethods);
	service.reviewUseTestAdapters({
		worker: {
			async start({ run }) {
				return { sessionId: `sess-${run.id}`, done: new Promise(() => {}) };
			},
			async cancel() {}
		}
	});
	service._reviewAdapters = {
		...service.reviewAdapters(),
		reading: {
			async getMaterial(_projectId, _paperId, paper) {
				if (paper?.material?.status === "ready") return paper.material;
				return { status: "missing", sourceLevel: "abstract", materialHash: null };
			},
			async isReadingReportReady() { return false; }
		}
	};
	return service;
}

function linkPaper(raw, projectId, reviewId, paperId, selection = "included") {
	raw.paperLinks ??= {};
	raw.paperLinks[`${reviewId}:${paperId}`] = {
		id: `${reviewId}:${paperId}`,
		projectId,
		reviewId,
		paperId,
		selection
	};
}

function linkSectionPaper(raw, projectId, reviewId, sectionId, paperId) {
	raw.sectionPaperLinks ??= {};
	raw.sectionPaperLinks[`${sectionId}:${paperId}`] = {
		id: `${sectionId}:${paperId}`,
		projectId,
		reviewId,
		sectionId,
		paperId
	};
}

function markFulltextEvidence(raw, projectId, reviewId, sectionId, paper) {
	paper.material = {
		...(paper.material ?? {}),
		status: "ready",
		sourceLevel: "fulltext",
		materialHash: `hash-${paper.id}`
	};
	raw.evidence ??= {};
	const evId = `ev-${sectionId}-${paper.id}`;
	raw.evidence[evId] = {
		id: evId,
		projectId,
		reviewId,
		sectionId,
		paperId: paper.id,
		sourceLevel: "fulltext",
		sourceVersion: `hash-${paper.id}`,
		claim: "Key experimental finding",
		deprecated: false,
		needsReview: false
	};
}

test("reviewSaveSectionRevision enforces tiered citation gate (cluster_support allows verified abstract)", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ib-review-tier-"));
	try {
		const service = createHarness(dir);
		const projectId = "proj-tier";
		const review = createReviewTask(projectId, { title: "Tiered Gate Test", stage: "fulltext" });
		const sec = createReviewSection(review.id, projectId, { title: "Background", order: 1 });
		const pAbs = createReviewPaper(projectId, {
			reviewId: review.id,
			title: "Abstract-only trend paper",
			abstract: "Reports general scaling trend across catalysts."
		});
		const pFull = createReviewPaper(projectId, {
			reviewId: review.id,
			title: "Fulltext anchor paper",
			abstract: "Detailed mechanism study."
		});

		await service.reviewStore().mutate(projectId, raw => {
			raw.reviews[review.id] = review;
			raw.sections[sec.id] = sec;
			raw.papers[pAbs.id] = pAbs;
			raw.papers[pFull.id] = pFull;
			markFulltextEvidence(raw, projectId, review.id, sec.id, pFull);
			linkPaper(raw, projectId, review.id, pAbs.id, "included");
			linkPaper(raw, projectId, review.id, pFull.id, "priority");
			linkSectionPaper(raw, projectId, review.id, sec.id, pAbs.id);
			linkSectionPaper(raw, projectId, review.id, sec.id, pFull.id);
		});

		// anchor on abstract-only paper must fail for agent submissions
		await assert.rejects(
			() => service.reviewSaveSectionRevision({
				projectId,
				reviewId: review.id,
				sectionId: sec.id,
				authorType: "agent",
				content: `Detailed claim [@${pAbs.id}].`,
				citationRefs: [{ paperId: pAbs.id, role: "anchor" }]
			}),
			/全文|fulltext/i
		);

		// cluster_support on verified included abstract-only paper succeeds
		const rev = await service.reviewSaveSectionRevision({
			projectId,
			reviewId: review.id,
			sectionId: sec.id,
			authorType: "agent",
			content: `Broad trend [@${pAbs.id}] and core finding [@${pFull.id}].`,
			citationRefs: [
				{ paperId: pAbs.id, role: "cluster_support" },
				{ paperId: pFull.id, role: "anchor" }
			]
		});
		assert.ok(rev.revisionId);
		assert.equal(rev.revisionRow?.coverageLedger?.citedTotal, 2);
		assert.equal(rev.revisionRow?.coverageLedger?.citedByRole?.cluster_support, 1);
		assert.equal(rev.revisionRow?.coverageLedger?.citedByRole?.anchor, 1);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("reviewIntegrate preserves tree preorder, rewrites inline [@paperId], and exports companion reports", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ib-review-redesign-"));
	try {
		const service = createHarness(dir);
		const projectId = "proj-redesign";
		const review = createReviewTask(projectId, { title: "Integration Redesign Test", stage: "fulltext" });
		const ch1 = createReviewSection(review.id, projectId, { title: "Chapter 1", order: 1 });
		const ch1a = createReviewSection(review.id, projectId, { title: "Section 1.1", parentId: ch1.id, order: 1 });
		const ch2 = createReviewSection(review.id, projectId, { title: "Chapter 2", order: 2 });

		const p1 = createReviewPaper(projectId, { reviewId: review.id, title: "Paper Alpha", abstract: "Alpha summary" });
		const p2 = createReviewPaper(projectId, { reviewId: review.id, title: "Paper Beta", abstract: "Beta summary" });
		const p3 = createReviewPaper(projectId, { reviewId: review.id, title: "Paper Gamma", abstract: "Gamma summary" });

		await service.reviewStore().mutate(projectId, raw => {
			raw.reviews[review.id] = review;
			raw.sections[ch1.id] = ch1;
			raw.sections[ch1a.id] = ch1a;
			raw.sections[ch2.id] = ch2;
			raw.papers[p1.id] = p1;
			raw.papers[p2.id] = p2;
			raw.papers[p3.id] = p3;
			markFulltextEvidence(raw, projectId, review.id, ch1a.id, p1);
			linkPaper(raw, projectId, review.id, p1.id, "priority");
			linkPaper(raw, projectId, review.id, p2.id, "included");
			linkPaper(raw, projectId, review.id, p3.id, "included");
			for (const [sid, pid] of [[ch1a.id, p1.id], [ch1a.id, p2.id], [ch2.id, p1.id], [ch2.id, p2.id], [ch2.id, p3.id]]) {
				linkSectionPaper(raw, projectId, review.id, sid, pid);
			}
		});

		const sec1Body = [
			`Alpha leads the field [@${p1.id}], supported by Beta [@${p2.id}].`,
			"",
			"| System | Metric |",
			"| --- | --- |",
			"| Alpha | 95% |",
			"",
			"```figure-slot",
			"id: fig-overview",
			"kind: original_schematic",
			"title: Field taxonomy",
			"designNotes: Show three generations",
			`caption: Figure X. Taxonomy derived from [@${p1.id}].`,
			"```"
		].join("\n");
		await service.reviewSaveSectionRevision({
			projectId,
			reviewId: review.id,
			sectionId: ch1a.id,
			authorType: "human",
			content: sec1Body,
			citationRefs: [
				{ paperId: p1.id, role: "anchor" },
				{ paperId: p2.id, role: "cluster_support" }
			]
		});
		await service.reviewSaveSectionRevision({
			projectId,
			reviewId: review.id,
			sectionId: ch2.id,
			authorType: "human",
			content: `Beta precedes Alpha here [@${p2.id}; @${p1.id}].`,
			citationRefs: [
				{ paperId: p2.id, role: "cluster_support" },
				{ paperId: p1.id, role: "anchor" }
			]
		});

		const integrated = await service.reviewIntegrate({ projectId, reviewId: review.id, mode: "deterministic" });
		assert.equal(integrated.editorialMode, "deterministic");
		assert.ok(integrated.coverageSummary);
		assert.ok(integrated.figureProductionList);
		assert.equal(integrated.figureProductionList.totalCount, 1);

		const text = integrated.revisionRow.blocks.map(b => b.text).join("\n");
		assert.match(text, /\[1\]/);
		assert.match(text, /\[2\]/);
		assert.doesNotMatch(text, new RegExp(`\\[@${p1.id}\\]`));
		assert.match(text, /Figure 1\./);
		assert.ok(integrated.suggestions.some(s => s.kind === "papers_unaccounted"));

		const exported = await service.reviewExport({
			projectId,
			reviewId: review.id,
			revisionId: integrated.revisionId,
			formats: ["markdown", "docx"]
		});
		assert.ok(Array.isArray(exported.companionFiles));
		assert.ok(exported.companionFiles.some(f => f.kind === "coverage-ledger" && f.filePath.endsWith("coverage-ledger.md")));
		assert.ok(exported.companionFiles.some(f => f.kind === "figure-production-list" && f.filePath.endsWith("figure-production-list.md")));
		for (const file of exported.companionFiles) assert.ok(existsSync(file.filePath));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
