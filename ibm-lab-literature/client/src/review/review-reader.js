import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { CITATION_FORMAT_OPTIONS, reviewErrorMessage, withRequirementDefaults } from "./review-api.js";
import { formRequirements, planningPrompt } from "./review-flow.js";

export function ReviewReader({ target, children }) {
	return h("article", { className: "ib-flow-copy", "data-review-target": JSON.stringify(target) }, children);
}

export function RequirementsForm({ review, api, onRefresh, send, formId, phase, setPhase, restart }) {
	const busy = phase === "saving";
	const [error, setError] = useState("");
	const req = withRequirementDefaults(review.requirements);
	const field = (name, label, value, options = {}) => h("label", null, label,
		h("input", { type: "text", name, defaultValue: value ?? "", ...options }));
	const choice = (name, label, values) => h("label", null, label, h("select", { name, defaultValue: req[name] },
		values.map(([value, title]) => h("option", { key: value, value }, title))));
	const submit = async event => {
		event.preventDefault();
		if (busy) return;
		setPhase("saving");
		setError("");
		try {
			const patch = formRequirements(new FormData(event.currentTarget));
			if (restart) {
				if (!await restart("requirements", { patch })) setPhase("editing");
				return;
			}
			const saved = await api.updateRequirements(review.id, patch, review.revision, "面板填写综述需求");
			if (review.title !== patch.topic) await api.rename(review.id, patch.topic, saved.revision);
			await send(planningPrompt(review.id));
			setPhase("sent");
		} catch (e) { setError(reviewErrorMessage(e)); setPhase("editing"); }
		finally { if (!restart) await onRefresh(); }
	};
	if (phase === "sent") return h("p", { role: "status" }, "正在生成分节大纲，保存后将在这里显示。");
	return h("form", { id: formId, onSubmit: submit, className: "ib-flow-form" },
		field("topic", "研究主题 *", req.topic === "我想新建一项文献综述，请先与我明确研究主题、目标和边界。" ? "" : req.topic, { required: true, placeholder: "想综述哪个问题？" }),
		field("purpose", "写作目的与目标读者", req.purpose),
		h("div", null, field("from", "起始年份", req.timeRange.from, { type: "number", min: 1, max: 9999, placeholder: "不限" }),
			field("to", "截止年份", req.timeRange.to, { type: "number", min: 1, max: 9999, placeholder: "不限" })),
		h("div", null, field("inclusion", "纳入范围", req.inclusion.join("；")), field("exclusion", "排除范围", req.exclusion.join("；"))),
		field("comparisonDimensions", "对比维度", req.comparisonDimensions.join("；"), { placeholder: "多个维度用分号分隔" }),
		h("div", null, field("draft", "起草语言", req.languagePlan?.draft ?? "中文"), field("final", "定稿语言", req.languagePlan?.final ?? "中文"),
			field("submission", "投稿语言", req.languagePlan?.submission ?? "English")),
		h("div", null, field("words", "参考字数（选填）", req.targetLength.value === 6000 && !req.targetLength.explicit ? "" : req.targetLength.value ?? "", { type: "number", min: 500, max: 500000, placeholder: "不限，按论证需要展开" }),
			choice("citationFormat", "引用格式", CITATION_FORMAT_OPTIONS.map(row => [row.value, row.label])),
			choice("styleRegister", "写作语域", [["general", "通用"], ["journal", "期刊"], ["thesis", "学位论文"]])),
		field("targetJournal", "目标期刊", req.targetJournal, { maxLength: 200 }),
		h("label", null, "其他要求", h("textarea", { name: "notes", defaultValue: req.notes })),
		error && h("span", { role: "alert", className: "ib-rw-error" }, error));
}
