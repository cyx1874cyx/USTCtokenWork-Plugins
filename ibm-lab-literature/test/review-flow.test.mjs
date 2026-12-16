import { test } from "node:test";
import assert from "node:assert/strict";
import { formRequirements, planningPrompt, researchPlanReady, revisionPrompt } from "../client/src/review/review-flow.js";
import { validateRequirementPatch } from "../lib/review/tasks.js";
import { reviewOrchestratorMethods } from "../lib/review/orchestrator.js";
import { RealWorkerAdapter, REVIEW_WORKER_TOOLS } from "../lib/review/worker-adapter.js";

test("panel answers match the requirement contract and planning stops before research", () => {
	const data = new Map(Object.entries({ topic: " 课题 ", from: "2015", to: "2025", inclusion: "甲；乙", words: "8000", styleRegister: "journal", draft: "中文", final: "English", citationFormat: "numeric" }));
	const patch = formRequirements(data);
	validateRequirementPatch(patch);
	assert.equal(patch.topic, "课题");
	assert.deepEqual(patch.inclusion, ["甲", "乙"]);
	assert.equal(patch.targetLength.value, 8000);
	assert.equal(patch.languagePlan.final, "English");
	assert.match(planningPrompt("r1"), /禁止调用 lab_review_start/);
	data.set("to", "2010");
	assert.throws(() => formRequirements(data), /年份/);
	data.set("topic", " ");
	assert.throws(() => formRequirements(data), /主题/);
});

test("panel research requires current revision, explicit confirmation and complete coverage", async () => {
	const review = { id: "r", stage: "proposal", runStatus: "draft", revision: 4, config: { panelPlanning: true } };
	const sections = [{ id: "a", reviewId: "r" }, { id: "b", reviewId: "r" }];
	const wp = { reviewId: "r", status: "ready", sectionIds: ["a"] };
	let scheduled = 0;
	const service = {
		...reviewOrchestratorMethods, requireReview: () => review,
		reviewStore: () => ({ mutate: (_, fn) => fn({ sections, workPackages: [wp] }) }),
		reviewSchedule: async () => { scheduled++; }
	};
	const start = expectedRevision => service.reviewStart({ projectId: "p", reviewId: "r", expectedRevision });
	assert.equal(researchPlanReady(sections, [wp]), false);
	await assert.rejects(start(), /开始调研/);
	await assert.rejects(start(3), /重新确认/);
	await assert.rejects(start(4), /所有章节/);
	wp.sectionIds.push("b");
	wp.status = "stale";
	assert.equal(researchPlanReady(sections, [wp]), false);
	await assert.rejects(start(4), /所有章节/);
	assert.equal(scheduled, 0);
	wp.status = "ready";
	assert.equal(researchPlanReady(sections, [wp]), true);
	assert.equal((await start(4)).phase, "searching");
	assert.equal(scheduled, 1);
});

test("all three review products route the selected quote and revision to the appropriate writer", () => {
	for (const [kind, tool] of [["分节大纲", "update_outline"], ["申请书", "save_proposal"], ["全文", "save_section_revision"]]) {
		const prompt = revisionPrompt("review-42", { kind, revision: "v2" }, "选中文本", "补充对照组");
		for (const item of ["review-42", kind, "v2", "选中文本", "补充对照组", "lab_review_" + tool]) assert.ok(prompt.includes(item));
	}
});

test("background review workers retain scoped tools, project and cancellation on hosts without startContinuable", async () => {
	let disposed = 0, persona, message, allow, hold = false;
	const agents = { create: async ({ setup }) => {
		setup({ tools: { restrict: mask => { allow = mask.allow; } },
			systemPrompt: { getSectionOrder: () => 0, section: part => { persona = part.text; } } });
		return { agent: { followup: row => { message = row; }, whenIdle: () => hold ? new Promise(() => {}) : Promise.resolve(),
			session: { snapshotEvents: () => [{ type: "turn/end", data: { reason: { kind: "completed" } } }] } },
			dispose: async () => { disposed++; } };
	} };
	const services = { agents, agentDefaultModel: { currentSelection: () => ({ provider: "test", model: "test" }) } };
	const worker = new RealWorkerAdapter({ get: key => services[key], ibmCore: { requireProject: () => ({ workspacePath: process.cwd() }) } });
	const start = stage => worker.start({ run: { id: "run", projectId: "p1" }, context: { stage, prompt: "test" } });
	const proposal = await start("proposal");
	assert.equal((await proposal.done).status, "succeeded");
	assert.deepEqual(allow, REVIEW_WORKER_TOOLS);
	assert.match(persona, /申请书/);
	assert.match(JSON.stringify(message), /projectId=p1/);
	hold = true;
	const writing = await start("fulltext");
	await worker.cancel("run");
	await assert.rejects(writing.done, { code: "CANCELLED" });
	assert.equal(disposed, 2);
	assert.equal(worker.handles.size, 0);
});
