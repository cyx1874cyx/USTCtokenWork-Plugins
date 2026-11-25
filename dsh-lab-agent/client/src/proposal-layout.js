/**
 * 申请书版式契约的共享表单逻辑与字段组件。
 * 宿主模板管理（kind=proposal）与文献插件申请书工作台复用同一套
 * 表单形状（layoutFormOf）与契约构建（buildLayoutContract），避免两处漂移。
 * 契约形状与校验见 src/proposal-template.js（normalizeProposalTemplate）。
 */
import { h } from "./h.js";

/** 顿号/逗号/分号/换行分隔的标签串 → 数组。 */
export function splitLayoutLabels(value) {
	return String(value ?? "").split(/[、,，;；\n]+/).map(item => item.trim()).filter(Boolean);
}

/** 版式契约对象（null=默认版式）→ 表单形状。 */
export function layoutFormOf(template) {
	return {
		enabled: Boolean(template),
		maxLevel: String(template?.headingScheme?.maxLevel ?? 2),
		wordMin: template?.perSection?.wordBudget?.[0] != null ? String(template.perSection.wordBudget[0]) : "",
		wordMax: template?.perSection?.wordBudget?.[1] != null ? String(template.perSection.wordBudget[1]) : "",
		requiredElements: (template?.perSection?.requiredElements ?? []).join("、"),
		citationStyle: template?.citation?.style ?? "superscript",
		referenceStyle: template?.referenceStyle ?? "numeric-with-doi",
		forbiddenLabels: (template?.forbiddenLabels ?? []).join("、")
	};
}

/** 表单形状 → 版式契约对象；未启用返回 null。字数窗非法时置 null（调用方负责提示）。 */
export function buildLayoutContract(form) {
	if (!form.enabled) return null;
	const wordMin = Number(form.wordMin);
	const wordMax = Number(form.wordMax);
	const wordBudget = form.wordMin !== "" && form.wordMax !== "" && Number.isInteger(wordMin) && Number.isInteger(wordMax) && wordMin > 0 && wordMin <= wordMax
		? [wordMin, wordMax] : null;
	return {
		headingScheme: { style: "decimal", maxLevel: Number(form.maxLevel) },
		perSection: { wordBudget, requiredElements: splitLayoutLabels(form.requiredElements) },
		citation: { style: form.citationStyle },
		referenceStyle: form.referenceStyle,
		forbiddenLabels: splitLayoutLabels(form.forbiddenLabels)
	};
}

/** 字数窗填写是否合法（两项都空 = 不限；否则必须正整数区间 min≤max）。 */
export function layoutWordBudgetValid(form) {
	if (form.wordMin === "" && form.wordMax === "") return true;
	const min = Number(form.wordMin);
	const max = Number(form.wordMax);
	return form.wordMin !== "" && form.wordMax !== "" && Number.isInteger(min) && Number.isInteger(max) && min > 0 && min <= max;
}

/**
 * 版式契约七字段（标题层级/引文样式/参考文献样式/字数窗/必备要素/禁用语）。
 * value = layoutFormOf 形状；onChange(key, value) 逐字段更新。
 * ui 覆盖样式类：宿主表单用默认 ib-req；插件工作台传 ib-rp-* 系列。
 */
export function ProposalLayoutFields({ value, onChange, ui = {} }) {
	const cls = { row: "", field: "ib-req", label: "", input: "", select: "", ...ui };
	const set = key => event => onChange(key, event.target.value);
	const field = (text, control) => cls.label
		? h("label", { className: cls.field }, h("span", { className: cls.label }, text), control)
		: h("div", { className: cls.field }, h("label", null, text), control);
	const row = (columns, ...children) => cls.row
		? h("div", { className: cls.row }, ...children)
		: h("div", { style: { display: "grid", gridTemplateColumns: `repeat(${columns},1fr)`, gap: 8 } }, ...children);
	const input = (key, props) => h("input", { className: cls.input || undefined, type: "text", value: value[key], onChange: set(key), ...props });
	return h("div", { style: { display: "grid", gap: 8 } },
		row(3,
			field("标题层级（十进制 1/1.1/1.1.1）", h("select", { className: cls.select || undefined, value: value.maxLevel, onChange: set("maxLevel") },
				h("option", { value: "1" }, "一级"), h("option", { value: "2" }, "最多两级"), h("option", { value: "3" }, "最多三级"))),
			field("引文样式", h("select", { className: cls.select || undefined, value: value.citationStyle, onChange: set("citationStyle") },
				h("option", { value: "superscript" }, "上标"), h("option", { value: "inline" }, "行内"))),
			field("参考文献样式", h("select", { className: cls.select || undefined, value: value.referenceStyle, onChange: set("referenceStyle") },
				h("option", { value: "numeric-with-doi" }, "编号 + DOI"), h("option", { value: "vancouver" }, "Vancouver")))),
		row(2,
			field("每章字数下限", input("wordMin", { type: "number", min: 1, placeholder: "如 150" })),
			field("每章字数上限", input("wordMax", { type: "number", min: 1, placeholder: "如 250" }))),
		field("每章必备要素（顿号/逗号分隔）", input("requiredElements", { placeholder: "如：研究缺口、比较维度" })),
		field("禁用语（顿号/逗号分隔；留空用默认表）", input("forbiddenLabels", { placeholder: "Brief discussion、Key references、TBD" })));
}

/** 版式契约摘要行（模板预览用）；contract=null 时返回默认版式说明。 */
export function layoutContractSummary(contract) {
	if (!contract) return ["未启用版式契约：申请书导出保持默认版式。"];
	const lines = [];
	const level = contract.headingScheme?.maxLevel;
	lines.push(`标题层级：十进制编号（1 / 1.1${level >= 3 ? " / 1.1.1" : ""}），最多 ${level ?? 2} 级`);
	lines.push(`引文样式：${contract.citation?.style === "inline" ? "行内 [n]" : "上标 ⁿ"}`);
	lines.push(`参考文献样式：${contract.referenceStyle === "vancouver" ? "Vancouver" : "编号 + DOI"}`);
	const budget = contract.perSection?.wordBudget;
	lines.push(`每章字数窗：${Array.isArray(budget) ? `${budget[0]}–${budget[1]} 字` : "不限"}`);
	const elements = contract.perSection?.requiredElements ?? [];
	lines.push(`每章必备要素：${elements.length ? elements.join("、") : "无"}`);
	const forbidden = contract.forbiddenLabels ?? [];
	lines.push(`禁用语：${forbidden.length ? forbidden.join("、") : "默认表（Brief discussion、Key references、TBD）"}`);
	return lines;
}