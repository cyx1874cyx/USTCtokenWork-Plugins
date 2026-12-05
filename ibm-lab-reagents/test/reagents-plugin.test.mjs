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
import { genericRecordStableKey, inferHeuristicSchema, recordUsedStatus, validateSchema } from "../lib/generic-catalog.js";
import { parseGenericWorkbook, isSectionHeading } from "../lib/generic-workbook.js";
import { classifyStock, parseQuantity } from "../lib/stock.js";
import { LabCloudProvider, validateCloudEndpoint } from "../lib/lab-cloud-provider.js";
import { ReagentsBackend } from "../lib/service.js";
import { createReagentSearchToolDefinition, formatReagentSearchSummary } from "../lib/tool-core.js";

async function createCasDateWorkbookBuffer() {
	const zip = new JSZip();
	zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="CAS表" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
	zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);
	zip.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs>
</styleSheet>`);
	zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>名称</t></is></c>
      <c r="B1" t="inlineStr"><is><t>CAS</t></is></c>
    </row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>乙醇</t></is></c>
      <c r="B2" s="1"><v>20000</v></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>甲醇</t></is></c>
      <c r="B3" t="inlineStr"><is><t>67-56-1</t></is></c>
    </row>
  </sheetData>
</worksheet>`);
	return zip.generateAsync({ type: "nodebuffer" });
}

async function createCustomWorkbookBuffer(extraTopRow = false) {
	const zip = new JSZip();
	zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="样品与耗材" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
	zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);
	const topInsert = extraTopRow ? `
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>S-000</t></is></c>
      <c r="B2" t="inlineStr"><is><t>新增对照样</t></is></c>
      <c r="C2" t="inlineStr"><is><t>缓冲液</t></is></c>
      <c r="D2" t="inlineStr"><is><t>4℃冰箱-顶层</t></is></c>
      <c r="E2" t="inlineStr"><is><t>充足</t></is></c>
    </row>` : "";
	const r1 = extraTopRow ? 3 : 2;
	const r2 = extraTopRow ? 4 : 3;
	zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="inlineStr"><is><t>编号</t></is></c>
      <c r="B1" t="inlineStr"><is><t>物料名称</t></is></c>
      <c r="C1" t="inlineStr"><is><t>分类</t></is></c>
      <c r="D1" t="inlineStr"><is><t>存放柜位</t></is></c>
      <c r="E1" t="inlineStr"><is><t>余量状态</t></is></c>
    </row>${topInsert}
    <row r="${r1}">
      <c r="A${r1}" t="inlineStr"><is><t>S-001</t></is></c>
      <c r="B${r1}" t="inlineStr"><is><t>重组蛋白 A</t></is></c>
      <c r="C${r1}" t="inlineStr"><is><t>蛋白</t></is></c>
      <c r="D${r1}" t="inlineStr"><is><t>-80℃冰箱-A2</t></is></c>
      <c r="E${r1}" t="inlineStr"><is><t>5 管</t></is></c>
    </row>
    <row r="${r2}">
      <c r="A${r2}" t="inlineStr"><is><t>S-002</t></is></c>
      <c r="B${r2}" t="inlineStr"><is><t>聚丙烯离心管 15mL</t></is></c>
      <c r="C${r2}" t="inlineStr"><is><t>耗材</t></is></c>
      <c r="D${r2}" t="inlineStr"><is><t>东墙耗材架-3层</t></is></c>
      <c r="E${r2}" t="inlineStr"><is><t>已用完</t></is></c>
    </row>
  </sheetData>
</worksheet>`);
	return zip.generateAsync({ type: "nodebuffer" });
}

function createFakeContext() {
	return { get() { return undefined; } };
}

test("收藏夹按课题隔离持久化与摘要格式化", () => {
	const memory = new Map();
	const storage = {
		getItem: key => memory.get(key) ?? null,
		setItem: (key, value) => memory.set(key, value)
	};
	assert.equal(favoritesStorageKey("proj-1"), "ibm-lab:reagents-favorites:proj-1");
	const next = toggleFavoriteId(new Set(), "rec:abc");
	saveFavoriteReagentIds("proj-1", next, storage);
	assert.deepEqual([...loadFavoriteReagentIds("proj-1", storage)], ["rec:abc"]);
	assert.equal(loadFavoriteReagentIds("proj-2", storage).size, 0);

	const text = formatReagentClipboardText({
		title: "重组蛋白 A",
		badges: [{ label: "编号", value: "S-001" }, { label: "分类", value: "蛋白" }],
		location: "-80℃冰箱-A2",
		statusText: "5 管"
	});
	assert.match(text, /名称：重组蛋白 A/);
	assert.match(text, /编号：S-001/);
	assert.match(text, /存放位置：-80℃冰箱-A2/);
	const explicit = formatReagentClipboardText({
		title: "甲醇",
		values: { CAS: "67-56-1", 货号: "M-001", 存放位置: "通风柜-A" },
		badges: []
	});
	assert.match(explicit, /CAS：67-56-1/);
	assert.match(explicit, /货号：M-001/);
	assert.match(explicit, /存放位置：通风柜-A/);
	assert.equal(formatSourceTime(""), "");

	const room1 = genericRecordStableKey({ sourceLabel: "清单", sheet: "房间一", values: { 名称: "乙醇", CAS: "64-17-5" } });
	const room2 = genericRecordStableKey({ sourceLabel: "清单", sheet: "房间二", values: { 名称: "乙醇", CAS: "64-17-5" } });
	assert.notEqual(room1, room2);
});

test("Schema 校验会过滤模型幻觉列名并保留启发式兜底", () => {
	const cols = ["编号", "物料名称", "分类", "存放柜位", "余量状态"];
	const heuristic = inferHeuristicSchema(cols, []);
	assert.equal(heuristic.titleColumn, "物料名称");
	assert.equal(heuristic.locationColumn, "存放柜位");

	const validated = validateSchema({
		mode: "agent",
		summary: "自定义实验室样品与耗材清单",
		titleColumn: "不存在的列",
		badgeColumns: ["编号", "编造列", "分类"],
		locationColumn: "存放柜位",
		statusColumn: "余量状态",
		filterColumns: ["分类", "不存在筛选列"]
	}, cols, heuristic);
	assert.equal(validated.mode, "agent");
	assert.equal(validated.titleColumn, "物料名称");
	assert.deepEqual(validated.badgeColumns, ["编号", "分类"]);
	assert.deepEqual(validated.filterColumns, ["分类"]);
});

test("数量/库存列中的数字 1 不会被误判为已用完", () => {
	assert.equal(recordUsedStatus({ 库存: "1" }, "1", "库存"), false);
	assert.equal(recordUsedStatus({ 数量: "1" }, "1", "数量"), false);
	assert.equal(recordUsedStatus({ 已用完: "1" }, "1", "已用完"), true);
	assert.equal(recordUsedStatus({ 状态: "已用完" }, "已用完", "状态"), true);
});

test("开放通用模式支持任意结构 Excel 导入、Agent 探索、行号顺移收藏与移除", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-generic-"));
	try {
		const xlsxBuffer = await createCustomWorkbookBuffer(false);
		const xlsxPath = join(dir, "custom-inventory.xlsx");
		writeFileSync(xlsxPath, xlsxBuffer);

		const openedPaths = [];
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			openWithOs: async filePath => {
				openedPaths.push(filePath);
				return { opened: true, path: filePath };
			},
			explorer: async (_ctx, { columns }) => ({
				upgraded: true,
				reason: "ok",
				schema: {
					mode: "agent",
					summary: "包含蛋白样品与离心管耗材的通用库存表",
					titleColumn: columns[1],
					badgeColumns: [columns[0], columns[2]],
					locationColumn: columns[3],
					statusColumn: columns[4],
					filterColumns: [columns[2]]
				}
			})
		});

		const imported = await service.chooseSource({ path: xlsxPath });
		assert.equal(imported.configured, true);
		assert.equal(imported.count, 2);
		assert.equal(imported.schema.mode, "heuristic");

		const explored = await service.search({ op: "explore_schema", sourceId: imported.sourceId });
		assert.equal(explored.upgraded, true);
		assert.equal(explored.schema.mode, "agent");
		assert.match(explored.schema.summary, /蛋白样品/);

		const manual = await service.search({
			op: "update_schema",
			sourceId: imported.sourceId,
			schema: {
				titleColumn: imported.columns[1],
				badgeColumns: [imported.columns[0]],
				locationColumn: imported.columns[3],
				statusColumn: imported.columns[4],
				filterColumns: [imported.columns[2]]
			}
		});
		assert.equal(manual.updated, true);
		assert.equal(manual.schema.mode, "manual");

		const all = await service.search({});
		assert.equal(all.total, 2);
		assert.equal(all.records[0].title, "重组蛋白 A");
		assert.equal(all.availableFilters.length, 1);
		assert.equal(all.availableFilters[0].column, "分类");
		assert.equal(all.counts.all, 2);
		assert.equal(all.counts[imported.sourceId], 2);
		assert.ok(all.locations.includes("-80℃冰箱-A2"));

		const filtered = await service.search({ filters: { 分类: "耗材" } });
		assert.equal(filtered.total, 1);
		assert.equal(filtered.records[0].title, "聚丙烯离心管 15mL");

		// 旧面板仍可能传入 kind/location/status；新后端需要兼容而不是静默忽略。
		const byKind = await service.search({ kind: imported.sourceId });
		assert.equal(byKind.total, 2);
		const byLocation = await service.search({ location: "-80℃冰箱-A2" });
		assert.equal(byLocation.total, 1);
		assert.equal(byLocation.records[0].title, "重组蛋白 A");
		const used = await service.search({ status: "used" });
		assert.equal(used.total, 1);
		assert.equal(used.records[0].title, "聚丙烯离心管 15mL");
		const unmarked = await service.search({ status: "unmarked" });
		assert.equal(unmarked.total, 1);
		assert.equal(unmarked.records[0].title, "重组蛋白 A");
		const emptyStock = await service.search({ stockLevel: "empty" });
		assert.equal(emptyStock.total, 1);
		assert.equal(emptyStock.records[0].title, "聚丙烯离心管 15mL");
		const normalStock = await service.search({ stockLevel: "normal" });
		assert.equal(normalStock.total, 1);
		assert.equal(normalStock.records[0].title, "重组蛋白 A");
		assert.equal((await service.search({ stockLevel: "low" })).total, 0);

		// 顶部插入新行后，stableKey 收藏仍精确命中“重组蛋白 A”
		const proteinKey = reagentFavoriteKey(all.records[0]);
		writeFileSync(xlsxPath, await createCustomWorkbookBuffer(true));
		const afterShift = await service.search({ ids: [proteinKey], refresh: true });
		assert.equal(afterShift.total, 1);
		assert.equal(afterShift.records[0].title, "重组蛋白 A");
		assert.equal(afterShift.records[0].row, 3);

		const cleared = await service.search({
			op: "update_schema",
			sourceId: imported.sourceId,
			schema: { titleColumn: imported.columns[1], badgeColumns: [], filterColumns: [] }
		});
		assert.deepEqual(cleared.schema.badgeColumns, []);
		assert.deepEqual(cleared.schema.filterColumns, []);
		const afterClear = await service.search({ sourceId: imported.sourceId });
		assert.deepEqual(afterClear.availableFilters, []);

		const opened = await service.openSource({ id: imported.sourceId });
		assert.deepEqual(opened, { opened: true, path: xlsxPath });
		assert.deepEqual(openedPaths, [xlsxPath]);

		const tool = createReagentSearchToolDefinition(service);
		const toolRes = await tool.execute({ query: "离心管" });
		assert.equal(toolRes.ok, true);
		assert.match(toolRes.text, /聚丙烯离心管 15mL/);

		const removed = await service.search({ op: "remove_source", sourceId: imported.sourceId });
		assert.equal(removed.removed, true);
		const empty = await service.search({});
		assert.equal(empty.total, 0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("库存语义解析数量、单位、用完关键词与低库存阈值", () => {
	assert.deepEqual(parseQuantity("3 瓶"), { value: 3, unit: "瓶" });
	assert.deepEqual(parseQuantity("500 mL"), { value: 500, unit: "mL" });
	assert.equal(parseQuantity("充足"), null);
	assert.equal(classifyStock({ statusText: "已用完" }).level, "empty");
	assert.equal(classifyStock({ statusText: "0 瓶" }).level, "empty");
	assert.equal(classifyStock({ statusText: "1 瓶", threshold: 1 }).level, "low");
	assert.equal(classifyStock({ statusText: "5 管", threshold: 1 }).level, "normal");
	assert.equal(classifyStock({ statusText: "充足", threshold: 1 }).level, "unknown");
	assert.equal(classifyStock({ values: { 数量: "2 盒" }, statusColumn: "数量", threshold: 2 }).level, "low");
	assert.equal(classifyStock({ statusText: "1", statusColumn: "库存", values: { 库存: "1" } }).level, "low");
	assert.equal(classifyStock({ values: { 已用完: "1", 数量: "5" } }).level, "empty");
	assert.equal(classifyStock({ statusText: "1", statusColumn: "数量", values: { 数量: "1", 已用完: "1" } }).level, "empty");
	assert.equal(classifyStock({ values: { 已用完: "0", 数量: "5" } }).level, "normal");
	assert.equal(classifyStock({ statusText: "500mL", statusColumn: "规格", values: { 规格: "500mL", 数量: "0" } }).level, "empty");
	assert.equal(classifyStock({ statusText: "500mL", statusColumn: "规格", values: { 规格: "500mL" } }).level, "unknown");
	assert.equal(recordUsedStatus({ 库存: "1" }, "1", "库存"), false);
	assert.equal(recordUsedStatus({ 已用完: "1" }, "1", "已用完"), true);
});

test("解析诊断会标记 CAS 日期并返回 warnings", async () => {
	const parsed = await parseGenericWorkbook(await createCasDateWorkbookBuffer(), {
		id: "cas-date",
		label: "CAS 表",
		fileName: "cas-date.xlsx"
	});
	assert.equal(parsed.records[0].title, undefined);
	assert.equal(parsed.records[0].values["CAS"], "1954-10-03");
	assert.equal(parsed.records[0].casAsDate, true);
	assert.equal(parsed.records[1].casAsDate, undefined);
	assert.match(parsed.warnings.join("\n"), /CAS 列有 1 个单元格被 Excel 识别为日期/);
});

test("Agent 探索期间保存的手动映射不会被过期结果覆盖", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-schema-race-"));
	try {
		const xlsxPath = join(dir, "race.xlsx");
		writeFileSync(xlsxPath, await createCustomWorkbookBuffer(false));
		let imported;
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			explorer: async () => {
				await service.search({
					op: "update_schema",
					sourceId: imported.sourceId,
					schema: { titleColumn: imported.columns[1], badgeColumns: [], filterColumns: [] }
				});
				return {
					upgraded: true,
					reason: "ok",
					schema: {
						mode: "agent",
						titleColumn: imported.columns[0],
						badgeColumns: [imported.columns[0]],
						filterColumns: [imported.columns[2]]
					}
				};
			}
		});
		imported = await service.chooseSource({ path: xlsxPath });
		const explored = await service.search({ op: "explore_schema", sourceId: imported.sourceId });
		assert.equal(explored.upgraded, false);
		assert.equal(explored.reason, "schema-changed");
		const latest = await service.search({ sourceId: imported.sourceId });
		assert.equal(latest.sources[0].schema.mode, "manual");
		assert.deepEqual(latest.sources[0].schema.badgeColumns, []);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("旧版三分类 id 的 choose_source 仍映射为中文来源标签", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-legacy-id-"));
	try {
		const xlsxPath = join(dir, "legacy-inventory.xlsx");
		writeFileSync(xlsxPath, await createCustomWorkbookBuffer(false));
		const service = new ReagentsBackend(createFakeContext(), { reagentsRoot: join(dir, "store") });
		const imported = await service.chooseSource({ id: "chemical", path: xlsxPath });
		assert.equal(imported.configured, true);
		assert.equal(imported.sourceId, "chemical");
		assert.equal(imported.label, "化学试剂");
		const result = await service.search({ kind: "chemical" });
		assert.equal(result.total, 2);
		assert.equal(result.counts.chemical, 2);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("实验室云端库存协议支持按姓名匹配与云端检索，并校验 HTTPS/本机地址", async () => {
	assert.throws(() => validateCloudEndpoint("http://evil.example.com/api"), /HTTPS/);
	assert.equal(validateCloudEndpoint("http://127.0.0.1:8787/api/"), "http://127.0.0.1:8787/api");

	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-cloud-"));
	try {
		const requests = [];
		const fakeFetch = async (url, init) => {
			requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
			if (url.endsWith("/auth/match")) {
				const body = JSON.parse(init.body);
				const matched = body.userName === "张三";
				return {
					ok: true,
					status: 200,
					json: async () => matched
						? { matched: true, labName: "微尺度课题组库存", role: "member", accessToken: "tok-123" }
						: { matched: false, message: "不在实验室成员名单中" }
				};
			}
			if (url.endsWith("/search")) {
				return {
					ok: true,
					status: 200,
					json: async () => ({
						total: 1,
						offset: 0,
						limit: 50,
						labName: "微尺度课题组库存",
						records: [{
							id: "srv-88",
							title: "钯碳催化剂 (10%)",
							badges: [{ label: "CAS", value: "7440-05-3" }],
							location: "手套箱-B2",
							statusText: "25g 剩余"
						}]
					})
				};
			}
			throw new Error(`unexpected ${url}`);
		};

		let currentIdentity = { userName: "访客李四" };
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			fetchImpl: fakeFetch,
			resolveIdentity: async () => currentIdentity
		});

		await service.search({ op: "cloud_config", endpoint: "https://lab.ustc.edu.cn/api/reagents", labName: "微尺度课题组库存" });

		const denied = await service.search({ op: "cloud_status" });
		assert.equal(denied.matched, false);

		currentIdentity = { userName: "张三" };
		const allowed = await service.search({ op: "cloud_status" });
		assert.equal(allowed.matched, true);
		assert.equal(allowed.labName, "微尺度课题组库存");
		assert.equal(allowed.accessToken, undefined); // 不向前端暴露服务端 accessToken

		const cloudRes = await service.search({ op: "cloud_search", userName: "张三", query: "钯碳" });
		assert.equal(cloudRes.mode, "cloud");
		assert.equal(cloudRes.total, 1);
		assert.equal(cloudRes.records[0].title, "钯碳催化剂 (10%)");
		const searchReq = requests.find(r => r.url.endsWith("/search"));
		assert.equal(searchReq.headers.Authorization, "Bearer tok-123");

		// 助手工具在无本地清单时自动走已认证的云端库存（auto 与 cloud 均可用）
		const tool = createReagentSearchToolDefinition(service);
		const toolAuto = await tool.execute({ query: "钯碳" });
		assert.equal(toolAuto.ok, true);
		assert.match(toolAuto.text, /钯碳催化剂/);
		const toolCloud = await tool.execute({ scope: "cloud", query: "钯碳" });
		assert.equal(toolCloud.ok, true);
		assert.match(toolCloud.text, /微尺度课题组库存/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("未配置云端地址时默认使用实验室服务器", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-default-cloud-"));
	try {
		const requests = [];
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			resolveIdentity: async () => ({ userName: "张三", email: "zhangsan@mail.ustc.edu.cn" }),
			fetchImpl: async (url, init) => {
				requests.push({ url, body: JSON.parse(init.body) });
				if (url.endsWith("/auth/match")) {
					return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存", accessToken: "tok-default" }) };
				}
				return { ok: true, status: 200, json: async () => ({ total: 0, records: [] }) };
			}
		});
		const status = await service.search({ op: "cloud_status" });
		assert.equal(status.matched, true);
		assert.equal(status.endpoint, "https://polyprodrug.icu/reagents-api");
		assert.equal(requests[0].url, "https://polyprodrug.icu/reagents-api/auth/match");
		assert.equal(requests[0].body.gid, undefined);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("云端域名被网络拦截时回退到固定 IP 并校验证书域名", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-direct-fallback-"));
	try {
		let fetchCalls = 0;
		const directCalls = [];
		const provider = new LabCloudProvider(dir, {
			fetchImpl: async () => {
				fetchCalls += 1;
				throw new TypeError("fetch failed");
			},
			directRequest: async (url, init) => {
				directCalls.push({ url, init });
				if (url.endsWith("/auth/match")) {
					return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存", accessToken: "tok-direct" }) };
				}
				return { ok: true, status: 200, json: async () => ({ total: 1, records: [{ id: "cloud-1", title: "无水乙醇" }] }) };
			}
		});
		const status = await provider.matchUser({ userName: "张三", email: "zhangsan@mail.ustc.edu.cn" });
		assert.equal(status.matched, true);
		assert.equal(fetchCalls, 1);
		assert.equal(directCalls.length, 1);
		assert.equal(directCalls[0].url, "https://polyprodrug.icu/reagents-api/auth/match");
		assert.equal(JSON.parse(directCalls[0].init.body).email, "zhangsan@mail.ustc.edu.cn");

		const result = await provider.search({ userName: "张三", email: "zhangsan@mail.ustc.edu.cn", query: "乙醇" });
		assert.equal(result.total, 1);
		assert.equal(fetchCalls, 1);
		assert.equal(directCalls.length, 2);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("直连超时后域名重试使用新的超时信号", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-direct-retry-signal-"));
	try {
		let fetchCalls = 0;
		let directCalls = 0;
		const provider = new LabCloudProvider(dir, {
			fetchImpl: async (url, init) => {
				fetchCalls += 1;
				if (fetchCalls === 1) throw new TypeError("fetch failed");
				assert.equal(init.signal?.aborted, false);
				return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存" }) };
			},
			directRequest: async () => {
				directCalls += 1;
				if (directCalls === 1) {
					return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存" }) };
				}
				throw new Error("实验室云端请求超时");
			}
		});
		const first = await provider.matchUser({ userName: "张三", force: true });
		assert.equal(first.matched, true);
		assert.equal(provider.preferDirect, true);

		const second = await provider.matchUser({ userName: "张三", force: true });
		assert.equal(second.matched, true);
		assert.equal(fetchCalls, 2);
		assert.equal(directCalls, 2);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("自定义云端地址不会走固定 IP 回退", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-no-direct-fallback-"));
	try {
		let directCalls = 0;
		const provider = new LabCloudProvider(dir, {
			fetchImpl: async () => { throw new TypeError("fetch failed"); },
			directRequest: async () => {
				directCalls += 1;
				return { ok: true, status: 200, json: async () => ({ matched: true }) };
			}
		});
		await provider.setConfig({ endpoint: "https://lab.ustc.edu.cn/api/reagents" });
		const status = await provider.matchUser({ userName: "张三" });
		assert.equal(status.matched, false);
		assert.match(status.error, /连接实验室库存服务器失败/);
		assert.equal(directCalls, 0);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("云端检索透传 sourceId 并返回 Excel 文件来源列表", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-cloud-sources-"));
	try {
		const requests = [];
		const provider = new LabCloudProvider(dir, {
			fetchImpl: async (url, init) => {
				requests.push({ url, body: JSON.parse(init.body) });
				if (url.endsWith("/auth/match")) {
					return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存" }) };
				}
				return {
					ok: true,
					status: 200,
					json: async () => ({
						total: 1,
						sources: [{ id: "cloud-file-x", label: "iBM-化学试剂清单.xlsx", count: 1203 }],
						records: [{ id: "cloud-1", title: "无水乙醇", fileName: "iBM-化学试剂清单.xlsx", sourceLabel: "化学试剂" }]
					})
				};
			}
		});
		const result = await provider.search({ userName: "张三", sourceId: "cloud-file-x" });
		assert.equal(result.sources.length, 1);
		assert.equal(result.sources[0].label, "iBM-化学试剂清单.xlsx");
		assert.equal(result.sources[0].count, 1203);
		assert.equal(result.records[0].fileName, "iBM-化学试剂清单.xlsx");
		const searchRequest = requests.find(item => item.url.endsWith("/search"));
		assert.equal(searchRequest.body.sourceId, "cloud-file-x");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("旧版云端服务端未识别 stockLevel 时明确提示升级", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-cloud-stock-legacy-"));
	try {
		const provider = new LabCloudProvider(dir, {
			fetchImpl: async url => {
				if (url.endsWith("/auth/match")) {
					return { ok: true, status: 200, json: async () => ({ matched: true, labName: "iBM Lab 实验室库存" }) };
				}
				return { ok: true, status: 200, json: async () => ({ total: 2, records: [{ id: "cloud-1", title: "A", statusText: "1 瓶" }, { id: "cloud-2", title: "B", statusText: "5 瓶" }] }) };
			}
		});
		await assert.rejects(
			() => provider.search({ userName: "张三", stockLevel: "low" }),
			/不支持库存状态筛选.*升级/
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("浏览器重复上传同名清单保留相同收藏 stableKey（不受随机存储前缀影响）", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-upload-key-"));
	try {
		const buf = await createCustomWorkbookBuffer(false);
		const service = new ReagentsBackend(createFakeContext(), { reagentsRoot: join(dir, "store") });
		const first = await service.chooseSource({ fileName: "实验室常用表.xlsx", contentBase64: buf.toString("base64") });
		const firstKey = (await service.search({})).records[0].stableKey;

		await service.search({ op: "remove_source", sourceId: first.sourceId });
		await service.chooseSource({ fileName: "实验室常用表.xlsx", contentBase64: buf.toString("base64") });
		const matched = await service.search({ ids: [firstKey] });
		assert.equal(matched.total, 1);
		assert.equal(matched.records[0].stableKey, firstKey);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("通用解析保留仅有名称的条目，且空表头列不会让数据行顶替表头", async () => {
	const zip = new JSZip();
	zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`);
	zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`);
	const cell = (ref, text) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;
	zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1">${cell("A1", "名称")}${cell("B1", "CAS")}</row>
<row r="2">${cell("A2", "乙醇")}</row>
<row r="3">${cell("A3", "丙酮")}${cell("B3", "67-64-1")}${cell("C3", "瓶")}</row>
</sheetData></worksheet>`);
	const parsed = await parseGenericWorkbook(await zip.generateAsync({ type: "nodebuffer" }), { id: "t", label: "t", fileName: "t.xlsx" });
	assert.deepEqual(parsed.records.map(r => r.values["名称"]), ["乙醇", "丙酮"]);
	assert.equal(parsed.records[0].values["分区"], undefined);
	assert.equal(parsed.records[1].values["第 3 列"], "瓶");
	assert.equal(isSectionHeading("乙醇"), false);
	assert.equal(isSectionHeading("-20℃冰箱"), true);
});

test("收藏身份不含库存字段；探索期间导入或移除清单不会被过期配置覆盖", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-race-"));
	try {
		const pathA = join(dir, "a.xlsx");
		const pathB = join(dir, "b.xlsx");
		writeFileSync(pathA, await createCustomWorkbookBuffer(false));
		writeFileSync(pathB, await createCustomWorkbookBuffer(false));

		let release;
		const gate = new Promise(resolve => { release = resolve; });
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			explorer: async (_ctx, { heuristicSchema }) => {
				await gate;
				return { upgraded: true, reason: "ok", schema: { ...heuristicSchema, mode: "agent", summary: "探索完成" } };
			}
		});

		const a = await service.chooseSource({ path: pathA });

		// A 正在探索时，导入 B；再让探索完成：B 不能丢。
		const exploring = service.search({ op: "explore_schema", sourceId: a.sourceId });
		const b = await service.chooseSource({ path: pathB });
		release();
		const explored = await exploring;
		assert.equal(explored.upgraded, true);
		const sources = (await service.search({})).sources.map(s => s.id).sort();
		assert.deepEqual(sources, [a.sourceId, b.sourceId].sort());

		// 探索期间 A 被移除：过期结果不得把 A 复活。
		let release2;
		const gate2 = new Promise(resolve => { release2 = resolve; });
		const svc2 = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			explorer: async (_ctx, { heuristicSchema }) => {
				await gate2;
				return { upgraded: true, reason: "ok", schema: { ...heuristicSchema, mode: "agent" } };
			}
		});
		const racing = svc2.search({ op: "explore_schema", sourceId: a.sourceId });
		await svc2.search({ op: "remove_source", sourceId: a.sourceId });
		release2();
		assert.equal((await racing).reason, "source-changed");
		assert.deepEqual((await svc2.search({})).sources.map(s => s.id), [b.sourceId]);

		// 库存数量变化后，同一文件内同一试剂的收藏键保持不变。
		const beforeStock = (await svc2.search({ sourceId: b.sourceId })).records.find(r => r.title === "重组蛋白 A");
		assert.equal(beforeStock.statusText, "5 管");
		const stockZip = await createCustomWorkbookBuffer(false);
		const changed = (await JSZip.loadAsync(stockZip));
		const sheet = await changed.file("xl/worksheets/sheet1.xml").async("string");
		changed.file("xl/worksheets/sheet1.xml", sheet.replace("5 管", "2 管"));
		writeFileSync(pathB, await changed.generateAsync({ type: "nodebuffer" }));
		const after = (await svc2.search({ sourceId: b.sourceId, refresh: true })).records.find(r => r.title === "重组蛋白 A");
		assert.equal(after.statusText, "2 管");
		assert.equal(after.stableKey, beforeStock.stableKey);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("同名不同 userId/email 的云端鉴权缓存严格隔离，且旧版 sources.json 迁移保留 legacyStableKey 收藏兼容", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-auth-legacy-"));
	try {
		const authCalls = [];
		const fakeFetch = async (url, init) => {
			const body = JSON.parse(init.body);
			if (url.endsWith("/auth/match")) {
				authCalls.push(body);
				const ok = body.userName === "张三" && body.userId === "u-member";
				return {
					ok: true,
					status: 200,
					json: async () => (ok ? { matched: true, labName: "课题组", accessToken: "secret-member-tok" } : { matched: false })
				};
			}
			throw new Error("should not reach /search for unauthorized namesake");
		};
		const service = new ReagentsBackend(createFakeContext(), { reagentsRoot: join(dir, "store"), fetchImpl: fakeFetch });
		await service.search({ op: "cloud_config", endpoint: "https://lab.ustc.edu.cn/api/reagents" });

		const member = await service.search({ op: "cloud_status", userName: "张三", userId: "u-member" });
		assert.equal(member.matched, true);

		// 同名不同 userId 不得复用已授权缓存或凭证
		const namesake = await service.search({ op: "cloud_status", userName: "张三", userId: "u-outsider" });
		assert.equal(namesake.matched, false);
		assert.equal(authCalls.length, 2);
		await assert.rejects(() => service.search({ op: "cloud_search", userName: "张三", userId: "u-outsider", query: "乙醇" }), /未匹配/);
		await assert.rejects(() => service.search({ op: "cloud_search", query: "乙醇" }), /未匹配|尚未获取/);

		// 旧版 sources.json 迁移后，原有 v0.1.0 收藏键仍可命中
		const zip = new JSZip();
		zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="药品柜A" sheetId="1" r:id="rId1"/></sheets></workbook>`);
		zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`);
		zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
<row r="1"><c r="A1" t="inlineStr"><is><t>药品名称</t></is></c><c r="B1" t="inlineStr"><is><t>CAS</t></is></c><c r="C1" t="inlineStr"><is><t>货号</t></is></c><c r="D1" t="inlineStr"><is><t>规格</t></is></c><c r="E1" t="inlineStr"><is><t>品牌</t></is></c><c r="F1" t="inlineStr"><is><t>存放位置</t></is></c></row>
<row r="2"><c r="A2" t="inlineStr"><is><t>无水乙醇</t></is></c><c r="B2" t="inlineStr"><is><t>64-17-5</t></is></c><c r="C2" t="inlineStr"><is><t>E111991</t></is></c><c r="D2" t="inlineStr"><is><t>500mL</t></is></c><c r="E2" t="inlineStr"><is><t>阿拉丁</t></is></c><c r="F2" t="inlineStr"><is><t>防爆柜-1层</t></is></c></row>
</sheetData></worksheet>`);
		const legacyXlsx = join(dir, "legacy-chem.xlsx");
		writeFileSync(legacyXlsx, await zip.generateAsync({ type: "nodebuffer" }));
		const legacyStore = join(dir, "legacy-store");
		const legacySvc = new ReagentsBackend(createFakeContext(), { reagentsRoot: legacyStore });
		const { mkdirSync } = await import("node:fs");
		mkdirSync(legacyStore, { recursive: true });
		writeFileSync(join(legacyStore, "sources.json"), JSON.stringify({ version: 1, sources: [{ id: "chemical", path: legacyXlsx }] }));

		const legacyKey = ["chemical", "无水乙醇", "64-17-5", "e111991", "500ml", "阿拉丁", "防爆柜-1层"].join("\u001f");
		const matchedLegacy = await legacySvc.search({ ids: [legacyKey] });
		assert.equal(matchedLegacy.total, 1);
		assert.equal(matchedLegacy.records[0].title, "无水乙醇");
		assert.equal(matchedLegacy.records[0].legacyStableKey, legacyKey);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("鉴权进行中切换云端服务器地址时拒绝复用旧服务器凭证", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-endpoint-race-"));
	try {
		let releaseAuth;
		const authGate = new Promise(resolve => { releaseAuth = resolve; });
		const searchUrls = [];
		const fakeFetch = async (url) => {
			if (url.endsWith("/auth/match")) {
				await authGate;
				return {
					ok: true,
					status: 200,
					json: async () => ({ matched: true, labName: "A", accessToken: "token-for-A" })
				};
			}
			searchUrls.push(url);
			throw new Error("should not call /search after endpoint switch");
		};
		const service = new ReagentsBackend(createFakeContext(), { reagentsRoot: join(dir, "store"), fetchImpl: fakeFetch });
		await service.search({ op: "cloud_config", endpoint: "https://server-a.example.com/api" });

		const pendingSearch = service.search({ op: "cloud_search", userName: "张三", query: "乙醇" });
		await service.search({ op: "cloud_config", endpoint: "https://server-b.example.com/api" });
		releaseAuth();

		await assert.rejects(() => pendingSearch, /配置已变更/);
		assert.deepEqual(searchUrls, []);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("云端检索实时读取宿主登录态，登出或切号后不残留旧成员凭证，显式 userName 覆盖不混入旧 userId", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-host-identity-"));
	try {
		let currentHostAccount = { userName: "张三", userId: "u-member" };
		const receivedAuth = [];
		const fakeFetch = async (url, init) => {
			const body = JSON.parse(init.body);
			if (url.endsWith("/auth/match")) {
				receivedAuth.push(body);
				const ok = body.userId === "u-member";
				return { ok: true, status: 200, json: async () => (ok ? { matched: true, labName: "A", accessToken: "tok-member" } : { matched: false }) };
			}
			if (url.endsWith("/search")) {
				return { ok: true, status: 200, json: async () => ({ total: 1, records: [{ id: "c1", title: "受保护试剂" }] }) };
			}
			throw new Error(`unexpected ${url}`);
		};
		const service = new ReagentsBackend(createFakeContext(), {
			reagentsRoot: join(dir, "store"),
			fetchImpl: fakeFetch,
			resolveIdentity: async () => currentHostAccount
		});
		await service.search({ op: "cloud_config", endpoint: "https://lab.example.com/api" });

		// 1) 宿主当前为成员时，无参 cloud_search 可正常检索
		const okRes = await service.search({ op: "cloud_search", query: "受保护" });
		assert.equal(okRes.total, 1);

		// 2) 宿主登出或切为非成员后（即使未再调 cloud_status），无参 cloud_search 立即被拒
		currentHostAccount = null;
		await assert.rejects(() => service.search({ op: "cloud_search", query: "受保护" }), /尚未获取|未匹配/);

		currentHostAccount = { userName: "外部人员", userId: "u-out" };
		await assert.rejects(() => service.search({ op: "cloud_search", query: "受保护" }), /未匹配/);

		// 3) 宿主为非成员时，即使请求体试图伪造传入成员 userName 也会被宿主权威身份覆盖拒绝
		currentHostAccount = { userName: "外部人员", userId: "u-out" };
		await assert.rejects(() => service.search({ op: "cloud_search", userName: "张三", userId: "u-member", query: "受保护" }), /未匹配/);
		const lastAuth = receivedAuth.at(-1);
		assert.equal(lastAuth.userName, "外部人员");
		assert.equal(lastAuth.userId, "u-out");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("宿主 oidcAccounts 经 authorizedFetch 自动提取科大 UserInfo（sub/email/name/affiliation）并在 accounts-changed 时自动失效", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-reagents-ustc-oidc-"));
	try {
		const listeners = [];
		let signedIn = true;
		let userinfoCalls = 0;
		const fakeOidcAccounts = {
			async status(profileId) {
				assert.equal(profileId, "ustc");
				return signedIn
					? { state: "connected", userName: "张三", affiliation: "化学与材料科学学院" }
					: { state: "signed_out" };
			},
			async identityToken() {
				const err = new Error("unavailable");
				err.code = "oidc_identity_token_unavailable";
				throw err;
			},
			async authorizedFetch(profileId, url) {
				assert.equal(profileId, "ustc");
				assert.equal(url, "https://id.ustc.edu.cn/oidc/userinfo");
				userinfoCalls += 1;
				return {
					ok: true,
					status: 200,
					json: async () => ({
						sub: "ustc-sub-20260001",
						name: "张三",
						email: "zhangsan@mail.ustc.edu.cn",
						email_verified: true,
						gid: "SA24000001"
					})
				};
			}
		};
		const ctx = {
			get(name) { return name === "oidcAccounts" ? fakeOidcAccounts : undefined; },
			on(event, fn) { if (event === "oidc/accounts-changed") listeners.push(fn); return () => {}; },
			effect() {}
		};

		const matchBodies = [];
		const fakeFetch = async (url, init) => {
			const body = JSON.parse(init.body);
			if (url.endsWith("/auth/match")) {
				matchBodies.push(body);
				const ok = body.email === "zhangsan@mail.ustc.edu.cn" && body.sub === "ustc-sub-20260001";
				return { ok: true, status: 200, json: async () => (ok ? { matched: true, labName: "微尺度实验室", accessToken: "tok-ustc" } : { matched: false }) };
			}
			return { ok: true, status: 200, json: async () => ({ total: 1, records: [{ id: "r1", title: "氘代氯仿" }] }) };
		};

		const service = new ReagentsBackend(ctx, { reagentsRoot: join(dir, "store"), fetchImpl: fakeFetch });
		await service.search({ op: "cloud_config", endpoint: "https://lab.ustc.edu.cn/api/reagents" });

		// 前端即使只传 userName（甚至不传），后端也会自动补全宿主权威 sub / email / affiliation
		const status = await service.search({ op: "cloud_status", userName: "张三" });
		assert.equal(status.matched, true);
		assert.equal(status.hostIdentity.email, "zhangsan@mail.ustc.edu.cn");
		assert.equal(status.hostIdentity.gid, undefined);
		assert.equal(status.hostIdentity.affiliation, "化学与材料科学学院");
		assert.equal(status.hostIdentity.hasSub, true);
		assert.equal(matchBodies[0].sub, "ustc-sub-20260001");
		assert.equal(matchBodies[0].email, "zhangsan@mail.ustc.edu.cn");
		assert.equal(matchBodies[0].gid, undefined);
		assert.equal(userinfoCalls, 1);

		// 缓存期内不重复请求 UserInfo
		const searchRes = await service.search({ op: "cloud_search", query: "氯仿" });
		assert.equal(searchRes.total, 1);
		assert.equal(userinfoCalls, 1);

		// 触发 oidc/accounts-changed 登出事件后立即清空 UserInfo 与云端鉴权缓存
		signedIn = false;
		for (const fn of listeners) fn({ profileID: "ustc", state: "signed_out" });
		const afterLogout = await service.search({ op: "cloud_status" });
		assert.equal(afterLogout.matched, false);
		assert.equal(afterLogout.hostIdentity, null);
		await assert.rejects(() => service.search({ op: "cloud_search", query: "氯仿" }), /尚未获取|未匹配/);

		// UserInfo 请求挂起期间发生登出事件：不得返回已登出账号的身份或放行检索
		signedIn = true;
		for (const fn of listeners) fn({ profileID: "ustc", state: "connected" });
		let releaseUserinfo;
		const userinfoGate = new Promise(resolve => { releaseUserinfo = resolve; });
		const origFetch = fakeOidcAccounts.authorizedFetch;
		fakeOidcAccounts.authorizedFetch = async (...args) => {
			await userinfoGate;
			return origFetch(...args);
		};
		const inFlightSearch = service.search({ op: "cloud_search", query: "氯仿" });
		await new Promise(resolve => setTimeout(resolve, 20));
		signedIn = false;
		for (const fn of listeners) fn({ profileID: "ustc", state: "signed_out" });
		releaseUserinfo();
		await assert.rejects(() => inFlightSearch, /已变更|尚未获取|未匹配/);

		// UserInfo 端点超时卡住时自动在有界时间内降级到 status 中的 userName/affiliation，不阻塞检索
		signedIn = true;
		for (const fn of listeners) fn({ profileID: "ustc", state: "connected" });
		fakeOidcAccounts.authorizedFetch = () => new Promise(() => {}); // 永久挂起模拟网络卡死
		const fallbackSvc = new ReagentsBackend(ctx, {
			reagentsRoot: join(dir, "store"),
			userinfoTimeoutMs: 60,
			fetchImpl: async (url, init) => {
				const body = JSON.parse(init.body);
				if (url.endsWith("/auth/match")) {
					return { ok: true, status: 200, json: async () => ({ matched: body.userName === "张三", labName: "局域网库存" }) };
				}
				return { ok: true, status: 200, json: async () => ({ total: 1, records: [{ id: "lan-1", title: "局域网试剂" }] }) };
			}
		});
		const fallbackStatus = await fallbackSvc.search({ op: "cloud_status" });
		assert.equal(fallbackStatus.matched, true);
		assert.equal(fallbackStatus.hostIdentity.userName, "张三");
		assert.equal(fallbackStatus.hostIdentity.affiliation, "化学与材料科学学院");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("未导入清单时工具返回清晰引导文案", () => {
	const summary = formatReagentSearchSummary({ mode: "generic", total: 0, offset: 0, records: [], sources: [] });
	assert.match(summary, /尚未导入任何本地试剂清单/);
});
