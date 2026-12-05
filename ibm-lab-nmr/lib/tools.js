/**
 * @ibm-lab/nmr 工具注册入口（D1 骨架）。
 *
 * D1 不注册任何模型工具；本文件只固定装配出口与 D2 的工具清单，
 * 避免再次出现「提示词要求调用 lab_nmr_simulation_*，但仓库里无人注册」。
 *
 * D2 迁移完成后，`apply` 应使用 `@deepseek-ai/dsh-tools` 注册下列工具，
 * 并通过 `ctx.effect` 管理 dispose。工具名保持母包现行契约，不重命名。
 */

export const name = "lab-nmr-tools";

/** `tools` 为宿主工具注册表；其余依赖在 D2 增加（labNmrTasks、ibmRuntime、ibmCore）。 */
export const inject = ["tools"];

/** D2 必须注册的工具名（顺序仅用于文档与测试）。 */
export const PLANNED_TOOL_NAMES = Object.freeze([
	// 任务登记 / 预检 / 状态 / 完成
	"lab_characterization_submit",
	"lab_characterization_preflight",
	"lab_characterization_update",
	"lab_characterization_complete",
	"lab_characterization_recomplete",
	// 模拟谱（当前母包提示词已引用，但从未注册的两个工具）
	"lab_nmr_simulation_structure",
	"lab_nmr_simulation_run",
	// 桌面 Mnova 桥（仅桌面形态）
	"mnova_status",
	"mnova_probe_runtime",
	"mnova_process_1d",
	"mnova_prepare_structure_1d",
	"mnova_apply_assignments_1d"
]);

/** D1 空注册；保持函数签名与现有子插件一致。 */
export function apply(_ctx) {
	// D2: const tools = ctx.tools ?? ctx.get?.("tools"); ...
}

export default { name, inject, apply };
