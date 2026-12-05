/**
 * 期刊格式核磁文本（D6）。
 *
 * 纯函数、无宿主依赖：服务端校验/测试与客户端预览、复制共用同一套格式化规则。
 * 只格式化已登记的峰表，不推断、不补造峰位、多重度、J 值或积分。
 */

export const JOURNAL_NUCLEI = Object.freeze(["1H", "13C"]);
export const DEFAULT_FREQUENCY_MHZ = Object.freeze({ "1H": 400, "13C": 101 });

const SOLVENT_LABELS = Object.freeze({
	"CDCl3": "CDCl₃",
	"CDCl₃": "CDCl₃",
	"CD3OD": "CD₃OD",
	"CD₃OD": "CD₃OD",
	"CD3CN": "CD₃CN",
	"CD₃CN": "CD₃CN",
	"DMSO-d6": "DMSO-d₆",
	"DMSO-d₆": "DMSO-d₆",
	"D2O": "D₂O",
	"D₂O": "D₂O",
	"Acetone-d6": "Acetone-d₆",
	"Acetone-d₆": "Acetone-d₆",
	"C6D6": "C₆D₆",
	"C₆D₆": "C₆D₆"
});

const MULTIPLICITY_ALIASES = Object.freeze({
	singlet: "s",
	doublet: "d",
	triplet: "t",
	quartet: "q",
	quintet: "quint",
	sextet: "sext",
	septet: "sept",
	multiplet: "m",
	"broad singlet": "br s",
	"broad doublet": "br d",
	"broad triplet": "br t",
	brs: "br s",
	brd: "br d",
	brt: "br t"
});

function finite(value, label) {
	const number = Number(value);
	if (!Number.isFinite(number)) throw new Error(`${label}不是有效数字`);
	return number;
}

/** 统一为 1H / 13C；未知谱核直接拒绝，避免输出错误标题。 */
export function normalizeNucleus(nucleus, fallback = "1H") {
	const value = String(nucleus ?? fallback).trim();
	if (value === "1H" || value === "¹H" || /^h1$/i.test(value)) return "1H";
	if (value === "13C" || value === "¹³C" || /^c13$/i.test(value)) return "13C";
	throw new Error(`仅支持 1H 和 13C 的期刊格式导出（当前 ${value || "空"}）`);
}

export function nucleusLabel(nucleus) {
	return normalizeNucleus(nucleus) === "13C" ? "¹³C" : "¹H";
}

export function defaultFrequency(nucleus) {
	return DEFAULT_FREQUENCY_MHZ[normalizeNucleus(nucleus)];
}

const SOLVENT_LOOKUP = new Map(
	Object.entries(SOLVENT_LABELS).map(([key, label]) => [key.toLowerCase().replace(/\s+/g, " "), label])
);

/** 常见氘代溶剂转标准下标写法；未知溶剂原样保留，不猜测氘代程度。 */
export function formatSolvent(solvent) {
	const value = String(solvent ?? "").trim().replace(/\s+/g, " ");
	if (!value) return "";
	// Varian procpar / Mnova 常返回 cdcl3、dmso-d6 之类小写值，格式化不能依赖登记大小写。
	return SOLVENT_LOOKUP.get(value.toLowerCase().replace(/\s+/g, " ")) || value;
}

export function normalizeMultiplicity(value) {
	if (value === undefined || value === null) return "";
	const key = String(value).trim().toLowerCase().replace(/\s+/g, " ");
	if (!key) return "";
	return MULTIPLICITY_ALIASES[key] || key;
}

function formatShift(value, nucleus) {
	const ppm = finite(value, "化学位移");
	return nucleus === "13C" ? ppm.toFixed(1) : ppm.toFixed(2);
}

function formatFrequency(value, nucleus) {
	const mhz = finite(value, "谱仪频率");
	if (mhz <= 0 || mhz > 2000) throw new Error("谱仪频率必须在 0–2000 MHz 之间");
	// 期刊正文写标称频率：实测 400.0892201 MHz / 100.6 MHz 应输出 400 / 101。
	// 13C 统一取整数；1H 只吸收仪器校准带来的近距离小数，保留用户显式输入的 400.5。
	if (nucleus === "13C") return String(Math.round(mhz));
	const rounded = Math.round(mhz);
	if (Math.abs(mhz - rounded) < 0.25) return String(rounded);
	return Number.isInteger(mhz) ? String(mhz) : mhz.toFixed(1).replace(/0$/, "");
}

function formatIntegral(value, unit = "H") {
	const integral = finite(value, "积分");
	if (integral <= 0) throw new Error("积分必须大于 0");
	const text = Number.isInteger(integral) ? String(integral) : String(Math.round(integral * 10) / 10);
	return `${text}${unit}`;
}

function couplingValues(source) {
	if (source === undefined || source === null || source === "") return [];
	const raw = Array.isArray(source) ? source : [source];
	const values = raw
		.map((value) => finite(value, "耦合常数"))
		.filter((value) => value > 0);
	if (values.length > 4) throw new Error("单个峰最多支持 4 个 J 值");
	return values;
}

/**
 * 把外部峰表统一为格式化输入。兼容 shiftPpm/ppm、jHz/couplingHz、integral/area。
 * 这里只做形状归一化；数据真实性由登记入口负责。
 */
export function normalizeJournalPeak(peak) {
	if (!peak || typeof peak !== "object") throw new Error("峰表条目格式无效");
	const shiftPpm = finite(peak.shiftPpm ?? peak.ppm ?? peak.shift ?? peak.delta, "化学位移");
	const multiplicity = normalizeMultiplicity(peak.multiplicity ?? peak.splitting);
	const jHz = couplingValues(peak.jHz ?? peak.j ?? peak.couplingHz ?? peak.couplings);
	const rawIntegral = peak.integral ?? peak.area ?? peak.hydrogens;
	const integral = rawIntegral === undefined || rawIntegral === null || rawIntegral === "" ? undefined : finite(rawIntegral, "积分");
	if (integral !== undefined && integral <= 0) throw new Error("积分必须大于 0");
	const label = String(peak.label ?? "").trim();
	return {
		shiftPpm,
		...(multiplicity ? { multiplicity } : {}),
		jHz,
		...(integral === undefined ? {} : { integral }),
		...(label ? { label } : {})
	};
}

export function sortJournalPeaks(peaks, order = "desc") {
	if (order !== "asc" && order !== "desc") throw new Error("排序只能是 asc 或 desc");
	return [...peaks]
		.map((peak, index) => ({ peak, index }))
		.sort((a, b) => {
			const delta = order === "desc" ? b.peak.shiftPpm - a.peak.shiftPpm : a.peak.shiftPpm - b.peak.shiftPpm;
			return delta || a.index - b.index;
		})
		.map((entry) => entry.peak);
}

function peakText(peak, nucleus, include13CDetails) {
	const shift = formatShift(peak.shiftPpm, nucleus);
	const details = [];
	// 13C 去耦谱默认只列位移；只有显式要求时才展示多重度/J/积分。
	const withDetails = nucleus === "1H" || include13CDetails;
	if (withDetails && peak.multiplicity) details.push(peak.multiplicity);
	if (withDetails && peak.multiplicity && peak.multiplicity !== "s" && peak.jHz.length) {
		details.push(`J = ${peak.jHz.map((value) => value.toFixed(1)).join(", ")} Hz`);
	}
	if (nucleus === "1H" && peak.integral !== undefined) details.push(formatIntegral(peak.integral, "H"));
	else if (nucleus === "13C" && include13CDetails && peak.integral !== undefined) details.push(formatIntegral(peak.integral, "C"));
	return details.length ? `${shift} (${details.join(", ")})` : shift;
}

/**
 * 单条数据集文本：
 *   ¹H NMR (400 MHz, CDCl₃) δ 3.65 (q, J = 7.0 Hz, 2H), 1.23 (t, J = 7.0 Hz, 3H).
 */
export function formatJournal({ nucleus = "1H", solvent, frequencyMHz, peaks, order = "desc", include13CDetails = false } = {}) {
	const normalizedNucleus = normalizeNucleus(nucleus);
	if (!Array.isArray(peaks) || !peaks.length) throw new Error("缺少可导出的峰表");
	const normalizedPeaks = sortJournalPeaks(peaks.map(normalizeJournalPeak), order);
	const frequency = frequencyMHz === undefined || frequencyMHz === null || frequencyMHz === ""
		? defaultFrequency(normalizedNucleus)
		: frequencyMHz;
	const solventText = formatSolvent(solvent);
	const header = `${nucleusLabel(normalizedNucleus)} NMR (${formatFrequency(frequency, normalizedNucleus)} MHz${solventText ? `, ${solventText}` : ""}) δ `;
	const body = normalizedPeaks.map((peak) => peakText(peak, normalizedNucleus, include13CDetails)).join(", ");
	return `${header}${body}.`;
}

/**
 * 整个数据集：每条记录一行，各自保留自己的谱核/溶剂/频率。
 * entries 中缺峰表的记录应由调用方过滤，不能输出空标题。
 */
export function formatJournalDataset(entries, { order = "desc", include13CDetails = false } = {}) {
	if (!Array.isArray(entries) || !entries.length) throw new Error("没有可导出的核磁峰表");
	const lines = entries.map((entry) => formatJournal({ ...entry, order, include13CDetails }));
	return lines.join("\n");
}

/** 客户端预览用：返回行数与每条记录，便于显示“跳过了 N 条无峰表记录”。 */
export function formatJournalRows(entries, options = {}) {
	const lines = entries.map((entry) => formatJournal({ ...entry, ...options }));
	return { lines, text: lines.join("\n") };
}
