import { z } from "zod";
import { fonts } from "./editor.js";
import { plotSpecSchema } from "./workspace.js";

/**
 * 期刊模板预设：自包含数据，不依赖宿主或 A5。
 *
 * 每个预设同时给出 FigureSpec 可承接的画布/字体字段，以及导出 DPI 与默认格式。
 * `marginMm` 是投稿页边距的说明值；当前 FigureSpec 只提供 `pageFit`，因此应用时
 * 用 `border`/`tight` 近似表达“保留边距/紧凑裁切”，最终页面边界仍以 Origin 为准。
 */
export const journalPresetSchema = z.object({
	id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/),
	name: z.string().min(1).max(80),
	journal: z.string().min(1).max(80),
	category: z.enum(["single", "double"]),
	description: z.string().min(1).max(240),
	widthCm: z.number().min(4).max(30),
	heightCm: z.number().min(4).max(30),
	marginMm: z.number().min(0).max(30),
	fontFamily: z.enum(fonts),
	fontSize: z.number().int().min(6).max(72),
	titleSize: z.number().int().min(8).max(80),
	exportDpi: z.union([z.literal(150), z.literal(300), z.literal(600)]),
	exportFormats: z.array(z.enum(["png", "svg", "pdf", "tiff", "opju"])).min(1).max(5)
}).strict();

const rawPresets = [
	{
		id: "nature-single",
		name: "Nature 单栏",
		journal: "Nature",
		category: "single",
		description: "单栏正文图，窄幅画布，适合一个主图或少量系列。",
		widthCm: 8.9,
		heightCm: 6.5,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 600,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "nature-double",
		name: "Nature 双栏",
		journal: "Nature",
		category: "double",
		description: "跨双栏图，适合多系列或多面板组合。",
		widthCm: 18.3,
		heightCm: 12,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 600,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "science-single",
		name: "Science 单栏",
		journal: "Science",
		category: "single",
		description: "紧凑单栏，字号较小，适合信息密度较高的主图。",
		widthCm: 5.5,
		heightCm: 4.5,
		marginMm: 1,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 600,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "science-double",
		name: "Science 双栏",
		journal: "Science",
		category: "double",
		description: "双栏宽度，兼顾多系列与可读性。",
		widthCm: 12,
		heightCm: 9,
		marginMm: 1,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 600,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "acs-single",
		name: "ACS 单栏",
		journal: "ACS",
		category: "single",
		description: "ACS 常见单栏宽度，适合化学类主图。",
		widthCm: 8.25,
		heightCm: 6.35,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 300,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "acs-double",
		name: "ACS 双栏",
		journal: "ACS",
		category: "double",
		description: "ACS 双栏宽度，适合组合系列或并排面板。",
		widthCm: 17.78,
		heightCm: 12.7,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 300,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "cell-single",
		name: "Cell 单栏",
		journal: "Cell",
		category: "single",
		description: "Cell 常见单栏尺寸，偏方形画布。",
		widthCm: 8.5,
		heightCm: 6.5,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 300,
		exportFormats: ["png", "pdf", "svg", "opju"]
	},
	{
		id: "cell-double",
		name: "Cell 双栏",
		journal: "Cell",
		category: "double",
		description: "Cell 双栏宽度，适合多面板纵向或横向组合。",
		widthCm: 17.5,
		heightCm: 12,
		marginMm: 2,
		fontFamily: "Arial",
		fontSize: 8,
		titleSize: 9,
		exportDpi: 300,
		exportFormats: ["png", "pdf", "svg", "opju"]
	}
];

export const JOURNAL_PRESETS = Object.freeze(rawPresets.map((preset) => Object.freeze(journalPresetSchema.parse(preset))));

export function journalPresetById(id) {
	return JOURNAL_PRESETS.find((preset) => preset.id === id) ?? null;
}

/**
 * 生成可直接通过现有 `change()` 应用到 FigureSpec 的补丁。
 * 不改变图型、数据列、坐标轴、系列或标注。
 */
export function applyJournalPreset(preset, spec) {
	const parsed = journalPresetSchema.parse(preset);
	const current = plotSpecSchema.parse(spec);
	const specPatch = {
		widthCm: parsed.widthCm,
		heightCm: parsed.heightCm,
		fontFamily: parsed.fontFamily,
		fontSize: parsed.fontSize,
		titleSize: parsed.titleSize,
		pageFit: parsed.marginMm > 0 ? "border" : "tight"
	};
	return {
		preset: parsed,
		specPatch,
		exportSettings: { dpi: parsed.exportDpi, formats: [...parsed.exportFormats] },
		notes: [
			`画布 ${parsed.widthCm} × ${parsed.heightCm} cm，边距 ${parsed.marginMm} mm。`,
			"当前 FigureSpec 用 pageFit 近似保留边距；最终页面边界以 Origin 导出为准。"
		]
	};
}
