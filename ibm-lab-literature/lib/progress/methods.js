/**
 * 混入 LabLiteratureTasksService 的进度方法。
 */

import { collectProjectTaskProgress } from "./snapshot.js";

export const progressMethods = {
	async literatureTaskProgress({ projectId, afterSequence } = {}) {
		this.requireProject(projectId);
		const now = Date.now();
		const tasks = await collectProjectTaskProgress(this, projectId, { now });
		const recorded = this.progressLedger.record(projectId, tasks, { now });
		const events = afterSequence === undefined
			? undefined
			: this.progressLedger.eventsAfter(projectId, afterSequence).events;
		return {
			projectId,
			revision: recorded.revision,
			tasks,
			...(events ? { events } : {})
		};
	},

	literatureTaskProgressRevision(projectId) {
		return this.progressLedger.revision(projectId);
	},

	async literatureTaskProgressWatch({ projectId, revision, waitMs } = {}) {
		this.requireProject(projectId);
		// 先对当前快照做一次对比，避免“任务已变化但 revision 尚未推进”的假等待。
		await this.literatureTaskProgress({ projectId });
		return this.progressLedger.watch(projectId, revision, waitMs);
	}
};
