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
	if (download.scope) {
		const groups = [
			{ id: "missing", title: "申请书待下载", rows: [...missing.values()] },
			{ id: "core", title: "申请书已就绪", rows: [] },
			{ id: "verify", title: "需核实 · 非必需", rows: [] },
			{ id: "additional", title: "延伸阅读 · 可选", rows: [] },
			{ id: "skipped", title: "已跳过", rows: [] }
		];
		for (const paper of papers) {
			if (missing.has(paper.paperId)) continue;
			const entry = download.scope[paper.paperId];
			const group = groups.find(g => g.id === entry?.group);
			if (group) group.rows.push({ ...paper, type: entry.type, publicationIssue: entry.issue });
		}
		return groups;
	}
	const included = papers.filter(p => !missing.has(p.paperId) && ["included", "priority"].includes(p.selection));
	return [
		{ id: "missing", title: "待下载", rows: [...missing.values()] },
		{ id: "included", title: "其他已纳入", rows: included },
		{ id: "all", title: "全部纳入", rows: [...missing.values(), ...included] }
	];
}

const databaseNames = new Map(Object.entries({
	open: "开放数据库", openalex: "OpenAlex", crossref: "Crossref", pubmed: "PubMed",
	arxiv: "arXiv", scopus: "Scopus", wos: "Web of Science", web: "网页检索", ris: "RIS 导入",
	semantic_scholar: "Semantic Scholar", europepmc: "Europe PMC"
}));
function databaseName(id) {
	return databaseNames.get(String(id).toLowerCase()) || String(id || "未记录");
}

export function searchHistory(task) {
	return (task?.rounds ?? []).map((round, i) => {
		const terms = [round.query, ...(Array.isArray(round.queries) ? round.queries : [])]
			.filter(term => typeof term === "string" && term.trim()).map(term => term.trim());
		const providers = Array.isArray(round.providers) ? round.providers.filter(Boolean) : [];
		const failures = Array.isArray(round.failures) ? round.failures : [];
		const status = round.status === "succeeded" && failures.length ? "部分成功"
			: new Map([["succeeded", "成功"], ["failed", "失败"], ["running", "检索中"], ["pending", "等待中"],
				["cancelled", "已取消"]]).get(round.status) || round.status || "未记录";
		const fetched = round.fetched ?? round.candidateIds?.length;
		return {
			id: round.id ?? i, label: round.label || `第 ${round.index ?? i + 1} 轮`,
			terms: [...new Set(terms)], createdAt: round.createdAt, status,
			source: providers.length ? [...new Set(providers.map(databaseName))].join(" / ") : databaseName(round.source),
			unavailable: failures.map(f => databaseName(f.source)).join(" / "),
			failed: round.status === "failed", error: round.error,
			stats: [
				["wos", "scopus"].includes(round.source) && round.page && round.limit && Number.isFinite(round.totalAvailable)
					&& `第 ${round.page}${round.lastPage > round.page ? "–" + round.lastPage : ""} 页 / 共 ${Math.ceil(round.totalAvailable / round.limit)} 页，命中 ${round.totalAvailable} 篇`,
				fetched != null && `返回 ${fetched} 篇`, round.newCount != null && `新增 ${round.newCount} 篇`,
				round.totalAfter != null && `累计 ${round.totalAfter} 篇`].filter(Boolean).join(" · ")
		};
	});
}
