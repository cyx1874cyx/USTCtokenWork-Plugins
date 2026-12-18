import { eligiblePublication, publicationIssue } from "./publication.js";
import { ReviewError, createDirectionReport } from "./contracts.js";

export const SCREENING_RULES = [
	"本轮只检索和筛选。先查看本包已有条目（lab_review_get_context 或 lab_review_list_papers 已自动限定当前工作包，不读取其他工作包条目），使用英文检索式，通常两轮，证据不足时第三轮。已有充分结果可提前结束。不要逐篇调用工具，不补标注、不写方向报告或申请书。",
	"先看首批，有 hasMore 时沿用 query、limit 和 source 逐页请求 nextPage。仍有相关条目时继续翻页，也要关注较新研究。最多三种检索式，翻页不消耗新检索式；每包至多12次请求。未覆盖全部结果时在 gap 说明范围，不能宣称穷尽。",
	"以章节问题为准，逐项核对研究对象、测量方法、参照标准与结局。优先直接证据、独立验证和高质量系统综述。排除仅关键词相关、重复队列、会议摘要、撤稿、勘误和未核实的会议文献。预印本和来信仅作线索，寻找正式版本。不要为了篇数纳入。",
	"每条理由说明与本节的具体关联、依据和局限。只有题名时标明待核实，不得推断研究设计、样本量或结果。缺少直接证据时明确写 gap。",
	"按标题和可用摘要判断，每包一次调用 lab_review_submit_work_package，status=succeeded，outputRefs 示例为 " +
	'{"screening":[{"paperId":"真实池内ID","selection":"priority","reason":"与本节相关的具体依据"}],"gap":"尚缺的证据"}。',
	"screening 仅列纳入条目（priority 或 included），未列条目不纳入本方向。无合适结果时提交空数组并在 gap 说明原因。不得虚构摘要。"
].join("\n");

// Preserve the existing direction index for restart, exports and full-text handoff.
// A screening record contains decisions only. Synthesis is the first writing task.
export function commitScreening(raw, review, wp, run, outputs) {
	const fail = message => { throw new ReviewError("INVALID_ARGUMENT", message); };
	if (!Array.isArray(outputs.screening)) fail("请一次提交本包的筛选清单 outputRefs.screening");
	const gap = typeof outputs.gap === "string" ? outputs.gap.trim() : "";
	const links = new Map(Object.values(raw.paperLinks ?? {})
		.filter(link => link.reviewId === review.id && link.workPackageIds?.includes(wp.id))
		.map(link => [link.paperId, link]));
	const seen = new Set();
	const decisions = outputs.screening.map(item => {
		const { paperId, selection = "included", reason } = item ?? {};
		const link = links.get(paperId);
		if (!link || !raw.papers?.[paperId] || seen.has(paperId)) fail("条目必须属于当前工作包且不可重复（只提交本包检索返回并纳入的 paperId）：" + paperId);
		if (link.selection === "excluded") fail("已排除的文献不可纳入：" + paperId);
		if (!["priority", "included"].includes(selection) || typeof reason !== "string" || !reason.trim())
			fail("请提供有效纳入级别与筛选理由");
		const paper = raw.papers[paperId];
		if (!eligiblePublication(paper)) fail(publicationIssue(paper) + "，请从纳入清单移除：" + paperId);
		seen.add(paperId);
		const basis = paper.material?.status === "ready" ? "fulltext" : paper.abstract?.trim() ? "abstract" : "title";
		const preliminary = /^(posted.content|preprint|letter)$/i.test(paper.type ?? "");
		return { paperId, selection: preliminary || basis === "title" ? "included" : selection, reason: reason.trim(), basis };
	});
	const rounds = Object.values(raw.searchLinks ?? {}).filter(l => l.reviewId === review.id && l.workPackageId === wp.id)
		.flatMap(l => l.rounds ?? []).filter(r => !r.runId || r.runId === run.id || r.inputVersion === wp.inputVersion);
	if (rounds.some(r => r.status === "running")) fail("请等待本包检索返回");
	if (!decisions.length && (!gap || !rounds.some(r => r.status === "succeeded")))
		fail("空清单需要成功检索记录和缺口说明，检索失败不能作为无结果提交");
	if (review.repeatDirection === wp.id && !rounds.some(r => r.runId === run.id && r.status === "succeeded"))
		fail("请先按本轮要求重新检索");
	for (const item of decisions) {
		const link = links.get(item.paperId);
		if (link.selection === "pending") {
			link.selection = item.selection;
			link.selectionReason = item.reason;
			link.screeningBasis = item.basis;
			link.revision = (link.revision ?? 0) + 1;
		}
	}
	for (const [id, row] of Object.entries(raw.directionReports)) {
		if (row.reviewId === review.id && row.workPackageId === wp.id && row.kind === "screening") delete raw.directionReports[id];
	}
	const coverage = new Map();
	for (const round of rounds) {
		if (round.status !== "succeeded" || !round.page || !round.limit || !Number.isFinite(round.total)) continue;
		const key = JSON.stringify([round.source, round.query, round.limit]);
		if (!coverage.has(key)) coverage.set(key, { pages: new Set(), total: 0 });
		const group = coverage.get(key);
		group.pages.add(round.page);
		group.total = Math.max(group.total, Math.ceil(round.total / round.limit));
	}
	const gaps = gap ? [gap] : [];
	for (const [key, group] of coverage) {
		if (group.pages.size >= group.total) continue;
		const [source, query] = JSON.parse(key);
		gaps.push(source + " 检索式 " + query + " 仅返回 " + group.pages.size + "/" + group.total + " 页，仍有未覆盖结果");
	}
	const record = createDirectionReport(run.projectId, {
		reviewId: review.id, workPackageId: wp.id, inputVersion: wp.inputVersion,
		workerSessionId: run.sessionId, status: "submitted", sectionIds: wp.sectionIds ?? [],
		taskType: wp.taskType, scope: wp.scope || wp.title, paperIds: [...seen],
		keyPapers: decisions.map(d => ({ paperId: d.paperId, usage: d.basis === "title" ? "仅题名待核实：" + d.reason : d.reason })),
		supplementQuestions: gaps
	});
	record.searchTasks = rounds.map(({ query, source, page, limit, total, fetched, status }) =>
		({ query, source, page, limit, total, fetched, status }));
	Object.assign(record, { kind: "screening", decisions, submittedAt: new Date().toISOString() });
	raw.directionReports[record.id] = record;
	return { screening: decisions, gap, screeningId: record.id };
}
