/**
 * iBM Lab 文献综述 v2 — 写前多视角总作者蓝图（借鉴 STORM / Co-STORM）。
 *
 * 在任何正文动笔之前，由强模型（architect 角色）只读“研究需求 + 结构化证据矩阵 + 方向报告摘要”
 * （不读十万字旧分节草稿，彻底消除锚定效应），先从多学科视角提炼核心科学问题、结构性矛盾、
 * 中心论点与明确标示的作者科学假设，再下发每章写作任务书（Chapter Brief）。
 *
 * 超大文献池自适应压缩：当跨章矩阵超出单次上下文预算时，按 anchor → table_only → cluster_support
 * 优先级逐步压缩字段长度与每章展示行数，同时保留各章统计摘要（totalPapers/tierCounts），
 * 确保 200+ 篇文献的大综述仍能一次装入总作者视野。
 */

const present = value => typeof value === "string" && Boolean(value.trim());
const clip = (text, max) => {
	const s = String(text ?? "").trim();
	return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)) + "…";
};

const ROLE_RANK = Object.freeze({ anchor: 0, table_only: 1, cluster_support: 2 });

function summarizeChapterMatrix(ch, chapters, { maxPapers, fieldMax, includeLimitation, includeRef }) {
	const sorted = [...(ch.rows ?? [])].sort((a, b) =>
		(ROLE_RANK[a.suggestedRole] ?? 9) - (ROLE_RANK[b.suggestedRole] ?? 9)
		|| (b.evidenceKeys?.length ?? 0) - (a.evidenceKeys?.length ?? 0));
	const tierCounts = {};
	for (const r of sorted) tierCounts[r.studyTier || "other"] = (tierCounts[r.studyTier || "other"] ?? 0) + 1;
	const kept = sorted.slice(0, maxPapers);
	return {
		chapterIndex: ch.chapterIndex,
		title: ch.title,
		subtopics: (chapters[ch.chapterIndex - 1]?.members?.map(m => m.title) ?? []).slice(0, 12),
		totalPapers: sorted.length,
		tierCounts,
		papers: kept.map(r => {
			const row = {
				paperId: r.paperId,
				title: clip(r.title, Math.min(140, fieldMax)),
				tier: r.studyTier,
				sample: clip(r.sample, Math.min(80, fieldMax)),
				method: clip(r.method, fieldMax),
				metrics: clip(r.keyMetrics, fieldMax),
				role: r.suggestedRole
			};
			if (includeRef && r.referenceStandard) row.ref = clip(r.referenceStandard, Math.min(80, fieldMax));
			if (includeLimitation && r.limitation) row.limitation = clip(r.limitation, fieldMax);
			return row;
		})
	};
}

/**
 * 在预算内逐级压缩总作者蓝图输入载荷（纯函数，便于单测验证）。
 */
export function buildBlueprintPayload({ topic, requirements, chapters, matrix, directionReports = [], candidateFigures = [], task = "", fits = null }) {
	const dimensions = Array.isArray(requirements?.comparisonDimensions) ? requirements.comparisonDimensions.filter(Boolean) : [];
	const levels = [
		{ maxPapers: 40, fieldMax: 240, includeLimitation: true, includeRef: true, maxReports: 12, reportMax: 400, notesMax: 2000, maxFigs: 20 },
		{ maxPapers: 24, fieldMax: 160, includeLimitation: true, includeRef: true, maxReports: 10, reportMax: 260, notesMax: 1200, maxFigs: 14 },
		{ maxPapers: 14, fieldMax: 110, includeLimitation: true, includeRef: false, maxReports: 6, reportMax: 180, notesMax: 800, maxFigs: 10 },
		{ maxPapers: 8, fieldMax: 80, includeLimitation: false, includeRef: false, maxReports: 4, reportMax: 120, notesMax: 500, maxFigs: 6 },
		{ maxPapers: 4, fieldMax: 60, includeLimitation: false, includeRef: false, maxReports: 0, reportMax: 0, notesMax: 300, maxFigs: 0 },
		{ maxPapers: 2, fieldMax: 40, includeLimitation: false, includeRef: false, maxReports: 0, reportMax: 0, notesMax: 200, maxFigs: 0 }
	];

	let payload = null;
	for (const level of levels) {
		const compactMatrix = matrix.map(ch => summarizeChapterMatrix(ch, chapters, level));
		const compactReports = level.maxReports > 0
			? directionReports.slice(0, level.maxReports).map(rep => ({
				title: clip(rep.title ?? rep.directionTitle ?? "", 100),
				summary: clip(rep.summary ?? rep.synthesis ?? "", level.reportMax)
			})).filter(r => r.summary)
			: [];
		const compactFigures = level.maxFigs > 0 && Array.isArray(candidateFigures)
			? candidateFigures.slice(0, level.maxFigs).map(f => ({
				sourcePaperId: f.sourcePaperId,
				paperTitle: clip(f.paperTitle || "", 80),
				sourceFigure: f.sourceFigure,
				caption: clip(f.caption || "", 140)
			}))
			: [];
		payload = {
			topic: clip(topic, 300),
			requirements: {
				purpose: clip(requirements?.purpose || "", 500),
				targetJournal: clip(requirements?.targetJournal || "", 160),
				voice: clip(requirements?.voice || "", 160),
				comparisonDimensions: dimensions,
				notes: clip(requirements?.notes || "", level.notesMax)
			},
			directionReports: compactReports,
			...(compactFigures.length ? { candidateFigures: compactFigures } : {}),
			evidenceMatrix: compactMatrix
		};
		if (!fits || fits(task, payload)) return payload;
	}
	return payload;
}

export async function buildAuthorBlueprint(job, { topic, requirements, chapters, matrix, directionReports = [], candidateFigures = [] }) {
	const dimensions = Array.isArray(requirements?.comparisonDimensions) ? requirements.comparisonDimensions.filter(Boolean) : [];
	const hasCandidateFigs = Array.isArray(candidateFigures) && candidateFigures.length > 0;
	const task = "你是这篇高水平学术综述的总作者。请先从 2–4 个互补学术视角（如应用/临床者、机理/工程学者、方法学审稿人）审视下列结构化证据矩阵，不要受限于逐条罗列目录，用平实、具体的本学科专业语言提出整篇文章要解答的核心科学问题、主要转化瓶颈、中心判断，以及 1–3 条有依据但明确标示为“作者假设”的研究方向。"
		+ "行文要求克制平实，禁止使用“闭环、锚点、张力、增量负担/价值、结构性缺口/悖论”等互联网或评论员黑话。"
		+ "然后为每一章制定写作任务书：给出本章依次回答的 2–5 个递进问题、本章判断、独占详述的关键文献 paperId（避免他章重复报数）、仅入表或略写的文献 paperId、篇幅权重 lengthWeight（high|normal|compact，标题聚焦的核心技术/主线章给 high，外围背景或次要路线给 compact）、以及留给下一章的过渡问题。"
		+ (hasCandidateFigs
			? "同时为全篇统一规划 4–6 张核心配图 figures，必须兼顾原创机制/框架图（original_schematic，2–3 张）与引用原图多面板拼图（adapted_original，2–3 张）：凡 adapted_original 必须提供 panels 数组，每个 panel 的 sourcePaperId 与 sourceFigure 必须严格取自 candidateFigures 中的真实条目，严禁编造图号。"
			: "同时为全篇统一规划 4–6 张核心原创/综合配图 figures（避免每小节堆砌几十张图；每张写明 chapterIndex、title、designNotes、caption，且 caption 不含未验证的旧数字）。")
		+ (dimensions.length
			? "指定最适合放置横向比较表的章号 tableChapter（从 1 开始），并在 comparisonRoutes 中列出被比较的主要技术路线/方法名称（严禁把参照标准或背景章节列入比较列）。"
			: "若本综述涉及多条技术路线或方法对比，请在 comparisonDimensions 中提炼 4–6 个统一横向比较维度、在 comparisonRoutes 中列出被比较的主要技术路线/方法名称（不含参照标准或背景章），并指定最适合放置横向比较表的章号 tableChapter（从 1 开始）。")
		+ '返回 {"perspectives":[{"role":"视角名","insight":"核心追问或洞察"}],"question":"全文核心科学问题","paradox":"核心转化瓶颈","thesis":"中心判断与边界","hypotheses":[{"statement":"明确标示为假设的科学观点","basis":"推理前提与依据"}],"chapters":[{"question":"本章核心问题","questions":["递进问题1","递进问题2"],"claim":"本章核心判断","owns":"本章独占详述的核心研究与材料","lengthWeight":"high|normal|compact","anchorPaperIds":["p1"],"tableOnlyPaperIds":["p2"],"bridge":"与下一章的衔接问题"}],"figures":[{"chapterIndex":1,"kind":"original_schematic|adapted_original","title":"图题","designNotes":"构图要点","panels":[{"label":"a","sourcePaperId":"p1","sourceFigure":"Figure 1","content":"子图内容"}],"caption":"图注"}],"comparisonRoutes":["路线1","路线2"]'
		+ (dimensions.length ? ',"tableChapter":1' : ',"comparisonDimensions":["比较维度1"],"tableChapter":1') + "}。";

	const payload = buildBlueprintPayload({
		topic,
		requirements,
		chapters,
		matrix,
		directionReports,
		candidateFigures,
		task,
		fits: typeof job.fits === "function" ? job.fits : null
	});

	const blueprint = await job("写前总作者蓝图构思", task, payload, v => {
		if (!present(v?.question) || !present(v?.thesis)) throw new Error("缺少核心科学问题 question 或中心判断 thesis");
		if (!Array.isArray(v?.chapters) || v.chapters.length !== chapters.length) {
			throw new Error(`chapters 长度必须等于章数 ${chapters.length}`);
		}
		for (const ch of v.chapters) {
			if (!present(ch?.question) || !present(ch?.claim) || !present(ch?.bridge)) {
				throw new Error("每章必须包含 question、claim、bridge");
			}
		}
		if (dimensions.length && (!Number.isInteger(v.tableChapter) || !chapters[v.tableChapter - 1])) {
			throw new Error("缺少有效的横向比较表章号 tableChapter");
		}
	}, { role: "architect" });

	const validCandidatePaperIds = new Set((candidateFigures ?? []).map(f => f.sourcePaperId).filter(Boolean));
	const curatedFigures = (Array.isArray(blueprint.figures) ? blueprint.figures : [])
		.filter(f => f && Number.isInteger(f.chapterIndex) && chapters[f.chapterIndex - 1] && present(f.title) && present(f.caption))
		.slice(0, 6)
		.map((f, idx) => {
			const rawPanels = Array.isArray(f.panels) ? f.panels : [];
			const validPanels = rawPanels
				.filter(p => p && present(p.sourcePaperId) && present(p.sourceFigure)
					&& (!validCandidatePaperIds.size || validCandidatePaperIds.has(String(p.sourcePaperId).trim())))
				.map((p, pIdx) => ({
					label: String(p.label ?? String.fromCharCode(97 + pIdx)).trim(),
					sourcePaperId: String(p.sourcePaperId).trim(),
					sourceFigure: String(p.sourceFigure).trim(),
					...(present(p.content) ? { content: String(p.content).trim() } : {})
				}));
			const isAdapted = f.kind === "adapted_original" && validPanels.length > 0;
			const sourcePaperIds = isAdapted ? [...new Set(validPanels.map(p => p.sourcePaperId))] : [];
			return {
				id: `fig-v2-${idx + 1}`,
				chapterIndex: f.chapterIndex,
				kind: isAdapted ? "adapted_original" : "original_schematic",
				title: String(f.title).trim(),
				designNotes: String(f.designNotes ?? "").trim(),
				...(isAdapted ? { panels: validPanels, sourcePaperIds } : {}),
				caption: String(f.caption).trim()
			};
		});

	const inferredDimensions = Array.isArray(blueprint.comparisonDimensions)
		? blueprint.comparisonDimensions.map(d => String(d ?? "").trim()).filter(Boolean).slice(0, 8)
		: [];
	const comparisonRoutes = Array.isArray(blueprint.comparisonRoutes)
		? blueprint.comparisonRoutes.map(r => String(r ?? "").trim()).filter(Boolean).slice(0, 10)
		: [];

	return {
		perspectives: Array.isArray(blueprint.perspectives) ? blueprint.perspectives : [],
		question: blueprint.question.trim(),
		paradox: String(blueprint.paradox ?? "").trim(),
		thesis: blueprint.thesis.trim(),
		hypotheses: Array.isArray(blueprint.hypotheses) ? blueprint.hypotheses : [],
		chapters: blueprint.chapters.map((ch, i) => ({
			chapterIndex: i + 1,
			title: chapters[i].root.title,
			question: ch.question.trim(),
			questions: Array.isArray(ch.questions) && ch.questions.length ? ch.questions.map(String) : [ch.question.trim()],
			claim: ch.claim.trim(),
			owns: String(ch.owns ?? "").trim(),
			lengthWeight: ["high", "normal", "compact"].includes(ch.lengthWeight) ? ch.lengthWeight : "normal",
			anchorPaperIds: Array.isArray(ch.anchorPaperIds) ? ch.anchorPaperIds.map(String) : [],
			tableOnlyPaperIds: Array.isArray(ch.tableOnlyPaperIds) ? ch.tableOnlyPaperIds.map(String) : [],
			bridge: ch.bridge.trim()
		})),
		figures: curatedFigures,
		comparisonDimensions: dimensions.length ? dimensions : inferredDimensions,
		comparisonRoutes,
		tableChapter: Number.isInteger(blueprint.tableChapter) && chapters[blueprint.tableChapter - 1] ? blueprint.tableChapter : null
	};
}
