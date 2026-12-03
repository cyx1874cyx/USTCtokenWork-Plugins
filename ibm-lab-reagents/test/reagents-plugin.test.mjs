import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import JSZip from "jszip";
import {
	reagentFavoriteKey,
	favoritesStorageKey,
	loadFavoriteReagentIds,
	saveFavoriteReagentIds,
	toggleFavoriteId,
	formatReagentClipboardText,
	formatSourceTime
} from "../client/src/reagents-helpers.js";
import { ReagentsBackend } from "../lib/service.js";
import { createReagentSearchToolDefinition, formatReagentSearchSummary } from "../lib/tool-core.js";

async function createSampleWorkbookBuffer(extraTopRow = false) {
	const zip = new JSZip();
	zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="药品柜A" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
	zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);
	const topInsert = extraTopRow ? `
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>丙酮</t></is></c>
      <c r="B2" t="inlineStr"><is><t>67-64-1</t></is></c>
      <c r="C2" t="inlineStr"><is><t>A100001</t></is></c>
      <c r="D2" t="inlineStr"><is><t>500mL</t></is></c>
      <c r="E2" t="inlineStr"><is><t>国药</t></is></c>
      <c r="F2" t="inlineStr"><is><t>防爆柜-1层</t></is></c>
      <c r="G2" t="inlineStr"><is><t>1</t></is></c>
      <c r="H2" t="inlineStr"><is><t>瓶</t></is></c>
    </row>` : "";
	const r1 = extraTopRow ? 3 : 2;
	const r2 = extraTopRow ? 4 : 3;
	zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>药品名称</t></is></c>
      <c r="B1" t="inlineStr"><is><t>CAS</t></is></c>
      <c r="C1" t="inlineStr"><is><t>货号</t></is></c>
      <c r="D1" t="inlineStr"><is><t>规格</t></is></c>
      <c r="E1" t="inlineStr"><is><t>品牌</t></is></c>
      <c r="F1" t="inlineStr"><is><t>存放位置</t></is></c>
      <c r="G1" t="inlineStr"><is><t>数量</t></is></c>
      <c r="H1" t="inlineStr"><is><t>单位</t></is></c>
      <c r="I1" t="inlineStr"><is><t>是否用完</t></is></c>
    </row>${topInsert}
    <row r="${r1}">
      <c r="A${r1}" t="inlineStr"><is><t>无水乙醇</t></is></c>
      <c r="B${r1}" t="inlineStr"><is><t>64-17-5</t></is></c>
      <c r="C${r1}" t="inlineStr"><is><t>E111991</t></is></c>
      <c r="D${r1}" t="inlineStr"><is><t>500mL</t></is></c>
      <c r="E${r1}" t="inlineStr"><is><t>阿拉丁</t></is></c>
      <c r="F${r1}" t="inlineStr"><is><t>防爆柜-1层</t></is></c>
      <c r="G${r1}" t="inlineStr"><is><t>2</t></is></c>
      <c r="H${r1}" t="inlineStr"><is><t>瓶</t></is></c>
    </row>
    <row r="${r2}">
      <c r="A${r2}" t="inlineStr"><is><t>二甲基亚砜</t></is></c>
      <c r="B${r2}" t="inlineStr"><is><t>67-68-5</t></is></c>
      <c r="C${r2}" t="inlineStr"><is><t>D103277</t></is></c>
      <c r="D${r2}" t="inlineStr"><is><t>100mL</t></is></c>
      <c r="E${r2}" t="inlineStr"><is><t>麦克林</t></is></c>
      <c r="F${r2}" t="inlineStr"><is><t>柜2-B</t></is></c>
      <c r="G${r2}" t="inlineStr"><is><t>0</t></is></c>
      <c r="H${r2}" t="inlineStr"><is><t>瓶</t></is></c>
      <c r="I${r2}" t="inlineStr"><is><t>是</t></is></c>
    </row>
  </sheetData>
</worksheet>`);
	return zip.generateAsync({ type: "nodebuffer" });
}

function createFakeContext(broker) {
	const services = new Map();
	if (broker) {
		services.set("ibmScientificDesktop", { requireBroker: () => broker });
	}
	return {
		get(name) { return services.get(name); },
		set() {},
		provide() {},
		on() {},
		effect() {}
	};
}

test("收藏夹按课题隔离持久化与切换", () => {
	const memory = new Map();
	const storage = {
		getItem: key => memory.get(key) ?? null,
		setItem: (key, value) => memory.set(key, value)
	};
	assert.equal(favoritesStorageKey("proj-1"), "ibm-lab:reagents-favorites:proj-1");
	assert.equal(loadFavoriteReagentIds("proj-1", storage).size, 0);

	const next = toggleFavoriteId(new Set(), "chemical:药品柜A:2");
	saveFavoriteReagentIds("proj-1", next, storage);
	assert.deepEqual([...loadFavoriteReagentIds("proj-1", storage)], ["chemical:药品柜A:2"]);
	assert.equal(loadFavoriteReagentIds("proj-2", storage).size, 0);

	const removed = toggleFavoriteId(next, "chemical:药品柜A:2");
	assert.equal(removed.size, 0);
});

test("试剂剪贴板摘要与时间格式化", () => {
	const text = formatReagentClipboardText({
		name: "无水乙醇",
		cas: "64-17-5",
		catalogNumber: "E111991",
		spec: "500mL",
		brand: "阿拉丁",
		location: "防爆柜-1层",
		quantity: "2",
		unit: "瓶",
		used: false
	});
	assert.match(text, /名称：无水乙醇/);
	assert.match(text, /CAS：64-17-5/);
	assert.match(text, /存放位置：防爆柜-1层/);
	assert.match(text, /数量：2 瓶/);
	assert.doesNotMatch(text, /已标记用完/);

	assert.equal(formatSourceTime(""), "");
	assert.equal(formatSourceTime("invalid-date"), "");
	assert.ok(formatSourceTime("2026-12-03T04:00:00.000Z").length > 0);
});

test("LabReagentsService 支持清单关联、检索、打开与参数校验", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-test-"));
	try {
		const xlsxPath = join(dir, "chem.xlsx");
		writeFileSync(xlsxPath, await createSampleWorkbookBuffer());
		const calls = [];
		const broker = {
			async call(method, payload) {
				calls.push({ method, payload });
				if (method === "chooseReagentSource") return { cancelled: false, path: xlsxPath };
				if (method === "openReagentSource") return { opened: true, path: payload.path };
				throw new Error(`unexpected ${method}`);
			}
		};
		const service = new ReagentsBackend(createFakeContext(broker), { reagentsRoot: join(dir, "store") });

		await assert.rejects(() => service.chooseSource({ id: "unknown" }), /未知清单类型/);

		const chosen = await service.chooseSource({ id: "chemical" });
		assert.deepEqual(chosen, { configured: true });

		const all = await service.search({});
		assert.equal(all.total, 2);
		assert.equal(all.counts.chemical, 2);

		const byCas = await service.search({ query: "64-17-5", status: "unmarked" });
		assert.equal(byCas.total, 1);
		assert.equal(byCas.records[0].name, "无水乙醇");

		const secondKey = reagentFavoriteKey(all.records[1]);
		const filteredByIds = await service.search({ ids: [secondKey], limit: 1, offset: 0 });
		assert.equal(filteredByIds.total, 1);
		assert.equal(filteredByIds.records.length, 1);
		assert.equal(filteredByIds.records[0].name, "二甲基亚砜");

		// 模拟 Excel 顶部插入新行导致原有试剂行号顺移，收藏仍精确命中原试剂而非旧行号
		const ethanolKey = reagentFavoriteKey(all.records[0]);
		writeFileSync(xlsxPath, await createSampleWorkbookBuffer(true));
		const afterRowShift = await service.search({ ids: [ethanolKey], refresh: true });
		assert.equal(afterRowShift.total, 1);
		assert.equal(afterRowShift.records[0].name, "无水乙醇");
		assert.equal(afterRowShift.records[0].row, 3);

		const emptyByIds = await service.search({ ids: [], limit: 50, offset: 0 });
		assert.equal(emptyByIds.total, 0);
		assert.equal(emptyByIds.records.length, 0);

		const opened = await service.openSource({ id: "chemical" });
		assert.deepEqual(opened, { opened: true, path: xlsxPath });
		assert.equal(calls.filter(item => item.method === "openReagentSource").length, 1);

		const tool = createReagentSearchToolDefinition(service);
		const toolResult = await tool.execute({ query: "二甲基亚砜", status: "used" });
		assert.equal(toolResult.ok, true);
		assert.match(toolResult.text, /二甲基亚砜/);
		assert.match(toolResult.text, /\[已标记用完\]/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("无 ibmScientificDesktop 时支持直接路径关联、base64 上传关联与系统默认打开", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-tokenworks-"));
	try {
		const xlsxBuffer = await createSampleWorkbookBuffer();
		const xlsxPath = join(dir, "chem.xlsx");
		writeFileSync(xlsxPath, xlsxBuffer);

		const openedPaths = [];
		const service = new ReagentsBackend(createFakeContext(null), {
			reagentsRoot: join(dir, "store"),
			openWithOs: async filePath => {
				openedPaths.push(filePath);
				return { opened: true, path: filePath };
			}
		});

		const byPath = await service.chooseSource({ id: "chemical", path: xlsxPath });
		assert.deepEqual(byPath, { configured: true });

		const opened = await service.openSource({ id: "chemical" });
		assert.deepEqual(opened, { opened: true, path: xlsxPath });
		assert.deepEqual(openedPaths, [xlsxPath]);

		const byUpload = await service.chooseSource({
			id: "biological",
			fileName: "bio.xlsx",
			contentBase64: xlsxBuffer.toString("base64")
		});
		assert.deepEqual(byUpload, { configured: true });

		const found = await service.search({ kind: "biological" });
		assert.equal(found.total, 2);

		await assert.rejects(
			() => service.chooseSource({ id: "cells", fileName: "bad.xlsx", contentBase64: Buffer.from("not-a-zip").toString("base64") }),
			/.+/
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("未配置清单时工具返回清晰引导文案", () => {
	const summary = formatReagentSearchSummary({
		total: 0,
		offset: 0,
		records: [],
		sources: [
			{ id: "chemical", label: "化学试剂", configured: false, count: 0 },
			{ id: "biological", label: "生物试剂", configured: false, count: 0 },
			{ id: "cells", label: "细胞", configured: false, count: 0 }
		]
	});
	assert.match(summary, /尚未关联任何试剂清单/);
});
