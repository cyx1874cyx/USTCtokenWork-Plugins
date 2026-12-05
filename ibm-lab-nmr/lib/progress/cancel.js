/**
 * 取消语义的纯计算：任务分析与模拟谱可以独立取消。
 * 任务取消回到 draft 并递增 attempt；模拟取消只标记 simulationJob。
 */
export const TASK_PROGRESS_KINDS = Object.freeze(["import", "preflight", "process", "prepare", "annotate"]);
export const SIMULATION_PROGRESS_KINDS = Object.freeze(["simulation"]);

export function nmrCancelPlan(row, now = new Date().toISOString()) {
	const taskActive = ["queued", "running"].includes(row?.status);
	const simulationActive = ["queued", "running"].includes(row?.simulationJob?.status);
	if (!taskActive && !simulationActive) {
		return { active: false, taskActive: false, simulationActive: false, patch: {}, kinds: [] };
	}
	const patch = { updatedAt: now };
	const kinds = [];
	if (taskActive) {
		kinds.push(...TASK_PROGRESS_KINDS);
		Object.assign(patch, {
			status: "draft",
			attempt: row.attempt + 1,
			conversationSessionId: row.sessionId || row.conversationSessionId,
			sessionId: undefined,
			error: undefined
		});
	}
	if (simulationActive) {
		kinds.push(...SIMULATION_PROGRESS_KINDS);
		patch.simulationJob = { ...row.simulationJob, status: "cancelled", error: undefined };
	}
	return { active: true, taskActive, simulationActive, patch, kinds };
}
