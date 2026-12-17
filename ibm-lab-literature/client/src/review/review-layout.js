import { useLayoutEffect, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { headingEntries, stageNavigation } from "./review-flow.js";
import { useNodeActions } from "./review-node-actions.js";
import { RevisionTools } from "./review-annotations.js";
import { PaperStage } from "./review-paper-stage.js";
import { StagePreview } from "./review-stage-preview.js";

export function ReviewLayout({ step, status, title, documentKey, actions, onBack, children,
	editing = false, send, formId, api, notify, onRefresh, snapshot, sections, defaultView = step, writingProgress }) {
	const page = useRef(null);
	const [selection, choose] = useState(null);
	const stages = stageNavigation(step, snapshot);
	const selected = (selection?.step === step || (selection?.id === "materials" && step === "writing")) && stages.find(row => row.id === selection.id && row.enabled);
	const view = selected ? selected.id : defaultView;
	const preview = view !== defaultView;
	const pageTitle = preview ? selected.label : documentKey;
	const go = id => choose({ step, id });
	const list = view === "research" || view === "materials";
	const node = useNodeActions({ view, step, snapshot, api, notify, send, onRefresh, formId });
	const tools = h("div", { className: "ib-flow-tools" }, actions(view, go), node.actions);
	const showDocument = view === "outline" || (view === "proposal" && snapshot.proposalData?.proposal);
	const canRevise = showDocument || (snapshot.review.stage === "fulltext" && !preview);
	const documentId = showDocument ? view : documentKey;
	return h("div", { className: "ib-flow-layout", "data-list": list || undefined, "aria-label": title },
		h("section", { className: "ib-flow-track", "aria-label": "综述进度" },
			h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, "← 任务列表"),
			h("ol", null, stages.map(({ id, label, phase, enabled }, index) =>
				h("li", { key: id, "aria-current": phase === "current" ? "step" : undefined, "data-phase": phase },
					h("button", { type: "button", disabled: !enabled, "aria-pressed": view === id,
						title: enabled ? label : phase === "next" ? "尚未到达此阶段" : "暂无可预览的内容",
						onClick: () => go(id) },
						h("span", { className: "ib-flow-dot", "aria-hidden": true }, phase === "done" ? "✓" : index + 1),
						h("span", { className: "ib-flow-label" }, label),
						phase === "current" && status && h("span", { className: "ib-flow-status", role: "status" }, status)))))),
		list && h(PaperStage, { key: view, view, snapshot, api, notify, onRefresh, actions: tools }),
		!list && h("div", { key: pageTitle, className: "ib-flow-reader" },
			h("main", { ref: page, className: "ib-flow-page", "aria-label": pageTitle, "data-editing": editing || undefined },
				h("div", { className: "ib-flow-sheet" }, preview || showDocument
					? h(StagePreview, { view, snapshot, sections, writingProgress }) : children)),
			h(HeadingRail, { page })),
		!list && h("aside", { className: "ib-flow-actions", "aria-label": "综述操作" },
			canRevise ? h(RevisionTools, { key: documentId, documentId, page, review: snapshot.review, send: node.annotate, notify }, tools) : tools),
		node.dialog);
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
