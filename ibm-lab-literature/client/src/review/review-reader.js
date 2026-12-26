import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { CITATION_FORMAT_OPTIONS, reviewErrorMessage, withRequirementDefaults } from "./review-api.js";
import { formRequirements, planningPrompt } from "./review-flow.js";

const DEFAULT_TOPIC_PLACEHOLDER = "我想新建一项文献综述，请先与我明确研究主题、目标和边界。";
const WIZARD_STEPS = [
	{ id: 0, title: "1. 核心主题与定位", hint: "先用几句话说清想综述的科学问题、目标读者或投稿期刊。" },
	{ id: 1, title: "2. 范围与对比维度", hint: "可先填大致年份与关注范围，或直接让科研助手帮你细化补充。" },
	{ id: 2, title: "3. 确认需求并定稿", hint: "核对整理好的需求摘要与语言/格式偏好，确认后生成分节大纲。" }
];

export function ReviewReader({ target, children }) {
	return h("article", { className: "ib-flow-copy", "data-review-target": JSON.stringify(target) }, children);
}

export function RequirementsForm({ review, api, onRefresh, send, formId, phase, setPhase, restart }) {
	const busy = phase === "saving";
	const [error, setError] = useState("");
	const [stepIndex, setStepIndex] = useState(0);
	const [fullMode, setFullMode] = useState(Boolean(restart));
	const [refining, setRefining] = useState(false);
	const [refineHint, setRefineHint] = useState("");
	const req = withRequirementDefaults(review.requirements);
	const initialTopic = req.topic === DEFAULT_TOPIC_PLACEHOLDER ? "" : req.topic;
	const [draft, setDraft] = useState(() => ({
		topic: initialTopic,
		purpose: req.purpose ?? "",
		targetJournal: req.targetJournal ?? "",
		from: req.timeRange?.from ?? "",
		to: req.timeRange?.to ?? "",
		inclusion: (req.inclusion ?? []).join("；"),
		exclusion: (req.exclusion ?? []).join("；"),
		comparisonDimensions: (req.comparisonDimensions ?? []).join("；"),
		draftLang: req.languagePlan?.draft ?? "中文",
		finalLang: req.languagePlan?.final ?? "中文",
		submissionLang: req.languagePlan?.submission ?? "English",
		words: req.targetLength?.value === 6000 && !req.targetLength?.explicit ? "" : (req.targetLength?.value ?? ""),
		citationFormat: req.citationFormat ?? "numbered",
		styleRegister: req.styleRegister ?? "general",
		notes: req.notes ?? ""
	}));
	const update = key => event => setDraft(old => ({ ...old, [key]: event.target.value }));
	const field = (name, label, key, options = {}) => h("label", null, label,
		h("input", { type: "text", name, value: draft[key] ?? "", onChange: update(key), ...options }));
	const choice = (name, label, key, values) => h("label", null, label, h("select", { name, value: draft[key] ?? "", onChange: update(key) },
		values.map(([value, title]) => h("option", { key: value, value }, title))));

	const refineWithAgent = async () => {
		if (busy || refining) return;
		if (!String(draft.topic).trim()) {
			setError("请先填写研究主题，再让科研助手帮你细化需求。");
			setStepIndex(0);
			return;
		}
		setRefining(true);
		setError("");
		setRefineHint("");
		try {
			const fd = new FormData();
			for (const [k, v] of Object.entries({
				topic: draft.topic, purpose: draft.purpose, targetJournal: draft.targetJournal,
				from: draft.from, to: draft.to, inclusion: draft.inclusion, exclusion: draft.exclusion,
				comparisonDimensions: draft.comparisonDimensions, draft: draft.draftLang, final: draft.finalLang,
				submission: draft.submissionLang, words: draft.words, citationFormat: draft.citationFormat,
				styleRegister: draft.styleRegister, notes: draft.notes
			})) fd.set(k, String(v ?? ""));
			const patch = formRequirements(fd);
			const saved = await api.updateRequirements(review.id, patch, review.revision, "问答引导阶段保存基础需求");
			if (review.title !== patch.topic) await api.rename(review.id, patch.topic, saved.revision);
			await send(
				`我已填写了综述基础需求（主题：${patch.topic}）。请基于以上信息向我提出 3–5 个关键细化建议（包括合理的年份范围、纳入/排除边界、核心对比维度及潜在遗漏视角），并在我确认后帮我更新综述需求表。`,
				"requirements"
			);
			setRefineHint("已发送给右侧科研助手，细化后的需求会自动回填到这里；你也可以直接进入第 3 步确认。");
			await onRefresh?.();
		} catch (e) {
			setError(reviewErrorMessage(e));
		} finally {
			setRefining(false);
		}
	};

	const submit = async event => {
		event.preventDefault();
		if (busy) return;
		if (!String(draft.topic).trim()) {
			setError("请先填写研究主题。");
			setStepIndex(0);
			return;
		}
		setPhase("saving");
		setError("");
		try {
			const patch = formRequirements(new FormData(event.currentTarget));
			if (restart) {
				if (!await restart("requirements", { patch })) setPhase("editing");
				return;
			}
			const saved = await api.updateRequirements(review.id, patch, review.revision, "面板填写综述需求");
			if (review.title !== patch.topic) await api.rename(review.id, patch.topic, saved.revision);
			await send(planningPrompt(review.id));
			setPhase("sent");
		} catch (e) { setError(reviewErrorMessage(e)); setPhase("editing"); }
		finally { if (!restart) await onRefresh(); }
	};

	if (phase === "sent") return h("p", { role: "status" }, "正在生成分节大纲，保存后将在这里显示。");

	const showStep = index => fullMode || stepIndex === index;
	const currentMeta = WIZARD_STEPS[stepIndex] ?? WIZARD_STEPS[0];

	return h("form", { id: formId, onSubmit: submit, className: "ib-flow-form" },
		!restart && h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10, paddingBottom: 8, borderBottom: "1px solid var(--ib-hair)" } },
			!fullMode
				? h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } }, WIZARD_STEPS.map(step => h("button", {
					key: step.id, type: "button", className: "ib-rw-mini-btn",
					"data-primary": stepIndex === step.id ? "true" : undefined,
					onClick: () => { setError(""); setStepIndex(step.id); }
				}, step.title)))
				: h("strong", { style: { fontSize: 13 } }, "完整需求表单"),
			h("button", { type: "button", className: "ib-rw-link-btn", onClick: () => setFullMode(v => !v) },
				fullMode ? "切回分步问答引导" : "展开全部字段")),
		!restart && !fullMode && h("p", { className: "ib-rw-hint", style: { marginTop: 0 } }, currentMeta.hint),

		h("div", { hidden: !showStep(0), style: showStep(0) ? { display: "grid", gap: 10 } : { display: "none" } },
			field("topic", "研究主题 *", "topic", { required: true, placeholder: "例如：急性缺血性卒中取栓术中血栓成分原位评估技术对比" }),
			field("purpose", "写作目的与目标读者", "purpose", { placeholder: "例如：面向神经介入与生物医学工程研究者，梳理技术路线与临床转化瓶颈" }),
			field("targetJournal", "目标期刊（选填）", "targetJournal", { maxLength: 200, placeholder: "例如：Advanced Materials / Stroke / Biosensors and Bioelectronics" })),

		h("div", { hidden: !showStep(1), style: showStep(1) ? { display: "grid", gap: 10 } : { display: "none" } },
			h("div", null,
				field("from", "起始年份", "from", { type: "number", min: 1, max: 9999, placeholder: "如 2016（不限可留空）" }),
				field("to", "截止年份", "to", { type: "number", min: 1, max: 9999, placeholder: "如 2026（不限可留空）" })),
			h("div", null,
				field("inclusion", "纳入范围", "inclusion", { placeholder: "多个条件用分号分隔" }),
				field("exclusion", "排除范围", "exclusion", { placeholder: "多个条件用分号分隔" })),
			field("comparisonDimensions", "核心对比维度", "comparisonDimensions", { placeholder: "例如：检测原理；空间分辨率；响应时间；临床就绪度（用分号分隔）" }),
			!restart && !fullMode && h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 } },
				h("button", { type: "button", className: "ib-rw-btn", disabled: busy || refining, onClick: () => void refineWithAgent() },
					refining ? "正在发送给科研助手…" : "让科研助手基于当前回答细化需求"),
				refineHint && h("span", { className: "ib-rw-hint", style: { margin: 0 } }, refineHint))),

		h("div", { hidden: !showStep(2), style: showStep(2) ? { display: "grid", gap: 10 } : { display: "none" } },
			!restart && !fullMode && h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 10, padding: "10px 12px", background: "var(--ib-bg-soft, transparent)", display: "grid", gap: 4, fontSize: 12.5 } },
				h("b", null, "需求汇总确认"),
				h("div", null, "主题：", draft.topic || "（未填写）"),
				draft.purpose && h("div", null, "目的与读者：", draft.purpose),
				(draft.from || draft.to) && h("div", null, "年份范围：", `${draft.from || "不限"} – ${draft.to || "不限"}`),
				draft.inclusion && h("div", null, "纳入范围：", draft.inclusion),
				draft.exclusion && h("div", null, "排除范围：", draft.exclusion),
				draft.comparisonDimensions && h("div", null, "对比维度：", draft.comparisonDimensions),
				draft.targetJournal && h("div", null, "目标期刊：", draft.targetJournal)),
			h("div", null,
				field("draft", "起草语言", "draftLang"),
				field("final", "定稿语言", "finalLang"),
				field("submission", "投稿语言", "submissionLang")),
			h("div", null,
				field("words", "参考字数（选填）", "words", { type: "number", min: 500, max: 500000, placeholder: "不限，按论证需要展开" }),
				choice("citationFormat", "引用格式", "citationFormat", CITATION_FORMAT_OPTIONS.map(row => [row.value, row.label])),
				choice("styleRegister", "写作语域", "styleRegister", [["general", "通用"], ["journal", "期刊"], ["thesis", "学位论文"]])),
			h("label", null, "其他要求", h("textarea", { name: "notes", value: draft.notes, onChange: update("notes"), placeholder: "如必须涵盖的经典文献、特殊结构偏好等" }))),

		!restart && !fullMode && h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 10 } },
			h("div", { style: { display: "flex", gap: 8 } },
				stepIndex > 0 && h("button", { type: "button", className: "ib-rw-btn", onClick: () => setStepIndex(s => Math.max(0, s - 1)) }, "上一步"),
				stepIndex < WIZARD_STEPS.length - 1 && h("button", {
					type: "button", className: "ib-rw-btn", "data-primary": true,
					onClick: () => {
						if (stepIndex === 0 && !String(draft.topic).trim()) { setError("请先填写研究主题。"); return; }
						setError("");
						setStepIndex(s => Math.min(WIZARD_STEPS.length - 1, s + 1));
					}
				}, "下一步")),
			stepIndex === 0 && h("button", { type: "button", className: "ib-rw-mini-btn", disabled: busy || refining, onClick: () => void refineWithAgent() },
				refining ? "发送中…" : "先发给助手细化")),
		error && h("span", { role: "alert", className: "ib-rw-error" }, error));
}
