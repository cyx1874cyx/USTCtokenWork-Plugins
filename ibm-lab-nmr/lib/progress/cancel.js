/**
 * 取消语义的纯计算：任务分析与模拟谱可以独立取消。
 * 任务取消回到 draft 并递增 attempt；模拟取消只标记 simulationJob。
 *
 * scope:
 *   - undefined：兼容旧入口，同时取消该行所有活动操作；
 *   - "task"/"nmr-task"：只取消分析，不动模拟谱；
 *   - "simulation"/"nmr-simulation"：只取消模拟谱，不动分析。
 */
export const TASK_PROGRESS_KINDS = Object.freeze(["import", "preflight", "process", "prepare", "annotate"]);
export const SIMULATION_PROGRESS_KINDS = Object.freeze(["simulation"]);

function normalizeScope(scope) {
	if (scope === undefined || scope === null || scope === "") return undefined;
	if (scope === "nmr-task" || scope === "task") return "task";
	if (scope === "nmr-simulation" || scope === "simulation") return "simulation";
	return "invalid";
}

export function nmrCancelPlan(row, now = new Date().toISOString(), { scope, jobId } = {}) {
	const requested = normalizeScope(scope);
	if (requested === "invalid") {
		return { active: false, invalid: true, stale: false, taskActive: false, simulationActive: false, patch: {}, kinds: [] };
	}
	const taskActive = ["queued", "running"].includes(row?.status);
	const simulationActive = ["queued", "running"].includes(row?.simulationJob?.status);
	if (requested === "simulation" && jobId && row?.simulationJob?.id !== jobId) {
		return { active: false, stale: true, invalid: false, taskActive: false, simulationActive: false, patch: {}, kinds: [] };
	}
	const cancelTask = taskActive && requested !== "simulation";
	const cancelSimulation = simulationActive && requested !== "task";
	if (!cancelTask && !cancelSimulation) {
		return { active: false, stale: false, invalid: false, taskActive: false, simulationActive: false, patch: {}, kinds: [] };
	}
	const patch = { updatedAt: now };
	const kinds = [];
	if (cancelTask) {
		kinds.push(...TASK_PROGRESS_KINDS);
		Object.assign(patch, {
			status: "draft",
			attempt: row.attempt + 1,
			conversationSessionId: row.sessionId || row.conversationSessionId,
			sessionId: undefined,
			error: undefined
		});
	}
	if (cancelSimulation) {
		kinds.push(...SIMULATION_PROGRESS_KINDS);
		patch.simulationJob = { ...row.simulationJob, status: "cancelled", error: undefined };
	}
	return {
		active: true,
		stale: false,
		invalid: false,
		taskActive: cancelTask,
		simulationActive: cancelSimulation,
		patch,
		kinds
	};
}
