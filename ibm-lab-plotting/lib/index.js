/**
 * @ibm-lab/plotting 包入口。
 *
 * E3 已迁入前端科研绘图面板与客户端注册，E4 已提供 Origin 本机桥接诊断；
 * E5 增加四阶段进度、启动检测与本地即时预览；E6 增加期刊模板、导出设置与
 * 产物版本索引；E7 增加插件内自包含新手指引；E8 改为
 * 数据预处理 → 图型与模板 → 微调三步流程，并由 AI 方案直接生成带样式的初稿；
 * E9 在初稿后自动由受限视觉 Agent 读图并按课题组规范整理版式。
 */

export const PLOTTING_PACKAGE = Object.freeze({
	id: "plotting",
	package: "@ibm-lab/plotting",
	version: "0.1.13",
	stage: "E9-auto-arrange"
});

export const PLANNED_ENTRIES = Object.freeze([
	"@ibm-lab/plotting/plot-records",
	"@ibm-lab/plotting/plot/index",
	"@ibm-lab/plotting/plot/progress",
	"@ibm-lab/plotting/plot/presets",
	"@ibm-lab/plotting/plot/templates",
	"@ibm-lab/plotting/plot/plan",
	"@ibm-lab/plotting/plot/export",
	"@ibm-lab/plotting/plot/artifacts",
	"@ibm-lab/plotting/plot/onboarding",
	"@ibm-lab/plotting/plot-runtime-progress",
	"@ibm-lab/plotting/origin-mcp",
	"@ibm-lab/plotting/origin-diagnostics",
	"@ibm-lab/plotting/tools"
]);

export const name = "lab-plotting";

export const inject = [];

/** 挂载点等 A4/A5 定稿；当前入口不注册服务、工具或客户端模块。 */
export function apply() {
	return undefined;
}
