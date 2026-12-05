import {
	defaultFrequency,
	formatJournal,
	formatJournalDataset,
	normalizeNucleus
} from "../../../src/journal/format.js";

/** 任务行里可导出的峰表；历史行或未登记 journalData 时返回 null。 */
export function journalDataOf(row) {
	const data = row?.journalData;
	if (!data || !Array.isArray(data.peaks) || !data.peaks.length) return null;
	try {
		const nucleus = normalizeNucleus(data.nucleus || row.nucleus || "1H");
		return {
			...data,
			nucleus,
			solvent: String(data.solvent || row.deuteratedSolvent || "").trim(),
			frequencyMHz: Number.isFinite(Number(data.frequencyMHz)) ? Number(data.frequencyMHz) : defaultFrequency(nucleus)
		};
	} catch {
		return null;
	}
}

export function journalRows(rows) {
	return (rows || []).filter((row) => journalDataOf(row));
}

export function journalMissingRows(rows) {
	return (rows || []).filter((row) => !journalDataOf(row));
}

export function hasSimulationJournal(rows) {
	return (rows || []).some((row) => journalDataOf(row)?.source === "simulation");
}

export function journalConfigFor(rows) {
	const data = (rows || []).map(journalDataOf).filter(Boolean);
	const nuclei = [...new Set(data.map((entry) => entry.nucleus))];
	const frequencies = {};
	for (const nucleus of nuclei) {
		// 同一谱核存在不同登记频率时留空，让每条记录保留自己的频率；
		// 只有频率一致时才预填，避免把第一条的频率误施加给整个数据集。
		const values = [...new Set(data.filter((entry) => entry.nucleus === nucleus).map((entry) => entry.frequencyMHz).filter((value) => Number.isFinite(value)))];
		frequencies[nucleus] = values.length === 1 ? values[0] : "";
	}
	const solvents = [...new Set(data.map((entry) => entry.solvent).filter(Boolean))];
	return {
		nuclei,
		frequencies,
		solvent: solvents.length === 1 ? solvents[0] : ""
	};
}

function frequencyValue(value, fallback) {
	if (value === undefined || value === null || value === "") return fallback;
	const number = Number(value);
	if (!Number.isFinite(number)) throw new Error("谱仪频率不是有效数字");
	return number;
}

/**
 * 选中条目的复制文本。solvent/frequencyMHz 为空时使用该条目登记值。
 */
export function journalTextFor(row, { solvent = "", frequencyMHz = "", order = "desc", include13CDetails = false } = {}) {
	const data = journalDataOf(row);
	if (!data) throw new Error("该条目尚未登记可导出的峰表");
	return formatJournal({
		nucleus: data.nucleus,
		solvent: String(solvent || "").trim() || data.solvent,
		frequencyMHz: frequencyValue(frequencyMHz, data.frequencyMHz),
		peaks: data.peaks,
		order,
		include13CDetails
	});
}

/**
 * 整个数据集文本。frequencies 以谱核为键（{ "1H": 400, "13C": 101 }）。
 */
export function journalDatasetText(rows, { solvent = "", frequencies = {}, order = "desc", include13CDetails = false } = {}) {
	const entries = journalRows(rows).map((row) => {
		const data = journalDataOf(row);
		return {
			nucleus: data.nucleus,
			solvent: String(solvent || "").trim() || data.solvent,
			frequencyMHz: frequencyValue(frequencies?.[data.nucleus], data.frequencyMHz),
			peaks: data.peaks
		};
	});
	if (!entries.length) throw new Error("当前数据集没有已登记峰表的核磁条目");
	return {
		text: formatJournalDataset(entries, { order, include13CDetails }),
		count: entries.length,
		missing: journalMissingRows(rows).length,
		hasSimulation: hasSimulationJournal(rows)
	};
}

/** 预览数据：不抛错，返回错误文本给对话框展示。 */
export function journalPreview({ mode, rows, row, solvent, frequencyMHz, frequencies, order, include13CDetails = false }) {
	try {
		if (mode === "dataset") {
			const result = journalDatasetText(rows, { solvent, frequencies, order, include13CDetails });
			return { text: result.text, count: result.count, missing: result.missing, hasSimulation: result.hasSimulation };
		}
		return { text: journalTextFor(row, { solvent, frequencyMHz, order, include13CDetails }), count: 1, missing: 0, hasSimulation: journalDataOf(row)?.source === "simulation" };
	} catch (error) {
		return { text: "", count: 0, missing: 0, error: error.message };
	}
}

/**
 * 异常峰位/归属追问入口：
 * - 必须已有条目会话（open-only）；
 * - 有 onSubmitTask 时可按条目身份自动发送；
 * - 只有 onOpenConversation 时仅能打开并复制问题，记为 A5 待对齐。
 */
export function assistantGate(row, { onSubmitTask, onOpenConversation } = {}) {
	const sessionId = row?.sessionId || row?.conversationSessionId;
	if (!sessionId) return { enabled: false, sessionId: "", mode: "none", reason: "该条目尚未绑定科研助手对话；完成一次分析后可追问" };
	if (typeof onSubmitTask === "function") return { enabled: true, sessionId, mode: "submit", reason: "" };
	if (typeof onOpenConversation === "function") return { enabled: true, sessionId, mode: "open", reason: "" };
	return { enabled: false, sessionId, mode: "none", reason: "当前项目面板未提供会话发送能力（A5 待对齐）" };
}

export function assistantPrompt({ projectId, row, journalText = "", question = "" }) {
	const title = row?.compound?.name || row?.title || row?.id || "核磁条目";
	const lines = [
		"请分析这个核磁条目的异常峰位或归属问题。",
		`课题：${projectId || "未提供"}`,
		`条目：${title}（taskId=${row?.id || "未提供"}）`,
		`谱核：${row?.nucleus || "1H"}；氘代溶剂：${row?.deuteratedSolvent || "未登记"}`
	];
	if (journalText.trim()) lines.push("", "当前期刊格式文本：", journalText.trim());
	lines.push("", "我的疑问：", question.trim() || "请检查峰位、多重度、J 值与积分是否存在异常归属。");
	lines.push("", "请结合结构、实测谱和已有产物说明可能的归属错误、杂峰、溶剂峰或积分问题，并给出可核实依据；在我明确要求前不要修改条目产物。");
	return lines.join("\n");
}

/** 浏览器复制：优先 Clipboard API，失败时回退到隐藏 textarea。 */
export async function copyText(text, { navigatorObject = globalThis.navigator, documentObject = globalThis.document } = {}) {
	if (!text) throw new Error("没有可复制的内容");
	if (navigatorObject?.clipboard?.writeText) {
		await navigatorObject.clipboard.writeText(text);
		return true;
	}
	if (!documentObject?.createElement || !documentObject?.body) throw new Error("当前环境不支持复制，请手动选择文本");
	const area = documentObject.createElement("textarea");
	area.value = text;
	area.setAttribute("readonly", "");
	area.style.position = "fixed";
	area.style.opacity = "0";
	documentObject.body.appendChild(area);
	area.select();
	const copied = documentObject.execCommand?.("copy") === true;
	documentObject.body.removeChild(area);
	if (!copied) throw new Error("复制失败，请手动选择文本");
	return true;
}
