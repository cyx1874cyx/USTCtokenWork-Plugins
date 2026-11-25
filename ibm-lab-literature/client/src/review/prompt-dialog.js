/**
 * iBM Lab 文献综述 — 轻量输入对话框。
 * Electron 渲染进程不支持 window.prompt（调用即抛错），故重命名/标记不可用等
 * 需要用户输入的场景改用应用内模态，复用 .ib-review-modal / .ib-review-dialog 样式。
 */
import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";

export function PromptDialog({ title, message, defaultValue = "", confirmLabel = "确定", checkboxLabel, onSubmit, onClose }) {
	const [value, setValue] = useState(defaultValue);
	const [checked, setChecked] = useState(false);
	const submit = (event) => {
		event.preventDefault();
		onSubmit({ value: value.trim(), checked });
	};
	return h("div", { className: "ib-review-modal", role: "dialog", "aria-modal": true, "aria-label": title },
		h("form", { className: "ib-review-dialog", onSubmit: submit },
			h("h3", null, title),
			message ? h("p", { className: "ib-review-hint", style: { margin: 0 } }, message) : null,
			h("div", { className: "ib-review-field" },
				h("input", {
					type: "text", autoFocus: true, value,
					"aria-label": title,
					onChange: (event) => setValue(event.target.value)
				})),
			checkboxLabel ? h("label", { className: "ib-review-check", style: { cursor: "pointer" } },
				h("input", { type: "checkbox", checked, onChange: (event) => setChecked(event.target.checked) }),
				h("span", null, checkboxLabel)) : null,
			h("div", { className: "ib-review-dialog-actions" },
				h("button", { type: "submit", className: "ib-review-btn", "data-primary": true }, confirmLabel),
				h("button", { type: "button", className: "ib-review-btn", onClick: onClose }, "取消"))));
}