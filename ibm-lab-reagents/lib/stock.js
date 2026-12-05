export const STOCK_LEVELS = Object.freeze(["empty", "low", "normal", "unknown"]);

const USED_MARK = /^(?:[√✓✔☑]|true|是|1)$/i;
const USED_TEXT = /(?:已?用完|没了|没有了|耗尽|缺货)/;
const NUMBER = /(-?\d+(?:\.\d+)?)/;
const UNIT = /(瓶|盒|支|包|管|袋|个|桶|罐|片|板|块|套|卷|毫升|升|mL|ml|L|kg|g|mg|μg|ug|µL|uL|μL|次)/i;
const STOCK_KEY = /(?:数量|库存|余量|剩余|存量|qty|quantity|stock|remain|count)/i;
const STATUS_KEY = /(?:状态|用完|used|status)/i;

export function isUsedText(value, allowBooleanMark = false) {
	const raw = String(value ?? "").trim();
	if (!raw) return false;
	if (/未用完|没用完/.test(raw)) return false;
	if (USED_TEXT.test(raw)) return true;
	return allowBooleanMark && USED_MARK.test(raw);
}

export function parseQuantity(value) {
	const raw = String(value ?? "").replace(/,/g, "").trim();
	if (!raw) return null;
	const match = NUMBER.exec(raw);
	if (!match) return null;
	const number = Number(match[1]);
	if (!Number.isFinite(number)) return null;
	const unitMatch = UNIT.exec(raw);
	return { value: number, unit: unitMatch ? unitMatch[1] : "" };
}

function candidateTexts(values, statusText, statusColumn) {
	const list = [];
	const push = (value, allowBoolean) => {
		const raw = String(value ?? "").trim();
		if (raw) list.push({ text: raw, allowBoolean });
	};
	if (statusText) push(statusText, /用完|used/i.test(String(statusColumn || "")));
	if (statusColumn && values?.[statusColumn]) push(values[statusColumn], /用完|used/i.test(String(statusColumn)));
	for (const [label, value] of Object.entries(values || {})) {
		if (STOCK_KEY.test(label) || STATUS_KEY.test(label)) push(value, /用完|used/i.test(label));
	}
	const seen = new Set();
	return list.filter(item => {
		if (seen.has(item.text)) return false;
		seen.add(item.text);
		return true;
	});
}

/**
 * 库存语义分类：
 * - empty：识别为“用完/缺货”，或数量 <= 0
 * - low：可解析数量且 <= 阈值
 * - normal：可解析数量且 > 阈值
 * - unknown：没有可用数量或状态文本
 */
export function classifyStock({ statusText = "", values = {}, statusColumn = "", threshold = 1 } = {}) {
	const limit = Number.isFinite(Number(threshold)) && Number(threshold) >= 0 ? Number(threshold) : 1;
	const texts = candidateTexts(values, statusText, statusColumn);
	for (const item of texts) {
		if (isUsedText(item.text, item.allowBoolean)) return { level: "empty", value: 0, unit: "" };
	}
	for (const item of texts) {
		const parsed = parseQuantity(item.text);
		if (!parsed) continue;
		if (parsed.value <= 0) return { level: "empty", value: parsed.value, unit: parsed.unit };
		if (parsed.value <= limit) return { level: "low", value: parsed.value, unit: parsed.unit };
		return { level: "normal", value: parsed.value, unit: parsed.unit };
	}
	return { level: "unknown", value: null, unit: "" };
}

export function stockLevelLabel(level) {
	return ({ empty: "已用完", low: "低库存", normal: "有库存", unknown: "未识别" })[level] || "未识别";
}
