import { createPlotProgress } from "../src/plot/progress.js";

/**
 * 运行时桥接层的进度适配器。
 *
 * plot-job（一次性子进程）与 plot-session（长驻会话）都只需要把 action、
 * jobId 与 `onProgress` 预览事件交给这里；本模块把 action 映射到四阶段，
 * 并把 Origin 的 `plot-preview` 进度图折算成“渲染导出”阶段的进度。
 *
 * 这样阶段事件不依赖 Python 端额外协议：旧版运行时即使只发送 preview，
 * UI 也能得到稳定的 plot-progress 快照；后续 A4/A5 替换运行时实现时，只
 * 需继续调用 `preview()` / `finish()` / `fail()`。
 */

const ACTION_STAGE = Object.freeze({
	status: null,
	inspect: "parse",
	prepare: "template",
	render: "render",
	layout: "compose"
});

const ACTION_LABEL = Object.freeze({
	inspect: "正在解析数据表",
	prepare: "正在生成数据工程与绘图脚本",
	render: "Origin 正在渲染",
	layout: "正在拼图排版",
	status: "Origin 连接检查"
});

export function stageForPlotAction(action) {
	return ACTION_STAGE[action] ?? "render";
}

/**
 * @param {{action?: string, jobId?: string, projectId?: string, recordId?: string, now?: () => Date, onEvent?: (event: object) => void}} [options]
 */
export function createPlotRuntimeProgress(options = {}) {
	const action = options.action ?? "render";
	const initialStage = stageForPlotAction(action);
	const tracker = createPlotProgress({
		jobId: options.jobId ?? null,
		projectId: options.projectId ?? null,
		recordId: options.recordId ?? null,
		now: options.now,
		onEvent: options.onEvent
	});
	if (initialStage) tracker.start(initialStage, ACTION_LABEL[action] ?? ACTION_LABEL.render);
	let previewCount = 0;
	return {
		tracker,
		action,
		snapshot: () => tracker.snapshot(),
		start: (stage, message) => tracker.start(stage, message),
		done: (stage, message) => tracker.done(stage, message),
		update: (stage, patch) => tracker.update(stage, patch),
		/** 接收 plot-job / plot-session 的 onProgress 预览。 */
		preview(preview) {
			if (!preview || typeof preview !== "object") return tracker.snapshot();
			previewCount += 1;
			return tracker.update("render", {
				status: "running",
				progress: Math.min(0.9, 0.55 + previewCount * 0.08),
				message: "Origin 进度图已生成，正在核验最终工程"
			});
		},
		finish: (message) => tracker.finish(message),
		fail: (reason) => tracker.fail(reason),
		subscribe: (listener) => tracker.subscribe(listener)
	};
}

/** plot-job 一次性任务使用的别名，便于运行时替换时保持语义。 */
export function createPlotJobProgress(options = {}) {
	return createPlotRuntimeProgress({ action: "render", ...options });
}

/** plot-session 长驻会话使用的别名；每个 action 仍独立生成一份快照。 */
export function createPlotSessionProgress(options = {}) {
	return createPlotRuntimeProgress({ action: "render", ...options });
}
