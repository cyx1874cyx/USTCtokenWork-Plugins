import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const clientRoot = join(packageRoot, "client", "src");

function jsFiles(dir, out = []) {
	for (const item of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, item.name);
		if (item.isDirectory()) jsFiles(full, out);
		else if (item.name.endsWith(".js")) out.push(full);
	}
	return out;
}

function importsOf(source) {
	return [...source.matchAll(/(?:from\s+|import\s+)["']([^"']+)["']/g)].map((match) => match[1]);
}

test("客户端入口用 registerProjectPanel 接管 characterization 面板", () => {
	const source = readFileSync(join(clientRoot, "entry.js"), "utf8");
	assert.ok(importsOf(source).includes("dsh-lab-agent/client-sdk"));
	assert.match(source, /registerProjectPanel\(\{/);
	assert.match(source, /id:\s*"characterization"/);
	assert.match(source, /pluginId:\s*"nmr"/);
	assert.match(source, /override:\s*true/);
	assert.match(source, /render:\s*NmrPanel/);
	assert.match(source, /injectStyle\("ib-nmr-plugin-styles",\s*nmrCss\)/);
	assert.match(source, /export const inject = \[\];/);
});

test("共享 UI 只从 client-sdk 公开导出导入，不深引用母包", () => {
	for (const file of jsFiles(clientRoot)) {
		const rel = file.slice(packageRoot.length + 1).replaceAll("\\", "/");
		for (const spec of importsOf(readFileSync(file, "utf8"))) {
			if (!spec.startsWith("dsh-lab-agent")) continue;
			assert.ok(
				spec === "dsh-lab-agent/client-sdk" || spec.startsWith("dsh-lab-agent/ketcher-assets"),
				`${rel} 深引用了 ${spec}`
			);
		}
	}
	const components = readFileSync(join(clientRoot, "components-nmr.js"), "utf8");
	const progressView = readFileSync(join(clientRoot, "progress", "nmr-progress.js"), "utf8");
	assert.match(progressView, /EntryConversationButton/);
	assert.match(components, /KetcherEditorModal/);
	assert.match(components, /ketcherRenderSmiles/);
	assert.doesNotMatch(components, /\.\/h\.js|\.\/components-core\.js|\.\/ketcher\.js/);
});

test("会话入口保持 open-only，不做身份跳转", () => {
	for (const file of jsFiles(clientRoot)) {
		const source = readFileSync(file, "utf8");
		assert.doesNotMatch(source, /entryIdentity/, `${file} 不应自行构造身份跳转`);
	}
	const progressView = readFileSync(join(clientRoot, "progress", "nmr-progress.js"), "utf8");
	assert.match(progressView, /h\(EntryConversationButton, \{ sessionId, onOpen: onOpenConversation \}\)/);
});

test("分子结构式输入区域支持图片预览并展示图片格式提示", () => {
	const zone = readFileSync(join(clientRoot, "nmr-input-zone.js"), "utf8");
	const components = readFileSync(join(clientRoot, "components-nmr.js"), "utf8");
	assert.match(zone, /PNG\/JPG\/WebP/);
	assert.match(components, /source\.image/);
	assert.match(components, /结构图片/);
});

test("结构预览放大样式仅作用于弹层，详情卡片图片不超出边界", () => {
	const css = readFileSync(join(clientRoot, "nmr.css.js"), "utf8");
	const components = readFileSync(join(clientRoot, "components-nmr.js"), "utf8");
	assert.doesNotMatch(css, /\.ib-overlay \.ib-nmr-molecule\[data-large\]\s+img/);
	assert.match(css, /\.ib-overlay \.ib-nmr-preview \.ib-nmr-molecule\[data-large\] img\{/);
	assert.match(css, /\.ib-overlay \.ib-nmr-detail-card \.ib-nmr-molecule img\{max-height:196px\}/);
	assert.match(css, /\.ib-overlay \.ib-nmr-molecule\{[^}]*overflow:hidden/);
	assert.match(components, /className:'ib-nmr-detail-card'/);
	assert.doesNotMatch(components, /className:'ib-nmr-detail-card'[^\n]*large:true/);
});

test("标峰谱图预览不回退展示报告，缺失时给出明确提示", () => {
	const components = readFileSync(join(clientRoot, "components-nmr.js"), "utf8");
	assert.doesNotMatch(components, /reportPreviewUrl/);
	assert.doesNotMatch(components, /state\.kind==='pdf'\|\|state\.kind==='report'/);
	assert.doesNotMatch(components, /标峰报告与谱图预览/);
	assert.match(components, /未找到标峰谱图预览文件/);
	assert.match(components, /当前条目未归档标峰谱图/);
	assert.match(components, /selectedRow\.artifacts\?\.spectrum\?h\('button',\{[^}]*setPreview\(\{row:selectedRow,kind:'spectrum'\}\)/);
	const bundle = readFileSync(join(packageRoot, "client", "index.js"), "utf8");
	assert.ok(bundle.includes("未找到标峰谱图预览文件"));
	assert.ok(!bundle.includes("标峰报告与谱图预览"));
});

test("客户端 bundle 包含面板注册与样式注入", () => {
	const bundle = readFileSync(join(packageRoot, "client", "index.js"), "utf8");
	assert.ok(bundle.includes(`window.__ModuleLoader__.load({ id: "@ibm-lab/nmr"`));
	assert.ok(bundle.includes('id: "characterization"'));
	assert.ok(bundle.includes('pluginId: "nmr"'));
	assert.ok(bundle.includes("render: NmrPanel"));
	assert.ok(bundle.includes('injectStyle("ib-nmr-plugin-styles"'));
	assert.ok(bundle.includes(".ib-nmr-panel"));
	assert.ok(bundle.includes(".ib-nmr-preview .ib-nmr-molecule[data-large] img"));
});
