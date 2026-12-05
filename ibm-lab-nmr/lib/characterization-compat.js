/**
 * 母包兼容壳：以 `labCharacterization` 服务名暴露核磁任务能力。
 *
 * 目的：母包 remote 的 `characterization_list` 与 artifact-download 的
 * `characterization().artifactFile()` 仍按 `labCharacterization` 解析；在
 * 母包 analysis 域未挂载或已由本插件接管的组合里，由本壳补齐这些公开方法。
 *
 * 所有实际数据都在 `labNmrTasks`；本壳不持有存储、不写旧表。
 */

import { Service } from "@deepseek-ai/cordis";

const DELEGATED = [
	"list",
	"get",
	"allTasks",
	"has",
	"artifactFile",
	"update",
	"submit",
	"retry",
	"remove",
	"complete",
	"recomplete",
	"startNmr",
	"bindSession",
	"cancelNmr",
	"saveNmrDraft",
	"startSimulation",
	"updateSimulation",
	"simulationDispatchFailed",
	"listNmrSimulations",
	"simulationStructure",
	"runSimulation",
	"simulateNmr",
	"nmrStructureSource",
	"nmrOpenPath",
	"nmrFolderPath",
	"filePath"
];

export class LabNmrCharacterizationCompat extends Service {
	static inject = ["labNmrTasks"];

	constructor(ctx, config = {}) {
		super(ctx, "labCharacterization");
		this.config = config ?? {};
	}
}

for (const method of DELEGATED) {
	LabNmrCharacterizationCompat.prototype[method] = function delegate(...args) {
		const target = this.ctx?.labNmrTasks;
		if (!target || typeof target[method] !== "function") throw new Error(`labNmrTasks.${method} 不可用`);
		return target[method](...args);
	};
}

export default LabNmrCharacterizationCompat;
