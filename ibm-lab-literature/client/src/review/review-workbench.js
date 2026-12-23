import { useCallback, useState } from "react";
import { h, openReader, openExternalUrl } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage, RUN_STATUS_LABELS } from "./review-api.js";
import { citationNumberMap, globalNumberByPaperId, chapterSources, journalCover, hasFulltext, formatWordCount } from "./review-workbench-display.js";
import { SearchSummary } from "./review-stage-preview.js";
import { ChapterBody } from "./review-paper.js";
import { ReviewReader } from "./review-reader.js";
import { summarizeFulltextIntegration } from "./fulltext-integrate-model.js";
import { ReviewLayout, ReviewDialog } from "./review-layout.js";
import { reviewStep } from "./review-flow.js";


import { MaterialBacklogDialog } from "./material-backlog.js";
import { CHAPTER_STAGES, buildChapterProgress } from "./chapter-progress.js";
import { IntegrationExportDialog, SectionReviewCard } from "./fulltext-integrate.js";
import { ModelConfigDialog, modelRoutingSummary } from "./review-model-config.js";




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
	review, snapshot, sections, submitted, bodies, onBack, send,
	api, projectId, notify, onRefresh, taskError
}) {
	const [modal, setModal] = useState(null);
	const [busyPaper, setBusyPaper] = useState("");
	const [retryBusy, setRetryBusy] = useState("");
	const [showChapters, setShowChapters] = useState(false);
	const chapters = review.fulltextTransition && snapshot.outline.workPackages.some(w => w.unit === "write") ? sections.filter(s=>s.writingMode!=="merged_into_parent") : snapshot.outline.sections;
	const integration = summarizeFulltextIntegration({ chapters, submitted, revisions: snapshot.revisions, outlineVersion: snapshot.outline.outlineVersion });
	const integrated = !integration.stale && integration.hasIntegrated && bodies._integrated;
	const chapterProgress = buildChapterProgress({
		chapters, workPackages: snapshot.outline.workPackages.filter(w => w.unit !== "read"), revisions: submitted, bodies,
		papers: snapshot.papers, download: snapshot.download, now: Date.now()
	});
	const papers = Object.fromEntries(snapshot.papers.map(row => [row.paperId, row]));
	const step = reviewStep({ review, written: chapterProgress.summary.submittedCount, chapters: chapters.length, integrated });
	const status = step === "preview" ? review.editingLabel || (review.editingError ? "统稿失败" : !integrated ? "待统稿" : review.editorialStatus === "needs_review" ? "待核对" : "已完成") : review.runStatus === "running"
		? `${chapterProgress.summary.submittedCount} / ${chapters.length} 章` : RUN_STATUS_LABELS[review.runStatus];
	const useIntegrated = !!integrated && !showChapters;
	const revision = snapshot.revisions.find(row => row.id === integration.revisionId);
	const audit = revision?.audit;
	const narrative = revision?.quality?.narrative;
	const utilization = revision?.quality?.utilization;
	const metric = (name, row) => name+" "+row.cited+"/"+row.total+(row.total ? "（"+(100*row.cited/row.total).toFixed(1)+"%）" : "");
	const globalNumbers = useIntegrated ? globalNumberByPaperId(snapshot.revisions) : null;
	const close = () => setModal(null);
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

	const failedReaders = snapshot.outline.workPackages.filter(w => w.unit === "read" && w.status === "failed");
	const retryReaders = async () => {
		if (retryBusy) return;
		setRetryBusy("readers");
		try {
			const result = await api.retryStep(review.id, { failedReaders: true });
			notify("已重新排队精读 " + result.retried + " 篇文献");
			close();
			await onRefresh?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setRetryBusy(""); }
	};
	const retryChapter = useCallback(async row => {
		const workPackageId = row?.workPackage?.id;
		if (!review || !workPackageId || retryBusy) return;
		setRetryBusy(row.id);
		try {
			await api.retryStep(review.id, { workPackageId });
			notify(row.unit === "read" ? "已重新排队精读" : `已重试章节「${row.title}」的失败步骤；超时包会从检查点继续`);
			await onRefresh?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setRetryBusy(""); }
	}, [api, notify, onRefresh, review, retryBusy]);

	const button = (text, onClick, disabled = false) => h("button", { type: "button", className: "ib-rw-btn", disabled, onClick }, text);
	const [readerLimit, setReaderLimit] = useState(review.config?.readerConcurrency ?? 8);
	const readers = snapshot.outline.workPackages.filter(w => w.unit === "read");
	const count = status => readers.filter(w => w.status === status).length;
	const paused = review.runStatus === "paused";
	const control = async () => {
		if (retryBusy) return;
		setRetryBusy("control");
		try {
			if (paused) await api.resume(review.id, { readerConcurrency: readerLimit });
			else await api.pause(review.id);
			await onRefresh?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setRetryBusy(""); }
	};
	const readingTools = readers.length > 0 && h("div", { className: "ib-flow-tools" },
		h("strong", null, "精读进度"),
		h("span", { role: "status" }, "完成 " + count("succeeded") + " · 失败 " + failedReaders.length),
		h("span", null, "运行 " + count("running") + " · 待处理 " + (readers.length - count("succeeded") - count("running") - failedReaders.length)),
		paused && h("label", null, "并发篇数 ", h("select", { value: readerLimit, onChange: e => setReaderLimit(Number(e.target.value)) },
			Array.from({ length: 16 }, (_, i) => h("option", { key: i, value: i + 1 }, i + 1)))),
		(paused || review.runStatus === "running") && button(paused ? "继续任务" : "暂停任务", control, !!retryBusy));
	const modelSummary = modelRoutingSummary(review);
	const actions = h("div", { className: "ib-flow-tools" },
		readingTools,
		review.editingError && h("div", { role: "alert", className: "ib-rw-error" }, "统稿未完成 · " + review.editingError),
		taskError && h("div", { className: "ib-rw-error", role: "alert" }, taskError, button("重试", onRefresh)),
		h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, onClick: () => setModal("export") }, "统稿与导出"),
		h("button", {
			type: "button",
			className: "ib-rw-btn",
			title: `强模型：${modelSummary.architectLabel} · 普通模型：${modelSummary.workerLabel}`,
			onClick: () => setModal("model-config")
		}, modelSummary.badge ? `模型配置（${modelSummary.badge}）` : "模型配置"),
		!!integrated && button(showChapters ? "查看统稿" : "分章原稿", () => setShowChapters(!showChapters)),
		button("撰写进度", () => setModal("progress")),
		failedReaders.length > 0 && ["failed","completed"].includes(review.runStatus) && button("重试失败精读（" + failedReaders.length + " 篇）", retryReaders, !!retryBusy),
		button("修订记录", () => setModal("history")),
		useIntegrated && utilization && h("span", null, metric("全文引用",utilization.read)),
		audit?.length > 0 && button("审校报告", () => setModal("audit")),
		h("div", { className: "ib-flow-group" },
			button("文献来源", () => setModal("sources")),
			button("缺失全文", () => setModal("backlog"))));
	return h("div", { className: "ib-review-root ib-review-wb-root", "aria-label": "文献综述工作台" },
		h(ReviewLayout, { send, step, status, title: review.title, snapshot, sections, api, notify, onRefresh, writingProgress: chapterProgress.rows, runningActions: review.runStatus === "running" && readingTools, documentKey: useIntegrated ? "全文预览" : "分章原稿",
			actions: view => view === step ? actions : view === "materials" ? button("上传文献", () => setModal("backlog"))
				: view === "research" ? button("调研报告", () => setModal("reports"))
				: view === "writing" ? button("修订记录", () => setModal("history")) : null, onBack },
			useIntegrated ? h(ReviewReader, { target: { kind: "全文", revision: integration.revisionId } },
				h(ChapterBody, { body: integrated }))
			: h("div", { className: "ib-flow-copy" }, h("h1", null, review.title),
				sections.map(section => {
					const id = section.id;
					const row = chapterProgress.rows.find(item => item.id === id);
					if (!bodies[id]) return row ? h("p", { key: id }, section.title, " · ", row.stage.label) : null;
					return h(ReviewReader, { key: id, target: { kind: "全文", sectionId: id, title: section.title, revision: submitted.get(id)?.id } },
						h("h2", null, section.title), h(ChapterBody, { body: bodies[id] }));
				}))),
		modal === "reports" && h(ReviewDialog, { title: "调研报告", close }, h(SearchSummary, { snapshot, sections })),
		modal === "audit" && h(ReviewDialog, { title: "审校报告", close },
			narrative && h("div", null,
				h("strong", null, narrative.question),
				h("p", null, "统稿前的中心判断 · ", narrative.initialThesis ?? narrative.thesis),
				narrative.initialThesis && h("p", null, "反证审查后的判断 · ", narrative.thesis),
				narrative.counterexamples?.map((item,i)=>h("p", {key:i}, item.section, " · E", item.evidence, " · ", item.finding)),
				h("details", null, h("summary", null, "查看各章论证安排"),
					narrative.chapters.map((item,i)=> h("div", {key:i},
						h("strong", null, "第", i+1, "章 · ", item.question),
						h("p", null, item.claim), h("p", null, item.bridge))))),
			utilization && h("div", null,
				h("strong", null, metric("有效精读文献", utilization.read), " · ", metric("优先文献", utilization.priority)),
				h("p", null, "按论文去重，70% 和 90% 仅作审计参考。正文与前言 ", revision.quality.length, " 字", revision.quality.total ? "（参考篇幅 "+revision.quality.total+" 字）" : "（不限字数）"),
				h("details", null,
					h("summary", null, "未引用 ", utilization.omissions.length, " 篇 · 其中分节稿已引用 ", utilization.dropped.length, " 篇 · 缺少理由 ", utilization.missing.length, " 篇"),
					utilization.omissions.map(item => h("p", {key:item.paperId}, item.previouslyCited ? "分节稿曾引用 · " : "", item.title || item.paperId, " — ", item.reason || "待说明")))),
			audit.map((report, i) => h("details", { key: i },
				h("summary", null, report.chapter),
				report.checks.map(check => h("div", { key: check.focus }, h("strong", null, check.focus),
					h("p", null, check.issues.length ? check.issues.map(String).join("；") : "未发现问题"))),
				[...report.changes ?? [], ...report.corrections ?? []].map((edit, j) =>
					h("p", { key: j }, edit.applied ? "已应用 · " : "待核对 · ", String(edit.reason ?? ""), " ", String(edit.before ?? ""), " → ", String(edit.after ?? "")))))),
		modal === "progress" && h(ReviewDialog, { title: "撰写进度", close },
			h(ChapterProgressPanel, { summary: chapterProgress.summary }),
			failedReaders.map(w =>
				h("p", { key: w.id }, w.title, " · ", w.error?.message, button("重试精读", () => retryChapter({ ...w, workPackage: w }), !!retryBusy))),
			chapterProgress.rows.map(row => h("p", { key: row.id }, row.title, " · ", row.stage.label,
				row.retryable && button("重试撰写", () => retryChapter(row), !!retryBusy)))),
		modal === "history" && h(ReviewDialog, { title: "修订记录", close },
			sections.map(chapter => h("details", { key: chapter.id }, h("summary", null, chapter.title),
				h(SectionReviewCard, { review, chapter, revisions: snapshot.revisions,
					workPackage: chapterProgress.rows.find(row => row.id === chapter.id)?.workPackage, api, notify, onRefresh })))),
		modal === "sources" && h(ReviewDialog, { title: "文献来源", close },
			sections.map(section => {
				const id = section.id;
				const sources = chapterSources(citationNumberMap(submitted.get(id), bodies[id]), globalNumbers, papers);
				return h("details", { key: id }, h("summary", null, section.title, ` · ${sources.length} 篇`),
					sources.map(({ number, paper }) => h(SourceCard, { key: number, number, paper, busy: busyPaper === paper.paperId, onOpenOriginal: () => openOriginal(paper) })));
			})),
		modal === "export" && review ? h(IntegrationExportDialog, { review, revisions: snapshot?.revisions ?? [], chapters, submitted, outlineVersion: snapshot?.outline?.outlineVersion ?? review?.outlineVersion ?? null, api, notify, onRefresh, onOpenModelConfig: () => setModal("model-config"), onClose: () => setModal(null) }) : null,
		modal === "model-config" && review ? h(ModelConfigDialog, { review, api, notify, onRefresh, onClose: () => setModal(null) }) : null,
		modal === "backlog" && review ? h(MaterialBacklogDialog, { review, api, notify, onClose: () => setModal(null), onRefresh }) : null);
}
