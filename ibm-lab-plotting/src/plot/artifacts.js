import { EXPORT_FORMATS, formatFileSize } from "./export.js";

const FIGURE_SLOTS = Object.freeze([
	{ slot: "preview", label: "预览图", savedSlot: "preview", draftSlot: "draft-preview" },
	{ slot: "svg", label: "矢量图", savedSlot: "scene", draftSlot: "draft-scene" },
	{ slot: "pdf", label: "PDF", savedSlot: "pdf", draftSlot: "draft-pdf" },
	{ slot: "origin", label: "Origin 工程", savedSlot: "origin", draftSlot: "draft-origin" },
	{ slot: "localPreview", label: "本地目标预览", savedSlot: "local-preview", draftSlot: "draft-local-preview" }
]);
const LAYOUT_SLOTS = Object.freeze([
	{ slot: "preview", label: "版面预览", savedSlot: "preview" },
	{ slot: "png", label: "版面 PNG", savedSlot: "layout-png" },
	{ slot: "pdf", label: "版面 PDF", savedSlot: "pdf" },
	{ slot: "tiff", label: "版面 TIFF", savedSlot: "layout-tiff" }
]);
const IMAGE_SLOTS = Object.freeze([
	{ slot: "raw", label: "原始图片", savedSlot: "raw" },
	{ slot: "originalPreview", label: "导入预览", savedSlot: "image-source" },
	{ slot: "preview", label: "编辑预览", savedSlot: "preview" },
	{ slot: "image", label: "导出图片", savedSlot: "image-export" }
]);

function extensionOf(fileName = "", fallback = "png") {
	const match = /\.([a-z0-9]+)$/i.exec(String(fileName));
	return (match?.[1] ?? fallback).toLowerCase();
}

function formatIdForFile(file, fallback = "png") {
	const extension = extensionOf(file?.fileName, fallback);
	return extension === "tif" ? "tiff" : extension;
}

function imageMime(extension) {
	return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", tiff: "image/tiff", bmp: "image/bmp", gif: "image/gif" }[extension] ?? "application/octet-stream";
}

function fileDescriptor(kind, spec, file, { current, draft, urlFor }) {
	if (!file?.path) return null;
	const format = formatIdForFile(file, spec.slot === "origin" ? "opju" : spec.slot === "tiff" ? "tiff" : spec.slot === "svg" ? "svg" : spec.slot === "pdf" ? "pdf" : "png");
	const info = EXPORT_FORMATS[format] ?? { id: format, label: format.toUpperCase(), extension: format, mime: imageMime(format), vector: false, raster: true };
	const downloadSlot = draft ? spec.draftSlot ?? spec.savedSlot : spec.savedSlot;
	const descriptor = {
		kind,
		slot: spec.slot,
		downloadSlot,
		label: `${spec.label}（${info.label}）`,
		format,
		formatLabel: info.label,
		extension: info.extension,
		mime: info.mime,
		vector: info.vector,
		raster: info.raster,
		path: file.path,
		fileName: file.fileName || `${spec.label}.${info.extension}`,
		byteLength: file.byteLength ?? 0,
		sha256: file.sha256 ?? null,
		current: current === true,
		draft: draft === true,
		url: null
	};
	descriptor.sizeText = formatFileSize(descriptor.byteLength);
	if (descriptor.current && typeof urlFor === "function") {
		try { descriptor.url = urlFor(descriptor) || null; } catch { descriptor.url = null; }
	}
	return descriptor;
}

function filesFor(kind, artifacts, slotted, options) {
	if (!artifacts) return [];
	return slotted.map((spec) => fileDescriptor(kind, spec, artifacts[spec.slot], options)).filter(Boolean);
}

function entry(kind, label, savedAt, artifacts, slotted, { current = false, draft = false, version = null, urlFor } = {}) {
	return {
		kind,
		label,
		savedAt: savedAt ?? null,
		version,
		current,
		draft,
		files: filesFor(kind, artifacts, slotted, { current, draft, urlFor })
	};
}

/**
 * 从绘图记录构建当前版本与历史版本的产物索引。
 *
 * 只读取记录里已有的路径/哈希，不访问文件系统；`urlFor` 仅在当前版本上调用，
 * 历史版本只提供本地路径定位，避免伪造不存在的下载路由。
 */
export function buildArtifactIndex(record, { urlFor = null } = {}) {
	if (!record || typeof record !== "object") return { kind: null, title: "", current: null, draft: null, versions: [], totalFiles: 0 };
	const title = record.topic || record.title || "科研绘图";
	if (record.layout) {
		const layout = record.layout;
		const current = entry("layout", "当前保存版面", layout.savedAt, layout.saved, LAYOUT_SLOTS, { current: true, urlFor });
		const versions = (layout.history ?? []).map((version, index) => entry("layout", `历史版面 ${index + 1}`, version.savedAt, version.saved, LAYOUT_SLOTS, { version: index + 1, urlFor }));
		return { kind: "layout", title, current, draft: null, versions, totalFiles: (current?.files.length ?? 0) + versions.reduce((sum, row) => sum + row.files.length, 0) };
	}
	if (record.image) {
		const image = record.image;
		const current = entry("image", "当前图片", image.savedAt, { ...image.raw, ...image.saved, originalPreview: image.originalPreview, raw: image.raw }, IMAGE_SLOTS, { current: true, urlFor });
		return { kind: "image", title, current, draft: null, versions: [], totalFiles: current?.files.length ?? 0 };
	}
	const workflow = record.workflow;
	if (!workflow) return { kind: null, title, current: null, draft: null, versions: [], totalFiles: 0 };
	const saved = workflow.saved ? entry("figure", "当前保存版本", workflow.savedAt, workflow.saved, FIGURE_SLOTS, { current: true, urlFor }) : null;
	const draft = workflow.draft ? entry("figure", "未保存初稿", null, workflow.draft, FIGURE_SLOTS, { current: true, draft: true, urlFor }) : null;
	const current = saved ?? draft;
	const historical = (workflow.history ?? []).map((version, index) => entry("figure", `历史版本 ${index + 1}`, version.savedAt, version.artifacts, FIGURE_SLOTS, { version: index + 1, urlFor }));
	return {
		kind: "figure",
		title,
		current,
		draft: saved && draft ? draft : null,
		versions: historical,
		totalFiles: (current?.files.length ?? 0) + (saved && draft ? draft.files.length : 0) + historical.reduce((sum, row) => sum + row.files.length, 0)
	};
}

/**
 * 一键定位产物。优先请求桌面宿主在资源管理器中定位；失败时复制路径；
 * 再失败才回退到下载。所有依赖都通过参数注入，便于宿主版本差异与测试。
 */
export async function locateArtifact(target, { reveal = null, clipboard = null, download = null } = {}) {
	const file = typeof target === "string" ? { path: target } : target;
	if (!file?.path) return { ok: false, method: "missing", message: "此产物没有可定位的本地路径。" };
	let revealError = null;
	if (typeof reveal === "function") {
		try {
			await reveal(file.path);
			return { ok: true, method: "reveal", path: file.path, message: `已在资源管理器中定位：${file.path}` };
		} catch (error) {
			revealError = String(error?.message ?? error);
		}
	}
	if (typeof clipboard === "function") {
		try {
			await clipboard(file.path);
			return { ok: true, method: "clipboard", path: file.path, message: `当前宿主无法直接定位，已复制路径：${file.path}` };
		} catch { /* 剪贴板不可用时继续尝试下载。 */ }
	}
	if (file.url && typeof download === "function") {
		try {
			await download(file.url, { silentCancel: true });
			return { ok: true, method: "download", path: file.path, message: "当前宿主无法直接定位，已改为下载产物。" };
		} catch (error) {
			return { ok: false, method: "download", path: file.path, message: `无法定位或下载产物：${String(error?.message ?? error)}`, error: revealError };
		}
	}
	return {
		ok: false,
		method: "unsupported",
		path: file.path,
		message: `当前宿主不支持定位文件，请手动打开路径：${file.path}`,
		error: revealError
	};
}
