import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import {
	assistantGate,
	assistantPrompt,
	copyText,
	hasSimulationJournal,
	journalConfigFor,
	journalPreview
} from "./state.js";

function FrequencyField({ nucleus, value, onChange, disabled, placeholder }) {
	const label = nucleus === "13C" ? "¹³C 频率（MHz）" : "¹H 频率（MHz）";
	return h("label", { className: "ib-field" },
		h("span", null, label),
		h("input", {
			type: "number",
			min: 1,
			max: 2000,
			step: nucleus === "13C" ? 1 : 1,
			value,
			placeholder,
			disabled,
			onChange: (event) => onChange(nucleus, event.target.value)
		}));
}

/**
 * 期刊格式对话框：只展示已登记峰表的格式化结果，可调整溶剂/频率/排序后复制。
 * 不把模拟峰表伪装成实测；模拟来源会显式提示。
 */
export function NmrJournalDialog({ mode = "entry", row, rows = [], onClose, notify }) {
	const scopedRows = mode === "dataset" ? rows : [row];
	const config = journalConfigFor(scopedRows);
	const [solvent, setSolvent] = useState(config.solvent || "");
	const [frequencies, setFrequencies] = useState(() => ({ ...config.frequencies }));
	const [order, setOrder] = useState("desc");
	const [details13C, setDetails13C] = useState(false);
	const [copied, setCopied] = useState("");
	const [error, setError] = useState("");
	const frequenciesForPreview = mode === "dataset" ? frequencies : { [row?.journalData?.nucleus || row?.nucleus || "1H"]: frequencies[row?.journalData?.nucleus || row?.nucleus || "1H"] };
	const preview = journalPreview({
		mode,
		rows,
		row,
		solvent,
		frequencyMHz: frequenciesForPreview[row?.journalData?.nucleus || row?.nucleus || "1H"],
		frequencies,
		order,
		include13CDetails: details13C
	});
	const simulation = mode === "dataset" ? hasSimulationJournal(rows) : row?.journalData?.source === "simulation";
	const copy = async () => {
		setCopied("");
		setError("");
		try {
			await copyText(preview.text);
			setCopied("已复制到剪贴板");
			notify?.("期刊格式文本已复制");
		} catch (reason) {
			setError(reason.message);
		}
	};
	return h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (event) => { if (event.target === event.currentTarget) onClose(); } },
		h("section", { className: "ib-nmr-form ib-nmr-journal-dialog", role: "dialog", "aria-modal": true, "aria-label": "期刊格式核磁文本", "data-ibm-nmr-journal": true },
			h("header", { className: "ib-nmr-journal-head" },
				h("div", null,
					h("h3", null, "期刊格式核磁文本"),
					h("p", { className: "ib-muted" }, mode === "dataset" ? `整个数据集 · ${preview.count} 条已登记峰表` : "当前条目")),
				h("button", { className: "ib-act", type: "button", onClick: onClose }, "关闭")),
			simulation ? h("p", { className: "ib-nmr-journal-warning", role: "note" }, "包含模拟谱峰表（source=simulation）。模拟数据不能作为实测数据引用，请核对后再使用。") : null,
			preview.missing ? h("p", { className: "ib-muted" }, `有 ${preview.missing} 条记录未登记峰表，已跳过。`) : null,
			h("div", { className: "ib-nmr-journal-config" },
				h("label", { className: "ib-field" },
					h("span", null, "溶剂"),
					h("input", {
						value: solvent,
						placeholder: mode === "dataset" ? "留空则使用各条登记溶剂" : "留空则使用条目登记溶剂",
						onChange: (event) => setSolvent(event.target.value)
					})),
				...config.nuclei.map((nucleus) => h(FrequencyField, {
					key: nucleus,
					nucleus,
					value: frequencies[nucleus] ?? "",
					placeholder: mode === "dataset" && frequencies[nucleus] === "" ? "留空则逐条使用登记频率" : undefined,
					disabled: false,
					onChange: (key, value) => setFrequencies((old) => ({ ...old, [key]: value }))
				})),
				h("label", { className: "ib-field" },
					h("span", null, "位移排序"),
					h("select", { value: order, onChange: (event) => setOrder(event.target.value) },
						h("option", { value: "desc" }, "由高到低（常规）"),
						h("option", { value: "asc" }, "由低到高"))),
				config.nuclei.includes("13C")
					? h("label", { className: "ib-field ib-nmr-journal-check" },
						h("span", null, "13C 细节"),
						h("span", null,
							h("input", { type: "checkbox", checked: details13C, onChange: (event) => setDetails13C(event.target.checked) }),
							" 输出多重度/J/积分（默认只列位移）"))
					: null),
			preview.error ? h("div", { className: "ib-error", role: "alert" }, preview.error) : null,
			h("label", { className: "ib-field ib-nmr-journal-preview" },
				h("span", null, "预览（可直接手动选择）"),
				h("textarea", {
					readOnly: true,
					rows: mode === "dataset" ? 10 : 6,
					value: preview.text,
					"aria-label": "期刊格式文本预览"
				})),
			error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
			copied ? h("p", { className: "ib-muted", role: "status" }, copied) : null,
			h("div", { className: "ib-form-foot" },
				h("span", { className: "ib-muted" }, "仅格式化已登记峰表；缺失的多重度、J 值或积分不会被推断。"),
				h("button", { className: "ib-act", type: "button", disabled: !preview.text, onClick: () => void copy() }, "复制到剪贴板"))));
}

/**
 * 异常峰位/归属追问：
 * - open-only：没有条目会话时按钮/对话框不可发送；
 * - 有 onSubmitTask 时按 {taskId, attempt} 发到条目会话并自动提交；
 * - 只有 onOpenConversation 时打开会话并复制问题，明确记录 A5 待对齐。
 */
export function NmrAssistantDialog({ projectId, row, onSubmitTask, onOpenConversation, onClose, notify }) {
	const gate = assistantGate(row, { onSubmitTask, onOpenConversation });
	const preview = journalPreview({ mode: "entry", row, order: "desc" });
	const [question, setQuestion] = useState("请检查这些峰的归属是否合理，是否存在异常峰位、杂峰或积分偏差。");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const send = async () => {
		if (!gate.enabled) {
			setError(gate.reason);
			return;
		}
		setBusy(true);
		setError("");
		const prompt = assistantPrompt({ projectId, row, journalText: preview.text, question });
		try {
			if (gate.mode === "submit") {
				await onSubmitTask(prompt, { taskId: row.id, attempt: row.attempt });
				notify?.("异常峰位问题已发送到条目对话");
			} else {
				await onOpenConversation(gate.sessionId);
				await copyText(prompt);
				notify?.("已打开条目对话并复制问题；当前入口不支持自动发送（A5 待对齐）");
			}
			onClose();
		} catch (reason) {
			setError(reason.message);
		} finally {
			setBusy(false);
		}
	};
	return h("div", { className: "ib-overlay ib-nmr-modal-backdrop ib-md3", onClick: (event) => { if (event.target === event.currentTarget) onClose(); } },
		h("section", { className: "ib-nmr-form ib-nmr-assistant-dialog", role: "dialog", "aria-modal": true, "aria-label": "异常峰位与归属追问", "data-ibm-nmr-journal": true },
			h("header", { className: "ib-nmr-journal-head" },
				h("div", null,
					h("h3", null, "异常峰位 / 归属追问"),
					h("p", { className: "ib-muted" }, row?.compound?.name || row?.title || row?.id)),
				h("button", { className: "ib-act", type: "button", onClick: onClose }, "关闭")),
			h("p", { className: "ib-muted" }, gate.enabled
				? gate.mode === "submit" ? "将发送到该条目已绑定的科研助手对话，并自动提交。" : "将打开该条目对话，并把问题复制到剪贴板；当前入口不能自动发送。"
				: gate.reason),
			preview.text ? h("label", { className: "ib-field" }, h("span", null, "随问题附带的期刊格式文本"), h("textarea", { readOnly: true, rows: 5, value: preview.text })) : null,
			h("label", { className: "ib-field" },
				h("span", null, "疑问"),
				h("textarea", { rows: 5, value: question, disabled: busy || !gate.enabled, onChange: (event) => setQuestion(event.target.value) })),
			error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
			h("div", { className: "ib-form-foot" },
				h("span", { className: "ib-muted" }, gate.enabled ? "不会修改条目产物；仅在对话中分析。" : "需要条目已绑定科研助手对话。"),
				h("button", { className: "ib-act", type: "button", disabled: busy || !gate.enabled || !question.trim(), onClick: () => void send() }, busy ? "发送中…" : "发送追问"))));
}
