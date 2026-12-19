import { test } from "node:test";
import assert from "node:assert/strict";
import { ProjectFileStore } from "../lib/core/project-files.js";

function fixture() {
	const store = new ProjectFileStore();
	const project = { id: "p", name: "demo" };
	const row = { id: "a", projectId: "p", meta: { x: 1 } };
	const external = { id: "b", projectId: "other" };
	const tables = { lab_projects: new Map([["p",project]]), items: new Map([["a",row],["b",external]]) };
	const writes = [];
	const domain = { table(name) {
		const data = tables[name];
		return {
			keys: () => data.keys(), get: key => data.get(key),
			put: async (key, value) => {
				writes.push(["put", key]);
				if (value.fail) throw Error("disk error");
				data.set(key, value);
			},
			delete: async key => { writes.push(["delete", key]); data.delete(key); }
		};
	} };
	const items = [["a", structuredClone(row)]];
	store.domains.set("lab_tasks", { spec: { tables: { lab_projects: {}, items: {} } }, domain });
	store.parse = async () => ({ project: structuredClone(project), document: { domains: { lab_tasks: { tables: { items } } } } });
	return { store, items, writes, tables };
}

test("unchanged open does no writes, changed open only touches project-owned differences", async () => {
	const { store, items, writes, tables } = fixture();
	await store.open("demo");
	assert.deepEqual(writes, []);
	items[0][1].meta.x = 2;
	items.push(["c", { id: "c", projectId: "p" }]);
	await store.open("demo");
	assert.deepEqual(writes, [["put","a"],["put","c"]]);
	items.shift();
	await store.open("demo");
	assert.deepEqual(writes.at(-1), ["delete","a"]);
	assert.ok(tables.items.has("b"));
});

test("incremental restore rolls back changed and removed records on write failure", async () => {
	const { store, items, tables } = fixture();
	const original = structuredClone(tables);
	items.splice(0, 1, ["c", { id: "c", projectId: "p" }], ["d", { id: "d", projectId: "p", fail: true }]);
	await assert.rejects(store.open("demo"), /disk error/);
	assert.deepEqual(tables, original);
});
