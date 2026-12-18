import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildFulltextWorkPackageSpecs,
	languagePlanLabel,
	normalizeFulltextConfig,
	planFulltextMapping,
	reviewFulltextTransitionMethods
} from "../lib/review/fulltext-transition.js";
import {
	createDirectionReport,
	createReviewPaper,
	createReviewProposal,
	createReviewSection,
	createReviewTask,
	createReviewWorkPackage
} from "../lib/review/contracts.js";
import { projectReview } from "../lib/progress/projections.js";

const PROJECT = "p1";

function section(fields, reviewId = "rv-1") {
	return createReviewSection(reviewId, PROJECT, fields);
}

function paper(fields) {
	return createReviewPaper(PROJECT, { reviewId: "rv-1", ...fields });
}

test("normalizeFulltextConfig falls back to requirements and validates ranges", () => {
	const requirements = {
		targetLength: { unit: "words", value: 8000 },
		languages: ["zh", "en"],
		languagePlan: null,
		targetJournal: "Nature",
		citationFormat: "numeric"
	};
	const config = normalizeFulltextConfig({}, requirements);
	assert.equal(config.targetWordCount, 8000);
	assert.equal(config.targetJournal, "Nature");
	assert.equal(config.languagePlan.draft, "中文");
	assert.equal(config.languagePlan.submission, "English");
	assert.equal(languagePlanLabel(config.languagePlan), "起草 中文 / 定稿 中文 / 投稿 English");
	const explicit = normalizeFulltextConfig({ targetWordCount: 12000, languagePlan: { draft: "中文", final: "中文", submission: "English" }, citationFormat: "author-year" }, requirements);
	assert.equal(explicit.targetWordCount, 12000);
	assert.equal(explicit.citationFormat, "author-year");
	assert.throws(() => normalizeFulltextConfig({ targetWordCount: 10 }, requirements), /目标字数/);
	assert.throws(() => normalizeFulltextConfig({ unknown: 1 }, requirements), /不支持的字段/);
	assert.throws(() => normalizeFulltextConfig({ languagePlan: { other: "中文" } }, requirements), /languagePlan/);
});

test("buildFulltextWorkPackageSpecs covers top-level chapters with subtree sections and word allocation", () => {
	const root = section({ title: "绪论", goal: "交代研究背景", order: 0, questions: ["为什么研究？"] });
	const child = section({ title: "研究现状", parentId: root.id, order: 0, targetLength: 1000 });
	const second = section({ title: "方法", order: 1, targetLength: 3000 });
	const specs = buildFulltextWorkPackageSpecs({
		sections: [root, child, second],
		config: { targetWordCount: 6000, languagePlan: { draft: "中文", final: "中文", submission: "English" }, targetJournal: "Nature", citationFormat: "numeric" }
	});
	assert.equal(specs.length, 2);
	assert.deepEqual(specs[0].sectionIds, [root.id, child.id]);
	assert.equal(specs[0].title, "绪论");
	assert.equal(specs[1].title, "方法");
	assert.equal(specs[0].priority, 1000);
	assert.equal(specs[1].priority, 999);
	assert.match(specs[0].outputRequirements, /目标约 \d+ 字/);
	assert.match(specs[0].outputRequirements, /Nature/);
	assert.match(specs[0].outputRequirements, /author-year|numeric/);
});

test("planFulltextMapping maps reports and proposal citations, filtering excluded and missing papers", () => {
	const root = section({ title: "绪论", order: 0 });
	const child = section({ title: "现状", parentId: root.id, order: 0 });
	const wp = createReviewWorkPackage("rv-1", PROJECT, { title: "方向", sectionIds: [root.id] });
	const p1 = paper({ title: "A", doi: "10.1/a" });
	const p2 = paper({ title: "B", doi: "10.1/b" });
	const p3 = paper({ title: "C", doi: "10.1/c" });
	const report = createDirectionReport(PROJECT, {
		reviewId: "rv-1",
		workPackageId: wp.id,
		sectionIds: [root.id, child.id],
		paperIds: [p1.id, p2.id, "missing"],
		keyPapers: [{ paperId: p3.id, purpose: "方法对比" }],
		status: "submitted"
	});
	const proposal = createReviewProposal(PROJECT, {
		reviewId: "rv-1",
		status: "generated",
		sections: [{ sectionId: child.id, keyPaperIds: [p2.id] }]
	});
	const mapping = planFulltextMapping({
		sections: [root, child],
		reports: [report],
		workPackages: [wp],
		proposal,
		paperSelections: { [p1.id]: "included", [p2.id]: "excluded", [p3.id]: "priority" },
		paperIds: [p1.id, p2.id, p3.id]
	});
	assert.deepEqual(mapping.mappedPaperIds.sort(), [p1.id, p3.id].sort());
	assert.deepEqual(mapping.mappedSectionIds.sort(), [root.id, child.id].sort());
	assert.equal(mapping.pairs.filter((pair) => pair.paperId === p2.id).length, 0);
	assert.equal(mapping.pairs.some((pair) => pair.paperId === "missing"), false);
	assert.equal(mapping.mappedReportIds.includes(report.id), true);
});

test("reviewStartFulltext persists config, maps papers, retires proposal packages and starts fulltext", async () => {
	const review = createReviewTask(PROJECT, { title: "测试综述", rawRequest: "主题", stage: "proposal" });
	review.proposalState = "completed";
	review.runStatus = "completed";
	review.phase = "synthesizing";
	const root = section({ title: "绪论", order: 0 }, review.id);
	const child = section({ title: "现状", parentId: root.id, order: 0 }, review.id);
	const proposalWp = createReviewWorkPackage(review.id, PROJECT, { title: "方向", sectionIds: [root.id] });
	proposalWp.status = "succeeded";
	const paperA = paper({ title: "A", doi: "10.1/a" });
	const paperB = paper({ title: "B", doi: "10.1/b" });
	const report = createDirectionReport(PROJECT, {
		reviewId: review.id,
		workPackageId: proposalWp.id,
		sectionIds: [root.id, child.id],
		paperIds: [paperA.id, paperB.id],
		status: "submitted"
	});
	const proposal = createReviewProposal(PROJECT, {
		reviewId: review.id,
		// 编辑后的申请书会回到 draft，但 proposalState=completed 仍代表定稿阶段。
		status: "draft",
		existingReviewPaperIds: [paperB.id],
		sections: [{ sectionId: root.id, keyPaperIds: [paperA.id] }]
	});
	const raw = {
		reviews: { [review.id]: review },
		sections: { [root.id]: root, [child.id]: child },
		workPackages: { [proposalWp.id]: proposalWp },
		directionReports: { [report.id]: report },
		proposals: { [proposal.id]: proposal },
		papers: { [paperA.id]: paperA, [paperB.id]: paperB },
		paperLinks: {
			l1: { id: "l1", reviewId: review.id, paperId: paperA.id, selection: "included" },
			l2: { id: "l2", reviewId: review.id, paperId: paperB.id, selection: "priority" }
		},
		sectionPaperLinks: {},
		events: [],
		eventSeq: 0
	};
	let scheduled = 0;
	const service = {
		...reviewFulltextTransitionMethods,
		requireReview(store, reviewId) {
			const row = store.reviews[reviewId];
			if (!row) throw new Error("missing review");
			return row;
		},
		emitReviewEvent(store, reviewId, type, detail = {}) {
			store.eventSeq += 1;
			store.events.push({ reviewId, type, sequence: store.eventSeq, ...detail });
		},
		reviewStore() {
			return {
				snapshot: async () => raw,
				mutate: async (_projectId, fn) => fn(raw)
			};
		},
		async reviewSchedule() { scheduled += 1; }
	};
	await assert.rejects(() => service.reviewStartFulltext({ projectId: PROJECT, reviewId: review.id }), /2 篇文献未就绪/);
	assert.equal(review.stage, "proposal");
	assert.equal(scheduled, 0);
	paperA.material = { status: "ready" };
	paperB.material = { status: "missing" };
	await assert.rejects(() => service.reviewStartFulltext({ projectId: PROJECT, reviewId: review.id }), /1 篇文献未就绪/);
	paperB.material = { status: "ready" };
	review.config.panelPlanning = true;
	await assert.rejects(() => service.reviewStartFulltext({ projectId: PROJECT, reviewId: review.id }), /点击全文撰写/);
	const result = await service.reviewStartFulltext({
		panelConfirmed: true,
		projectId: PROJECT,
		reviewId: review.id,
		config: { targetWordCount: 5000, languagePlan: { draft: "中文", final: "中文", submission: "English" }, targetJournal: "Nature", citationFormat: "numeric" }
	});
	assert.equal(result.stage, "fulltext");
	assert.equal(result.scheduled, true);
	assert.equal(scheduled, 1);
	assert.equal(review.stage, "fulltext");
	assert.equal(review.runStatus, "running");
	assert.equal(review.proposalState, null);
	assert.equal(review.requirements.targetLength.value, 5000);
	assert.equal(review.requirements.targetJournal, "Nature");
	assert.equal(review.fulltextConfig.targetWordCount, 5000);
	assert.equal(review.fulltextTransition.stats.reportCount, 1);
	assert.equal(review.fulltextTransition.stats.paperCount, 2);
	assert.equal(review.fulltextTransition.stats.workPackageCount, 3);
	assert.equal(raw.workPackages[proposalWp.id].deleted, true);
	const created = Object.values(raw.workPackages).filter((wp) => wp.reviewId === review.id && !wp.deleted);
	assert.equal(created.length, 3);
	const readers = created.filter(w => w.unit === "read");
	assert.deepEqual(new Set(readers.map(w => w.paperId)), new Set([paperA.id, paperB.id]));
	assert.equal(created[0].unit, "write");
	assert.deepEqual(created[0].dependencies, readers.map(w => w.id));
	assert.deepEqual(created[0].sectionIds, [root.id, child.id]);
	assert.equal(created[0].status, "ready");
	const links = Object.values(raw.sectionPaperLinks).filter((link) => link.reviewId === review.id);
	assert.equal(links.length, 4, "两章 × 两篇文献各建一条章节关联");
	assert.equal(links.every((link) => link.workPackageIds.includes(created[0].id)), true);
	assert.equal(raw.events.some((event) => event.type === "review.stage_changed"), true);
	// 重复转场被拒绝。
	await assert.rejects(() => service.reviewStartFulltext({ projectId: PROJECT, reviewId: review.id, config: {} }), /已进入全文写作/);
});

test("review progress projection exposes fulltext transition stats and timeline", () => {
	const review = createReviewTask(PROJECT, { title: "转场综述", rawRequest: "主题", stage: "fulltext" });
	review.runStatus = "running";
	review.phase = "planning";
	review.fulltextTransition = {
		state: "completed",
		toStage: "fulltext",
		completedAt: new Date().toISOString(),
		stats: { paperCount: 12, mappedReportCount: 3, workPackageCount: 4 }
	};
	const wp = createReviewWorkPackage(review.id, PROJECT, { title: "绪论", sectionIds: ["sec-1"] });
	wp.status = "running";
	const task = projectReview(review, { workPackages: { [wp.id]: wp }, sections: {}, workerRuns: {} });
	assert.equal(task.subtitle, "文献综述 · 全文写作");
	assert.equal(task.meta.transition.stats.paperCount, 12);
	assert.equal(task.meta.transition.stats.workPackageCount, 4);
	assert.equal(Array.isArray(task.meta.timeline), true);
	assert.equal(task.meta.timeline.at(-1).key, "work-packages");
	assert.equal(task.meta.timeline.every((phase) => phase.status === "done"), true);
});
