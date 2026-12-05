/**
 * 模拟任务状态迁移（纯函数）。
 *
 * `completed` 是正常收口，不能被取消/失败分支漏掉；`cancelled` 与 `failed`
 * 都允许由后续 startSimulation 重启为 queued。
 */
export function canTransitionSimulation(from, to) {
	const state = String(from ?? "");
	switch (to) {
		case "running":
			return state === "queued" || state === "failed";
		case "failed":
			return state === "running";
		case "completed":
			return state === "running" || state === "completed";
		case "cancelled":
			return state === "queued" || state === "running" || state === "cancelled";
		default:
			return false;
	}
}
