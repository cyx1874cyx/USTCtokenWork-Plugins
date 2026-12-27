/**
 * iBM Lab 文献综述 v2 — 蓝图驱动按章自由写作与解耦审校流水线。
 *
 * 五阶段解耦设计（参考 SurveyX + Co-STORM + OpenScholar + Deep Research）：
 * 1. 证据矩阵蒸馏（worker 角色，并行）：扁平精读卡 → 结构化属性表；
 * 2. 写前总作者蓝图（architect 强模型）：多视角提炼核心问题、结构性矛盾、原创假设与章级 Brief；
 * 3. 按章连贯自由写作（worker 角色，按章并行）：开放全章证据池，学者型极简 Prompt，四类内容权限分离；
 * 4. 宏观逻辑与减法编辑（architect 强模型）：只读正文+蓝图，无 dataTokens 死锁，删重复报数并产出前言/摘要/结论；
 * 5. 双轨独立诊断 + 防膨胀定向终修：
 *    - 5A 事实与引文核验（worker 角色，只报硬伤，不改文，保护已标明的科学假设）；
 *    - 5B 独立读者盲审（architect 强模型，限 6 条意见，强制指出可删减段落）；
 *    - 5C 总作者防膨胀终修（architect 强模型，字数硬上限 ≤ 1.12x，禁追加免责套话）+ 事后覆盖率只读审计。
 */

import { serializeFigureSlotBlock } from "./figures.js";
import { coveragePlan, evaluateCoverage } from "./editorial-coverage.js";
import { fitManuscript } from "./manuscript-budget.js";
import { distillEvidenceMatrix, splitChapterWritingUnits } from "./evidence-matrix.js";
import { buildAuthorBlueprint } from "./author-blueprint.js";
import { supplementTargetedEvidence, auditAnchorLoss, collectCandidateFigures } from "./evidence-lookup.js";

const marker = /\[E(\d+)\]/g;
const keys = text => [...String(text ?? "").matchAll(marker)].map(m => Number(m[1]));
const countLen = text => String(text ?? "").match(/\p{Script=Han}/gu)?.length || String(text ?? "").split(/\s+/).filter(Boolean).length;
const present = value => typeof value === "string" && Boolean(value.trim());

/** 确定性规整紧凑引文写法：[E12, E15] / [E12; 15] / [E12-E14] / 【E12】 → 逐条 [E12][E15]，仍保留无 E 的裸数字 [1] 供校验拦截。 */
export function normalizeV2EvidenceMarkers(text) {
	if (typeof text !== "string") return text;
	let out = text.replace(/【\s*E(\d+)\s*】/g, "[E$1]");
	out = out.replace(/[\[\u3010]\s*E(\d+)\s*[-–—]\s*E?(\d+)\s*[\]\u3011]/g, (full, a, b) => {
		const start = Number(a);
		const end = Number(b);
		if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start || end - start > 15) return full;
		const expanded = [];
		for (let i = start; i <= end; i++) expanded.push(`[E${i}]`);
		return expanded.join("");
	});
	out = out.replace(/[\[\u3010]\s*(E\d+(?:\s*[,，、;；]\s*E?\d+)+)\s*[\]\u3011]/g, (_full, inner) =>
		inner.split(/\s*[,，、;；]\s*/).map(part => `[E${part.replace(/^E/i, "")}]`).join("")
	);
	return out;
}

/** v2 轻量正文校验：允许自然段落、自由小标题与全章/全池合法 [E编号]，禁止内部流程字样与伪造编号。 */
export function verifyV2Text(text, allowedKeys) {
	if (typeof text !== "string" || !text.trim()) throw new Error("正文不能为空");
	if (text.includes("[@") || /缺口已登记|待补检|本批证据|证据卡/.test(text)) {
		throw new Error("正文含内部流程字样或未转换锚点");
	}
	if (/\[\s*\d+(?:\s*[-–—,，、]\s*\d+)*\s*\]|\[\s*E\d+\s*[-–—,，、][^\]\n]*\]|【\s*E?\d/.test(text.replace(marker, ""))) {
		throw new Error("引用请使用逐条 [E数字] 形式，勿混用旧数字编号");
	}
	for (const k of keys(text)) {
		if (!allowedKeys.has(k)) throw new Error(`未提供证据 E${k}`);
	}
}

const SCHOLAR_WRITING_PROMPT = [
	"你是一位长期从事该领域研究的一线学者，正在为专业学术期刊撰写综述章节。请用克制、具体、平实的本学科专业语言写作，像真实领域学者讨论实验、工程或应用证据，不要写成议论文或评论员文章。",
	"正面讲清事情优先（按小节 focusMode 分工）：对于知识、组成、分型、原理与研究进展类小节（focusMode=expository），必须用 80% 以上篇幅正面、具体、有层次地讲清科学事实、微观结构、核心机制与定量规律，让读者真正读懂该主题本身；严禁每提一篇文献就在句尾习惯性补一句“但该研究样本量小/单中心/未校正混杂”。系统性方法学局限统一留给“局限/误判/瓶颈/参照标准/讨论”等 focusMode=critical 小节集中剖析。",
	"严守小节主题边界：每个小节紧扣自身标题与分工，不要越界抢答同章或他章其他小节的主题（例如基础组成或原理小节聚焦对象结构与机制本身，不提前展开后续小节的对比或结局讨论）。",
	"起段与段间自然衔接（破除“每段首句陈述句再展开”的机械感）：严禁连续两段都以独立的定义式/总结式陈述句（Topic Sentence）打头。请交替运用四种真人学者过渡手法：(1) 直接承接上段尾句的未尽问题、实验反常或转折切入；(2) 按研究演进或实验场景自然顺接；(3) 先摆具体现象、数据或矛盾，再把归纳判断留在段中或段尾；(4) 把同一论证链条里的相邻短段合并成 220–350 字的饱满叙事段，避免每段 120 字的整齐豆腐块。句长在 15–80 字间自然起伏，中文引用编号放在句号之前。",
	"严禁 AI 评论员黑话与模板句式：禁用“闭环、锚点、张力、增量价值/成本/负担、结构性缺口/悖论/障碍、换言之、综合来看”；大幅克制“并非……而是…… / 不是……而是…… / 而非”式否定二元对立（直接正面陈述事实与条件）；不滥用破折号“——”做反转升华，不用双引号给普通现象贴哲学外号。",
	"风格对照示例——坏例子（评论员腔）：「该方法的吸引力在于物理直觉直接，但直觉上的直接性并不等于证据上的成熟性——实验室性能与真实场景有效性之间仍横亘着结构性缺口。」好例子（期刊学者腔）：「该方法通过监测目标界面在不同频率或激励条件下的响应差异实现原位表征，响应时间可达毫秒级；但现有定量性能主要来自受控实验室测试，真实复杂工况下的重复性与稳定性仍缺乏系统验证。」",
	"明确区分四类内容：已发表事实与数据必须附对应 [E数字]；多篇研究允许综合归纳；机制推论须前提有据；科学假设与未来方向需清晰标示为推测或假设（不要使用带方括号的标签）。",
	"禁止跨章复读蓝图统计数字：某条路线或方法的具体定量指标与性能参数只在归属该方法的专属章节详述，其他章节提及仅用一句定性判断衔接。",
	"建设性推进语气（严谨但不消极）：用前置条件定语自然界定实验范围（如“在受控实验室条件下…”、“在首次安全性评估中…”），避免每介绍完一项研究就在段尾习惯性泼冷水收尾（如“该终点未评价…”、“仍需另行评价”、“难以概括…”、“解释能力有限”）；指出边界或下一步时，优先说明该进展奠定了什么前提、引出了什么可检验问题。",
	"你可以自由取舍、合并或略写次要文献，不考引用覆盖率，不写文献取舍理由，避免堆叠“在本综述核验范围内尚不足以…”式防御性免责句。",
	"按本章 lengthWeight 分配详略（核心主题章节深入展开，次要或外围章节保持精炼）。"
].join("\n");

const CRITICAL_SECTION_RE = /局限|误判|瓶颈|不足|挑战|困难|参照标准|横向比较|统一维度|对比|标准化|监管|展望|讨论|总结|limitation|bottleneck|challenge|comparison|discussion/i;

/** 区分正面知识阐述型小节（expository）与方法学批判/局限/比较型小节（critical）。 */
export function classifySectionMode(title) {
	return CRITICAL_SECTION_RE.test(String(title ?? "")) ? "critical" : "expository";
}

const MAX_CURATED_FIGURES = 6;
const DEFAULT_COMPARISON_DIMENSIONS = [
	"核心原理与关键特征",
	"适用条件与工作场景",
	"评估基准与验证层级",
	"代表性定量性能",
	"主要局限与转化瓶颈"
];

/**
 * 精选并分配全篇 figure-slot（纯函数）：
 * - 优先采用总作者蓝图规划的 4–6 张核心图，彻底避免继承旧分节草稿遗留的几十张冗余/过时图槽；
 * - 若蓝图未规划配图，则从旧输入中按“每章最多 1 张、全篇上限 maxFigures”保守精选。
 * 返回 Map<sectionId, FigureSlot[]>。
 */
export function selectCuratedFigureSlots({ blueprintFigures = [], chapters = [], inputs = [], maxFigures = MAX_CURATED_FIGURES }) {
	const bySection = new Map();
	const add = (sectionId, slot) => {
		if (!sectionId || !slot) return;
		if (!bySection.has(sectionId)) bySection.set(sectionId, []);
		bySection.get(sectionId).push(slot);
	};

	const validBlueprint = (Array.isArray(blueprintFigures) ? blueprintFigures : [])
		.filter(f => f && Number.isInteger(f.chapterIndex) && chapters[f.chapterIndex - 1] && present(f.title) && present(f.caption))
		.slice(0, maxFigures);

	if (validBlueprint.length > 0) {
		validBlueprint.forEach((f, idx) => {
			const chapter = chapters[f.chapterIndex - 1];
			const anchorSectionId = chapter.root?.id ?? chapter.members?.[0]?.sectionId;
			if (!anchorSectionId) return;
			add(anchorSectionId, {
				id: f.id || `fig-v2-${idx + 1}`,
				number: idx + 1,
				kind: f.kind === "adapted_original" ? "adapted_original" : "original_schematic",
				title: f.title,
				...(Array.isArray(f.panels) && f.panels.length ? { panels: f.panels } : {}),
				...(Array.isArray(f.sourcePaperIds) && f.sourcePaperIds.length ? { sourcePaperIds: f.sourcePaperIds } : {}),
				...(f.designNotes ? { designNotes: f.designNotes } : {}),
				caption: f.caption
			});
		});
		return bySection;
	}

	// 兜底：无蓝图配图时，每章最多保留 1 张旧图槽，且全篇不超过 maxFigures 张
	let totalKept = 0;
	for (const chapter of chapters) {
		if (totalKept >= maxFigures) break;
		for (const member of chapter.members ?? []) {
			const row = inputs.find(r => r.sectionId === member.sectionId);
			const firstSlot = row?.figureSlots?.[0];
			if (firstSlot) {
				add(row.sectionId, firstSlot);
				totalKept += 1;
				break;
			}
		}
	}
	return bySection;
}

/** 确定横向比较表的维度与落位章节索引（-1 表示无需生成）。 */
export function resolveComparisonTableTarget({ reqDimensions = [], blueprintDimensions = [], blueprintTableChapter = null, chapters = [], groups = [] }) {
	const reqClean = (Array.isArray(reqDimensions) ? reqDimensions : []).filter(Boolean);
	const bpClean = (Array.isArray(blueprintDimensions) ? blueprintDimensions : []).filter(Boolean);
	const comparisonChapterIdx = chapters.findIndex(c => /横向比较|统一维度|对比|比较框架|comparison/i.test(
		[c.root?.title, ...(c.members ?? []).map(m => m.title)].filter(Boolean).join(" ")
	));

	let dimensions = reqClean.length ? reqClean : bpClean;
	if (!dimensions.length && comparisonChapterIdx >= 0) {
		dimensions = DEFAULT_COMPARISON_DIMENSIONS;
	}
	if (!dimensions.length || !groups.length) return { dimensions: [], tableIndex: -1 };

	let tableIndex = -1;
	if (Number.isInteger(blueprintTableChapter) && groups[blueprintTableChapter - 1]) {
		tableIndex = blueprintTableChapter - 1;
	} else if (comparisonChapterIdx >= 0 && groups[comparisonChapterIdx]) {
		tableIndex = comparisonChapterIdx;
	} else {
		tableIndex = Math.min(groups.length - 1, 0);
	}
	return { dimensions, tableIndex };
}

/**
 * 规整并校验模型生成的横向比较表（纯函数）：
 * 容错对齐行数与列数（少行补“未报告”、多行截断，兼容 {dimension, cells} 对象行），
 * 仅在缺少路线或单元格含非法 [E数字] 时抛错，避免因差一行导致整表丢失。
 */
export function normalizeComparisonTable(rawTable, dimensions, allowedKeys) {
	if (!rawTable || typeof rawTable !== "object") throw new Error("缺少比较表对象");
	const routes = (Array.isArray(rawTable.routes) ? rawTable.routes : []).map(r => String(r ?? "").trim()).filter(Boolean);
	if (!routes.length) throw new Error("比较表缺少路线列 routes");
	const rawRows = Array.isArray(rawTable.rows) ? rawTable.rows : [];
	if (!rawRows.length) throw new Error("比较表缺少数据行 rows");

	const byDim = new Map();
	const seqRows = [];
	for (const r of rawRows) {
		if (Array.isArray(r)) {
			seqRows.push(r);
		} else if (r && typeof r === "object") {
			const cells = Array.isArray(r.cells) ? r.cells : (Array.isArray(r.values) ? r.values : null);
			if (cells) {
				if (present(r.dimension)) byDim.set(r.dimension.trim(), cells);
				seqRows.push(cells);
			}
		}
	}

	const normalizedRows = dimensions.map((dim, idx) => {
		const src = byDim.get(dim) ?? seqRows[idx] ?? [];
		return routes.map((_, colIdx) => {
			const val = String(src[colIdx] ?? "").trim();
			return val || "未报告";
		});
	});

	const cleanRoutes = routes.map(normalizeV2EvidenceMarkers);
	const cleanRows = normalizedRows.map(row => row.map(normalizeV2EvidenceMarkers));
	for (const cell of [...cleanRoutes, ...cleanRows.flat()]) {
		verifyV2Text(cell, allowedKeys);
	}
	return { routes: cleanRoutes, rows: cleanRows };
}

export async function composeV2({ review, raw, inputs, cards, chapters, groups, req, total, job, bindEvidence }) {
	const reports = [];
	const batches = chapters.map(c => ({ part: c.members }));
	const coverage = coveragePlan(raw, review.id, cards, inputs, batches);
	const eligibleCards = cards.filter(c => coverage.pool.has(c.paperId));
	if (!eligibleCards.length) throw new Error("没有可用的有效全文证据（池内文献均已排除或缺少全文摘录）");
	const allCardKeys = new Set(eligibleCards.map(c => c.key));
	const linked = new Map(inputs.map(r => [r.sectionId, new Set()]));
	for (const link of Object.values(raw.sectionPaperLinks ?? {})) {
		if (link.reviewId === review.id && linked.has(link.sectionId)) linked.get(link.sectionId).add(link.paperId);
	}
	for (const r of inputs) for (const ref of r.citationRefs ?? []) linked.get(r.sectionId)?.add(ref.paperId);

	// Stage 1: 结构化证据矩阵蒸馏（worker 角色，按章并行）
	const matrix = await distillEvidenceMatrix(job, chapters, cards, linked, coverage.pool);
	reports.push({
		chapter: "证据矩阵蒸馏（v2）",
		changes: [],
		checks: [{ focus: "结构化属性对齐", issues: matrix.filter(m => !m.rows.length).map(m => `${m.title} 缺少可蒸馏全文证据`) }],
		corrections: []
	});

	// Stage 2: 写前总作者蓝图（architect 强模型，传入真实候选原图清单以支持原创图+引用原图拼图）
	const directionReports = Object.values(raw.directionReports ?? {}).filter(r => r.reviewId === review.id && !r.deleted);
	const candidateFigures = await collectCandidateFigures({ raw, inputs, pool: coverage.pool });
	const blueprint = await buildAuthorBlueprint(job, {
		topic: review.title || req.topic,
		requirements: req,
		chapters,
		matrix,
		directionReports,
		candidateFigures
	});
	reports.push({
		chapter: "写前总作者蓝图（v2）",
		changes: [{ before: "", after: blueprint.thesis, reason: `核心问题：${blueprint.question}`, applied: true }],
		checks: [{ focus: "多视角与原创假设", issues: [] }],
		corrections: []
	});

	// P0-2 核心文献保护：检查蓝图指定的 anchorPaperIds 是否有全文证据卡，缺失且本地有可读原文时自动补读 1 轮
	const coveredPaperIds = new Set(eligibleCards.map(c => c.paperId));
	const missingAnchorReqs = [];
	const seenMissingAnchors = new Set();
	for (const ch of blueprint.chapters ?? []) {
		for (const pid of ch.anchorPaperIds ?? []) {
			if (!pid || seenMissingAnchors.has(pid) || coveredPaperIds.has(pid) || !coverage.pool.has(pid)) continue;
			seenMissingAnchors.add(pid);
			missingAnchorReqs.push({ paperId: pid, question: `提取该核心文献在「${ch.title}」中的关键实验条件、定量性能、参照标准与主要局限` });
		}
	}
	if (missingAnchorReqs.length) {
		const preSupp = await supplementTargetedEvidence({
			raw,
			requests: missingAnchorReqs,
			cards,
			job,
			pool: coverage.pool,
			maxPapers: 6
		});
		for (const c of preSupp.addedCards) {
			eligibleCards.push(c);
			allCardKeys.add(c.key);
		}
		reports.push({
			chapter: "核心文献写前保护与补读（v2）",
			changes: [],
			checks: [{ focus: "anchor 文献证据完备性", issues: [
				...(preSupp.addedCards.length ? [`已为核心文献补充 ${preSupp.addedCards.length} 条原文证据卡`] : []),
				...preSupp.notes
			] }],
			corrections: []
		});
	}

	// Stage 3: 按章（大章自动按二级技术路线分池）连贯自由写作，优先保障蓝图 anchor 文献进入 150KB 证据池
	const unitEvidencePayload = new Map();
	const writingUnits = chapters.flatMap((chapter, idx) => {
		const subUnits = splitChapterWritingUnits(chapter);
		const chMatrix = matrix[idx];
		return subUnits.map((unit, subIdx) => {
			const unitMatrix = chMatrix.units?.[subIdx] ?? { rows: chMatrix.rows, allowedKeys: chMatrix.allowedKeys };
			return {
				unitId: `${idx}:${subIdx}`,
				chapterIdx: idx,
				chapter,
				label: unit.label,
				members: unit.members,
				rows: unitMatrix.rows?.length ? unitMatrix.rows : chMatrix.rows,
				allowedKeys: unitMatrix.allowedKeys?.length ? unitMatrix.allowedKeys : chMatrix.allowedKeys
			};
		});
	});

	const unitDrafts = await Promise.all(writingUnits.map(async unit => {
		const idx = unit.chapterIdx;
		const brief = blueprint.chapters[idx];
		const anchorSet = new Set(brief.anchorPaperIds ?? []);
		const allowed = new Set(unit.allowedKeys.length ? unit.allowedKeys : [...allCardKeys]);
		for (const c of eligibleCards) {
			if (anchorSet.has(c.paperId)) allowed.add(c.key);
		}
		const offeredCards = eligibleCards
			.filter(c => allowed.has(c.key))
			.sort((a, b) => (anchorSet.has(b.paperId) ? 1 : 0) - (anchorSet.has(a.paperId) ? 1 : 0));
		const evidence = [];
		let bytes = 0;
		for (const c of offeredCards) {
			const entry = [c.key, c.title, c.quote.slice(0, 1200), c.conditions || "", c.paperId];
			const size = Buffer.byteLength(JSON.stringify(entry));
			if (bytes + size > 150000) continue;
			bytes += size;
			evidence.push(entry);
		}
		unitEvidencePayload.set(unit.unitId, evidence);

		const keysList = unit.members.map(m => m.key);
		const template = Object.fromEntries(keysList.map(k => [k, "流畅自然的学术段落，可按论证需要自行分段"]));
		const task = SCHOLAR_WRITING_PROMPT + "\n"
			+ "请一气呵成构思并撰写本单元内容。为了便于与目录结构对应，请为 sections 中的每一个键都输出实质性正文，严禁将子节内容全并入父节而留下空子节。"
			+ "证据依次为 [编号, 论文标题, 原文摘录, 实验条件, 论文ID]，仅使用已提供的 [E数字] 编号，不得保留旧编号或编造数据。不写顶层章标题。"
			+ "返回键值对象：" + JSON.stringify(template);
		const sectionSpecs = unit.members.map(m => ({ key: m.key, title: m.title, focusMode: classifySectionMode(m.title) }));
		const unitHasCritical = sectionSpecs.some(s => s.focusMode === "critical");
		const formatMatrixRows = rows => rows.map(r => {
			if (unitHasCritical) return r;
			const { limitation: _omit, ...rest } = r;
			return rest;
		});
		const data = {
			topic: review.title || req.topic,
			targetJournal: req.targetJournal || "",
			voice: req.voice || "",
			languagePlan: req.languagePlan ?? null,
			blueprint: {
				question: blueprint.question,
				paradox: blueprint.paradox,
				thesis: blueprint.thesis,
				hypotheses: blueprint.hypotheses,
				previousBridge: idx > 0 ? blueprint.chapters[idx - 1].bridge : "",
				currentChapter: brief,
				currentUnit: unit.label,
				nextQuestion: idx + 1 < blueprint.chapters.length ? blueprint.chapters[idx + 1].question : ""
			},
			chapterMatrix: formatMatrixRows(unit.rows.slice(0, 40)),
			sections: sectionSpecs,
			evidence
		};
		if (typeof job.fits === "function" && !job.fits(task, data)) {
			data.chapterMatrix = formatMatrixRows(unit.rows.slice(0, 16));
			while (!job.fits(task, data) && data.evidence.length > 5) {
				data.evidence.pop();
			}
		}
		const activeKeySet = new Set(data.evidence.map(e => e[0]));

		let lastDraftRaw = null;
		let drafted = null;
		try {
			drafted = await job(`按章自由写作 · ${unit.label}`, task, data, v => {
				if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("必须返回按小节键组织的对象");
				lastDraftRaw = v;
				const missing = keysList.filter(k => !present(v[k]));
				if (missing.length) throw new Error(`以下小节缺少正文，请逐节输出不得留空：${missing.join(", ")}`);
				for (const k of keysList) {
					v[k] = normalizeV2EvidenceMarkers(v[k]);
					verifyV2Text(v[k], activeKeySet);
				}
			}, { role: "worker" });
		} catch (err) {
			if (err?.name === "AbortError" || err?.code === "ABORT_ERR") throw err;
			// 若重试后仅因个别小节键漏写失败，保留已合法写好的键，并对缺失键逐一单键补写，既保 0 空节又不中断整轮统稿
			const recovered = {};
			for (const k of keysList) {
				if (present(lastDraftRaw?.[k])) {
					try {
						const norm = normalizeV2EvidenceMarkers(lastDraftRaw[k]);
						verifyV2Text(norm, activeKeySet);
						recovered[k] = norm.trim();
					} catch {
						// 该键未通过校验，交由下方单键补写
					}
				}
			}
			const stillMissing = unit.members.filter(m => !present(recovered[m.key]));
			if (!stillMissing.length) {
				drafted = recovered;
			} else if (Object.keys(recovered).length > 0 || keysList.length > 1) {
				for (const m of stillMissing) {
					const singleTpl = { [m.key]: "流畅自然的学术段落" };
					const singleTask = SCHOLAR_WRITING_PROMPT + "\n"
						+ `请单独撰写小节「${m.title}」（键名 ${m.key}），紧扣本节标题展开，不重复同单元已写内容，仅使用已提供的 [E数字] 编号。`
						+ "返回键值对象：" + JSON.stringify(singleTpl);
					const singleData = { ...data, sections: [{ key: m.key, title: m.title, focusMode: classifySectionMode(m.title) }] };
					const singleRes = await job(`单节补写 · ${m.title}`, singleTask, singleData, v => {
						if (!v || typeof v !== "object" || !present(v[m.key])) throw new Error(`缺少 ${m.key} 正文`);
						v[m.key] = normalizeV2EvidenceMarkers(v[m.key]);
						verifyV2Text(v[m.key], activeKeySet);
					}, { role: "worker" });
					recovered[m.key] = singleRes[m.key].trim();
				}
				drafted = recovered;
			} else {
				throw err;
			}
		}

		return { unit, drafted, offeredKeySet: activeKeySet };
	}));

	const draftedByKey = new Map();
	for (const { unit, drafted } of unitDrafts) {
		for (const member of unit.members) {
			draftedByKey.set(member.key, present(drafted[member.key]) ? drafted[member.key].trim() : "");
		}
	}
	const keyed = [];
	for (const chapter of chapters) {
		for (const member of chapter.members) {
			member.content = draftedByKey.get(member.key) ?? "";
			keyed.push(member);
		}
	}

	// Stage 4: 全文宏观逻辑与减法编辑（architect 强模型，只读正文+蓝图，不塞几百张证据卡）
	const repeated = new Map();
	for (const row of keyed) {
		for (const k of new Set(keys(row.content))) {
			if (!repeated.has(k)) repeated.set(k, []);
			repeated.get(k).push(row.key);
		}
	}
	const repeatedPapers = [...repeated.entries()]
		.filter(([, ids]) => ids.length > 1)
		.map(([k, ids]) => ({ key: k, title: cards[k - 1]?.title ?? "", sections: ids }));

	const macroTask = "你是本综述的主编（总作者）。请通读各章初稿，在不塞入原始证据卡的前提下，专注提升全文的论证连贯性、信息密度与一线学术期刊的自然语域。"
		+ "你拥有真正的减法与文风编辑权：(1) 清洗 AI 评论员腔——把“闭环、锚点、张力、增量负担/价值、结构性缺口/悖论”改写为具体专业术语（如独立外部验证、对照基准、额外时间与成本、关键局限），删去高频“并非…而是…/而非”稻草人句式、破折号反转升华、给普通现象贴双引号外号，以及段尾“综合来看/换言之”式说教；"
		+ "(2) 破除“每段首句写独立陈述句再展开”的生硬衔接——严禁连续两段都用独立主题句另起炉灶（例如坏例子：前段讲完离体实验，下段突然写「在体研究需要评估安全性。41例研究……」；好例子：直接承接上段写「这些离体分类结果能否延续到真实血管内环境？41例首次人体试验迈出了第一步……」）。请把同一条论证链里的相邻短段合并，善用“先摆现象/冲突、后引出判断”的倒推写法，让相邻段落如流水般自然推进；"
		+ "(3) 纠偏“全篇挑刺”与越界抢答——若组成/分型/原理类基础小节每段都在顺手批“样本量小/单中心/未校正混杂”或越界展开相邻小节主题，请删去冗余挑刺与越界段落，突出正面事实与机制叙述；"
		+ "(4) 删除跨章反复背诵的同一组蓝图核心数字（每条路线或方法的具体定量指标与性能参数只保留在归属章详述，其余章节改为一句定性呼应），同时注意保留蓝图指定的核心里程碑文献（anchorPaperIds），不得清空已有小节的正文；"
		+ "(5) 将段尾高频的否定式免责收尾（如“该终点未评价…”、“仍需另行评价”、“不能据此比较…”、“解释能力较有限”）改写为前置条件限定或建设性推进表述（说明该研究奠定了什么前提、开启了什么下一步问题），做到严谨但不消极。"
		+ "同时生成与全文高度咬合的摘要（abstract）、引言（intro）与结论（conclusion）（前言/摘要/结论不含 [E数字] 引文，同样禁用上述黑话）：摘要简明概括核心问题、主要发现与中心判断；引言侧重宏观背景与全文阅读导图，严禁与第 1 章首段逐字重复。"
		+ "仅在 edits 中列出需要修改的小节键（无需修改的键可省略）；不得编造不存在的 [E数字] 编号。"
		+ '返回 {"edits":{"S1":"修订后的流畅正文"},"abstract":"摘要","intro":"引言","conclusion":"结论","notes":["主要结构、减法与去AI味调整说明"]}。';
	const macroSections = keyed.filter(r => present(r.content)).map(r => ({ key: r.key, title: r.title, text: r.content }));
	const macroPayload = manuscript => ({
		topic: review.title || req.topic,
		targetJournal: req.targetJournal || "",
		blueprint: { question: blueprint.question, paradox: blueprint.paradox, thesis: blueprint.thesis, hypotheses: blueprint.hypotheses },
		repeatedPapers,
		manuscript
	});
	const fittedMacro = await fitManuscript(job, macroTask, macroSections, macroPayload);
	const condensedKeys = new Set(fittedMacro.filter(s => s.condensed).map(s => s.key));
	const effectiveMacroTask = condensedKeys.size
		? macroTask + " 注意：当前稿件因篇幅超长已压缩为摘要视图（condensed: true），严禁在 edits 中重写被压缩小节的正文（请留空 edits），仅产出 abstract、intro、conclusion 与 notes（可在 notes 中指出需在终修阶段压缩或调整的 S 编号）。"
		: macroTask;
	const macro = await job("全文宏观逻辑与减法编辑（v2）", effectiveMacroTask, macroPayload(fittedMacro), v => {
		if (!v || typeof v !== "object") throw new Error("缺少宏观编辑结果");
		for (const k of ["abstract", "intro", "conclusion"]) {
			if (!present(v[k])) throw new Error(`缺少 ${k}`);
			v[k] = normalizeV2EvidenceMarkers(v[k]);
			verifyV2Text(v[k], new Set());
		}
		if (v.edits && typeof v.edits === "object") {
			for (const [k, text] of Object.entries(v.edits)) {
				if (condensedKeys.has(k) || !present(text)) continue;
				const norm = normalizeV2EvidenceMarkers(text);
				verifyV2Text(norm, allCardKeys);
				v.edits[k] = norm;
			}
		}
	}, { role: "architect" });

	const macroChanges = [];
	for (const [key, after] of Object.entries(macro.edits ?? {})) {
		if (condensedKeys.has(key)) continue;
		const row = keyed.find(r => r.key === key);
		if (!row || !present(after) || after.trim() === row.content) continue;
		macroChanges.push({ before: row.content, after: after.trim(), reason: `${row.title} · 宏观逻辑与减法编辑`, applied: true });
		row.content = after.trim();
	}
	reports.push({
		chapter: "全文宏观逻辑编辑（v2）",
		changes: macroChanges,
		checks: [{ focus: "结构精简与过渡", issues: Array.isArray(macro.notes) ? macro.notes.map(String) : [] }],
		corrections: []
	});

	// P0-4 主编信息损失审计：只检查蓝图显式指定的 anchor 核心文献是否被宏编整体误删，绝不限制次要文献减法
	const anchorAudit = auditAnchorLoss({ blueprint, draftedByKey, editedRows: keyed, cards });
	reports.push({
		chapter: "主编信息损失审计（v2）",
		changes: [],
		checks: [{
			focus: "核心里程碑文献保护",
			issues: anchorAudit.lostAnchors.map(a => `${a.chapterTitle} · 核心文献「${a.title}」(${a.paperId}, E${a.evidenceKeys.join("/E")}) 在宏观编辑后未再被引用`)
		}],
		corrections: []
	});

	// 基于结构化证据矩阵生成横向比较表（需求显式维度 > 蓝图提炼维度 > 横向比较章默认维度）
	const { dimensions, tableIndex } = resolveComparisonTableTarget({
		reqDimensions: req.comparisonDimensions,
		blueprintDimensions: blueprint.comparisonDimensions,
		blueprintTableChapter: blueprint.tableChapter,
		chapters,
		groups
	});
	if (tableIndex >= 0 && groups[tableIndex]) {
		const cited = new Set(keyed.flatMap(r => keys(r.content)));
		// 锚定被比较路线列头：优先采用蓝图 comparisonRoutes，否则从含多条二级子路线的主技术章提取子标题
		const multiRouteChapter = chapters
			.map((ch, idx) => ({ idx, units: splitChapterWritingUnits(ch) }))
			.filter(item => item.units.length >= 2 && item.idx !== tableIndex)
			.sort((a, b) => b.units.length - a.units.length)[0];
		const expectedRoutes = blueprint.comparisonRoutes?.length
			? blueprint.comparisonRoutes
			: (multiRouteChapter?.units.map(u => String(u.label ?? "").replace(/^\d+(?:\.\d+)*\s*/, "").trim()).filter(Boolean) ?? []);
		const tableTask = "根据结构化证据矩阵与正文，制作横向比较表。第一列为比较维度，其余列为各被比较的主要技术路线或方法，按给定维度顺序逐行填写简明短语，无数据写未报告，仅使用已引用的 [E数字] 编号。"
			+ (expectedRoutes.length
				? `routes 列头请严格对应 expectedRoutes 中的被比较路线（可略作精简命名），严禁把参照标准（如离线病理/组学/传统金标准）或背景概述章节列为比较列。`
				: "严禁把参照标准或背景概述章节列为被比较路线。")
			+ '返回 {"routes":["路线名"],"rows":[["每行只含对应各路线的短语"]]}。';
		const tableData = {
			dimensions,
			...(expectedRoutes.length ? { expectedRoutes } : {}),
			matrix: matrix.map(m => ({ chapter: m.title, rows: m.rows.slice(0, 12) }))
		};
		let lastTableRaw = null;
		let comparison = null;
		const allowedTableKeys = cited.size ? cited : allCardKeys;
		try {
			await job("生成横向比较表（v2）", tableTask, tableData, v => {
				lastTableRaw = v;
				comparison = normalizeComparisonTable(v, dimensions, allowedTableKeys);
			}, { role: "architect" });
		} catch (error) {
			// 自愈兜底：若重试后仅因个别游离未引 [E数字] 失败，剥离非法 [E数字] 后挽救整张比较表
			if (lastTableRaw && typeof lastTableRaw === "object") {
				try {
					const scrub = cell => String(cell ?? "").replace(marker, (m, num) => allowedTableKeys.has(Number(num)) ? m : "").trim() || "未报告";
					const scrubbed = {
						routes: (Array.isArray(lastTableRaw.routes) ? lastTableRaw.routes : []).map(scrub),
						rows: (Array.isArray(lastTableRaw.rows) ? lastTableRaw.rows : []).map(r =>
							Array.isArray(r) ? r.map(scrub)
								: (r && typeof r === "object" ? { ...r, cells: (r.cells ?? r.values ?? []).map(scrub) } : r))
					};
					comparison = normalizeComparisonTable(scrubbed, dimensions, allowedTableKeys);
				} catch {
					reports.push({ chapter: "横向比较表（v2）", changes: [], checks: [{ focus: "表格生成", issues: [String(error.message)] }], corrections: [] });
				}
			} else {
				reports.push({ chapter: "横向比较表（v2）", changes: [], checks: [{ focus: "表格生成", issues: [String(error.message)] }], corrections: [] });
			}
		}
		if (comparison) {
			const line = cells => "| " + cells.map(s => String(s).replace(/\|/g, "／").replace(/\s+/g, " ")).join(" | ") + " |";
			const tableMd = [
				line(["比较维度", ...comparison.routes]),
				line(Array(comparison.routes.length + 1).fill("---")),
				...dimensions.map((dim, i) => line([dim, ...comparison.rows[i]]))
			].join("\n");
			const endId = groups[tableIndex][1].at(-1).id;
			const targetRow = keyed.find(s => s.sectionId === endId);
			if (targetRow) targetRow.content = (targetRow.content ? targetRow.content + "\n\n" : "") + tableMd;
		}
	}

	// Stage 5A (事实与引文核验 · worker 按写作单元并行只读诊断) + Stage 5B (独立读者盲审 · architect 限条数+减法优先) 并行运行
	const [factAudits, blindReview] = await Promise.all([
		Promise.all(writingUnits.map(async unit => {
			const chSections = unit.members.filter(m => present(m.content)).map(m => ({ key: m.key, title: m.title, text: m.content }));
			if (!chSections.length) return { chapter: unit.label, findings: [] };
			const factTask = "你是独立事实与引文核验员。只负责指出硬性事实问题，严禁直接重写正文。"
				+ "对照原始证据卡，仅检查四类硬伤：(1) 数值/样本规模/单位与原文不符；(2) 将仿真、体外、模型体系或受控实验结果错误外推为真实应用、工业或临床结论；(3) 将相关关系写成因果结论；(4) 将未经证实的推测伪装成已证实事实。"
				+ "特别注意：凡正文已明确标示为“假设、推测、可能、未来方向”的作者独立观点，严禁以“缺乏单篇原文直接证据”为由判错。"
				+ '返回 {"findings":[{"key":"S1","severity":"fact_error|overclaim|citation_mismatch","issue":"具体问题与原文依据"}]}。无问题返回空数组。';
			const citedInCh = new Set(chSections.flatMap(s => keys(s.text)));
			const chEvidence = (unitEvidencePayload.get(unit.unitId) ?? []).filter(e => !citedInCh.size || citedInCh.has(e[0]));
			const factData = { chapter: unit.label, sections: chSections, evidence: chEvidence };
			if (typeof job.fits === "function" && !job.fits(factTask, factData)) {
				while (!job.fits(factTask, factData) && factData.evidence.length > 5) factData.evidence.pop();
			}
			const res = await job(`独立事实核验 · ${unit.label}`, factTask, factData, v => {
				if (!Array.isArray(v?.findings)) throw new Error("缺少 findings 数组");
			}, { role: "worker" });
			return { chapter: unit.label, findings: res.findings };
		})),
		(async () => {
			const readerTask = "你是目标期刊的独立匿名审稿人，第一次阅读这篇综述（不接触写作过程与证据卡）。"
				+ "请站在读者视角提出最多 6 条最关键的可执行修改建议（聚焦逻辑漏洞、费解处、论点说服力与明显 AI 腔/单调节拍），在 cuts 数组中明确指出至少 1–2 处啰嗦、重复或可压缩删减的段落。"
				+ "若某关键论述缺少原文实验参数、样本分组或验证细节且可通过回查已引文献补齐，可在 evidenceRequests 中最多提出 5 条定向核查请求（引用 citedPaperIndex 中的 paperId）。不重写正文。"
				+ '返回 {"comments":[{"key":"S1","issue":"核心审稿意见"}],"cuts":[{"key":"S1","reason":"为何可删减或压缩"}],"evidenceRequests":[{"key":"S1","paperId":"p1","question":"需回查原文确认的具体参数或口径"}]}。';
			const readerSections = keyed.filter(r => present(r.content)).map(r => ({ key: r.key, title: r.title, text: r.content }));
			const citedPaperIndex = [];
			const seenCitedPids = new Set();
			for (const k of new Set(keyed.flatMap(r => keys(r.content)))) {
				const card = eligibleCards.find(c => c.key === k);
				if (!card || seenCitedPids.has(card.paperId)) continue;
				seenCitedPids.add(card.paperId);
				citedPaperIndex.push({ paperId: card.paperId, key: card.key, title: String(card.title ?? "").slice(0, 90) });
				if (citedPaperIndex.length >= 60) break;
			}
			const readerPayload = manuscript => ({
				topic: review.title || req.topic,
				targetJournal: req.targetJournal || "",
				abstract: macro.abstract,
				citedPaperIndex,
				manuscript
			});
			const fittedReader = await fitManuscript(job, readerTask, readerSections, readerPayload);
			return job("独立读者盲审（v2）", readerTask, readerPayload(fittedReader), v => {
				if (!Array.isArray(v?.comments) || !Array.isArray(v?.cuts)) throw new Error("缺少 comments 或 cuts 数组");
				if (v.comments.length > 8) throw new Error("审稿意见过多，请精简到最核心的 6 条以内");
			}, { role: "architect" });
		})()
	]);

	// P0-3 盲审后自动定向补证（最多 1 轮、最多 6 篇本地全文精准回查，绝不发散重检）
	const postReviewSupplement = await supplementTargetedEvidence({
		raw,
		requests: Array.isArray(blindReview.evidenceRequests) ? blindReview.evidenceRequests : [],
		cards,
		job,
		pool: coverage.pool,
		maxPapers: 6
	});
	for (const c of postReviewSupplement.addedCards) {
		eligibleCards.push(c);
		allCardKeys.add(c.key);
	}
	if (postReviewSupplement.addedCards.length || postReviewSupplement.notes.length) {
		reports.push({
			chapter: "盲审后定向回查补证（v2）",
			changes: [],
			checks: [{
				focus: "原文定向核查",
				issues: [
					...(postReviewSupplement.addedCards.length ? [`已按盲审请求补充 ${postReviewSupplement.addedCards.length} 条原文证据卡（E${postReviewSupplement.addedCards.map(c => c.key).join("/E")}）`] : []),
					...postReviewSupplement.notes
				]
			}],
			corrections: []
		});
	}

	const allFactFindings = factAudits.flatMap(a => a.findings.map(f => ({ ...f, chapter: a.chapter })));
	reports.push({
		chapter: "独立事实与引文核验（v2）",
		changes: [],
		checks: [{ focus: "事实硬伤与假设保护", issues: allFactFindings.map(f => `${f.key ?? f.chapter} · ${f.issue}`) }],
		corrections: []
	});
	reports.push({
		chapter: "独立读者盲审（v2）",
		changes: [],
		checks: [
			{ focus: "可读性与说服力", issues: (blindReview.comments ?? []).map(c => `${c.key ?? "全文"} · ${c.issue}`) },
			{ focus: "建议删减压缩处", issues: (blindReview.cuts ?? []).map(c => `${c.key ?? "全文"} · ${c.reason}`) }
		],
		corrections: []
	});

	// Stage 5C: 总作者防膨胀定向终修（architect 强模型，带入定向补证结果与 anchor 遗失提醒，按预算自动分批）
	const lostAnchorSectionKeys = anchorAudit.lostAnchors
		.map(a => chapters[a.chapterIndex - 1]?.members?.[0]?.key)
		.filter(Boolean);
	const suppSectionKeys = postReviewSupplement.addedCards.map(c => c.supplementForSection).filter(Boolean);
	const affectedKeys = new Set([
		...allFactFindings.map(f => f.key).filter(Boolean),
		...(blindReview.comments ?? []).map(c => c.key).filter(Boolean),
		...(blindReview.cuts ?? []).map(c => c.key).filter(Boolean),
		...lostAnchorSectionKeys,
		...suppSectionKeys
	].filter(k => keyed.some(r => r.key === k && present(r.content))));

	const finalChanges = [];
	const finalIssues = [];
	if (affectedKeys.size) {
		const targetRows = keyed.filter(r => affectedKeys.has(r.key));
		const beforeLengths = new Map(targetRows.map(r => [r.key, countLen(r.content)]));
		const revTask = "你是总作者，请基于独立事实核验清单（硬伤必改）、独立读者盲审意见（自主判断取舍，优先执行删减压缩）、定向回查补充证据（supplementalEvidence）和核心文献遗失提醒（lostAnchors）完成定向终修。"
			+ "防膨胀与建设性语气约束：回应事实核验、边界质疑或原文未报告项时，优先通过前置条件定语自然收紧范围，或说明该进展为后续验证奠定的前提，严禁在段尾追加“在本综述核验范围内尚不足以…”、“该终点未评价…”、“仍需另行评价”等否定式免责补丁；同时保持相邻段落的自然承接，不要把自然过渡改回“每段首句独立陈述句”的机械腔调；每节修订后篇幅原则上不得超过原节的 1.12 倍。"
			+ "若本节包含 Markdown 对比表格（| ... |），必须完整保留表格，不得删除。"
			+ "保留合法的 [E数字] 编号，可使用 supplementalEvidence 新增的 [E数字]，不得编造新编号。"
			+ '返回 {"edits":{"S1":"终修后的正文"},"unresolved":["仍需人工核对处，无则空数组"]}。';
		const runRevBatch = async (batchRows, batchIndex) => {
			const batchKeySet = new Set(batchRows.map(r => r.key));
			const revData = {
				blueprint: { question: blueprint.question, thesis: blueprint.thesis, hypotheses: blueprint.hypotheses },
				factFindings: allFactFindings.filter(f => batchKeySet.has(f.key)),
				readerComments: (blindReview.comments ?? []).filter(c => batchKeySet.has(c.key)),
				readerCuts: (blindReview.cuts ?? []).filter(c => batchKeySet.has(c.key)),
				...(postReviewSupplement.addedCards.length ? {
					supplementalEvidence: postReviewSupplement.addedCards.map(c => ({
						key: c.key, paperId: c.paperId, title: c.title, claim: c.claim, quote: c.quote, conditions: c.conditions
					}))
				} : {}),
				...(anchorAudit.lostAnchors.length ? { lostAnchors: anchorAudit.lostAnchors } : {}),
				sections: batchRows.map(r => ({ key: r.key, title: r.title, text: r.content, maxChars: Math.ceil(beforeLengths.get(r.key) * 1.12) + 80 }))
			};
			if (typeof job.fits === "function" && !job.fits(revTask, revData) && batchRows.length > 1) {
				const mid = Math.ceil(batchRows.length / 2);
				await runRevBatch(batchRows.slice(0, mid), `${batchIndex}a`);
				await runRevBatch(batchRows.slice(mid), `${batchIndex}b`);
				return;
			}
			const validateSectionEdit = (k, text) => {
				verifyV2Text(text, allCardKeys);
				const limit = Math.ceil((beforeLengths.get(k) ?? 0) * 1.12) + 80;
				const afterLen = countLen(text);
				if (beforeLengths.get(k) >= 200 && afterLen > limit) {
					throw new Error(`${k} 终修后膨胀过多（${afterLen} > 上限 ${limit}），请压缩删减而非堆叠免责段落`);
				}
			};
			let lastParsed = null;
			try {
				const label = batchIndex ? `总作者防膨胀定向终修（v2 · ${batchIndex}）` : "总作者防膨胀定向终修（v2）";
				const revised = await job(label, revTask, revData, v => {
					if (!v || typeof v !== "object" || !v.edits || typeof v.edits !== "object") throw new Error("缺少 edits 对象");
					lastParsed = v;
					for (const [k, text] of Object.entries(v.edits)) {
						if (!batchKeySet.has(k) || !present(text)) continue;
						const norm = normalizeV2EvidenceMarkers(text);
						validateSectionEdit(k, norm);
						v.edits[k] = norm;
					}
				}, { role: "architect" });
				for (const [k, after] of Object.entries(revised.edits ?? {})) {
					if (!batchKeySet.has(k)) continue;
					const row = keyed.find(r => r.key === k);
					if (!row || !present(after) || after.trim() === row.content) continue;
					finalChanges.push({ before: row.content, after: after.trim(), reason: `${row.title} · 定向终修`, applied: true });
					row.content = after.trim();
				}
				if (Array.isArray(revised.unresolved)) finalIssues.push(...revised.unresolved.map(String));
			} catch (error) {
				// 单节隔离挽救：若某 1 节校验失败导致整批重试仍未过，保留其余校验通过的小节修订，避免整批回退
				let salvaged = 0;
				for (const [k, after] of Object.entries(lastParsed?.edits ?? {})) {
					if (!batchKeySet.has(k) || !present(after)) continue;
					try {
						validateSectionEdit(k, after);
						const row = keyed.find(r => r.key === k);
						if (!row || after.trim() === row.content) continue;
						finalChanges.push({ before: row.content, after: after.trim(), reason: `${row.title} · 定向终修`, applied: true });
						row.content = after.trim();
						salvaged += 1;
					} catch (secErr) {
						finalIssues.push(`${k} 终修未通过校验已跳过：${String(secErr.message).slice(0, 100)}`);
					}
				}
				if (!salvaged) {
					finalIssues.push("定向终修未完全应用，已保留宏观编辑稿：" + String(error.message).slice(0, 140));
				} else if (Array.isArray(lastParsed?.unresolved)) {
					finalIssues.push(...lastParsed.unresolved.map(String));
				}
			}
		};
		await runRevBatch(targetRows, "");
	}
	reports.push({
		chapter: "全文验收",
		changes: finalChanges,
		checks: [{ focus: "终修与防膨胀验收", issues: finalIssues }],
		corrections: []
	});

	// 写回 inputs（复用下游 renumberCitations / assembleFullDocument / export.js）
	// 保留原始 row.revisionId（供落盘并发检查比对 latestSectionRevision），用 generatedInCompose 标记本轮 v2 生成的正文。
	// 图槽采用总作者蓝图精选的 4–6 张核心图（不再无条件继承旧分节草稿的几十张过时 figure-slot）。
	const curatedSlotsBySection = selectCuratedFigureSlots({
		blueprintFigures: blueprint.figures,
		chapters,
		inputs
	});
	inputs.forEach((row, i) => {
		const slots = (curatedSlotsBySection.get(row.sectionId) ?? []).map(slot => serializeFigureSlotBlock(slot));
		const text = [keyed[i].content, ...slots].filter(Boolean).join("\n\n");
		bindEvidence(row, text, cards);
		if (text.trim()) row.generatedInCompose = true;
	});

	const frontMatter = Object.fromEntries(["intro", "abstract", "conclusion"].map(k => [k, { text: macro[k].trim(), status: "generated" }]));
	const proseLength = countLen(keyed.map(s => s.content.split("\n").filter(l => !l.trimStart().startsWith("|")).join("\n")).join("\n"));
	const length = proseLength + countLen(macro.abstract + macro.intro + macro.conclusion);

	// 事后文献覆盖审计（只读报告，绝不驱动返修）
	const cited = new Set(inputs.flatMap(s => s.citationRefs.map(ref => ref.paperId)));
	const utilization = evaluateCoverage(coverage, cited, coverage.notes);
	for (const item of utilization.omissions) item.title = raw.papers[item.paperId]?.title;
	reports.push({
		chapter: "全文证据与引用取舍",
		changes: [],
		checks: [{ focus: "事后覆盖只读审计", issues: utilization.issues }],
		corrections: []
	});

	return {
		frontMatter,
		reports,
		quality: {
			pipelineVersion: "v2",
			length,
			total,
			utilization,
			narrative: {
				question: blueprint.question,
				paradox: blueprint.paradox,
				thesis: blueprint.thesis,
				hypotheses: blueprint.hypotheses,
				perspectives: blueprint.perspectives,
				chapters: blueprint.chapters
			},
			issues: reports.flatMap(r => r.checks.flatMap(c => c.issues))
		}
	};
}
