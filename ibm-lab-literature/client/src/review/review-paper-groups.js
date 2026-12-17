// Task candidates include results filtered out before admission to the review pool.
export function researchDirections(snapshot, tasks, taskIds) {
	const { papers, reports, outline, review } = snapshot;
	const linked = new Set(taskIds);
	const groups = tasks.filter(task => linked.has(task.id)).map(task => ({
		id: "task:" + task.id, title: task.title?.replace(/^综述检索[：:]\s*/, "") || "未命名方向",
		task, rows: task.candidates ?? []
	}));
	const covered = new Set(groups.map(group => group.task.id));
	const packages = review.stage === "proposal" ? outline.workPackages.filter(row => !row.deleted) : [];
	const assigned = new Set();
	const pool = papers.filter(p => {
		const matched = p.candidateRefs?.some(ref => covered.has(ref.taskId));
		if (matched) assigned.add(p.paperId);
		return !matched;
	});
	const sources = new Map(packages.map(row => [row.id, row]));
	for (const report of reports) {
		if (!sources.has(report.workPackageId)) sources.set(report.workPackageId, { id: report.workPackageId, title: report.scope });
	}
	for (const source of sources.values()) {
		const report = reports.find(row => row.workPackageId === source.id);
		const ids = new Set(report?.paperIds);
		const rows = pool.filter(p => ids.has(p.paperId) || p.candidateRefs?.some(ref => ref.workPackageId === source.id)
			|| (!p.candidateRefs?.length && source.sectionIds?.some(id => p.sectionIds?.includes(id))));
		if (!rows.length && covered.size) continue;
		for (const row of rows) assigned.add(row.paperId);
		groups.push({ id: "work:" + source.id, title: source.title || "方向 " + (groups.length + 1), rows });
	}
	const other = papers.filter(p => !assigned.has(p.paperId));
	if (other.length) groups.push({ id: "pool", title: groups.length ? "其他文献" : "综述文献池", rows: other });
	return groups;
}

export function materialGroups({ download, papers }) {
	const byId = new Map(papers.map(p => [p.paperId, p]));
	const missing = new Map(download.items.map(item => [item.paperId, { ...byId.get(item.paperId), ...item }]));
	const included = papers.filter(p => !missing.has(p.paperId) && ["included", "priority"].includes(p.selection));
	return [
		{ id: "missing", title: "待下载", rows: [...missing.values()] },
		{ id: "included", title: "其他已纳入", rows: included },
		{ id: "all", title: "全部纳入", rows: [...missing.values(), ...included] }
	];
}
