/**
 * @ibm-lab/plotting 0.1.0 包入口。
 *
 * E2 已迁入绘图记录服务、Agent 工具、Origin MCP 入口和 src/plot 共享模型；
 * Cordis 实际挂载点与客户端面板接管仍等待 A4/A5 定稿。
 */

export const PLOTTING_PACKAGE = Object.freeze({
	id: "plotting",
	package: "@ibm-lab/plotting",
	version: "0.1.0",
	stage: "E2-backend"
});

export const PLANNED_ENTRIES = Object.freeze([
	"@ibm-lab/plotting/plot-records",
	"@ibm-lab/plotting/plot/index",
	"@ibm-lab/plotting/origin-mcp",
	"@ibm-lab/plotting/tools"
]);

export const name = "lab-plotting";

export const inject = [];

/** 挂载点等 A4/A5 定稿；当前入口不注册服务、工具或客户端模块。 */
export function apply() {
	return undefined;
}
