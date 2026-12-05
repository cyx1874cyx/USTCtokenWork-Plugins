/**
 * 旧版试剂面板的轻量兼容层。
 *
 * 新版 `@ibm-lab/reagents` 返回通用记录（title/badges/statusText/...）。
 * 当后端插件已加载、但前端插件 bundle 尚未接管页面时，母包仍可能渲染旧
 * `components-reagents.js`；这里把通用记录投影回旧面板需要的字段，避免列表为空。
 */

const LEGACY_KINDS = Object.freeze({ chemical: "化学试剂", biological: "生物试剂", cells: "细胞" });
const USED_MARK = /^(?:[√✓✔☑]|true|是|1)$/i;
const USED_TEXT = /(?:已?用完|没了|没有了|耗尽|缺货)/;

function text(value) {
	return String(value ?? "").trim();
}

function isUsedText(value, allowBooleanMark = false) {
	const raw = text(value);
	if (!raw) return false;
	if (/未用完|没用完/.test(raw)) return false;
	if (USED_TEXT.test(raw)) return true;
	return allowBooleanMark && USED_MARK.test(raw);
}

function findPair(record, pattern) {
	const values = record?.values && typeof record.values === "object" ? record.values : {};
	for (const [label, value] of Object.entries(values)) {
		if (pattern.test(label) && text(value)) return { label, value: text(value) };
	}
	const badges = Array.isArray(record?.badges) ? record.badges : [];
	for (const badge of badges) {
		if (pattern.test(text(badge?.label)) && text(badge?.value)) return { label: text(badge.label), value: text(badge.value) };
	}
	const fields = Array.isArray(record?.fields) ? record.fields : [];
	for (const field of fields) {
		if (pattern.test(text(field?.label)) && text(field?.value)) return { label: text(field.label), value: text(field.value) };
	}
	return null;
}

function fieldValue(record, pattern) {
	return findPair(record, pattern)?.value || "";
}

function hasDateNote(record, pattern) {
	const fields = Array.isArray(record?.fields) ? record.fields : [];
	return fields.some(field => pattern.test(text(field?.label)) && /日期/.test(text(field?.note)));
}

/** 将单条通用记录投影为旧面板字段；已有旧字段时保持原值。 */
export function adaptGenericReagentRecord(record) {
	if (!record || typeof record !== "object") return record;
	const values = record.values && typeof record.values === "object" ? record.values : {};
	const name = text(record.name) || text(record.title) || fieldValue(record, /^(?:药品名称|药品|名称|试剂名称|抗体名称|细胞名称|中文名|英文名|物料名称|品名|name|title)$/i) || "未命名条目";
	const cas = text(record.cas) || fieldValue(record, /^CAS(?:号)?$/i);
	const catalogNumber = text(record.catalogNumber) || fieldValue(record, /^(?:货号|产品编号|编号|试剂编号)$/);
	const spec = text(record.spec) || fieldValue(record, /^规格(?:型号)?$/);
	const brand = text(record.brand) || fieldValue(record, /^(?:品牌|厂家|生产商)$/);
	const location = text(record.location) || fieldValue(record, /^(?:位置|存放位置|存储位置|储存位置|库位)$/);
	// 通用后端的 statusText 可能来自规格等首个匹配列，显式的数量/库存列优先。
	const statusText = fieldValue(record, /^(?:数量|库存|库存数量|余量|状态|余量状态)$/) || text(record.statusText);
	const quantity = text(record.quantity) || statusText;
	// 布尔式标记只用于明确的“用完/used”列；数量/库存列里的数字 1 不算用完。
	const used = record.used === true || isUsedText(statusText, false) || Object.entries(values).some(([label, value]) => {
		if (!/(?:用完|used|库存|数量|余量|剩余|存量|状态)/i.test(label)) return false;
		return isUsedText(value, /用完|used/i.test(label));
	});
	const casAsDate = record.casAsDate === true || hasDateNote(record, /^CAS(?:号)?$/i);
	const kind = text(record.kind) || text(record.sourceId) || "";
	return {
		...record,
		name,
		cas,
		...(casAsDate ? { casAsDate: true } : {}),
		catalogNumber,
		spec,
		brand,
		location,
		quantity,
		unit: text(record.unit) || fieldValue(record, /^(?:单位|计量单位)$/),
		owner: text(record.owner) || fieldValue(record, /^(?:购买人|负责人)$/),
		date: text(record.date) || fieldValue(record, /^日期$/),
		used,
		usedMark: text(record.usedMark) || (used ? statusText : ""),
		kind,
		kindLabel: LEGACY_KINDS[kind] || text(record.sourceLabel) || kind
	};
}

/** 通用检索结果 → 旧面板结果。已是旧结构时原样返回。 */
export function adaptGenericReagentsResult(result) {
	if (!result || !Array.isArray(result.records)) return result;
	const allLegacy = result.records.every(record => record && typeof record.name === "string" && record.title === undefined);
	if (allLegacy && result.counts && Array.isArray(result.locations)) return result;

	const records = result.records.map(adaptGenericReagentRecord);
	const recordCounts = {};
	for (const record of records) {
		if (record.kind) recordCounts[record.kind] = (recordCounts[record.kind] || 0) + 1;
	}
	const counts = { ...(result.counts && typeof result.counts === "object" ? result.counts : {}) };
	const totalAll = Number.isFinite(Number(result.totalAll)) ? Number(result.totalAll) : records.length;
	if (!Number.isFinite(Number(counts.all))) counts.all = totalAll;
	for (const [kind, count] of Object.entries(recordCounts)) {
		if (counts[kind] === undefined) counts[kind] = count;
	}
	const locations = Array.isArray(result.locations) && result.locations.length
		? result.locations
		: [...new Set(records.map(record => record.location).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
	return { ...result, records, counts, locations };
}
