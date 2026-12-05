/**
 * 期刊格式导出数据层（D6）。
 *
 * 峰表只来自两类可信来源：
 *   - 实测：科研助手在 complete/recomplete 时从 Mnova 读取并登记；
 *   - 模拟：本包合成谱完成后按峰模型登记的 simulation 峰表。
 * 不把模拟峰自动写成实测峰，也不从谱图猜测缺失的多重度或积分。
 */

import { journalDataSchema } from "../src/journal/schema.js";
import { defaultFrequency, formatJournal, formatJournalDataset, formatJournalRows, normalizeJournalPeak, normalizeNucleus } from "../src/journal/format.js";

export { formatJournal, formatJournalDataset, formatJournalRows };

const asOptionalNumber = (value) => {
	if (value === undefined || value === null || value === "") return undefined;
	const number = Number(value);
	return Number.isFinite(number) ? number : undefined;
};

const firstFilled = (...values) => values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");

function couplingValues(value) {
	if (value === undefined || value === null || value === "") return [];
	const raw = Array.isArray(value) ? value : [value];
	const values = raw.map((item) => Number(item));
	if (values.some((item) => !Number.isFinite(item))) throw new Error("峰表包含无效 J 值");
	return values.filter((item) => item > 0);
}

function parseIssue(error) {
	const issue = error?.issues?.[0];
	if (!issue) return error?.message || "峰表格式无效";
	const path = issue.path?.length ? `（${issue.path.join(".")}）` : "";
	return `${issue.message}${path}`;
}

/**
 * 归一化科研助手/工具传入的峰表。支持常用别名，但不会补造缺失值。
 * @param {object|Array} input
 * @param {{nucleus?:string,solvent?:string,frequencyMHz?:number,source?:string,now?:string}} fallback
 */
export function normalizeJournalData(input, { nucleus, solvent, frequencyMHz, source = "measured", now = new Date().toISOString() } = {}) {
	const raw = Array.isArray(input) ? { peaks: input } : input;
	if (!raw || typeof raw !== "object") throw new Error("峰表格式无效：需要 peaks 数组");
	if (!Array.isArray(raw.peaks) || !raw.peaks.length) throw new Error("峰表格式无效：至少登记一个峰");
	const peaks = raw.peaks.map((peak, index) => {
		try {
			const normalized = normalizeJournalPeak({
				shiftPpm: peak?.shiftPpm ?? peak?.ppm ?? peak?.shift ?? peak?.delta,
				multiplicity: peak?.multiplicity ?? peak?.splitting,
				jHz: couplingValues(peak?.jHz ?? peak?.j ?? peak?.couplingHz ?? peak?.couplings),
				integral: peak?.integral ?? peak?.area ?? peak?.hydrogens,
				label: peak?.label
			});
			return normalized;
		} catch (error) {
			throw new Error(`第 ${index + 1} 个峰无效：${error.message}`);
		}
	});
	const candidate = {
		nucleus: normalizeNucleus(firstFilled(raw.nucleus, nucleus) ?? "1H"),
		solvent: firstFilled(raw.solvent, raw.deuteratedSolvent, solvent),
		frequencyMHz: asOptionalNumber(firstFilled(raw.frequencyMHz, raw.frequency, frequencyMHz)),
		peaks,
		source: firstFilled(raw.source, source) ?? "measured",
		updatedAt: firstFilled(raw.updatedAt, now)
	};
	const parsed = journalDataSchema.safeParse(candidate);
	if (!parsed.success) throw new Error(`峰表格式无效：${parseIssue(parsed.error)}`);
	return parsed.data;
}

/** 合成谱结果 → simulation 来源峰表；area 是结构等价原子数。 */
export function journalDataFromSimulation(result) {
	const parameters = result?.parameters || {};
	const peaks = (result?.peaks || []).map((peak) => {
		const multiplicity = peak.multiplicity;
		const jHz = multiplicity === "dd"
			? [peak.jHz, peak.extraJHz]
			: multiplicity && multiplicity !== "s" ? [peak.jHz] : [];
		return {
			shiftPpm: peak.ppm,
			multiplicity,
			jHz: jHz.filter((value) => Number.isFinite(value) && value > 0),
			integral: peak.area,
			label: peak.label
		};
	});
	return normalizeJournalData({
		nucleus: parameters.nucleus || "1H",
		solvent: parameters.solvent,
		frequencyMHz: parameters.frequencyMHz ?? defaultFrequency(parameters.nucleus || "1H"),
		peaks
	}, { source: "simulation" });
}

export function journalDataSummary(data) {
	if (!data?.peaks?.length) return null;
	return {
		nucleus: data.nucleus || "1H",
		solvent: data.solvent || "",
		frequencyMHz: data.frequencyMHz ?? defaultFrequency(data.nucleus || "1H"),
		peakCount: data.peaks.length,
		source: data.source || "measured",
		updatedAt: data.updatedAt
	};
}
