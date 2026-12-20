// Only verified full-text cards are usable during composition. Count a paper once.
export function coveragePlan(raw, reviewId, cards, inputs, batches) {
	const pool = new Set(cards.map(c => c.paperId));
	const priority = new Set();
	for (const link of Object.values(raw.paperLinks ?? {})) {
		if (link.reviewId !== reviewId) continue;
		if (link.selection === "excluded") pool.delete(link.paperId);
		if (link.selection === "priority" && pool.has(link.paperId)) priority.add(link.paperId);
	}
	const before = new Set(inputs.flatMap(s => s.citationRefs.map(ref => ref.paperId)));
	const owners = new Map();
	const bySection = new Map();
	const assignments = batches.map(() => new Set());
	const choices = new Map();
	const notes = new Map();
	batches.forEach(({part}, index) => {
		for (const s of part) {
			bySection.set(s.sectionId, index);
			for (const ref of s.citationRefs) {
				if (!owners.has(ref.paperId)) owners.set(ref.paperId, index);
			}
			for (const group of s.coverageLedger?.condensationSummary ?? []) {
				for (const note of group.items ?? []) {
					if (note.reason?.trim() && !before.has(note.paperId)) notes.set(note.paperId, note.reason);
				}
			}
		}
	});
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (link.reviewId !== reviewId || !pool.has(link.paperId)) continue;
		const section = raw.sections[link.sectionId];
		const index = bySection.get(section?.writingMode === "merged_into_parent" ? section.parentId : link.sectionId);
		if (index == null) continue;
		if (!choices.has(link.paperId)) choices.set(link.paperId, new Set());
		choices.get(link.paperId).add(index);
	}
	for (const id of pool) {
		const index = owners.get(id) ?? [...choices.get(id) ?? []].sort((a,b)=>assignments[a].size-assignments[b].size)[0];
		if (index != null) assignments[index].add(id);
	}
	return { pool, priority, before, assignments, notes };
}

export function evaluateCoverage(plan, cited, reasons) {
	const {pool, priority, before} = plan;
	const metric = (ids, target) => {
		const count = [...ids].filter(id => cited.has(id)).length;
		return { cited: count, total: ids.size, target, passed: count >= Math.ceil(ids.size * target) };
	};
	const read = metric(pool, .70);
	const high = metric(priority, .90);
	const omitted = [...new Set([...pool, ...before])].filter(id => !cited.has(id));
	const missing = omitted.filter(id => !reasons.get(id)?.trim());
	const dropped = [...before].filter(id => !cited.has(id));
	const issues = [];
	if (!read.passed) issues.push("可用全文引用不足 70%（"+read.cited+"/"+read.total+"）");
	if (!high.passed) issues.push("优先全文引用不足 90%（"+high.cited+"/"+high.total+"）");
	if (missing.length) issues.push(missing.length+" 篇未引用且缺少取舍理由");
	return {read, priority:high, dropped, missing, issues,
		omissions:omitted.map(paperId=>({paperId,reason:reasons.get(paperId) ?? "",previouslyCited:before.has(paperId)}))};
}
