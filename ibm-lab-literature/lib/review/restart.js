import { createReviewTask, createReviewWorkPackage, ReviewError, reviewStage } from "./contracts.js";
import { bumpRevision, expectRevision } from "./store.js";
import { mergeRequirements, validateRequirementPatch } from "./tasks.js";
import { downloadListRows } from "./materials.js";

function requireInput(condition, message) {
	if (!condition) throw new ReviewError("INVALID_ARGUMENT", message);
}

// New package ids prevent old runs, checkpoints and search links from being reused.
function researchPlan(review, sections, directions, note) {
	const ids = new Set(sections.map(s => s.id));
	const replacements = new Map();
	const packages = [];
	function add(spec) {
		const row = createReviewWorkPackage(review.id, review.projectId, spec);
		row.status = "ready";
		row.originalObjective = spec.originalObjective ?? spec.objective ?? "";
		row.objective = [row.originalObjective, note && "本次重新检索要求：" + note].filter(Boolean).join("\n");
		packages.push(row);
		if (spec.id) replacements.set(spec.id, row.id);
	}
	for (const spec of directions) {
		const sectionIds = spec.sectionIds.filter(id => ids.has(id));
		if (sectionIds.length) add({ ...spec, sectionIds });
	}
	const covered = new Set(packages.flatMap(row => row.sectionIds));
	for (const s of sections) {
		if (!covered.has(s.id)) add({ title: s.title, sectionIds: [s.id], objective: s.goal || s.title, questions: s.questions, scope: s.scope });
	}
	for (const row of packages) row.dependencies = row.dependencies.map(id => replacements.get(id)).filter(Boolean);
	return packages;
}

export const reviewRestartMethods = {
	async reviewRestart({ projectId, reviewId, node, expectedRevision, panelConfirmed, patch, note, skeleton, checkOnly } = {}) {
		if (checkOnly === true) return { available: true };
		requireInput(projectId && reviewId && panelConfirmed === true && Number.isInteger(expectedRevision), "请在面板确认重启范围");
		requireInput(["requirements", "outline", "reviseOutline", "research", "proposal", "materials", "writing"].includes(node), "未知综述节点");
		const change = patch ?? {};
		requireInput(change && typeof change === "object" && !Array.isArray(change), "无效的需求变更");
		validateRequirementPatch(change);
		requireInput(node === "requirements" ? change.topic?.trim() : Object.keys(change).every(k =>
			node === "proposal" && ["proposalTemplate", "proposalTemplateRef"].includes(k)), "请检查节点与变更内容");
		const selected = node === "outline" && skeleton
			? (await this.reviewGetSkeleton({ projectId, reviewId, id: skeleton.id, version: skeleton.version })).skeleton : null;
		const result = await this.reviewStore().mutate(projectId, raw => {
			const old = this.requireReview(raw, reviewId);
			expectRevision(old, expectedRevision, "综述任务");
			requireInput(!this._reviewProposalPipelines?.has(projectId + ":" + reviewId), "申请书正在汇总，请在完成后重试");
			const rows = name => Object.values(raw[name]).filter(row => row.reviewId === reviewId);
			const discard = (name, keep = () => false) => {
				for (const row of rows(name)) if (!keep(row)) delete raw[name][row.id];
			};
			const fulltext = reviewStage(old) === "fulltext";
			const retired = new Set(old.fulltextTransition?.retiredWorkPackageIds ?? []);
			const directions = rows("workPackages").filter(w => fulltext ? retired.has(w.id) : !w.deleted);
			const directionIds = new Set(directions.map(w => w.id));
			const sections = rows("sections").filter(s => !s.deleted);
			const keepOutline = !["requirements", "outline"].includes(node);
			const keepResearch = ["proposal", "materials", "writing"].includes(node);
			const keepProposal = ["materials", "writing"].includes(node);
			if (keepOutline) requireInput(sections.length, "请先生成分节大纲");
			if (node === "proposal") {
				requireInput(rows("directionReports").some(r => r.status === "submitted"), "暂无已提交的调研报告");
				requireInput(!directions.some(w => ["pending", "running", "ready"].includes(w.status)), "请先完成调研");
			}
			if (keepProposal) requireInput(rows("proposals").length && (fulltext || old.proposalState === "completed"), "请先完成申请书");
			if (node === "writing") requireInput(!downloadListRows(raw, reviewId, { includeUnavailable: true }).length, "请先补齐文献");
			const requirements = mergeRequirements(old.requirements, change);
			if ("proposalTemplate" in change) requirements.proposalTemplate = change.proposalTemplate;
			if ("proposalTemplateRef" in change) requirements.proposalTemplateRef = change.proposalTemplateRef;
			const review = createReviewTask(projectId, {
				title: change.topic || old.title, rawRequest: change.topic || old.rawRequest, sessionId: old.sessionId,
				config: { ...old.config, panelPlanning: true }, requirements
			});
			Object.assign(review, {
				id: reviewId, createdAt: old.createdAt, archived: old.archived, requestId: old.requestId,
				revision: old.revision, restartVersion: (old.restartVersion ?? 0) + 1,
				requirementsVersion: old.requirementsVersion ?? 1, requirementHistory: old.requirementHistory ?? [],
				outlineVersion: (old.outlineVersion ?? 0) + (keepOutline ? 0 : 1),
				skeletonRef: old.skeletonRef, skeletonSnapshot: old.skeletonSnapshot
			});
			if (node === "outline" && skeleton !== undefined) {
				review.skeletonSnapshot = selected;
				review.skeletonRef = selected && { id: selected.id, version: selected.version, name: selected.name, docType: selected.docType };
			}
			if (Object.keys(change).length) {
				review.requirementHistory.push({ version: old.requirementsVersion, requirements: old.requirements,
					changedFields: Object.keys(change), planImpact: !keepResearch, changedAt: new Date().toISOString(), note: "从面板重新生成" });
				review.requirementsVersion++;
			}
			const cancel = rows("workerRuns").filter(r => r.status === "running").map(r => r.id);
			for (const name of ["revisions", "evidence", "gaps", "workerRuns", "steps"]) discard(name);
			discard("exports", row => keepProposal && row.kind === "proposal");
			if (node === "proposal") {
				// Author details are supplied by the user, never by the synthesis model.
				const previous = rows("proposals").sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
				if (previous) review.proposalMetadata = { authors: previous.authors ?? [], submissionDate: previous.submissionDate ?? "" };
			}
			if (!keepProposal) discard("proposals");
			if (!keepOutline) discard("sections");
			for (const section of rows("sections")) {
				Object.assign(section, { status: "pending", workerSessionId: null, parentSessionId: null, rejectionHistory: [] });
				bumpRevision(section);
			}
			discard("workPackages", w => keepResearch && directionIds.has(w.id));
			if (keepResearch) {
				for (const w of directions) { w.deleted = false; bumpRevision(w); }
				discard("searchLinks", link => !link.workPackageId || directionIds.has(link.workPackageId));
				for (const link of [...rows("paperLinks"), ...rows("sectionPaperLinks")]) {
					link.workPackageIds = (link.workPackageIds ?? []).filter(id => directionIds.has(id));
					link.searchLinkIds = (link.searchLinkIds ?? []).filter(id => raw.searchLinks[id]);
				}
				review.runStatus = keepProposal ? "completed" : "draft";
				review.proposalState = keepProposal ? "completed" : "researching";
				review.phase = keepProposal ? "completed" : "planning";
			} else {
				for (const name of ["searchLinks", "paperLinks", "sectionPaperLinks", "directionReports"]) discard(name);
				const shared = new Set(Object.values(raw.paperLinks).map(l => l.paperId));
				for (const paper of rows("papers")) {
					if (shared.has(paper.id)) paper.reviewId = null;
					else delete raw.papers[paper.id];
				}
				if (keepOutline) {
					for (const w of researchPlan(review, sections, directions, String(note ?? "").trim())) raw.workPackages[w.id] = w;
				}
			}
			bumpRevision(review);
			raw.reviews[reviewId] = review;
			this.emitReviewEvent(raw, reviewId, "review.restarted", { entityId: reviewId, revision: review.revision, payload: { node } });
			return { revision: review.revision, cancel };
		});
		for (const id of result.cancel) {
			this._reviewWorkerSignals?.get(id)?.abort();
			try { await this.reviewAdapters().worker.cancel?.(id); } catch { /* obsolete run already detached */ }
		}
		return { reviewId, revision: result.revision };
	}
};
