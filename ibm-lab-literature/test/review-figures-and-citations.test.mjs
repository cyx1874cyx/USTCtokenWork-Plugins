import test from "node:test";
import assert from "node:assert/strict";
import {
	extractInlinePaperIds,
	hasInlinePaperAnchors,
	hasInlineNumericCitations,
	formatCitationNumbers,
	rewriteBodyCitations,
	buildCoverageLedger,
	aggregateCoverageLedgers,
	extractBodyMetrics
} from "../lib/review/citations.js";
import {
	extractFigureSlots,
	stripFigureSlotBlocks,
	countMarkdownTables,
	renumberFiguresAndTables,
	buildFigureProductionList,
	renderFigureProductionMarkdown,
	renderCoverageLedgerMarkdown
} from "../lib/review/figures.js";

test("extractInlinePaperIds and rewriteBodyCitations preserve first-appearance order and skip code fences", () => {
	const md = [
		"Intro claims [@p2; @p1] and cluster [@p3, @p4; @p5].",
		"```js",
		"const ignored = '[@p99]';",
		"```",
		"```figure-slot",
		"id: fig-a",
		"kind: original_schematic",
		"title: Mechanism overview",
		"designNotes: Draw catalyst cycle",
		"caption: Figure X. Overview adapted from [@p2; @p6].",
		"```",
		"Repeated [@p1] and unknown [@px]."
	].join("\n");

	assert.equal(hasInlinePaperAnchors(md), true);
	assert.equal(hasInlineNumericCitations(md), false);
	assert.deepEqual(extractInlinePaperIds(md), ["p2", "p1", "p3", "p4", "p5", "p6", "px"]);

	const map = new Map([["p2", 1], ["p1", 2], ["p3", 3], ["p4", 4], ["p5", 5], ["p6", 6]]);
	const rewritten = rewriteBodyCitations(md, { paperToGlobalNumber: map });
	assert.match(rewritten, /Intro claims \[1,2\] and cluster \[3-5\]\./);
	assert.match(rewritten, /const ignored = '\[@p99\]';/);
	assert.match(rewritten, /caption: Figure X\. Overview adapted from \[1,6\]\./);
	assert.match(rewritten, /Repeated \[2\] and unknown \[@px\]\./);
	assert.equal(hasInlineNumericCitations(rewritten), true);
});

test("formatCitationNumbers collapses runs of 3+ into ranges", () => {
	assert.equal(formatCitationNumbers([1, 2, 3, 5, 7, 8]), "[1-3,5,7,8]");
	assert.equal(formatCitationNumbers([4, 2, 4, 3]), "[2-4]");
	assert.equal(formatCitationNumbers([]), "");
});

test("buildCoverageLedger and aggregateCoverageLedgers track roles, condensation, and unaccounted papers", () => {
	const l1 = buildCoverageLedger({
		poolPaperIds: ["p1", "p2", "p3", "p4"],
		citationRefs: [
			{ paperId: "p1", role: "anchor" },
			{ paperId: "p2", role: "comparative" },
			{ paperId: "p2", role: "cluster_support" }, // higher rank comparative wins
			{ paperId: "p3", role: "cluster_support" }
		],
		condensationNotes: [
			{ paperId: "p4", category: "redundant_metric", reason: "Superseded by p1" }
		]
	});
	assert.equal(l1.poolTotal, 4);
	assert.equal(l1.citedTotal, 3);
	assert.deepEqual(l1.citedByRole, { anchor: 1, comparative: 1, cluster_support: 1 });
	assert.equal(l1.condensedOutCount, 1);
	assert.deepEqual(l1.unaccountedPaperIds, []);
	assert.equal(l1.coverageRate, 0.75);

	const l2 = buildCoverageLedger({
		poolPaperIds: ["p5", "p6"],
		citationRefs: [{ paperId: "p5", role: "anchor" }]
	});
	assert.deepEqual(l2.unaccountedPaperIds, ["p6"]);

	const agg = aggregateCoverageLedgers([
		{ sectionId: "s1", title: "Sec 1", ledger: l1 },
		{ sectionId: "s2", title: "Sec 2", ledger: l2 }
	]);
	assert.equal(agg.poolTotal, 6);
	assert.equal(agg.citedTotal, 4);
	assert.equal(agg.condensedOutCount, 1);
	assert.equal(agg.unaccountedCount, 1);
	const md = renderCoverageLedgerMarkdown(agg, "Demo Review");
	assert.match(md, /Demo Review/);
	assert.match(md, /Sec 1/);
	assert.match(md, /p6/);
});

test("extractBodyMetrics detects fragmented vs prose sections", () => {
	const fragmented = "## A\n- item 1\n- item 2\n## B\n- item 3\n";
	const metrics = extractBodyMetrics(fragmented);
	assert.equal(metrics.headingCount, 2);
	assert.ok(metrics.listRatio > 0.5);
	assert.ok(metrics.avgWordsPerSubsection < 30);
});

test("extractFigureSlots validates adapted_original and original_schematic blocks", () => {
	const md = [
		"As shown in Figure {fig-mech}.",
		"```figure-slot",
		"id: fig-mech",
		"kind: adapted_original",
		"title: In situ XAS comparison",
		"panels:",
		"  - label: (a)",
		"    sourcePaperId: p1",
		"    sourceFigure: Fig. 2a",
		"    content: XANES shift",
		"caption: Figure X. Adapted from [@p1] Fig. 2a.",
		"```",
		"",
		"| Catalyst | Activity |",
		"| --- | --- |",
		"| A | 10 |"
	].join("\n");

	const { slots, errors } = extractFigureSlots(md, { sectionId: "s1", validPaperIds: new Set(["p1"]) });
	assert.equal(errors.length, 0);
	assert.equal(slots.length, 1);
	assert.equal(slots[0].kind, "adapted_original");
	assert.equal(countMarkdownTables(md), 1);
	assert.equal(stripFigureSlotBlocks(md).includes("figure-slot"), false);

	const bad = extractFigureSlots(md, { sectionId: "s1", validPaperIds: new Set(["p9"]) });
	assert.ok(bad.errors.some(e => e.code === "UNKNOWN_SOURCE_PAPER"));

	const renumbered = renumberFiguresAndTables([{ sectionId: "s1", title: "Sec 1", content: md }]);
	assert.equal(renumbered.figureCount, 1);
	assert.equal(renumbered.tableCount, 1);
	assert.match(renumbered.sections[0].content, /As shown in Figure 1\./);
	assert.match(renumbered.sections[0].content, /caption: Figure 1\. Adapted from \[@p1\] Fig\. 2a\./);

	const list = buildFigureProductionList(
		renumbered.figureSlots,
		{ p1: { title: "XAS Study", year: 2024, journal: "Nature", doi: "10.1000/x" } },
		new Map([["p1", 1]])
	);
	const report = renderFigureProductionMarkdown(list, "Demo Review");
	assert.match(report, /Figure 1/);
	assert.match(report, /In situ XAS comparison/);
});

test("document coverage counts each shared paper once and retains local diagnostics", () => {
	const poolPaperIds = ["p", "q"];
	const entries = [
		{ sectionId:"a", ledger:buildCoverageLedger({poolPaperIds, citationRefs:[{paperId:"p",role:"comparative"}]}) },
		{ sectionId:"b", ledger:buildCoverageLedger({poolPaperIds, citationRefs:[{paperId:"p"},{paperId:"q"}]}) }
	];
	const total = aggregateCoverageLedgers(entries);
	assert.equal(total.poolTotal,2);
	assert.equal(total.citedTotal,2);
	assert.equal(total.coverageRate,1);
	assert.equal(total.unaccountedCount,0);
	assert.deepEqual(total.citedByRole,{anchor:2,comparative:0,cluster_support:0});
	assert.deepEqual(total.sections[0].ledger.unaccountedPaperIds,["q"]);
});
