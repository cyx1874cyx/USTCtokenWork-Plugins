/**
 * iBM Lab 文献综述 — 纸张预览的纯 markdown 解析（无 SDK/DOM 依赖，可单测）。
 * 块解析 + 引用编号展开 + 标题自动编号；渲染层（review-paper.js）消费这些投影。
 */

/** 展开引用标记内部编号：逗号/全角逗号分隔 + 连字符区间 → 升序去重整数数组。 */
export function expandCitationNumbers(inner) {
	const numbers = new Set();
	for (const part of String(inner ?? "").split(/[,，]/)) {
		const range = part.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
		if (range) {
			const from = Number(range[1]);
			const to = Number(range[2]);
			for (let value = Math.min(from, to); value <= Math.max(from, to); value += 1) numbers.add(value);
		} else if (/^\d+$/.test(part.trim())) numbers.add(Number(part.trim()));
	}
	return [...numbers].sort((a, b) => a - b);
}

function joinParagraphLines(lines) {
	let text = "";
	for (const line of lines) {
		if (!text) { text = line; continue; }
		const prev = text[text.length - 1];
		const next = line[0];
		const cjk = ch => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/.test(ch ?? "");
		text += prev === "\n" || (cjk(prev) && cjk(next)) ? "" : " ";
		text += line;
	}
	return text;
}

function parseTableRow(line) {
	const trimmed = String(line ?? "").trim().replace(/^\|/, "").replace(/\|$/, "");
	return trimmed.split("|").map(cell => cell.trim());
}

function isTableSeparator(line) {
	const cells = parseTableRow(line);
	return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
}

function parseFigureSlotMeta(raw) {
	const slot = { id: "", kind: "original_schematic", title: "", caption: "", sourcePaperId: "", sourceFigure: "", copyrightNote: "", designNotes: "", aspect: "", panels: [], elements: [] };
	let listKey = null;
	for (const rawLine of String(raw ?? "").replace(/\r\n?/g, "\n").split("\n")) {
		const trimmed = rawLine.trim();
		if (!trimmed) continue;
		const item = trimmed.match(/^-\s+(.*)$/);
		if (item && listKey) {
			slot[listKey].push(item[1].trim());
			continue;
		}
		const kv = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(.*)$/);
		if (!kv) continue;
		const key = kv[1];
		const value = kv[2].trim();
		if (key === "panels" || key === "elements") {
			listKey = key;
			if (value && value !== "[]") slot[key].push(value);
		} else {
			listKey = null;
			if (key in slot) slot[key] = value;
		}
	}
	return slot;
}

/** 轻量 markdown 块解析：heading/paragraph/list/quote/code/table/figure-slot/hr。内联语法在渲染层处理。 */
export function parsePaperBlocks(md) {
	const lines = String(md ?? "").replace(/\r\n?/g, "\n").split("\n");
	const blocks = [];
	let paragraph = [];
	let list = null;
	let quote = [];
	const flushParagraph = () => { if (paragraph.length) { blocks.push({ type: "paragraph", text: joinParagraphLines(paragraph) }); paragraph = []; } };
	const flushList = () => { if (list) { blocks.push(list); list = null; } };
	const flushQuote = () => { if (quote.length) { blocks.push({ type: "quote", text: joinParagraphLines(quote) }); quote = []; } };
	const flushAll = () => { flushParagraph(); flushList(); flushQuote(); };
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const fence = line.match(/^\s*```(.*)$/);
		if (fence) {
			flushAll();
			const lang = fence[1].trim();
			const code = [];
			index += 1;
			while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) { code.push(lines[index]); index += 1; }
			const text = code.join("\n");
			if (lang === "figure-slot") blocks.push({ type: "figure-slot", text, slot: parseFigureSlotMeta(text) });
			else blocks.push({ type: "code", text, lang });
			continue;
		}
		if (/^\s*$/.test(line)) { flushAll(); continue; }
		const heading = line.match(/^(#{1,6})\s+(.*)$/);
		if (heading) { flushAll(); blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() }); continue; }
		if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushAll(); blocks.push({ type: "hr" }); continue; }
		if (line.includes("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
			flushAll();
			const header = parseTableRow(line);
			index += 2;
			const rows = [];
			while (index < lines.length && lines[index].includes("|") && !/^\s*$/.test(lines[index])) {
				rows.push(parseTableRow(lines[index]));
				index += 1;
			}
			index -= 1;
			blocks.push({ type: "table", header, rows });
			continue;
		}
		const quoteLine = line.match(/^\s*>\s?(.*)$/);
		if (quoteLine) { flushParagraph(); flushList(); quote.push(quoteLine[1]); continue; }
		const listItem = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/);
		if (listItem) {
			flushParagraph(); flushQuote();
			const ordered = Boolean(listItem[2]);
			if (!list || list.ordered !== ordered) { flushList(); list = { type: "list", ordered, items: [] }; }
			list.items.push(listItem[3]);
			continue;
		}
		flushList(); flushQuote();
		paragraph.push(line.trim() + (/  $/.test(line) ? "\n" : ""));
	}
	flushAll();
	return blocks;
}

/** 去掉标题里的手工编号前缀（"1 " / "1.1 " / "1.1.2、"），避免与自动编号重复。 */
export function stripHeadingNumber(text) {
	return String(text ?? "").replace(/^\s*\d+(?:\.\d+)*(?:[.、]\s*|\s+)/, "").trim();
}

/** 为标题块计算章节内编号：#/## → N.M，### → N.M.K，更深层不编号。 */
export function numberHeadings(blocks, chapterNum) {
	let sub = 0;
	let subSub = 0;
	return blocks.map(block => {
		if (block.type !== "heading") return { block, label: null };
		const text = stripHeadingNumber(block.text);
		if (block.level <= 2) { sub += 1; subSub = 0; return { block: { ...block, text }, label: `${chapterNum}.${sub}` }; }
		if (block.level === 3) { subSub += 1; return { block: { ...block, text }, label: `${chapterNum}.${sub || 1}.${subSub}` }; }
		return { block: { ...block, text }, label: null };
	});
}