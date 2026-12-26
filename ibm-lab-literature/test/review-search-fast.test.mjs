import test from "node:test";
import assert from "node:assert/strict";
import { createReviewTask, defaultRequirements } from "../lib/review/contracts.js";
import { REVIEW_COLLECTIONS } from "../lib/review/store.js";
import { reviewPoolMethods } from "../lib/review/pool.js";
import { REVIEW_WORKER_TOOLS } from "../lib/review/worker-adapter.js";

function fixture({ search, searchError } = {}) {
	const raw = Object.fromEntries(REVIEW_COLLECTIONS.map(key => [key, {}]));
	raw.reviews.r = {
		...createReviewTask("p", {
			title: "快速检索", rawRequest: "血栓成分",
			requirements: defaultRequirements("血栓成分")
		}),
		id: "r", stage: "fulltext", runStatus: "running", config: {}
	};
	raw.sections.s = { id: "s", reviewId: "r", title: "背景", parentId: null, deleted: false, status: "pending" };
	raw.workPackages.wp = {
		id: "wp", reviewId: "r", title: "方向", objective: "血栓成分", sectionIds: ["s"],
		deleted: false, status: "running", inputVersion: 1
	};
	const calls = [];
	const adapter = {
		createOrLinkTask: async () => ({ id: "task-1" }),
		search: async (...args) => {
			calls.push({ kind: "search", args });
			if (searchError) throw searchError;
			return search;
		},
		enrichAbstracts: async () => { calls.push({ kind: "enrichAbstracts" }); },
		updateCandidate: async () => { calls.push({ kind: "updateCandidate" }); }
	};
	let agentCreates = 0;
	const ctx = {
		get(key) {
			if (key === "agents") return { create: async () => { agentCreates += 1; throw new Error("不应创建标注子智能体"); } };
			if (key === "agentDefaultModel") return { currentSelection: () => ({ provider: "p", model: "m" }) };
			if (key === "labLiteratureTasks") return service;
			return undefined;
		}
	};
	const service = {
		...reviewPoolMethods, ctx,
		requireReview: () => raw.reviews.r,
		reviewAdapters: () => ({ search: adapter }),
		reviewStore: () => ({ snapshot: async () => structuredClone(raw), mutate: async (_, fn) => fn(raw) }),
		emitReviewEvent: () => {}
	};
	return { raw, service, calls, agentCreates: () => agentCreates };
}

test("lab_review_search links candidates without annotation subagents or synchronous enrichment", async () => {
	const f = fixture({
		search: {
			papers: [
				{ id: "c1", title: "Clot composition", doi: "10.1/a", abstract: "Abstract A" },
				{ id: "c2", title: "Thrombus histology", doi: "10.1/b" }
			],
			fetched: 2, round: { source: "wos" }
		}
	});
	const result = await f.service.reviewLinkSearch({
		projectId: "p", reviewId: "r", workPackageId: "wp", query: "clot histology", limit: 5
	});
	assert.equal(result.added, 2);
	assert.equal(result.papers.length, 2);
	assert.equal(f.calls.filter(call => call.kind === "search").length, 1);
	assert.deepEqual(f.calls.filter(call => call.kind !== "search"), []);
	assert.equal(f.agentCreates(), 0);
	assert.equal(Object.keys(f.raw.papers).length, 2);
	assert.equal(Object.values(f.raw.searchLinks)[0].rounds[0].status, "succeeded");
});

test("direction workers cannot invoke the annotation subagent tool", () => {
	assert.equal(REVIEW_WORKER_TOOLS.includes("lab_review_refresh_annotations"), false);
});

test("paging a search does not consume another query and coverage is recorded", async () => {
	const f = fixture({ search: { papers: [], round: { source: "wos", totalAvailable: 88 } } });
	const run = f.raw.workerRuns.run = { id: "run", reviewId: "r", workPackageId: "wp", status: "running", screeningOnly: true };
	const request = { projectId: "p", reviewId: "r", workPackageId: "wp", query: "clot histology" };
	const first = await f.service.reviewSearch(request);
	assert.equal(first.nextPage, 2);
	assert.equal(first.total, 88);
	const second = await f.service.reviewSearch({ ...request, page: 2 });
	assert.equal(second.hasMore, false);
	assert.equal(second.remainingQueries, 2);
	assert.equal(f.calls.at(-1).args[1].source, "wos");
	assert.equal(run.searchCount, 2);
	assert.ok(Object.values(f.raw.searchLinks)[0].rounds[0].timing.searchMs >= 0);
	await assert.rejects(f.service.reviewSearch({ ...request, page: 3 }), /下一页/);
	for (const query of ["embolus", "thrombectomy"]) await f.service.reviewSearch({ ...request, query });
	await assert.rejects(f.service.reviewSearch({ ...request, query: "thrombolysis" }), /三种/);
});

test("a late result cannot update a replacement run", async () => {
	const f = fixture();
	const run = f.raw.workerRuns.run = { id: "run", reviewId: "r", workPackageId: "wp", status: "running", screeningOnly: true };
	f.service.reviewAdapters().search.search = async () => {
		run.status = "cancelled";
		return { papers: [{ title: "late" }] };
	};
	await assert.rejects(f.service.reviewSearch({ projectId: "p", reviewId: "r", workPackageId: "wp", query: "clot" }), { code: "STALE_INPUT" });
	assert.deepEqual(f.raw.papers, {});
});

test("incremental match suggestions agree with exhaustive comparisons on both sides", async () => {
	const { weakMatchSuggestions } = await import("../lib/review/pool.js");
	const search = { papers: [], round: { source: "wos" } };
	const f = fixture({ search });
	for (const n of [1, 2, 3, 2]) {
		search.papers = [{ title: "Clot structure and histology", doi: "10.1234/" + n, id: "c" + n }];
		await f.service.reviewSearch({ projectId: "p", reviewId: "r", workPackageId: "wp", query: "clot" });
		for (const link of Object.values(f.raw.paperLinks))
			assert.deepEqual(link.mergeSuggestions, weakMatchSuggestions(f.raw, "r", f.raw.papers[link.paperId]));
	}
	assert.equal(Object.values(f.raw.paperLinks)[0].mergeSuggestions.length, 2);
});

test("screening rejects unrelated papers, preserves exclusions and records uncovered pages", async () => {
	const { commitScreening } = await import("../lib/review/screening.js");
	const { raw } = fixture();
	const review = raw.reviews.r, wp = raw.workPackages.wp, run = { id: "run", projectId: "p" };
	const submit = screening => commitScreening(raw, review, wp, run, { screening });
	const decision = { paperId: "x", selection: "included", reason: "相关题录" };
	assert.throws(() => submit([decision]), /当前工作包/);
	raw.papers.x = { id: "x", reviewId: "r" };
	raw.paperLinks.l = { reviewId: "r", paperId: "x", workPackageIds: ["wp"], selection: "excluded" };
	assert.throws(() => submit([decision]), /排除/);
	raw.paperLinks.l.selection = "pending";
	assert.throws(() => submit([]), /空清单/);
	raw.searchLinks.l = { reviewId: "r", workPackageId: "wp", rounds: [
		{ runId: "run", status: "succeeded", query: "clot", source: "wos", page: 1, limit: 25, total: 76 }
	] };
	const { screeningId } = submit([decision]);
	assert.match(raw.directionReports[screeningId].supplementQuestions[0], /1\/4 页/);
	assert.equal(raw.paperLinks.l.selection, "included");
});

test("screening list_papers only exposes the current work package and search can re-link shared papers", async () => {
	const f = fixture({
		search: { papers: [{ id: "c-shared", title: "Shared paper", doi: "10.1/shared", abstract: "Measured clot structure" }], round: { source: "wos" } }
	});
	f.raw.workPackages.wp2 = { id: "wp2", reviewId: "r", title: "旧方向", objective: "旧", sectionIds: ["s"], deleted: false, status: "succeeded", inputVersion: 1 };
	f.raw.papers.shared = { id: "shared", reviewId: "r", title: "Shared paper", doi: "10.1/shared" };
	f.raw.papers.other = { id: "other", reviewId: "r", title: "Other paper", doi: "10.1/other" };
	f.raw.paperLinks.shared = { id: "ps", reviewId: "r", paperId: "shared", workPackageIds: ["wp2"], selection: "pending", searchLinkIds: [], candidateRefs: [] };
	f.raw.paperLinks.other = { id: "po", reviewId: "r", paperId: "other", workPackageIds: ["wp2"], selection: "pending", searchLinkIds: [], candidateRefs: [] };
	for (const [paperId, linkId] of [["shared", "ps"], ["other", "po"]])
		f.raw.sectionPaperLinks[linkId] = { reviewId: "r", paperId, sectionId: "s", workPackageIds: ["wp2"], searchLinkIds: [], role: "candidate" };
	const run = f.raw.workerRuns.run = {
		id: "run", reviewId: "r", workPackageId: "wp", status: "running", screeningOnly: true, queued: false, sessionId: "sess" };
	const listed = await f.service.reviewListPapers({ projectId: "p", reviewId: "r", sectionId: "s", view: "compact", callerSessionId: "sess" });
	assert.deepEqual(listed.papers, []);
	const explicit = await f.service.reviewListPapers({ projectId: "p", reviewId: "r", sectionId: "s", workPackageId: "wp2", view: "compact" });
	assert.deepEqual(explicit.papers.map(row => row.id).sort(), ["other", "shared"]);
	await f.service.reviewLinkSearch({ projectId: "p", reviewId: "r", workPackageId: "wp", query: "shared", callerSessionId: "sess" });
	assert.ok(f.raw.paperLinks.shared.workPackageIds.includes("wp"));
	const afterSearch = await f.service.reviewListPapers({ projectId: "p", reviewId: "r", sectionId: "s", view: "compact", callerSessionId: "sess" });
	assert.deepEqual(afterSearch.papers.map(row => row.id), ["shared"]);
	const { commitScreening } = await import("../lib/review/screening.js");
	const { screeningId } = commitScreening(f.raw, f.raw.reviews.r, f.raw.workPackages.wp, run, {
		screening: [{ paperId: "shared", selection: "priority", reason: "共享论文经本包检索命中" }], gap: ""
	});
	assert.ok(screeningId);
	assert.equal(f.raw.paperLinks.shared.selection, "priority");
});
