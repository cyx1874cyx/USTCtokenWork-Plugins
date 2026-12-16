import { h } from "dsh-lab-agent/client-sdk";
import { REVIEW_STEPS } from "./review-flow.js";

export function ReviewLayout({ step, status, title, documentKey, actions, onBack, onTalk, chatBusy, children, editing = false }) {
	const current = REVIEW_STEPS.findIndex(([key]) => key === step);
	return h("div", { className: "ib-flow-layout", "aria-label": title },
		h("section", { className: "ib-flow-track", "aria-label": "综述进度" },
			h("ol", null, REVIEW_STEPS.map(([key, label], index) => {
				const done = index < current;
				return h("li", { key, "aria-current": index === current ? "step" : undefined,
					"data-phase": done ? "done" : index === current ? "current" : "next", title: label },
					h("span", { className: "ib-flow-dot", "aria-hidden": true }, done ? "✓" : index + 1),
					h("span", { className: "ib-flow-label" }, label),
					index === current && status && h("small", { role: "status" }, status));
			}))),
		h("main", { key: documentKey, className: "ib-flow-page", "aria-label": documentKey, "data-editing": editing || undefined },
			h("div", { className: "ib-flow-sheet" }, children)),
		h("aside", { className: "ib-flow-actions", "aria-label": "综述操作" },
			actions,
			h("div", { className: "ib-flow-group" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onTalk, disabled: chatBusy }, "科研助手"),
				h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, "← 任务列表"))));
}

export function ReviewDialog({ title, close, children }) {
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-label": title, "aria-modal": true },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, title),
				h("button", { type: "button", className: "ib-rw-btn", onClick: close }, "关闭")),
			h("div", { className: "ib-flow-dialog-body" }, children)));
}
