/**
 * iBM Lab 文献综述 — 稳定引用锚点 [@paperId]、重编号、覆盖率账本与文稿结构指标（纯函数）。
 *
 * 约定：
 * - 分章正文使用稳定锚点 `[@paperId]` 或簇状引用 `[@p1; @p2; @p3]`（亦兼容逗号分隔）。
 * - 统稿时按全文首次出现顺序确定性替换为全局编号 `[1]`、`[1,2]`、`[12-15]`。
 * - `figure-slot` 围栏块内的 `caption:` 行参与引用提取与替换；其他代码块原样保留。
 */

const INLINE_ANCHOR_RE = /\[(@[A-Za-z0-9_.:-]+(?:\s*[;,，；]\s*@[A-Za-z0-9_.:-]+)*)\]/g;
const SINGLE_AT_RE = /@([A-Za-z0-9_.:-]+)/g;

function splitByFences(markdown) {
	const text = String(markdown ?? "");
	const parts = [];
	const fenceRe = /```([^\n]*)\r?\n([\s\S]*?)```/g;
	let last = 0;
	let match;
	while ((match = fenceRe.exec(text)) !== null) {
		if (match.index > last) parts.push({ kind: "prose", text: text.slice(last, match.index) });
		parts.push({ kind: "fence", lang: match[1].trim(), text: match[0] });
		last = match.index + match[0].length;
	}
	if (last < text.length) parts.push({ kind: "prose", text: text.slice(last) });
	return parts;
}

function extractIdsFromSegment(segment, seen, ordered) {
	INLINE_ANCHOR_RE.lastIndex = 0;
	let match;
	while ((match = INLINE_ANCHOR_RE.exec(segment)) !== null) {
		SINGLE_AT_RE.lastIndex = 0;
		let idMatch;
		while ((idMatch = SINGLE_AT_RE.exec(match[1])) !== null) {
			const id = idMatch[1].trim();
			if (id && !seen.has(id)) {
				seen.add(id);
				ordered.push(id);
			}
		}
	}
}

/** 从 Markdown 正文按首次出现顺序提取 `[@paperId]` 引用集合（去重）。 */
export function extractInlinePaperIds(markdown) {
	const seen = new Set();
	const ordered = [];
	for (const part of splitByFences(markdown)) {
		if (part.kind === "prose") {
			extractIdsFromSegment(part.text, seen, ordered);
		} else if (part.lang === "figure-slot") {
			for (const line of part.text.split(/\r?\n/)) {
				if (/^\s*caption\s*:/i.test(line)) extractIdsFromSegment(line, seen, ordered);
			}
		}
	}
	return ordered;
}

/** 检测正文是否包含 `[@paperId]` 锚点。 */
export function hasInlinePaperAnchors(markdown) {
	return extractInlinePaperIds(markdown).length > 0;
}

/** 检测正文是否已包含数字引用标记 `[1]` / `[1,2]` / `[1-3]`。 */
export function hasInlineNumericCitations(markdown) {
	for (const part of splitByFences(markdown)) {
		if (part.kind !== "prose") continue;
		if (/\[\d+(?:\s*[,，\-–]\s*\d+)*\]/.test(part.text)) return true;
	}
	return false;
}

/** 把数字数组排序去重并折叠连续 3 个及以上为区间：`[1,2,3,5,7,8]` → `"[1-3,5,7,8]"`。 */
export function formatCitationNumbers(numbers) {
	const sorted = [...new Set((numbers ?? []).filter(n => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
	if (sorted.length === 0) return "";
	const ranges = [];
	let start = sorted[0];
	let end = sorted[0];
	for (let i = 1; i < sorted.length; i += 1) {
		if (sorted[i] === end + 1) {
			end = sorted[i];
		} else {
			if (end - start >= 2) ranges.push(`${start}-${end}`);
			else if (end - start === 1) ranges.push(`${start},${end}`);
			else ranges.push(`${start}`);
			start = sorted[i];
			end = sorted[i];
		}
	}
	if (end - start >= 2) ranges.push(`${start}-${end}`);
	else if (end - start === 1) ranges.push(`${start},${end}`);
	else ranges.push(`${start}`);
	return `[${ranges.join(",")}]`;
}

function rewriteSegmentAnchors(segment, paperToGlobalNumber) {
	const result = segment.replace(INLINE_ANCHOR_RE, (full, inner) => {
		const nums = [];
		const unresolved = [];
		SINGLE_AT_RE.lastIndex = 0;
		let idMatch;
		while ((idMatch = SINGLE_AT_RE.exec(inner)) !== null) {
			const id = idMatch[1].trim();
			const num = paperToGlobalNumber.get(id);
			if (Number.isInteger(num) && num > 0) nums.push(num);
			else unresolved.push(`@${id}`);
		}
		if (nums.length === 0) return full;
		const formatted = formatCitationNumbers(nums);
		return unresolved.length > 0 ? `${formatted}[${unresolved.join("; ")}]` : formatted;
	});
	return result.replace(/\[\d+\](?:\[\d+\])+/g, run => [...new Set(run.match(/\[\d+\]/g))].join(""));
}

/**
 * 原地将正文中的 `[@p1; @p2]` 重写为全局编号 `[1,2]` / `[12-15]`。
 * 跳过普通代码块，仅改写正文段落与 `figure-slot` 的 `caption:` 行。
 */
export function rewriteBodyCitations(markdown, { paperToGlobalNumber } = {}) {
	if (!paperToGlobalNumber || typeof paperToGlobalNumber.get !== "function") return String(markdown ?? "");
	return splitByFences(markdown).map(part => {
		if (part.kind === "prose") return rewriteSegmentAnchors(part.text, paperToGlobalNumber);
		if (part.lang === "figure-slot") {
			return part.text.split(/\r?\n/).map(line =>
				/^\s*caption\s*:/i.test(line) ? rewriteSegmentAnchors(line, paperToGlobalNumber) : line
			).join("\n");
		}
		return part.text;
	}).join("");
}

/**
 * 派生单章文献覆盖率与浓缩取舍账本（纯函数）。
 * - poolPaperIds: 本章节关联的全部 included/priority 论文 ID 集合
 * - citationRefs: 本版本实际引用的引用列表（含可选 role: anchor|comparative|cluster_support）
 * - condensationNotes: 未引用文献的浓缩说明 [{ paperId, category, reason, representativePaperId? }]
 */
export function buildCoverageLedger({ poolPaperIds = [], citationRefs = [], condensationNotes = [] } = {}) {
	const poolSet = new Set((poolPaperIds ?? []).map(id => String(id ?? "").trim()).filter(Boolean));
	const roleRank = { cluster_support: 0, comparative: 1, anchor: 2 };
	const bestRoleByPaper = new Map();
	for (const ref of citationRefs ?? []) {
		const id = String(ref?.paperId ?? "").trim();
		if (!id) continue;
		const role = roleRank[ref?.role] !== undefined ? ref.role : "anchor";
		const prev = bestRoleByPaper.get(id);
		if (!prev || roleRank[role] > roleRank[prev]) bestRoleByPaper.set(id, role);
	}
	const citedIds = new Set(bestRoleByPaper.keys());
	const citedByRole = { anchor: 0, comparative: 0, cluster_support: 0 };
	for (const role of bestRoleByPaper.values()) citedByRole[role] += 1;

	const notesByPaper = new Map();
	for (const note of Array.isArray(condensationNotes) ? condensationNotes : []) {
		const id = String(note?.paperId ?? "").trim();
		const category = String(note?.category ?? "other").trim() || "other";
		const reason = String(note?.reason ?? "").trim();
		if (!id || citedIds.has(id)) continue;
		notesByPaper.set(id, {
			paperId: id,
			category,
			reason,
			representativePaperId: note?.representativePaperId ? String(note.representativePaperId).trim() : null
		});
	}

	const poolIds = [...poolSet];
	const citedFromPool = poolIds.filter(id => citedIds.has(id));
	const condensedOutIds = poolIds.filter(id => !citedIds.has(id) && notesByPaper.has(id));
	const unaccountedPaperIds = poolIds.filter(id => !citedIds.has(id) && !notesByPaper.has(id));

	const byCategory = new Map();
	for (const id of condensedOutIds) {
		const note = notesByPaper.get(id);
		let bucket = byCategory.get(note.category);
		if (!bucket) {
			bucket = { category: note.category, count: 0, reason: note.reason, items: [] };
			byCategory.set(note.category, bucket);
		}
		bucket.count += 1;
		if (!bucket.reason && note.reason) bucket.reason = note.reason;
		bucket.items.push(note);
	}

	const poolTotal = poolIds.length;
	const citedTotal = citedFromPool.length;
	return {
		poolTotal,
		citedTotal,
		poolPaperIds: poolIds,
		citedPapers: [...bestRoleByPaper].map(([paperId, role]) => ({ paperId, role })),
		totalCitedIncludingExternal: citedIds.size,
		citedByRole,
		condensedOutCount: condensedOutIds.length,
		unaccountedPaperIds,
		coverageRate: poolTotal > 0 ? Number((citedTotal / poolTotal).toFixed(4)) : 1,
		condensationSummary: [...byCategory.values()]
	};
}

/** 聚合多章覆盖率账本为全篇总账（纯函数）。 */
export function aggregateCoverageLedgers(sectionEntries) {
	let poolTotal = 0;
	let citedTotal = 0;
	let condensedOutCount = 0;
	let unaccountedCount = 0;
	const citedByRole = { anchor: 0, comparative: 0, cluster_support: 0 };
	const sections = (sectionEntries ?? []).map(entry => ({
		sectionId: entry.sectionId, title: entry.title ?? "", ledger: entry.ledger ?? null
	}));
	const identified = [];
	for (const { ledger } of sections) {
		if (!ledger) continue;
		if (Array.isArray(ledger.poolPaperIds) && Array.isArray(ledger.citedPapers)) {
			identified.push(ledger);
			continue;
		}
		// Legacy ledgers stored only totals and cannot be deduplicated.
		poolTotal += ledger.poolTotal ?? 0;
		citedTotal += ledger.citedTotal ?? 0;
		condensedOutCount += ledger.condensedOutCount ?? 0;
		unaccountedCount += ledger.unaccountedPaperIds?.length ?? 0;
		citedByRole.anchor += ledger.citedByRole?.anchor ?? 0;
		citedByRole.comparative += ledger.citedByRole?.comparative ?? 0;
		citedByRole.cluster_support += ledger.citedByRole?.cluster_support ?? 0;
	}
	const combined = buildCoverageLedger({
		poolPaperIds: identified.flatMap(l => l.poolPaperIds),
		citationRefs: identified.flatMap(l => l.citedPapers),
		condensationNotes: identified.flatMap(l => l.condensationSummary.flatMap(group => group.items))
	});
	poolTotal += combined.poolTotal;
	citedTotal += combined.citedTotal;
	condensedOutCount += combined.condensedOutCount;
	unaccountedCount += combined.unaccountedPaperIds.length;
	for (const role of Object.keys(citedByRole)) citedByRole[role] += combined.citedByRole[role];
	return {
		poolTotal,
		citedTotal,
		citedByRole,
		condensedOutCount,
		unaccountedCount,
		coverageRate: poolTotal > 0 ? Number((citedTotal / poolTotal).toFixed(4)) : 1,
		sections
	};
}

/**
 * 统计章节正文结构指标（纯函数，用于反 Proposal 化诊断）：
 * 字数（CJK 逐字 + 拉丁按词）、子标题数、平均每小节字数、列表行占比。
 */
export function extractBodyMetrics(markdown) {
	const cleaned = splitByFences(markdown).filter(p => p.kind === "prose").map(p => p.text).join("\n");
	const lines = cleaned.split(/\r?\n/);
	let headingCount = 0;
	let listLineCount = 0;
	let nonEmptyLineCount = 0;
	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed) continue;
		nonEmptyLineCount += 1;
		if (/^#{1,6}\s+/.test(trimmed)) headingCount += 1;
		else if (/^(?:[-*+]|\d+[.)])\s+/.test(trimmed)) listLineCount += 1;
	}
	const plain = cleaned
		.replace(/\[[^\]]*\]/g, " ")
		.replace(/[#>*_~|`]/g, " ");
	const cjk = (plain.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) ?? []).length;
	const latin = (plain.replace(/[\u3400-\u4dbf\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
	const wordCount = cjk + latin;
	const subsectionCount = Math.max(1, headingCount);
	return {
		wordCount,
		headingCount,
		avgWordsPerSubsection: Math.round(wordCount / subsectionCount),
		listRatio: nonEmptyLineCount > 0 ? Number((listLineCount / nonEmptyLineCount).toFixed(3)) : 0
	};
}

// Older writers numbered references within a section, in order of first mention.
// Never interpret a local number as a global bibliography index.
export function migrateLocalNumbers(text, refs) {
	const pattern = /\[(\d+(?:\s*[,，\-–]\s*\d+)*)\](?!\()/g;
	const parts = splitByFences(text);
	const seen = new Set();
	const expand = group => group.split(/[,，]/).flatMap(piece => {
		const [from,to=from] = piece.split(/[-–]/).map(Number);
		if (from<1 || !Number.isSafeInteger(to) || to<from || to-from>1000) throw Error("章节引文范围无效");
		return Array.from({length:to-from+1},(_,i)=>i+from);
	});
	for (const part of parts) if (part.kind==="prose")
		for (const match of part.text.matchAll(pattern)) for (const n of expand(match[1])) seen.add(n);
	if (!seen.size) return text;
	const ids = [...new Set(refs.map(r=>r.paperId).filter(Boolean))];
	const map = new Map();
	for (const ref of refs) if (Number.isInteger(ref.number)) {
		if (map.has(ref.number) && map.get(ref.number)!==ref.paperId) throw Error("同一章节引文编号指向多篇论文");
		map.set(ref.number,ref.paperId);
	}
	if (!map.size && ids.length===seen.size && !hasInlinePaperAnchors(text))
		[...seen].forEach((n,i)=>map.set(n,ids[i]));
	if ([...seen].some(n=>!map.get(n))) throw Error("旧稿编号与文献无法一一对应，请先核对或用证据重新统稿");
	return parts.map(part=>part.kind!=="prose" ? part.text : part.text.replace(pattern,(_,group)=>
		"["+expand(group).map(n=>"@"+map.get(n)).join("; ")+"]")).join("");
}
