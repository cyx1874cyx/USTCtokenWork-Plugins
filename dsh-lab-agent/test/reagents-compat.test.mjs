import test from "node:test";
import assert from "node:assert/strict";
import { adaptGenericReagentRecord, adaptGenericReagentsResult } from "../client/src/reagents-compat.js";

test("通用试剂记录可投影为旧面板字段", () => {
	const record = adaptGenericReagentRecord({
		id: "s1",
		sourceId: "chemical",
		sourceLabel: "化学试剂",
		fileName: "化学试剂.xlsx",
		sheet: "Sheet1",
		row: 8,
		title: "无水乙醇",
		badges: [{ label: "CAS", value: "64-17-5" }, { label: "货号", value: "E1001" }],
		location: "防爆柜-1层",
		statusText: "3 瓶",
		fields: [],
		values: { 名称: "无水乙醇", CAS: "64-17-5", 货号: "E1001" }
	});
	assert.equal(record.name, "无水乙醇");
	assert.equal(record.cas, "64-17-5");
	assert.equal(record.catalogNumber, "E1001");
	assert.equal(record.kind, "chemical");
	assert.equal(record.kindLabel, "化学试剂");
	assert.equal(record.location, "防爆柜-1层");
	assert.equal(record.quantity, "3 瓶");
	assert.equal(record.used, false);

	const numericStock = adaptGenericReagentRecord({
		id: "s2",
		sourceId: "chemical",
		title: "乙醇",
		statusText: "1",
		fields: [],
		values: { 库存: "1" }
	});
	assert.equal(numericStock.used, false);

	const specMirroredStatus = adaptGenericReagentRecord({
		id: "s4",
		sourceId: "chemical",
		title: "乙醇",
		spec: "500mL",
		statusText: "500mL",
		fields: [],
		values: { 名称: "乙醇", 规格: "500mL", 数量: "3" }
	});
	assert.equal(specMirroredStatus.spec, "500mL");
	assert.equal(specMirroredStatus.quantity, "3");

	const splitUnit = adaptGenericReagentRecord({
		id: "s5",
		sourceId: "chemical",
		title: "乙醇",
		fields: [],
		values: { 名称: "乙醇", 数量: "3", 单位: "L" }
	});
	assert.equal(splitUnit.quantity, "3");
	assert.equal(splitUnit.unit, "L");
	const explicitUsed = adaptGenericReagentRecord({
		id: "s3",
		sourceId: "chemical",
		title: "乙醇",
		statusText: "1",
		fields: [],
		values: { 已用完: "1" }
	});
	assert.equal(explicitUsed.used, true);
});

test("通用结果补齐旧面板的 counts、locations 与用完状态", () => {
	const result = adaptGenericReagentsResult({
		mode: "generic",
		total: 2,
		totalAll: 2,
		records: [
			{
				id: "s1",
				sourceId: "chemical",
				title: "无水乙醇",
				badges: [{ label: "CAS", value: "64-17-5" }],
				location: "防爆柜-1层",
				statusText: "3 瓶",
				fields: [],
				values: {}
			},
			{
				id: "s2",
				sourceId: "cells",
				title: "HeLa 细胞",
				badges: [],
				location: "-80℃冰箱-A2",
				statusText: "已用完",
				fields: [],
				values: {}
			}
		],
		sources: [{ id: "chemical", label: "化学试剂" }, { id: "cells", label: "细胞" }]
	});
	assert.equal(result.records[0].name, "无水乙醇");
	assert.equal(result.records[1].name, "HeLa 细胞");
	assert.equal(result.records[1].used, true);
	assert.equal(result.counts.all, 2);
	assert.equal(result.counts.chemical, 1);
	assert.equal(result.counts.cells, 1);
	assert.deepEqual(result.locations, ["-80℃冰箱-A2", "防爆柜-1层"].sort((a, b) => a.localeCompare(b, "zh-CN")));
});

test("已是旧结构的结果保持原样", () => {
	const legacy = {
		total: 1,
		records: [{ id: "old-1", name: "乙醇", cas: "64-17-5", location: "柜A" }],
		counts: { all: 1, chemical: 1 },
		locations: ["柜A"]
	};
	assert.equal(adaptGenericReagentsResult(legacy), legacy);
});
