import test from "node:test";
import assert from "node:assert/strict";
import { publicationIssue, eligiblePublication, legacyTypes } from "../lib/review/publication.js";
import { createReviewTask, createReviewProposal, createReviewPaper } from "../lib/review/contracts.js";
import { downloadListRows, reviewMaterialMethods } from "../lib/review/materials.js";
import { reviewMaterialBacklogMethods } from "../lib/review/material-backlog.js";
import { reviewFulltextTransitionMethods } from "../lib/review/fulltext-transition.js";
import { normalizeGeneratedProposal } from "../lib/review/proposal-synthesis.js";
import { commitScreening } from "../lib/review/screening.js";
import { materialGroups } from "../client/src/review/review-paper-groups.js";

const ids = { reviewId: "r", projectId: "p" };
function fixture() {
	const review = Object.assign(createReviewTask("p", { title: "review", rawRequest: "test", stage: "proposal", config: { panelPlanning: true } }),
		{ id: "r", runStatus: "completed", proposalState: "completed" });
	const proposal = createReviewProposal("p", {
		reviewId: "r", sections: [{ sectionId: "s", keyPaperIds: ["article","meeting","abstract","missing"] }],
		existingReviewPaperIds: ["review","article"], additionalReadingPaperIds: ["optional"]
	});
	const raw = { reviews: { r: review }, sections: { s: { ...ids, id: "s", title: "study", order: 0 } },
		proposals: { doc: proposal }, papers: {}, workPackages: {}, sectionPaperLinks: {}, paperLinks: {}, gaps: {}, directionReports: {} };
	for (const id of ["article","meeting","abstract","missing","review","optional"]) {
		raw.papers[id] = { ...createReviewPaper("p", { reviewId: "r", title: id, type: id === "missing" ? "Article" : id }), id,
			material: { status: id === "article" ? "ready" : "missing" } };
		raw.paperLinks[id] = { ...ids, id, selection: "included", paperId: id, workPackageIds: ["wp"] };
	}
	const service = {
		...reviewFulltextTransitionMethods, ...reviewMaterialMethods, ...reviewMaterialBacklogMethods,
		reviewStore: () => ({ snapshot: async () => raw, mutate: async (_, f) => f(raw) }),
		requireReview: () => review, reviewRefreshMaterials: async () => {}, emitReviewEvent() {}, async reviewSchedule() {}
	};
	return { raw, service };
}

test("abstract-only, retracted and unverified conference records cannot supply full-text evidence", () => {
	for (const type of ["Meeting Abstract","Abstract","Retraction","Correction","proceedings-article","Conference Paper","Dataset"])
		assert.equal(eligiblePublication({ type }), false, type);
	assert.equal(eligiblePublication({ title: "Ordinary article with no DOI or abstract" }), true);
	assert.equal(eligiblePublication({ type: "Meeting", material: { status: "ready" } }), true);
	assert.equal(eligiblePublication({ type: "Meeting Abstract", material: { status: "ready" } }), false);
	assert.equal(publicationIssue({ title: "Abstract P123: thrombosis" }), "会议摘要");
});

test("proposal citations, optional reading, explicit skips and reader dependencies use the same scope", async () => {
	const { raw, service } = fixture();
	const list = await service.reviewGetDownloadList(ids);
	assert.deepEqual(list.items.map(x => x.paperId).sort(), ["missing", "review"]);
	const groups = materialGroups({ download: list, papers: Object.values(raw.paperLinks) });
	assert.deepEqual(groups.map(g => g.rows.length), [2,1,2,1,0]);
	await assert.rejects(service.reviewStartFulltext({ ...ids, panelConfirmed: true }), /2 篇文献未就绪/);
	raw.papers.review.material.status = "ready";
	const skipped = await service.reviewBatchSkipMaterials({ ...ids, paperIds: ["missing"], skip: true });
	assert.deepEqual(skipped.skippedPaperIds, ["missing"]);
	assert.equal(Object.values(raw.gaps)[0].searchObjective, "");
	assert.deepEqual(downloadListRows(raw, "r"), []);
	await service.reviewStartFulltext({ ...ids, panelConfirmed: true });
	const workers = Object.values(raw.workPackages);
	const readers = workers.filter(w => w.unit === "read");
	assert.deepEqual(readers.map(r => r.paperId).sort(), ["article", "review"]);
	assert.deepEqual(workers.find(w => w.unit === "write").dependencies, readers.map(r => r.id));
});

test("legacy types are recovered by task and candidate together", async () => {
	const service = { reviewAdapters: () => ({ search: { listTasks: async () => ({ tasks: [
		{ id: "old", candidates: [{ id: "shared", type: "Article" }] },
		{ id: "target", candidates: [{ id: "shared", type: "Abstract" }] }
	] }) } }) };
	const types = await legacyTypes(service, "p", [{ id: "x", candidateRefs: [{ taskId: "target", candidateId: "shared" }] }]);
	assert.equal(types.get("x"), "Abstract");
});

test("screening cannot promote a title-only hit or pass abstracts into proposal references", () => {
	const { raw } = fixture();
	const submit = paperId => commitScreening(raw, raw.reviews.r, { id: "wp" }, { id: "run", projectId: "p" },
		{ screening: [{ paperId, reason: "relevant title", selection: "priority" }] });
	assert.throws(() => submit("abstract"), /会议摘要/);
	raw.paperLinks.missing.selection = "pending";
	assert.equal(submit("missing").screening[0].selection, "included");
	const proposal = normalizeGeneratedProposal({ sections: [{ sectionId: "s", keyPaperIds: ["abstract","meeting","article"] }],
		existingReviewPaperIds: ["review","abstract"] }, { raw, reviewId: "r", sections: [raw.sections.s] });
	assert.deepEqual(proposal.bibliographyPaperIds, ["article"]);
	assert.deepEqual(proposal.existingReviewPaperIds, ["review"]);
});
