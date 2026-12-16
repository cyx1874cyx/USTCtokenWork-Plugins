import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildMaterialBacklog,
	reviewMaterialBacklogMethods
} from "../lib/review/material-backlog.js";
import {
	createReviewPaper,
	createReviewSection,
	createReviewTask,
	createReviewWorkPackage
} from "../lib/review/contracts.js";
import { isExplicitAbstractFallback, reviewRevisionMethods } from "../lib/review/revisions.js";

const PROJECT = "p1";

function paper(fields) {
	return createReviewPaper(PROJECT, fields);
}

function fixture() {
	const review = createReviewTask(PROJECT, { title: "全文综述", rawRequest: "主题", stage: "fulltext" });
	review.runStatus = "waiting_material";
	const section = createReviewSection(review.id, PROJECT, { title: "绪论", order: 0 });
	const p1 = paper({ reviewId: review.id, title: "缺正文 A", doi: "10.1/a", sourceUrl: "https://doi.org/10.1/a" });
	const p2 = paper({ reviewId: review.id, title: "无法获取 B", doi: "10.1/b" });
	p2.material = { status: "unavailable", updatedAt: "2026-01-01T00:00:00.000Z" };
	const p4 = paper({ reviewId: review.id, title: "已有全文 D", doi: "10.1/d" });
	p4.material = { status: "ready", siStatus: "ready", updatedAt: "2026-01-02T00:00:00.000Z" };
	const wp = createReviewWorkPackage(review.id, PROJECT, { title: "绪论写作", sectionIds: [section.id] });
	wp.status = "waiting_material";
	const other = createReviewTask(PROJECT, { title: "申请书阶段", rawRequest: "主题", stage: "proposal" });
	const p3 = paper({ reviewId: other.id, title: "申请书引用", doi: "10.1/c" });
	const archived = createReviewTask(PROJECT, { title: "已归档", rawRequest: "主题", stage: "fulltext" });
	archived.archived = true;
	const raw = {
		reviews: { [review.id]: review, [other.id]: other, [archived.id]: archived },
		sections: { [section.id]: section },
		papers: { [p1.id]: p1, [p2.id]: p2, [p3.id]: p3, [p4.id]: p4 },
		paperLinks: {
			l1: { id: "l1", reviewId: review.id, paperId: p1.id, selection: "included" },
			l2: { id: "l2", reviewId: review.id, paperId: p2.id, selection: "priority" },
			l3: { id: "l3", reviewId: other.id, paperId: p3.id, selection: "included" },
			l4: { id: "l4", reviewId: review.id, paperId: p4.id, selection: "included" }
		},
		sectionPaperLinks: {
			s1: { id: "s1", reviewId: review.id, paperId: p1.id, sectionId: section.id },
			s2: { id: "s2", reviewId: review.id, paperId: p2.id, sectionId: section.id }
		},
		workPackages: { [wp.id]: wp },
		gaps: {},
		events: [],
		eventSeq: 0
	};
	return { raw, review, other, archived, section, p1, p2, p3, p4, wp };
}

test("proposal uploads only list the explicitly requested review", () => {
	const { raw, other, p3 } = fixture();
	const backlog = buildMaterialBacklog(raw, PROJECT, { reviewId: other.id });
	assert.deepEqual(backlog.items.map(item => item.paperId), [p3.id]);
});

test("buildMaterialBacklog aggregates fulltext reviews and links waiting chapters", () => {
	const { raw, review, p1, p2, section, wp } = fixture();
	const backlog = buildMaterialBacklog(raw, PROJECT);
	assert.equal(backlog.total, 2);
	assert.equal(backlog.reviews.length, 1);
	assert.equal(backlog.reviews[0].reviewId, review.id);
	assert.equal(backlog.waitingWorkPackageCount, 1);
	// 无显式 sourceUrl 的论文由 DOI 派生来源链接，因此两篇都可打开来源。
	assert.equal(backlog.withSourceUrlCount, 2);
	assert.deepEqual(backlog.byStatus, { missing: 1, unavailable: 1 });
	const rowA = backlog.items.find((item) => item.paperId === p1.id);
	assert.equal(rowA.key, `${review.id}|${p1.id}`);
	assert.deepEqual(rowA.waitingWorkPackageIds, [wp.id]);
	assert.deepEqual(rowA.sections, [{ id: section.id, title: "绪论" }]);
	assert.equal(rowA.needsFulltext, true);
	const rowB = backlog.items.find((item) => item.paperId === p2.id);
	assert.equal(rowB.materialStatus, "unavailable");
	// 同一章节等待工作包可能关联多篇缺失论文，两行都应提示同一章节。
	assert.deepEqual(rowB.waitingWorkPackageIds, [wp.id]);

	const scoped = buildMaterialBacklog(raw, PROJECT, { reviewId: review.id });
	assert.equal(scoped.total, 2);
	assert.equal(buildMaterialBacklog(raw, PROJECT, { reviewId: "rv-missing" }).total, 0);
	assert.throws(() => buildMaterialBacklog(raw, ""), /projectId/);
});

test("explicit abstract fallback allows prose while parse failures still block", async () => {
	assert.equal(isExplicitAbstractFallback({ status: "skipped" }), true);
	assert.equal(isExplicitAbstractFallback({ status: "unavailable" }), true);
	assert.equal(isExplicitAbstractFallback({ status: "parse_failed" }), false);
	assert.equal(isExplicitAbstractFallback(null), false);
	const service = {
		...reviewRevisionMethods,
		listBundles() { return []; },
		reviewAdapters() {
			return { reading: { getMaterial: async () => ({ status: "parse_failed" }), isReadingReportReady: async () => false } };
		}
	};
	const raw = {
		reviews: { rv: { requirementsVersion: 1 } },
		papers: {
			p1: { id: "p1", title: "摘要降级论文", material: { status: "skipped", sourceLevel: "abstract" } },
			p2: { id: "p2", title: "解析失败论文", material: { status: "parse_failed" } }
		},
		evidence: {}
	};
	await service._reviewAssertFulltextRead(PROJECT, "rv", raw, [{ paperId: "p1" }]);
	await assert.rejects(() => service._reviewAssertFulltextRead(PROJECT, "rv", raw, [{ paperId: "p2" }]), /尚未完成全文精读/);
});

test("reviewBatchSkipMaterials marks papers skipped, opens gaps and wakes waiting chapters", async () => {
	const { raw, review, p1, p2, p4, wp } = fixture();
	let scheduled = 0;
	const service = {
		...reviewMaterialBacklogMethods,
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
	const beforeRevision = review.revision;
	const result = await service.reviewBatchSkipMaterials({
		projectId: PROJECT,
		reviewId: review.id,
		paperIds: [p1.id, p2.id, p4.id, "paper-missing"],
		reason: "馆际互借未果",
		skip: true
	});
	assert.deepEqual(result.skippedPaperIds.sort(), [p1.id, p2.id].sort());
	assert.deepEqual(result.alreadyReadyPaperIds, [p4.id]);
	assert.deepEqual(result.missingPaperIds, ["paper-missing"]);
	assert.equal(raw.papers[p4.id].material.status, "ready");
	assert.deepEqual(result.readyWorkPackageIds, [wp.id]);
	assert.equal(scheduled, 1);
	assert.notEqual(review.revision, beforeRevision);
	for (const id of [p1.id, p2.id]) {
		assert.equal(raw.papers[id].material.status, "skipped");
		assert.equal(raw.papers[id].material.sourceLevel, "abstract");
		assert.match(raw.papers[id].material.reason, /馆际互借/);
	}
	assert.equal(wp.status, "ready");
	assert.equal(result.gapIds.length, 2);
	const gaps = Object.values(raw.gaps);
	assert.equal(gaps.length, 2);
	assert.ok(gaps.every((gap) => gap.type === "material_missing" && gap.status === "open" && gap.paperId));
	assert.equal(raw.events.filter((event) => event.type === "material.failed").length, 2);
	assert.equal(raw.events.filter((event) => event.type === "work_package.ready").length, 1);
	assert.ok(raw.events.some((event) => event.type === "gap.created"));

	await assert.rejects(() => service.reviewBatchSkipMaterials({ projectId: PROJECT, reviewId: review.id, paperIds: [] }), /paperIds/);
	await assert.rejects(() => service.reviewBatchSkipMaterials({ projectId: PROJECT, reviewId: "rv-missing", paperIds: [p1.id] }), /missing review/);
});
