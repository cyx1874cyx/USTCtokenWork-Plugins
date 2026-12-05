/**
 * @ibm-lab/plotting 0.1.0 包入口。
 *
 * E3 已迁入前端科研绘图面板与客户端注册，E4 已提供 Origin 本机桥接诊断；
 * Cordis 实际挂载点仍等待 A4/A5 定稿。
 */

export const PLOTTING_PACKAGE = Object.freeze({
	id: "plotting",
	package: "@ibm-lab/plotting",
	version: "0.1.0",
	stage: "E4-diagnostics"
});

export const PLANNED_ENTRIES = Object.freeze([
	"@ibm-lab/plotting/plot-records",
	"@ibm-lab/plotting/plot/index",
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
