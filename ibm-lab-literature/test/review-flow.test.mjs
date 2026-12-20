import { test } from "node:test";
import assert from "node:assert/strict";
import { materialGroups, researchDirections, searchHistory } from "../client/src/review/review-paper-groups.js";
import { canResumeResearch, batchRevisionPrompt, stageNavigation, headingEntries, formRequirements, planningPrompt, researchPlanReady, revisionPrompt, REVIEW_STEPS, reviewStep } from "../client/src/review/review-flow.js";
import { requirementRows, proposalPreviewMarkdown } from "../client/src/review/review-display.js";
import { buildProposalDocument } from "../lib/review/proposal-document.js";
import { serializeProposalMarkdown } from "../lib/review/export.js";
import { buildSynthesisBrief } from "../lib/review/proposal-synthesis.js";
import { parsePaperBlocks } from "../client/src/review/review-paper-parse.js";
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

test("one revision request preserves repeated quotes across chapters and refuses mixed documents", () => {
	const first = { target: { kind: "全文", sectionId: "a", revision: "v1" }, offset: 11, quote: "同一原文", note: "补充样本量" };
	const second = { ...first, target: { ...first.target, sectionId: "b" }, offset: 22, note: "说明局限" };
	const prompt = batchRevisionPrompt("r", [first, second]);
	const lines = prompt.split("\n").filter(line => line.startsWith("{")).map(line => JSON.parse(line));
	assert.deepEqual(lines.map(row => [row.位置.sectionId, row.字符偏移, row.修改意见]), [["a", 11, first.note], ["b", 22, second.note]]);
	assert.equal(prompt.match(/lab_review_save_section_revision/g).length, 1);
	assert.throws(() => batchRevisionPrompt("r", []));
	assert.throws(() => batchRevisionPrompt("r", [first, { ...second, target: { kind: "申请书" } }]));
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

test("vertical review progress distinguishes waiting for uploads, writing and a finished manuscript", () => {
	const draft = { review: { stage: "proposal" }, sections: [], planning: true };
	const ready = { review: draft.review, proposal: {}, state: "completed" };
	const writing = { review: { stage: "fulltext", runStatus: "running" }, chapters: 2, written: 1 };
	const stages = [
		draft, { ...draft, sections: [{}] }, { review: draft.review, state: "researching" },
		{ ...ready, state: "generating" }, { ...ready, remaining: 39 }, writing,
		{ ...writing, written: 2, review: { stage: "fulltext", runStatus: "completed" } }
	];
	assert.deepEqual(stages.map(reviewStep), REVIEW_STEPS.map(([id]) => id));
	assert.equal(reviewStep({ ...ready, remaining: 0 }), "writing");
	assert.equal(reviewStep({ ...ready, state: "supplementing" }), "research");
	assert.equal(reviewStep({ ...writing, integrated: true }), "writing");
});

test("paused supplemental searches resume even with a proposal draft", () => {
	const review = { stage: "proposal", runStatus: "paused" };
	const state = "supplementing";
	assert.equal(reviewStep({ review, state, proposal: {} }), "research");
	assert.equal(canResumeResearch(review.runStatus, state), true);
	assert.equal(canResumeResearch("paused", "researching"), true);
	assert.equal(canResumeResearch("paused", "supplement_pending"), false);
	assert.equal(canResumeResearch("paused", "completed"), false);
	assert.equal(canResumeResearch("running", state), false);
});

test("text-only review keeps bibliography hard breaks and original citation numbers", () => {
	const [entry] = parsePaperBlocks("[12] Paper  \n作者 A  \nDOI 10.1/test");
	assert.equal(entry.text, "[12] Paper\n作者 A\nDOI 10.1/test");
});

test("heading rail preserves duplicate targets and scopes excerpts to their own headings", () => {
	const node = (tagName, textContent) => ({ tagName, textContent });
	const first = node("H3", "研究方法");
	const nested = node("H5", "研究方法");
	const entries = headingEntries([node("P", "前言"), node("H1", "综述"), first, node("P", "材料"),
		node("P", "后续内容"), nested, node("LI", "步骤"), node("H2", " "), node("P", "结论")]);
	assert.deepEqual(entries.map(e => [e.level, e.title, e.excerpt]), [
		[1, "综述", ""], [3, "研究方法", "材料"], [5, "研究方法", "步骤"],
	]);
	assert.equal(entries[1].node, first);
	assert.equal(entries[2].node, nested);
	assert.deepEqual(headingEntries([node("P", "无标题")]), []);
});

test("proposal preserves three outline levels with and without decimal labels", () => {
	const outline = [{ id: "a", title: "章" }, { id: "b", parentId: "a", title: "节" }, { id: "c", parentId: "b", title: "小节" }];
	const brief = buildSynthesisBrief({ review: {}, sections: outline, papers: {} });
	assert.deepEqual(JSON.parse(brief).outline.map(s => s.parentId), [null, "a", "b"]);
	const sections = Object.fromEntries(outline.map(s => [s.id, s]));
	for (const decimal of [false, true]) {
		const proposal = { sections: outline.map(s => ({ sectionId: s.id, title: s.title })),
			proposalTemplate: decimal ? { headingScheme: { style: "decimal", maxLevel: 3 } } : null };
		const document = buildProposalDocument({ proposal, sections });
		for (const md of [proposalPreviewMarkdown(proposal, {}, outline), serializeProposalMarkdown(document)]) {
			const headings = md.split("\n").filter(line => /^#+ .*([章节])$/.test(line));
			assert.deepEqual(headings, decimal ? ["# 1 章", "## 1.1 节", "### 1.1.1 小节"] : ["# 章", "## 节", "### 小节"]);
		}
	}
});

test("stage navigation distinguishes saved previews, the running step and future steps", () => {
	const snapshot = { outline: { sections: [{ id: "a" }] }, proposalData: { proposal: { id: "p" } } };
	const stages = stageNavigation("materials", snapshot);
	assert.deepEqual(stages.map(row => row.enabled), [true, true, true, true, true, false, false]);
	assert.deepEqual(stages.filter(row => row.phase === "current").map(row => row.id), ["materials"]);
	assert.ok(stageNavigation("preview", snapshot).every(row => row.enabled));
	assert.equal(stageNavigation("writing", { outline: snapshot.outline }).find(row => row.id === "proposal").enabled, false);
	assert.equal(stageNavigation("requirements", snapshot).filter(row => row.enabled).length, 1);
});

test("requirements preview mirrors saved fields without inventing values or parsing Markdown", () => {
	const req = { topic: "研究主题", purpose: "目标读者", inclusion: ["甲", "乙"], timeRange: { from: 2019 },
		languagePlan: { submission: "English" }, citationFormat: "gb-t-7714", notes: "# 原文" };
	const rows = Object.fromEntries(requirementRows(req));
	assert.equal(rows["写作目的与目标读者"], "目标读者");
	assert.equal(rows["截止年份"], "不限");
	assert.equal(rows["纳入范围"], "甲；乙");
	assert.equal(rows["投稿语言"], "English");
	assert.equal(rows["引用格式"], "GB/T 7714");
	assert.equal(rows["其他要求"], "# 原文");
	assert.equal(rows["目标期刊"], "未填写");
});

test("search groups retain all linked task candidates and exclude unrelated project tasks", () => {
	const snapshot = { review: { stage: "proposal" }, outline: { workPackages: [] }, reports: [],
		papers: [{ paperId: "p", candidateRefs: [{ taskId: "a" }, { taskId: "b" }] }] };
	const tasks = ["a", "other", "b"].map(id => ({ id, title: "综述检索：" + id, candidates: [{ id: "p" }, { id: id + "2" }] }));
	const groups = researchDirections(snapshot, tasks, ["a", "b"]);
	assert.deepEqual(groups.map(g => [g.title, g.rows.length]), [["a", 2], ["b", 2]]);
	assert.equal(groups[1].task.id, "b");
});

test("search fallback uses saved reports after fulltext replaces the search jobs", () => {
	const snapshot = { review: { stage: "fulltext" }, outline: { workPackages: [{ id: "writing" }] },
		reports: [{ workPackageId: "old", scope: "报告方向", paperIds: ["a"] }],
		papers: [{ paperId: "a" }, { paperId: "b" }] };
	const groups = researchDirections(snapshot, [], []);
	assert.deepEqual(groups.map(g => [g.title, g.rows[0].paperId]), [["报告方向", "a"], ["其他文献", "b"]]);
});

test("materials keep download order and exclude rejected papers and duplicate pool rows", () => {
	const groups = materialGroups({ download: { items: [{ paperId: "b" }, { paperId: "a" }] },
		papers: [{ paperId: "a", title: "甲", selection: "included" }, { paperId: "c", selection: "priority" },
			{ paperId: "d", selection: "excluded" }] });
	assert.deepEqual(groups.map(g => g.rows.map(row => row.paperId)), [["b", "a"], ["c"], ["b", "a", "c"]]);
	assert.equal(groups[0].rows[1].title, "甲");
});

test("direction history keeps individual rounds, failed searches and zero results", () => {
	const task = { rounds: [
		{ query: "a", queries: ["a", " b "], fetched: 12, newCount: 0, totalAfter: 20 },
		{ query: "c", status: "failed", error: "timeout" }
	] };
	const [first, second] = searchHistory(task);
	assert.deepEqual(first.terms, ["a", "b"]);
	assert.equal(first.stats, "返回 12 篇 · 新增 0 篇 · 累计 20 篇");
	assert.equal(second.failed, true);
	assert.deepEqual(second.terms, ["c"]);
	assert.equal(second.error, "timeout");
	assert.deepEqual(searchHistory(null), []);
});

test("history displays actual providers and distinguishes partial success from missing metadata", () => {
	const [ok, partial, failed, legacy] = searchHistory({ rounds: [
		{ source: "wos", status: "succeeded", createdAt: "2026-12-16T04:00:00Z" },
		{ source: "open", providers: ["pubmed", "openalex"], failures: [{ source: "crossref" }], status: "succeeded" },
		{ source: "open", status: "failed" }, {}
	] });
	assert.equal(ok.source, "Web of Science");
	assert.equal(ok.status, "成功");
	assert.equal(ok.createdAt, "2026-12-16T04:00:00Z");
	assert.equal(partial.source, "PubMed / OpenAlex");
	assert.equal(partial.unavailable, "Crossref");
	assert.equal(partial.status, "部分成功");
	assert.equal(failed.source, "开放数据库");
	assert.equal(failed.status, "失败");
	assert.equal(legacy.status, "未记录");
});

test("writing and continuable review sessions defer output limits to the host and surface truncation", async () => {
	const requests = [];
	const child = {
		followup() {},
		whenIdle: async () => {},
		session: { snapshotEvents: () => [{ type: "turn/end", data: { reason: { kind: "max-tokens" } } }] }
	};
	const services = {
		agents: {
			get: () => child,
			create: async options => {
				requests.push(options.agentOptions);
				return { agent: child, dispose: async () => {} };
			}
		},
		subagents: { startContinuable: async ({request}) => {
			requests.push(request.agentOptions);
			return { childId: "child" };
		} },
		agentDefaultModel: { currentSelection: () => ({ provider: "test", model: "test" }) }
	};
	const adapter = new RealWorkerAdapter({ get: key => services[key], ibmCore: { requireProject: () => ({ workspacePath: process.cwd() }) } });
	for (const unit of ["write", "direction"]) {
		const task = await adapter.start({ run:{id:unit,projectId:"p1"},workPackage:{id:unit,unit},
			context:{prompt:"test",parentSession:"parent",maxTokens:16000} });
		await assert.rejects(task.done, /max-tokens/);
	}
	assert.deepEqual(requests, Array.from({length:2}, () => ({provider:"test",model:"test"})));
});
