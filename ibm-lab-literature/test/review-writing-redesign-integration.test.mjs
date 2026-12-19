import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createReviewFixtures } from "./review-helpers.mjs";

test("reviewSaveSectionRevision enforces tiered citation gate (cluster_support allows verified abstract)", async () => {
	const { service, cleanup } = await createReviewFixtures();
	try {
		const { reviewId } = await service.reviewCreate({ title: "Tiered Gate Test" });
		const { sectionId } = await service.reviewOutlineUpsert({
			reviewId,
			title: "Background",
			summary: "Background synthesis"
		});
		const pAbs = await service.reviewPaperAdd({
			reviewId,
			title: "Abstract-only trend paper",
			abstract: "Reports general scaling trend across catalysts.",
			selection: "included"
		});
		const pFull = await service.reviewPaperAdd({
			reviewId,
			title: "Fulltext anchor paper",
			abstract: "Detailed mechanism study.",
			selection: "priority"
		});
		await service.reviewLinkPaperToSection({ reviewId, sectionId, paperId: pAbs.paperId });
		await service.reviewLinkPaperToSection({ reviewId, sectionId, paperId: pFull.paperId });
		await service.reviewRecordRead({
			reviewId,
			paperId: pFull.paperId,
			level: "fulltext",
			contentHash: "hash-full"
		});

		// anchor on abstract-only paper must fail
		await assert.rejects(
			() => service.reviewSaveSectionRevision({
				reviewId,
				sectionId,
				content: "Detailed claim [@" + pAbs.paperId + "].",
				citations: [{ paperId: pAbs.paperId, role: "anchor" }]
			}),
			/fulltext|全文/i
		);

		// cluster_support on verified included abstract-only paper succeeds
		const rev = await service.reviewSaveSectionRevision({
			reviewId,
			sectionId,
			content: "Broad trend [@" + pAbs.paperId + "] and core finding [@" + pFull.paperId + "].",
			citations: [
				{ paperId: pAbs.paperId, role: "cluster_support" },
				{ paperId: pFull.paperId, role: "anchor" }
			]
		});
		assert.ok(rev.revisionId);
		assert.equal(rev.coverageLedger?.citedTotal, 2);
		assert.equal(rev.coverageLedger?.citedByRole?.cluster_support, 1);
		assert.equal(rev.coverageLedger?.citedByRole?.anchor, 1);
	} finally {
		await cleanup();
	}
});

test("reviewIntegrate preserves tree preorder, rewrites inline [@paperId], and exports companion reports", async () => {
	const { service, cleanup } = await createReviewFixtures();
	try {
		const { reviewId } = await service.reviewCreate({ title: "Integration Redesign Test" });
		const ch1 = await service.reviewOutlineUpsert({ reviewId, title: "Chapter 1", order: 1 });
		const ch1a = await service.reviewOutlineUpsert({ reviewId, parentId: ch1.sectionId, title: "Section 1.1", order: 1 });
		const ch2 = await service.reviewOutlineUpsert({ reviewId, title: "Chapter 2", order: 2 });

		const p1 = await service.reviewPaperAdd({ reviewId, title: "Paper Alpha", abstract: "Alpha summary", selection: "priority" });
		const p2 = await service.reviewPaperAdd({ reviewId, title: "Paper Beta", abstract: "Beta summary", selection: "included" });
		const p3 = await service.reviewPaperAdd({ reviewId, title: "Paper Gamma", abstract: "Gamma summary", selection: "included" });

		for (const sid of [ch1a.sectionId, ch2.sectionId]) {
			await service.reviewLinkPaperToSection({ reviewId, sectionId: sid, paperId: p1.paperId });
			await service.reviewLinkPaperToSection({ reviewId, sectionId: sid, paperId: p2.paperId });
		}
		await service.reviewLinkPaperToSection({ reviewId, sectionId: ch2.sectionId, paperId: p3.paperId });
		await service.reviewRecordRead({ reviewId, paperId: p1.paperId, level: "fulltext", contentHash: "h1" });

		const sec1Body = [
			"Alpha leads the field [@" + p1.paperId + "], supported by Beta [@" + p2.paperId + "].",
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
			"caption: Figure X. Taxonomy derived from [@" + p1.paperId + "].",
			"```"
		].join("\n");
		await service.reviewSaveSectionRevision({
			reviewId,
			sectionId: ch1a.sectionId,
			content: sec1Body,
			citations: [
				{ paperId: p1.paperId, role: "anchor" },
				{ paperId: p2.paperId, role: "cluster_support" }
			]
		});
		await service.reviewSaveSectionRevision({
			reviewId,
			sectionId: ch2.sectionId,
			content: "Beta precedes Alpha here [@" + p2.paperId + "; @" + p1.paperId + "].",
			citations: [
				{ paperId: p2.paperId, role: "cluster_support" },
				{ paperId: p1.paperId, role: "anchor" }
			]
		});

		const integrated = await service.reviewIntegrate({ reviewId, mode: "deterministic" });
		assert.equal(integrated.editorialMode, "deterministic");
		assert.ok(integrated.coverageSummary);
		assert.ok(integrated.figureProductionList);
		assert.equal(integrated.figureProductionList.totalCount, 1);

		const text = integrated.blocks.map(b => b.text).join("\n");
		assert.match(text, /\[1\]/);
		assert.match(text, /\[2\]/);
		assert.doesNotMatch(text, new RegExp(`\\[@${p1.paperId}\\]`));
		assert.match(text, /Figure 1\./);
		assert.ok(integrated.suggestions.some(s => s.code === "papers_unaccounted"));

		const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "review-export-"));
		try {
			const exported = await service.reviewExport({ reviewId, format: "md", outputDir: outDir });
			assert.ok(Array.isArray(exported.companionFiles));
			assert.ok(exported.companionFiles.some(f => f.endsWith("coverage-ledger.md")));
			assert.ok(exported.companionFiles.some(f => f.endsWith("figure-production-list.md")));
			for (const file of exported.companionFiles) assert.ok(fs.existsSync(file));
		} finally {
			fs.rmSync(outDir, { recursive: true, force: true });
		}
	} finally {
		await cleanup();
	}
});
