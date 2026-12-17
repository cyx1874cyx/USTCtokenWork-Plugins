import { draftKey, loadDrafts, saveDrafts } from "../client/src/review/review-drafts.js";
import { createReviewApi, reviewErrorMessage } from "../client/src/review/review-api.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewDocument } from "../client/src/review/review-documents.js";
import { createReviewTask } from "../lib/review/contracts.js";
import { REVIEW_COLLECTIONS } from "../lib/review/store.js";
import { reviewRestartMethods } from "../lib/review/restart.js";
import { reviewPoolMethods } from "../lib/review/pool.js";
import { reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { readRevisionBody } from "../lib/review/article-git.js";

function fixture() {
	const raw = Object.fromEntries(REVIEW_COLLECTIONS.map(key => [key, {}]));
	const reviewId = "r", projectId = "p";
	raw.reviews.r = { ...createReviewTask(projectId, { stage: "fulltext", rawRequest: "原主题" }),
		id: reviewId, runStatus: "completed", outlineVersion: 4, fulltextTransition: { retiredWorkPackageIds: ["a", "b"] } };
	const add = (name, id, fields) => { raw[name][id] = { id, reviewId, ...fields }; };
	add("sections", "s", { title: "背景" });
	add("sections", "t", { parentId: "s", title: "目的" });
	add("sections", "other", { reviewId: "other" });
	add("workPackages", "a", { sectionIds: ["s"], deleted: true, objective: "医学", status: "succeeded" });
	add("workPackages", "b", { sectionIds: ["t"], deleted: true, dependencies: ["a"], status: "succeeded" });
	add("workPackages", "writing", { sectionIds: ["s", "t"], status: "succeeded" });
	add("directionReports", "report", { workPackageId: "a", status: "submitted" });
	add("searchLinks", "search", { workPackageId: "a", sectionIds: ["s"], searchTaskId: "original" });
	add("papers", "paper", { title: "Article" });
	add("paperLinks", "link", { paperId: "paper", workPackageIds: ["a", "writing"] });
	add("proposals", "doc", { status: "generated" });
	add("exports", "file", { kind: "proposal" });
	add("exports", "text", { kind: "fulltext" });
	add("revisions", "v", { sectionId: "s" });
	add("revisions", "final", { sectionId: null });
	const service = {
		...reviewRestartMethods, ...reviewPoolMethods, ...reviewOrchestratorMethods,
		requireReview: store => store.reviews.r, emitReviewEvent() {}, async reviewSchedule() {},
		reviewStore: () => ({ snapshot: async () => structuredClone(raw), mutate: async (_, fn) => fn(raw) })
	};
	const restart = (node, options = {}) => service.reviewRestart({ projectId, reviewId, node, panelConfirmed: true,
		expectedRevision: raw.reviews.r.revision, ...options });
	return { raw, service, restart };
}

test("requirements restart validates consent, revision and inputs before dropping this task's downstream state", async () => {
	const { raw, restart } = fixture();
	const before = structuredClone(raw);
	const patch = { topic: "新主题" };
	await assert.rejects(restart("requirements", { patch, panelConfirmed: false }));
	await assert.rejects(restart("requirements", { patch, expectedRevision: 0 }), { code: "REVISION_CONFLICT" });
	await assert.rejects(restart("requirements", { patch: { topic: " " } }));
	assert.deepEqual(raw, before);
	await restart("requirements", { patch });
	assert.equal(raw.reviews.r.title, patch.topic);
	assert.equal(raw.reviews.r.requirementHistory[0].requirements.topic, "原主题");
	assert.equal(raw.reviews.r.stage, "proposal");
	assert.equal(raw.reviews.r.runStatus, "draft");
	assert.deepEqual(Object.keys(raw.sections), ["other"]);
	for (const key of ["searchLinks", "papers", "directionReports", "proposals", "exports", "workPackages", "revisions"])
		assert.deepEqual(raw[key], {});
});

test("re-search restores retired directions with fresh ids, remapped dependencies and only the latest instruction", async () => {
	const { raw, service, restart } = fixture();
	await restart("research", { note: "首次限制" });
	const { revision } = await restart("research", { note: "只查近五年" });
	const [a, b] = Object.values(raw.workPackages);
	assert.equal(a.objective, "医学\n本次重新检索要求：只查近五年");
	assert.notEqual(a.id, "a");
	assert.deepEqual(b.dependencies, [a.id]);
	assert.equal(raw.sections.t.parentId, "s");
	assert.deepEqual(raw.searchLinks, {});
	assert.deepEqual(raw.papers, {});
	const started = await service.reviewStart({ projectId: "p", reviewId: "r", expectedRevision: revision });
	assert.equal(started.phase, "searching");
});

test("an old search cannot restore a paper or search link after restart", async () => {
	const { raw, service, restart } = fixture();
	await restart("research");
	service.reviewAdapters = () => ({ search: {
		createOrLinkTask: async () => ({ id: "external" }),
		search: async () => { await restart("research"); return { papers: [{ id: "late", title: "Late paper" }] }; }
	} });
	service._reviewAnnotateCandidates = async () => new Map();
	await assert.rejects(service.reviewLinkSearch({ projectId: "p", reviewId: "r", query: "thrombosis",
		workPackageId: Object.keys(raw.workPackages)[0] }), { code: "STALE_INPUT" });
	assert.deepEqual(raw.searchLinks, {});
	assert.deepEqual(raw.papers, {});
});

test("template changes preserve upstream inputs and invalidate only affected documents", async () => {
	const { raw, restart, service } = fixture();
	const proposalTemplate = { headingScheme: { style: "decimal", maxLevel: 3 } };
	await restart("proposal", { patch: { proposalTemplate, proposalTemplateRef: { id: "p", version: "2" } } });
	assert.deepEqual(raw.reviews.r.requirements.proposalTemplate, proposalTemplate);
	assert.equal(raw.workPackages.a.deleted, false);
	assert.equal(raw.directionReports.report.status, "submitted");
	assert.ok(raw.papers.paper);
	assert.deepEqual(raw.proposals, {});
	assert.deepEqual(raw.revisions, {});
	await restart("reviseOutline");
	assert.equal(raw.sections.t.title, "目的");
	assert.deepEqual(raw.directionReports, {});
	service.reviewGetSkeleton = async params => ({ skeleton: { id: params.id, version: params.version, nodes: [{ title: "新骨架" }] } });
	await restart("outline", { skeleton: { id: "new", version: "5" } });
	assert.equal(raw.reviews.r.skeletonSnapshot.nodes[0].title, "新骨架");
	assert.equal(raw.sections.s, undefined);
});

test("writing restart checks materials first, keeps proposal, papers and reports and hides obsolete Git bodies", async () => {
	const { raw, restart } = fixture();
	raw.paperLinks.link.selection = "included";
	await assert.rejects(restart("writing"), /补齐/);
	assert.ok(raw.revisions.final);
	raw.paperLinks.link.selection = "pending";
	await restart("writing");
	assert.equal(raw.reviews.r.proposalState, "completed");
	assert.deepEqual(raw.paperLinks.link.workPackageIds, ["a"]);
	assert.ok(raw.exports.file && raw.proposals.doc && raw.papers.paper && raw.searchLinks.search);
	assert.equal(raw.exports.text, undefined);
	assert.deepEqual(raw.revisions, {});
	assert.equal(await readRevisionBody("unused", "s", null, raw.reviews.r), "");
});

test("Markdown and SVG exports keep requirement text, three levels and escape XML labels", () => {
	const tree = [{ title: "一", children: [{ title: "二", children: [{ title: "三 <script> &" }] }] }];
	assert.match(reviewDocument("requirements", "", { topic: "目的", notes: "研究范围" }), /研究范围/);
	assert.match(reviewDocument("outline", "主题", {}, tree), /### 三/);
	const svg = reviewDocument("map", "主题", {}, tree);
	assert.match(svg, /三 &lt;script&gt; &amp;/);
	assert.equal(svg.match(/<path /g).length, 3);
});

test("restart check does not authorize a mutation and translates missing routes only", async () => {
	const { service, raw } = fixture();
	const before = structuredClone(raw);
	const api = createReviewApi(async (method, { request }) => {
		assert.equal(method, "review_restart");
		assert.deepEqual(request, { projectId: "p", checkOnly: true });
		return service.reviewRestart(request);
	}, "p");
	await api.checkRestart();
	assert.deepEqual(raw, before);
	const message = "client api: lab/review_restart failed: transport failure for /api/lab/review_restart: HTTP 404";
	assert.match(reviewErrorMessage(new Error(message)), /完整退出/);
	assert.equal(reviewErrorMessage(new Error("unrelated HTTP 404")), "unrelated HTTP 404");
	const old = createReviewApi(async () => { throw new Error("请在面板确认重启范围"); }, "p");
	await old.checkRestart();
});

test("migrate session annotations and restore after a restart, isolated by review and cleared on success", t => {
	const storage = () => {
		const map = new Map();
		return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
	};
	const previous = globalThis.window;
	t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
	globalThis.window = { localStorage: storage(), sessionStorage: storage() };
	const key = draftKey("p", "r");
	const notes = { outline: [{ target: { kind: "分节大纲", version: 1 }, quote: "背景", note: "增加编号", offset: 0 }] };
	window.sessionStorage.setItem(key, JSON.stringify(notes));
	assert.equal(saveDrafts(key, loadDrafts(key)), true);
	assert.equal(window.sessionStorage.getItem(key), null);
	window.sessionStorage = storage();
	assert.deepEqual(loadDrafts(key), notes);
	assert.deepEqual(loadDrafts(draftKey("p", "r2")), {});
	saveDrafts(key, { outline: [] });
	assert.deepEqual(loadDrafts(key), {});
});

test("repeating a direction retains its search history and other directions", async () => {
	const { raw, service, restart } = fixture();
	raw.directionReports.other = { id: "other", reviewId: "r", workPackageId: "b", status: "submitted" };
	const { revision } = await restart("research", { workPackageId: "a", note: "近五年" });
	assert.equal(raw.workPackages.a.status, "ready");
	assert.equal(raw.workPackages.b.status, "succeeded");
	assert.match(raw.workPackages.a.objective, /近五年/);
	assert.equal(raw.searchLinks.search.searchTaskId, "original");
	assert.deepEqual(Object.keys(raw.directionReports), ["other"]);
	assert.equal(raw.reviewHistory.r[0].reports.length, 2);
	await service.reviewStart({ projectId: "p", reviewId: "r", expectedRevision: revision });
	assert.equal(raw.reviews.r.runStatus, "running");
});
