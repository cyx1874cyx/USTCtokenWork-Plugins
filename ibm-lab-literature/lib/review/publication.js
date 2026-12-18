// Type is supplied by the provider. A conference paper may have a full text.
// Do not infer "abstract only" from a missing DOI, missing abstract or paywall.
export function publicationIssue(paper = {}) {
	const type = String(paper.type ?? "").toLowerCase().trim().replace(/[-_]+/g, " ");
	const title = String(paper.title ?? "").trim();
	if (/^(retracted publication|retraction|retraction notice|withdrawn|correction|erratum|published erratum|corrigendum|dataset|component|reference entry|editorial material)$/.test(type)
		|| /^(?:retracted|withdrawn|retraction|correction|erratum|corrigendum)\s*[:：]/i.test(title)) return "非研究条目或撤稿";
	if (/^(?:(meeting|congress|conference|poster|published) )?abstracts?$/.test(type)
		|| /^(?:abstract\s+(?:[a-z]{0,3}\d+[a-z]?|[a-z]+-\d+)\s*[:：]|\[(?:meeting|conference) abstract\])/i.test(title)
		|| /\.suppl_?\d+\.(?:[a-z]{0,3}\d+)$/i.test(paper.doi ?? "") && /^10\.1161\/str\./i.test(paper.doi)) return "会议摘要";
	if (/^(meeting|conference|meeting paper|conference paper|proceedings article|proceedings paper|conference proceedings|conference review|poster)$/.test(type)) return "会议文献待核实";
	return null;
}

export function eligiblePublication(paper) {
	const issue = publicationIssue(paper);
	return !issue || (issue === "会议文献待核实" && paper.material?.status === "ready");
}

export function proposalSources(raw, reviewId) {
	const proposal = Object.values(raw.proposals ?? {}).filter(row => row.reviewId === reviewId)
		.sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0];
	if (!proposal || (!Array.isArray(proposal.sections) && !Array.isArray(proposal.bibliographyPaperIds) && !Array.isArray(proposal.existingReviewPaperIds))) return null;
	return new Set([...(proposal.bibliographyPaperIds ?? []), ...(proposal.existingReviewPaperIds ?? []),
		...(proposal.sections ?? []).flatMap(s => s.keyPaperIds ?? [])]);
}

export function materialGroup(paper, sources) {
	if (["skipped", "unavailable"].includes(paper.material?.status)) return "skipped";
	if (sources && !sources.has(paper.id)) return "additional";
	if (!eligiblePublication(paper)) return "verify";
	return "core";
}

// Resolve missing types for projects created before publication type was retained.
export async function legacyTypes(service, projectId, papers) {
	const pending = papers.filter(p => p.type === undefined && p.candidateRefs?.length);
	const result = new Map();
	if (!pending.length) return result;
	const search = service.reviewAdapters?.().search;
	if (!search?.listTasks) return result;
	const taskIds = [...new Set(pending.flatMap(p => p.candidateRefs.map(ref => ref.taskId)))];
	const { tasks } = await search.listTasks(projectId, taskIds);
	const index = new Map(tasks.map(t => [t.id, new Map((t.candidates ?? []).map(c => [c.id, c.type]))]));
	for (const paper of pending) {
		const types = paper.candidateRefs.map(ref => index.get(ref.taskId)?.get(ref.candidateId));
		const type = types.find(Boolean);
		if (type) result.set(paper.id, type);
	}
	return result;
}
