import test from "node:test";
import assert from "node:assert/strict";
import { coveragePlan, evaluateCoverage } from "../lib/review/editorial-coverage.js";
import { rewriteBodyCitations } from "../lib/review/citations.js";
import { renumberFiguresAndTables } from "../lib/review/figures.js";

test("full text gate counts distinct eligible papers, records losses and accepts explained exclusions", () => {
	const inputs = [{ sectionId: "s", citationRefs: [{ paperId: "a" }, { paperId: "lost" }] }];
	const raw = {
		sections: {},
		paperLinks: [{ reviewId: "r", paperId: "x", selection: "excluded" }, { reviewId: "r", paperId: "b", selection: "priority" }],
		sectionPaperLinks: [{ reviewId: "r", paperId: "b", sectionId: "s" }]
	};
	const plan = coveragePlan(raw, "r", ["a", "b", "b", "x"].map(paperId => ({ paperId })), inputs, [{ part: inputs }]);
	assert.deepEqual([...plan.assignments[0]], ["a", "b"]);
	const gate = evaluateCoverage(plan, new Set(["a", "x"]), new Map());
	assert.deepEqual(gate.dropped, ["lost"]);
	assert.deepEqual(gate.missing, ["b", "lost"]);
	assert.equal(gate.read.total, 2);
	assert.equal(gate.priority.passed, false);
	assert.equal(gate.issues.length, 3);
	assert.deepEqual(evaluateCoverage(plan, new Set(["a", "b"]), new Map([["lost", "撤稿"]])).issues, []);
});

test("rewriteBodyCitations and renumberFiguresAndTables maintain clean numeric ordering", () => {
	const rewritten = rewriteBodyCitations("研究结果见 [@p2; @p1]。", { paperToGlobalNumber: new Map([["p1", 1], ["p2", 2]]) });
	assert.match(rewritten, /\[1,2\]|\[1, 2\]|\[1–2\]/);
	const numbered = renumberFiguresAndTables([{
		sectionId: "s1",
		content: "```figure-slot\nid: f1\ncaption: Figure 9. 测试图\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |\n"
	}]);
	assert.equal(numbered.figureSlots.length, 1);
	assert.equal(numbered.figureSlots[0].number, 1);
});
