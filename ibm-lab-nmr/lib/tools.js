/**
 * @ibm-lab/nmr 工具注册入口（D2）。
 *
 * 工具清单与 `register-tools.js` 的实现保持一致：
 *   - lab_characterization_submit/preflight/update/complete/recomplete
 *   - lab_nmr_recognize_structure（图片识别 SMILES 回填）
 *   - lab_nmr_simulation_structure / lab_nmr_simulation_run（D2 补齐）
 *   - mnova_status/probe_runtime/process_1d/prepare_structure_1d/apply_assignments_1d
 *
 * `apply` 动态导入注册实现，纯单元测试无需加载宿主 dsh-tools。
 */

export const name = "lab-nmr-tools";

/** `tools` 为宿主工具注册表；核磁任务服务与课题/运行时用于解析参数。 */
export const inject = ["tools", "labNmrTasks", "ibmCore", "ibmRuntime"];

/** D2 必须注册的工具名（顺序仅用于文档与测试）。 */
export const PLANNED_TOOL_NAMES = Object.freeze([
	// 任务登记 / 预检 / 状态 / 完成
	"lab_characterization_submit",
	"lab_characterization_preflight",
	"lab_characterization_update",
	"lab_characterization_complete",
	"lab_characterization_recomplete",
	// 结构图片识别结果回填
	"lab_nmr_recognize_structure",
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

/** D2 注册全部核磁工具；动态导入避免本地纯测试依赖宿主 dsh-tools。 */
export async function apply(ctx) {
	const { registerNmrTools } = await import("./register-tools.js");
	registerNmrTools(ctx);
}

export default { name, inject, apply };
