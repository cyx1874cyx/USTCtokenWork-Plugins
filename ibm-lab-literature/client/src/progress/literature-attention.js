/**
 * 精读文献条目与任务进度的关联映射（纯函数，零 React 依赖）。
 *
 * 用于：
 * - 在文献详情中展示当前文献关联的活跃/等待/失败任务进度；
 * - 在精读列表条目左上角为需要用户介入的条目显示感叹号角标。
 */

const KIND_LABELS = Object.freeze({
	"reading-report": "精读报告",
	"presentation": "汇报 PPT",
	"translation": "全文翻译",
	"pdf-intake": "PDF 入库",
	"prepare-paper": "文献解析",
	"capture": "网页捕获",
	"download": "文献下载"
});

export function literatureTasksFor(tasks, report, bundle) {
	const reportId = report?.id ?? null;
	const bundleId = bundle?.id ?? report?.bundleId ?? null;
	if (!reportId && !bundleId) return [];
	return (Array.isArray(tasks) ? tasks : []).filter((task) => {
		if (!task || typeof task !== "object") return false;
		const refs = task.refs ?? {};
		if (reportId && refs.reportId && refs.reportId === reportId) return true;
		if (bundleId && refs.bundleId && refs.bundleId === bundleId) return true;
		return false;
	});
}

export function isTaskNeedsAttention(task) {
	if (!task || typeof task !== "object") return false;
	const livenessState = typeof task.liveness === "string" ? task.liveness : task.liveness?.state;
	return task.state === "waiting" || task.state === "failed" || livenessState === "stalled";
}

const NON_READING_KINDS = new Set(["review", "search", "search-task"]);

export function unassociatedTasksFor(tasks) {
	return (Array.isArray(tasks) ? tasks : []).filter((task) => {
		if (!task || typeof task !== "object") return false;
		if (NON_READING_KINDS.has(task.kind)) return false;
		const refs = task.refs ?? {};
		if (refs.reportId || refs.bundleId) return false;
		return task.state !== "succeeded" && task.state !== "cancelled";
	});
}

export function literatureAttentionFor(tasks, report, bundle) {
	const matched = literatureTasksFor(tasks, report, bundle).filter(isTaskNeedsAttention);
	if (matched.length === 0) return null;
	const hasFailure = matched.some((task) => task.state === "failed");
	const summary = matched.map((task) => {
		const kind = KIND_LABELS[task.kind] ?? task.kind ?? "任务";
		const reason = task.error?.message || task.waiting?.reason || task.stage?.label || (task.state === "failed" ? "执行失败" : "等待用户介入");
		return `${kind}：${reason}`;
	}).join("；");
	return {
		tone: hasFailure ? "danger" : "warn",
		count: matched.length,
		title: `需要介入（${matched.length} 项）— ${summary}`
	};
}
