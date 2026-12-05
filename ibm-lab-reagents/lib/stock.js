export const STOCK_LEVELS = Object.freeze(["empty", "low", "normal", "unknown"]);

const USED_MARK = /^(?:[√✓✔☑]|true|是|1)$/i;
const USED_TEXT = /(?:已?用完|没了|没有了|耗尽|缺货)/;
const NUMBER = /(-?\d+(?:\.\d+)?)/;
const UNIT = /(瓶|盒|支|包|管|袋|个|桶|罐|片|板|块|套|卷|毫升|升|mL|ml|L|kg|g|mg|μg|ug|µL|uL|μL|次)/i;
const STOCK_KEY = /(?:数量|库存|余量|剩余|存量|qty|quantity|stock|remain|count)/i;
const STATUS_KEY = /(?:状态|用完|used|status)/i;
const SPEC_KEY = /^(?:规格|型号|包装|包装规格|规格型号|净含量|含量)$/i;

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
	const statuses = [];
	const quantities = [];
	const column = String(statusColumn || "").trim();
	const columnIsUsed = Boolean(column && /用完|used/i.test(column));
	const columnIsStock = Boolean(column && STOCK_KEY.test(column));
	const columnIsSpec = Boolean(column && SPEC_KEY.test(column));
	const addStatus = (value, allowBoolean) => {
		const raw = String(value ?? "").trim();
		if (raw && !statuses.some(item => item.text === raw && item.allowBoolean === allowBoolean)) {
			statuses.push({ text: raw, allowBoolean });
		}
	};
	const addQuantity = value => {
		const raw = String(value ?? "").trim();
		if (raw && !quantities.includes(raw)) quantities.push(raw);
	};
	if (statusText) {
		if (columnIsUsed) addStatus(statusText, true);
		else if (columnIsStock) addQuantity(statusText);
		else if (!column) {
			addStatus(statusText, false);
			addQuantity(statusText);
		}
		// 规格/型号等展示文本不是库存，不能据此推断余量。
	}
	for (const [label, value] of Object.entries(values || {})) {
		if (/用完|used/i.test(label)) addStatus(value, true);
		else if (STOCK_KEY.test(label)) addQuantity(value);
		else if (STATUS_KEY.test(label)) addStatus(value, false);
	}
	return { statuses, quantities };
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
	const { statuses, quantities } = candidateTexts(values, statusText, statusColumn);
	for (const item of statuses) {
		if (isUsedText(item.text, item.allowBoolean)) return { level: "empty", value: 0, unit: "" };
	}
	for (const text of quantities) {
		if (isUsedText(text, false)) return { level: "empty", value: 0, unit: "" };
		const parsed = parseQuantity(text);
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
