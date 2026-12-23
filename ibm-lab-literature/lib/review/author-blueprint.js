/**
 * iBM Lab 文献综述 v2 — 写前多视角总作者蓝图（借鉴 STORM / Co-STORM）。
 *
 * 在任何正文动笔之前，由强模型（architect 角色）只读“研究需求 + 结构化证据矩阵 + 方向报告摘要”
 * （不读十万字旧分节草稿，彻底消除锚定效应），先从多学科视角提炼核心科学问题、结构性矛盾、
 * 中心论点与明确标示的作者科学假设，再下发每章写作任务书（Chapter Brief）。
 */

const present = value => typeof value === "string" && Boolean(value.trim());

export async function buildAuthorBlueprint(job, { topic, requirements, chapters, matrix, directionReports = [] }) {
	const dimensions = Array.isArray(requirements?.comparisonDimensions) ? requirements.comparisonDimensions.filter(Boolean) : [];
	const task = "你是这篇高水平学术综述的总作者。请先从 2–4 个互补学术视角（如临床/应用者、工程/机理学者、方法学审稿人）审视下列结构化证据矩阵，不要受限于逐条罗列目录，提出整篇文章真正要让读者理解的科学问题、核心结构性矛盾、中心判断，以及 1–3 条有依据但明确标示为“作者假设”的新视角或未来验证方向。"
		+ "然后为每一章制定写作任务书：给出本章依次回答的 2–5 个递进问题、本章判断、独占详述的关键文献 paperId（避免他章重复报数）、仅入表或略写的文献 paperId、以及留给下一章的过渡问题。"
		+ (dimensions.length ? "指定最适合放置横向比较表的章号 tableChapter（从 1 开始）。" : "")
		+ '返回 {"perspectives":[{"role":"视角名","insight":"核心追问或洞察"}],"question":"全文核心科学问题","paradox":"核心结构性矛盾","thesis":"中心判断与边界","hypotheses":[{"statement":"明确标示为假设的科学观点","basis":"推理前提与依据"}],"chapters":[{"question":"本章核心问题","questions":["递进问题1","递进问题2"],"claim":"本章核心判断","owns":"本章独占详述的核心研究与材料","anchorPaperIds":["p1"],"tableOnlyPaperIds":["p2"],"bridge":"与下一章的衔接问题"}]'
		+ (dimensions.length ? ',"tableChapter":1' : "") + "}。";

	const compactMatrix = matrix.map(ch => ({
		chapterIndex: ch.chapterIndex,
		title: ch.title,
		subtopics: chapters[ch.chapterIndex - 1]?.members?.map(m => m.title) ?? [],
		papers: ch.rows.map(r => ({
			paperId: r.paperId,
			title: r.title,
			tier: r.studyTier,
			sample: r.sample,
			method: r.method,
			metrics: r.keyMetrics,
			ref: r.referenceStandard,
			limitation: r.limitation,
			role: r.suggestedRole,
			evidenceKeys: r.evidenceKeys
		}))
	}));

	const compactReports = directionReports.slice(0, 12).map(rep => ({
		title: rep.title ?? rep.directionTitle ?? "",
		summary: String(rep.summary ?? rep.synthesis ?? "").slice(0, 400)
	})).filter(r => r.summary);

	const blueprint = await job("写前总作者蓝图构思", task, {
		topic,
		requirements: {
			purpose: requirements?.purpose || "",
			targetJournal: requirements?.targetJournal || "",
			voice: requirements?.voice || "",
			comparisonDimensions: dimensions,
			notes: requirements?.notes || ""
		},
		directionReports: compactReports,
		evidenceMatrix: compactMatrix
	}, v => {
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
			anchorPaperIds: Array.isArray(ch.anchorPaperIds) ? ch.anchorPaperIds.map(String) : [],
			tableOnlyPaperIds: Array.isArray(ch.tableOnlyPaperIds) ? ch.tableOnlyPaperIds.map(String) : [],
			bridge: ch.bridge.trim()
		})),
		tableChapter: Number.isInteger(blueprint.tableChapter) ? blueprint.tableChapter : null
	};
}
