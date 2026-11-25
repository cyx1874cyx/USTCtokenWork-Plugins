/**
 * Shared RIS tokenization (dependency-free leaf).
 *
 * Two tolerance contracts coexist by design and must stay distinct:
 *  - strict: library import (organization.js) validates TY/ER framing and throws
 *    with line numbers; values are kept untrimmed.
 *  - lenient: search-task import (search-tasks.js) splits on TY blocks, tolerates
 *    orphan fields / missing ER, and trims values.
 * Both return raw tag→values field maps; each consumer keeps its own projection.
 * Keeping this module import-free preserves search-tasks' intentional
 * independence from the literature search-engine service.
 */

/** Strict line-machine: validates framing, throws on malformed input. */
export function tokenizeRisStrict(text) {
	const records = []; let row, lastTag;
	for (const [index, line] of String(text).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).entries()) {
		if (!line.trim()) continue;
		const tag = line.match(/^([A-Z0-9]{2})[ \t]+-[ \t]?(.*)$/);
		if (tag) {
			const [, name, value] = tag;
			if (name === 'TY') { if (row) throw Error(`RIS 第 ${index + 1} 行：上一条记录缺少 ER`); row = { TY: [value] }; lastTag = 'TY'; }
			else if (name === 'ER') { if (!row) throw Error(`RIS 第 ${index + 1} 行：ER 前缺少 TY`); records.push(row); row = null; lastTag = null; }
			else { if (!row) throw Error(`RIS 第 ${index + 1} 行：字段不在 TY/ER 记录中`); (row[name] ??= []).push(value); lastTag = name; }
		} else if (row && lastTag && (/^[ \t]/.test(line) || ['AB', 'N2', 'TI', 'T1', 'CT'].includes(lastTag))) { row[lastTag][row[lastTag].length - 1] += ' ' + line.trim(); }
		else throw Error(`RIS 第 ${index + 1} 行格式无效`);
	}
	if (row) throw Error('RIS 最后一条记录缺少 ER');
	if (!records.length) throw Error('未找到 RIS 文献记录（需要 TY / ER 标签）');
	if (records.length > 3000) throw Error('单次最多导入 3000 条 RIS 文献');
	return records;
}

/** Lenient block-split: one field map per TY-anchored block, no validation. */
export function tokenizeRisLenient(text) {
	return String(text || "").replace(/\r\n/g, "\n").split(/\n(?=TY  -)/i).map((block) => {
		const fields = {};
		let current = "";
		for (const line of block.split("\n")) {
			const match = line.match(/^([A-Z0-9]{2})  - ?(.*)$/);
			if (match) { current = match[1]; fields[current] = fields[current] || []; fields[current].push(match[2].trim()); }
			else if (current && line.trim()) fields[current][fields[current].length - 1] += " " + line.trim();
		}
		return fields;
	});
}