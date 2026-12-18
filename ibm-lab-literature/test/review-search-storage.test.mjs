import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RealSearchAdapter } from "../lib/review/adapters.js";
import { reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { searchTaskRemoteMethods } from "../lib/search-task-remote.js";
import { listSearchTasks, upsertSearchTask } from "../lib/search-tasks-core.js";

async function fixture(t) {
	const path = await mkdtemp(join(tmpdir(), "review-search-test-"));
	t.after(() => rm(path, { recursive: true, force: true }));
	const core = { ensureProjectWorkspace: async () => ({ path }) };
	const raw = { reviews: { r: { id: "r" } }, sections: {}, searchLinks: {} };
	const search = new RealSearchAdapter(core);
	const lab = {
		...reviewOrchestratorMethods,
		reviewStore: () => ({ snapshot: async () => raw }),
		reviewAdapters: () => ({ search }),
		intakePaperMetadata: async () => ({ report: { id: "report" } })
	};
	const remote = { ...searchTaskRemoteMethods, require: name => name === "ibmCore" ? core : lab };
	return { core, lab, search, remote, raw, ordinary: () => readFile(join(path, "search-tasks.json"), "utf8") };
}

const ris = "TY  - JOUR\nTI  - Clot composition\nDO  - 10.1234/abc\nER  - \n";

test("review search and RIS do not register or activate tasks in ordinary search history", async t => {
	const { core, search, ordinary } = await fixture(t);
	const key = process.env.WOS_API_KEY;
	process.env.WOS_API_KEY = "local-test";
	t.after(() => { if (key === undefined) delete process.env.WOS_API_KEY; else process.env.WOS_API_KEY = key; });
	t.mock.method(globalThis, "fetch", async () => Response.json({
		metadata: { total: 1 }, hits: [{ title: "Clot structure", uid: "a", source: { publishYear: 2025 } }]
	}));
	const task = await search.createOrLinkTask("p", { title: "方向一" });
	const result = await search.search("p", { taskId: task.id, source: "wos", query: "clot composition" });
	assert.equal(result.papers.length, 1);
	await assert.rejects(ordinary(), { code: "ENOENT" });
	await upsertSearchTask(core, "p", { id: "manual", title: "综述检索：手工创建" });
	const before = await ordinary();
	await search.importRis("p", { text: ris });
	await search.createOrLinkTask("p", { title: "方向二" });
	const list = await listSearchTasks(core, "p");
	assert.deepEqual(list.tasks.map(row => row.id), ["manual"]);
	assert.equal(list.activeTaskId, "manual");
	assert.equal(await ordinary(), before);
	assert.equal((await search.listTasks("p")).tasks.length, 3);
});

test("review grouping, export and reading work across old and private records without editing ordinary history", async t => {
	const { core, search, lab, raw, remote, ordinary } = await fixture(t);
	await upsertSearchTask(core, "p", { id: "old", title: "旧方向", candidates: [], rounds: [{ id: "history" }] });
	const before = await ordinary();
	const { task } = await search.importRis("p", { text: ris });
	const other = await search.createOrLinkTask("p", { title: "另一篇综述" });
	raw.searchLinks.old = { reviewId: "r", searchTaskId: "old" };
	raw.searchLinks.new = { reviewId: "r", searchTaskId: task.id, workPackageId: "wp" };
	raw.searchLinks.other = { reviewId: "other", searchTaskId: other.id };
	const request = { projectId: "p", reviewId: "r", taskId: task.id, candidateIds: [task.candidates[0].id] };
	const group = await lab.reviewGrouping({ ...request, includeSearchTasks: true });
	assert.deepEqual(group.tasks.map(row => row.id).sort(), ["old", task.id].sort());
	assert.equal(group.groups[0].directions[task.id], "wp");
	assert.match((await remote.search_tasks_export_ris(request)).text, /Clot composition/);
	await assert.rejects(remote.search_tasks_export_ris({ ...request, taskId: other.id }), /不属于/);
	assert.equal((await remote.search_tasks_add_to_reading(request)).succeeded, 1);
	assert.equal((await search.readTask("p", task.id)).candidates[0].addedToReading, true);
	await search.importRis("p", { taskId: "old", text: ris });
	const old = await search.readTask("p", "old");
	assert.equal(old.rounds.length, 2);
	assert.equal(old.rounds[0].id, "history");
	await search.deleteTask("p", task.id);
	assert.equal(await search.readTask("p", task.id), null);
	assert.equal(await ordinary(), before);
});
