import { injectStyle, registerProjectPanel, registerWorkbenchModule } from "dsh-lab-agent/client-sdk";
import { PlottingPanel } from "./studio/view.js";
import { css } from "./studio/style.js";

export const inject = [];

/**
 * 母插件工作台目前仍为 plotting 渲染 Project 内的课题页签。
 * 这里不重复挂完整面板：实际页面由 registerProjectPanel 接管，
 * workbench 模块只覆盖导航元数据，避免出现第二个科研绘图面板。
 */
function PlottingWorkbenchSeat() {
	return null;
}

export function apply(ctx) {
	ctx.effect(() => injectStyle("ib-plotting-plugin-styles", css), "plotting.css");
	ctx.effect(() => registerProjectPanel({
		id: "plotting",
		pluginId: "plotting",
		label: "科研绘图",
		render: PlottingPanel
	}), "plotting.project-panel");
	ctx.effect(() => registerWorkbenchModule({
		id: "plotting",
		pluginId: "plotting",
		label: "科研绘图",
		icon: "chart",
		caption: "Python 科研绘图、AI 局部修改与导出",
		order: 50,
		override: true,
		render: PlottingWorkbenchSeat
	}), "plotting.workbench");
}
