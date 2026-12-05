/**
 * 本地即时预览与 Origin 渲染的边界选择。
 *
 * - `local`：浏览器内用已解析 CSV + 当前 spec 生成草图。适合拖拽、颜色、
 *   字号、图例位置和多面板几何等局部微调；不等待 Origin 重绘。
 * - `origin`：Origin 导出的快速图或最终图。它是当前图稿的权威屏幕呈现，
 *   但刷新需要一次 Origin 渲染。
 * - `pending`：还没有可显示的图稿。
 *
 * 保存和导出始终以 Origin 最终工程/导出图为准；本地草图不参与像素验收。
 */
export function choosePreviewSurface({ pending = false, hasProfile = false, hasImage = false, hasFinal = false, hasError = false, hasCurrent = false } = {}) {
	// 当前 spec 的 Origin 预览一旦返回，就必须切回 Origin 图层；否则
	// pending 期间本地草图会卸载 Origin 图片，onLoad 永远无法解除 pending。
	if (hasCurrent) return 'origin';
	if (pending && hasProfile) return 'local';
	if (hasFinal || hasImage) return hasError ? 'origin' : pending ? 'local' : 'origin';
	if (hasProfile) return 'local';
	return 'pending';
}

/** 供 UI 使用的一句话边界说明。 */
export const LOCAL_PREVIEW_BOUNDARY = '本地草图用于即时排版与样式微调，不替代 Origin 渲染；保存与导出以 Origin 工程为准。';
