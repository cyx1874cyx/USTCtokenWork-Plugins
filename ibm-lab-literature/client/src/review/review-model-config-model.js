/**
 * iBM Lab 文献综述 — 双模型分层配置纯前端模型（无 React 依赖，便于单测）。
 */

export function formatSelectionLabel(sel) {
	if (!sel?.provider || !sel?.model) return "跟随默认";
	return `${sel.provider} / ${sel.model}`;
}

export function modelRoutingSummary(review) {
	const version = review?.config?.pipelineVersion === "v2" ? "v2" : "v1";
	const routing = review?.config?.modelRouting ?? {};
	const hasCustom = Boolean(routing.architect?.model || routing.worker?.model);
	return {
		version,
		versionLabel: version === "v2" ? "v2 蓝图分章" : "v1 传统统稿",
		architectLabel: formatSelectionLabel(routing.architect),
		workerLabel: formatSelectionLabel(routing.worker),
		hasCustom,
		badge: version === "v2" ? (hasCustom ? "v2 · 双模型" : "v2") : (hasCustom ? "v1 · 自定义模型" : "")
	};
}
