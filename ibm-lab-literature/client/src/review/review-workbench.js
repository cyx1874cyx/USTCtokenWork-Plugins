/**
 * iBM Lab 文献综述 — 三栏联动工作台（参考设计图）。
 *
 * 左大纲（章节导航 + 展开子标题 + 写作状态 + 提交进度）／中纸张预览（缩放/页码/引用标记）／
 * 右章节关联（随选中章节切换：子智能体 + 文献来源 + 待获取全文）。点击正文 [n] 高亮对应文献卡；
 * 点击「查看对话」进入科研助手模块子会话。数据由 review-panel 轮询注入，本组件只管展示与交互。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h, openReader, openExternalUrl } from "dsh-lab-agent/client-sdk";
import { PHASE_LABELS, RUN_STATUS_LABELS, EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_MIME, downloadBase64File, reviewErrorMessage } from "./review-api.js";
import {
	sectionWritingStatus, workPackageForSection, sectionSubtreeIds,
	citationNumberMap, globalNumberByPaperId, chapterSources, countBodyWords, journalCover, downloadItemsForSections, hasFulltext, formatWordCount, sectionSubheadings
} from "./review-workbench-display.js";
import { outlineMarkdown } from "./review-display.js";
import { PaperPreview } from "./review-paper.js";
import { MarkdownView } from "./markdown-view.js";
import { PapersPanel } from "./papers-panel.js";
import { SkeletonReferenceEntry } from "./review-proposal-workbench.js";
import { MaterialBacklogDialog } from "./material-backlog.js";
import { CHAPTER_STAGES, buildChapterProgress } from "./chapter-progress.js";
import { EntryConversationButton } from "../entry-conversation.js";

const TONES = { running: "run", waiting_material: "warn", failed: "danger", completed: "ok" };

const ICON_PATHS = {
	back: ["M19 12H5", "M12 19l-7-7 7-7"],
	export: ["M12 3v12", "M8 7l4-4 4 4", "M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"],
	sparkle: ["M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z", "M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"],
	list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3.5 6h.01", "M3.5 12h.01", "M3.5 18h.01"],
	doc: ["M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z", "M14 2v6h6"],
	expand: ["M8 3H5a2 2 0 00-2 2v3", "M16 3h3a2 2 0 012 2v3", "M8 21H5a2 2 0 01-2-2v-3", "M16 21h3a2 2 0 002-2v-3"],
	cloud: ["M17.5 19a4.5 4.5 0 000-9 6 6 0 00-11.5 1.5A4 4 0 006 19z"],
	book: ["M2 4h6a4 4 0 014 4v12a3 3 0 00-3-3H2z", "M22 4h-6a4 4 0 00-4 4v12a3 3 0 013-3h7z"],
	external: ["M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6", "M15 3h6v6", "M10 14L21 3"],
	caret: ["M9 18l6-6-6-6"],
	check: ["M22 11.08V12a10 10 0 11-5.93-9.14", "M22 4L12 14.01l-3-3"],
	close: ["M18 6L6 18", "M6 6l12 12"],
	chat: ["M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8z"]
};

function Icon({ name, size = 18 }) {
	return h("svg", {
		className: "ib-rw-icon", width: size, height: size, viewBox: "0 0 24 24",
		fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true
	}, (ICON_PATHS[name] ?? []).map((d, index) => h("path", { key: index, d })));
}

function ChapterProgressPanel({ summary }) {
	if (!summary?.chapterCount) return null;
	return h("div", { className: "ib-rw-overview", "aria-label": "章节并发写作进度" },
		h("div", { className: "ib-rw-overview-head" },
			h("b", null, "章节进度"),
			h("span", { className: "ib-rw-overview-count" }, `${summary.submittedCount}/${summary.chapterCount} 已提交`),
			h("span", { className: "ib-rw-overview-chip", "data-tone": summary.concurrency ? "run" : "muted" }, `并发子智能体 ${summary.concurrency}`),
			summary.stalledWorkPackageCount ? h("span", { className: "ib-rw-overview-chip", "data-tone": "warn" }, `疑似超时 ${summary.stalledWorkPackageCount}`) : null,
			summary.retryableCount ? h("span", { className: "ib-rw-overview-chip", "data-tone": "danger" }, `可重试 ${summary.retryableCount}`) : null,
			h("span", { className: "ib-rw-overview-stats" }, `已读 ${summary.readPaperCount} 篇 · ${formatWordCount(summary.wordCount)} 字 · ${summary.citationCount} 引用`)),
		h("div", { className: "ib-rw-overview-bar", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": summary.percent, "aria-label": `章节整体进度 ${summary.percent}%` },
			h("div", { className: "ib-rw-overview-fill", style: { width: `${summary.percent}%` } })),
		h("div", { className: "ib-rw-overview-stages" }, CHAPTER_STAGES.map(stage =>
			h("span", { key: stage.key, className: "ib-rw-overview-stage", "data-empty": summary.stageCounts[stage.key] ? undefined : "true" },
				h("span", { className: "ib-rw-overview-stage-label" }, stage.label),
				h("b", null, summary.stageCounts[stage.key] ?? 0)))));
}

function JournalCover({ journal }) {
	const cover = journalCover(journal);
	return h("div", {
		className: "ib-rw-cover", "aria-hidden": true,
		style: { "--cover-hue": cover.hue }
	}, h("div", { className: "ib-rw-cover-wave" }), h("div", { className: "ib-rw-cover-label" }, cover.words.map((word, index) => h("span", { key: index }, word))));
}

function StatusChip({ status }) {
	return h("span", { className: "ib-rw-chip", "data-tone": status.tone }, status.label);
}

function OutlineNav({ chapters, bodies, selectedId, expanded, statusOf, progressOf, onToggle, onSelect, onSelectChild, submittedCount, onOpenArchitecture, skeletonEntry, onOpenConversation, onRetryChapter, retryBusy, notify }) {
	return h("aside", { className: "ib-rw-pane ib-rw-outline", "aria-label": "大纲" },
		h("div", { className: "ib-rw-pane-head" },
			h("span", { className: "ib-rw-pane-title" }, h(Icon, { name: "list" }), h("b", null, "大纲"), h("span", { className: "ib-rw-pane-sub" }, `${chapters.length} 个章节`)),
			h("button", { type: "button", className: "ib-rw-mini-btn", title: "查看大纲架构文档", onClick: onOpenArchitecture }, "架构")),
		h("div", { className: "ib-rw-outline-scroll" },
			skeletonEntry ?? null,
			chapters.length === 0 ? h("div", { className: "ib-rw-empty" }, "正在与科研助手明确需求。大纲提交后显示在这里。")
				: chapters.map((chapter, index) => {
					const status = statusOf(chapter);
					const progress = progressOf?.(chapter.id);
					const stage = progress?.stage;
					const isOpen = expanded.has(chapter.id);
					const children = sectionSubheadings(bodies?.[chapter.id]);
					return h("div", { key: chapter.id, className: "ib-rw-chapter", "data-selected": chapter.id === selectedId ? "true" : undefined },
						h("div", { className: "ib-rw-chapter-row" },
							h("button", {
								type: "button", className: "ib-rw-caret", "data-open": isOpen ? "true" : undefined,
								"data-empty": children.length ? undefined : "true", "aria-label": isOpen ? "收起子标题" : "展开子标题",
								onClick: () => onToggle(chapter.id)
							}, h(Icon, { name: "caret", size: 14 })),
							h("button", { type: "button", className: "ib-rw-chapter-btn", title: chapter.organizationNote || chapter.goal || "", onClick: () => onSelect(chapter.id) },
								h("span", { className: "ib-rw-dot", "data-tone": stage?.tone ?? status.dot }),
								h("span", { className: "ib-rw-chapter-num" }, String(index + 1).padStart(2, "0")),
								h("span", { className: "ib-rw-chapter-title" }, chapter.title || "未命名章节"),
								h("span", { className: "ib-rw-chapter-status", "data-tone": stage?.tone ?? status.tone }, stage?.label ?? status.label))),
						progress ? h("div", { className: "ib-rw-chapter-meta" },
							h("span", null, `${progress.readCount}/${progress.paperCount} 篇`),
							h("span", null, `${formatWordCount(progress.wordCount)} 字`),
							h("span", null, `${progress.citationCount} 引用`),
							progress.stage.stale ? h("span", { className: "ib-rw-chapter-flag", "data-tone": "warn" }, "待更新") : null,
							progress.waitingCount ? h("span", { className: "ib-rw-chapter-flag", "data-tone": "warn" }, `待全文 ${progress.waitingCount}`) : null,
							progress.stalled ? h("span", { className: "ib-rw-chapter-flag", "data-tone": "warn", title: "超过 5 分钟无进展；系统会从检查点抢救已完成成果" }, "疑似超时") : null,
							progress.retryable ? h("button", {
								type: "button", className: "ib-rw-mini-btn", disabled: retryBusy === chapter.id,
								title: "重试该章节最近的失败步骤",
								onClick: () => void onRetryChapter(progress)
							}, retryBusy === chapter.id ? "重试中…" : "重试") : null,
							h(EntryConversationButton, { sessionId: progress.sessionId, onOpen: () => onOpenConversation?.(chapter), notify })) : null,
						isOpen && children.length ? h("div", { className: "ib-rw-children" }, children.map((title, childIndex) =>
							h("button", { key: `${chapter.id}-${childIndex}`, type: "button", className: "ib-rw-child", onClick: () => onSelectChild(chapter.id, childIndex) },
								h("span", { className: "ib-rw-child-dot" }), h("span", null, title || "未命名小节")))) : null);
				})),
		h("div", { className: "ib-rw-outline-foot" },
			h("div", { className: "ib-rw-progress-label" }, h(Icon, { name: "doc", size: 15 }), h("span", null, `正文已提交 ${submittedCount} / ${chapters.length}`)),
			h("div", { className: "ib-rw-progress" }, h("div", { className: "ib-rw-progress-fill", style: { width: `${chapters.length ? Math.round(submittedCount / chapters.length * 100) : 0}%` } }))));
}

function SubagentCard({ chapter, status, workPackage, readCount, wordCount, onOpenConversation, onOpenFolder, notify }) {
	const summary = workPackage?.objective || chapter.goal || "已整理本章节背景与关键证据";
	return h("div", { className: "ib-rw-agent" },
		h("div", { className: "ib-rw-agent-avatar", "aria-hidden": true }, h("span", null)),
		h("div", { className: "ib-rw-agent-body" },
			h("div", { className: "ib-rw-agent-head" }, h("b", null, `${chapter.title || "章节"}撰写智能体`), h(StatusChip, { status })),
			h("p", { className: "ib-rw-agent-summary" }, summary),
			h("div", { className: "ib-rw-agent-foot" },
				h("span", { className: "ib-rw-agent-meta" }, h(Icon, { name: "doc", size: 14 }), `已阅读 ${readCount} 篇 · 正文 ${formatWordCount(wordCount)} 字`),
				h(EntryConversationButton, {
					sessionId: chapter.workerSessionId,
					onOpen: () => onOpenConversation(chapter),
					notify
				}))),
		chapter.folderId ? h("button", { type: "button", className: "ib-rw-folder-link", onClick: onOpenFolder }, h(Icon, { name: "book", size: 14 }), "打开精读文件夹") : null);
}

function SourceCard({ number, paper, highlighted, cardRef, onOpenOriginal, busy }) {
	const fulltext = hasFulltext(paper);
	const meta = [paper.journal, paper.year].filter(Boolean).join(" · ");
	return h("article", { className: "ib-rw-source", "data-highlighted": highlighted ? "true" : undefined, ref: cardRef },
		h(JournalCover, { journal: paper.journal }),
		h("div", { className: "ib-rw-source-body" },
			h("div", { className: "ib-rw-source-head" },
				h("span", { className: "ib-rw-source-num" }, `[${number}]`),
				h("b", { className: "ib-rw-source-title", title: paper.title }, paper.title || "（无标题）"),
				h("button", { type: "button", className: "ib-rw-source-ext", title: "查看原文", disabled: busy, onClick: onOpenOriginal }, h(Icon, { name: "external", size: 15 }))),
			paper.titleZh ? h("div", { className: "ib-rw-source-zh" }, paper.titleZh) : null,
			meta ? h("div", { className: "ib-rw-source-meta" }, meta) : null,
			h("div", { className: "ib-rw-source-foot" },
				h("span", { className: "ib-rw-read-badge", "data-ready": fulltext ? "true" : undefined },
					h(Icon, { name: fulltext ? "check" : "cloud", size: 13 }), fulltext ? "已阅读全文" : "待获取全文"),
				h("button", { type: "button", className: "ib-rw-link-btn", disabled: busy, onClick: onOpenOriginal }, "查看原文", h(Icon, { name: "external", size: 12 })))));
}

function LinksPane({ chapter, chapterNum, status, workPackage, readCount, wordCount, sources, waitingCount, highlight, cardRefs, onOpenConversation, onOpenFolder, onOpenOriginal, onGetMaterials, onOpenBacklog, busyPaper, notify }) {
	return h("aside", { className: "ib-rw-pane ib-rw-links", "aria-label": "章节关联" },
		h("div", { className: "ib-rw-links-head" },
			h("b", null, "章节关联"),
			h("span", { className: "ib-rw-links-sub" }, `${String(chapterNum).padStart(2, "0")} ${chapter.title || ""}`)),
		h("div", { className: "ib-rw-links-scroll" },
			h("section", { className: "ib-rw-links-section" },
				h("h3", { className: "ib-rw-links-title" }, "章节子智能体"),
				h(SubagentCard, { chapter, status, workPackage, readCount, wordCount, onOpenConversation, onOpenFolder, notify })),
			h("section", { className: "ib-rw-links-section" },
				h("div", { className: "ib-rw-links-title-row" },
					h("h3", { className: "ib-rw-links-title" }, "文献来源", h("span", { className: "ib-rw-count" }, sources.length)),
					h("span", { className: "ib-rw-links-note" }, "本章节引用")),
				sources.length === 0 ? h("div", { className: "ib-rw-empty" }, "本章节尚未引用文献。子智能体综合证据后，引用的文献会按编号列在这里。")
					: h("div", { className: "ib-rw-sources" }, sources.map(source =>
						h(SourceCard, {
							key: source.paper.paperId, number: source.number, paper: source.paper,
							highlighted: highlight?.paperIds.has(source.paper.paperId),
							cardRef: node => { cardRefs.current[source.paper.paperId] = node; },
							busy: busyPaper === source.paper.paperId,
							onOpenOriginal: () => onOpenOriginal(source.paper)
						})))),
			waitingCount > 0 ? h("div", { className: "ib-rw-waiting" },
				h("span", { className: "ib-rw-waiting-label" }, h(Icon, { name: "book", size: 16 }), `待获取全文 ${waitingCount} 篇`),
				h("button", { type: "button", className: "ib-rw-btn", onClick: onGetMaterials }, "获取文献"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, onClick: onOpenBacklog }, "批量补全")) : null));
}

function ExportDialog({ review, api, notify, onClose }) {
	const [formats, setFormats] = useState(new Set(["markdown", "docx"]));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [results, setResults] = useState([]);
	const toggle = format => setFormats(old => { const next = new Set(old); if (next.has(format)) next.delete(format); else next.add(format); return next; });
	const run = async () => {
		if (busy || formats.size === 0) return;
		setBusy(true); setError(""); setResults([]);
		try {
			await api.integrate(review.id);
			const outcome = await api.exportReview(review.id, { formats: [...formats] });
			const rows = outcome.exports ?? [];
			setResults(rows);
			for (const row of rows) {
				if (row.status !== "succeeded") continue;
				try {
					const file = await api.downloadExport(review.id, row.exportId);
					downloadBase64File(file.fileName, EXPORT_MIME[row.format], file.data);
				} catch (downloadError) { notify(reviewErrorMessage(downloadError)); }
			}
			if ((outcome.failed ?? []).length) notify(`部分格式导出失败：${outcome.failed.join("、")}`);
			else notify("导出完成，文件已开始下载");
		} catch (exportError) { setError(reviewErrorMessage(exportError)); }
		finally { setBusy(false); }
	};
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "导出综述", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "导出综述"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, "导出基于全文整合版本：先整合全文（统一全局引用编号与书目），再按所选格式生成并下载。"),
			h("div", { className: "ib-rw-format-grid" }, EXPORT_FORMATS.map(format =>
				h("label", { key: format, className: "ib-rw-check", "data-on": formats.has(format) ? "true" : undefined },
					h("input", { type: "checkbox", checked: formats.has(format), onChange: () => toggle(format) }),
					h("span", null, EXPORT_FORMAT_LABELS[format] ?? format)))),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			results.length ? h("div", { className: "ib-rw-export-results" }, results.map(row =>
				h("div", { key: row.exportId, className: "ib-rw-export-row", "data-status": row.status },
					h("span", null, EXPORT_FORMAT_LABELS[row.format] ?? row.format),
					h("span", { className: "ib-rw-chip", "data-tone": row.status === "succeeded" ? "ok" : "danger" }, row.status === "succeeded" ? "已下载" : "失败")))) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy || formats.size === 0, onClick: () => void run() }, busy ? "正在整合并导出…" : "整合并导出"))));
}

export function ReviewWorkbench({
	review, snapshot, sections, submitted, bodies, selectedId, onSelect, onBack, onTalk,
	chatBusy, createBusy, api, projectId, notify, onOpenConversation, onOpenReadingFolder, onRefresh, taskError, onRetry
}) {
	const [expanded, setExpanded] = useState(() => new Set());
	const [highlight, setHighlight] = useState(null);
	const [modal, setModal] = useState(null);
	const [pane, setPane] = useState("paper");
	const [focus, setFocus] = useState({ index: null, nonce: 0 });
	const [busyPaper, setBusyPaper] = useState("");
	const [retryBusy, setRetryBusy] = useState("");
	const cardRefs = useRef({});

	const chapters = snapshot?.outline?.sections ?? [];
	const selectedChapter = chapters.find(chapter => chapter.id === selectedId) || chapters[0] || null;
	const chapterNum = selectedChapter ? chapters.indexOf(selectedChapter) + 1 : 1;
	const revision = selectedChapter ? submitted.get(selectedChapter.id) : null;
	const workPackage = useMemo(() => workPackageForSection(snapshot?.outline?.workPackages, selectedChapter?.id), [snapshot?.outline?.workPackages, selectedChapter?.id]);
	const subtreeIds = useMemo(() => sectionSubtreeIds(selectedChapter), [selectedChapter]);
	const numberMap = useMemo(() => citationNumberMap(revision, selectedChapter ? bodies[selectedChapter.id] : ""), [revision, selectedChapter, bodies]);
	const papersById = useMemo(() => Object.fromEntries((snapshot?.papers ?? []).map(paper => [paper.paperId, paper])), [snapshot?.papers]);
	const globalNumbers = useMemo(() => globalNumberByPaperId(snapshot?.revisions), [snapshot?.revisions]);
	// 只列本章节实际引用的文献，编号取全文整合书目的全局编号并按编号升序（不重新从 1 起排）。
	const sources = useMemo(() => chapterSources(numberMap, globalNumbers, papersById), [numberMap, globalNumbers, papersById]);
	const sectionPapers = useMemo(() => {
		const ids = new Set(subtreeIds);
		return (snapshot?.papers ?? []).filter(paper => (paper.sectionIds ?? []).some(id => ids.has(id)));
	}, [snapshot?.papers, subtreeIds]);
	const readCount = sectionPapers.filter(hasFulltext).length;
	const wordCount = countBodyWords(selectedChapter ? bodies[selectedChapter.id] : "");
	const waitingItems = useMemo(() => downloadItemsForSections(snapshot?.download, subtreeIds), [snapshot?.download, subtreeIds]);
	const submittedCount = chapters.filter(chapter => submitted.has(chapter.id)).length;
	const activeCites = useMemo(() => highlight?.numbers ?? new Set(), [highlight]);
	// 章节五阶段进度随轮询快照刷新；Date.now() 用于识别超过 5 分钟无进展的工作包。
	const chapterProgress = buildChapterProgress({
		chapters,
		workPackages: snapshot?.outline?.workPackages ?? [],
		revisions: submitted,
		bodies,
		papers: snapshot?.papers ?? [],
		download: snapshot?.download ?? null,
		now: Date.now()
	});
	const progressById = useMemo(
		() => new Map(chapterProgress.rows.map(row => [row.id, row])),
		[chapterProgress.rows]
	);
	const selectedProgress = selectedChapter ? progressById.get(selectedChapter.id) : null;
	// 右栏与大纲保持一致：五阶段进度优先，缺失时回退旧写作状态。
	const status = selectedProgress
		? { key: selectedProgress.stage.key, label: selectedProgress.stage.label, tone: selectedProgress.stage.tone, dot: selectedProgress.stage.tone }
		: sectionWritingStatus({ revision, workPackage });

	// 默认展开选中章节，便于看到子标题。
	useEffect(() => {
		if (selectedChapter) setExpanded(old => old.has(selectedChapter.id) ? old : new Set(old).add(selectedChapter.id));
	}, [selectedChapter?.id]);

	// 高亮文献卡滚动到可视区域。
	useEffect(() => {
		if (!highlight) return;
		const first = [...highlight.paperIds][0];
		const node = cardRefs.current[first];
		if (node) node.scrollIntoView({ block: "nearest", behavior: "auto" });
	}, [highlight]);

	const statusOf = useCallback(chapter => sectionWritingStatus({
		revision: submitted.get(chapter.id),
		workPackage: workPackageForSection(snapshot?.outline?.workPackages, chapter.id)
	}), [submitted, snapshot?.outline?.workPackages]);

	const selectChapter = useCallback(id => {
		onSelect(id);
		setHighlight(null);
		setFocus({ index: null, nonce: 0 });
		setPane("paper");
	}, [onSelect]);

	const selectChild = useCallback((chapterId, childIndex) => {
		onSelect(chapterId);
		setHighlight(null);
		setFocus(old => ({ index: childIndex, nonce: old.nonce + 1 }));
		setPane("paper");
	}, [onSelect]);

	const toggleExpand = useCallback(id => setExpanded(old => {
		const next = new Set(old);
		if (next.has(id)) next.delete(id); else next.add(id);
		return next;
	}), []);

	const onCiteClick = useCallback(numbers => {
		const paperIds = new Set();
		for (const number of numbers) { const id = numberMap.get(number); if (id) paperIds.add(id); }
		setHighlight({ numbers: new Set(numbers), paperIds });
		setPane("links");
	}, [numberMap]);

	const openOriginal = useCallback(async paper => {
		const bundleId = paper.bundleId ?? paper.material?.bundleId;
		setBusyPaper(paper.paperId);
		try {
			if (bundleId) { await openReader({ projectId, bundleId, kind: "pdf", mode: "original" }); notify("已在右侧栏打开精读阅读器"); }
			else {
				const url = paper.sourceUrl || paper.url || (paper.doi ? `https://doi.org/${paper.doi}` : "");
				if (!url) { notify("该文献暂无全文材料或来源链接，请先在「获取文献」上传全文"); return; }
				await openExternalUrl(url);
			}
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setBusyPaper(""); }
	}, [projectId, notify]);

	const openChapterConversation = useCallback(async chapter => {
		const sessionId = chapter?.workerSessionId;
		if (!sessionId || !onOpenConversation) {
			notify(!sessionId ? "该章节尚未绑定子智能体对话" : "科研助手入口暂不可用，请重新打开课题");
			return;
		}
		// 子智能体跳转按需隐藏宿主对话栏，避免打断工作台的三栏布局。
		await onOpenConversation(sessionId, { kind: "review", reviewId: review?.id ?? null, sectionId: chapter.id }, { reveal: false });
	}, [notify, onOpenConversation, review?.id]);

	const retryChapter = useCallback(async row => {
		const workPackageId = row?.workPackage?.id;
		if (!review || !workPackageId || retryBusy) return;
		setRetryBusy(row.id);
		try {
			await api.retryStep(review.id, { workPackageId });
			notify(`已重试章节「${row.title}」的失败步骤；超时包会从检查点继续`);
			await onRefresh?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setRetryBusy(""); }
	}, [api, notify, onRefresh, review, retryBusy]);

	if (!snapshot) return h("div", { className: "ib-review-root ib-review-wb-root" }, h("div", { className: "ib-rw-loading", role: "status" }, "正在读取综述成果…"));

	return h("div", { className: "ib-review-root ib-review-wb-root", "aria-label": "文献综述工作台" },
		h("div", { className: "ib-rw-topbar" },
			h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, h(Icon, { name: "back", size: 18 }), "任务列表"),
			h("span", { className: "ib-rw-topbar-divider" }),
			h("h2", { className: "ib-rw-title", title: review?.title }, review?.title || "正在读取…"),
			review ? h("span", { className: "ib-rw-chip", "data-tone": TONES[review.runStatus] ?? "run" }, PHASE_LABELS[review.phase] ?? RUN_STATUS_LABELS[review.runStatus] ?? review.phase) : null,
			h("div", { className: "ib-rw-topbar-actions" },
				h("button", { type: "button", className: "ib-rw-btn", disabled: !review, onClick: () => setModal("backlog") }, h(Icon, { name: "book", size: 16 }), "缺失全文"),
				h("button", { type: "button", className: "ib-rw-btn", disabled: !review, onClick: () => setModal("export") }, h(Icon, { name: "export", size: 16 }), "导出"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: chatBusy || createBusy || !review, onClick: () => void onTalk() }, h(Icon, { name: "sparkle", size: 16 }), chatBusy ? "打开中…" : "科研助手"))),
		taskError ? h("div", { className: "ib-rw-error", role: "alert" }, h("span", null, taskError), h("button", { type: "button", className: "ib-rw-btn", "data-small": true, onClick: () => void onRetry() }, "重试")) : null,
		h(ChapterProgressPanel, { summary: chapterProgress.summary }),
		h("div", { className: "ib-rw-paneswitch", role: "tablist", "aria-label": "工作台视图" },
			[["outline", "大纲"], ["paper", "正文"], ["links", "关联"]].map(([id, label]) =>
				h("button", { key: id, type: "button", role: "tab", "aria-selected": pane === id, className: "ib-rw-paneswitch-btn", "data-active": pane === id ? "true" : undefined, onClick: () => setPane(id) }, label))),
		h("main", { className: "ib-rw-grid", "data-pane": pane },
			h(OutlineNav, {
				chapters, bodies, selectedId: selectedChapter?.id, expanded, statusOf, submittedCount,
				progressOf: id => progressById.get(id), onOpenConversation: openChapterConversation,
				onRetryChapter: retryChapter, retryBusy, notify,
				onToggle: toggleExpand, onSelect: selectChapter, onSelectChild: selectChild,
				onOpenArchitecture: () => setModal("architecture"),
				skeletonEntry: h(SkeletonReferenceEntry, { review, sections, api, notify, onRefresh })
			}),
			h("section", { className: "ib-rw-pane ib-rw-paper-pane", "aria-label": "正文预览" },
				selectedChapter ? h(PaperPreview, {
					reviewTitle: review?.title, chapterNum, section: selectedChapter,
					body: bodies[selectedChapter.id] || "", onCiteClick, activeCites,
					focusIndex: focus.index, focusNonce: focus.nonce
				}) : h("div", { className: "ib-rw-empty" }, "大纲提交后，这里显示章节纸张预览。")),
			selectedChapter ? h(LinksPane, {
				chapter: selectedChapter, chapterNum, status, workPackage, readCount, wordCount,
				sources, waitingCount: waitingItems.length, highlight, cardRefs, busyPaper,
				onOpenConversation: openChapterConversation, onOpenFolder: () => onOpenReadingFolder?.(selectedChapter.folderId),
				onOpenOriginal: openOriginal, onGetMaterials: () => setModal("papers"), onOpenBacklog: () => setModal("backlog"), notify
			}) : h("aside", { className: "ib-rw-pane ib-rw-links" })),
		modal === "architecture" ? h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "大纲架构", onClick: event => { if (event.target === event.currentTarget) setModal(null); } },
			h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
				h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "大纲架构"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: () => setModal(null) }, h(Icon, { name: "close" }))),
				h("div", { className: "ib-rw-architecture" }, h(MarkdownView, { text: outlineMarkdown(chapters), className: "ib-review-md" })))) : null,
		modal === "export" && review ? h(ExportDialog, { review, api, notify, onClose: () => setModal(null) }) : null,
		modal === "backlog" && review ? h(MaterialBacklogDialog, { review, api, notify, onClose: () => setModal(null), onRefresh }) : null,
		modal === "papers" && review ? h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "获取文献", onClick: event => { if (event.target === event.currentTarget) setModal(null); } },
			h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
				h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "获取文献"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: () => setModal(null) }, h(Icon, { name: "close" }))),
				h("div", { className: "ib-rw-papers" }, h(PapersPanel, { key: review.id, review, api, notify, sections, onRefresh, downloadOnly: true, downloadSnapshot: snapshot.download })))) : null);
}