/**
 * iBM Lab 文献综述 — 结构化图表占位解析、全局编号与伴随报告生成（纯函数，无依赖）。
 *
 * 语法：在章节 Markdown 中使用标准围栏块：
 *   ```figure-slot
 *   id: fig-sec2-mechanism
 *   kind: adapted_original   # adapted_original | original_schematic
 *   title: 代表性催化机理与原位表征对比
 *   layout: 2x2 多子图拼图 (a)-(d)
 *   panels:
 *     - label: (a)
 *       sourcePaperId: paper-xxx
 *       sourceFigure: Fig. 2a
 *       content: 球差电镜图与配位环境
 *   designNotes: 统一色阶与标尺
 *   caption: Figure X. ... 改编自 [@paper-xxx] Fig. 2a。
 *   ```
 *
 * 本模块不依赖宿主、存储或网络，便于单测、导出渲染与前端预览复用。
 */

export const FIGURE_SLOT_KINDS = Object.freeze(["adapted_original", "original_schematic"]);

const FENCE_RE = /```figure-slot[ \t]*\r?\n([\s\S]*?)```/g;
const TABLE_HEADER_RE = /^\s*\|.*\|\s*\r?\n\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/gm;

function stripComment(value) {
	let inQuote = false;
	let quoteChar = "";
	for (let i = 0; i < value.length; i += 1) {
		const ch = value[i];
		if (inQuote) {
			if (ch === quoteChar && value[i - 1] !== "\\") inQuote = false;
			continue;
		}
		if (ch === '"' || ch === "'") { inQuote = true; quoteChar = ch; continue; }
		if (ch === "#" && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trim();
	}
	return value.trim();
}

function unquote(value) {
	const text = stripComment(String(value ?? ""));
	if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
		return text.slice(1, -1).trim();
	}
	return text;
}

/** 轻量 YAML-subset 解析器（只处理 figure-slot 所需标量、panels 对象数组与简单字符串数组）。 */
export function parseFigureSlotBody(body) {
	const lines = String(body ?? "").replace(/\r\n?/g, "\n").split("\n");
	const result = { panels: [], elements: [] };
	let activeListKey = null;
	let activeItem = null;

	const flushItem = () => {
		if (!activeItem) return;
		if (activeListKey === "panels") result.panels.push(activeItem);
		activeItem = null;
	};

	for (const rawLine of lines) {
		if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
		const indent = rawLine.length - rawLine.trimStart().length;
		const trimmed = rawLine.trim();

		if (trimmed.startsWith("- ")) {
			const content = trimmed.slice(2).trim();
			if (activeListKey === "panels") {
				flushItem();
				const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(content);
				if (kv) {
					activeItem = { [kv[1]]: unquote(kv[2]) };
				} else {
					activeItem = { content: unquote(content) };
				}
				continue;
			}
			if (activeListKey === "elements") {
				result.elements.push(unquote(content));
				continue;
			}
			if (activeListKey === "sourcePaperIds") {
				if (!Array.isArray(result.sourcePaperIds)) result.sourcePaperIds = [];
				result.sourcePaperIds.push(unquote(content));
				continue;
			}
		}

		if (indent > 0 && activeListKey === "panels" && activeItem) {
			const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(trimmed);
			if (kv) {
				activeItem[kv[1]] = unquote(kv[2]);
				continue;
			}
		}

		flushItem();
		activeListKey = null;
		const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(trimmed);
		if (!kv) continue;
		const key = kv[1];
		const rawValue = kv[2];
		if (!rawValue.trim() && (key === "panels" || key === "elements" || key === "sourcePaperIds")) {
			activeListKey = key;
			continue;
		}
		if (key === "sourcePaperIds" && rawValue.trim().startsWith("[") && rawValue.trim().endsWith("]")) {
			result.sourcePaperIds = rawValue.trim().slice(1, -1).split(/[,;]/).map(unquote).filter(Boolean);
			continue;
		}
		if (key === "elements" && rawValue.trim().startsWith("[") && rawValue.trim().endsWith("]")) {
			result.elements = rawValue.trim().slice(1, -1).split(/[,;]/).map(unquote).filter(Boolean);
			continue;
		}
		result[key] = unquote(rawValue);
	}
	flushItem();
	return result;
}

/** 序列化规范化的 figure-slot 围栏块。 */
export function serializeFigureSlotBlock(slot) {
	const lines = ["```figure-slot"];
	if (slot.id) lines.push(`id: ${slot.id}`);
	if (slot.number) lines.push(`number: ${slot.number}`);
	lines.push(`kind: ${slot.kind || "original_schematic"}`);
	lines.push(`title: ${slot.title || ""}`);
	if (slot.layout) lines.push(`layout: ${slot.layout}`);
	if (Array.isArray(slot.panels) && slot.panels.length > 0) {
		lines.push("panels:");
		for (const panel of slot.panels) {
			lines.push(`  - label: ${panel.label || ""}`);
			if (panel.sourcePaperId) lines.push(`    sourcePaperId: ${panel.sourcePaperId}`);
			if (panel.sourceFigure) lines.push(`    sourceFigure: ${panel.sourceFigure}`);
			if (panel.content) lines.push(`    content: ${panel.content}`);
		}
	}
	if (Array.isArray(slot.elements) && slot.elements.length > 0) {
		lines.push("elements:");
		for (const el of slot.elements) lines.push(`  - ${el}`);
	}
	if (Array.isArray(slot.sourcePaperIds) && slot.sourcePaperIds.length > 0) {
		lines.push("sourcePaperIds:");
		for (const id of slot.sourcePaperIds) lines.push(`  - ${id}`);
	}
	if (slot.designNotes) lines.push(`designNotes: ${slot.designNotes}`);
	lines.push(`caption: ${slot.caption || ""}`);
	lines.push("```");
	return lines.join("\n");
}

/** 从 Markdown 剥离合法的 figure-slot 围栏块，避免占位语校验误杀。 */
export function stripFigureSlotBlocks(markdown) {
	return String(markdown ?? "").replace(FENCE_RE, "");
}

/**
 * 提取并校验章节中的 figure-slot 块。
 * 返回 { slots, errors }；若传入 validPaperIdSet，校验 adapted_original 的 sourcePaperId 合法性。
 */
export function extractFigureSlots(markdown, { sectionId = null, validPaperIds = null } = {}) {
	const slots = [];
	const errors = [];
	const seenIds = new Set();
	const text = String(markdown ?? "");
	FENCE_RE.lastIndex = 0;
	let match;
	let index = 0;
	while ((match = FENCE_RE.exec(text)) !== null) {
		index += 1;
		const parsed = parseFigureSlotBody(match[1]);
		const slotId = String(parsed.id || `fig-${sectionId || "sec"}-${index}`).trim();
		const kind = String(parsed.kind || "").trim();
		const title = String(parsed.title || "").trim();
		const caption = String(parsed.caption || "").trim();
		const layout = String(parsed.layout || "").trim();
		const designNotes = String(parsed.designNotes || "").trim();
		const panels = (Array.isArray(parsed.panels) ? parsed.panels : [])
			.filter(panel => panel && typeof panel === "object")
			.map((panel, pIdx) => ({
				label: String(panel.label || `(${String.fromCharCode(97 + pIdx)})`).trim(),
				sourcePaperId: String(panel.sourcePaperId || "").trim() || null,
				sourceFigure: String(panel.sourceFigure || "").trim() || null,
				content: String(panel.content || "").trim()
			}));
		const elements = (Array.isArray(parsed.elements) ? parsed.elements : []).map(item => String(item).trim()).filter(Boolean);
		const sourcePaperIds = [...new Set([
			...(Array.isArray(parsed.sourcePaperIds) ? parsed.sourcePaperIds : []),
			...panels.map(p => p.sourcePaperId).filter(Boolean)
		].map(id => String(id).trim()).filter(Boolean))];

		if (seenIds.has(slotId)) {
			errors.push({ slotId, code: "DUPLICATE_ID", message: `图占位 id '${slotId}' 重复` });
		}
		seenIds.add(slotId);
		if (!FIGURE_SLOT_KINDS.includes(kind)) {
			errors.push({ slotId, code: "INVALID_KIND", message: `图占位 '${slotId}' 的 kind 必须为 ${FIGURE_SLOT_KINDS.join(" 或 ")}` });
		}
		if (!title) {
			errors.push({ slotId, code: "MISSING_TITLE", message: `图占位 '${slotId}' 缺少 title` });
		}
		if (!caption) {
			errors.push({ slotId, code: "MISSING_CAPTION", message: `图占位 '${slotId}' 缺少 caption` });
		}
		if (kind === "adapted_original") {
			if (panels.length === 0) {
				errors.push({ slotId, code: "MISSING_PANELS", message: `原文复用图 '${slotId}' 必须至少声明一个 panel` });
			}
			for (const panel of panels) {
				if (!panel.sourcePaperId) {
					errors.push({ slotId, code: "MISSING_SOURCE_PAPER", message: `原文复用图 '${slotId}' 子图 ${panel.label} 缺少 sourcePaperId` });
				} else if (validPaperIds && !validPaperIds.has(panel.sourcePaperId)) {
					errors.push({ slotId, code: "UNKNOWN_SOURCE_PAPER", message: `原文复用图 '${slotId}' 子图 ${panel.label} 引用了池外论文 '${panel.sourcePaperId}'` });
				}
			}
		} else if (kind === "original_schematic") {
			if (!designNotes && elements.length === 0 && panels.length === 0) {
				errors.push({ slotId, code: "MISSING_DESIGN", message: `原创图 '${slotId}' 必须提供 designNotes、elements 或 panels 说明绘制构想` });
			}
			if (validPaperIds) {
				for (const pid of sourcePaperIds) {
					if (!validPaperIds.has(pid)) {
						errors.push({ slotId, code: "UNKNOWN_SOURCE_PAPER", message: `原创图 '${slotId}' 引用了池外支撑论文 '${pid}'` });
					}
				}
			}
		}

		slots.push({
			id: slotId,
			sectionId,
			kind: FIGURE_SLOT_KINDS.includes(kind) ? kind : "original_schematic",
			title,
			layout,
			panels,
			elements,
			sourcePaperIds,
			designNotes,
			caption,
			rawBlock: match[0]
		});
	}
	return { slots, errors };
}

/** 统计 Markdown 文本中的表格数量（GFM 表头 + 分隔行）。 */
export function countMarkdownTables(markdown) {
	const cleaned = stripFigureSlotBlocks(markdown);
	const matches = cleaned.match(TABLE_HEADER_RE);
	return matches ? matches.length : 0;
}

/**
 * 全局重编号全篇 Figure 与 Table（纯函数）：
 * 按给定章节顺序扫描各章正文中的 figure-slot 块与 Markdown 表格，分配 Figure 1..K、Table 1..M，
 * 并替换正文中 `Figure {id}` / `Fig. {id}` 及图注开头的 `Figure X.` 占位。
 */
export function renumberFiguresAndTables(sections) {
	let figCounter = 0;
	let tableCounter = 0;
	const figNumberById = new Map();
	const allSlots = [];
	const localNumbers = new Map();
	const reserved = new Set((sections ?? []).flatMap(s =>
		extractFigureSlots(String(s.content ?? s.text ?? "")).slots.map(slot => slot.id)));

	// 第一遍：按章节顺序分配全局图号
	for (const section of sections ?? []) {
		const text = String(section.content ?? section.text ?? "");
		const { slots } = extractFigureSlots(text, { sectionId: section.sectionId ?? null });
		for (const slot of slots) {
			figCounter += 1;
			let id = slot.id;
			if (!localNumbers.has(section)) localNumbers.set(section, new Map());
			const local = localNumbers.get(section);
			if (local.has(id)) throw new Error("同节插图标识重复，无法定位引用："+id);
			local.set(id, figCounter);
			let suffix = 2;
			while (figNumberById.has(id)) {
				do { id = slot.id+"-"+suffix++; } while (reserved.has(id));
			}
			figNumberById.set(id, figCounter);
			const numbered = { ...slot, id, number: figCounter, label: `Figure ${figCounter}` };
			numbered.caption = numbered.caption.replace(/^(?:Figure|Fig\.?)\s*(?:X|\{[^}]+\}|__\w+__|\d+)\s*([.:：]?)/i, `Figure ${figCounter}$1`);
			if (!/^Figure\s+\d+/i.test(numbered.caption)) {
				numbered.caption = `Figure ${figCounter}. ${numbered.caption}`;
			}
			allSlots.push(numbered);
		}
		tableCounter += countMarkdownTables(text);
	}

	// 第二遍：就地替换 figure-slot 块与正文中的 Figure {id} / Fig. {id} 锚点
	const updatedSections = (sections ?? []).map(section => {
		let text = String(section.content ?? section.text ?? "");
		let sectionSlotIdx = 0;
		const sectionSlots = allSlots.filter(s => (s.sectionId ?? null) === (section.sectionId ?? null));
		text = text.replace(FENCE_RE, () => {
			const numbered = sectionSlots[sectionSlotIdx];
			sectionSlotIdx += 1;
			return numbered ? serializeFigureSlotBlock(numbered) : "";
		});
		for (const [id, num] of new Map([...figNumberById, ...(localNumbers.get(section) ?? [])])) {
			const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			text = text.replace(new RegExp(`\\b(Figure|Fig\\.?)\\s*\\{${escaped}\\}`, "gi"), `$1 ${num}`);
			text = text.replace(new RegExp(`\\b(Figure|Fig\\.?)\\s+${escaped}\\b`, "gi"), `$1 ${num}`);
		}
		return { ...section, content: text, text };
	});

	return {
		sections: updatedSections,
		figureSlots: allSlots.map(({ rawBlock, ...rest }) => rest),
		figureCount: figCounter,
		tableCount: tableCounter
	};
}

/**
 * 构建独立伴随文件《插图素材筹备清单》（纯函数）：
 * 拆分「原文图复用清单」与「原创图绘制清单」，附论文 DOI / 标题 / bundleId。
 */
export function buildFigureProductionList(figureSlots, papersById = {}, numberByPaperId = new Map()) {
	const adapted = [];
	const original = [];
	for (const slot of figureSlots ?? []) {
		if (slot.kind === "adapted_original") {
			adapted.push({
				id: slot.id,
				number: slot.number ?? null,
				label: slot.label ?? (slot.number ? `Figure ${slot.number}` : slot.id),
				sectionId: slot.sectionId ?? null,
				title: slot.title,
				layout: slot.layout ?? "",
				designNotes: slot.designNotes ?? "",
				caption: slot.caption,
				panels: (slot.panels ?? []).map(panel => {
					const paper = papersById?.[panel.sourcePaperId] ?? null;
					return {
						label: panel.label,
						sourcePaperId: panel.sourcePaperId,
						citationNumber: numberByPaperId?.get?.(panel.sourcePaperId) ?? null,
						sourceFigure: panel.sourceFigure ?? "",
						content: panel.content ?? "",
						title: paper?.title ?? "",
						year: paper?.year ?? null,
						journal: paper?.journal ?? "",
						doi: paper?.doi ?? "",
						bundleId: paper?.bundleId ?? paper?.material?.bundleId ?? null
					};
				})
			});
		} else {
			original.push({
				id: slot.id,
				number: slot.number ?? null,
				label: slot.label ?? (slot.number ? `Figure ${slot.number}` : slot.id),
				sectionId: slot.sectionId ?? null,
				title: slot.title,
				layout: slot.layout ?? "",
				elements: slot.elements ?? [],
				designNotes: slot.designNotes ?? "",
				caption: slot.caption,
				supportingPapers: (slot.sourcePaperIds ?? []).map(paperId => {
					const paper = papersById?.[paperId] ?? null;
					return {
						paperId,
						citationNumber: numberByPaperId?.get?.(paperId) ?? null,
						title: paper?.title ?? "",
						year: paper?.year ?? null,
						doi: paper?.doi ?? ""
					};
				})
			});
		}
	}
	return { adapted, original, totalCount: adapted.length + original.length };
}

/** 渲染《全篇插图与素材筹备清单》Markdown（伴随导出文件 figure-production-list.md）。 */
export function renderFigureProductionMarkdown(productionList, reviewTitle = "") {
	const lines = [
		`# 插图与素材筹备清单${reviewTitle ? ` · ${reviewTitle}` : ""}`,
		"",
		`共规划 **${productionList?.totalCount ?? 0}** 张图：原文图复用/拼图 **${productionList?.adapted?.length ?? 0}** 张，原创图设想 **${productionList?.original?.length ?? 0}** 张。`,
		""
	];
	if ((productionList?.adapted ?? []).length > 0) {
		lines.push("## 一、原文图复用与拼图清单", "");
		for (const fig of productionList.adapted) {
			lines.push(`### ${fig.label}：${fig.title}`, "");
			if (fig.layout) lines.push(`- **建议版式**：${fig.layout}`);
			if (fig.designNotes) lines.push(`- **制作说明**：${fig.designNotes}`);
			lines.push(`- **拟定图注**：${fig.caption}`, "");
			lines.push("| 子图 | 引用 | 来源论文 | 原图号 | 年份/期刊 | DOI | 展示内容 |", "| --- | --- | --- | --- | --- | --- | --- |");
			for (const p of fig.panels ?? []) {
				const ref = p.citationNumber ? `[${p.citationNumber}]` : (p.sourcePaperId ?? "-");
				const meta = [p.year, p.journal].filter(Boolean).join(" / ") || "-";
				lines.push(`| ${p.label} | ${ref} | ${String(p.title || p.sourcePaperId || "-").replace(/\|/g, "\\|")} | ${p.sourceFigure || "-"} | ${meta} | ${p.doi || "-"} | ${String(p.content || "-").replace(/\|/g, "\\|")} |`);
			}
			lines.push("");
		}
	}
	if ((productionList?.original ?? []).length > 0) {
		lines.push("## 二、原创综述图绘制清单", "");
		for (const fig of productionList.original) {
			lines.push(`### ${fig.label}：${fig.title}`, "");
			if (fig.layout) lines.push(`- **建议版式**：${fig.layout}`);
			if ((fig.elements ?? []).length > 0) lines.push(`- **核心构图元素**：${fig.elements.join("；")}`);
			if (fig.designNotes) lines.push(`- **绘制要点**：${fig.designNotes}`);
			if ((fig.supportingPapers ?? []).length > 0) {
				const refs = fig.supportingPapers.map(p => `${p.citationNumber ? `[${p.citationNumber}] ` : ""}${p.title || p.paperId}`).join("；");
				lines.push(`- **数据/机理支撑文献**：${refs}`);
			}
			lines.push(`- **拟定图注**：${fig.caption}`, "");
		}
	}
	if (!(productionList?.totalCount)) {
		lines.push("（当前全文尚未规划任何 figure-slot 图占位。）", "");
	}
	return `${lines.join("\n").trimEnd()}\n`;
}

/** 渲染《文献覆盖与浓缩取舍说明》Markdown（伴随导出文件 coverage-ledger.md）。 */
export function renderCoverageLedgerMarkdown(coverageSummary, reviewTitle = "") {
	const lines = [
		`# 文献覆盖与浓缩取舍说明${reviewTitle ? ` · ${reviewTitle}` : ""}`,
		"",
		`- 池内纳入/优先文献总数：**${coverageSummary?.poolTotal ?? 0}** 篇`,
		`- 实际引用文献数：**${coverageSummary?.citedTotal ?? 0}** 篇（覆盖率 **${Math.round((coverageSummary?.coverageRate ?? 0) * 100)}%**）`,
		`- 角色分布：精讲 \`anchor\` ${coverageSummary?.citedByRole?.anchor ?? 0} · 对比 \`comparative\` ${coverageSummary?.citedByRole?.comparative ?? 0} · 簇引 \`cluster_support\` ${coverageSummary?.citedByRole?.cluster_support ?? 0}`,
		`- 已说明浓缩/舍弃文献：**${coverageSummary?.condensedOutCount ?? 0}** 篇`,
		`- 未说明去向文献：**${coverageSummary?.unaccountedCount ?? 0}** 篇`,
		""
	];
	for (const sec of coverageSummary?.sections ?? []) {
		lines.push(`## ${sec.title || sec.sectionId}`, "");
		const l = sec.ledger;
		if (!l) {
			lines.push("（本章节暂无覆盖率账本。）", "");
			continue;
		}
		lines.push(`- 池内 ${l.poolTotal} 篇 · 引用 ${l.citedTotal} 篇（${Math.round((l.coverageRate ?? 0) * 100)}%）· 浓缩舍弃 ${l.condensedOutCount} 篇 · 未说明 ${l.unaccountedPaperIds?.length ?? 0} 篇`, "");
		if ((l.condensationSummary ?? []).length > 0) {
			lines.push("| 浓缩类别 | 数量 | 浓缩依据 |", "| --- | --- | --- |");
			for (const row of l.condensationSummary) {
				lines.push(`| ${row.category} | ${row.count} | ${String(row.reason || "-").replace(/\|/g, "\\|")} |`);
			}
			lines.push("");
		}
		if ((l.unaccountedPaperIds ?? []).length > 0) {
			lines.push(`> 待补充说明的未引用文献：${l.unaccountedPaperIds.join("、")}`, "");
		}
	}
	return `${lines.join("\n").trimEnd()}\n`;
}
