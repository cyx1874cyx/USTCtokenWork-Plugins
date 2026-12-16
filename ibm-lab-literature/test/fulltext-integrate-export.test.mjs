import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { saveSection } from "../lib/review/article-git.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createReviewGap,
	createReviewPaper,
	createReviewSection,
	createReviewTask,
	createReviewWorkPackage,
	reviewMethods,
	verifyCitationIntegrity
} from "../lib/review/index.js";
import {
	groupIntegrationSuggestions,
	sectionRevisionsFor,
	summarizeFulltextIntegration
} from "../client/src/review/fulltext-integrate-model.js";

function createHarness(workspacePath) {
	const core = {
		requireProject(projectId) {
			return { id: projectId, workspacePath };
		},
		async ensureProjectWorkspace(projectId) {
			return { id: projectId, path: workspacePath };
		}
	};
	const service = Object.assign({
		ctx: { ibmCore: core, logger: { warn() {} } },
		listBundles() { return []; }
	}, reviewMethods);
	service.reviewUseTestAdapters({
		worker: {
			async start({ run }) {
				return { sessionId: `sess-${run.id}`, done: new Promise(() => {}) };
			},
			async cancel() {}
		}
	});
	return service;
}

test("verifyCitationIntegrity validates contiguous numbers, missing papers and gaps", () => {
	const ok = verifyCitationIntegrity({
		bibliography: [{ number: 1, paperId: "p1" }, { number: 2, paperId: "p2" }],
		citationRefs: [{ paperId: "p1", number: 1 }, { paperId: "p2", number: 2 }]
	}, [{ kind: "gap_unresolved", message: "gap" }]);
	assert.equal(ok.passed, true);
	assert.equal(ok.contiguousNumbers, true);
	assert.equal(ok.bibliographyCount, 2);
	assert.equal(ok.unresolvedGapCount, 1);

	const broken = verifyCitationIntegrity({
		bibliography: [{ number: 1, paperId: "p1" }, { number: 3, paperId: "p2" }],
		citationRefs: [{ paperId: "p1", number: 1 }, { paperId: "p2", number: 3 }]
	}, [{ kind: "citation_paper_missing", message: "missing" }]);
	assert.equal(broken.passed, false);
	assert.equal(broken.contiguousNumbers, false);
	assert.equal(broken.missingPaperCount, 1);
});

test("B6 end-to-end: integrate -> reject section preserving revisions -> re-integrate -> export 4 formats & retry", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ib-review-b6-"));
	try {
		const service = createHarness(dir);
		const projectId = "proj-b6";
		const review = createReviewTask(projectId, { title: "单原子催化电还原综述", stage: "fulltext" });
		review.runStatus = "completed";
		review.phase = "integrating";
		const sec1 = createReviewSection(review.id, projectId, { title: "催化机理", order: 1 });
		const sec2 = createReviewSection(review.id, projectId, { title: "稳定化策略", order: 2 });
		const wp1 = createReviewWorkPackage(review.id, projectId, { title: "第一章工作包", sectionIds: [sec1.id], status: "succeeded" });
		const wp2 = createReviewWorkPackage(review.id, projectId, { title: "第二章工作包", sectionIds: [sec2.id], status: "succeeded" });
		const p1 = createReviewPaper(projectId, { reviewId: review.id, title: "Single-atom catalysis mechanism", authors: ["Zhang, A."], year: 2024, journal: "Nature Catalysis", doi: "10.1038/s41929-024-0001-x" });
		const p2 = createReviewPaper(projectId, { reviewId: review.id, title: "Stability under high current density", authors: ["Li, B."], year: 2025, journal: "JACS", doi: "10.1021/jacs.2025.0002" });
		const gap = createReviewGap(projectId, { reviewId: review.id, sectionId: sec2.id, description: "缺少高电流密度下长期稳定性数据", type: "unanswered", status: "unresolved" });

		await service.reviewStore().mutate(projectId, raw => {
			raw.reviews[review.id] = review;
			raw.sections[sec1.id] = sec1;
			raw.sections[sec2.id] = sec2;
			raw.workPackages[wp1.id] = wp1;
			raw.workPackages[wp2.id] = wp2;
			raw.papers[p1.id] = p1;
			raw.papers[p2.id] = p2;
			raw.gaps[gap.id] = gap;
		});

		const rev1 = await service.reviewSaveSectionRevision({
			projectId, reviewId: review.id, sectionId: sec1.id, authorType: "human",
			content: "第一章初稿论述单原子位点配位环境。",
			citationRefs: [{ paperId: p1.id }]
		});
		await service.reviewSaveSectionRevision({
			projectId, reviewId: review.id, sectionId: sec2.id, authorType: "human",
			content: "第二章论述载体锚定与抗团聚策略。",
			citationRefs: [{ paperId: p2.id }, { paperId: p1.id }]
		});

		// 自动统稿：生成首个全文整合版本
		const autoIntegrated = await service._reviewAutoIntegrateIfNeeded(projectId, review.id);
		assert.ok(autoIntegrated);
		assert.equal(autoIntegrated.bibliographyCount, 2);
		assert.equal(autoIntegrated.citationIntegrity.passed, true);
		assert.equal(autoIntegrated.citationIntegrity.contiguousNumbers, true);
		assert.equal(autoIntegrated.citationIntegrity.unresolvedGapCount, 1);

		// 幂等：章节未变化时不再重复自动统稿
		const skipped = await service._reviewAutoIntegrateIfNeeded(projectId, review.id);
		assert.equal(skipped, null);

		// 局部退回第一章重写：保留历史 revisions、递增 inputVersion、唤醒综述回到 writing
		await assert.rejects(
			() => service.reviewRejectSection({ projectId, reviewId: review.id, sectionId: sec1.id, feedback: "   " }),
			err => err.code === "INVALID_ARGUMENT"
		);
		const rejected = await service.reviewRejectSection({
			projectId, reviewId: review.id, sectionId: sec1.id, feedback: "请补充原位表征证据并对比配位数影响"
		});
		assert.equal(rejected.workPackageId, wp1.id);
		assert.equal(rejected.inputVersion, 2);
		assert.equal(rejected.previousRevisionId, rev1.revisionId);
		assert.equal(rejected.runStatus, "running");
		assert.equal(rejected.phase, "writing");

		// 模拟退回后提交新版正文 v2，确认 v1 和 v2 均保留在 revisions 历史中
		const rev1v2 = await service.reviewSaveSectionRevision({
			projectId, reviewId: review.id, sectionId: sec1.id, authorType: "human",
			content: "第一章修订稿：补充原位 XAS 与配位数对比。",
			citationRefs: [{ paperId: p1.id }, { paperId: p2.id }],
			message: "按审阅意见修订第一章"
		});
		const sec1History = await service.reviewListRevisions({ projectId, reviewId: review.id, sectionId: sec1.id });
		assert.equal(sec1History.total, 2);
		assert.equal(sec1History.revisions.some(r => r.id === rev1.revisionId), true);
		assert.equal(sec1History.revisions.some(r => r.id === rev1v2.revisionId), true);

		// 重新统稿并导出全部四种格式，同时测试单格式失败隔离与重试
		const integrated2 = await service.reviewIntegrate({ projectId, reviewId: review.id });
		assert.equal(integrated2.citationIntegrity.passed, true);
		assert.equal(integrated2.bibliographyCount, 2);
		const read = () => service.reviewReadSectionBody({ projectId, reviewId: review.id });
		const own = (await read()).content;
		assert.ok(own.length > 0);
		await saveSection(await service.reviewArticleDir(projectId), "_integrated", "另一篇综述", "other review");
		assert.equal((await read()).content, own);

		const originalRender = service._reviewRenderExport.bind(service);
		let failBibtexOnce = true;
		service._reviewRenderExport = async (format, doc) => {
			if (format === "bibtex" && failBibtexOnce) {
				failBibtexOnce = false;
				throw new Error("模拟 BibTeX 序列化临时失败");
			}
			return originalRender(format, doc);
		};

		const exported = await service.reviewExport({
			projectId, reviewId: review.id, revisionId: integrated2.revisionId,
			formats: ["markdown", "docx", "ris", "bibtex"]
		});
		assert.deepEqual(exported.succeeded, ["markdown", "docx", "ris"]);
		assert.deepEqual(exported.failed, ["bibtex"]);

		// 重试失败格式（绑定同一 revisionId）
		const retried = await service.reviewExport({
			projectId, reviewId: review.id, revisionId: integrated2.revisionId,
			formats: ["bibtex"]
		});
		assert.deepEqual(retried.succeeded, ["bibtex"]);
		const bibDownload = await service.reviewDownloadExport({ projectId, reviewId: review.id, exportId: retried.exports[0].exportId });
		const bibText = Buffer.from(bibDownload.data, "base64").toString("utf8");
		assert.match(bibText, /@article\{/);
		assert.match(bibText, /10\.1038\/s41929-024-0001-x/);
		assert.match(bibText, /10\.1021\/jacs\.2025\.0002/);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("frontend pure models summarize integration status, suggestions and section history", () => {
	const chapters = [{ id: "s1", title: "一" }, { id: "s2", title: "二" }];
	const revisions = [
		{ id: "r1", sectionId: "s1", authorType: "agent", message: "初稿", createdAt: "2026-12-07T01:00:00Z" },
		{ id: "r2", sectionId: "s1", authorType: "human", message: "修订稿", createdAt: "2026-12-07T02:00:00Z" },
		{ id: "r3", sectionId: "s2", authorType: "agent", message: "二章初稿", createdAt: "2026-12-07T01:30:00Z" },
		{
			id: "full1",
			sectionId: null,
			createdAt: "2026-12-07T01:40:00Z",
			inputVersions: { sectionRevisionIds: ["r1", "r3"] },
			bibliography: [{ number: 1, paperId: "p1" }],
			citationRefs: [{ paperId: "p1", number: 1 }],
			frontMatter: {
				intro: { status: "generated", text: "引言" },
				abstract: { status: "placeholder", text: "占位" },
				conclusion: { status: "generated", text: "结论" }
			},
			suggestions: [
				{ kind: "gap_unresolved", message: "缺口A" },
				{ kind: "bibliography_incomplete", message: "缺DOI" }
			]
		}
	];
	const submitted = new Map([["s1", revisions[1]], ["s2", revisions[2]]]);
	const summary = summarizeFulltextIntegration({ revisions, chapters, submitted });
	assert.equal(summary.hasIntegrated, true);
	assert.equal(summary.stale, true);
	assert.equal(summary.citationIntegrity.passed, true);
	assert.equal(summary.groupedSuggestions.gap.length, 1);
	assert.equal(summary.groupedSuggestions.bibliography.length, 1);
	assert.equal(summary.frontMatter.length, 3);

	const history = sectionRevisionsFor(revisions, "s1");
	assert.equal(history.length, 2);
	assert.equal(history[0].version, 2);
	assert.equal(history[0].authorLabel, "人工");
	assert.equal(history[1].version, 1);

	const grouped = groupIntegrationSuggestions([{ kind: "section_unwritten", message: "未写" }]);
	assert.equal(grouped.unwritten.length, 1);

	// 大纲版本变化、章节重命名或综述修订号变化（如证据弃用）均触发 stale
	const synced = summarizeFulltextIntegration({
		revisions: [{ ...revisions[3], inputVersions: { sectionRevisionIds: ["r2", "r3"], outlineVersion: 2, reviewRevision: 10 }, blocks: [{ sectionId: "s1", sectionTitle: "一" }, { sectionId: "s2", sectionTitle: "二" }] }],
		chapters,
		submitted,
		outlineVersion: 2,
		reviewRevision: 10
	});
	assert.equal(synced.stale, false);
	const evidenceStale = summarizeFulltextIntegration({
		revisions: [{ ...revisions[3], inputVersions: { sectionRevisionIds: ["r2", "r3"], outlineVersion: 2, reviewRevision: 10 }, blocks: [{ sectionId: "s1", sectionTitle: "一" }, { sectionId: "s2", sectionTitle: "二" }] }],
		chapters,
		submitted,
		outlineVersion: 2,
		reviewRevision: 11
	});
	assert.equal(evidenceStale.stale, true);
	const outlineStale = summarizeFulltextIntegration({
		revisions: [{ ...revisions[3], inputVersions: { sectionRevisionIds: ["r2", "r3"], outlineVersion: 2, reviewRevision: 10 }, blocks: [{ sectionId: "s1", sectionTitle: "一" }, { sectionId: "s2", sectionTitle: "二" }] }],
		chapters: [{ id: "s1", title: "一（已改名）" }, { id: "s2", title: "二" }],
		submitted,
		outlineVersion: 3,
		reviewRevision: 10
	});
	assert.equal(outlineStale.stale, true);
});

test("reviewRejectSection reclaims paused running worker runs and aborts them before rescheduling", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ib-review-b6-reclaim-"));
	try {
		const cancelledRuns = [];
		const service = createHarness(dir);
		service._reviewAdapters = {
			...service.reviewAdapters(),
			worker: {
				async start({ run }) {
					return { sessionId: `sess-${run.id}`, done: new Promise(() => {}) };
				},
				async cancel(runId) {
					cancelledRuns.push(runId);
				}
			}
		};
		const projectId = "proj-b6-reclaim";
		const review = createReviewTask(projectId, { title: "回收测试综述", stage: "fulltext" });
		review.runStatus = "paused";
		review.phase = "writing";
		const sec = createReviewSection(review.id, projectId, { title: "机理", order: 1 });
		const wp = createReviewWorkPackage(review.id, projectId, { title: "机理包", sectionIds: [sec.id], status: "paused" });
		const activeRun = {
			id: "run-paused-1", projectId, reviewId: review.id, workPackageId: wp.id,
			stepId: "step-paused-1", status: "running", attempt: 1, revision: 1,
			createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
		};
		const activeStep = {
			id: "step-paused-1", projectId, reviewId: review.id, workPackageId: wp.id,
			status: "running", kind: "synthesize", attempt: 1, revision: 1,
			createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
		};
		let aborted = false;
		service._reviewWorkerSignals = new Map([[activeRun.id, { abort() { aborted = true; } }]]);
		await service.reviewStore().mutate(projectId, raw => {
			raw.reviews[review.id] = review;
			raw.sections[sec.id] = sec;
			raw.workPackages[wp.id] = wp;
			raw.workerRuns[activeRun.id] = activeRun;
			raw.steps[activeStep.id] = activeStep;
		});

		const rejected = await service.reviewRejectSection({
			projectId, reviewId: review.id, sectionId: sec.id, feedback: "暂停后退回重写"
		});
		assert.deepEqual(rejected.reclaimedRunIds, [activeRun.id]);
		assert.equal(rejected.runStatus, "paused");
		assert.equal(aborted, true);
		assert.deepEqual(cancelledRuns, [activeRun.id]);
		const snap = await service.reviewStore().snapshot(projectId);
		assert.equal(snap.workerRuns[activeRun.id].status, "cancelled");
		assert.equal(snap.steps[activeStep.id].status, "cancelled");
		assert.equal(snap.workPackages[wp.id].status, "ready");

		// 恢复综述后调度新运行，且晚到的旧 worker CANCELLED 回调不能取消新派发的替换工作包
		await service.reviewResume({ projectId, reviewId: review.id });
		const snapRunning = await service.reviewStore().snapshot(projectId);
		assert.equal(snapRunning.workPackages[wp.id].status, "running");
		await service._reviewHandleError(projectId, review.id, activeRun.id, { code: "CANCELLED", message: "late cancel" });
		const snapAfterLate = await service.reviewStore().snapshot(projectId);
		assert.equal(snapAfterLate.workPackages[wp.id].status, "running");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("reviewIntegrate keeps snapshot reviewRevision when concurrent changes land during front-matter generation", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ib-review-b6-concurrent-"));
	try {
		const service = createHarness(dir);
		const projectId = "proj-b6-conc";
		const review = createReviewTask(projectId, { title: "并发校验综述", stage: "fulltext" });
		const sec = createReviewSection(review.id, projectId, { title: "机理", order: 1 });
		const p1 = createReviewPaper(projectId, { reviewId: review.id, title: "Paper 1", authors: ["A"], year: 2025, doi: "10.1/p1" });
		await service.reviewStore().mutate(projectId, raw => {
			raw.reviews[review.id] = review;
			raw.sections[sec.id] = sec;
			raw.papers[p1.id] = p1;
		});
		await service.reviewSaveSectionRevision({
			projectId, reviewId: review.id, sectionId: sec.id, authorType: "human",
			content: "正文段落", citationRefs: [{ paperId: p1.id }]
		});
		const before = (await service.reviewStore().snapshot(projectId)).reviews[review.id].revision;
		service._reviewGenerateFrontMatter = async () => {
			await service.reviewStore().mutate(projectId, raw => {
				raw.reviews[review.id].revision += 1;
			});
			return null;
		};
		const outcome = await service.reviewIntegrate({ projectId, reviewId: review.id });
		assert.equal(outcome.revisionRow.inputVersions.reviewRevision, before);
		assert.notEqual(outcome.revisionRow.inputVersions.reviewRevision, outcome.revision);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
