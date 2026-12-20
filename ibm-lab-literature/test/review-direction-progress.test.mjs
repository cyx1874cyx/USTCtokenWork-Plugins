import test from "node:test";
import assert from "node:assert/strict";
import { createReviewTask, createReviewWorkPackage, defaultRequirements, ReviewError } from "../lib/review/contracts.js";
import { reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { reviewDirectionProgressMethods, buildDirectionProgress, DIRECTION_STALL_MS } from "../lib/review/direction-progress.js";
import { TestWorkerAdapter } from "../lib/review/adapters.js";
import { RealWorkerAdapter, REVIEW_WORKER_TOOLS } from "../lib/review/worker-adapter.js";
import {
	directionProgressView, formatDirectionDuration, summarizeDirections
} from "../client/src/review/review-direction-progress-model.js";

const PROJECT = "p1";
const REVIEW = "r1";

function seed(reportStatus = "submitted") {
	const review = createReviewTask(PROJECT, {
		title: "测试综述", rawRequest: "测试主题", requirements: defaultRequirements("测试主题"),
		sessionId: "parent-session", stage: "proposal",
		config: { panelPlanning: true, leaseMs: 60000, maxParallelWorkers: 3, maxModelConcurrency: 4 }
	});
	Object.assign(review, { id: REVIEW, stage: "proposal", runStatus: "running", phase: "searching", proposalState: "researching" });
	const section = (id, title, parentId = null) => ({ id, reviewId: REVIEW, title, parentId, order: 0, deleted: false, status: "pending" });
	const wp = (id, title, sectionIds) => ({
		...createReviewWorkPackage(REVIEW, PROJECT, { title, objective: title, sectionIds }),
		id, status: "ready"
	});
	const report = (id, workPackageId) => ({
		id, reviewId: REVIEW, workPackageId, status: reportStatus, paperIds: [], sectionIds: [],
		createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z"
	});
	return {
		version: 1, eventSeq: 0, events: [], updatedAt: null,
		reviews: { [REVIEW]: review },
		sections: { s1: section("s1", "第一章"), s2: section("s2", "第一节", "s1"), s3: section("s3", "第二章") },
		workPackages: {
			wpA: wp("wpA", "方向 A", ["s1"]),
			wpB: wp("wpB", "方向 B", ["s2"]),
			wpC: wp("wpC", "方向 C", ["s3"])
		},
		workerRuns: {}, steps: {}, searchLinks: {}, paperLinks: {}, sectionPaperLinks: {}, papers: {},
		evidence: {}, gaps: {}, revisions: {}, exports: {}, proposals: {},
		directionReports: {
			repA: report("repA", "wpA"),
			repB: report("repB", "wpB"),
			repC: report("repC", "wpC")
		}
	};
}

function makeService(raw, adapter) {
	const store = {
		async snapshot() { return structuredClone(raw); },
		async mutate(_projectId, fn) { return fn(raw); },
		appendEvent(disk, reviewId, type, detail = {}) {
			disk.eventSeq = (disk.eventSeq ?? 0) + 1;
			const event = { sequence: disk.eventSeq, reviewId, type, ...detail, createdAt: new Date().toISOString() };
			disk.events.push(event);
			return event;
		}
	};
	return {
		...reviewOrchestratorMethods,
		...reviewDirectionProgressMethods,
		ctx: { logger: { warn: () => {} } },
		reviewStore: () => store,
		reviewAdapters: () => ({ worker: adapter }),
		requireReview(base, reviewId) {
			const review = base.reviews?.[reviewId];
			if (!review) throw new ReviewError("NOT_FOUND", `review ${reviewId} not found`);
			return review;
		},
		emitReviewEvent(base, reviewId, type, detail = {}) {
			return store.appendEvent(base, reviewId, type, detail);
		}
	};
}

async function waitFor(check, { timeout = 1500, interval = 10 } = {}) {
	const started = Date.now();
	while (Date.now() - started < timeout) {
		if (await check()) return;
		await new Promise(resolve => setTimeout(resolve, interval));
	}
	throw new Error("waitFor timeout");
}

test("proposal directions in the same chapter run sequentially in one grouped session", async () => {
	const raw = seed();
	const adapter = new TestWorkerAdapter({ default: { kind: "submit", outputs: { summary: "ok" }, delayMs: 5 } });
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => Object.values(raw.workPackages).every(wp => wp.status === "succeeded"));

	const groups = adapter.calls.filter(call => call.kind === "startGroup");
	assert.equal(groups.length, 2);
	const chapterGroup = groups.find(call => call.workPackageIds.includes("wpA"));
	assert.deepEqual([...chapterGroup.workPackageIds].sort(), ["wpA", "wpB"]);
	const otherGroup = groups.find(call => call.workPackageIds.includes("wpC"));
	assert.deepEqual(otherGroup.workPackageIds, ["wpC"]);
	const sessionA = raw.workerRuns[chapterGroup.runIds[0]].sessionId;
	const sessionB = raw.workerRuns[chapterGroup.runIds[1]].sessionId;
	assert.ok(sessionA);
	assert.equal(sessionA, sessionB);
	assert.match(chapterGroup.context.prompt, /同一个会话内按顺序完成本章 2 个方向调研工作包/);
	assert.match(chapterGroup.context.prompt, /workPackageId/);
	assert.match(chapterGroup.context.prompt, /## 工作包 2\/2/);
	for (const wp of Object.values(raw.workPackages)) {
		assert.equal(wp.progress.stage, "submitted");
	}
});

test("group session ending without submitting a direction marks that direction failed", async () => {
	const raw = seed();
	const adapter = new TestWorkerAdapter({
		default: { kind: "submit", outputs: { summary: "ok" } },
		wpB: { kind: "wait_material" }
	});
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => raw.workPackages.wpA.status === "succeeded" && raw.workPackages.wpB.status === "failed" && raw.workPackages.wpC.status === "succeeded");

	assert.equal(raw.workPackages.wpB.status, "failed");
	assert.match(raw.workPackages.wpB.error.message, /未提交该方向成果/);
	assert.equal(raw.workPackages.wpB.progress.stage, "failed");
	const runB = Object.values(raw.workerRuns).find(run => run.workPackageId === "wpB");
	assert.equal(runB.status, "failed");
});

test("direction tool activity, session heartbeat and pause/resume persist live state", async () => {
	const raw = seed("draft");
	const adapter = new TestWorkerAdapter({ default: { kind: "submit", outputs: { summary: "ok" }, delayMs: 250 } });
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => Object.values(raw.workerRuns).length === 3 && Object.values(raw.workerRuns).every(run => run.sessionId));
	const runA = Object.values(raw.workerRuns).find(run => run.workPackageId === "wpA");
	const runB = Object.values(raw.workerRuns).find(run => run.workPackageId === "wpB");
	assert.equal(runA.sessionId, runB.sessionId);

	await service.reviewNoteToolActivity({
		projectId: PROJECT, callerSessionId: runA.sessionId, tool: "search",
		args: { reviewId: REVIEW, workPackageId: "wpA", query: "perovskite" },
		result: { added: 2, fetched: 5, roundId: "rd1" }
	});
	let snap = await service.reviewStore().snapshot(PROJECT);
	let progress = buildDirectionProgress(snap, REVIEW, snap.workPackages.wpA, snap.workerRuns[runA.id]);
	assert.equal(progress.stage, "reading");
	assert.match(progress.label, /新增 2 篇/);
	assert.match(progress.detail, /返回 5 篇/);

	const seenAt = new Date(Date.now() + 1000).toISOString();
	await service.reviewNoteHeartbeat(PROJECT, REVIEW, [runA.id, runB.id], {
		activity: "模型正在生成", eventType: "assistant/message", sessionId: runA.sessionId, at: seenAt
	});
	snap = await service.reviewStore().snapshot(PROJECT);
	assert.equal(snap.workPackages.wpA.progress.activity, "模型正在生成");
	assert.notEqual(snap.workPackages.wpB.progress.activity, "模型正在生成");
	assert.equal(snap.workPackages.wpA.lastProgressAt, seenAt);

	await service.reviewPause({ projectId: PROJECT, reviewId: REVIEW });
	snap = await service.reviewStore().snapshot(PROJECT);
	assert.equal(snap.reviews[REVIEW].runStatus, "paused");
	assert.equal(snap.workPackages.wpA.status, "paused");
	assert.equal(snap.workPackages.wpA.progress.stage, "paused");
	assert.equal(snap.workerRuns[runA.id].status, "cancelled");
	assert.ok(adapter.calls.some(call => call.kind === "cancel" && call.runId === runA.id));

	adapter.script.default.delayMs = 250;
	await new Promise(resolve => setTimeout(resolve, 20));
	await service.reviewResume({ projectId: PROJECT, reviewId: REVIEW });
	await waitFor(() => raw.reviews[REVIEW].runStatus === "running" && Object.values(raw.workPackages).every(wp => wp.status === "running"));
	assert.equal(raw.workPackages.wpA.progress.stage, "starting");
	assert.equal(raw.workPackages.wpB.progress.stage, "queued");
	await service.reviewCancel({ projectId: PROJECT, reviewId: REVIEW });
	assert.equal(raw.reviews[REVIEW].runStatus, "cancelled");
	assert.ok(Object.values(raw.workerRuns).every(run => run.status === "cancelled"));
	await new Promise(resolve => setTimeout(resolve, 30));
});

test("force retry interrupts the stuck chapter session and requeues only its directions", async () => {
	const raw = seed();
	const adapter = new TestWorkerAdapter({ default: { kind: "submit", outputs: { summary: "ok" }, delayMs: 120 } });
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => Object.values(raw.workerRuns).length === 3 && Object.values(raw.workerRuns).every(run => run.sessionId));
	const result = await service.reviewRetryStep({ projectId: PROJECT, reviewId: REVIEW, workPackageId: "wpA", force: true });
	assert.equal(result.forced, true);
	assert.deepEqual([...result.interruptedWorkPackageIds].sort(), ["wpA", "wpB"]);
	assert.equal(result.interruptedRunIds.length, 2);
	const firstAttemptA = Object.values(raw.workerRuns).filter(run => run.workPackageId === "wpA");
	assert.equal(firstAttemptA.length, 2);
	assert.ok(firstAttemptA.some(run => run.status === "cancelled" && run.attempt === 1));
	assert.ok(firstAttemptA.some(run => run.status === "running" && run.attempt === 2));
	assert.equal(raw.workPackages.wpC.status, "running");

	await waitFor(() => raw.workPackages.wpA.status === "succeeded" && raw.workPackages.wpB.status === "succeeded");
	const groups = adapter.calls.filter(call => call.kind === "startGroup");
	assert.ok(groups.length >= 2);
	const retriedGroup = groups.find(call => call.workPackageIds.includes("wpA") && !result.interruptedRunIds.includes(call.runIds[0]));
	assert.ok(retriedGroup);
	assert.deepEqual([...retriedGroup.workPackageIds].sort(), ["wpA", "wpB"]);
});

test("review direction progress model flags stalled directions and summarizes counts", () => {
	const now = Date.parse("2026-01-01T00:10:00.000Z");
	const running = {
		id: "wp1", title: "方向一", status: "running", createdAt: "2026-01-01T00:00:00.000Z",
		progress: {
			stage: "searching", label: "正在检索：perovskite", activity: "正在调用 lab_review_search",
			lastProgressAt: new Date(now - DIRECTION_STALL_MS - 5000).toISOString(),
			startedAt: "2026-01-01T00:00:00.000Z", searches: 2, papers: 3, search: { status: "running" }
		}
	};
	const done = {
		id: "wp2", title: "方向二", status: "succeeded",
		progress: { stage: "submitted", label: "已提交方向调研报告", reportStatus: "submitted", papers: 4 }
	};
	const view = directionProgressView(running, { now });
	assert.equal(view.stalled, true);
	assert.equal(view.canForceRetry, true);
	assert.equal(view.statusLabel, "调研中");
	assert.equal(view.searches, 2);
	assert.equal(formatDirectionDuration(125000), "2 分 5 秒");
	const doneView = directionProgressView(done, { now });
	assert.equal(doneView.stalled, false);
	assert.equal(doneView.reportSubmitted, true);
	const samples = summarizeDirections([
		{ ...running, deleted: true }, running, done,
		{ id: "wp3", status: "failed", error: { message: "网络失败" }, progress: { stage: "failed", error: "网络失败" } }
	], { now });
	assert.equal(samples.counts.total, 3);
	assert.equal(samples.counts.running, 1);
	assert.equal(samples.counts.stalled, 1);
	assert.equal(samples.counts.succeeded, 1);
	assert.equal(samples.counts.failed, 1);
	assert.equal(samples.counts.submittedReports, 1);
	assert.equal(samples.counts.searches, 2);
	assert.equal(samples.counts.papers, 7);
});

test("RealWorkerAdapter.startGroup creates one background session for multiple work packages", async () => {
	let created = 0, disposed = 0, allow, message, persona, meta, bound = null;
	const agents = {
		create: async options => {
			created += 1;
			meta = options.meta;
			assert.equal(Object.hasOwn(options.agentOptions, "maxTokens"), false);
			options.setup({
				tools: { restrict: mask => { allow = mask.allow; }, presentAs: () => {} },
				systemPrompt: { getSectionOrder: () => 0, section: part => { persona = part.text; } }
			});
			return {
				agent: {
					followup: row => { message = row; },
					whenIdle: () => Promise.resolve(),
					session: { snapshotEvents: () => [{ type: "turn/end", data: { reason: { kind: "completed" } } }] }
				},
				dispose: async () => { disposed += 1; }
			};
		}
	};
	const services = { agents, agentDefaultModel: { currentSelection: () => ({ provider: "test", model: "test" }) } };
	const worker = new RealWorkerAdapter({
		get: key => services[key],
		ibmCore: {
			requireProject: () => ({ workspacePath: process.cwd() }),
			getProjectSession: () => ({ workspaceId: "ws-1" }),
			bindProjectSession: async args => { bound = args; }
		}
	});
	const runs = [{ id: "run-1", workPackageId: "wp1" }, { id: "run-2", workPackageId: "wp2" }];
	const workPackages = [{ id: "wp1" }, { id: "wp2" }];
	const started = await worker.startGroup({
		projectId: PROJECT, reviewId: REVIEW, runs, workPackages,
		context: { stage: "proposal", prompt: "同一章节顺序任务", parentSession: "parent-1" },
		signal: new AbortController().signal
	});
	const outcome = await started.done;
	assert.equal(outcome.status, "succeeded");
	assert.equal(created, 1);
	assert.equal(disposed, 1);
	assert.equal(meta.origin, undefined);
	assert.equal(meta.parentSession, undefined);
	assert.deepEqual(bound, { projectId: PROJECT, sessionId: started.sessionId, workspaceId: "ws-1" });
	assert.deepEqual(allow, REVIEW_WORKER_TOOLS);
	assert.match(persona, /同一个会话内负责本章全部方向调研工作包/);
	assert.match(JSON.stringify(message), /projectId=p1/);
	assert.match(JSON.stringify(message), /同一章节顺序任务/);
	assert.equal(worker.handles.size, 0);
});

test("chapter workers start leases only after admission and a preceding submission", async () => {
	const raw = seed();
	raw.reviews[REVIEW].config.maxModelConcurrency = 1;
	const adapter = new TestWorkerAdapter({ default: { kind: "submit", delayMs: 150 } });
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => Object.values(raw.workerRuns).some(r => r.sessionId));
	const runs = Object.values(raw.workerRuns);
	const first = runs.find(r => r.workPackageId === "wpA");
	const next = runs.find(r => r.workPackageId === "wpB");
	const waiting = runs.find(r => r.workPackageId === "wpC");
	assert.ok(first.leaseUntil);
	assert.equal(next.leaseUntil, null);
	assert.equal(waiting.leaseUntil, null);
	await assert.rejects(service.reviewSubmitWorkPackage({ projectId: PROJECT, reviewId: REVIEW, runId: next.id }), /前一个工作包/);
	await waitFor(() => first.status === "succeeded");
	assert.ok(next.leaseUntil);
	assert.equal(waiting.leaseUntil, null);
	await waitFor(() => waiting.status === "succeeded");
});

test("startup recovers orphaned synthesizing state and restarts proposal synthesis", async () => {
	const raw = seed();
	for (const wp of Object.values(raw.workPackages)) wp.status = "succeeded";
	raw.reviews[REVIEW].proposalState = "synthesizing";
	raw.reviews[REVIEW].proposalPending = false;
	raw.reviews[REVIEW].proposalProgress = { phase: "sections", label: "阶段 2/2：生成详细大纲" };
	const service = makeService(raw, new TestWorkerAdapter());
	let restarted = 0;
	service._reviewRunProposalPipeline = async () => { restarted += 1; };
	await service.reviewRecoverSearches(PROJECT);
	assert.equal(raw.reviews[REVIEW].proposalState, "reports_ready");
	assert.equal(raw.reviews[REVIEW].proposalPending, true);
	assert.equal(raw.reviews[REVIEW].proposalProgress, null);
	assert.equal(restarted, 1);
});

test("startup retries a pending reports_ready synthesis left by a previous failure", async () => {
	const raw = seed();
	for (const wp of Object.values(raw.workPackages)) wp.status = "succeeded";
	raw.reviews[REVIEW].proposalState = "reports_ready";
	raw.reviews[REVIEW].proposalPending = true;
	raw.reviews[REVIEW].proposalError = { code: "PARSE_FAILED", message: "截断" };
	const service = makeService(raw, new TestWorkerAdapter());
	let restarted = 0;
	service._reviewRunProposalPipeline = async () => { restarted += 1; };
	await service.reviewRecoverSearches(PROJECT);
	assert.equal(raw.reviews[REVIEW].proposalError, null);
	assert.equal(raw.reviews[REVIEW].proposalPending, true);
	assert.equal(restarted, 1);
});

test("startup recovers lost leases and interrupted searches without disturbing a live or paused review", async () => {
	const raw = seed();
	const service = makeService(raw, new TestWorkerAdapter());
	let scheduled = 0;
	service.reviewSchedule = async () => { scheduled++; };
	service._reviewLeaseOwner = "new";
	for (const wp of Object.values(raw.workPackages)) wp.status = "running";
	raw.workerRuns.old = { id: "old", reviewId: REVIEW, workPackageId: "wpA", status: "running", leaseOwner: "old", leaseUntil: null };
	raw.workerRuns.live = { id: "live", reviewId: REVIEW, workPackageId: "wpB", status: "running", leaseOwner: "new" };
	raw.workPackages.wpC.status = "succeeded";
	raw.searchLinks.link = { reviewId: REVIEW, workPackageId: "wpA", rounds: [{ status: "running" }, { status: "succeeded" }] };
	raw.reviews[REVIEW].runStatus = "paused";
	await service.reviewRecoverSearches(PROJECT);
	assert.equal(scheduled, 0);
	raw.reviews[REVIEW].runStatus = "running";
	await service.reviewRecoverSearches(PROJECT);
	assert.equal(scheduled, 1);
	assert.equal(raw.workerRuns.old.status, "cancelled");
	assert.equal(raw.workerRuns.live.status, "running");
	assert.equal(raw.workPackages.wpA.status, "ready");
	assert.equal(raw.workPackages.wpC.status, "succeeded");
	assert.deepEqual(raw.searchLinks.link.rounds.map(r => r.status), ["cancelled", "succeeded"]);
});

test("screened papers and reasons flow into proposal synthesis without any report-writing tool", async () => {
	const { buildSynthesisBrief } = await import("../lib/review/proposal-synthesis.js");
	const raw = seed();
	raw.directionReports = {};
	const script = {};
	for (const [id, wp] of Object.entries(raw.workPackages)) {
		raw.papers[id] = { id, title: wp.title, abstract: "摘要核实", reviewId: REVIEW };
		raw.paperLinks[id] = { paperId: id, reviewId: REVIEW, workPackageIds: [id], selection: "pending" };
		script[id] = { kind: "submit", outputs: { screening: [{ paperId: id, selection: "priority", reason: "题录匹配" }] } };
	}
	const adapter = new TestWorkerAdapter(script);
	const service = makeService(raw, adapter);
	await service.reviewSchedule(PROJECT, REVIEW);
	await waitFor(() => raw.reviews[REVIEW].proposalState === "reports_ready");
	const reports = Object.values(raw.directionReports);
	assert.equal(reports.length, 3);
	assert.ok(reports.every(r => r.kind === "screening" && !r.summary));
	assert.ok(Object.values(raw.paperLinks).every(l => l.selection === "priority"));
	assert.doesNotMatch(adapter.calls[0].context.prompt, /save_direction_report/);
	const brief = JSON.parse(buildSynthesisBrief({ review: raw.reviews[REVIEW], reports, papers: raw.papers }));
	assert.equal(brief.papers.length, 3);
	assert.equal(brief.reports[0].keyPapers[0].usage, "题录匹配");
	assert.equal(brief.reports[0].sectionIds.length, 1);
	assert.equal(brief.reports[0].paperIds, undefined);
});

test("synthesis brief keeps extra report paperIds and carries supplement budget context", async () => {
	const { buildSynthesisBrief } = await import("../lib/review/proposal-synthesis.js");
	const reports = [
		{ id: "rep", kind: "screening", sectionIds: ["s1"], paperIds: ["p1"], keyPapers: [{ paperId: "p1", usage: "匹配" }] },
		{ id: "legacy", kind: "report", sectionIds: ["s1"], paperIds: ["p1", "p2"], keyPapers: [{ paperId: "p1", usage: "核心" }] }
	];
	const brief = JSON.parse(buildSynthesisBrief({
		review: { requirements: { topic: "主题" } }, sections: [], papers: { p1: { id: "p1", title: "A" }, p2: { id: "p2", title: "B" } },
		reports, validPaperIds: ["p1", "p2"],
		supplementInfo: { roundsUsed: 2, maxRounds: 3, remainingRounds: 1, canSupplement: true, previousQueries: ["旧补检"] }
	}));
	assert.equal(brief.reports[0].paperIds, undefined);
	assert.equal(brief.reports[1].paperIds[0], "p2");
	assert.deepEqual(brief.supplement.previousQueries, ["旧补检"]);
	assert.equal(brief.supplement.remainingRounds, 1);
});

test("unexpected proposal pipeline failure returns to retryable reports_ready instead of hanging", async () => {
	const { reviewProposalSynthesisMethods } = await import("../lib/review/proposal-synthesis.js");
	const raw = seed();
	raw.reviews[REVIEW].proposalState = "synthesizing";
	raw.reviews[REVIEW].proposalPending = false;
	const store = {
		async snapshot() { return structuredClone(raw); },
		async mutate(_projectId, fn) { return fn(raw); }
	};
	const service = {
		...reviewProposalSynthesisMethods,
		ctx: { logger: { warn: () => {} } },
		reviewStore: () => store,
		requireReview(base, reviewId) { return base.reviews[reviewId]; },
		emitReviewEvent() {},
		async _reviewProposalPipelineRun() { throw new Error("boom"); }
	};
	const result = await service._reviewRunProposalPipeline(PROJECT, REVIEW);
	assert.equal(result.status, "synthesis_failed");
	assert.equal(raw.reviews[REVIEW].proposalState, "reports_ready");
	assert.equal(raw.reviews[REVIEW].proposalPending, true);
	assert.equal(raw.reviews[REVIEW].proposalError.message, "boom");
});

test("proposal section generation is batched so large outlines do not hit the output token limit", async () => {
	const { reviewProposalSynthesisMethods } = await import("../lib/review/proposal-synthesis.js");
	const outline = Array.from({ length: 45 }, (_, index) => ({ sectionId: `sec-${index + 1}`, title: `章节 ${index + 1}`, parentId: null }));
	const prompts = [];
	const agent = {
		session: { snapshotEvents: () => events },
		followup(message) {
			const text = message.content.map(part => part.text ?? "").join("");
			prompts.push(text);
			let answer;
			if (text.includes("阶段 1/2")) {
				answer = JSON.stringify({ title: "T", importance: "I", significance: "S", readership: "R", existingReviews: "E", existingReviewPaperIds: [], outlineAdjustments: [], supplementRequests: [], language: "zh" });
			} else {
				const ids = [...text.matchAll(/"sectionId":"(sec-[^"]+)"/g)].map(match => match[1]);
				answer = JSON.stringify({ sections: ids.map(sectionId => ({ sectionId, title: sectionId, contentNote: "说明", keyPaperIds: [] })) });
			}
			events.push({ type: "assistant/message", data: { message: { content: [{ type: "text", text: answer }] } } });
			events.push({ type: "turn/end", data: { reason: { kind: "completed" } } });
		},
		whenIdle: async () => {}
	};
	const events = [];
	const service = {
		...reviewProposalSynthesisMethods,
		ctx: {
			logger: { warn: () => {} },
			get(key) {
				if (key === "agents") return { create: async () => ({ agent, dispose: async () => {} }) };
				if (key === "agentDefaultModel") return { currentSelection: () => ({ provider: "p", model: "m" }) };
				return undefined;
			},
			ibmCore: { requireProject: () => ({ workspacePath: process.cwd() }) }
		},
		async _reviewSetProposalProgress() {}
	};
	const review = { id: REVIEW, sessionId: "root", requirements: {}, config: { proposalGenTimeoutMs: 5000 } };
	const brief = JSON.stringify({ outline, papers: [], reports: [] });
	const generated = await service._reviewGenerateProposal(PROJECT, review, brief, "zh", { canSupplement: true, roundsUsed: 1, maxRounds: 3, remainingRounds: 2 });
	assert.equal(generated.sections.length, 45);
	assert.deepEqual(generated.sections.map(row => row.sectionId), outline.map(row => row.sectionId));
	const sectionPrompts = prompts.filter(text => text.includes("阶段 2/2"));
	assert.equal(sectionPrompts.length, 3);
	for (const text of sectionPrompts) {
		const count = [...text.matchAll(/"sectionId":"sec-/g)].length;
		assert.ok(count > 0 && count <= 20, `每批章节数应不超过 20，实际 ${count}`);
	}
});

test("timeout preserves unscreened candidates and requeues siblings without a false successful report", async () => {
	const raw = seed();
	raw.directionReports = {};
	const service = makeService(raw, new TestWorkerAdapter());
	service.reviewSchedule = async () => {};
	for (const id of ["wpA", "wpB"]) {
		raw.workPackages[id].status = "running";
		raw.workerRuns[id] = { id, workPackageId: id, reviewId: REVIEW, status: "running", screeningOnly: true, queued: id === "wpB" };
	}
	raw.papers.p = { id: "p", reviewId: REVIEW };
	raw.paperLinks.p = { reviewId: REVIEW, paperId: "p", workPackageIds: ["wpA"], selection: "pending" };
	await service._reviewHandleGroupError(PROJECT, REVIEW, ["wpA", "wpB"], new ReviewError("TIMEOUT", "timeout"));
	assert.equal(raw.workPackages.wpA.status, "failed");
	assert.equal(raw.workPackages.wpB.status, "ready");
	assert.deepEqual(raw.directionReports, {});
	assert.equal(raw.paperLinks.p.selection, "pending");
});
