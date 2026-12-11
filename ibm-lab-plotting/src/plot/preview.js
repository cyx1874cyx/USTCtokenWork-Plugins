/**
 * 本地离线草图与 Origin 渲染图的边界选择。
 *
 * - `origin`：Origin 导出的快速图或最终图。只要已有任意一帧 Origin 真实渲染图，
 *   编辑与增量刷新期间始终保留在 Origin 真图上（避免切回浏览器草图造成视觉跳变），
 *   由后台 Origin 常驻会话增量刷新替换。
 * - `local`：仅在尚无 Origin 渲染图（如未连接 Origin 或首次出图前）时展示浏览器内
 *   离线草图；不替代 Origin 渲染。
 * - `pending`：既无 Origin 图也无已解析数据时的占位状态。
 *
 * 保存和导出始终以 Origin 最终工程/导出图为准；本地草图不参与像素验收。
 */
export function choosePreviewSurface({ pending = false, hasProfile = false, hasImage = false, hasFinal = false, hasError = false, hasCurrent = false } = {}) {
	if (hasCurrent || hasFinal || hasImage) return 'origin';
	if (hasProfile) return 'local';
	return 'pending';
}

/** 供 UI 使用的一句话边界说明。 */
export const LOCAL_PREVIEW_BOUNDARY = '当前为离线草图（尚未获取 Origin 渲染图），不替代 Origin 渲染；连接 Origin 出图后将全程显示 Origin 真图，保存与导出以 Origin 工程为准。';
