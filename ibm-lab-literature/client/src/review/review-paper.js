/**
 * iBM Lab 文献综述 — Word/PDF 式纸张预览。
 *
 * 把章节 git md 解析为块级元素，按固定 A4 内容高度真实分页（测量后贪心装块），
 * 提供运行头、teal 编号标题、两端对齐正文、可点击 [n] 引用标记、缩放与页码。
 * 正文以 git md 为唯一来源；本组件只渲染当前 md，不做历史/diff/回滚。
 * parsePaperBlocks / expandCitationNumbers / numberHeadings 为纯函数，可单测。
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { h, openExternalUrl } from "dsh-lab-agent/client-sdk";
import { expandCitationNumbers, parsePaperBlocks, numberHeadings } from "./review-paper-parse.js";

const PAPER_WIDTH = 794;
const PAPER_HEIGHT = 1123;
const PAPER_PAD_X = 76;
const CONTENT_WIDTH = PAPER_WIDTH - PAPER_PAD_X * 2;
const PAGE_CONTENT_HEIGHT = 940;
const ZOOM_OPTIONS = [75, 90, 100, 110, 125, 150];

const CITE_PATTERN = /\[\d+(?:\s*[,，\-–]\s*\d+)*\]/;
const INLINE_PATTERN = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\n]+\*|_[^_\n]+_)|(\[\d+(?:\s*[,，\-–]\s*\d+)*\])|(\[@[^\]\s,;]+(?:\s*[,;]\s*@[^\]\s,;]+)*\])|(\[[^\]\n]+\]\([^)\n]+\))/g;

function renderInline(text, onCiteClick, keyBase, activeCites) {
	const nodes = [];
	const source = String(text ?? "");
	let last = 0;
	let match;
	let index = 0;
	INLINE_PATTERN.lastIndex = 0;
	while ((match = INLINE_PATTERN.exec(source))) {
		if (match.index > last) nodes.push(source.slice(last, match.index));
		const token = match[0];
		const key = `${keyBase}-${index++}`;
		if (token[0] === "`") nodes.push(h("code", { key, className: "ib-paper-code" }, token.slice(1, -1)));
		else if (token.startsWith("**") || token.startsWith("__")) nodes.push(h("strong", { key }, token.slice(2, -2)));
		else if (token[0] === "*" || token[0] === "_") nodes.push(h("em", { key }, token.slice(1, -1)));
		else if (CITE_PATTERN.test(token) && /^\[\d/.test(token)) {
			if (!onCiteClick) {
				nodes.push(token);
				last = match.index + token.length;
				continue;
			}
			const numbers = expandCitationNumbers(token.slice(1, -1));
			const active = numbers.some(value => activeCites?.has(value));
			nodes.push(h("button", {
				key, type: "button", className: "ib-paper-cite", "data-cite": numbers.join(","),
				"data-active": active ? "true" : undefined, "aria-label": `引用 ${numbers.join(", ")}`,
				onClick: event => { event.stopPropagation(); onCiteClick?.(numbers); }
			}, token));
		} else if (token.startsWith("[@")) {
			nodes.push(h("span", { key, className: "ib-paper-cite-anchor" }, token));
		} else {
			const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
			if (link && !onCiteClick) nodes.push(link[1] === link[2] ? link[1] : `${link[1]}（${link[2]}）`);
			else if (link) nodes.push(h("a", {
				key, className: "ib-paper-link", href: link[2],
				onClick: event => { event.preventDefault(); void openExternalUrl(link[2]); }
			}, link[1]));
			else nodes.push(token);
		}
		last = match.index + token.length;
	}
	if (last < source.length) nodes.push(source.slice(last));
	return nodes;
}

function blockElement(entry, keyBase, onCiteClick, activeCites) {
	const { block, label } = entry;
	if (!onCiteClick && block.type === "heading") return h("h" + block.level, null, renderInline(block.text, null, keyBase));
	const inline = (text, suffix) => renderInline(text, onCiteClick, `${keyBase}-${suffix}`, activeCites);
	if (block.type === "heading") {
		const tag = block.level <= 2 ? "h2" : block.level === 3 ? "h3" : "h4";
		return h(tag, { className: "ib-paper-heading", "data-level": block.level },
			label ? h("span", { className: "ib-paper-heading-num" }, label) : null,
			h("span", { className: "ib-paper-heading-text" }, inline(block.text, "h")));
	}
	if (block.type === "list") {
		const tag = block.ordered ? "ol" : "ul";
		return h(tag, { className: "ib-paper-list" }, block.items.map((item, i) => h("li", { key: i }, inline(item, `l${i}`))));
	}
	if (block.type === "table") {
		return h("div", { className: "ib-paper-table-wrap" },
			h("table", { className: "ib-paper-table" },
				h("thead", null, h("tr", null, block.header.map((cell, i) => h("th", { key: i }, inline(cell, `th${i}`))))),
				h("tbody", null, block.rows.map((row, ri) => h("tr", { key: ri },
					block.header.map((_, ci) => h("td", { key: ci }, inline(row[ci] ?? "", `td${ri}-${ci}`))))))));
	}
	if (block.type === "figure-slot") {
		const slot = block.slot ?? {};
		const isAdapted = slot.kind === "adapted_original";
		const badge = isAdapted ? "原文图改编" : "原创示意图";
		const items = [...(slot.panels ?? []), ...(slot.elements ?? [])];
		return h("div", { className: "ib-paper-figslot", "data-kind": slot.kind || "original_schematic" },
			h("div", { className: "ib-paper-figslot-head" },
				h("span", { className: "ib-paper-figslot-badge" }, badge),
				slot.id ? h("span", { className: "ib-paper-figslot-id" }, slot.id) : null,
				slot.title ? h("b", { className: "ib-paper-figslot-title" }, slot.title) : null),
			isAdapted && (slot.sourcePaperId || slot.sourceFigure)
				? h("div", { className: "ib-paper-figslot-meta" }, `来源：${[slot.sourcePaperId, slot.sourceFigure].filter(Boolean).join(" · ")}${slot.copyrightNote ? `（${slot.copyrightNote}）` : ""}`)
				: null,
			items.length ? h("ul", { className: "ib-paper-figslot-list" }, items.map((item, i) => h("li", { key: i }, item))) : null,
			slot.designNotes ? h("div", { className: "ib-paper-figslot-note" }, `设计说明：${slot.designNotes}`) : null,
			slot.caption ? h("div", { className: "ib-paper-figslot-caption" }, slot.caption) : null);
	}
	if (block.type === "quote") return h("blockquote", { className: "ib-paper-quote" }, inline(block.text, "q"));
	if (block.type === "code") return h("pre", { className: "ib-paper-pre" }, h("code", null, block.text));
	if (block.type === "hr") return h("hr", { className: "ib-paper-hr" });
	return h("p", { className: "ib-paper-para" }, inline(block.text, "p"));
}

export function ChapterBody({ body, onCiteClick }) {
	return h("div", null, parsePaperBlocks(body).map((block, index) =>
		h("div", { key: index }, blockElement({ block }, index, onCiteClick))));
}

export function PaperPreview({ reviewTitle, chapterNum, section, body, onCiteClick, activeCites, focusIndex, focusNonce }) {
	const [zoom, setZoom] = useState(100);
	const [fullscreen, setFullscreen] = useState(null); // null | "css"（整屏覆盖预览）
	const [pages, setPages] = useState([[]]);
	const [currentPage, setCurrentPage] = useState(1);
	const [fit, setFit] = useState(1);
	const measureRef = useRef(null);
	const scrollRef = useRef(null);
	const rootRef = useRef(null);
	const sheetRefs = useRef([]);

	// 窄容器自适应：纸张按容器可用宽度等比缩小（分页仍按固定 A4 内容宽度测量，页数不变）。
	const measureFit = useCallback(() => {
		const node = scrollRef.current;
		if (!node) return;
		const style = window.getComputedStyle(node);
		const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
		const available = node.clientWidth - pad;
		if (available > 0) setFit(Math.min(1, available / PAPER_WIDTH));
	}, []);
	// 每次提交后重算：覆盖面板切换 / 轮询重排等引起的可见性变化（不依赖渲染帧）。
	useLayoutEffect(() => { measureFit(); });
	useEffect(() => {
		const node = scrollRef.current;
		if (!node || typeof ResizeObserver === "undefined") return undefined;
		const observer = new ResizeObserver(measureFit);
		observer.observe(node);
		return () => observer.disconnect();
	}, [fullscreen, measureFit]);

	const entries = useMemo(() => numberHeadings(parsePaperBlocks(body), chapterNum), [body, chapterNum]);
	const hasBody = entries.length > 0;
	const elements = useMemo(() => entries.map((entry, index) =>
		h("div", { className: "ib-paper-block", key: `b${index}` }, blockElement(entry, `b${index}`, onCiteClick, activeCites))),
	[entries, onCiteClick, activeCites]);

	// 测量每个块在固定内容宽度 + 基准字号下的外高（flow-root 包裹以包含 margin），贪心装入固定页高。
	// 缩放只等比缩放整张纸（CSS zoom），不改变字号与分页，故任何缩放下页数与每页内容恒定。
	// 每次提交后重测：面板隐藏时 offsetHeight 为 0，显示/轮询提交后必须重测，避免停留错误页数。
	const pagesKey = useRef("");
	useLayoutEffect(() => {
		const node = measureRef.current;
		if (!node) return;
		const heights = [...node.children].map(child => child.offsetHeight);
		const next = [];
		let page = [];
		let used = heights[0] || 0; // 第 1 页预留章节标题高度
		for (let index = 1; index < heights.length; index += 1) {
			const height = heights[index];
			if (page.length && used + height > PAGE_CONTENT_HEIGHT) { next.push(page); page = []; used = 0; }
			page.push(index - 1);
			used += height;
		}
		next.push(page);
		const key = JSON.stringify(next);
		if (key !== pagesKey.current) { pagesKey.current = key; setPages(next); }
		setCurrentPage(current => Math.min(Math.max(1, current), next.length || 1));
	});

	// 切换章节时回到第 1 页顶部；轮询重排不得重置用户当前页。
	useEffect(() => {
		setCurrentPage(1);
		scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
	}, [section?.id]);

	// 纸张相对滚动容器顶部的偏移（offsetTop 的 offsetParent 可能是外层定位祖先，坐标空间不可靠）。
	const sheetTop = useCallback(sheet => {
		const node = scrollRef.current;
		if (!node || !sheet) return 0;
		return sheet.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop;
	}, []);

	const pageAt = useCallback(scrollTop => {
		const node = scrollRef.current;
		if (!node) return 1;
		const probe = scrollTop + node.clientHeight * 0.35;
		let page = 1;
		sheetRefs.current.forEach((sheet, index) => { if (sheet && sheetTop(sheet) <= probe) page = index + 1; });
		return page;
	}, [sheetTop]);

	const onScroll = useCallback(() => {
		const node = scrollRef.current;
		if (node) setCurrentPage(pageAt(node.scrollTop));
	}, [pageAt]);

	const goToPage = useCallback(page => {
		const node = scrollRef.current;
		const sheet = sheetRefs.current[page - 1];
		if (!node || !sheet) return;
		node.scrollTo({ top: Math.max(0, sheetTop(sheet) - 12), behavior: "auto" });
		setCurrentPage(page);
	}, [sheetTop]);

	// 大纲点击子标题 → 滚动到对应小节标题（按子标题序号定位 h2，缩放无关）。
	// 每次点击（nonce）只应用一次；轮询重排（pages 变化）不得把用户滚动拽回旧焦点。
	const appliedFocus = useRef(0);
	useEffect(() => {
		if (focusIndex == null || focusNonce === appliedFocus.current) return;
		const node = scrollRef.current;
		if (!node) return;
		const target = node.querySelectorAll("h2.ib-paper-heading")[focusIndex];
		if (!target) return;
		appliedFocus.current = focusNonce;
		const delta = Math.max(0, target.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop - 24);
		node.scrollTo({ top: delta, behavior: "auto" });
		setCurrentPage(pageAt(delta));
	}, [focusIndex, focusNonce, pages, pageAt]);

	// 全屏复用 PDF 阅读器的整屏覆盖式预览（fixed 铺满视口，同 ib-reader-fullscreen 思路），
	// 不用 createPortal 重挂载（旧方案卡死），也不依赖原生 requestFullscreen 的异步 settle
	// （隐藏/受限窗口可能永不 resolve）；纯 CSS 状态切换，进入/退出都同步可靠。
	const toggleFullscreen = useCallback(() => setFullscreen(current => current ? null : "css"), []);

	useEffect(() => {
		if (fullscreen !== "css") return undefined;
		const onKey = event => { if (event.key === "Escape") setFullscreen(null); };
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [fullscreen]);

	const totalPages = pages.length;
	const chapterTitle = section?.title || "未命名章节";
	const subtitle = section?.goal || "";

	const renderSheet = (pageIndices, pageIndex) => h("div", {
		className: "ib-paper-sheet", key: `sheet${pageIndex}`,
		ref: node => { sheetRefs.current[pageIndex] = node; }
	},
		h("div", { className: "ib-paper-runhead" },
			h("span", null, reviewTitle || "文献综述"),
			h("span", null, "综述草稿")),
		h("div", { className: "ib-paper-content" },
			pageIndex === 0 ? h("div", { className: "ib-paper-block ib-paper-chapter-head" },
				h("h1", { className: "ib-paper-chapter" },
					h("span", { className: "ib-paper-chapter-num" }, chapterNum),
					h("span", null, chapterTitle)),
				subtitle ? h("p", { className: "ib-paper-subtitle" }, subtitle) : null) : null,
			pageIndices.map(index => elements[index])),
		h("div", { className: "ib-paper-pagenum" }, pageIndex + 1));

	const toolbar = h("div", { className: "ib-paper-toolbar" },
		h("span", { className: "ib-paper-toolbar-title" }, h("span", { className: "ib-paper-toolbar-icon", "aria-hidden": true }, "▤"), "正文预览"),
		h("div", { className: "ib-paper-toolbar-actions" },
			h("select", {
				className: "ib-paper-zoom", value: zoom, "aria-label": "缩放",
				onChange: event => setZoom(Number(event.target.value))
			}, ZOOM_OPTIONS.map(value => h("option", { key: value, value }, `${value}%`))),
			h("button", {
				type: "button", className: "ib-paper-icon-btn", "aria-label": fullscreen ? "退出全屏" : "全屏",
				title: fullscreen ? "退出全屏" : "全屏", onClick: toggleFullscreen
			}, fullscreen ? "✕" : "⛶")));

	const footer = h("div", { className: "ib-paper-footer" },
		h("div", { className: "ib-paper-pager" },
			h("button", { type: "button", className: "ib-paper-page-btn", "aria-label": "上一页", disabled: currentPage <= 1, onClick: () => goToPage(currentPage - 1) }, "‹"),
			h("span", null, `第 ${currentPage} 页 / 共 ${totalPages} 页`),
			h("button", { type: "button", className: "ib-paper-page-btn", "aria-label": "下一页", disabled: currentPage >= totalPages, onClick: () => goToPage(currentPage + 1) }, "›")),
		h("span", { className: "ib-paper-saved" }, h("span", { className: "ib-paper-saved-icon", "aria-hidden": true }, "☁"), "自动保存"));

	const stack = h("div", { className: "ib-paper-scroll", ref: scrollRef, onScroll },
		h("div", { className: "ib-paper-stack", style: { zoom: (zoom / 100) * fit } },
			hasBody ? pages.map((pageIndices, pageIndex) => renderSheet(pageIndices, pageIndex))
				: h("div", { className: "ib-paper-sheet", ref: node => { sheetRefs.current[0] = node; } },
					h("div", { className: "ib-paper-runhead" }, h("span", null, reviewTitle || "文献综述"), h("span", null, "综述草稿")),
					h("div", { className: "ib-paper-content" },
						h("div", { className: "ib-paper-block ib-paper-chapter-head" },
							h("h1", { className: "ib-paper-chapter" }, h("span", { className: "ib-paper-chapter-num" }, chapterNum), h("span", null, chapterTitle))),
						h("p", { className: "ib-paper-empty" }, "本部分正文尚未提交。智能体阅读文献、综合证据后会在这里呈现纸张预览。")),
					h("div", { className: "ib-paper-pagenum" }, 1))));

	const measure = h("div", {
		className: "ib-paper-content ib-paper-measure", ref: measureRef, "aria-hidden": true,
		style: { width: CONTENT_WIDTH }
	},
		h("div", { className: "ib-paper-block ib-paper-chapter-head" },
			h("h1", { className: "ib-paper-chapter" }, h("span", { className: "ib-paper-chapter-num" }, chapterNum), h("span", null, chapterTitle)),
			subtitle ? h("p", { className: "ib-paper-subtitle" }, subtitle) : null),
		elements);

	return h("div", {
		className: "ib-paper", ref: rootRef, "data-fullscreen": fullscreen ?? undefined,
		role: fullscreen ? "dialog" : undefined, "aria-modal": fullscreen ? true : undefined,
		"aria-label": fullscreen ? "正文预览全屏" : undefined
	}, toolbar, stack, footer, measure);
}

export const PAPER_METRICS = Object.freeze({ PAPER_WIDTH, PAPER_HEIGHT, CONTENT_WIDTH, PAGE_CONTENT_HEIGHT });