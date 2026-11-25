/**
 * iBM Lab — 申请书版式契约（proposalTemplate，纯函数）。
 *
 * contract 驱动版式：用户在需求/申请书上声明结构化模板，导出与校验按契约执行，
 * 不再把版式写死在渲染器里。形状：
 *   headingScheme: {style:"decimal", maxLevel:1|2|3} | null  —— 十进制标题 1/1.1/1.1.1
 *   perSection: {wordBudget:[min,max]|null, requiredElements:[string]}
 *   citation: {style:"superscript"|"inline"}
 *   referenceStyle: "vancouver"|"numeric-with-doi"
 *   forbiddenLabels: [string]（缺省禁用语见 DEFAULT_FORBIDDEN_LABELS）
 * null/缺省 → null（无模板，导出保持既有版式逐字节兼容）。未知字段拒绝。
 *
 * 宿主层实现：模板管理（labNoteTemplates kind=proposal）与文献综述插件共用。
 */

/** 与综述插件 ReviewError 同形（name/code/detail），保证经网关序列化后前端错误码解析不变。 */
class ProposalTemplateError extends Error {
	constructor(message, detail) {
		super(message);
		this.name = "ReviewError";
		this.code = "INVALID_ARGUMENT";
		if (detail !== undefined) this.detail = detail;
	}
}

export const DEFAULT_FORBIDDEN_LABELS = Object.freeze(["Brief discussion", "Key references", "TBD"]);

const TEMPLATE_FIELDS = ["headingScheme", "perSection", "citation", "referenceStyle", "forbiddenLabels"];

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringArray(value) {
	return (Array.isArray(value) ? value : []).map(item => String(item ?? "").trim()).filter(Boolean);
}

/** 规范化版式契约（纯函数）：null → null；非对象/未知键/非法枚举拒绝。 */
export function normalizeProposalTemplate(input) {
	if (input === undefined || input === null) return null;
	if (!isPlainObject(input)) throw new ProposalTemplateError("proposalTemplate 必须是对象或 null");
	const unknown = Object.keys(input).filter(key => !TEMPLATE_FIELDS.includes(key));
	if (unknown.length > 0) {
		throw new ProposalTemplateError(`proposalTemplate 含不支持的字段：${unknown.join("、")}（允许：${TEMPLATE_FIELDS.join("、")}）`, { unknown });
	}
	let headingScheme = null;
	if (input.headingScheme !== undefined && input.headingScheme !== null) {
		if (!isPlainObject(input.headingScheme)) throw new ProposalTemplateError("headingScheme 必须是对象 {style,maxLevel} 或 null");
		const schemeUnknown = Object.keys(input.headingScheme).filter(key => !["style", "maxLevel"].includes(key));
		if (schemeUnknown.length > 0) throw new ProposalTemplateError(`headingScheme 含不支持的字段：${schemeUnknown.join("、")}`);
		if (input.headingScheme.style !== "decimal") throw new ProposalTemplateError("headingScheme.style 目前仅支持 decimal（十进制 1/1.1/1.1.1）");
		const maxLevel = input.headingScheme.maxLevel ?? 3;
		if (![1, 2, 3].includes(maxLevel)) throw new ProposalTemplateError("headingScheme.maxLevel 仅支持 1/2/3（最多三级标题）");
		headingScheme = { style: "decimal", maxLevel };
	}
	let wordBudget = null;
	let requiredElements = [];
	if (input.perSection !== undefined && input.perSection !== null) {
		if (!isPlainObject(input.perSection)) throw new ProposalTemplateError("perSection 必须是对象 {wordBudget,requiredElements} 或 null");
		const perUnknown = Object.keys(input.perSection).filter(key => !["wordBudget", "requiredElements"].includes(key));
		if (perUnknown.length > 0) throw new ProposalTemplateError(`perSection 含不支持的字段：${perUnknown.join("、")}`);
		if (input.perSection.wordBudget !== undefined && input.perSection.wordBudget !== null) {
			const budget = input.perSection.wordBudget;
			if (!Array.isArray(budget) || budget.length !== 2 || !budget.every(value => Number.isInteger(value) && value > 0) || budget[0] > budget[1]) {
				throw new ProposalTemplateError("wordBudget 必须是 [min,max] 正整数数组且 min<=max（如 [150,250]）");
			}
			wordBudget = [budget[0], budget[1]];
		}
		requiredElements = stringArray(input.perSection.requiredElements);
	}
	let citationStyle = "superscript";
	if (input.citation !== undefined && input.citation !== null) {
		if (!isPlainObject(input.citation)) throw new ProposalTemplateError("citation 必须是对象 {style} 或 null");
		const citationUnknown = Object.keys(input.citation).filter(key => !["style"].includes(key));
		if (citationUnknown.length > 0) throw new ProposalTemplateError(`citation 含不支持的字段：${citationUnknown.join("、")}`);
		if (!["superscript", "inline"].includes(input.citation.style)) throw new ProposalTemplateError("citation.style 仅支持 superscript/inline");
		citationStyle = input.citation.style;
	}
	if (input.referenceStyle !== undefined && input.referenceStyle !== null && !["vancouver", "numeric-with-doi"].includes(input.referenceStyle)) {
		throw new ProposalTemplateError("referenceStyle 仅支持 vancouver/numeric-with-doi");
	}
	const forbiddenLabels = input.forbiddenLabels !== undefined && input.forbiddenLabels !== null
		? stringArray(input.forbiddenLabels)
		: [...DEFAULT_FORBIDDEN_LABELS];
	return {
		headingScheme,
		perSection: { wordBudget, requiredElements },
		citation: { style: citationStyle },
		referenceStyle: input.referenceStyle ?? "numeric-with-doi",
		forbiddenLabels
	};
}

/** 字数统计（纯函数）：CJK 逐字计数 + 拉丁字母数字词计数，供 wordBudget 校验。 */
export function countWords(text) {
	const value = String(text ?? "");
	const cjk = (value.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) ?? []).length;
	const latin = (value.replace(/[\u3400-\u4dbf\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
	return cjk + latin;
}