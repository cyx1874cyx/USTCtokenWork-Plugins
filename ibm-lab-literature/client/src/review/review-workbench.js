import { useCallback, useState } from "react";
import { h, openReader, openExternalUrl } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage, RUN_STATUS_LABELS } from "./review-api.js";
import { citationNumberMap, chapterSources, journalCover, hasFulltext, formatWordCount } from "./review-workbench-display.js";
import { ChapterBody } from "./review-paper.js";
import { ReviewReader } from "./review-reader.js";
import { summarizeFulltextIntegration } from "./fulltext-integrate-model.js";
import { MarkdownView } from "./markdown-view.js";


import { MaterialBacklogDialog } from "./material-backlog.js";
import { CHAPTER_STAGES, buildChapterProgress } from "./chapter-progress.js";
import { IntegrationExportDialog, SectionReviewCard } from "./fulltext-integrate.js";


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
			h("span", { className: "ib-rw-overview-chip", "data-tone": summary.concurrency ? "run" : "muted" }, `撰写中 ${summary.concurrency}`),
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

export function ReviewWorkbench({
	review, snapshot, sections, submitted, bodies, onBack, onTalk, send,
	chatBusy, api, projectId, notify, onRefresh, taskError
}) {
	const [modal, setModal] = useState(null);
	const [busyPaper, setBusyPaper] = useState("");
	const [retryBusy, setRetryBusy] = useState("");
	const [sources, setSources] = useState([]);
	const chapters = snapshot.outline.sections;
	const integration = summarizeFulltextIntegration({ chapters, submitted, revisions: snapshot.revisions, outlineVersion: snapshot.outline.outlineVersion });
	const integrated = !integration.stale && integration.hasIntegrated && bodies._integrated;
	const chapterProgress = buildChapterProgress({
		chapters, workPackages: snapshot.outline.workPackages, revisions: submitted, bodies,
		papers: snapshot.papers, download: snapshot.download, now: Date.now()
	});
	const papers = Object.fromEntries(snapshot.papers.map(row => [row.paperId, row]));
	const cite = (id, numbers) => {
		const map = citationNumberMap(submitted.get(id), bodies[id]);
		const rows = chapterSources(map, null, papers).filter(row => numbers.includes(row.number));
		if (!rows.length) return notify("该引用尚未关联文献");
		setSources(rows);
		setModal("sources");
	};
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

	const button = (text, onClick, disabled = false) => h("button", { type: "button", className: "ib-rw-btn", disabled, onClick }, text);
	return h("div", { className: "ib-review-root ib-review-wb-root", "aria-label": "文献综述工作台" },
		h("div", { className: "ib-rw-topbar" },
			h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, h(Icon, { name: "back" }), "任务列表"),
			h("h2", { className: "ib-rw-title", title: review.title }, review.title),
			h("span", { className: "ib-rw-chip", "data-tone": TONES[review.runStatus] }, RUN_STATUS_LABELS[review.runStatus]),
			button("缺失全文", () => setModal("backlog")),
			button("统稿与导出", () => setModal("export")),
			button("科研助手", onTalk, chatBusy)),
		taskError && h("div", { className: "ib-rw-error", role: "alert" }, taskError, button("重试", onRefresh)),
		h("main", { className: "ib-flow-page" }, h("div", { className: "ib-flow-sheet" },
			h("h2", null, "全文预览"),
			!integrated && h(ChapterProgressPanel, { summary: chapterProgress.summary }),
			h("p", { className: "ib-rw-hint" }, integrated ? "当前显示统稿。 " : "按大纲连续显示最新章节。 ", "选中文字，右键添加人工批注并返修。"),
			integrated && h(ReviewReader, { review, send, notify, target: { kind: "全文", revision: integration.revisionId } },
				h(MarkdownView, { text: integrated })),
			h(integrated ? "details" : "div", null, integrated && h("summary", null, "分章原稿与修订记录"),
				sections.map(section => {
					const row = chapterProgress.rows.find(item => item.id === section.id);
					const id = section.id;
					if (!row && !bodies[id]) return null;
					return h("section", { key: id, className: "ib-flow-section" },
						row && (!bodies[id] || row.retryable) && h("p", null, section.title, " · ", row.stage.label,
							row.retryable && button("重试撰写", () => retryChapter(row), !!retryBusy)),
						bodies[id] && h(ReviewReader, { review, send, notify, target: { kind: "全文", sectionId: id, title: section.title, revision: submitted.get(id)?.id } },
							h("h2", null, section.title), h(ChapterBody, { body: bodies[id], onCiteClick: numbers => cite(id, numbers) })),
						h("details", null, h("summary", null, "章节修订记录"),
							h(SectionReviewCard, { review, chapter: section, revisions: snapshot.revisions, workPackage: row?.workPackage, api, notify, onRefresh })));
				})))),
		modal === "sources" && h("div", { className: "ib-rw-modal", role: "dialog", "aria-label": "文献来源" },
			h("div", { className: "ib-rw-dialog" }, button("关闭", () => setModal(null)),
				sources.map(({ number, paper }) => h(SourceCard, { key: number, number, paper, busy: busyPaper === paper.paperId, onOpenOriginal: () => openOriginal(paper) })))),
		modal === "export" && review ? h(IntegrationExportDialog, { review, revisions: snapshot?.revisions ?? [], chapters, submitted, outlineVersion: snapshot?.outline?.outlineVersion ?? review?.outlineVersion ?? null, api, notify, onRefresh, onClose: () => setModal(null) }) : null,
		modal === "backlog" && review ? h(MaterialBacklogDialog, { review, api, notify, onClose: () => setModal(null), onRefresh }) : null);
}
