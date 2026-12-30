import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const source = (relative) => readFileSync(fileURLToPath(new URL(relative, root)), "utf8");
const clientSources = () => readdirSync(fileURLToPath(new URL("client/src", root)))
	.filter((name) => name.endsWith(".js"))
	.map((name) => source(`client/src/${name}`))
	.join("\n");

function fakeStorage() {
	const values = new Map();
	return {
		getItem: (key) => (values.has(key) ? values.get(key) : null),
		setItem: (key, value) => values.set(key, String(value)),
		removeItem: (key) => values.delete(key)
	};
}

test("引导阶段覆盖列表、向导、模板、版面和图片，锚点唯一", async () => {
	const { PLOT_GUIDE_STAGES, PLOT_GUIDE_VERSION } = await import("../src/plot/onboarding.js");
	assert.equal(PLOT_GUIDE_VERSION, 1);
	assert.deepEqual(Object.keys(PLOT_GUIDE_STAGES), ["panel", "wizard", "output", "layout", "image"]);
	const ids = new Set();
	for (const [context, stage] of Object.entries(PLOT_GUIDE_STAGES)) {
		assert.equal(stage.id, context);
		assert.match(stage.badge, /新手指引/);
		assert.ok(stage.steps.length >= 3, context);
		for (const item of stage.steps) {
			assert.equal(ids.has(item.id), false, `重复步骤 ${item.id}`);
			ids.add(item.id);
			assert.match(item.target, /^\[data-plot-guide="[a-z0-9-]+"\]$/, item.id);
			assert.ok(item.title.length > 2 && item.body.length > 10, item.id);
			assert.ok(["top", "bottom", "left", "right"].includes(item.placement), item.id);
		}
	}
});

test("每个引导锚点都能在客户端源码中找到，防止锚点漂移", async () => {
	const { PLOT_GUIDE_STAGES } = await import("../src/plot/onboarding.js");
	const text = clientSources() + source("client/src/studio/view.js");
	for (const stage of Object.values(PLOT_GUIDE_STAGES)) {
		for (const item of stage.steps) {
			const name = /data-plot-guide="([a-z0-9-]+)"/.exec(item.target)?.[1];
			assert.ok(name, item.id);
			if (name.startsWith("output-tab-")) assert.ok(text.includes("output-tab-"), `${item.id} 缺少输出页签锚点`);
			else assert.ok(
				text.includes(`'data-plot-guide':'${name}'`) || text.includes(`'data-plot-guide': '${name}'`) ||
				text.includes(`"data-plot-guide": "${name}"`) ||
				text.includes(`data-plot-guide="${name}"`) ||
				text.includes(`guideTarget:'${name}'`) ||
				text.includes(`guideTarget="${name}"`),
				`${item.id} 缺少锚点 ${name}`
			);
		}
	}
});

test("引导状态按阶段持久化，版本变化会重置完成记录", async () => {
	const { markPlotGuideDone, readPlotGuideState, resetPlotGuideState, shouldAutoStartPlotGuide, PLOT_GUIDE_STORAGE_KEY } = await import("../src/plot/onboarding.js");
	const storage = fakeStorage();
	assert.equal(shouldAutoStartPlotGuide("panel", storage), true);
	assert.deepEqual(readPlotGuideState(storage), { version: 1, completed: {} });
	markPlotGuideDone("panel", storage);
	markPlotGuideDone("output", storage);
	assert.equal(shouldAutoStartPlotGuide("panel", storage), false);
	assert.equal(shouldAutoStartPlotGuide("wizard", storage), true);
	assert.deepEqual(readPlotGuideState(storage).completed, { panel: true, output: true });

	storage.setItem(PLOT_GUIDE_STORAGE_KEY, JSON.stringify({ version: 99, completed: { panel: true } }));
	assert.equal(shouldAutoStartPlotGuide("panel", storage), true);
	storage.setItem(PLOT_GUIDE_STORAGE_KEY, JSON.stringify({ version: 1, completed: { panel: true } }));
	resetPlotGuideState(storage);
	assert.equal(shouldAutoStartPlotGuide("panel", storage), true);
	assert.equal(storage.getItem(PLOT_GUIDE_STORAGE_KEY), null);
});

test("可见步骤过滤保留兜底锚点，全部不可见时居中降级", async () => {
	const { resolvePlotGuideSteps } = await import("../src/plot/onboarding.js");
	const visible = resolvePlotGuideSteps("panel", (selector) => selector.includes("panel-new") || selector.includes("panel-empty"));
	assert.equal(visible.some((item) => item.id === "panel-new"), true);
	assert.equal(visible.some((item) => item.id === "panel-ai"), false);
	const allHidden = resolvePlotGuideSteps("panel", () => false);
	assert.equal(allHidden.length, 3);
});

test("引导卡片定位保持在视口内，目标缺失时居中", async () => {
	const { computePlotGuideLayout } = await import("../src/plot/onboarding.js");
	const viewport = { width: 1280, height: 800 };
	const popover = { width: 368, height: 220 };
	const bottom = computePlotGuideLayout({ top: 20, left: 20, width: 200, height: 40 }, viewport, popover, "bottom");
	assert.equal(bottom.placement, "bottom");
	assert.ok(bottom.top >= 16 && bottom.left >= 16);
	assert.ok(bottom.top + popover.height <= viewport.height - 16 + 1);

	const right = computePlotGuideLayout({ top: 300, left: 1180, width: 60, height: 40 }, viewport, popover, "right");
	assert.ok(right.left + popover.width <= viewport.width - 16 + 1);
	assert.ok(right.top >= 16);

	const center = computePlotGuideLayout(null, viewport, popover, "bottom");
	assert.equal(center.placement, "center");
	assert.equal(center.top, Math.round((800 - 220) / 2));
	assert.equal(center.left, Math.round((1280 - 368) / 2));
});

test("引导层挂到 body 且高于绘图弹窗层级，使用独立前缀", () => {
	const guide = source("client/src/plot-guide.js");
	const css = source("client/src/plot-guide.css.js");
	assert.match(guide, /createPortal\(node, document\.body\)/);
	assert.match(guide, /window\.addEventListener\("keydown", onKeyDown, true\)/);
	assert.match(guide, /stopImmediatePropagation/);
	assert.match(css, /z-index:10030/);
	assert.match(css, /\.ib-plot-guide-layer/);
	assert.doesNotMatch(css, /\.ib-guide-layer/);
});
