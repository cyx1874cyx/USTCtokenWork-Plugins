import test from "node:test";
import assert from "node:assert/strict";
import { parsePaperBlocks } from "../client/src/review/review-paper-parse.js";

test("parsePaperBlocks parses GFM tables and figure-slot fenced blocks", () => {
	const md = [
		"## Comparison",
		"",
		"| System | TOF (s-1) | Stability (h) |",
		"| :--- | :---: | ---: |",
		"| Cat-A | 12.4 | 100 |",
		"| Cat-B | 8.1 | 60 |",
		"",
		"```figure-slot",
		"id: fig-overview",
		"kind: adapted_original",
		"title: Representative morphologies",
		"sourcePaperId: paper-1",
		"sourceFigure: Fig. 3b",
		"copyrightNote: CC BY 4.0",
		"panels:",
		"  - (a) TEM overview",
		"  - (b) HAADF-STEM",
		"designNotes: Match scale bars",
		"caption: Figure 1. Morphologies adapted from paper-1.",
		"```"
	].join("\n");

	const blocks = parsePaperBlocks(md);
	assert.equal(blocks.length, 3);
	assert.equal(blocks[0].type, "heading");
	assert.equal(blocks[1].type, "table");
	assert.deepEqual(blocks[1].header, ["System", "TOF (s-1)", "Stability (h)"]);
	assert.equal(blocks[1].rows.length, 2);
	assert.deepEqual(blocks[1].rows[0], ["Cat-A", "12.4", "100"]);
	assert.equal(blocks[2].type, "figure-slot");
	assert.equal(blocks[2].slot.id, "fig-overview");
	assert.equal(blocks[2].slot.kind, "adapted_original");
	assert.equal(blocks[2].slot.sourcePaperId, "paper-1");
	assert.deepEqual(blocks[2].slot.panels, ["(a) TEM overview", "(b) HAADF-STEM"]);
	assert.equal(blocks[2].slot.caption, "Figure 1. Morphologies adapted from paper-1.");
});
