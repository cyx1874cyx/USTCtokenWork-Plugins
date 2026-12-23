/**
 * iBM Lab 文献综述 v2 — 结构化证据矩阵蒸馏（借鉴 SurveyX AttributeTree + Elicit Matrix）。
 *
 * 在通用精读（evidenceMatrix）完成后、写前总作者构思之前运行：
 * 将每章关联的扁平精读摘录浓缩为按论文对齐的结构化属性行（研究层级、样本量、方法/物理量、
 * 核心定量指标、参照标准、主要局限、建议角色 anchor/table_only/cluster_support），
 * 既为总作者提供高信噪比的全局视图，也为横向对比表提供真值底座。
 */

const STUDY_TIERS = Object.freeze(["in_vitro", "animal", "ex_vivo_human", "in_vivo_human", "simulation", "review", "other"]);
const SUGGESTED_ROLES = Object.freeze(["anchor", "table_only", "cluster_support"]);
const present = value => typeof value === "string" && Boolean(value.trim());

/**
 * 按章聚合已验证的全文精读卡：合并章内所有小节的 sectionPaperLinks 与既有 citationRefs；
 * 若某章尚无显式关联，回退到全文有效精读池前若干篇，保证蒸馏不空转。
 */
export function collectChapterCards(chapter, cards, linked, pool) {
	const chapterPaperIds = new Set();
	for (const member of chapter.members) {
		for (const id of linked.get(member.sectionId) ?? []) chapterPaperIds.add(id);
		for (const ref of member.citationRefs ?? []) if (ref?.paperId) chapterPaperIds.add(ref.paperId);
	}
	const filtered = cards.filter(c => (!pool || pool.has(c.paperId)) && (chapterPaperIds.size ? chapterPaperIds.has(c.paperId) : true));
	const byPaper = new Map();
	for (const card of filtered) {
		if (!byPaper.has(card.paperId)) byPaper.set(card.paperId, []);
		byPaper.get(card.paperId).push(card);
	}
	// 每篇论文优先取最多 3 条代表摘录，控制单章蒸馏输入在预算内。
	const selected = [];
	const allowedKeys = new Set();
	let bytes = 0;
	for (const [, paperCards] of byPaper) {
		for (const c of paperCards.slice(0, 3)) {
			const entry = [c.key, c.paperId, c.title, c.claim || "", c.quote.slice(0, 900), c.conditions || ""];
			const size = Buffer.byteLength(JSON.stringify(entry));
			if (bytes + size > 120000) continue;
			bytes += size;
			allowedKeys.add(c.key);
			selected.push(entry);
		}
	}
	return { selected, allowedKeys, paperCount: byPaper.size };
}

/**
 * 并行蒸馏各章结构化证据矩阵（worker 模型角色）。
 */
export async function distillEvidenceMatrix(job, chapters, cards, linked, pool) {
	const results = await Promise.all(chapters.map(async (chapter, index) => {
		const { selected, allowedKeys } = collectChapterCards(chapter, cards, linked, pool);
		if (!selected.length) {
			return { chapterIndex: index + 1, title: chapter.root.title, rows: [], allowedKeys: [] };
		}
		const task = "将本章关联论文的精读证据蒸馏为结构化对比矩阵，供总作者构思与横向比较使用。按论文归并，不得编造未出现的数值或样本量。"
			+ "studyTier 仅可取 in_vitro/animal/ex_vivo_human/in_vivo_human/simulation/review/other；"
			+ "suggestedRole 仅可取 anchor（值得正文精讲的关键研究）、table_only（适合进对比表不单独占段）、cluster_support（适合背景合并引用）。"
			+ "每行 evidenceKeys 必须全部来自输入的证据编号（数字数组）。"
			+ '返回 {"rows":[{"paperId":"论文ID","title":"论文标题","studyTier":"in_vivo_human","sample":"样本量与对象","method":"核心物理量或方法","keyMetrics":"关键定量结果","referenceStandard":"参照标准","limitation":"主要混杂或局限","suggestedRole":"anchor","evidenceKeys":[1]}]}。';
		const data = {
			chapter: chapter.root.title,
			subtopics: chapter.members.map(m => m.title),
			evidence: selected
		};
		const distilled = await job(`证据矩阵蒸馏 · ${chapter.root.title}`, task, data, v => {
			if (!Array.isArray(v?.rows) || !v.rows.length) throw new Error("缺少结构化矩阵 rows 数组");
			for (const row of v.rows) {
				if (!present(row?.paperId) || !present(row?.method) || !Array.isArray(row?.evidenceKeys) || !row.evidenceKeys.length) {
					throw new Error("每行必须含 paperId、method 与非空 evidenceKeys");
				}
				for (const k of row.evidenceKeys) {
					if (!allowedKeys.has(Number(k))) throw new Error(`证据编号 E${k} 不在本章候选池中`);
				}
			}
		}, { role: "worker" });

		const rows = distilled.rows.map(row => ({
			paperId: String(row.paperId).trim(),
			title: String(row.title ?? "").trim(),
			studyTier: STUDY_TIERS.includes(row.studyTier) ? row.studyTier : "other",
			sample: String(row.sample ?? "未报告").trim(),
			method: String(row.method ?? "").trim(),
			keyMetrics: String(row.keyMetrics ?? "未报告").trim(),
			referenceStandard: String(row.referenceStandard ?? "未报告").trim(),
			limitation: String(row.limitation ?? "").trim(),
			suggestedRole: SUGGESTED_ROLES.includes(row.suggestedRole) ? row.suggestedRole : "table_only",
			evidenceKeys: [...new Set(row.evidenceKeys.map(Number).filter(k => allowedKeys.has(k)))]
		}));
		return { chapterIndex: index + 1, title: chapter.root.title, rows, allowedKeys: [...allowedKeys] };
	}));
	return results;
}
