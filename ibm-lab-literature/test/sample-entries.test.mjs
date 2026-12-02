import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ReviewStore } from "../lib/review/store.js";
import { readSearchTaskStore } from "../lib/search-tasks-core.js";
import {
	DEFAULT_PROJECT_ID,
	LITERATURE_SAMPLES_MARKER,
	SAMPLE_IDS,
	ensureDefaultProjectLiteratureSamples,
} from "../lib/sample-entries.js";

function createTable() {
	const map = new Map();
	return {
		get: (key) => map.get(key),
		keys: () => map.keys(),
		async put(key, value) { map.set(key, value); },
		async delete(key) { return map.delete(key); },
		values: () => [...map.values()],
	};
}

function createFakeTasks(workspacePath, { hasDefaultProject = true } = {}) {
	const tables = {
		bundles: createTable(),
		reports: createTable(),
		searches: createTable(),
	};
	const project = hasDefaultProject ? { id: DEFAULT_PROJECT_ID, name: "默认项目空间", workspacePath } : undefined;
	const core = {
		projectsRoot: workspacePath,
		getProject: (id) => (id === DEFAULT_PROJECT_ID ? project : undefined),
		async ensureProjectWorkspace(id) {
			if (id !== DEFAULT_PROJECT_ID || !project) throw new Error(`project '${id}' not found`);
			return { path: workspacePath };
		},
		table: (name) => tables[name],
	};
	const reviewStore = new ReviewStore(core);
	return {
		ctx: { ibmCore: core },
		table: (name) => tables[name],
		listReadingReports: (projectId) => tables.reports.values().filter((row) => row.projectId === projectId),
		reviewStore: () => reviewStore,
		async reviewArticleDir() { return join(workspacePath, "review-article"); },
		tables,
		core,
	};
}

test("ensureDefaultProjectLiteratureSamples seeds reading, search, and review samples once", async () => {
	const workspace = await mkdtemp(join(tmpdir(), "ibm-lit-samples-"));
	try {
		const tasks = createFakeTasks(workspace);
		const first = await ensureDefaultProjectLiteratureSamples(tasks);
		assert.equal(first.seeded, true);
		assert.deepEqual(first.details, { reading: true, search: true, review: true });
		assert.equal(existsSync(join(workspace, LITERATURE_SAMPLES_MARKER)), true);

		// Reading sample
		const reports = tasks.listReadingReports(DEFAULT_PROJECT_ID);
		assert.equal(reports.length, 1);
		assert.equal(reports[0].id, SAMPLE_IDS.reportId);
		assert.ok(tasks.table("bundles").get(SAMPLE_IDS.bundleId));

		// Search sample
		const searchStore = await readSearchTaskStore(tasks.core, DEFAULT_PROJECT_ID);
		assert.equal(searchStore.tasks.length, 1);
		assert.equal(searchStore.tasks[0].id, SAMPLE_IDS.searchTaskId);
		assert.equal(searchStore.tasks[0].candidates.length, 2);

		// Review sample + section markdown files
		const reviewSnap = await tasks.reviewStore().snapshot(DEFAULT_PROJECT_ID);
		assert.ok(reviewSnap.reviews[SAMPLE_IDS.reviewId]);
		assert.equal(Object.keys(reviewSnap.sections).length, 3);
		assert.equal(Object.keys(reviewSnap.revisions).length, 3);
		const sec1 = await readFile(join(workspace, "review-article", "sec-sample-1.md"), "utf8");
		assert.match(sec1, /新建综述/);

		// Deleting entries does not resurrect them on subsequent startup
		await tasks.table("reports").delete(SAMPLE_IDS.reportId);
		const second = await ensureDefaultProjectLiteratureSamples(tasks);
		assert.equal(second.seeded, false);
		assert.equal(second.reason, "already-seeded");
		assert.equal(tasks.listReadingReports(DEFAULT_PROJECT_ID).length, 0);
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
});

test("ensureDefaultProjectLiteratureSamples skips when default project does not exist", async () => {
	const workspace = await mkdtemp(join(tmpdir(), "ibm-lit-samples-none-"));
	try {
		const tasks = createFakeTasks(workspace, { hasDefaultProject: false });
		const result = await ensureDefaultProjectLiteratureSamples(tasks);
		assert.equal(result.seeded, false);
		assert.equal(result.reason, "no-default-project");
		assert.equal(existsSync(join(workspace, LITERATURE_SAMPLES_MARKER)), false);
	} finally {
		await rm(workspace, { recursive: true, force: true });
	}
});
