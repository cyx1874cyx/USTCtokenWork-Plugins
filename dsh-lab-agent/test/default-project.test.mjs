import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	DEFAULT_PROJECT_ID,
	DEFAULT_PROJECT_MARKER,
	DEFAULT_PROJECT_NAME,
	ensureDefaultProject,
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

test("ensureDefaultProject creates default workspace once and respects deletion", async () => {
	const root = await mkdtemp(join(tmpdir(), "ibm-default-project-"));
	try {
		const core = createFakeCore(root);
		const first = await ensureDefaultProject(core);
		assert.equal(first.created, true);
		assert.equal(first.project.id, DEFAULT_PROJECT_ID);
		assert.equal(first.project.name, DEFAULT_PROJECT_NAME);
		assert.equal(core.createdCalls.length, 1);
		assert.equal(existsSync(join(root, DEFAULT_PROJECT_MARKER)), true);

		const second = await ensureDefaultProject(core);
		assert.equal(second.created, false);
		assert.equal(second.reason, "projects-exist");

		// Simulate user deleting the default project: marker prevents recreating it on restart.
		core.deleteAll();
		const afterDelete = await ensureDefaultProject(core);
		assert.equal(afterDelete.created, false);
		assert.equal(afterDelete.reason, "already-seeded");
		assert.equal(core.listProjects().length, 0);
	} finally {
		await rm(root, { recursive: true, force: true });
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
