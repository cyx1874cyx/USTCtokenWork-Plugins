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

/** 匹配当前检索记录条目关联的任务进度项。 */
export function searchTasksProgressFor(tasks, activeTask) {
	const taskId = activeTask?.id ?? null;
	if (!taskId) return [];
	return (Array.isArray(tasks) ? tasks : []).filter((task) => {
		if (!task || typeof task !== "object") return false;
		const refs = task.refs ?? {};
		if (task.kind === "search-task" && refs.searchTaskId === taskId) return true;
		if (task.kind === "search" && refs.searchRunId === taskId) return true;
		return false;
	});
}

/** 判断当前检索任务是否正处于执行/加载过程中（排除尚未发起检索的草稿态）。 */
export function isSearchTaskInProgress(activeTask, matchedTasks = [], busy = "") {
	if (busy === "search") return true;
	if (!activeTask) return false;
	const isDraft = activeTask.status === "draft";
	const rawState = activeTask.taskProgress?.state;
	if (rawState === "running" || rawState === "waiting") return true;
	if (rawState === "queued" && !isDraft) return true;
	const list = Array.isArray(matchedTasks) ? matchedTasks : [];
	return list.some((task) => {
		if (!task || typeof task !== "object") return false;
		if (task.state === "running" || task.state === "waiting") return true;
		if (task.state === "queued" && !isDraft && task.stage?.key !== "queued") return true;
		return false;
	});
}

/** 合并进行中的即时任务与常规可见任务（按 id 去重，避免新建任务前 2 秒前端空白）。 */
export function mergeImmediateProgressTasks(allTasks, visibleTasks) {
	const result = [];
	const seen = new Set();
	for (const task of Array.isArray(visibleTasks) ? visibleTasks : []) {
		if (!task?.id || seen.has(task.id)) continue;
		seen.add(task.id);
		result.push(task);
	}
	for (const task of Array.isArray(allTasks) ? allTasks : []) {
		if (!task?.id || seen.has(task.id)) continue;
		if (task.state === "running" || task.state === "waiting" || (task.state === "queued" && task.kind !== "search-task")) {
			seen.add(task.id);
			result.unshift(task);
		}
	}
	return result;
}
