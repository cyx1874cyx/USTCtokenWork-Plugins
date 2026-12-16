import { useLayoutEffect, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { headingEntries, REVIEW_STEPS } from "./review-flow.js";

export function ReviewLayout({ step, status, title, documentKey, actions, onBack, onTalk, chatBusy, children, editing = false }) {
	const page = useRef(null);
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
		h("div", { key: documentKey, className: "ib-flow-reader" },
			h("main", { ref: page, className: "ib-flow-page", "aria-label": documentKey, "data-editing": editing || undefined },
				h("div", { className: "ib-flow-sheet" }, children)),
			h(HeadingRail, { page })),
		h("aside", { className: "ib-flow-actions", "aria-label": "综述操作" },
			actions,
			h("div", { className: "ib-flow-group" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onTalk, disabled: chatBusy }, "科研助手"),
				h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, "← 任务列表"))));
}

function HeadingRail({ page }) {
	const [entries, setEntries] = useState([]);
	const [current, setCurrent] = useState(0);
	const [tip, setTip] = useState(null);
	const list = useRef(null);

	useLayoutEffect(() => {
		const reader = page.current;
		const sheet = reader.firstElementChild;
		const read = () => {
			setTip(null);
			setEntries(headingEntries(sheet.querySelectorAll("article.ib-flow-copy :is(h1,h2,h3,h4,h5,h6,p,li,blockquote)")));
		};
		read();
		const observer = new MutationObserver(read);
		observer.observe(sheet, { subtree: true, childList: true, characterData: true });
		return () => observer.disconnect();
	}, [page]);

	useLayoutEffect(() => {
		if (!entries.length) return;
		const reader = page.current;
		let offsets;
		const track = () => {
			const next = offsets.findIndex(top => top > reader.scrollTop + 20);
			setCurrent(next < 0 ? entries.length - 1 : Math.max(0, next - 1));
		};
		const measure = () => {
			const origin = reader.getBoundingClientRect().top - reader.scrollTop;
			offsets = entries.map(({ node }) => node.getBoundingClientRect().top - origin);
			track();
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(reader);
		observer.observe(reader.firstElementChild);
		reader.addEventListener("scroll", track);
		return () => {
			observer.disconnect();
			reader.removeEventListener("scroll", track);
		};
	}, [entries, page]);

	useLayoutEffect(() => {
		const rail = list.current;
		const tick = rail?.children[current];
		if (!tick || rail.matches(":hover, :focus-within")) return;
		rail.scrollTop = tick.offsetTop - (rail.clientHeight - tick.offsetHeight) / 2;
	}, [current, entries]);

	if (!entries.length) return null;
	function preview(button, entry) {
		const rect = button.getBoundingClientRect();
		setTip({ entry, y: rect.top + rect.height / 2 - page.current.getBoundingClientRect().top });
	}
	function jump(node) {
		const reader = page.current;
		reader.scrollTop += node.getBoundingClientRect().top - reader.getBoundingClientRect().top - 16;
	}
	return h("nav", { className: "ib-flow-jumps", "aria-label": "大纲快速跳转" },
		h("div", { ref: list, className: "ib-flow-ticks", onScroll: () => setTip(null) },
			entries.map((entry, i) => h("button", {
				key: i, type: "button", "aria-label": entry.title, "aria-current": current === i ? "location" : undefined,
				style: { "--tick": Math.max(6, 20 - 4 * entry.level) + "px" },
				onMouseEnter: e => preview(e.currentTarget, entry), onMouseLeave: () => setTip(null),
				onFocus: e => preview(e.currentTarget, entry), onBlur: () => setTip(null),
				onClick: () => jump(entry.node),
			}))),
		tip && h("div", { className: "ib-flow-tip", style: { "--y": tip.y + "px" }, "aria-hidden": true },
			h("strong", null, tip.entry.title), tip.entry.excerpt && h("span", null, tip.entry.excerpt)));
}

export function ReviewDialog({ title, close, children }) {
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-label": title, "aria-modal": true },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, title),
				h("button", { type: "button", className: "ib-rw-btn", onClick: close }, "关闭")),
			h("div", { className: "ib-flow-dialog-body" }, children)));
}
