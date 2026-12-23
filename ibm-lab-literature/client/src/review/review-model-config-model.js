/**
 * iBM Lab 文献综述 — 双模型分层配置纯前端模型（无 React 依赖，便于单测）。
 */

export function formatSelectionLabel(sel) {
	if (!sel?.provider || !sel?.model) return "跟随默认";
	return `${sel.provider} / ${sel.model}`;
}

export function modelRoutingSummary(review) {
	const routing = review?.config?.modelRouting ?? {};
	const hasArchitect = Boolean(routing.architect?.model);
	const hasWorker = Boolean(routing.worker?.model);
	const hasCustom = hasArchitect || hasWorker;
	return {
		version: "v2",
		versionLabel: "蓝图分章写作",
		architectLabel: formatSelectionLabel(routing.architect),
		workerLabel: formatSelectionLabel(routing.worker),
		hasCustom,
		badge: hasArchitect && hasWorker ? "双模型" : hasCustom ? "自定义模型" : ""
	};
}
