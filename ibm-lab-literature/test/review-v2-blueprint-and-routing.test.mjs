import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	normalizeModelSelection,
	normalizeModelRouting,
	normalizePipelineVersion,
	resolveModelForRole,
	listAvailableModels
} from "../lib/review/model-routing.js";
import { reviewTaskMethods } from "../lib/review/tasks.js";
import { compose, parseJsonObjectLoose } from "../lib/review/composition.js";
import { normalizeStudyTier, splitChapterWritingUnits } from "../lib/review/evidence-matrix.js";
import { supplementTargetedEvidence, auditAnchorLoss, readLocalPaperText, collectCandidateFigures } from "../lib/review/evidence-lookup.js";
import { buildBlueprintPayload } from "../lib/review/author-blueprint.js";
import { selectCuratedFigureSlots, resolveComparisonTableTarget, normalizeComparisonTable, classifySectionMode, verifyV2Text } from "../lib/review/compose-v2.js";
import { serializeMarkdown } from "../lib/review/export.js";
import { assembleFullDocument } from "../lib/review/integrate.js";
import { validateSource } from "../lib/review/targeted-revision.js";
import { RealReadingAdapter } from "../lib/review/reading-adapter.js";
import { modelRoutingSummary } from "../client/src/review/review-model-config-model.js";
import { summarizeFulltextIntegration } from "../client/src/review/fulltext-integrate-model.js";

async function scratch(t) {
	const dir = await mkdtemp(join(tmpdir(), "review-v2-"));
	t.after(() => rm(dir, { recursive: true, force: true }));
	return dir;
}

test("model routing normalizes selections, validates errors, and resolves per role with host default fallback", () => {
	assert.equal(normalizeModelSelection(null), null);
	assert.deepEqual(normalizeModelSelection({ provider: " ustc-llm ", model: " deepseek-flash " }), {
		provider: "ustc-llm",
		model: "deepseek-flash"
	});
	assert.throws(() => normalizeModelSelection({ provider: "only-provider", model: "" }), /provider 和 model/);
	assert.throws(() => normalizeModelRouting({ unknownRole: null }), /不支持的角色/);
	assert.equal(normalizePipelineVersion("v2"), "v2");
	assert.throws(() => normalizePipelineVersion("v9"), /仅支持/);

	const ctx = {
		get(name) {
			if (name === "agentDefaultModel") return { currentSelection: () => ({ provider: "ustc-llm", model: "deepseek-flash" }) };
			if (name === "llm") return {
				listProviders: () => [
					{ id: "ustc-llm", displayName: "中国科大平台", modelCatalog: { "deepseek-flash": { name: "DeepSeek Flash" }, "qwen3.8": { name: "Qwen 3.8" } } },
					{ id: "openai", name: "OpenAI", models: [{ id: "gpt-5", displayName: "GPT-5" }] }
				]
			};
			return null;
		}
	};

	const review = {
		config: {
			modelRouting: {
				architect: { provider: "openai", model: "gpt-5" },
				worker: null
			}
		}
	};
	assert.deepEqual(resolveModelForRole(ctx, review, "architect"), {
		provider: "openai", model: "gpt-5", source: "configured", role: "architect"
	});
	assert.deepEqual(resolveModelForRole(ctx, review, "worker"), {
		provider: "ustc-llm", model: "deepseek-flash", source: "default", role: "worker"
	});

	const listed = listAvailableModels(ctx);
	assert.deepEqual(listed.defaultSelection, { provider: "ustc-llm", model: "deepseek-flash" });
	assert.equal(listed.providers.length, 2);
	assert.ok(listed.flat.some(item => item.key === "openai/gpt-5"));
	assert.ok(listed.flat.some(item => item.key === "ustc-llm/deepseek-flash"));
});

test("reviewUpdateConfig persists pipelineVersion and modelRouting with optimistic locking and event emission", async () => {
	const events = [];
	const row = { id: "r1", revision: 3, config: { pipelineVersion: "v1", modelRouting: { architect: null, worker: null } } };
	const service = {
		ctx: { get: () => null },
		requireReview: () => row,
		emitReviewEvent: (_raw, _id, type, detail) => events.push({ type, detail }),
		reviewStore: () => ({ mutate: (_pid, fn) => fn({ reviews: { r1: row } }) })
	};

	const updated = await reviewTaskMethods.reviewUpdateConfig.call(service, {
		projectId: "p1",
		reviewId: "r1",
		pipelineVersion: "v2",
		modelRouting: { architect: { provider: "openai", model: "gpt-5" }, worker: { provider: "ustc-llm", model: "deepseek-flash" } },
		expectedRevision: 3
	});
	assert.equal(updated.revision, 4);
	assert.equal(row.config.pipelineVersion, "v2");
	assert.deepEqual(row.config.modelRouting.architect, { provider: "openai", model: "gpt-5" });
	assert.equal(events[0].type, "review.config_changed");

	const summary = modelRoutingSummary(row);
	assert.equal(summary.version, "v2");
	assert.equal(summary.badge, "双模型");
	assert.equal(summary.architectLabel, "openai / gpt-5");
	assert.equal(summary.workerLabel, "ustc-llm / deepseek-flash");
});

test("compose v2 runs without prior section drafts, routes roles accurately, and enforces anti-bloat revision guard", async t => {
	const dir = await scratch(t);
	const review = {
		id: "r-v2",
		title: "介入中血栓成分分析综述",
		requirements: { topic: "血栓成分分析", comparisonDimensions: ["物理量", "时机"] },
		config: {
			pipelineVersion: "v2",
			modelRouting: {
				architect: { provider: "strong", model: "strong-1" },
				worker: { provider: "school", model: "flash-1" }
			}
		}
	};
	const raw = {
		sections: {
			s1: { id: "s1", title: "电阻抗谱" },
			s2: { id: "s2", title: "医学影像" }
		},
		papers: {
			p1: { id: "p1", title: "Messina EIS Study" },
			p2: { id: "p2", title: "Hanning CT Study" }
		},
		sectionPaperLinks: {
			l1: { id: "l1", reviewId: "r-v2", sectionId: "s1", paperId: "p1" },
			l2: { id: "l2", reviewId: "r-v2", sectionId: "s2", paperId: "p2" }
		},
		evidence: {
			e1: { id: "e1", reviewId: "r-v2", paperId: "p1", sourceLevel: "fulltext", sourceExcerpt: "134 samples accuracy 88%", conditions: "in vitro" },
			e2: { id: "e2", reviewId: "r-v2", paperId: "p2", sourceLevel: "fulltext", sourceExcerpt: "112 patients AUC 0.83", conditions: "ex vivo" }
		}
	};
	// 注意：v2 允许在尚未写入分节草稿（revisionId=null, content=""）的情况下直接由精读证据起草成文！
	const inputs = [
		{ sectionId: "s1", title: "电阻抗谱", content: "", revisionId: null, citationRefs: [] },
		{ sectionId: "s2", title: "医学影像", content: "", revisionId: null, citationRefs: [] }
	];

	const roleLog = [];
	let finalRevAttempts = 0;
	const longBase = "电极与血栓接触即可获取宽频复阻抗谱，在受控体外体系中总准确率达到 88% [E1]。".repeat(8);
	const run = async (_service, _review, _system, prompt, role) => {
		const data = JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1));
		roleLog.push({ role, keys: Object.keys(data) });
		// Stage 1: evidence matrix
		if (data.subtopics && data.evidence) {
			const first = data.evidence[0];
			return {
				rows: [{
					paperId: first[1], title: first[2], studyTier: "in_vitro",
					sample: "134", method: "EIS/CT", keyMetrics: first[4],
					referenceStandard: "histology", limitation: "single center",
					suggestedRole: "anchor", evidenceKeys: [first[0]]
				}]
			};
		}
		// Stage 2: author blueprint
		if (data.evidenceMatrix) {
			return {
				perspectives: [{ role: "临床术者", insight: "需要术前或术中实时信息" }],
				question: "如何在取栓决策窗口内获取血栓性质？",
				paradox: "术后病理准确但滞后，术前影像间接",
				thesis: "术前全局分诊与术中接触传感互补",
				hypotheses: [{ statement: "局部接触界面性质可能比整体平均成分更能预测器械响应", basis: "器械首先接触血栓表层" }],
				chapters: [
					{ question: "阻抗如何工作？", questions: ["原理", "性能"], claim: "接触式实时感知", owns: "p1", anchorPaperIds: ["p1"], tableOnlyPaperIds: [], bridge: "引出影像" },
					{ question: "影像如何互补？", questions: ["CT", "限制"], claim: "全局定位但口径不一", owns: "p2", anchorPaperIds: ["p2"], tableOnlyPaperIds: [], bridge: "收束全文" }
				],
				tableChapter: 2
			};
		}
		// Stage 3: chapter free drafting
		if (data.chapterMatrix && data.sections) {
			const key = data.sections[0].key;
			return key === "S1"
				? { S1: longBase }
				: { S2: "入院 CT 影像组学在 112 例队列中区分红白血栓的 AUC 为 0.83 [E2]。" };
		}
		// Stage 4: macro edit
		if (data.repeatedPapers && data.manuscript) {
			return {
				edits: {},
				abstract: "本综述比较了血栓成分分析的术前与术中路线。",
				intro: "机械取栓首次通过率受血栓成分影响。",
				conclusion: "术前影像与术中阻抗传感具有互补前景。",
				notes: ["已精简过渡"]
			};
		}
		// Comparison table
		if (data.dimensions && data.matrix) {
			return { routes: ["电阻抗谱", "医学影像"], rows: [["复阻抗[E1]", "X线衰减[E2]"], ["术中", "术前"]] };
		}
		// Stage 5A: independent fact verifier (read-only)
		if (data.chapter && data.sections && data.evidence) {
			return { findings: data.sections[0].key === "S1" ? [{ key: "S1", severity: "overclaim", issue: "需在前置定语标明体外条件" }] : [] };
		}
		// Stage 5B: blind reader review
		if (data.abstract && data.manuscript) {
			return { comments: [{ key: "S1", issue: "可更精炼" }], cuts: [{ key: "S1", reason: "存在重复句" }] };
		}
		// Stage 5C: anti-bloat targeted final revision
		if (data.factFindings) {
			finalRevAttempts++;
			if (finalRevAttempts === 1) {
				// 故意触发膨胀超限，验证防膨胀护栏拦截并重试
				return { edits: { S1: longBase + "附加免责声明。".repeat(80) }, unresolved: [] };
			}
			return {
				edits: {
					S1: "在受控体外环路中，电极接触血栓即可获取宽频复阻抗谱，总准确率达 88% [E1]。",
					S2: "越界非法修改 [E999]"
				},
				unresolved: []
			};
		}
		throw new Error("Unexpected prompt payload: " + Object.keys(data).join(","));
	};

	const progress = {};
	const result = await compose({}, review, raw, inputs, progress, dir, run);
	assert.equal(result.quality.pipelineVersion, "v2");
	assert.equal(finalRevAttempts, 2, "anti-bloat guard should reject bloated first attempt and accept concise retry");
	assert.ok(roleLog.some(item => item.role === "architect"), "architect role must be invoked");
	assert.ok(roleLog.some(item => item.role === "worker"), "worker role must be invoked");
	// 验证蓝图与宏观编辑走强模型 architect
	assert.equal(roleLog.find(item => item.keys.includes("evidenceMatrix")).role, "architect");
	assert.equal(roleLog.find(item => item.keys.includes("repeatedPapers")).role, "architect");
	// 验证证据矩阵与事实核验走普通模型 worker
	assert.equal(roleLog.find(item => item.keys.includes("subtopics")).role, "worker");

	const assembled = assembleFullDocument({
		review,
		sections: inputs,
		papers: raw.papers,
		frontMatter: result.frontMatter,
		sectionsById: raw.sections
	});
	// 回归校验（P1）：v2 不伪造持久化 revisionId，保留 null 供并发落盘校验，通过 generatedInCompose 参与重编号
	assert.equal(inputs[0].revisionId, null);
	assert.equal(inputs[0].generatedInCompose, true);
	assert.deepEqual(assembled.sectionRevisionIds, [null, null]);
	assert.deepEqual(assembled.sectionOrder, ["s1", "s2"]);
	// 回归校验（P2）：无预写分节草稿的 v2 统稿可顺利通过 targeted-revision 的 validateSource
	validateSource({
		reviewId: review.id,
		quality: result.quality,
		audit: result.reports,
		frontMatter: result.frontMatter,
		blocks: assembled.blocks,
		inputVersions: { outlineVersion: 0, requirementsVersion: 1, sectionRevisionIds: assembled.sectionRevisionIds }
	}, review, inputs.map(r => ({ ...r, revisionId: null })));
	assert.match(assembled.content, /\[1\]/);
	assert.match(assembled.content, /\[2\]/);
	assert.doesNotMatch(assembled.content, /\[E\d+\]/);
	assert.equal(assembled.bibliography.length, 2);
});

test("compose v2 rejects reviews whose only fulltext papers are excluded instead of falling back to excluded cards", async t => {
	const dir = await scratch(t);
	const review = { id: "r-excl", title: "排除测试", requirements: {}, config: { pipelineVersion: "v2" } };
	const raw = {
		sections: { s1: { id: "s1", title: "一章" } },
		papers: { p1: { id: "p1", title: "Excluded Paper", selection: "excluded" } },
		paperLinks: { pl1: { reviewId: "r-excl", paperId: "p1", selection: "excluded" } },
		evidence: { e1: { id: "e1", reviewId: "r-excl", paperId: "p1", sourceLevel: "fulltext", sourceExcerpt: "secret excluded" } }
	};
	const inputs = [{ sectionId: "s1", title: "一章", content: "", revisionId: null, citationRefs: [] }];
	let called = false;
	await assert.rejects(
		compose({}, review, raw, inputs, {}, dir, async () => { called = true; return {}; }),
		/没有可用的有效全文证据/
	);
	assert.equal(called, false);
});

test("RealReadingAdapter forwards review config to extractChunk for worker model routing", async () => {
	let receivedReview = null;
	const adapter = new RealReadingAdapter({}, {});
	adapter.extractChunk = async (_projectId, input) => {
		receivedReview = input.review;
		return [{ claim: "test", sourceExcerpt: "exact quote", conditions: "", sourceLocator: {}, relation: "supports" }];
	};
	const review = { id: "r1", config: { modelRouting: { architect: null, worker: { provider: "custom", model: "worker-fast" } } } };
	const rows = await adapter.extractEvidence("p1", {
		paper: { id: "paper-1", title: "Sample", abstract: "exact quote in abstract" },
		sectionId: "sec-1",
		questions: [],
		sourceLevel: "abstract",
		material: {},
		review
	});
	assert.equal(receivedReview, review);
	assert.equal(rows.length, 1);
});

test("summarizeFulltextIntegration treats unchanged draft-free v2 manuscripts with null sectionRevisionIds as fresh", () => {
	const chapters = [{ id: "s1", title: "一章" }, { id: "s2", title: "二章" }];
	const revisions = [{
		id: "rev-full-1",
		sectionId: null,
		createdAt: "2026-12-23T00:00:00.000Z",
		quality: { pipelineVersion: "v2" },
		blocks: [{ sectionId: "s1", sectionTitle: "一章" }, { sectionId: "s2", sectionTitle: "二章" }],
		inputVersions: { outlineVersion: 1, reviewRevision: 4, sectionRevisionIds: [null, null] }
	}];
	const fresh = summarizeFulltextIntegration({ revisions, chapters, submitted: new Map(), outlineVersion: 1, reviewRevision: 4 });
	assert.equal(fresh.hasIntegrated, true);
	assert.equal(fresh.stale, false);

	const afterNewDraft = summarizeFulltextIntegration({
		revisions,
		chapters,
		submitted: new Map([["s1", { id: "sec-rev-1" }]]),
		outlineVersion: 1,
		reviewRevision: 4
	});
	assert.equal(afterNewDraft.stale, true);
});

test("buildBlueprintPayload progressively compresses oversized 200+ paper matrices to stay within budget", () => {
	const chapters = Array.from({ length: 6 }, (_, i) => ({
		root: { title: `第${i + 1}章` },
		members: Array.from({ length: 10 }, (_, j) => ({ title: `子节 ${i + 1}.${j + 1}` }))
	}));
	const matrix = chapters.map((ch, i) => ({
		chapterIndex: i + 1,
		title: ch.root.title,
		rows: Array.from({ length: 60 }, (_, j) => ({
			paperId: `p-${i}-${j}`,
			title: `论文标题 ${i}-${j} ` + "长描述".repeat(30),
			studyTier: j % 2 === 0 ? "in_vivo_human" : "in_vitro",
			sample: "大样本队列 500 例",
			method: "多频电阻抗与影像联合分析".repeat(10),
			keyMetrics: "AUC 0.92 灵敏度 88% 特异度 91%".repeat(10),
			referenceStandard: "组织病理 H&E",
			limitation: "单中心回顾性样本偏倚".repeat(10),
			suggestedRole: j < 3 ? "anchor" : "cluster_support",
			evidenceKeys: [j + 1]
		}))
	}));
	const budgetBytes = 40000;
	const fits = (task, data) => Buffer.byteLength(task + "\n" + JSON.stringify(data)) <= budgetBytes;
	const payload = buildBlueprintPayload({ topic: "大综述测试", requirements: { notes: "说明".repeat(500) }, chapters, matrix, task: "构思任务", fits });
	assert.ok(fits("构思任务", payload), "compressed blueprint payload must fit inside tight budget");
	assert.equal(payload.evidenceMatrix.length, 6);
	assert.equal(payload.evidenceMatrix[0].totalPapers, 60);
	assert.equal(payload.evidenceMatrix[0].papers[0].role, "anchor", "anchor papers must be prioritized when compressing");
});

test("selectCuratedFigureSlots prefers blueprint figures (<=6) over dozens of legacy section slots", () => {
	const chapters = Array.from({ length: 8 }, (_, i) => ({
		root: { id: `c${i + 1}`, title: `第${i + 1}章` },
		members: [
			{ sectionId: `c${i + 1}`, title: `第${i + 1}章` },
			{ sectionId: `c${i + 1}-1`, title: `节${i + 1}.1` }
		]
	}));
	const inputs = chapters.flatMap(ch => ch.members.map(m => ({
		sectionId: m.sectionId,
		figureSlots: [
			{ id: `old-${m.sectionId}-a`, kind: "original_schematic", title: "旧图A", caption: "旧图注A" },
			{ id: `old-${m.sectionId}-b`, kind: "original_schematic", title: "旧图B", caption: "旧图注B" }
		]
	})));

	const bpMap = selectCuratedFigureSlots({
		blueprintFigures: [
			{ chapterIndex: 1, title: "工作流时间错配", caption: "Figure 1. 时间错配" },
			{ chapterIndex: 3, title: "电阻抗谱测量链", caption: "Figure 2. 测量链" },
			{ chapterIndex: 99, title: "越界章节应忽略", caption: "无效" }
		],
		chapters,
		inputs
	});
	const bpSlots = [...bpMap.values()].flat();
	assert.equal(bpSlots.length, 2);
	assert.deepEqual([...bpMap.keys()], ["c1", "c3"]);
	assert.equal(bpSlots[0].title, "工作流时间错配");

	// 兜底模式：无蓝图图时每章最多 1 张、全篇上限 6 张
	const fallbackMap = selectCuratedFigureSlots({ blueprintFigures: [], chapters, inputs });
	const fallbackSlots = [...fallbackMap.values()].flat();
	assert.equal(fallbackSlots.length, 6);
});

test("resolveComparisonTableTarget infers dimensions and target chapter when requirements omit comparisonDimensions", () => {
	const chapters = [
		{ root: { id: "c1", title: "1. 概述" }, members: [{ sectionId: "c1", title: "1. 概述" }] },
		{ root: { id: "c2", title: "2. 五条技术路线" }, members: [{ sectionId: "c2", title: "2. 五条技术路线" }] },
		{ root: { id: "c3", title: "3. 参照标准与统一维度横向比较" }, members: [{ sectionId: "c3", title: "3. 参照标准与统一维度横向比较" }] }
	];
	const groups = chapters.map(c => [c.root, c.members]);

	const auto = resolveComparisonTableTarget({ reqDimensions: [], blueprintDimensions: [], blueprintTableChapter: null, chapters, groups });
	assert.equal(auto.tableIndex, 2);
	assert.ok(auto.dimensions.length >= 5);

	const fromBlueprint = resolveComparisonTableTarget({
		reqDimensions: [],
		blueprintDimensions: ["物理量", "验证层级"],
		blueprintTableChapter: 2,
		chapters,
		groups
	});
	assert.equal(fromBlueprint.tableIndex, 1);
	assert.deepEqual(fromBlueprint.dimensions, ["物理量", "验证层级"]);
});

test("serializeMarkdown outputs Abstract before Introduction", () => {
	const md = serializeMarkdown({
		title: "血栓成分分析综述",
		frontMatter: {
			abstract: { text: "这是摘要内容。" },
			intro: { text: "这是引言内容。" },
			conclusion: { text: "这是结论内容。" }
		},
		sections: [{ numberPath: "1", title: "概述", depth: 1, blocks: [{ text: "正文段落。" }] }],
		bibliography: []
	});
	const absIdx = md.indexOf("## 摘要");
	const introIdx = md.indexOf("## 引言");
	assert.ok(absIdx > 0 && introIdx > absIdx, "摘要应排在引言之前");
});

test("normalizeComparisonTable aligns mismatched row/col counts and still rejects invalid citations", () => {
	const dims = ["物理量", "测量时机", "验证层级"];
	const allowed = new Set([1, 2]);
	const padded = normalizeComparisonTable({
		routes: ["电阻抗谱", "医学影像"],
		rows: [["复阻抗[E1]"], ["术中", "术前", "多余列"]]
	}, dims, allowed);
	assert.equal(padded.rows.length, 3);
	assert.deepEqual(padded.rows[0], ["复阻抗[E1]", "未报告"]);
	assert.deepEqual(padded.rows[1], ["术中", "术前"]);
	assert.deepEqual(padded.rows[2], ["未报告", "未报告"]);

	assert.throws(
		() => normalizeComparisonTable({ routes: ["阻抗"], rows: [["非法[E99]"]] }, ["物理量"], allowed),
		/未提供证据 E99/
	);
});

test("classifySectionMode separates expository knowledge sections from critical limitation/comparison sections", () => {
	assert.equal(classifySectionMode("2.1 血栓的组织学组成"), "expository");
	assert.equal(classifySectionMode("3.1.1 测量原理、电极配置与测量频段"), "expository");
	assert.equal(classifySectionMode("3.1.4 性能证据、误判来源与局限"), "critical");
	assert.equal(classifySectionMode("4.2 统一维度横向比较"), "critical");
	assert.equal(classifySectionMode("5.2 各路线共性瓶颈"), "critical");
});

test("normalizeStudyTier maps both cross-domain and legacy biomedical tiers cleanly", () => {
	assert.equal(normalizeStudyTier("theory_or_simulation"), "theory_or_simulation");
	assert.equal(normalizeStudyTier("lab_or_in_vitro"), "lab_or_in_vitro");
	assert.equal(normalizeStudyTier("field_or_in_vivo"), "field_or_in_vivo");
	assert.equal(normalizeStudyTier("in_vitro"), "lab_or_in_vitro");
	assert.equal(normalizeStudyTier("in_vivo_human"), "field_or_in_vivo");
	assert.equal(normalizeStudyTier("animal"), "pilot_or_ex_vivo");
	assert.equal(normalizeStudyTier("unknown_value"), "other");
});

test("parseJsonObjectLoose recovers valid JSON when model appends trailing commentary", () => {
	const parsed = parseJsonObjectLoose('```json\n{"edits":{"S1":"含花括号{示例}文本"},"unresolved":[]}\n```\n说明：以上已完成修改。');
	assert.deepEqual(parsed, { edits: { S1: "含花括号{示例}文本" }, unresolved: [] });
	assert.throws(() => parseJsonObjectLoose("纯文本无JSON"));
});

test("verifyV2Text allows statistical intervals and physical ranges in brackets while still rejecting legacy citation numbers", () => {
	const allowed = new Set([1, 2]);
	assert.doesNotThrow(() => verifyV2Text("灵敏度 77%–85% [20%–60%]，95% CI [0.177, 0.722]，扫频 [1 kHz–10 MHz] [E1][E2]。", allowed));
	assert.throws(() => verifyV2Text("旧编号引用 [1] 不允许", allowed), /勿混用旧数字编号/);
	assert.throws(() => verifyV2Text("旧范围引用 [1-3] 不允许", allowed), /勿混用旧数字编号/);
	assert.throws(() => verifyV2Text("合并引用 [E1, E2] 不允许", allowed), /勿混用旧数字编号/);
	assert.throws(() => verifyV2Text("中文方括号 【E1】 不允许", allowed), /勿混用旧数字编号/);
});

test("splitChapterWritingUnits splits flat 2-level mega-chapters with >=4 direct children (P0-1)", () => {
	const rows = [
		{ id: "c3", parentId: null, title: "3. 五条技术路线" },
		{ id: "c3-1", parentId: "c3", title: "3.1 电阻抗谱" },
		{ id: "c3-2", parentId: "c3", title: "3.2 影像学" },
		{ id: "c3-3", parentId: "c3", title: "3.3 力学反馈" },
		{ id: "c3-4", parentId: "c3", title: "3.4 血液标志物" },
		{ id: "c3-5", parentId: "c3", title: "3.5 光学光谱" }
	];
	const members = rows.map((r, i) => ({ sectionId: r.id, key: `S${i + 1}`, title: r.title }));
	const units = splitChapterWritingUnits({ root: rows[0], rows, members });
	assert.equal(units.length, 5, "each of the 5 routes must get its own writing unit and 150KB pool");
	assert.equal(units[0].label, "3.1 电阻抗谱");
});

test("auditAnchorLoss flags only dropped blueprint anchor papers and ignores dropped secondary papers (P0-4)", () => {
	const blueprint = { chapters: [{ chapterIndex: 1, title: "电阻抗谱", anchorPaperIds: ["p-anchor"] }] };
	const cards = [
		{ key: 1, paperId: "p-anchor", title: "Clotild FIH" },
		{ key: 2, paperId: "p-secondary", title: "Secondary Paper" }
	];
	const draftedByKey = new Map([["S1", "初稿引用了 [E1] 与 [E2]。"]]);
	const editedRows = [{ key: "S1", content: "宏编删掉了两篇引用，仅保留定性描述。" }];
	const audit = auditAnchorLoss({ blueprint, draftedByKey, editedRows, cards });
	assert.equal(audit.lostAnchors.length, 1);
	assert.equal(audit.lostAnchors[0].paperId, "p-anchor");
});

test("supplementTargetedEvidence queries worker on local paper text and records unreported gracefully (P0-2/P0-3)", async () => {
	const raw = {
		papers: {
			p1: { id: "p1", title: "EIS Paper", material: { fulltext: "We measured EIS from 1 kHz to 10 MHz with 4-electrode probe on 179 clots." } },
			p2: { id: "p2", title: "Short Paper", abstract: "Only safety was reported." }
		}
	};
	const cards = [{ key: 1, evidenceId: "ev-persisted-1", paperId: "p1", title: "EIS Paper", quote: "old quote" }];
	const roles = [];
	const job = async (_label, _task, data, check, opts) => {
		roles.push(opts?.role);
		const out = data.paperId === "p1"
			? { found: true, items: [{ claim: "4-electrode 1 kHz–10 MHz", quote: "1 kHz to 10 MHz with 4-electrode probe on 179 clots", conditions: "n=179" }] }
			: { found: false, items: [], note: "原文未报告频段" };
		check(out);
		return out;
	};
	const res = await supplementTargetedEvidence({
		raw,
		requests: [
			{ key: "S1", paperId: "p1", question: "频段与电极配置" },
			{ key: "S1", paperId: "p2", question: "频段与电极配置" }
		],
		cards,
		job,
		pool: new Set(["p1", "p2"])
	});
	assert.deepEqual(roles, ["worker", "worker"]);
	assert.equal(res.addedCards.length, 1);
	assert.equal(res.addedCards[0].key, 2);
	assert.equal(res.addedCards[0].evidenceId, "ev-persisted-1", "must reuse persisted evidenceId so citation integrity passes");
	assert.equal(cards.length, 2);
	assert.equal(res.notes.length, 1);
	assert.match(res.notes[0], /原文未报告/);
});

test("readLocalPaperText and collectCandidateFigures read material.mdPath, siMdPath, and extract real Figure captions", async t => {
	const dir = await scratch(t);
	const mdPath = join(dir, "paper1.md");
	const siPath = join(dir, "paper1-si.md");
	await writeFile(mdPath, "# Methods\nWe measured 179 clots across 1 kHz-30 MHz.\n\nFigure 1: Microelectrode array rolled onto a 300 um wire for intravascular impedance sensing.\n\nFig. 2. ROC curves across RBC cutoffs from 20% to 60%.\n", "utf8");
	await writeFile(siPath, "Table S1: Patient-level cross validation split across 5 centers.\n", "utf8");

	const paper = { id: "p1", title: "EIS Paper", material: { mdPath, siMdPath: siPath } };
	const text = await readLocalPaperText(paper);
	assert.match(text, /179 clots/);
	assert.match(text, /Supplementary Information/);
	assert.match(text, /Table S1/);

	const figs = await collectCandidateFigures({
		raw: { papers: { p1: paper }, revisions: {} },
		inputs: [],
		pool: new Set(["p1"])
	});
	assert.equal(figs.length, 2);
	assert.equal(figs[0].sourcePaperId, "p1");
	assert.equal(figs[0].sourceFigure, "Figure 1");
	assert.match(figs[0].caption, /Microelectrode array/);
});
