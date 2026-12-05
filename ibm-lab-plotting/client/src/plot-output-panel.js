import { useEffect, useMemo, useState } from "react";
import { h, downloadVerifiedBinary, revealSavedPathViaDesktop } from "dsh-lab-agent/client-sdk";
import { JOURNAL_PRESETS, applyJournalPreset } from "../../src/plot/presets.js";
import { EXPORT_DPI_OPTIONS, defaultExportSettings, normalizeExportSettings, validateExportSettings } from "../../src/plot/export.js";
import { buildArtifactIndex, locateArtifact } from "../../src/plot/artifacts.js";

const button = (label, action, disabled = false, primary = false, extra = {}) => h("button", { type: "button", className: "ib-btn", onClick: action, disabled, "data-primary": primary || undefined, ...extra }, label);

function ArtifactFileRow({ file, onLocate, onDownload }) {
	return h("div", { className: "ib-plot-artifact-file", "data-format": file.format },
		h("span", { className: "ib-plot-artifact-badge" }, file.formatLabel),
		h("div", { className: "ib-plot-artifact-copy" },
			h("b", null, file.label),
			h("small", { title: file.path }, `${file.fileName} · ${file.sizeText}`),
			h("small", { title: file.path }, file.path)),
		h("div", { className: "ib-plot-artifact-actions" },
			button("定位", () => void onLocate(file)),
			file.url ? button("下载", () => void onDownload(file)) : null));
}

function ArtifactBlock({ entry, onLocate, onDownload }) {
	if (!entry) return null;
	return h("section", { className: "ib-plot-artifact-version", "data-current": entry.current || undefined },
		h("header", null,
			h("b", null, entry.label),
			h("small", null, entry.savedAt ? new Date(entry.savedAt).toLocaleString("zh-CN", { hour12: false }) : "尚未保存")),
		entry.files.length ? h("div", { className: "ib-plot-artifact-files" }, ...entry.files.map((file) => h(ArtifactFileRow, { key: `${entry.label}:${file.slot}`, file, onLocate, onDownload })))
			: h("p", { className: "ib-plot-muted" }, "这个版本还没有可定位的产物。"));
}

/**
 * 期刊模板、导出设置与产物版本面板。
 * `urlFor` 只在当前版本调用，用于生成现有 lab-artifacts 下载地址；历史版本仅定位。
 */
export function PlotOutputPanel({
	row,
	projectId,
	kind = "figure",
	spec = null,
	exportSettings = null,
	onExportSettingsChange = null,
	onApplyPreset = null,
	onClose,
	onNotice = null,
	onRequestGuide = null,
	onOpenGuide = null,
	urlFor = null,
	allowTemplates = true,
	allowExport = true,
	initialTab = "presets"
}) {
	const actualKind = row?.layout ? "layout" : row?.image ? "image" : kind;
	const tabs = [
		...(allowTemplates && actualKind === "figure" && spec ? [["presets", "期刊模板"]] : []),
		...(allowExport ? [["export", "导出设置"]] : []),
		["artifacts", "产物与版本"]
	];
	const [tab, setTab] = useState(tabs.some(([id]) => id === initialTab) ? initialTab : tabs[0][0]);
	const [localSettings, setLocalSettings] = useState(() => normalizeExportSettings(defaultExportSettings(actualKind), { kind: actualKind }));
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const settings = exportSettings ? normalizeExportSettings(exportSettings, { kind: actualKind }) : localSettings;
	const validation = useMemo(() => validateExportSettings(settings, { kind: actualKind }), [settings.dpi, settings.formats.join(","), actualKind]);
	const index = useMemo(() => buildArtifactIndex(row, { urlFor }), [row, urlFor]);
	useEffect(() => { onRequestGuide?.("output"); }, [onRequestGuide]);
	useEffect(() => {
		const escape = (event) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			event.stopPropagation();
			onClose?.();
		};
		document.addEventListener("keydown", escape, true);
		return () => document.removeEventListener("keydown", escape, true);
	}, [onClose]);
	const updateSettings = (next) => {
		const normalized = normalizeExportSettings(next, { kind: actualKind });
		if (onExportSettingsChange) onExportSettingsChange(normalized);
		else setLocalSettings(normalized);
		setError("");
	};
	const toggleFormat = (format) => {
		const formats = settings.formats.includes(format) ? settings.formats.filter((id) => id !== format) : [...settings.formats, format];
		updateSettings({ ...settings, formats });
	};
	const applyPreset = (preset) => {
		try {
			const result = applyJournalPreset(preset, spec);
			onApplyPreset?.(result);
			updateSettings(result.exportSettings);
			onNotice?.(`已应用 ${preset.name}：${preset.widthCm} × ${preset.heightCm} cm。`);
			setTab("export");
		} catch (reason) {
			setError(String(reason?.message ?? reason));
		}
	};
	const downloadFile = async (file) => {
		if (!file.url) return;
		setError("");
		try { await downloadVerifiedBinary(file.url, { silentCancel: true }); }
		catch (reason) { setError(`下载失败：${String(reason?.message ?? reason)}`); }
	};
	const downloadSelected = async () => {
		const selected = new Set(validation.settings.formats);
		const source = index.current?.files ?? index.draft?.files ?? [];
		const files = source.filter((file) => file.url && selected.has(file.format));
		if (!files.length) { setError("当前版本没有所选格式的可下载产物；请先生成并保存对应格式。"); return; }
		setBusy(true); setError("");
		try {
			for (const file of files) await downloadVerifiedBinary(file.url, { silentCancel: true });
			onNotice?.(`已保存 ${files.length} 个产物。`);
		} catch (reason) { setError(`导出失败：${String(reason?.message ?? reason)}`); }
		finally { setBusy(false); }
	};
	const locate = async (file) => {
		setError("");
		const clipboard = globalThis.navigator?.clipboard?.writeText ? (path) => globalThis.navigator.clipboard.writeText(path) : null;
		const result = await locateArtifact(file, {
			reveal: (path) => revealSavedPathViaDesktop(path),
			clipboard,
			download: downloadVerifiedBinary
		});
		if (result.ok) onNotice?.(result.message);
		else setError(result.message);
	};
	const availableFormats = new Set([...(index.current?.files ?? []), ...(index.draft?.files ?? [])].map((file) => file.format));
	return h("div", { className: "ib-plot-backdrop", onClick: (event) => { if (event.target === event.currentTarget) onClose?.(); } },
		h("section", { className: "ib-plot-wizard ib-plot-output", role: "dialog", "aria-modal": "true", "aria-label": "绘图模板与产物" },
			h("header", { className: "ib-plot-wizard-head" },
				h("div", null, h("b", null, "模板 · 导出 · 产物"), h("small", null, `${index.title || row?.topic || "科研绘图"} · ${index.current ? "已有版本" : "尚未生成产物"}`)),
				h("div",{className:"ib-plot-output-head-actions"},button("指引",()=>onOpenGuide?.("output")),button("关闭",onClose))),
			h("nav", { className: "ib-plot-output-tabs", "aria-label": "绘图输出设置" }, ...tabs.map(([id, label]) => h("button", { key: id, type: "button", "data-active": tab === id, "data-plot-guide": `output-tab-${id}`, onClick: () => setTab(id) }, label))),
			error ? h("p", { className: "ib-error", role: "alert" }, error) : null,
			tab === "presets" ? h("div", { className: "ib-plot-output-body" },
				h("p", { className: "ib-plot-muted" }, "应用模板会调整画布尺寸、字体、字号与页面边距近似值，不改变数据列、图型、坐标轴或标注。"),
				h("div", { className: "ib-plot-preset-grid" }, ...JOURNAL_PRESETS.map((preset) => h("article", { key: preset.id, className: "ib-plot-preset", "data-category": preset.category },
					h("header", null, h("b", null, preset.name), h("span", null, preset.category === "single" ? "单栏" : "双栏")),
					h("p", null, preset.description),
					h("dl", null,
						h("div", null, h("dt", null, "画布"), h("dd", null, `${preset.widthCm} × ${preset.heightCm} cm`)),
						h("div", null, h("dt", null, "边距"), h("dd", null, `${preset.marginMm} mm`)),
						h("div", null, h("dt", null, "字体"), h("dd", null, `${preset.fontFamily} ${preset.fontSize}/${preset.titleSize} pt`)),
						h("div", null, h("dt", null, "导出"), h("dd", null, `${preset.exportDpi} dpi · ${preset.exportFormats.join(" / ")}`))),
					button("应用此模板", () => applyPreset(preset), !spec))))) : null,
			tab === "export" ? h("div", { className: "ib-plot-output-body" },
				h("div", { className: "ib-plot-export-row" },
					h("label", null, "目标 DPI", h("select", { value: String(settings.dpi), onChange: (event) => updateSettings({ ...settings, dpi: Number(event.target.value) }) }, ...EXPORT_DPI_OPTIONS.map((dpi) => h("option", { key: dpi, value: String(dpi) }, `${dpi} dpi`)))),
					button(busy ? "导出中…" : "下载所选格式", () => void downloadSelected(), busy || !validation.ok)),
				validation.errors.length ? h("ul", { className: "ib-plot-export-errors", role: "alert" }, ...validation.errors.map((text) => h("li", { key: text }, text))) : null,
				h("div", { className: "ib-plot-export-formats" }, ...validation.formats.map((format) => h("label", { key: format.id, className: "ib-plot-export-format", "data-available": format.available || undefined },
					h("input", { type: "checkbox", checked: format.selected, disabled: !format.available, onChange: () => toggleFormat(format.id) }),
					h("span", null, h("b", null, format.label), h("small", null, format.available ? format.note : format.reason)),
					availableFormats.has(format.id) ? h("em", null, "当前已有") : null))),
				validation.warnings.length ? h("ul", { className: "ib-plot-export-warnings" }, ...validation.warnings.map((text) => h("li", { key: text }, text))) : null,
				h("p", { className: "ib-plot-muted" }, "下载只使用当前已生成的产物；要改变 DPI 或格式，需要重新生成/保存对应版本。不同格式的限制以列表说明为准。")) : null,
			tab === "artifacts" ? h("div", { className: "ib-plot-output-body" },
				h("p", { className: "ib-plot-muted" }, "当前版本可直接下载；历史版本保留时间、文件和本地路径，可一键在资源管理器中定位。"),
				h(ArtifactBlock, { entry: index.current, onLocate: locate, onDownload: downloadFile }),
				index.draft ? h(ArtifactBlock, { entry: index.draft, onLocate: locate, onDownload: downloadFile }) : null,
				index.versions.length ? h("div", { className: "ib-plot-artifact-history" }, h("h3", null, `历史版本（${index.versions.length}）`), ...index.versions.map((entry) => h(ArtifactBlock, { key: entry.label, entry, onLocate: locate, onDownload: downloadFile }))) : h("p", { className: "ib-plot-muted" }, "还没有历史版本。保存 Origin 工程后会按版本留档。")) : null));
}
