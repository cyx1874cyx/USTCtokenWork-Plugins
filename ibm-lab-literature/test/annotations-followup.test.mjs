import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { annotationMethods } from "../lib/tasks/annotations.js";

const projectId = "project-annotations";
const bundleId = "bundle-annotations";
const annotationId = "annotation-1";

function annotation(overrides = {}) {
	return {
		id: annotationId,
		source: "pdf",
		page: 2,
		kind: "text",
		rects: [],
		pin: { x: 0.4, y: 0.5 },
		quote: "原文段落",
		question: "原始问题",
		shortAnswer: "原始回答",
		modelAnswer: "原始回答",
		draftAnswer: "",
		basis: [],
		sources: [],
		status: "answered",
		edited: false,
		error: "",
		messages: [
			{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" },
			{ role: "assistant", text: "原始回答", at: "2026-11-23T00:00:01.000Z" }
		],
		createdAt: "2026-11-23T00:00:00.000Z",
		updatedAt: "2026-11-23T00:00:01.000Z",
		...overrides
	};
}

async function setup(t, item = annotation()) {
	const entryDir = await mkdtemp(join(tmpdir(), "literature-annotations-"));
	t.after(() => rm(entryDir, { recursive: true, force: true }));
	const bundle = { id: bundleId, projectId, entryDir, pdfSha256: "pdf-sha", title: "Paper" };
	const file = join(entryDir, "annotations.json");
	await writeFile(file, JSON.stringify({
		version: 1,
		bundleId,
		pdfSha256: "pdf-sha",
		items: [item],
		updatedAt: "2026-11-23T00:00:01.000Z"
	}), "utf8");
	const service = {
		...annotationMethods,
		readerBundle: () => bundle,
		requireProject: () => ({ workspacePath: entryDir }),
		ctx: { get: () => undefined },
		annotationJobs: new Map()
	};
	return { service, entryDir, read: async () => JSON.parse(await readFile(file, "utf8")) };
}

async function settle(service, id = annotationId) {
	// Transport retries wait 1.5 seconds before calling the model again.
	const deadline = performance.now() + 5000;
	while (performance.now() < deadline) {
		if (!service.annotationJobs.has(id)) return;
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	throw new Error("annotation job did not settle");
}

function completedTurn(text) {
	return [
		{ type: "assistant/message", data: { message: { content: [{ type: "text", text }] } } },
		{ type: "turn/end", data: { reason: { kind: "completed" } } }
	];
}

function lengthCappedTurn() {
	return [{ type: "turn/end", data: { reason: { kind: "max-tokens" } } }];
}

function truncatedAnswerTurn(text) {
	return [
		{ type: "assistant/message", data: { message: { content: [{ type: "text", text }] } } },
		{ type: "turn/end", data: { reason: { kind: "max-tokens" } } }
	];
}

/** 模拟宿主 agents：按顺序返回每次调用的事件，并记录每次的 token 预算。 */
function fakeModelContext(turns, prompts = []) {
	const budgets = [];
	return {
		budgets,
		prompts,
		ctx: {
			get(name) {
				if (name === "agents") {
					return {
						async create(options) {
							options.setup?.({
								tools: { restrict() {}, presentAs() {} },
								systemPrompt: { getSectionOrder: () => 0, section() {} }
							});
							budgets.push(options.agentOptions.maxTokens);
							const next = turns.shift();
							if (next instanceof Error) throw next;
							const events = next ?? [];
							return {
								agent: {
									followup(message) {
										prompts.push((message?.content ?? []).map((block) => block?.text ?? "").join("\n"));
									},
									whenIdle: async () => {},
									session: { snapshotEvents: () => events }
								},
								dispose: async () => {}
							};
						}
					};
				}
				if (name === "agentDefaultModel") {
					return { currentSelection: () => ({ provider: "test-provider", model: "test-model" }) };
				}
				return undefined;
			}
		}
	};
}

test("a length-capped answer retries once with a larger token budget", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx, budgets } = fakeModelContext([
		lengthCappedTurn(),
		completedTurn('{"shortAnswer":"重试后的回答","basis":[],"sources":[]}')
	]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	assert.deepEqual(budgets, [8192, 16000]);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.shortAnswer, "重试后的回答");
	assert.equal(item.messages.at(-1).text, "重试后的回答");
});

test("length-capped follow-ups report a length-limit error instead of no reply", async (t) => {
	const { service, read } = await setup(t);
	const { ctx, budgets } = fakeModelContext([lengthCappedTurn(), lengthCappedTurn()]);
	service.ctx = ctx;
	await service.annotationsAsk({ projectId, bundleId, annotationId, question: "为什么没有回复" });
	await settle(service);
	assert.deepEqual(budgets, [8192, 16000]);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.pendingFollow, false);
	assert.equal(item.followupError, "模型推理超出长度上限，未能生成回答，请重试或缩短问题");
	assert.deepEqual(item.messages.map((message) => message.role), ["user", "assistant", "user"]);
});

test("a truncated answer keeps its generated text when the larger-budget retry is also truncated", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx, budgets } = fakeModelContext([
		truncatedAnswerTurn('{"shortAnswer":"已经写完的正文","basis":[{"page":2,"quote":"原'),
		lengthCappedTurn()
	]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	assert.deepEqual(budgets, [8192, 16000]);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.modelAnswer, "已经写完的正文");
	assert.equal(item.shortAnswer, "已经写完的正文（回答因长度上限被截断，可重试获取完整内容）");
	assert.equal(item.truncated, true);
	assert.equal(item.messages.at(-1).role, "assistant");
	assert.equal(item.messages.at(-1).text, item.shortAnswer);
});

test("a truncated follow-up keeps its generated text with a truncation note", async (t) => {
	const { service, read } = await setup(t);
	const { ctx } = fakeModelContext([
		truncatedAnswerTurn('{"shortAnswer":"追问的部分回答","basis":['),
		lengthCappedTurn()
	]);
	service.ctx = ctx;
	await service.annotationsAsk({ projectId, bundleId, annotationId, question: "继续说说" });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.pendingFollow, false);
	assert.equal(item.followupError, "");
	assert.equal(item.messages.at(-1).role, "assistant");
	assert.match(item.messages.at(-1).text, /追问的部分回答（回答因长度上限被截断/);
});

test("a network retry does not consume the larger-budget retry", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx, budgets } = fakeModelContext([
		new Error("fetch failed"),
		lengthCappedTurn(),
		completedTurn('{"shortAnswer":"第三次成功","basis":[],"sources":[]}')
	]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	assert.deepEqual(budgets, [8192, 8192, 16000]);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.shortAnswer, "第三次成功");
});

test("a mid-string truncation keeps the readable prefix instead of raw JSON", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		modelAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx } = fakeModelContext([
		truncatedAnswerTurn('{"shortAnswer":"实验结果显示'),
		lengthCappedTurn()
	]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.truncated, true);
	assert.equal(item.modelAnswer, "实验结果显示");
	assert.equal(item.shortAnswer, "实验结果显示（回答因长度上限被截断，可重试获取完整内容）");
	assert.doesNotMatch(item.shortAnswer, /shortAnswer|[{[]/);
});

test("an incomplete unicode escape is not stored as literal text", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		modelAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx } = fakeModelContext([
		truncatedAnswerTurn('{"shortAnswer":"\\u4'),
		lengthCappedTurn()
	]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "failed");
	assert.equal(item.shortAnswer, "");
	assert.equal(item.truncated, false);
	assert.equal(item.error, "模型推理超出长度上限，未能生成回答，请重试或缩短问题");
});

test("an unterminated JSON answer is marked truncated even when the turn completes", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		modelAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx } = fakeModelContext([completedTurn('{"shortAnswer":"unfinished')]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.truncated, true);
	assert.equal(item.modelAnswer, "unfinished");
	assert.equal(item.shortAnswer, "unfinished（回答因长度上限被截断，可重试获取完整内容）");
});

test("a JSON fragment without answer text is not treated as an answer", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		shortAnswer: "",
		modelAnswer: "",
		error: "旧错误",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	const { ctx } = fakeModelContext([truncatedAnswerTurn("{"), lengthCappedTurn()]);
	service.ctx = ctx;
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "failed");
	assert.equal(item.shortAnswer, "");
	assert.equal(item.truncated, false);
	assert.equal(item.error, "模型推理超出长度上限，未能生成回答，请重试或缩短问题");
	assert.deepEqual(item.messages.map((message) => message.role), ["user"]);
});

test("retrying the main question after a follow-up asks the original question", async (t) => {
	const { service, read } = await setup(t);
	const { ctx, prompts } = fakeModelContext([
		completedTurn('{"shortAnswer":"追问回答","basis":[],"sources":[]}'),
		completedTurn('{"shortAnswer":"主问题重答","basis":[],"sources":[]}')
	]);
	service.ctx = ctx;
	await service.annotationsAsk({ projectId, bundleId, annotationId, question: "这是追问 Q2" });
	await settle(service);
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	await settle(service);
	assert.equal(prompts.length, 2);
	assert.match(prompts[0], /读者当前问题：这是追问 Q2/);
	assert.match(prompts[1], /读者当前问题：原始问题/);
	assert.doesNotMatch(prompts[1], /这是追问 Q2/);
	const item = (await read()).items[0];
	assert.equal(item.question, "原始问题");
	assert.equal(item.shortAnswer, "主问题重答");
	assert.equal(item.modelAnswer, "主问题重答");
	assert.equal(item.messages.at(-1).text, "主问题重答");
});

test("retrying a truncated answer clears the truncation flag before regenerating", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "answered",
		truncated: true,
		shortAnswer: "部分正文（回答因长度上限被截断，可重试获取完整内容）",
		modelAnswer: "部分正文"
	}));
	let release;
	const gate = new Promise((resolve) => { release = resolve; });
	service.annotationAnswer = async () => {
		await gate;
		return { shortAnswer: "完整回答", basis: [], sources: [] };
	};
	await service.annotationsRetry({ projectId, bundleId, annotationId });
	const pending = (await read()).items[0];
	assert.equal(pending.truncated, false);
	assert.ok(pending.status === "pending" || pending.status === "running");
	release();
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.truncated, false);
	assert.equal(item.shortAnswer, "完整回答");
});

test("editing a truncated answer clears the truncation flag", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "answered",
		truncated: true,
		shortAnswer: "部分正文（回答因长度上限被截断，可重试获取完整内容）"
	}));
	await service.annotationsUpdate({ projectId, bundleId, annotationId, shortAnswer: "手工补全的回答" });
	const item = (await read()).items[0];
	assert.equal(item.truncated, false);
	assert.equal(item.edited, true);
	assert.equal(item.shortAnswer, "手工补全的回答");
});

test("a follow-up cannot be silently dropped while an answer is running", async (t) => {
	const { service, read } = await setup(t);
	service.annotationJobs.set(annotationId, new AbortController());
	await assert.rejects(
		service.annotationsAsk({ projectId, bundleId, annotationId, question: "会不会被静默丢弃？" }),
		/还在生成回答/
	);
	const store = await read();
	assert.equal(store.items[0].messages.length, 2);
});

test("two concurrent follow-ups cannot both enter the background job", async (t) => {
	const { service, read } = await setup(t);
	let release;
	const gate = new Promise((resolve) => { release = resolve; });
	service.annotationAnswer = async () => {
		await gate;
		return { shortAnswer: "第一条追问的回答", basis: [], sources: [] };
	};
	const first = await service.annotationsAsk({ projectId, bundleId, annotationId, question: "第一条追问" });
	assert.equal(first.running, true);
	await assert.rejects(
		service.annotationsAsk({ projectId, bundleId, annotationId, question: "第二条追问" }),
		/还在生成回答/
	);
	release();
	await settle(service);
	const store = await read();
	assert.deepEqual(store.items[0].messages.map((message) => message.role), ["user", "assistant", "user", "assistant"]);
	assert.equal(store.items[0].messages[2].text, "第一条追问");
	assert.equal(store.items[0].messages[3].text, "第一条追问的回答");
});

test("a completed follow-up appends an answer without replacing the main answer", async (t) => {
	const { service, read } = await setup(t);
	service.annotationAnswer = async () => ({ shortAnswer: "追问回答", basis: [], sources: [] });
	const returned = await service.annotationsAsk({
		projectId,
		bundleId,
		annotationId,
		question: "追问内容",
		pageText: "第二页正文"
	});
	assert.equal(returned.running, true);
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.shortAnswer, "原始回答");
	assert.equal(item.modelAnswer, "原始回答");
	assert.equal(item.pendingFollow, false);
	assert.equal(item.followupError, "");
	assert.deepEqual(item.messages.map((message) => message.role), ["user", "assistant", "user", "assistant"]);
	assert.equal(item.messages.at(-1).text, "追问回答");
});

test("a failed follow-up is visible and does not mark the main answer failed", async (t) => {
	const { service, read } = await setup(t);
	service.annotationAnswer = async () => { throw new Error("模型拒绝回答"); };
	await service.annotationsAsk({ projectId, bundleId, annotationId, question: "追问内容" });
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.pendingFollow, false);
	assert.equal(item.followupError, "模型拒绝回答");
	assert.deepEqual(item.messages.map((message) => message.role), ["user", "assistant", "user"]);
});

test("list reports running state and does not leave a stale follow-up pending forever", async (t) => {
	const { service } = await setup(t, annotation({ pendingFollow: true }));
	const idle = await service.annotationsList({ projectId, bundleId });
	assert.equal(idle.items[0].running, false);
	assert.equal(idle.items[0].pendingFollow, false);
	assert.equal(idle.items[0].followupError, "上次追问未完成，请重新发送");

	service.annotationJobs.set(annotationId, new AbortController());
	const active = await service.annotationsList({ projectId, bundleId });
	assert.equal(active.items[0].running, true);
	assert.equal(active.items[0].pendingFollow, true);
	assert.equal(active.items[0].followupError, "");
});

test("a legacy note without a messages array can accept a follow-up", async (t) => {
	const { service, read } = await setup(t, annotation({
		kind: "note",
		question: "笔记内容",
		shortAnswer: "笔记内容",
		messages: undefined
	}));
	service.annotationAnswer = async () => ({ shortAnswer: "笔记追问回答", basis: [], sources: [] });
	await service.annotationsAsk({ projectId, bundleId, annotationId, question: "笔记追问" });
	await settle(service);
	const item = (await read()).items[0];
	assert.deepEqual(item.messages.map((message) => message.role), ["user", "assistant"]);
	assert.equal(item.messages[0].text, "笔记追问");
	assert.equal(item.messages[1].text, "笔记追问回答");
});

test("translation follow-ups use the normal Q&A prompt and the latest user message", async (t) => {
	const { service } = await setup(t);
	const item = annotation({
		kind: "translation",
		question: "翻译选区",
		messages: [
			{ role: "user", text: "翻译选区", at: "2026-11-23T00:00:00.000Z" },
			{ role: "assistant", text: "译文", at: "2026-11-23T00:00:01.000Z" }
		]
	});
	assert.match(service.annotationPrompt(item, { pageText: "page text" }), /只输出译文/);
	item.messages.push({ role: "user", text: "这个方法适合临床吗？", at: "2026-11-23T00:00:02.000Z" });
	const followUp = service.annotationPrompt(item, { pageText: "page text" });
	assert.doesNotMatch(followUp, /只输出译文/);
	assert.match(followUp, /读者当前问题：这个方法适合临床吗？/);
	assert.equal(service.annotationQuestion(item), "这个方法适合临床吗？");
});

test("retrying the main question still updates the main answer", async (t) => {
	const { service, read } = await setup(t, annotation({
		status: "failed",
		error: "旧错误",
		shortAnswer: "",
		messages: [{ role: "user", text: "原始问题", at: "2026-11-23T00:00:00.000Z" }]
	}));
	service.annotationAnswer = async () => ({ shortAnswer: "重试回答", basis: [], sources: [] });
	const returned = await service.annotationsRetry({ projectId, bundleId, annotationId });
	assert.equal(returned.running, true);
	await settle(service);
	const item = (await read()).items[0];
	assert.equal(item.status, "answered");
	assert.equal(item.error, "");
	assert.equal(item.truncated, false);
	assert.equal(item.shortAnswer, "重试回答");
	assert.equal(item.messages.at(-1).text, "重试回答");
});
