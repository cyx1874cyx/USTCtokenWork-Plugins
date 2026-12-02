import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	DEFAULT_PROJECT_ID_PREFIX,
	DEFAULT_PROJECT_MARKER,
	DEFAULT_PROJECT_NAME,
	ensureDefaultProject,
	readDefaultProjectMarker,
} from "../lib/core/default-project.js";

function createFakeCore(projectsRoot, initialProjects = []) {
	const projects = new Map(initialProjects.map((row) => [row.id, row]));
	const createdCalls = [];
	return {
		projectsRoot,
		createdCalls,
		listProjects() {
			return [...projects.values()];
		},
		getProject(id) {
			return projects.get(id);
		},
		async createProject(fields) {
			createdCalls.push(fields);
			const row = {
				id: fields.id,
				name: fields.name,
				workspacePath: join(projectsRoot, fields.id),
				projectFilePath: join(projectsRoot, fields.id, `${fields.id}.ibmproject`),
			};
			projects.set(row.id, row);
			return row;
		},
		deleteAll() {
			projects.clear();
		},
	};
}

test("ensureDefaultProject creates unique default workspace once and respects deletion", async () => {
	const rootA = await mkdtemp(join(tmpdir(), "ibm-default-project-a-"));
	const rootB = await mkdtemp(join(tmpdir(), "ibm-default-project-b-"));
	try {
		const coreA = createFakeCore(rootA);
		const first = await ensureDefaultProject(coreA);
		assert.equal(first.created, true);
		assert.ok(first.project.id.startsWith(DEFAULT_PROJECT_ID_PREFIX));
		assert.equal(first.project.name, DEFAULT_PROJECT_NAME);
		assert.equal(coreA.defaultProjectId, first.project.id);
		assert.equal(coreA.createdCalls.length, 1);
		assert.equal(existsSync(join(rootA, DEFAULT_PROJECT_MARKER)), true);
		assert.equal(readDefaultProjectMarker(rootA)?.projectId, first.project.id);

		// A second fresh installation gets a distinct project ID so transferred workspaces never collide.
		const coreB = createFakeCore(rootB);
		const other = await ensureDefaultProject(coreB);
		assert.equal(other.created, true);
		assert.ok(other.project.id.startsWith(DEFAULT_PROJECT_ID_PREFIX));
		assert.notEqual(other.project.id, first.project.id);

		const second = await ensureDefaultProject(coreA);
		assert.equal(second.created, false);
		assert.equal(second.reason, "projects-exist");

		// Simulate user deleting the default project: marker prevents recreating it on restart.
		coreA.deleteAll();
		const afterDelete = await ensureDefaultProject(coreA);
		assert.equal(afterDelete.created, false);
		assert.equal(afterDelete.reason, "already-seeded");
		assert.equal(coreA.listProjects().length, 0);
	} finally {
		await rm(rootA, { recursive: true, force: true });
		await rm(rootB, { recursive: true, force: true });
	}
});

test("ensureDefaultProject skips when user already has projects", async () => {
	const root = await mkdtemp(join(tmpdir(), "ibm-default-project-existing-"));
	try {
		const core = createFakeCore(root, [{ id: "project-existing", name: "已有课题" }]);
		const result = await ensureDefaultProject(core);
		assert.equal(result.created, false);
		assert.equal(result.reason, "projects-exist");
		assert.equal(core.createdCalls.length, 0);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
