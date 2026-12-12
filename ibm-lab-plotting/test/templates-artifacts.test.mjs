import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { installHostStubs } from "./helpers/host-stubs.mjs";

installHostStubs();

const root = new URL("../", import.meta.url);
const source = (relative) => readFileSync(fileURLToPath(new URL(relative, root)), "utf8");
const file = (name, size = 1024) => ({ path: `C:/project/科研绘图/plot-1/版本/v1/${name}`, fileName: name, byteLength: size, sha256: "a".repeat(64) });

test("期刊预设全部可校验，应用只改画布/字体并返回导出设置", async () => {
	const { JOURNAL_PRESETS, journalPresetSchema, applyJournalPreset, journalPresetById } = await import("../src/plot/presets.js");
	assert.equal(JOURNAL_PRESETS.length >= 6, true);
	assert.equal(new Set(JOURNAL_PRESETS.map((preset) => preset.id)).size, JOURNAL_PRESETS.length);
	assert.equal(JOURNAL_PRESETS.some((preset) => preset.category === "single"), true);
	assert.equal(JOURNAL_PRESETS.some((preset) => preset.category === "double"), true);
	for (const preset of JOURNAL_PRESETS) {
		assert.equal(journalPresetSchema.safeParse(preset).success, true, preset.id);
		assert.equal(preset.widthCm >= 4 && preset.widthCm <= 30, true);
		assert.equal(preset.heightCm >= 4 && preset.heightCm <= 30, true);
		assert.equal([150, 300, 600].includes(preset.exportDpi), true);
	}
	assert.equal(journalPresetById("nature-single").journal, "Nature");
	assert.equal(journalPresetById("missing"), null);

	const spec = { kind: "line", xCol: 0, yCols: [1, 2], title: "保留标题", fontSize: 20 };
	const applied = applyJournalPreset(JOURNAL_PRESETS[0], spec);
	assert.equal(applied.specPatch.widthCm, JOURNAL_PRESETS[0].widthCm);
	assert.equal(applied.specPatch.heightCm, JOURNAL_PRESETS[0].heightCm);
	assert.equal(applied.specPatch.fontFamily, JOURNAL_PRESETS[0].fontFamily);
	assert.equal(applied.specPatch.pageFit, "border");
	assert.equal(applied.specPatch.kind, undefined);
	assert.equal(applied.exportSettings.dpi, JOURNAL_PRESETS[0].exportDpi);
	assert.equal(applied.exportSettings.formats.includes("pdf"), true);
	assert.equal(applied.notes.length, 2);
	assert.throws(() => applyJournalPreset({ ...JOURNAL_PRESETS[0], widthCm: 2 }, spec));
});

test("导出 DPI/格式校验拒绝当前不支持的格式并解释限制", async () => {
	const { defaultExportSettings, normalizeExportSettings, validateExportSettings, exportFormatAvailability, exportFileName, formatFileSize } = await import("../src/plot/export.js");
	const figure = validateExportSettings(defaultExportSettings("figure"), { kind: "figure" });
	assert.equal(figure.ok, true);
	assert.deepEqual(figure.settings.formats, ["png", "pdf", "opju"]);
	assert.equal(figure.warnings.some((text) => /1800 px/.test(text)), true);

	const figureTiff = validateExportSettings({ dpi: 300, formats: ["tiff"] }, { kind: "figure" });
	assert.equal(figureTiff.ok, false);
	assert.match(figureTiff.errors.join(" "), /TIFF/);
	assert.match(figureTiff.formats.find((format) => format.id === "tiff").reason, /不支持/);

	assert.equal(exportFormatAvailability("figure").some(format=>format.id==="svg"),false);
	assert.deepEqual(normalizeExportSettings({formats:["png","pdf","svg"]}).formats,["png","pdf"]);
	assert.deepEqual(normalizeExportSettings({formats:["svg"]}).formats,["png","pdf","opju"]);
	const layoutSvg = validateExportSettings({ dpi: 300, formats: ["svg"] }, { kind: "layout" });
	assert.equal(layoutSvg.ok, false);
	assert.match(layoutSvg.errors.join(" "), /SVG/);
	assert.equal(exportFormatAvailability("layout").find((format) => format.id === "tiff").available, true);

	const empty = validateExportSettings({ dpi: 300, formats: [] }, { kind: "figure" });
	assert.equal(empty.ok, false);
	assert.match(empty.errors.join(" "), /至少选择/);
	const badDpi = validateExportSettings({ dpi: 1200, formats: ["png"] }, { kind: "figure" });
	assert.equal(badDpi.ok, false);
	assert.match(badDpi.errors.join(" "), /DPI/);

	assert.equal(exportFileName("图 / 标题", "png", 600).endsWith(".png"), true);
	assert.equal(exportFileName("图 / 标题", "png", 600).includes("/"), false);
	assert.equal(formatFileSize(1536), "1.5 KB");
});

test("产物索引覆盖当前、初稿、历史版本与版面/图片条目", async () => {
	const { buildArtifactIndex } = await import("../src/plot/artifacts.js");
	const artifacts = { preview: file("figure.png"), pdf: file("figure.pdf"), origin: file("figure.opju"), svg: file("figure.svg") };
	const record = {
		id: "plot-1", topic: "测试图",
		workflow: { saved: artifacts, draft: { ...artifacts, preview: file("draft.png") }, savedAt: "2026-12-05T01:00:00.000Z", history: [{ savedAt: "2026-12-04T01:00:00.000Z", spec: {}, artifacts }] }
	};
	const index = buildArtifactIndex(record, { urlFor: (artifact) => artifact.current ? `url:${artifact.downloadSlot}` : null });
	assert.equal(index.kind, "figure");
	assert.equal(index.current.label, "当前保存版本");
	assert.equal(index.current.files.length, 4);
	assert.equal(index.draft.label, "未保存初稿");
	assert.equal(index.draft.files.length, 4);
	assert.equal(index.versions.length, 1);
	assert.equal(index.versions[0].label, "历史版本 1");
	assert.equal(index.current.files.find((row) => row.format === "opju").downloadSlot, "origin");
	assert.equal(index.current.files.find((row) => row.format === "png").url, "url:preview");
	assert.equal(index.draft.files.find((row) => row.format === "png").url, "url:draft-preview");
	assert.equal(index.versions[0].files.every((row) => row.url === null), true);
	assert.equal(index.totalFiles, 12);

	const layout = buildArtifactIndex({ topic: "版面", layout: { savedAt: "2026-12-05T00:00:00.000Z", saved: { preview: file("preview.png"), png: file("page.png"), pdf: file("page.pdf"), tiff: file("page.tiff") }, history: [] } });
	assert.equal(layout.kind, "layout");
	assert.deepEqual(layout.current.files.map((row) => row.format), ["png", "png", "pdf", "tiff"]);

	const image = buildArtifactIndex({ topic: "图片", image: { savedAt: "2026-12-05T00:00:00.000Z", raw: { path: "C:/x/a.jpg", fileName: "a.jpg", byteLength: 10, sha256: "b".repeat(64) }, originalPreview: file("original.png"), saved: { preview: file("preview.png"), image: file("image.png") } } });
	assert.equal(image.kind, "image");
	assert.equal(image.current.files.length, 4);
	assert.equal(image.current.files[0].format, "jpg");
});

test("一键定位按桌面、剪贴板、下载顺序降级", async () => {
	const { locateArtifact } = await import("../src/plot/artifacts.js");
	const target = { path: "C:/x/figure.opju", url: "url:origin" };
	let revealed = null;
	const native = await locateArtifact(target, { reveal: async (path) => { revealed = path; } });
	assert.equal(native.ok, true);
	assert.equal(native.method, "reveal");
	assert.equal(revealed, target.path);

	let copied = null;
	const fallback = await locateArtifact(target, { reveal: async () => { throw Error("NO_DESKTOP_SHELL"); }, clipboard: async (path) => { copied = path; } });
	assert.equal(fallback.ok, true);
	assert.equal(fallback.method, "clipboard");
	assert.equal(copied, target.path);
	assert.match(fallback.message, /已复制路径/);

	let downloaded = null;
	const downloadedResult = await locateArtifact(target, { download: async (url) => { downloaded = url; } });
	assert.equal(downloadedResult.ok, true);
	assert.equal(downloadedResult.method, "download");
	assert.equal(downloaded, target.url);

	const unsupported = await locateArtifact(target, {});
	assert.equal(unsupported.ok, false);
	assert.equal(unsupported.method, "unsupported");
	assert.match(unsupported.message, /手动打开路径/);
	const missing = await locateArtifact({});
	assert.equal(missing.ok, false);
	assert.equal(missing.method, "missing");
});

test("前端输出面板可加载，后端暴露产物索引方法，Cordis 不重复挂输出面板", async () => {
	const panel = await import("../client/src/plot-output-panel.js");
	assert.equal(typeof panel.PlotOutputPanel, "function");
	const css = await import("../client/src/plot-output.css.js");
	assert.equal(typeof css.plotOutputCss, "string");
	assert.ok(css.plotOutputCss.includes(".ib-plot-output"));

	const { plotWorkspaceMethods } = await import("../lib/plot-workspace.js");
	assert.equal(typeof plotWorkspaceMethods.plotArtifactIndex, "function");
	const artifacts = { preview: file("figure.png"), pdf: file("figure.pdf"), origin: file("figure.opju") };
	const stub = {
		ctx: { ibmCore: { requireProject() {} } },
		get: async () => ({ projectId: "project-1", topic: "测试", workflow: { saved: artifacts, savedAt: "2026-12-05T00:00:00.000Z" } })
	};
	const result = await plotWorkspaceMethods.plotArtifactIndex.call(stub, { projectId: "project-1", id: "plot-1" });
	assert.equal(result.index.kind, "figure");
	assert.equal(result.index.current.files.length, 3);
	assert.match(source("lib/plot-workspace.js"), /buildArtifactIndex/);
	const patch = source("cordis.patch.yml");
	assert.match(patch, /plot-records/);
	assert.doesNotMatch(patch, /plot-output|plot\/presets|plotArtifactIndex|origin-mcp/);
});
