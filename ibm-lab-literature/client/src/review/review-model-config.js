/**
 * iBM Lab 文献综述 — 双模型分层与写作流程手动配置弹窗。
 *
 * 允许用户手动选择：
 * 1. 写作流水线模式：v2 蓝图分章写作（推荐） / v1 传统分节统稿；
 * 2. 强模型（architect）：写前总作者蓝图、全文宏观逻辑编辑、独立盲审与定向终修；
 * 3. 普通模型（worker）：PDF 精读、结构化证据矩阵蒸馏、分章初稿与逐章事实核验。
 *
 * 模型列表自动从宿主 `review_list_models` 拉取，并支持“跟随系统默认模型”以及手动填写 provider/model。
 */

import { useCallback, useEffect, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { ReviewModal } from "./review-modal.js";
import { reviewErrorMessage } from "./review-api.js";
export { formatSelectionLabel, modelRoutingSummary } from "./review-model-config-model.js";

const DEFAULT_VALUE = "__default__";
const CUSTOM_VALUE = "__custom__";

function selectionKey(sel) {
	if (sel?.incomplete) return CUSTOM_VALUE;
	return sel?.provider && sel?.model ? `${sel.provider}/${sel.model}` : DEFAULT_VALUE;
}

function RoleModelPicker({ title, desc, roleKey, selection, options, defaultSelection, disabled, onChange }) {
	const knownKey = selectionKey(selection);
	const isKnown = knownKey === DEFAULT_VALUE || options.some(opt => opt.key === knownKey);
	const [customMode, setCustomMode] = useState(!isKnown);
	const [providerInput, setProviderInput] = useState(selection?.provider ?? "");
	const [modelInput, setModelInput] = useState(selection?.model ?? "");

	useEffect(() => {
		if (selection?.incomplete) {
			setCustomMode(true);
			return;
		}
		const key = selectionKey(selection);
		const matched = key === DEFAULT_VALUE || options.some(opt => opt.key === key);
		if (matched) {
			setCustomMode(false);
		} else if (selection?.provider || selection?.model) {
			setCustomMode(true);
			setProviderInput(selection?.provider ?? "");
			setModelInput(selection?.model ?? "");
		}
	}, [selection?.provider, selection?.model, selection?.incomplete, options]);

	const selectValue = customMode ? CUSTOM_VALUE : knownKey;
	const defaultHint = defaultSelection?.provider && defaultSelection?.model
		? `跟随系统默认（${defaultSelection.provider} · ${defaultSelection.model}）`
		: "跟随系统默认模型";

	const handleSelect = event => {
		const val = event.target.value;
		if (val === DEFAULT_VALUE) {
			setCustomMode(false);
			onChange(null);
			return;
		}
		if (val === CUSTOM_VALUE) {
			setCustomMode(true);
			const nextProvider = selection?.provider ?? defaultSelection?.provider ?? "";
			const nextModel = selection?.model ?? defaultSelection?.model ?? "";
			setProviderInput(nextProvider);
			setModelInput(nextModel);
			onChange(nextProvider.trim() && nextModel.trim()
				? { provider: nextProvider.trim(), model: nextModel.trim() }
				: { provider: nextProvider, model: nextModel, incomplete: true });
			return;
		}
		setCustomMode(false);
		const hit = options.find(opt => opt.key === val);
		if (hit) onChange({ provider: hit.provider, model: hit.model });
	};

	const emitCustom = (nextProvider, nextModel) => {
		setProviderInput(nextProvider);
		setModelInput(nextModel);
		const p = nextProvider.trim();
		const m = nextModel.trim();
		if (p && m) onChange({ provider: p, model: m });
		else onChange({ provider: p, model: m, incomplete: true });
	};

	return h("div", { className: "ib-rw-model-card", "data-role": roleKey },
		h("div", { className: "ib-rw-model-card-head" },
			h("b", null, title),
			h("span", { className: "ib-rw-chip", "data-tone": selection?.model ? "run" : "muted" },
				selection?.model ? selection.model : "系统默认")),
		h("p", { className: "ib-rw-hint" }, desc),
		h("select", {
			className: "ib-rw-model-select",
			"aria-label": title,
			disabled,
			value: selectValue,
			onChange: handleSelect
		},
		h("option", { value: DEFAULT_VALUE }, defaultHint),
		options.map(opt => h("option", { key: opt.key, value: opt.key }, opt.label)),
		h("option", { value: CUSTOM_VALUE }, "手动输入 provider / model…")),
		customMode ? h("div", { className: "ib-rw-model-custom" },
			h("input", {
				type: "text",
				className: "ib-rw-model-input",
				placeholder: "Provider（如 ustc-llm / openai）",
				disabled,
				value: providerInput,
				onChange: event => emitCustom(event.target.value, modelInput)
			}),
			h("input", {
				type: "text",
				className: "ib-rw-model-input",
				placeholder: "Model（如 deepseek-flash / claude-sonnet）",
				disabled,
				value: modelInput,
				onChange: event => emitCustom(providerInput, event.target.value)
			})) : null);
}

export function ModelConfigDialog({ review, api, notify, onRefresh, onClose }) {
	const initialVersion = review?.config?.pipelineVersion === "v2" ? "v2" : "v1";
	const initialRouting = review?.config?.modelRouting ?? { architect: null, worker: null };
	const [pipelineVersion, setPipelineVersion] = useState(initialVersion);
	const [architect, setArchitect] = useState(initialRouting.architect ?? null);
	const [worker, setWorker] = useState(initialRouting.worker ?? null);
	const [catalog, setCatalog] = useState({ defaultSelection: null, flat: [] });
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");

	const loadModels = useCallback(async () => {
		setLoading(true);
		setError("");
		try {
			const res = await api.listModels();
			setCatalog({
				defaultSelection: res?.defaultSelection ?? null,
				flat: Array.isArray(res?.flat) ? res.flat : []
			});
		} catch (loadError) {
			setError(reviewErrorMessage(loadError));
		} finally {
			setLoading(false);
		}
	}, [api]);

	useEffect(() => { void loadModels(); }, [loadModels]);

	const resetDefaults = () => {
		setArchitect(null);
		setWorker(null);
		setError("");
	};

	const save = async () => {
		if (saving) return;
		if (architect?.incomplete || worker?.incomplete) {
			setError("自定义模型必须同时填写 provider 与 model，或切回下拉选项。");
			return;
		}
		setSaving(true);
		setError("");
		try {
			await api.updateConfig(review.id, {
				pipelineVersion,
				modelRouting: {
					architect: architect?.provider && architect?.model ? { provider: architect.provider, model: architect.model } : null,
					worker: worker?.provider && worker?.model ? { provider: worker.provider, model: worker.model } : null
				}
			}, review.revision);
			notify(`已保存综述配置（${pipelineVersion === "v2" ? "v2 蓝图分章" : "v1 传统统稿"}）`);
			await onRefresh?.();
			onClose?.();
		} catch (saveError) {
			setError(reviewErrorMessage(saveError));
		} finally {
			setSaving(false);
		}
	};

	return h(ReviewModal, {
		close: onClose,
		"aria-modal": true,
		"aria-label": "模型与写作流程配置",
		onClick: event => { if (event.target === event.currentTarget) onClose?.(); }
	},
	h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
		h("div", { className: "ib-rw-dialog-head" },
			h("h3", null, "模型与写作流程配置"),
			h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, "✕")),
		h("div", { className: "ib-rw-int-card" },
			h("div", { className: "ib-rw-int-head" },
				h("b", null, "写作流水线模式"),
				h("span", { className: "ib-rw-chip", "data-tone": pipelineVersion === "v2" ? "ok" : "muted" },
					pipelineVersion === "v2" ? "推荐 · 蓝图分章" : "兼容模式")),
			h("div", { className: "ib-rw-mode-toggle", role: "radiogroup", "aria-label": "写作流水线模式" },
				h("button", {
					type: "button",
					className: "ib-rw-mode-btn",
					"data-active": pipelineVersion === "v2" ? "true" : undefined,
					disabled: saving,
					onClick: () => setPipelineVersion("v2")
				},
				h("strong", null, "v2 蓝图分章写作（推荐）"),
				h("span", null, "证据矩阵蒸馏 → 写前总作者蓝图 → 按章自由写作 → 宏观减法编辑 → 独立核验/盲审 → 防膨胀终修")),
				h("button", {
					type: "button",
					className: "ib-rw-mode-btn",
					"data-active": pipelineVersion === "v1" ? "true" : undefined,
					disabled: saving,
					onClick: () => setPipelineVersion("v1")
				},
				h("strong", null, "v1 传统分节统稿"),
				h("span", null, "沿用旧版逐节草稿重写、反证审查与分节证据审校流程")))),
		h("div", { className: "ib-rw-int-card" },
			h("div", { className: "ib-rw-int-head" },
				h("b", null, "双模型分层手动配置"),
				h("div", { className: "ib-rw-model-head-actions" },
					h("button", { type: "button", className: "ib-rw-mini-btn", disabled: loading || saving, onClick: () => void loadModels() }, loading ? "加载中…" : "刷新模型"),
					h("button", { type: "button", className: "ib-rw-mini-btn", disabled: saving, onClick: resetDefaults }, "恢复默认"))),
			h("div", { className: "ib-rw-model-grid" },
				h(RoleModelPicker, {
					title: "强模型（总作者 / 宏观编辑 / 盲审与终修）",
					desc: "用于写前蓝图构思、全文宏观逻辑减法编辑、独立读者盲审与定向终修（全篇仅调用约 4–8 次）。",
					roleKey: "architect",
					selection: architect,
					options: catalog.flat,
					defaultSelection: catalog.defaultSelection,
					disabled: saving,
					onChange: setArchitect
				}),
				h(RoleModelPicker, {
					title: "普通模型（精读 / 证据矩阵 / 分章初稿 / 事实核验）",
					desc: "用于 PDF 精读、结构化证据矩阵抽取、常规分章初稿与逐章事实核验（高并发吞吐，性价比优先）。",
					roleKey: "worker",
					selection: worker,
					options: catalog.flat,
					defaultSelection: catalog.defaultSelection,
					disabled: saving,
					onChange: setWorker
				}))),
		error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
		h("div", { className: "ib-rw-dialog-actions" },
			h("button", { type: "button", className: "ib-rw-btn", disabled: saving, onClick: onClose }, "取消"),
			h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: saving, onClick: () => void save() }, saving ? "保存中…" : "保存配置"))));
}
