/**
 * 母包兼容壳：`ibmAnalysis`。
 *
 * featureSnapshot.analysis 同时要求 ibmAnalysis / labNmr / labCharacterization；
 * 子插件接管后由本壳提供 ibmAnalysis 名称，实际编排全部在 labNmrTasks。
 */

import { Service } from "@deepseek-ai/cordis";

export class LabNmrAnalysisCompat extends Service {
	static inject = ["labNmrTasks"];

	constructor(ctx, config = {}) {
		super(ctx, "ibmAnalysis");
		this.config = config ?? {};
	}

	list(projectId) {
		return this.ctx.labNmrTasks.list(projectId);
	}

	submit(input) {
		return this.ctx.labNmrTasks.submit(input);
	}

	simulateNmr(input) {
		return this.ctx.labNmrTasks.simulateNmr(input);
	}

	runSimulation(projectId, taskId, jobId, peakModel) {
		return this.ctx.labNmrTasks.runSimulation(projectId, taskId, jobId, peakModel);
	}
}

export default LabNmrAnalysisCompat;
