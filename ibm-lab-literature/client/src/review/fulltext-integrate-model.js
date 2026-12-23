/**
 * iBM Lab 文献综述 — 全文整合、修订历史与导出校验纯模型（B6）。
 *
 * 零 React / 宿主 SDK 依赖，供前端组件与 node:test 共同导入。
 */

const CITATION_KINDS = new Set([
	"citation_paper_missing",
	"citation_evidence_missing",
	"citation_evidence_deprecated",
	"citation_without_evidence",
	"citation_block_missing"
]);

const FRONT_MATTER_LABELS = Object.freeze({
	intro: "引言",
	abstract: "摘要",
	conclusion: "结论"
});

/**
 * 将整合建议按 4 类分组：引用与证据、书目完整度、未解决证据缺口、待写作章节。
 */
export function groupIntegrationSuggestions(suggestions) {
	const groups = {
		citation: [],
		bibliography: [],
		gap: [],
		unwritten: []
	};
	for (const item of Array.isArray(suggestions) ? suggestions : []) {
		if (!item || typeof item !== "object") continue;
		if (CITATION_KINDS.has(item.kind)) groups.citation.push(item);
		else if (item.kind === "bibliography_incomplete") groups.bibliography.push(item);
		else if (item.kind === "gap_unresolved") groups.gap.push(item);
		else if (item.kind === "section_unwritten") groups.unwritten.push(item);
		else groups.citation.push(item);
	}
	return groups;
}

/**
 * 按时间倒序整理指定章节的修订历史，并为每条记录赋予递增版本号（v1..vN）。
 */
export function sectionRevisionsFor(revisions, sectionId) {
	if (!sectionId) return [];
	const rows = (Array.isArray(revisions) ? revisions : [])
		.filter(row => row && row.sectionId === sectionId)
		.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")) || (a.revision ?? 0) - (b.revision ?? 0) || String(a.id ?? "").localeCompare(String(b.id ?? "")));
	return rows.map((row, index) => ({
		id: row.id,
		version: index + 1,
		authorType: row.authorType || "agent",
		authorLabel: row.authorType === "human" ? "人工" : "智能体",
		message: String(row.message ?? "").trim() || (row.authorType === "human" ? "人工保存章节" : "智能体提交章节"),
		commitHash: row.commitHash ?? null,
		createdAt: row.createdAt ?? null,
		stale: Boolean(row.stale)
	})).reverse();
}

function deriveIntegrityFromRevision(revision, suggestions) {
	if (revision?.citationIntegrity && typeof revision.citationIntegrity === "object") {
		return revision.citationIntegrity;
	}
	const bibliography = Array.isArray(revision?.bibliography) ? revision.bibliography : [];
	const citationRefs = Array.isArray(revision?.citationRefs) ? revision.citationRefs : [];
	let contiguousNumbers = true;
	for (let index = 0; index < bibliography.length; index += 1) {
		if (bibliography[index]?.number !== index + 1) {
			contiguousNumbers = false;
			break;
		}
	}
	let outOfRangeCount = 0;
	for (const ref of citationRefs) {
		if (!Number.isInteger(ref?.number) || ref.number < 1 || ref.number > bibliography.length) {
			outOfRangeCount += 1;
		}
	}
	if (outOfRangeCount > 0) contiguousNumbers = false;
	const list = Array.isArray(suggestions) ? suggestions : [];
	const count = kind => list.filter(item => item.kind === kind).length;
	const missingPaperCount = count("citation_paper_missing");
	const missingEvidenceCount = count("citation_evidence_missing") + count("citation_evidence_deprecated");
	return {
		citationCount: citationRefs.length,
		bibliographyCount: bibliography.length,
		contiguousNumbers,
		outOfRangeCount,
		missingPaperCount,
		missingEvidenceCount,
		withoutEvidenceCount: count("citation_without_evidence"),
		incompleteBibliographyCount: count("bibliography_incomplete"),
		unresolvedGapCount: count("gap_unresolved"),
		unwrittenSectionCount: count("section_unwritten"),
		passed: contiguousNumbers && missingPaperCount === 0 && missingEvidenceCount === 0
	};
}

/**
 * 汇总全文整合状态：最新版本、是否过期、前言/摘要/结论状态、引用完整性与分组缺口报告。
 */
export function summarizeFulltextIntegration({ revisions = [], chapters = [], submitted = new Map(), outlineVersion = null, reviewRevision = null } = {}) {
	const fullRows = (Array.isArray(revisions) ? revisions : [])
		.filter(row => row && row.sectionId === null)
		.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")) || (b.revision ?? 0) - (a.revision ?? 0) || String(b.id ?? "").localeCompare(String(a.id ?? "")));
	const latest = fullRows[0] ?? null;
	const chapterList = Array.isArray(chapters) ? chapters : [];
	const coveredIds = Array.isArray(latest?.inputVersions?.sectionRevisionIds) ? latest.inputVersions.sectionRevisionIds : [];
	const hasNullCoveredIds = coveredIds.some(id => id === null);
	const currentSectionRevisionIds = hasNullCoveredIds
		? chapterList.map(chapter => submitted?.get?.(chapter.id)?.id ?? null)
		: chapterList.map(chapter => submitted?.get?.(chapter.id)?.id ?? null).filter(Boolean);
	const reviewChanged = Boolean(latest) && reviewRevision !== null && reviewRevision !== undefined
		&& latest?.inputVersions?.reviewRevision !== reviewRevision;
	const outlineChanged = Boolean(latest) && outlineVersion !== null && outlineVersion !== undefined
		&& latest?.inputVersions?.outlineVersion !== outlineVersion;
	const titleBySectionId = new Map((Array.isArray(latest?.blocks) ? latest.blocks : [])
		.filter(block => block?.sectionId)
		.map(block => [block.sectionId, block.sectionTitle]));
	const titlesChanged = Boolean(latest) && chapterList.some(chapter =>
		submitted?.has?.(chapter.id) && titleBySectionId.has(chapter.id) && titleBySectionId.get(chapter.id) !== chapter.title
	);
	const stale = Boolean(latest) && (
		reviewChanged
		|| outlineChanged
		|| titlesChanged
		|| coveredIds.length !== currentSectionRevisionIds.length
		|| coveredIds.some((id, index) => id !== currentSectionRevisionIds[index])
	);
	const suggestions = Array.isArray(latest?.suggestions) ? latest.suggestions : [];
	const groupedSuggestions = groupIntegrationSuggestions(suggestions);
	const citationIntegrity = latest ? deriveIntegrityFromRevision(latest, suggestions) : null;
	const frontMatter = latest?.frontMatter && typeof latest.frontMatter === "object"
		? Object.entries(FRONT_MATTER_LABELS).map(([key, label]) => {
			const part = latest.frontMatter[key];
			const status = part?.status || (part?.text ? "generated" : "absent");
			return {
				key,
				label,
				status,
				statusLabel: status === "generated" ? "已生成" : status === "placeholder" ? "诚实占位" : "未生成",
				text: String(part?.text ?? "")
			};
		})
		: [];
	return {
		hasIntegrated: Boolean(latest),
		revisionId: latest?.id ?? null,
		createdAt: latest?.createdAt ?? null,
		stale,
		submittedChapterCount: currentSectionRevisionIds.length,
		totalChapterCount: Array.isArray(chapters) ? chapters.length : 0,
		bibliographyCount: Array.isArray(latest?.bibliography) ? latest.bibliography.length : 0,
		citationIntegrity,
		suggestions,
		groupedSuggestions,
		frontMatter,
		needsAttention: !latest || stale || Boolean(citationIntegrity && !citationIntegrity.passed) || groupedSuggestions.gap.length > 0
	};
}
