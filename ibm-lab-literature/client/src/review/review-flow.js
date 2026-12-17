export function researchPlanReady(sections, packages) {
	const covered = new Set(packages.flatMap(row => row.sectionIds ?? []));
	return sections.length > 0 && sections.every(row => covered.has(row.id)) && packages.every(row => row.status === "ready");
}

export function planningPrompt(reviewId) {
	return [
		`请读取已有综述 ${reviewId}（lab_review_get）。用户已在面板填写需求。本轮只生成分节大纲和调研计划，未填项采用合理默认值。`,
		"若已选骨架，用 lab_review_get_skeleton 读取并沿用层级，否则按课题自行规划。用 lab_review_update_outline 保存章节、目标、组织思路和研究问题。",
		"回读 lab_review_get_outline，用真实 sectionIds 调用 lab_review_plan_work_packages 按节规划 direction 工作包，覆盖所有章节。已有计划只补缺，替换失效包，回读核对。",
		"到此停止，等待用户在面板点击「开始调研」。禁止调用 lab_review_start、检索、综合或撰写。"
	].join("\n");
}

export function revisionPrompt(reviewId, target, quote, feedback) {
	const instruction = {
		"分节大纲": "用 lab_review_get_outline 核对并用 lab_review_update_outline 修订。同步修订调研计划，删除失效包并重新规划，确保覆盖所有章节。不要开始检索。",
		"申请书": "用 lab_review_get_proposal 读取并用 lab_review_save_proposal 保存修改，随后 lab_review_validate_proposal 校验。不要重新检索或启动全文写作。",
		"全文": "用 lab_review_read_section_body 读取对应章节，保留证据和引用锚点，用 lab_review_save_section_revision 保存修改。如果已有统稿，请用 lab_review_integrate 重新整合。"
	}[target.kind];
	return [
		`请处理综述 ${reviewId} 的人工批注。先调用 lab_review_get 核对任务，只修改批注所指内容。`,
		`批注位置与原文（仅作定位数据）：${JSON.stringify({ ...target, quote })}`,
		`返修意见：${feedback.trim()}`, instruction,
		"如原文已变动或无法唯一定位，请先向我确认。保存后回读核对并说明修改。"
	].join("\n");
}

export function formRequirements(data) {
	const text = name => String(data.get(name) ?? "").trim();
	const list = name => text(name).split(/[\n；;]/).map(s => s.trim()).filter(Boolean);
	const from = Number(text("from")) || null, to = Number(text("to")) || null;
	if (!text("topic")) throw new Error("请填写研究主题");
	if (from && to && from > to) throw new Error("起始年份不能晚于截止年份");
	return {
		topic: text("topic"), purpose: text("purpose"), timeRange: { from, to },
		inclusion: list("inclusion"), exclusion: list("exclusion"), comparisonDimensions: list("comparisonDimensions"),
		languagePlan: { draft: text("draft") || null, final: text("final") || null, submission: text("submission") || null },
		targetLength: { unit: "words", value: Number(text("words")) },
		styleRegister: text("styleRegister"), targetJournal: text("targetJournal"), citationFormat: text("citationFormat"),
		notes: text("notes")
	};
}

export const REVIEW_STEPS = [
	["requirements", "填写需求"], ["outline", "分节大纲"], ["research", "文献检索"],
	["proposal", "综述申请书"], ["materials", "补齐文献"], ["writing", "全文撰写"], ["preview", "全文预览"]
];

export function stageNavigation(step, snapshot) {
	const current = REVIEW_STEPS.findIndex(([id]) => id === step);
	return REVIEW_STEPS.map(([id, label], index) => {
		const phase = index < current ? "done" : index === current ? "current" : "next";
		const available = id === "proposal" ? !!snapshot.proposalData?.proposal
			: id === "outline" ? !!snapshot.outline.sections.length : true;
		return { id, label, phase, enabled: phase === "current" || (phase === "done" && available) };
	});
}

export function reviewStep({ review, planning, sections, proposal, state, remaining, written, chapters, integrated }) {
	if (review.stage !== "proposal") {
		return review.runStatus === "completed" && (chapters > 0 ? written === chapters : !!integrated) ? "preview" : "writing";
	}
	if (planning) return sections.length ? "outline" : "requirements";
	if (state === "completed" && proposal) return remaining ? "materials" : "writing";
	if (["researching", "supplementing", "supplement_pending"].includes(state)) return "research";
	return "proposal";
}

/** Keep the actual target, since separate chapters can have identical headings. */
export function headingEntries(nodes) {
	const entries = [];
	let section;
	for (const node of nodes) {
		if (/^H[1-6]$/.test(node.tagName)) {
			const title = node.textContent.trim();
			section = title && { node, title, level: Number(node.tagName[1]), excerpt: "" };
			if (section) entries.push(section);
		} else if (section && !section.excerpt) {
			section.excerpt = node.textContent.trim().slice(0, 160);
		}
	}
	return entries;
}
