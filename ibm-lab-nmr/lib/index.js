/**
 * @ibm-lab/nmr 宿主入口（D1 骨架）。
 *
 * D1 只建立独立包与装配形态，不迁移业务实现：
 *   - 不注册 labNmrTasks 服务
 *   - 不注册 characterization_* / lab_nmr_* / mnova_* 工具
 *   - 不注册前端「核磁解析」面板
 *
 * D2 起由本包接管母包 labCharacterization 的 nmr 分支与
 * characterization 面板（override:true）；母包服务与旧导出保留到
 * 0.10.0-preview.6。详见 docs/D1-拆包方案.md。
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
 * Cordis 入口。D1 不装配任何服务；保留空实现是为了让
 * `cordis.patch.yml` 的 `@ibm-lab/nmr` 行在宿主中可安全解析。
 */
export function apply(_ctx, _config) {
	// D2: ctx.plugin(LabNmrTasksService, config)
}

export default LabNmrPlugin;
