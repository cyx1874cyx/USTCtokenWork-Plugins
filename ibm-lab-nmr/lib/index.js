/**
 * @ibm-lab/nmr 宿主入口（D2）。
 *
 * D2 由本包接管母包 labCharacterization 的 nmr 分支与 characterization 面板
 * （override:true）：挂载 lab_nmr 存储域、数据集服务、任务服务，以及供母包
 * remote / artifact-download / featureSnapshot 复用的兼容壳。母包服务与旧导出
 * 保留到 0.10.0-preview.6。详见 docs/D1-拆包方案.md 与 docs/D2-迁移与验证.md。
 */

export {
	PACKAGE_NAME,
	PLUGIN_VERSION,
	PLUGIN_ID,
	TASK_KIND,
	SERVICE_NAME,
	OVERRIDE_PANEL_ID,
	NMR_DOMAIN,
	LEGACY_DOMAIN,
	LEGACY_EXPORTS_CLEANUP_TARGET,
	MOTHER_PEER_RANGE,
	TYPERT_PEER_RANGE,
	LEGACY_MOTHER_EXPORTS,
	REQUIRED_MOTHER_EXPORTS,
	TASK_STATUSES,
	DATASET_STATUSES
} from "./contracts.js";

import { PACKAGE_NAME, PLUGIN_VERSION, PLUGIN_ID, SERVICE_NAME } from "./contracts.js";

/**
 * D1 占位宿主类。
 *
 * 故意不依赖 @deepseek-ai/cordis，保证 `npm test` 在没有 DSH 宿主的
 * 环境里也能导入；D2 会替换为真正的 Service 子类。
 */
export class LabNmrPlugin {
	static name = SERVICE_NAME;
	static inject = [];

	constructor(ctx, config = {}) {
		this.ctx = ctx;
		this.config = config ?? {};
	}

	info() {
		return { id: PLUGIN_ID, name: PACKAGE_NAME, version: PLUGIN_VERSION };
	}
}

/**
 * Cordis 入口：D2 起挂载存储域、数据集服务、任务服务与母包兼容壳。
 *
 * 动态 import 保证 `npm test` 在没有 DSH 宿主时仍可导入本文件；
 * 真正的 Service 依赖只在宿主装配时解析。
 */
export async function apply(ctx, config = {}) {
	const [
		{ LabNmrStore },
		{ LabNmrService },
		{ LabNmrProgressService },
		{ LabNmrTasksService },
		{ LabNmrEnvironmentService },
		{ LabNmrCharacterizationCompat },
		{ LabNmrAnalysisCompat }
	] = await Promise.all([
		import("./store.js"),
		import("./nmr.js"),
		import("./progress/service.js"),
		import("./tasks.js"),
		import("./mnova-status.js"),
		import("./characterization-compat.js"),
		import("./analysis-compat.js")
	]);
	ctx.plugin(LabNmrStore, config);
	ctx.plugin(LabNmrService, config);
	ctx.plugin(LabNmrProgressService, config);
	ctx.plugin(LabNmrTasksService, config);
	ctx.plugin(LabNmrEnvironmentService, config);
	ctx.plugin(LabNmrCharacterizationCompat, config);
	ctx.plugin(LabNmrAnalysisCompat, config);
}

// DSH 的 unwrapExports 取 `exports.default ?? exports`；默认导出必须是可执行
// 的 apply，不能是占位类，否则 Cordis 只会 new 一个不注册服务的实例。
export default apply;
