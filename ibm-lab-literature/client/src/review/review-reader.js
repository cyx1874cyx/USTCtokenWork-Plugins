import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { ReadingContextMenu } from "../reading-context-menu.js";
import { CITATION_FORMAT_OPTIONS, reviewErrorMessage, withRequirementDefaults } from "./review-api.js";
import { formRequirements, planningPrompt, revisionPrompt } from "./review-flow.js";

export function ReviewReader({ review, target, send, notify, children }) {
	const [menu, setMenu] = useState(null);
	const [draft, setDraft] = useState(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const select = event => {
		const selection = window.getSelection();
		const quote = selection?.toString().trim();
		if (!quote || !event.currentTarget.contains(selection.anchorNode) || !event.currentTarget.contains(selection.focusNode)) return;
		event.preventDefault();
		event.stopPropagation();
		setMenu({ x: event.clientX, y: event.clientY, quote, target });
	};
	const submit = async event => {
		event.preventDefault();
		if (busy || !draft.note.trim()) return;
		setBusy(true);
		setError("");
		try {
			await send(revisionPrompt(review.id, draft.target, draft.quote, draft.note));
			setDraft(null);
			notify("批注已提交给科研助手，返修保存后将自动刷新。");
		} catch (e) { setError(reviewErrorMessage(e)); }
		finally { setBusy(false); }
	};
	return h("div", null,
		h("article", { className: "ib-flow-copy", onContextMenu: select }, children),
		menu && h(ReadingContextMenu, { menu, label: "选中文本操作", onClose: () => setMenu(null),
			items: [
				{ label: "添加人工批注并返修", onSelect: () => { setError(""); setDraft({ ...menu, note: "" }); } },
				{ label: "复制", onSelect: async () => { try { await navigator.clipboard.writeText(menu.quote); } catch { notify("复制失败，请使用键盘快捷键"); } } }
			] }),
		draft && h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "人工批注" },
			h("form", { className: "ib-rw-dialog", onSubmit: submit },
				h("b", null, `${draft.target.kind} · 人工批注`),
				h("blockquote", { className: "ib-flow-quote" }, draft.quote),
				h("textarea", { autoFocus: true, required: true, "aria-label": "返修意见", placeholder: "希望怎样修改这段文字？", value: draft.note,
					onChange: e => setDraft({ ...draft, note: e.target.value }) }),
				error && h("div", { role: "alert", className: "ib-rw-error" }, error),
				h("div", { className: "ib-rw-dialog-actions" },
					h("button", { type: "button", className: "ib-rw-btn", disabled: busy, onClick: () => setDraft(null) }, "取消"),
					h("button", { type: "submit", className: "ib-rw-btn", "data-primary": true, disabled: busy || !draft.note.trim() }, busy ? "提交中…" : "提交返修")))));
}

export function RequirementsForm({ review, api, onRefresh, send, children }) {
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState("");
	const req = withRequirementDefaults(review.requirements);
	const field = (name, label, value, options = {}) => h("label", null, label,
		h("input", { type: "text", name, defaultValue: value ?? "", ...options }));
	const choice = (name, label, values) => h("label", null, label, h("select", { name, defaultValue: req[name] },
		values.map(([value, title]) => h("option", { key: value, value }, title))));
	const submit = async event => {
		event.preventDefault();
		if (busy) return;
		setBusy(true);
		setError("");
		try {
			const patch = formRequirements(new FormData(event.currentTarget));
			const saved = await api.updateRequirements(review.id, patch, review.revision, "面板填写综述需求");
			if (review.title !== patch.topic) await api.rename(review.id, patch.topic, saved.revision);
			await send(planningPrompt(review.id));
			setSent(true);
		} catch (e) { setError(reviewErrorMessage(e)); }
		finally { setBusy(false); await onRefresh(); }
	};
	if (sent) return h("div", { role: "status" }, "正在生成分节大纲，保存后将在这里显示。", h("button", {
		type: "button", className: "ib-rw-btn", onClick: () => setSent(false)
	}, "返回填写"));
	return h("form", { onSubmit: submit, className: "ib-flow-form" },
		field("topic", "研究主题 *", req.topic === "我想新建一项文献综述，请先与我明确研究主题、目标和边界。" ? "" : req.topic, { required: true, placeholder: "想综述哪个问题？" }),
		field("purpose", "写作目的与目标读者", req.purpose),
		h("div", null, field("from", "起始年份", req.timeRange.from, { type: "number", min: 1, max: 9999, placeholder: "不限" }),
			field("to", "截止年份", req.timeRange.to, { type: "number", min: 1, max: 9999, placeholder: "不限" })),
		h("div", null, field("inclusion", "纳入范围", req.inclusion.join("；")), field("exclusion", "排除范围", req.exclusion.join("；"))),
		field("comparisonDimensions", "对比维度", req.comparisonDimensions.join("；"), { placeholder: "多个维度用分号分隔" }),
		h("div", null, field("draft", "起草语言", req.languagePlan?.draft ?? "中文"), field("final", "定稿语言", req.languagePlan?.final ?? "中文"),
			field("submission", "投稿语言", req.languagePlan?.submission ?? "English")),
		h("div", null, field("words", "目标字数", req.targetLength.value, { type: "number", min: 500, max: 500000, required: true }),
			choice("citationFormat", "引用格式", CITATION_FORMAT_OPTIONS.map(row => [row.value, row.label])),
			choice("styleRegister", "写作语域", [["general", "通用"], ["journal", "期刊"], ["thesis", "学位论文"]])),
		field("targetJournal", "目标期刊", req.targetJournal, { maxLength: 200 }),
		h("label", null, "其他要求", h("textarea", { name: "notes", defaultValue: req.notes })),
		children,
		error && h("span", { role: "alert", className: "ib-rw-error" }, error),
		h("button", { className: "ib-rw-btn", "data-primary": true, disabled: busy, type: "submit" }, busy ? "提交中…" : "生成分节大纲"));
}
