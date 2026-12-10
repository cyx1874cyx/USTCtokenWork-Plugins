/**
 * @ibm-lab/nmr 取数契约（D1 骨架）。
 *
 * D1 只固定包边界与接管目标，不迁移业务代码：
 *   - 任务服务名：labNmrTasks（母包 remote.js 已优先按此名查找）
 *   - 面板接管：课题页「核磁解析」（panel id = characterization，override:true）
 *   - 新数据域：lab_nmr.tasks；旧表 lab_characterization.tasks 只读迁移
 *   - 母包旧导出保留到 0.10.0-preview.6，之后清理
 *
 * 这些常量同时被 lib/index.js、测试与拆包方案文档引用；改动时必须
 * 与 docs/D1-拆包方案.md 的归属矩阵同步。
 */

export const PACKAGE_NAME = "@ibm-lab/nmr";
export const PLUGIN_VERSION = "0.1.2";

/** 子插件 id（与 plugin-settings / release registry / 软开关一致）。 */
export const PLUGIN_ID = "nmr";

/** 核磁任务 kind，沿用 characterization 任务表字段。 */
export const TASK_KIND = "nmr";

/** 接管母包 labCharacterization 中 nmr 分支的服务名。 */
export const SERVICE_NAME = "labNmrTasks";

/** 前端接管的课题页 panel id；注册时使用 override:true。 */
export const OVERRIDE_PANEL_ID = "characterization";

/** 新数据写入的存储域；旧域仅用于一次性迁移。 */
export const NMR_DOMAIN = "lab_nmr";
export const LEGACY_DOMAIN = "lab_characterization";

/** 母包旧导出与兼容壳清理目标版本。 */
export const LEGACY_EXPORTS_CLEANUP_TARGET = "0.10.0-preview.6";

/** 母包最低装配版本：preview.1 已验证具备 D2–D7 所需公开接口。 */
export const MOTHER_PEER_RANGE = ">=0.10.0-preview.1 <0.11.0";

/** 宿主提供 dsh-typert-protocol；排除不导出 RemoteError 的 0.0.1-rc.5。 */
export const TYPERT_PEER_RANGE = ">=0.1.5-rc.1 <0.3.0";

/** preview.6 前必须继续可用的母包公开导出（不得改为内部深引用）。 */
export const LEGACY_MOTHER_EXPORTS = Object.freeze([
	"dsh-lab-agent/nmr",
	"dsh-lab-agent/characterization",
	"dsh-lab-agent/characterization-domain",
	"dsh-lab-agent/characterization-schema",
	"dsh-lab-agent/characterization-tool",
	"dsh-lab-agent/analysis",
	"dsh-lab-agent/analysis-remote"
]);

// 注意：lib/mnova-tool.js 存在但从未列入 package.json exports，
// 因此它不是可复用契约；D2 需要把 Mnova 工具注册迁移进子插件，而不是 import 母包内部文件。

/** 复用母包能力时允许的公开导出（A3 契约，禁止深引用实现文件）。 */
export const REQUIRED_MOTHER_EXPORTS = Object.freeze([
	"dsh-lab-agent/client-sdk",
	"dsh-lab-agent/ketcher-assets",
	"dsh-lab-agent/characterization-domain",
	"dsh-lab-agent/characterization-schema"
]);

/** 核磁任务生命周期（沿用 taskSchema.status）。 */
export const TASK_STATUSES = Object.freeze(["draft", "queued", "running", "completed", "failed"]);

/** 数据集审核状态（沿用 src/nmr/models.js 的状态机）。 */
export const DATASET_STATUSES = Object.freeze([
	"prepared",
	"under-review",
	"approved-written",
	"visually-verified"
]);
