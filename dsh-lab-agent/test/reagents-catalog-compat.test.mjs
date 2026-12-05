import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ReagentCatalog } from "../src/reagents/catalog.js";

function createTempRoot() {
	return mkdtempSync(join(tmpdir(), "ibm-reagents-legacy-catalog-"));
}

function writeDummyWorkbook(dir, name) {
	const path = join(dir, name);
	writeFileSync(path, "placeholder");
	return path;
}

test("旧回退目录优先读取 generic-sources.json 并保留自定义来源", async () => {
	const dir = createTempRoot();
	try {
		const chemical = writeDummyWorkbook(dir, "chemical.xlsx");
		const custom = writeDummyWorkbook(dir, "custom.xlsx");
		writeFileSync(join(dir, "generic-sources.json"), JSON.stringify({
			version: 2,
			sources: [
				{ id: "chemical", label: "化学试剂", path: chemical },
				{ id: "custom", label: "自定义清单", path: custom }
			]
		}));
		const catalog = new ReagentCatalog(dir);
		const sources = await catalog.config();
		assert.deepEqual(sources.map(source => source.id), ["chemical", "custom"]);
		assert.equal(sources[1].label, "自定义清单");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("旧回退检索会遍历 generic-sources.json 中的自定义来源", async () => {
	const dir = createTempRoot();
	try {
		const chemical = writeDummyWorkbook(dir, "chemical.xlsx");
		const custom = writeDummyWorkbook(dir, "custom.xlsx");
		writeFileSync(join(dir, "generic-sources.json"), JSON.stringify({
			version: 2,
			sources: [
				{ id: "chemical", label: "化学试剂", path: chemical },
				{ id: "custom", label: "自定义清单", path: custom }
			]
		}));
		const catalog = new ReagentCatalog(dir);
		catalog.readSource = async source => ({
			records: [{
				id: `${source.id}:1`,
				sourceId: source.id,
				kind: source.id,
				name: source.id === "custom" ? "自定义条目" : "乙醇",
				cas: "64-17-5",
				catalogNumber: "",
				spec: "",
				brand: "",
				location: "柜A",
				fields: [],
				used: false
			}],
			sheets: []
		});
		const result = await catalog.search({ kind: "custom" });
		assert.equal(result.total, 1);
		assert.equal(result.records[0].name, "自定义条目");
		assert.equal(result.counts.custom, 1);
		assert.equal(result.sources.find(source => source.id === "custom").configured, true);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("旧回退替换来源时保留 generic-sources 中的 schema 元数据", async () => {
	const dir = createTempRoot();
	try {
		const oldChemical = writeDummyWorkbook(dir, "chemical.xlsx");
		const custom = writeDummyWorkbook(dir, "custom.xlsx");
		const nextChemical = writeDummyWorkbook(dir, "chemical-new.xlsx");
		writeFileSync(join(dir, "generic-sources.json"), JSON.stringify({
			version: 2,
			sources: [
				{ id: "chemical", label: "化学试剂", path: oldChemical, schema: { titleColumn: "名称" }, schemaFingerprint: "a" },
				{ id: "custom", label: "自定义清单", path: custom, schema: { titleColumn: "品名" }, schemaFingerprint: "b" }
			]
		}));
		const catalog = new ReagentCatalog(dir);
		catalog.readSource = async () => ({ records: [], sheets: [] });
		await catalog.setSource("chemical", nextChemical);
		const raw = JSON.parse(readFileSync(join(dir, "generic-sources.json"), "utf8"));
		const chemical = raw.sources.find(source => source.id === "chemical");
		const customSource = raw.sources.find(source => source.id === "custom");
		assert.equal(chemical.path, nextChemical);
		assert.deepEqual(chemical.schema, { titleColumn: "名称" });
		assert.equal(chemical.schemaFingerprint, "a");
		assert.deepEqual(customSource.schema, { titleColumn: "品名" });
		assert.equal(customSource.schemaFingerprint, "b");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("没有新版配置时仍读取旧版 sources.json", async () => {
	const dir = createTempRoot();
	try {
		const path = writeDummyWorkbook(dir, "legacy.xlsx");
		writeFileSync(join(dir, "sources.json"), JSON.stringify({
			version: 1,
			sources: [{ id: "chemical", path }]
		}));
		const catalog = new ReagentCatalog(dir);
		const sources = await catalog.config();
		assert.deepEqual(sources.map(source => source.id), ["chemical"]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
