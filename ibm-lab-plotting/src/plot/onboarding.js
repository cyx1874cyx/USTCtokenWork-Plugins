// 科研绘图新手引导的纯逻辑：步骤表、持久化状态、可见步骤过滤与气泡定位。
// 不依赖 DOM/React，便于在 Node 测试中直接覆盖。

export const PLOT_GUIDE_VERSION = 1;
export const PLOT_GUIDE_STORAGE_KEY = "ibm-plot-guide:v1";

const step = (id, target, title, body, placement = "bottom", fallbackTarget = null) => Object.freeze({ id, target, fallbackTarget, title, body, placement });

export const PLOT_GUIDE_STAGES = Object.freeze({
	panel: Object.freeze({
		id: "panel",
		badge: "新手指引 · 科研绘图",
		steps: Object.freeze([
			step("panel-new", '[data-plot-guide="panel-new"]', "从数据或图片开始", "导入 CSV/Excel 生成 Origin 图，或直接拖入 PNG/JPEG/TIFF 等图片进入裁剪编辑。每个文件会生成独立条目，原文件保留。", "bottom", '[data-plot-guide="panel-empty"]'),
			step("panel-layout", '[data-plot-guide="panel-layout"]', "组合多面板图", "多面板排版可以把已有 Origin 图、导入图片和组合版面放进同一页，统一设置分辨率、参考线和标注。", "bottom"),
			step("panel-origin", '[data-plot-guide="panel-origin"]', "Origin 环境状态", "绘图最终由本机 Origin 渲染。这里显示桥接连接状态；未连接时先打开 Origin 2025b 并启动 GUI 桥接，再重新检查。", "bottom"),
			step("panel-startup", '[data-plot-guide="panel-startup"]', "启动自检与修复建议", "启动检测会检查 Origin、Python 与 MCP 桥接，失败只给建议、不阻塞操作。环境未就绪时仍可导入数据并准备图样。", "bottom"),
		]),
	}),
	wizard: Object.freeze({
		id: "wizard",
		badge: "新手指引 · 绘图向导",
		steps: Object.freeze([
			step("wizard-steps", '[data-plot-guide="wizard-steps"]', "三步完成一张图", "向导按「导入数据与推荐 → 选择图样式 → 编辑画布与保存」组织流程，已完成的步骤可以随时点回查看。", "bottom"),
			step("wizard-data", '[data-plot-guide="wizard-data"]', "先确认数据与表头", "工作表、表头行和绘图目的会影响列类型识别。表头为 0 表示没有表头；缺失值和输入行顺序会保留。", "bottom", '[data-plot-guide="wizard-choose"]'),
			step("wizard-begin", '[data-plot-guide="wizard-begin"]', "生成可编辑的 Origin 初稿", "确认图型与数据列映射后生成初稿。AI 推荐只影响排序，不会限制可选图型，也不会自动做平滑、拟合或统计检验。", "top"),
		]),
	}),
	canvas: Object.freeze({
		id: "canvas",
		badge: "新手指引 · 画布与预览",
		steps: Object.freeze([
			step("canvas-preview", '[data-plot-guide="canvas-preview"]', "草图与 Origin 图的边界", "编辑时先用浏览器内草图即时反馈；Origin 快速图返回后会自动替换。草图只用于排版和样式微调，不替代最终渲染与像素验收。", "bottom"),
			step("canvas-origin", '[data-plot-guide="canvas-origin"]', "Origin 连接与重试", "这里显示 Origin 桥接状态。若预览失败，可先重试预览；仍失败时确认 Origin 已打开、桥接服务已启动，再刷新图片。", "bottom"),
			step("canvas-output", '[data-plot-guide="canvas-output"]', "模板、导出与产物", "「模板与产物」提供期刊尺寸/字体预设、DPI 与格式校验，以及当前和历史版本的定位。导出设置只记录生成偏好，不会重写已有文件。", "bottom"),
			step("canvas-save", '[data-plot-guide="canvas-save"]', "保存 Origin 工程", "保存会把当前设计写入 .opju 工程并留档 JSON 与图像产物。文字重叠或裁切检测未通过时不会替换正式工程。", "top"),
		]),
	}),
	output: Object.freeze({
		id: "output",
		badge: "新手指引 · 模板与产物",
		steps: Object.freeze([
			step("output-presets", '[data-plot-guide="output-tab-presets"]', "按期刊套用模板", "单栏/双栏模板会调整画布尺寸、边距、字体字号和导出偏好，不改变数据列、图型、坐标轴或标注。边距用 pageFit 近似。", "bottom"),
			step("output-export", '[data-plot-guide="output-tab-export"]', "导出格式与限制", "DPI 支持 150/300/600。SVG 保留矢量，TIFF 必须位图渲染且当前只由多面板版面生成；下载只使用已经生成的版本。", "bottom"),
			step("output-artifacts", '[data-plot-guide="output-tab-artifacts"]', "定位版本与工程文件", "当前版本可直接下载；历史版本保留时间、路径和校验信息，可通过桌面宿主在资源管理器中定位。没有桌面能力时会降级为复制路径或下载当前版本。", "bottom"),
		]),
	}),
	layout: Object.freeze({
		id: "layout",
		badge: "新手指引 · 多面板版面",
		steps: Object.freeze([
			step("layout-assets", '[data-plot-guide="layout-assets"]', "素材与图层", "左侧列出可复用的成图和图层。点击素材添加一份到版面，重叠时可从图层列表精确选中。", "right"),
			step("layout-page", '[data-plot-guide="layout-page"]', "毫米画布与对齐", "画布按毫米定位，支持网格、参考线、吸附、缩放和对齐。拖动选框可框选多个对象，Shift 可追加选择。", "left"),
			step("layout-export", '[data-plot-guide="layout-export"]', "分辨率与导出", "导出前会先保存当前修改。PNG/PDF/TIFF 按所选 150/300/600 dpi 生成；已有版本不会被静默重写。", "top"),
			step("layout-save", '[data-plot-guide="layout-save"]', "保存并留档", "保存会写入版面文档与全部导出产物，并把上一版加入历史。对象超出页面时不能保存。", "top"),
		]),
	}),
	image: Object.freeze({
		id: "image",
		badge: "新手指引 · 图片编辑",
		steps: Object.freeze([
			step("image-crop", '[data-plot-guide="image-crop"]', "裁剪原始图片", "进入裁剪后在原图上拖动选框或四角手柄。裁剪区域以原图像素记录，不会改写原始文件。", "bottom"),
			step("image-transform", '[data-plot-guide="image-transform"]', "旋转与翻转", "旋转按 90° 递增，翻转方向会随旋转自动映射。编辑结果另存为 PNG，原始图片仍可随时下载。", "bottom"),
			step("image-save", '[data-plot-guide="image-save"]', "保存并下载", "保存会递增图片版本并保留旧版本；下载使用当前已保存的导出图，未保存的修改不会出现在文件中。", "top"),
		]),
	}),
});

const STAGE_IDS = Object.keys(PLOT_GUIDE_STAGES);
let memoryState = null;

function defaultState() {
	return { version: PLOT_GUIDE_VERSION, completed: {} };
}

function normalizeState(raw) {
	if (!raw || raw.version !== PLOT_GUIDE_VERSION || !raw.completed || typeof raw.completed !== "object") return defaultState();
	const completed = {};
	for (const id of STAGE_IDS) if (raw.completed[id] === true) completed[id] = true;
	return { version: PLOT_GUIDE_VERSION, completed };
}

function resolveStorage(storage) {
	if (storage !== undefined) return storage;
	try {
		return globalThis.localStorage ?? null;
	} catch {
		return null;
	}
}

export function readPlotGuideState(storage) {
	const store = resolveStorage(storage);
	if (store) {
		try {
			const raw = store.getItem(PLOT_GUIDE_STORAGE_KEY);
			if (raw) {
				memoryState = normalizeState(JSON.parse(raw));
				return memoryState;
			}
		} catch { /* 存储不可用时回退内存态 */ }
	}
	return memoryState ?? defaultState();
}

export function writePlotGuideState(state, storage) {
	const normalized = normalizeState(state);
	memoryState = normalized;
	const store = resolveStorage(storage);
	if (store) {
		try { store.setItem(PLOT_GUIDE_STORAGE_KEY, JSON.stringify(normalized)); }
		catch { /* 隐私模式或配额不足时只保留内存态 */ }
	}
	return normalized;
}

export function markPlotGuideDone(stage, storage) {
	const current = readPlotGuideState(storage);
	if (!STAGE_IDS.includes(stage)) return current;
	return writePlotGuideState({ ...current, completed: { ...current.completed, [stage]: true } }, storage);
}

export function resetPlotGuideState(storage) {
	const fresh = defaultState();
	memoryState = fresh;
	const store = resolveStorage(storage);
	if (store) {
		try { store.removeItem(PLOT_GUIDE_STORAGE_KEY); }
		catch { /* 忽略存储清理失败 */ }
	}
	return fresh;
}

export function shouldAutoStartPlotGuide(stage, storage) {
	if (!STAGE_IDS.includes(stage)) return false;
	return readPlotGuideState(storage).completed[stage] !== true;
}

export function isPlotGuideDone(stage, storage) {
	if (!STAGE_IDS.includes(stage)) return true;
	return readPlotGuideState(storage).completed[stage] === true;
}

/**
 * 过滤掉当前不可见的锚点；若全部不可见则保留原步骤，由引导层居中展示，
 * 避免因为面板尚未挂载而直接跳过整段说明。
 */
export function resolvePlotGuideSteps(stage, isVisible) {
	const config = PLOT_GUIDE_STAGES[stage];
	if (!config) return [];
	if (typeof isVisible !== "function") return [...config.steps];
	const visible = config.steps.filter((item) => isVisible(item.target) || (item.fallbackTarget ? isVisible(item.fallbackTarget) : false));
	return visible.length ? visible : [...config.steps];
}

/**
 * 计算引导卡片位置，优先使用建议方向，空间不足时依次回退。
 * 与宿主引导保持相同的边界约束，但使用独立命名，避免跨包耦合。
 */
export function computePlotGuideLayout(targetRect, viewport, popover, preferred = "bottom") {
	const vw = Math.max(320, Number(viewport?.width) || 1280);
	const vh = Math.max(240, Number(viewport?.height) || 800);
	const pw = Math.min(vw - 24, Math.max(220, Number(popover?.width) || 340));
	const ph = Math.min(vh - 24, Math.max(140, Number(popover?.height) || 220));
	const margin = 16;
	const gap = 14;
	if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
		return { top: Math.round(Math.max(margin, (vh - ph) / 2)), left: Math.round(Math.max(margin, (vw - pw) / 2)), placement: "center" };
	}
	const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
	const right = targetRect.left + targetRect.width;
	const bottom = targetRect.top + targetRect.height;
	const candidates = {
		bottom: { fits: bottom + gap + ph + margin <= vh, top: bottom + gap, left: targetRect.left + (targetRect.width - pw) / 2 },
		top: { fits: targetRect.top - gap - ph - margin >= 0, top: targetRect.top - gap - ph, left: targetRect.left + (targetRect.width - pw) / 2 },
		right: { fits: right + gap + pw + margin <= vw, top: targetRect.top + (targetRect.height - ph) / 2, left: right + gap },
		left: { fits: targetRect.left - gap - pw - margin >= 0, top: targetRect.top + (targetRect.height - ph) / 2, left: targetRect.left - gap - pw },
	};
	const order = [preferred, "bottom", "top", "right", "left"].filter((item, index, list) => item in candidates && list.indexOf(item) === index);
	const chosen = order.find((key) => candidates[key].fits) ?? order[0];
	const pos = candidates[chosen];
	return {
		top: Math.round(clamp(pos.top, margin, Math.max(margin, vh - ph - margin))),
		left: Math.round(clamp(pos.left, margin, Math.max(margin, vw - pw - margin))),
		placement: chosen,
	};
}
