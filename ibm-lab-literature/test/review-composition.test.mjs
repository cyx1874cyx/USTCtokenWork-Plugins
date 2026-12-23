import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { checkpoint, compose, sectionBudgets, verifyText, evidenceMatrix } from "../lib/review/composition.js";
import { assembleFullDocument } from "../lib/review/integrate.js";

async function scratch(t) {
	const dir = await mkdtemp(join(tmpdir(), "review-check-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	return dir;
}

function v2Respond(d, hooks = {}) {
	if (hooks.onPayload) {
		const res = hooks.onPayload(d);
		if (res !== undefined) return res;
	}
	if (d.subtopics && d.evidence) {
		return {
			rows: d.evidence.map(e => ({
				paperId: e[1], title: e[2], studyTier: "in_vitro", sample: "n=10",
				method: "test", keyMetrics: e[4], referenceStandard: "histology",
				limitation: "none", suggestedRole: "anchor", evidenceKeys: [e[0]]
			}))
		};
	}
	if (d.evidenceMatrix) {
		return {
			perspectives: [{ role: "学者", insight: "洞察" }],
			question: "核心问题",
			paradox: "核心矛盾",
			thesis: "中心判断",
			hypotheses: [],
			chapters: d.evidenceMatrix.map(ch => ({
				question: ch.title + "问题", questions: ["q1"], claim: ch.title + "判断",
				owns: ch.title, anchorPaperIds: ch.papers.map(p => p.paperId), tableOnlyPaperIds: [], bridge: "衔接"
			})),
			...(d.requirements?.comparisonDimensions?.length ? { tableChapter: 1 } : {})
		};
	}
	if (d.chapterMatrix && d.sections) {
		const key = d.sections[0].key;
		return hooks.draft ? hooks.draft(key, d) : { [key]: "观察[E1]" };
	}
	if (d.repeatedPapers && d.manuscript) {
		return { edits: {}, intro: "引言", abstract: "摘要", conclusion: "结论", notes: ["范围复核"] };
	}
	if (d.dimensions && d.matrix) {
		return { routes: ["测"], rows: [["短[E1]"]] };
	}
	if (d.chapter && d.sections && d.evidence) return { findings: [] };
	if (d.abstract && d.manuscript) return { comments: [], cuts: [] };
	if (d.factFindings) return { edits: {}, unresolved: [] };
	throw new Error("Unexpected v2 payload: " + Object.keys(d).join(","));
}

test("chapter budgets reserve space for children and reject cyclic outlines", () => {
	assert.deepEqual(sectionBudgets([{ id: "a", targetLength: { value: 900, unit: "words" } }, { id: "b", targetLength: { value: 100, unit: "words" } }], 1000), { a: 900, b: 100 });
	const a = { id: "a", targetLength: 900 }, b = { id: "b", parentId: "a" };
	assert.deepEqual(sectionBudgets([a, b, { id: "c", targetLength: 100 }], 1000), { a: 180, b: 720, c: 100 });
	assert.throws(() => sectionBudgets([{ ...a, parentId: "b" }, b], 1000), /循环/);
});

test("cache only successful validated responses, reuse on restart and invalidate changed inputs", async t => {
	const dir = await scratch(t);
	let calls = 0;
	const run = async () => ++calls;
	const validate = x => assert.ok(x >= 3);
	assert.equal(await checkpoint(dir, "a", run, validate), 3);
	assert.equal(await checkpoint(dir, "a", run, validate), 3);
	assert.equal(await checkpoint(dir, "b", run, validate), 4);
	await assert.rejects(checkpoint(dir, "c", async () => { throw Error("max-tokens"); }, validate), /max-tokens/);
	assert.equal(await checkpoint(dir, "c", run, validate), 5);
});

test("reject foreign markers, old manuscript numbering and internal workflow text", () => {
	for (const s of ["数据[E5]", "结果[2,3]", "缺口已登记", "[E1,E2]"]) assert.throws(() => verifyText(s, new Set([1])));
});

test("unified compose uses verified cards, preserves original drafts, renders global numbering and resumes failed pass", async t => {
	const dir = await scratch(t);
	const review = { id: "r", title: "test", requirements: { targetLength: { value: 100 }, comparisonDimensions: ["time"] } };
	const raw = {
		sections: { a: { id: "a", title: "a" }, b: { id: "b", title: "b" } },
		papers: { p: { id: "p", title: "one" }, q: { id: "q", title: "two" } },
		evidence: ["p", "q", "p"].map((paperId, i) => ({ id: "c" + i, reviewId: "r", paperId, sourceLevel: "fulltext", sourceExcerpt: "excerpt", deprecated: i === 2 }))
	};
	assert.equal(evidenceMatrix(raw, "r").length, 2);
	const drafts = ["a", "b"].map(sectionId => ({ sectionId, title: sectionId, content: "原稿", revisionId: sectionId, citationRefs: [{ paperId: "p" }, { paperId: "q" }] }));
	const counts = {};
	let interrupt = true;
	const run = async (_s, _r, _sys, prompt) => {
		const d = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
		return v2Respond(d, {
			onPayload(payload) {
				if (payload.repeatedPapers && payload.manuscript && interrupt) throw Error("max-tokens");
			},
			draft(key) {
				counts[key] = (counts[key] ?? 0) + 1;
				return key === "S1" ? { S1: "观察[E2]" } : { S2: "其他[E1][E2]" };
			}
		});
	};
	await assert.rejects(compose({}, review, raw, structuredClone(drafts), {}, dir, run), /max-tokens/);
	interrupt = false;
	const sections = structuredClone(drafts);
	const { frontMatter, quality } = await compose({}, review, raw, sections, {}, dir, run);
	assert.deepEqual(counts, { S1: 1, S2: 1 });
	assert.ok(quality.issues.includes("范围复核"));
	const a = assembleFullDocument({ review, sections, papers: raw.papers, frontMatter, sectionsById: raw.sections });
	assert.match(a.content, /观察\[1\]/);
	assert.match(a.content, /其他\[2\]\[1\]/);
	assert.doesNotMatch(a.content, /\[E\d|本节引用/);
	assert.equal(a.bibliography.length, 2);
	assert.equal(drafts[0].content, "原稿");
});

test("legacy 6000 target neither truncates drafts nor rejects longer audited text", async t => {
	const dir = await scratch(t);
	const review = { id: "r", title: "test", requirements: { targetLength: { value: 6000 } }, fulltextConfig: { targetWordCount: 6000 } };
	const raw = { sections: { a: { id: "a", title: "a" } }, papers: { p: { id: "p", title: "one" } }, evidence: [{ id: "e", reviewId: "r", paperId: "p", sourceLevel: "fulltext", sourceExcerpt: "sample" }] };
	const sections = [{ revisionId: "rev", sectionId: "a", title: "a", content: "原稿", citationRefs: [{ paperId: "p" }] }];
	const run = async (_s, _r, _sys, prompt) => {
		assert.doesNotMatch(prompt, /6000|仅留一句|每节上限/);
		const d = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
		return v2Respond(d, { draft: () => ({ S1: "修订".repeat(4000) + "[E1]" }) });
	};
	const { quality } = await compose({}, review, raw, sections, {}, dir, run);
	assert.equal(quality.total, null);
	assert.ok(quality.length >= 8000);
	assert.equal(review.requirements.targetLength.value, 6000);
});

test("rebinding a completed review preserves the manuscript version", async () => {
	const { reviewTaskMethods } = await import("../lib/review/tasks.js");
	const row = { revision: 17, runStatus: "completed", sessionId: "old" };
	const service = { requireReview: () => row, reviewStore: () => ({ mutate: (_, fn) => fn({}) }) };
	const result = await reviewTaskMethods.reviewBindSession.call(service, { projectId: "p", reviewId: "r", sessionId: "new" });
	assert.equal(result.revision, 17);
	assert.equal(row.sessionId, "new");
});

test("comparison grid renders as a real table in both preview and Word", async () => {
	const { parsePaperBlocks } = await import("../client/src/review/review-paper-parse.js");
	const { serializeDocx } = await import("../lib/review/export.js");
	const { default: JSZip } = await import("jszip");
	const text = "介绍\n\n|维度|甲|乙|\n|---|---|---|\n|条件|离体[1]|体外|\n\n结尾";
	const blocks = parsePaperBlocks(text);
	assert.deepEqual(blocks[1].rows, [["条件", "离体[1]", "体外"]]);
	const zip = await JSZip.loadAsync(await serializeDocx({ sections: [{ title: "技术", blocks: [{ text }] }] }));
	const xml = await zip.file("word/document.xml").async("string");
	assert.match(xml, /<w:tc>[^]*?离体[^]*?\[1\][^]*?<\/w:tc>/);
	assert.match(xml.replace(/<[^>]+>/g, ""), /离体\[1\]/);
	assert.doesNotMatch(xml, /\|---/);
	assert.match(xml, /结尾/);
});

test("a permanent provider failure stops retries without caching an invalid response", async t => {
	const dir = await scratch(t);
	let attempts = 0;
	await assert.rejects(checkpoint(dir, "x", async () => {
		attempts++;
		throw Object.assign(Error("HTTP 403"), { permanent: true, providerFailure: true });
	}, () => {}), /HTTP 403/);
	assert.equal(attempts, 1);
});
