/**
 * @ibm-lab/nmr 存储域：`lab_nmr` 同时承载新任务表与旧数据集表。
 *
 * 为什么合并到一个域：
 *   - 目标契约是「新数据进 lab_nmr.tasks」，旧 `nmr_datasets` 仍需只读兼容；
 *   - 子插件内 dataset/task 两个服务共享同一个 domain handle，避免重复 open；
 *   - 旧母包 labNmr（仅 nmr_datasets）在 A4/A5 组合中必须停用，否则同名域
 *     spec 冲突。
 */

import { Service } from "@deepseek-ai/cordis";
import { defineDomain, domainTable } from "@deepseek-ai/dsh-storage-domain";
import { nmrDatasetSchema } from "../src/nmr/models.js";
import { taskSchema } from "../src/task-schema.js";

export const labNmrDomainSpec = defineDomain({
	name: "lab_nmr",
	version: 0,
	tables: {
		tasks: domainTable(taskSchema),
		nmr_datasets: domainTable(nmrDatasetSchema)
	}
});

export class LabNmrStore extends Service {
	static inject = ["storageDomain", "ibmCore"];
	domain;
	tasks;
	datasets;

	constructor(ctx, config = {}) {
		super(ctx, "labNmrStore");
		this.config = config ?? {};
	}

	async [Service.init]() {
		const rawDomain = await this.ctx.storageDomain.open(labNmrDomainSpec);
		const projectFiles = this.ctx.get("ibmCore")?.projectFiles;
		const domain = projectFiles ? await projectFiles.attachDomain(labNmrDomainSpec, rawDomain) : rawDomain;
		this.ctx.effect(() => () => domain.close(), "ibm-lab-nmr.domainClose");
		this.domain = domain;
		this.tasks = domain.table("tasks");
		this.datasets = domain.table("nmr_datasets");
	}

	requireTasks() {
		if (!this.tasks) throw new Error("labNmrStore is not started yet");
		return this.tasks;
	}

	requireDatasets() {
		if (!this.datasets) throw new Error("labNmrStore is not started yet");
		return this.datasets;
	}
}

export default LabNmrStore;
