import { draftKey, loadDrafts, saveDrafts } from "./review-drafts.js";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage } from "./review-api.js";
import { batchRevisionPrompt } from "./review-flow.js";

const Batches = createContext(null);
const empty = [];
const selector = "article[data-review-target]";

// The workbench remounts when a historical document is reopened for revision.
// Keep the queue above it so that cancelling or failing a submission loses nothing.
export function RevisionProvider({ reviewId, projectId, children }) {
	const key = draftKey(projectId, reviewId);
	const [batches, setBatches] = useState(() => loadDrafts(key));
	const [submitting, setSubmitting] = useState(false);
	const [stored, setStored] = useState(true);
	useEffect(() => { setStored(saveDrafts(key, batches)); }, [key, batches]);
	return h(Batches.Provider, { value: { batches, setBatches, submitting, setSubmitting, stored } }, children);
}

function selectedText(page) {
	const selection = window.getSelection();
	if (!selection?.rangeCount || selection.isCollapsed) return null;
	const range = selection.getRangeAt(0);
	const node = range.commonAncestorContainer;
	const article = (node.nodeType === 1 ? node : node.parentElement)?.closest(selector);
	if (!article || !page.contains(article)) return null;
	const raw = range.toString();
	const quote = raw.trim();
	if (!quote) return null;
	const prefix = document.createRange();
	prefix.selectNodeContents(article);
	prefix.setEnd(range.startContainer, range.startOffset);
	const offset = prefix.toString().length + raw.length - raw.trimStart().length;
	const text = article.textContent;
	const end = offset + quote.length;
	return { target: JSON.parse(article.dataset.reviewTarget), quote, offset,
		before: text.slice(Math.max(0, offset - 32), offset), after: text.slice(end, end + 32), note: "" };
}

function locate(page, item) {
	const article = Array.from(page.querySelectorAll(selector)).find(el => el.dataset.reviewTarget === JSON.stringify(item.target));
	const { offset, quote } = item;
	if (!article) return null;
	const text = article.textContent;
	const endOffset = offset + quote.length;
	if (text.slice(offset, endOffset) !== quote || text.slice(Math.max(0, offset - 32), offset) !== item.before
		|| text.slice(endOffset, endOffset + 32) !== item.after) return null;
	const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	let pos = 0;
	while (walker.nextNode()) {
		const text = walker.currentNode;
		const end = pos + text.length;
		if (pos <= offset && offset < end) range.setStart(text, offset - pos);
		if (end >= offset + quote.length) {
			range.setEnd(text, offset + quote.length - pos);
			return range;
		}
		pos = end;
	}
	return null;
}

function NoteDialog({ item, save, close }) {
	const dialog = useRef(null);
	const [text, change] = useState(item.note);
	useLayoutEffect(() => {
		const el = dialog.current;
		el.showModal();
		el.querySelector("textarea").focus();
		return () => el.close();
	}, []);
	return h("dialog", { ref: dialog, className: "ib-revise-dialog", onCancel: close, "aria-label": "修改意见" },
		h("form", { className: "ib-rw-dialog", onSubmit: e => { e.preventDefault(); if (text.trim()) save(text.trim()); } },
			h("strong", null, item.note ? "编辑修改意见" : "添加修改意见"),
			h("blockquote", { className: "ib-flow-quote" }, item.quote),
			h("textarea", { className: "ib-rp-textarea", rows: 4, required: true, "aria-label": "修改意见", placeholder: "希望怎样修改这段文字？",
				value: text, onChange: e => change(e.target.value) }),
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: close }, "取消"),
				h("button", { type: "submit", className: "ib-rw-btn", "data-primary": true, disabled: !text.trim() }, "保存意见"))));
}

export function RevisionTools({ documentId, page, review, send, notify, checkRestart, children }) {
	const { batches, setBatches, submitting, setSubmitting, stored } = useContext(Batches);
	const items = batches[documentId] ?? empty;
	const update = rows => setBatches(old => ({ ...old, [documentId]: rows }));
	const [active, toggle] = useState(false);
	const [draft, edit] = useState(null);
	const [error, report] = useState("");
	const [available, setAvailable] = useState(false);
	const [serviceError, setServiceError] = useState("");
	useEffect(() => {
		if (!active || !checkRestart) { setServiceError(""); return; }
		let alive = true;
		checkRestart().then(() => { if (alive) setServiceError(""); })
			.catch(e => { if (alive) setServiceError(reviewErrorMessage(e)); });
		return () => { alive = false; };
	}, [active, checkRestart]);
	useLayoutEffect(() => {
		const el = page.current;
		const refresh = () => {
			setAvailable(!!el.querySelector(selector));
			if (!active || !window.CSS?.highlights || !window.Highlight) return;
			const ranges = items.map(item => locate(el, item)).filter(Boolean);
			CSS.highlights.set("ib-review-notes", new Highlight(...ranges));
		};
		refresh();
		const observer = new MutationObserver(refresh);
		observer.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-review-target"] });
		return () => {
			observer.disconnect();
			if (active) window.CSS?.highlights?.delete("ib-review-notes");
		};
	}, [page, active, items]);
	useEffect(() => {
		if (!active || submitting || draft) return;
		const el = page.current;
		const up = event => {
			if (event.button !== 0 || !event.target.closest?.(selector)) return;
			const item = selectedText(el);
			if (!item) return;
			window.getSelection().removeAllRanges();
			edit(item);
		};
		el.addEventListener("mouseup", up);
		return () => el.removeEventListener("mouseup", up);
	}, [page, active, submitting, draft]);

	function save(note) {
		const row = { ...draft, note };
		update(items.includes(draft) ? items.map(item => item === draft ? row : item) : [...items, row]);
		edit(null);
		report("");
	}
	async function submit() {
		if (submitting || !items.length) return;
		const index = items.findIndex(item => !locate(page.current, item));
		if (index !== -1) return report("第 " + (index + 1) + " 条原文或版本已变化，请核对后删除并重新划词。");
		setSubmitting(true);
		report("");
		try {
			if (await send(batchRevisionPrompt(review.id, items), items) === false) return report("未提交，修改意见已保留。");
			update([]);
			toggle(false);
			notify("已一次提交 " + items.length + " 条修改意见，返修保存后将自动刷新。");
		} catch (e) { report(reviewErrorMessage(e)); }
		finally { setSubmitting(false); }
	}
	function jump(item) {
		const range = locate(page.current, item);
		if (!range) return report("原文已变化，请核对后重新划词。");
		const el = page.current;
		el.scrollTop += range.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight / 3;
	}
	if (!available && !items.length) return children;
	const button = (label, onClick, primary = false) => h("button", { type: "button", className: "ib-rw-btn",
		disabled: submitting, "data-primary": primary || undefined, onClick }, label);
	if (!active) return h("div", { className: "ib-flow-tools" }, children,
		h("div", { className: "ib-flow-group" }, button("进入修改模式" + (items.length ? " (" + items.length + ")" : ""), () => { window.getSelection()?.removeAllRanges(); toggle(true); })));
	return h("div", { className: "ib-flow-group ib-revise-tools" },
		button("退出修改模式", () => toggle(false)),
		h("strong", null, "修改意见 · " + items.length),
		h("small", null, "划选正文即可添加意见，保存后可继续划词。"),
		h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: !items.length || submitting || !!serviceError,
			onClick: submit }, submitting ? "提交中…" : "统一提交 (" + items.length + ")"),
		items.length > 0 && h("small", null, stored ? "未提交的意见已保存在本机" : "本机存储不可用，请在退出前复制意见"),
		(serviceError || error) && h("div", { className: "ib-rw-error", role: "alert" }, serviceError || error),
		items.map((item, i) => h("section", { key: i, className: "ib-revise-note" },
			h("button", { type: "button", title: item.quote, onClick: () => jump(item) }, (i + 1) + ". " + item.quote),
			h("p", null, item.note),
			h("div", null, button("编辑", () => edit(item)), button("删除", () => { update(items.filter(row => row !== item)); report(""); })))),
		draft && h(NoteDialog, { item: draft, save, close: () => edit(null) }));
}
