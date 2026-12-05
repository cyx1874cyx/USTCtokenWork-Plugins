import JSZip from "jszip";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { posix } from "node:path";

const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: false });
const list = value => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const clean = value => String(value ?? "").replace(/\r/g, "").trim();
const rich = value => (typeof value === "object" && value !== null
	? (value.t !== undefined ? rich(value.t) : value.r !== undefined ? list(value.r).map(r => rich(r.t)).join("") : value["#text"] ?? "")
	: String(value ?? ""));
const col = ref => {
	let n = 0;
	for (const char of String(ref).match(/^[A-Z]+/i)?.[0]?.toUpperCase() || "") n = n * 26 + char.charCodeAt(0) - 64;
	return n - 1;
};
const DATE_FORMAT_IDS = [14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58];
const excelDate = (value, date1904) => {
	const serial = Number(value);
	if (!Number.isFinite(serial)) return value;
	const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
	const date = new Date(epoch + serial * 86400000);
	return Number.isFinite(date.getTime()) ? date.toISOString().replace(/T00:00:00\.000Z$/, "").replace(/\.000Z$/, "") : value;
};

// 仅在有明确“分区标题”特征时才把单格行视为分区（避免吞掉只有名称的合法条目）。
const SECTION_HINT = /^(?:-?\d+\s*[℃°].*|门[上中下]?\d.*|防爆柜|柜[①②③④⑤⑥⑦⑧⑨\d]+|[A-I]|.{0,12}(?:冰箱|冰柜|冷库|柜|架|层|区|室|箱)\s*[\d一二三四五六七八九十A-Za-z-]*)$/;
export const isSectionHeading = value => {
	const text = clean(value);
	return text.length > 0 && text.length <= 24 && SECTION_HINT.test(text);
};

const isNumericLike = value => /^-?\d+(?:\.\d+)?$/.test(value);

/** 在前 15 行选表头：取第一行“至少 2 个文本格且文本格占多数”的行，找不到再退回综合评分。 */
export function pickHeaderRow(rows) {
	const scan = rows.slice(0, 15);
	const textOf = row => row.cells.filter(c => !isNumericLike(c.value) && !c.date);
	for (let i = 0; i < scan.length; i += 1) {
		const text = textOf(scan[i]);
		if (text.length >= 2 && text.length / scan[i].cells.length >= 0.6) return i;
	}
	let best = 0;
	let bestScore = -1;
	for (let i = 0; i < scan.length; i += 1) {
		const score = textOf(scan[i]).length * 3 + scan[i].cells.length - i * 0.1;
		if (scan[i].cells.length >= 2 && score > bestScore) {
			bestScore = score;
			best = i;
		}
	}
	return best;
}

/** 通用 Excel 解析：不依赖固定表头或试剂分类，保留全部工作表与全部列。 */
export async function parseGenericWorkbook(buffer, { id, label, fileName }) {
	const zip = await JSZip.loadAsync(buffer);
	const xml = async path => {
		const file = zip.file(path);
		if (!file) return null;
		const text = await file.async("string");
		if (text.length > 32 * 1024 * 1024) throw new Error("清单工作表过大");
		if (/<!DOCTYPE|<!ENTITY/i.test(text) || XMLValidator.validate(text) !== true) throw new Error("清单 XML 格式无效");
		return parser.parse(text);
	};
	const workbook = (await xml("xl/workbook.xml"))?.workbook;
	if (!workbook) throw new Error("不是有效的 Excel 清单");
	const rels = list((await xml("xl/_rels/workbook.xml.rels"))?.Relationships?.Relationship);
	const targets = new Map(rels.filter(r => r["@_TargetMode"] !== "External")
		.map(r => [r["@_Id"], posix.normalize(r["@_Target"].startsWith("/") ? r["@_Target"].slice(1) : posix.join("xl", r["@_Target"]))]));
	const strings = list((await xml("xl/sharedStrings.xml"))?.sst?.si).map(rich);
	const styles = (await xml("xl/styles.xml"))?.styleSheet || {};
	const customFormats = new Map(list(styles.numFmts?.numFmt).map(f => [Number(f["@_numFmtId"]), f["@_formatCode"] || ""]));
	const dateStyles = new Set(list(styles.cellXfs?.xf).flatMap((xf, index) => {
		const code = Number(xf["@_numFmtId"]);
		const format = (customFormats.get(code) || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
		return DATE_FORMAT_IDS.includes(code) || /[yd]/i.test(format) ? [index] : [];
	}));
	const date1904 = ["1", "true"].includes(workbook.workbookPr?.["@_date1904"]);
	const records = [];
	const sheets = [];
	const warnings = [];
	const columnOrder = [];
	const columnSet = new Set();
	const addCol = name => {
		if (name && !columnSet.has(name)) {
			columnSet.add(name);
			columnOrder.push(name);
		}
	};

	for (const sheet of list(workbook.sheets?.sheet)) {
		const title = sheet["@_name"];
		const path = targets.get(sheet["@_id"]);
		if (!path?.startsWith("xl/")) continue;
		const document = (await xml(path))?.worksheet;
		if (!document) continue;
		const rows = list(document.sheetData?.row).map((row, index) => {
			const cells = [];
			for (const c of list(row.c)) {
				const column = col(c["@_r"]);
				if (column < 0 || column > 512) continue;
				const type = c["@_t"];
				let value = type === "s" ? strings[Number(c.v)] ?? "" : type === "inlineStr" ? rich(c.is) : rich(c.v);
				const date = type === "d" || ((!type || type === "n") && dateStyles.has(Number(c["@_s"])));
				if (date && type !== "d" && value !== "") value = excelDate(value, date1904);
				value = clean(value);
				if (value) cells.push({ column, value, type, date });
			}
			return { row: Number(row["@_r"]) || index + 1, cells };
		}).filter(row => row.cells.length);
		if (!rows.length) {
			warnings.push(`${title}：工作表为空，已跳过`);
			continue;
		}

		const headerAt = pickHeaderRow(rows);
		const headerMap = new Map();
		const seenNames = new Map();
		const missingHeaderColumns = new Set();
		for (const cell of rows[headerAt].cells) {
			const base = cell.value || `第 ${cell.column + 1} 列`;
			const seen = (seenNames.get(base) || 0) + 1;
			seenNames.set(base, seen);
			const headerName = seen > 1 ? `${base} (${seen})` : base;
			if (seen > 1) warnings.push(`${title}：表头「${base}」重复，已重命名为「${headerName}」`);
			headerMap.set(cell.column, headerName);
			addCol(headerName);
		}
		const headerTextCount = rows[headerAt].cells.filter(cell => !isNumericLike(cell.value) && !cell.date).length;
		if (rows[headerAt].cells.length < 2 || headerTextCount === 0) {
			warnings.push(`${title}：第 ${rows[headerAt].row} 行表头字段不足，已按现有单元格推断列名`);
		}
		const casColumns = new Set([...headerMap.entries()]
			.filter(([, name]) => /^CAS(?:号)?$/i.test(name))
			.map(([column]) => column));
		let casDateCells = 0;

		let count = 0;
		let section = "";
		const sampleRows = [];
		for (const row of rows.slice(headerAt + 1)) {
			if (row.cells.length === 1 && isSectionHeading(row.cells[0].value)) {
				section = row.cells[0].value;
				continue;
			}
			const values = {};
			const fields = [];
			for (const cell of row.cells) {
				let headerName = headerMap.get(cell.column);
				if (!headerName) {
					headerName = `第 ${cell.column + 1} 列`;
					headerMap.set(cell.column, headerName);
					addCol(headerName);
					if (!missingHeaderColumns.has(cell.column)) {
						missingHeaderColumns.add(cell.column);
						warnings.push(`${title}：第 ${cell.column + 1} 列缺少表头，已按「${headerName}」处理`);
					}
				}
				if (cell.date && casColumns.has(cell.column)) casDateCells += 1;
				values[headerName] = cell.value;
				fields.push({ label: headerName, value: cell.value, ...(cell.date ? { note: "源表以日期存储" } : {}) });
			}
			if (!fields.length) continue;
			if (section && values["分区"] === undefined) {
				values["分区"] = section;
				fields.push({ label: "分区", value: section });
				addCol("分区");
			}
			const casAsDate = fields.some(field => /^CAS(?:号)?$/i.test(field.label) && /日期/.test(field.note || ""));
			records.push({
				id: `${id}:${title}:${row.row}`,
				sourceId: id,
				sourceLabel: label || fileName,
				fileName,
				sheet: title,
				row: row.row,
				values,
				fields,
				...(casAsDate ? { casAsDate: true } : {})
			});
			if (sampleRows.length < 5) sampleRows.push(values);
			count += 1;
		}
		if (casDateCells > 0) {
			warnings.push(`${title}：CAS 列有 ${casDateCells} 个单元格被 Excel 识别为日期，原始 CAS 文本可能已丢失`);
		}
		if (count === 0) warnings.push(`${title}：表头下没有有效数据行`);
		sheets.push({ name: title, count, columns: [...headerMap.values()], sampleRows });
	}
	if (!records.length) throw new Error("未在 Excel 中找到有效的数据条目");
	return { records, sheets, columns: columnOrder, warnings };
}
