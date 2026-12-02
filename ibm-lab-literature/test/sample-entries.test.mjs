import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ReviewStore } from "../lib/review/store.js";
import { readSearchTaskStore } from "../lib/search-tasks-core.js";
import {
	DEFAULT_PROJECT_MARKER,
	LITERATURE_SAMPLES_MARKER,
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

function createFakeTasks(projectsRoot, projectId, { hasDefaultProject = true } = {}) {
	const workspacePath = join(projectsRoot, projectId);
	const tables = {
		bundles: createTable(),
		reports: createTable(),
		searches: createTable(),
	};
	const project = hasDefaultProject ? { id: projectId, name: "默认项目空间", workspacePath } : undefined;
	const core = {
		projectsRoot,
		defaultProjectId: hasDefaultProject ? projectId : undefined,
		getProject: (id) => (id === projectId ? project : undefined),
		async ensureProjectWorkspace(id) {
			if (id !== projectId || !project) throw new Error(`project '${id}' not found`);
			return { path: workspacePath };
		},
		table: (name) => tables[name],
	};
	const reviewStore = new ReviewStore(core);
	return {
		ctx: { ibmCore: core },
		table: (name) => tables[name],
		listReadingReports: (pid) => tables.reports.values().filter((row) => row.projectId === pid),
		reviewStore: () => reviewStore,
		async reviewArticleDir() { return join(workspacePath, "review-article"); },
		tables,
		core,
		workspacePath,
	};
}

test("ensureDefaultProjectLiteratureSamples seeds unique reading, search, and review samples once", async () => {
	const rootA = await mkdtemp(join(tmpdir(), "ibm-lit-samples-a-"));
	const rootB = await mkdtemp(join(tmpdir(), "ibm-lit-samples-b-"));
	try {
		const projectIdA = "project-default-aaaa1111bbbb";
		const tasksA = createFakeTasks(rootA, projectIdA);
		await writeFile(join(rootA, DEFAULT_PROJECT_MARKER), JSON.stringify({ projectId: projectIdA }), "utf8");

		const first = await ensureDefaultProjectLiteratureSamples(tasksA);
		assert.equal(first.seeded, true);
		assert.deepEqual(first.details, { reading: true, search: true, review: true });
		assert.equal(existsSync(join(tasksA.workspacePath, LITERATURE_SAMPLES_MARKER)), true);

		// Reading sample
		const reports = tasksA.listReadingReports(projectIdA);
		assert.equal(reports.length, 1);
		assert.equal(reports[0].id, first.sampleIds.reportId);
		assert.ok(tasksA.table("bundles").get(first.sampleIds.bundleId));

		// Search sample
		const searchStore = await readSearchTaskStore(tasksA.core, projectIdA);
		assert.equal(searchStore.tasks.length, 1);
		assert.equal(searchStore.tasks[0].id, first.sampleIds.searchTaskId);
		assert.equal(searchStore.tasks[0].candidates.length, 2);

		// Review sample + section markdown files
		const reviewSnap = await tasksA.reviewStore().snapshot(projectIdA);
		assert.ok(reviewSnap.reviews[first.sampleIds.reviewId]);
		assert.equal(Object.keys(reviewSnap.sections).length, 3);
		assert.equal(Object.keys(reviewSnap.revisions).length, 3);
		const sec1 = await readFile(join(tasksA.workspacePath, "review-article", "sec-sample-1.md"), "utf8");
		assert.match(sec1, /新建综述/);

		// A second fresh installation generates distinct bundle/report IDs so transferred projects never collide.
		const projectIdB = "project-default-cccc2222dddd";
		const tasksB = createFakeTasks(rootB, projectIdB);
		tasksB.core.defaultProjectId = undefined; // Also test fallback reading from marker file
		await writeFile(join(rootB, DEFAULT_PROJECT_MARKER), JSON.stringify({ projectId: projectIdB }), "utf8");
		const other = await ensureDefaultProjectLiteratureSamples(tasksB);
		assert.equal(other.seeded, true);
		assert.notEqual(other.sampleIds.bundleId, first.sampleIds.bundleId);
		assert.notEqual(other.sampleIds.reportId, first.sampleIds.reportId);

		// Deleting entries does not resurrect them on subsequent startup
		await tasksA.table("reports").delete(first.sampleIds.reportId);
		const second = await ensureDefaultProjectLiteratureSamples(tasksA);
		assert.equal(second.seeded, false);
		assert.equal(second.reason, "already-seeded");
		assert.equal(tasksA.listReadingReports(projectIdA).length, 0);
	} finally {
		await rm(rootA, { recursive: true, force: true });
		await rm(rootB, { recursive: true, force: true });
	}
});

test("ensureDefaultProjectLiteratureSamples skips when default project does not exist", async () => {
	const root = await mkdtemp(join(tmpdir(), "ibm-lit-samples-none-"));
	try {
		const tasks = createFakeTasks(root, "project-default-missing", { hasDefaultProject: false });
		const result = await ensureDefaultProjectLiteratureSamples(tasks);
		assert.equal(result.seeded, false);
		assert.equal(result.reason, "no-default-project");
		assert.equal(existsSync(join(tasks.workspacePath, LITERATURE_SAMPLES_MARKER)), false);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
