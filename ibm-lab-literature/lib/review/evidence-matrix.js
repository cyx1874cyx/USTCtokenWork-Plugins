/**
 * iBM Lab 文献综述 — 结构化证据矩阵蒸馏（借鉴 SurveyX AttributeTree + Elicit Matrix）。
 *
 * 在通用精读（evidenceMatrix）完成后、写前总作者构思之前运行：
 * - 对于包含多个独立二级子路线的大章（如第 3 章下的 3.1–3.5 五条技术路线），自动按二级路线
 *   独立切分证据池与蒸馏，避免五条路线争抢同一个字节预算导致漏掉关键里程碑文献；
 * - 将每篇关联论文的扁平精读摘录浓缩为结构化属性行（研究层级、样本量、方法/物理量、
 *   核心定量指标、参照标准、主要局限、建议角色 anchor/table_only/cluster_support）。
 */

const STUDY_TIERS = Object.freeze(["in_vitro", "animal", "ex_vivo_human", "in_vivo_human", "simulation", "review", "other"]);
const SUGGESTED_ROLES = Object.freeze(["anchor", "table_only", "cluster_support"]);
const present = value => typeof value === "string" && Boolean(value.trim());

/**
 * 判断某一级章是否为含多条独立二级路线的大章，并切分为独立的起草/蒸馏单元。
 * - 若一级章直接子节点数 >= 2 且（总小节数 >= 8 或至少 2 个二级节点本身含子节点），
 *   按二级路线拆分为独立单元（章级引导节并入首条路线，避免孤立空节）；
 * - 否则整章作为一个单元返回。
 */
export function splitChapterWritingUnits(chapter) {
	const rows = Array.isArray(chapter?.rows) ? chapter.rows : [];
	const members = Array.isArray(chapter?.members) ? chapter.members : [];
	const rootId = chapter?.root?.id;
	if (!rootId || members.length < 4) {
		return [{ key: rootId || chapter?.root?.title || "ch", label: chapter?.root?.title ?? "章节", members }];
	}
	const directChildren = rows.filter(r => r.parentId === rootId);
	const childCountById = new Map();
	for (const r of rows) {
		if (r.parentId) childCountById.set(r.parentId, (childCountById.get(r.parentId) ?? 0) + 1);
	}
	const structuredSubroutes = directChildren.filter(c => (childCountById.get(c.id) ?? 0) > 0);
	if (directChildren.length < 2 || (members.length < 8 && structuredSubroutes.length < 2)) {
		return [{ key: rootId, label: chapter.root.title, members }];
	}

	const parentById = new Map(rows.map(r => [r.id, r.parentId]));
	const directIds = new Set(directChildren.map(c => c.id));
	const ownerOf = sectionId => {
		let cur = sectionId;
		const seen = new Set();
		while (cur && !directIds.has(cur) && !seen.has(cur)) {
			seen.add(cur);
			cur = parentById.get(cur);
		}
		return directIds.has(cur) ? cur : directChildren[0].id;
	};

	const grouped = new Map(directChildren.map(c => [c.id, []]));
	for (const member of members) {
		const owner = ownerOf(member.sectionId);
		grouped.get(owner)?.push(member);
	}
	const units = [];
	for (const child of directChildren) {
		const subMembers = grouped.get(child.id) ?? [];
		if (subMembers.length) {
			units.push({ key: child.id, label: child.title, members: subMembers });
		}
	}
	return units.length ? units : [{ key: rootId, label: chapter.root.title, members }];
}

/**
 * 按写作单元（整章或二级子路线）聚合已验证的全文精读卡。
 */
export function collectUnitCards(members, cards, linked, pool, maxBytes = 120000) {
	const unitPaperIds = new Set();
	for (const member of members) {
		for (const id of linked.get(member.sectionId) ?? []) unitPaperIds.add(id);
		for (const ref of member.citationRefs ?? []) if (ref?.paperId) unitPaperIds.add(ref.paperId);
	}
	const filtered = cards.filter(c => (!pool || pool.has(c.paperId)) && (unitPaperIds.size ? unitPaperIds.has(c.paperId) : true));
	const byPaper = new Map();
	for (const card of filtered) {
		if (!byPaper.has(card.paperId)) byPaper.set(card.paperId, []);
		byPaper.get(card.paperId).push(card);
	}
	const selected = [];
	const allowedKeys = new Set();
	let bytes = 0;
	for (const [, paperCards] of byPaper) {
		for (const c of paperCards.slice(0, 3)) {
			const entry = [c.key, c.paperId, c.title, c.claim || "", c.quote.slice(0, 900), c.conditions || ""];
			const size = Buffer.byteLength(JSON.stringify(entry));
			if (bytes + size > maxBytes) continue;
			bytes += size;
			allowedKeys.add(c.key);
			selected.push(entry);
		}
	}
	return { selected, allowedKeys, paperCount: byPaper.size, hasExplicitLinks: unitPaperIds.size > 0 };
}

export function collectChapterCards(chapter, cards, linked, pool) {
	return collectUnitCards(chapter.members, cards, linked, pool);
}

/**
 * 并行蒸馏各章（或大章内各二级子路线）的结构化证据矩阵（worker 模型角色）。
 */
export async function distillEvidenceMatrix(job, chapters, cards, linked, pool) {
	const results = await Promise.all(chapters.map(async (chapter, index) => {
		const units = splitChapterWritingUnits(chapter);
		const unitResults = await Promise.all(units.map(async unit => {
			const { selected, allowedKeys } = collectUnitCards(unit.members, cards, linked, pool);
			if (!selected.length) {
				return { unitKey: unit.key, label: unit.label, rows: [], allowedKeys: [] };
			}
			const task = "将本单元关联论文的精读证据蒸馏为结构化对比矩阵，供总作者构思与横向比较使用。按论文归并，不得编造未出现的数值或样本量。"
				+ "studyTier 仅可取 in_vitro/animal/ex_vivo_human/in_vivo_human/simulation/review/other；"
				+ "suggestedRole 仅可取 anchor（值得正文精讲的关键研究）、table_only（适合进对比表不单独占段）、cluster_support（适合背景合并引用）。"
				+ "每行 evidenceKeys 必须全部来自输入的证据编号（数字数组）。"
				+ '返回 {"rows":[{"paperId":"论文ID","title":"论文标题","studyTier":"in_vivo_human","sample":"样本量与对象","method":"核心物理量或方法","keyMetrics":"关键定量结果","referenceStandard":"参照标准","limitation":"主要混杂或局限","suggestedRole":"anchor","evidenceKeys":[1]}]}。';
			const data = {
				chapter: unit.label,
				subtopics: unit.members.map(m => m.title),
				evidence: selected
			};
			const distilled = await job(`证据矩阵蒸馏 · ${unit.label}`, task, data, v => {
				if (!Array.isArray(v?.rows) || !v.rows.length) throw new Error("缺少结构化矩阵 rows 数组");
				for (const row of v.rows) {
					if (!present(row?.paperId) || !present(row?.method) || !Array.isArray(row?.evidenceKeys) || !row.evidenceKeys.length) {
						throw new Error("每行必须含 paperId、method 与非空 evidenceKeys");
					}
					for (const k of row.evidenceKeys) {
						if (!allowedKeys.has(Number(k))) throw new Error(`证据编号 E${k} 不在本单元候选池中`);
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
			return { unitKey: unit.key, label: unit.label, rows, allowedKeys: [...allowedKeys] };
		}));

		// 合并大章内所有子路线蒸馏行（保留 unitRows 供 Stage 3 按二级路线独立起草使用）
		const seenPapers = new Set();
		const mergedRows = [];
		const mergedKeys = new Set();
		for (const u of unitResults) {
			for (const k of u.allowedKeys) mergedKeys.add(k);
			for (const r of u.rows) {
				if (seenPapers.has(r.paperId)) continue;
				seenPapers.add(r.paperId);
				mergedRows.push(r);
			}
		}
		return {
			chapterIndex: index + 1,
			title: chapter.root.title,
			rows: mergedRows,
			allowedKeys: [...mergedKeys],
			units: unitResults
		};
	}));
	return results;
}
