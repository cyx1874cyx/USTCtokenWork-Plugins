import { z } from "zod";

/** 导出 DPI 与格式的共享约束；单图、多面板和图片条目共用同一套校验。 */
export const EXPORT_DPI_OPTIONS = Object.freeze([150, 300, 600]);

export const EXPORT_FORMATS = Object.freeze({
	png: Object.freeze({
		id: "png", label: "PNG", extension: "png", mime: "image/png", raster: true, vector: false,
		kinds: Object.freeze({ figure: true, layout: true, image: true }),
		note: "位图格式；当前单图 Origin 导出宽度约 1800 px，版面按所选 DPI 渲染。"
	}),
	svg: Object.freeze({
		id: "svg", label: "SVG", extension: "svg", mime: "image/svg+xml", raster: false, vector: true,
		kinds: Object.freeze({ figure: false, layout: false, image: false }),
		note: "仅供下载旧版本已有文件。"
	}),
	pdf: Object.freeze({
		id: "pdf", label: "PDF", extension: "pdf", mime: "application/pdf", raster: false, vector: true,
		kinds: Object.freeze({ figure: true, layout: true, image: false }),
		note: "通常保留矢量；投稿前仍需核验字体嵌入与页面尺寸。"
	}),
	tiff: Object.freeze({
		id: "tiff", label: "TIFF", extension: "tiff", mime: "image/tiff", raster: true, vector: false,
		kinds: Object.freeze({ figure: false, layout: true, image: false }),
		note: "TIFF 必须位图渲染，文件较大；当前单图流程未生成 TIFF，多面板版面支持 150/300/600 dpi。"
	}),
	opju: Object.freeze({
		id: "opju", label: "Origin 工程", extension: "opju", mime: "application/octet-stream", raster: false, vector: false,
		kinds: Object.freeze({ figure: true, layout: false, image: false }),
		note: "可重新编辑的 Origin 工程，不是通用图片格式；适合版本留档和后续精修。"
	})
});

export const EXPORT_FORMAT_IDS = Object.freeze(Object.keys(EXPORT_FORMATS).filter(id => id !== "svg"));
const FORMAT_SET = new Set(EXPORT_FORMAT_IDS);

export const exportSettingsSchema = z.object({
	dpi: z.union([z.literal(150), z.literal(300), z.literal(600)]).default(300),
	formats: z.array(z.enum(EXPORT_FORMAT_IDS)).min(1).max(EXPORT_FORMAT_IDS.length)
}).strict();

export const DEFAULT_EXPORT_SETTINGS = Object.freeze({
	figure: Object.freeze({ dpi: 300, formats: Object.freeze(["png", "pdf", "opju"]) }),
	layout: Object.freeze({ dpi: 300, formats: Object.freeze(["png", "pdf", "tiff"]) }),
	image: Object.freeze({ dpi: 300, formats: Object.freeze(["png"]) })
});

export function defaultExportSettings(kind = "figure") {
	const value = DEFAULT_EXPORT_SETTINGS[kind] ?? DEFAULT_EXPORT_SETTINGS.figure;
	return { dpi: value.dpi, formats: [...value.formats] };
}

export function normalizeExportSettings(settings, { kind = "figure" } = {}) {
	const fallback = defaultExportSettings(kind);
	const dpi = EXPORT_DPI_OPTIONS.includes(settings?.dpi) ? settings.dpi : fallback.dpi;
	const requested = Array.isArray(settings?.formats) ? settings.formats : fallback.formats;
	const formats = [...new Set(requested.filter((id) => id !== "svg" && FORMAT_SET.has(id)))];
	return { dpi, formats: !formats.length && requested.includes("svg") ? [...fallback.formats] : formats };
}

/** 返回当前条目类型下每个格式的可用性与限制说明。 */
export function exportFormatAvailability(kind = "figure") {
	return EXPORT_FORMAT_IDS.map((id) => {
		const format = EXPORT_FORMATS[id];
		const available = format.kinds[kind] === true;
		return { ...format, available, reason: available ? null : `${format.label} 当前不支持 ${kind === "figure" ? "单图" : kind === "layout" ? "多面板版面" : "图片"}导出。` };
	});
}

/**
 * 校验导出设置。`kind` 为 figure/layout/image；不可用格式会被明确拒绝，
 * 而不是静默忽略，避免用户以为已经导出了 TIFF 或 SVG。
 */
export function validateExportSettings(settings, { kind = "figure" } = {}) {
	const fallback = defaultExportSettings(kind);
	const errors = [];
	const warnings = [];
	const dpi = settings?.dpi;
	const formats = Array.isArray(settings?.formats) ? [...new Set(settings.formats)] : [];
	if (!EXPORT_DPI_OPTIONS.includes(dpi)) errors.push(`DPI 必须是 ${EXPORT_DPI_OPTIONS.join("/")} 之一。`);
	if (!formats.length) errors.push("至少选择一种导出格式。");
	for (const id of formats) {
		const format = EXPORT_FORMATS[id];
		if (!format) errors.push(`未知导出格式：${id}`);
		else if (!format.kinds[kind]) errors.push(`${format.label} 当前不支持${kind === "figure" ? "单图" : kind === "layout" ? "多面板版面" : "图片"}导出。`);
	}
	if (kind === "figure") warnings.push("单图 Origin 渲染当前固定约 1800 px 宽；DPI 作为投稿偏好记录，不改变已生成文件。");
	if (kind === "layout") warnings.push("版面 DPI 在下次保存版面时生效；已有版本不会被重写。");
	if (formats.includes("tiff")) warnings.push(EXPORT_FORMATS.tiff.note);
	if (formats.includes("svg")) warnings.push(EXPORT_FORMATS.svg.note);
	return {
		ok: errors.length === 0,
		settings: { dpi: EXPORT_DPI_OPTIONS.includes(dpi) ? dpi : fallback.dpi, formats },
		errors,
		warnings: [...new Set(warnings)],
		formats: exportFormatAvailability(kind).map((format) => ({ ...format, selected: formats.includes(format.id) }))
	};
}

export function exportFileName(topic, format, dpi = 300) {
	const extension = EXPORT_FORMATS[format]?.extension ?? String(format ?? "bin");
	const base = String(topic || "科研绘图").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/g, "").slice(0, 120) || "科研绘图";
	return `${base}-${dpi}dpi.${extension}`;
}

export function formatFileSize(bytes) {
	const value = Number(bytes);
	if (!Number.isFinite(value) || value < 0) return "—";
	if (value < 1024) return `${value} B`;
	if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
	return `${(value / 1024 / 1024).toFixed(2)} MB`;
}
