import { h } from "dsh-lab-agent/client-sdk";
import { MATERIAL_STATUS_LABELS, WORK_STATUS_LABELS } from "./review-api.js";
import { directionReportMarkdown, outlineMarkdown, proposalPreviewMarkdown, requirementRows } from "./review-display.js";
import { ChapterBody } from "./review-paper.js";

export function SearchSummary({ snapshot, sections }) {
	// Full-text transition replaces the search work packages with writing jobs.
	if (snapshot.review.stage === "fulltext") {
		const papers = Object.fromEntries(snapshot.papers.map(p => [p.paperId, p]));
		return h("article", { className: "ib-flow-copy" },
			h("h1", null, "分节检索进度"),
			!snapshot.reports.length && h("p", null, "暂无保存的检索报告"),
			snapshot.reports.map((report, i) => h(ChapterBody, { key: report.id,
				body: directionReportMarkdown(report, report.scope || `方向调研报告 ${i + 1}`, papers) })));
	}
	const packages = snapshot.outline.workPackages.filter(row => !row.deleted);
	return h("article", { className: "ib-flow-copy" },
		h("h1", null, "分节检索进度"),
		sections.map(section => {
			const rows = packages.filter(row => row.sectionIds?.includes(section.id));
			return h("section", { key: section.id }, h("h2", null, section.title),
				!rows.length && h("p", null, "暂无检索记录"),
				rows.map(row => {
					const report = snapshot.reports.find(item => item.workPackageId === row.id);
					const label = report?.status === "submitted" ? "已提交" : WORK_STATUS_LABELS[row.status] ?? row.status;
					const count = report?.paperIds?.length ?? snapshot.papers.filter(p => p.sectionIds?.includes(section.id)).length;
					return h("p", { key: row.id }, `${row.title} · ${label} · ${count} 篇`);
				}));
		}));
}

// Earlier stages are read-only projections of the latest saved task.
export function StagePreview({ view, snapshot, sections, writingProgress }) {
	const { review, outline, papers, download, proposalData } = snapshot;
	const article = (...children) => h("article", { className: "ib-flow-copy" }, ...children);
	const heading = text => h("h1", null, text);
	switch (view) {
		case "requirements":
			return article(heading("综述需求"), h("dl", { className: "ib-flow-requirements" },
				requirementRows(review.requirements ?? {}).map(([label, value]) =>
					h("div", { key: label }, h("dt", null, label), h("dd", null, value)))));
		case "outline":
			return article(heading(review.title), h(ChapterBody, { body: outlineMarkdown(outline.sections) }));
		case "research":
			return h(SearchSummary, { snapshot, sections });
		case "proposal":
			return article(h(ChapterBody, { body: proposalPreviewMarkdown(proposalData.proposal,
				Object.fromEntries(papers.map(p => [p.paperId, p])), sections) }));
		case "materials": {
			const missing = new Set(download.items.map(row => row.paperId));
			const included = papers.filter(p => ["included", "priority"].includes(p.selection) && !missing.has(p.paperId));
			const titles = rows => h("ol", null, rows.map(row => h("li", { key: row.paperId },
				row.title || row.titleZh || row.paperId, " · ", MATERIAL_STATUS_LABELS[row.material?.status ?? row.materialStatus] ?? "待核对")));
			return article(heading("补齐文献"), h("h2", null, `待下载 ${missing.size} 篇`), titles(download.items),
				included.length > 0 && h("section", null, h("h2", null, "其他已纳入文献"), titles(included)));
		}
		case "writing":
			return article(heading("全文撰写"), writingProgress
				? writingProgress.map(row => h("p", { key: row.id }, row.title, " · ", row.stage.label))
				: h("p", null, "文献已备齐，可在右侧开始全文撰写。"));
	}
}
