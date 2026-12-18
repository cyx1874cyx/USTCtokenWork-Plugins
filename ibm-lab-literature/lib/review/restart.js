import { legacyTypes } from "./publication.js";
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

export function queueRevisions(raw, review, changes) {
	requireInput(Array.isArray(changes) && changes.length, "缺少返修意见");
	const writers = Object.values(raw.workPackages).filter(w => w.reviewId === review.id && !w.deleted && w.unit === "write");
	const revisions = Object.values(raw.revisions).filter(r => r.reviewId === review.id)
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
	const tasks = new Map();
	for (const { sectionId, revision, quote, note } of changes) {
		const writer = writers.find(w => w.sectionIds.includes(sectionId));
		const source = revisions.find(r => r.id === revision);
		const current = revisions.find(r => r.sectionId === sectionId);
		requireInput(writer && current && source && source === revisions.find(r => r.sectionId === source.sectionId)
			&& (source === current || (source.sectionId === null && source.inputVersions?.sectionRevisionIds?.includes(current.id)))
			&& typeof quote === "string" && quote.trim() && typeof note === "string" && note.trim(), "返修位置或版本已变化，请重新核对");
		if (!tasks.has(writer)) tasks.set(writer, []);
		tasks.get(writer).push({ sectionId, previous: current.id, quote, note });
	}
	for (const [wp, items] of tasks) {
		wp.changes = items;
		wp.retryHint = "返修任务。仅修订以下标题，先用 lab_review_read_section_body 读取对应原文。按节合并意见，保留未涉及的内容和引用，分别保存新版。" + JSON.stringify(items);
		wp.inputVersion++;
		wp.status = "ready";
		wp.error = null;
		bumpRevision(wp);
	}
	review.runStatus = "running";
	review.phase = "writing";
	bumpRevision(review);
	return { reviewId: review.id, revision: review.revision, tasks: tasks.size };
}

export const reviewRestartMethods = {
	async reviewRestart({ projectId, reviewId, node, expectedRevision, panelConfirmed, patch, note, skeleton, workPackageId, changes, checkOnly } = {}) {
		if (checkOnly === true) return { available: true };
		requireInput(projectId && reviewId && panelConfirmed === true && Number.isInteger(expectedRevision), "请在面板确认重启范围");
		if (node === "reviseSections") {
			const result = await this.reviewStore().mutate(projectId, raw => {
				const review = this.requireReview(raw, reviewId);
				expectRevision(review, expectedRevision, "综述任务");
				requireInput(reviewStage(review) === "fulltext" && review.runStatus === "completed"
					&& !this._reviewEditing?.has(JSON.stringify([projectId, reviewId])), "请等待本轮写作完成");
				return queueRevisions(raw, review, changes);
			});
			await this.reviewSchedule(projectId, reviewId);
			return result;
		}
		requireInput(["requirements", "outline", "reviseOutline", "research", "proposal", "materials", "writing"].includes(node), "未知综述节点");
		const change = patch ?? {};
		requireInput(change && typeof change === "object" && !Array.isArray(change), "无效的需求变更");
		validateRequirementPatch(change);
		requireInput(node === "requirements" ? change.topic?.trim() : Object.keys(change).every(k =>
			node === "proposal" && ["proposalTemplate", "proposalTemplateRef"].includes(k)), "请检查节点与变更内容");
		const types = node === "writing" ? await legacyTypes(this, projectId,
			Object.values((await this.reviewStore().snapshot(projectId)).papers).filter(p => p.reviewId === reviewId)) : new Map();
		const selected = node === "outline" && skeleton
			? (await this.reviewGetSkeleton({ projectId, reviewId, id: skeleton.id, version: skeleton.version })).skeleton : null;
		const result = await this.reviewStore().mutate(projectId, raw => {
			const old = this.requireReview(raw, reviewId);
			expectRevision(old, expectedRevision, "综述任务");
			requireInput(!this._reviewEditing?.has(JSON.stringify([projectId, reviewId])), "正在统稿或审校，请在完成后重试");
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
			const target = node === "research" && workPackageId ? directions.find(w => w.id === workPackageId) : null;
			if (workPackageId) {
				requireInput(target && !directions.some(w => w.status === "running"), "方向不存在或仍在检索，请稍后刷新");
				requireInput(directions.every(w => w === target || w.status === "succeeded" || rows("directionReports")
					.some(r => r.status === "submitted" && r.workPackageId === w.id)), "其他方向尚未完成，请先完成调研或选择全部方向");
			}
			const keepResearch = !!target || ["proposal", "materials", "writing"].includes(node);
			const keepProposal = ["materials", "writing"].includes(node);
			if (keepOutline) requireInput(sections.length, "请先生成分节大纲");
			if (node === "proposal") {
				requireInput(rows("directionReports").some(r => r.status === "submitted"), "暂无已提交的调研报告");
				requireInput(!directions.some(w => ["pending", "running", "ready"].includes(w.status)), "请先完成调研");
			}
			if (keepProposal) requireInput(rows("proposals").length && (fulltext || old.proposalState === "completed"), "请先完成申请书");
			if (node === "writing") {
				for (const [id, type] of types) if (raw.papers[id] && !raw.papers[id].type) raw.papers[id].type = type;
				requireInput(!downloadListRows(raw, reviewId).length, "请先补齐文献");
			}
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
			raw.reviewHistory ??= {};
			const history = raw.reviewHistory[reviewId] ??= [];
			history.push(structuredClone({ node, at: new Date().toISOString(), version: old.revision,
				requirements: old.requirements, outline: sections, packages: directions, reports: rows("directionReports"),
				proposals: rows("proposals"), revisions: rows("revisions"), evidence: rows("evidence"), search: rows("searchLinks") }));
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
				if (target) {
					const previous = rows("directionReports").filter(r => r.workPackageId === target.id);
					const candidates = new Set(previous.flatMap(r => r.paperIds ?? []));
					discard("directionReports", r => r.workPackageId !== target.id);
					const retained = new Set(rows("directionReports").flatMap(r => r.paperIds ?? []));
					for (const link of rows("paperLinks")) {
						const owners = link.workPackageIds ?? [];
						if ((owners.includes(target.id) || candidates.has(link.paperId)) &&
							!retained.has(link.paperId) && !owners.some(id => id !== target.id)) link.selection = "pending";
					}
					for (const w of directions) if (w !== target) w.status = "succeeded";
					target.originalObjective ??= target.objective;
					target.objective = [target.originalObjective, note && "本轮检索要求：" + String(note).trim()].filter(Boolean).join("\n");
					target.inputVersion = (target.inputVersion ?? 1) + 1;
					target.status = "ready";
					target.error = target.checkpointRef = target.retryHint = null;
					target.progress = null;
					target.directionGroup = null;
					review.repeatDirection = target.id;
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
