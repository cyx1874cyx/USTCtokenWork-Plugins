/**
 * iBM Lab 文献综述 v2 — 核心文献保护、定向回查补证与主编信息损失审计（P0-2 / P0-3 / P0-4）。
 *
 * 设计原则：
 * - P0-2 核心文献保护：写前检查蓝图 anchorPaperIds 在证据池中的全文证据覆盖，缺失时尝试对本地已解析全文补读；
 * - P0-3 盲审后自动定向补证：最多 1 轮、最多 8 篇指定 paperId，由 worker 回读本地已解析全文回答具体问题，
 *   不触发全网重检；原文未报告时诚实标记 unreported，绝不编造；
 * - P0-4 主编信息损失审计：只对蓝图显式指定的 anchor 核心文献做缺失告警，绝不限制主编对次要文献和重复报数做减法。
 */

import { readFile } from "node:fs/promises";

const markerRe = /\[E(\d+)\]/g;
const extractKeys = text => [...String(text ?? "").matchAll(markerRe)].map(m => Number(m[1]));
const present = value => typeof value === "string" && Boolean(value.trim());

/**
 * 尝试读取某篇论文的本地已解析全文 Markdown 及补充材料（只读磁盘已有产物，不触发网络请求）。
 * 优先使用系统标准字段 material.mdPath + material.siMdPath。
 */
export async function readLocalPaperText(paper) {
	if (!paper || typeof paper !== "object") return "";
	const material = paper.material ?? {};
	const primaryPaths = [
		material.mdPath,
		material.textPath,
		material.fulltextPath,
		material.parsedPath,
		material.markdownPath,
		paper.mdPath,
		paper.fulltextPath,
		paper.textPath
	].filter(p => typeof p === "string" && p.trim());

	let mainText = "";
	for (const filePath of primaryPaths) {
		try {
			const raw = await readFile(filePath, "utf8");
			if (raw && raw.trim().length >= 80) {
				mainText = raw.trim();
				break;
			}
		} catch {
			// 文件不存在或不可读时继续尝试下一个候选路径
		}
	}
	if (!mainText && present(material.fulltext)) mainText = material.fulltext.trim();
	if (!mainText && present(material.text)) mainText = material.text.trim();

	let siText = "";
	const siPath = typeof material.siMdPath === "string" && material.siMdPath.trim() ? material.siMdPath.trim() : null;
	if (siPath) {
		try {
			const rawSi = await readFile(siPath, "utf8");
			if (rawSi && rawSi.trim().length >= 40) siText = rawSi.trim();
		} catch {
			// SI 不可读时静默忽略
		}
	}

	if (mainText && siText) return `${mainText}\n\n--- Supplementary Information ---\n\n${siText}`;
	if (mainText) return mainText;
	if (siText) return siText;
	if (present(paper.abstract)) return paper.abstract.trim();
	return "";
}

const FIG_CAPTION_RE = /(?:^|\n)[ \t]*(?:\*{0,2})(?:Figure|Fig\.?)\s*(\d+[A-Za-z]?)(?:\*{0,2})[ \t]*[:.\-—–][ \t]*([^\n]{12,260})/gi;

/**
 * 收集可供总作者蓝图规划 adapted_original 引用原图拼图的候选原图清单：
 * 1) 优先复用已有已校验的 adapted_original 图槽中的面板（sourcePaperId + sourceFigure）；
 * 2) 从本地已解析的论文全文 Markdown (material.mdPath) 抽取真实存在的 Figure 图注。
 */
export async function collectCandidateFigures({ raw, inputs = [], pool = null, maxCandidates = 24 }) {
	const candidates = [];
	const seen = new Set();
	const papers = raw?.papers ?? {};
	const add = (sourcePaperId, sourceFigure, caption) => {
		const pid = String(sourcePaperId ?? "").trim();
		const fig = String(sourceFigure ?? "").trim();
		const cap = String(caption ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
		if (!pid || !fig || !cap) return;
		if (pool && !pool.has(pid)) return;
		const key = `${pid}::${fig.toLowerCase()}`;
		if (seen.has(key) || candidates.length >= maxCandidates) return;
		seen.add(key);
		candidates.push({
			sourcePaperId: pid,
			paperTitle: String(papers[pid]?.title ?? "").slice(0, 90),
			sourceFigure: fig,
			caption: cap
		});
	};

	// 来源 1：已有分节稿或历史修订里的 adapted_original 面板
	const slotSources = [
		...(inputs ?? []).flatMap(r => r.figureSlots ?? []),
		...Object.values(raw?.revisions ?? {}).filter(r => r?.sectionId).flatMap(r => r.figureSlots ?? [])
	];
	for (const slot of slotSources) {
		if (slot?.kind !== "adapted_original") continue;
		for (const panel of slot.panels ?? []) {
			add(panel.sourcePaperId, panel.sourceFigure, panel.content || slot.title || slot.caption);
		}
	}

	// 来源 2：从本地 mdPath 全文抽取真实 Figure 1..N 图注
	if (candidates.length < maxCandidates) {
		const mdPapers = Object.values(papers)
			.filter(p => p?.id && (!pool || pool.has(p.id)) && typeof p.material?.mdPath === "string" && p.material.mdPath.trim())
			.slice(0, 40);
		for (const paper of mdPapers) {
			if (candidates.length >= maxCandidates) break;
			try {
				const text = await readFile(paper.material.mdPath, "utf8");
				let addedForPaper = 0;
				FIG_CAPTION_RE.lastIndex = 0;
				for (const m of text.matchAll(FIG_CAPTION_RE)) {
					add(paper.id, `Figure ${m[1]}`, m[2]);
					addedForPaper++;
					if (addedForPaper >= 2 || candidates.length >= maxCandidates) break;
				}
			} catch {
				// 忽略无法读取的文件
			}
		}
	}

	return candidates;
}

/**
 * 针对强模型提出的定向查证请求（最多 maxPapers 篇），调度普通模型（worker）回查本地原文并生成补充证据卡。
 *
 * @param {object} params
 * @param {object} params.raw - review-store 原始数据
 * @param {Array<{paperId: string, question: string, key?: string}>} params.requests - 定向查证请求
 * @param {Array<object>} params.cards - 现有证据卡数组（会原地追加新卡，分配连续 E编号）
 * @param {Function} params.job - 模型调用器
 * @param {Set<string>} [params.pool] - 合法文献池 paperId 集合
 * @param {number} [params.maxPapers=8] - 单轮最多回查篇数硬上限
 */
export async function supplementTargetedEvidence({ raw, requests = [], cards = [], job, pool = null, maxPapers = 8 }) {
	const cleanReqs = [];
	const seen = new Set();
	for (const req of requests ?? []) {
		const paperId = String(req?.paperId ?? "").trim();
		const question = String(req?.question ?? "").trim();
		if (!paperId || !question) continue;
		if (pool && !pool.has(paperId)) continue;
		const dedupKey = `${paperId}::${question.slice(0, 60)}`;
		if (seen.has(dedupKey)) continue;
		seen.add(dedupKey);
		cleanReqs.push({ paperId, question, sectionKey: req.key ? String(req.key) : null });
		if (cleanReqs.length >= maxPapers) break;
	}
	if (!cleanReqs.length) return { addedCards: [], notes: [] };

	const addedCards = [];
	const notes = [];
	let nextKey = cards.reduce((max, c) => Math.max(max, Number(c.key) || 0), 0) + 1;

	const results = await Promise.all(cleanReqs.map(async req => {
		const paper = raw?.papers?.[req.paperId];
		if (!paper) return { req, status: "missing_paper", items: [] };
		const existingForPaper = cards.filter(c => c.paperId === req.paperId);
		const localText = await readLocalPaperText(paper);
		const fallbackQuotes = existingForPaper.map(c => c.quote).filter(Boolean).join("\n\n");
		const sourceText = (localText || fallbackQuotes).slice(0, 48000);
		if (!sourceText) return { req, status: "no_local_fulltext", items: [] };

		const task = "你是文献核查助手。请严格基于下面提供的单篇论文原文，回答指定核查问题。"
			+ "只摘录原文明确记载的实验参数、样本分组、测量条件、定量指标或验证方式；若原文未报告，必须将 found 设为 false 并说明原文未报告，严禁推测或编造。"
			+ '返回 {"found":true,"items":[{"claim":"简洁客观的事实结论","quote":"原文直接依据摘录（不超过400字）","conditions":"实验对象/样本量/条件"}],"note":"若未报告请说明"}。';
		const data = {
			paperId: req.paperId,
			title: paper.title ?? "",
			question: req.question,
			sourceText
		};
		try {
			const res = await job(`定向回查原文 · ${String(paper.title ?? req.paperId).slice(0, 28)}`, task, data, v => {
				if (!v || typeof v !== "object" || typeof v.found !== "boolean") throw new Error("缺少 found 布尔字段");
				if (v.found && (!Array.isArray(v.items) || !v.items.length)) throw new Error("found 为 true 时必须返回 items");
			}, { role: "worker" });
			if (!res.found) {
				return { req, status: "unreported", note: String(res.note ?? "原文未报告该细节"), items: [] };
			}
			const validItems = (res.items ?? [])
				.filter(it => present(it?.quote))
				.slice(0, 2);
			return { req, status: validItems.length ? "found" : "unreported", note: String(res.note ?? ""), items: validItems };
		} catch (err) {
			return { req, status: "error", note: String(err?.message ?? "回查失败").slice(0, 100), items: [] };
		}
	}));

	for (const r of results) {
		const paper = raw?.papers?.[r.req.paperId];
		if (r.status === "found") {
			const persistedEvId = cards.find(c => c.paperId === r.req.paperId && c.evidenceId)?.evidenceId ?? null;
			for (const it of r.items) {
				const keyNum = nextKey++;
				const evId = persistedEvId ?? `ev-supp-${r.req.paperId}-${keyNum}`;
				if (!persistedEvId && raw?.evidence && typeof raw.evidence === "object" && !raw.evidence[evId]) {
					raw.evidence[evId] = {
						id: evId,
						paperId: r.req.paperId,
						sourceLevel: "fulltext",
						claim: String(it.claim ?? "").trim(),
						sourceExcerpt: String(it.quote ?? "").trim(),
						conditions: String(it.conditions ?? "").trim(),
						deprecated: false,
						needsReview: false
					};
				}
				const card = {
					key: keyNum,
					evidenceId: evId,
					paperId: r.req.paperId,
					title: paper?.title ?? "",
					claim: String(it.claim ?? "").trim(),
					quote: String(it.quote ?? "").trim(),
					conditions: String(it.conditions ?? "").trim(),
					locator: { source: "targeted_supplement" },
					supplementForSection: r.req.sectionKey
				};
				cards.push(card);
				addedCards.push(card);
			}
		} else {
			notes.push(`${r.req.sectionKey ?? r.req.paperId} · 核查「${r.req.question.slice(0, 40)}」：${r.note || r.status}`);
		}
	}

	return { addedCards, notes };
}

/**
 * 主编信息损失审计（P0-4 纯函数）：
 * 仅检查蓝图显式指定的 anchorPaperIds（核心里程碑文献）是否在 Stage 4 宏观编辑后被整体误删，
 * 绝不限制主编删减次要文献或跨章重复报数。
 */
export function auditAnchorLoss({ blueprint, draftedByKey, editedRows, cards }) {
	const paperIdByKey = new Map(cards.map(c => [Number(c.key), c.paperId]));
	const keysByPaperId = new Map();
	const titleByPaperId = new Map();
	for (const c of cards) {
		if (!keysByPaperId.has(c.paperId)) keysByPaperId.set(c.paperId, []);
		keysByPaperId.get(c.paperId).push(Number(c.key));
		if (c.title && !titleByPaperId.has(c.paperId)) titleByPaperId.set(c.paperId, c.title);
	}

	const citedInDraft = new Set();
	for (const text of draftedByKey.values()) {
		for (const k of extractKeys(text)) {
			const pid = paperIdByKey.get(k);
			if (pid) citedInDraft.add(pid);
		}
	}
	const citedAfterMacro = new Set();
	for (const row of editedRows) {
		for (const k of extractKeys(row.content)) {
			const pid = paperIdByKey.get(k);
			if (pid) citedAfterMacro.add(pid);
		}
	}

	const lostAnchors = [];
	const missingBeforeMacro = [];
	const seen = new Set();
	for (const ch of blueprint?.chapters ?? []) {
		for (const rawPid of ch.anchorPaperIds ?? []) {
			const pid = String(rawPid ?? "").trim();
			if (!pid || seen.has(pid)) continue;
			seen.add(pid);
			const evKeys = keysByPaperId.get(pid) ?? [];
			if (!evKeys.length) continue;
			if (!citedAfterMacro.has(pid)) {
				const entry = {
					paperId: pid,
					title: titleByPaperId.get(pid) ?? pid,
					chapterIndex: ch.chapterIndex,
					chapterTitle: ch.title,
					evidenceKeys: evKeys.slice(0, 4),
					wasCitedInDraft: citedInDraft.has(pid)
				};
				if (entry.wasCitedInDraft) lostAnchors.push(entry);
				else missingBeforeMacro.push(entry);
			}
		}
	}

	return {
		lostAnchors,
		missingBeforeMacro,
		citedBeforeCount: citedInDraft.size,
		citedAfterCount: citedAfterMacro.size
	};
}
