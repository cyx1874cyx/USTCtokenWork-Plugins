/**
 * @ibm-lab/nmr 客户端入口（D3）。
 *
 * 课题页通过 `registerProjectPanel` 接管 id=characterization 的核磁面板：
 * 母包 components-project.js 会优先渲染该注册项，并把 projectId / call /
 * nmrRows / onOpenConversation / onSubmitTask 传给 render —— 这是会话回调的
 * 唯一来源，不能依赖工作台模块注册。
 *
 * 所有共享 UI（h、Ketcher、图标、右键菜单、EntryConversationButton、桌面动作）
 * 只从 `dsh-lab-agent/client-sdk` 公开导出获取，不深引用母包 client/src。
 * EntryConversationButton 维持 open-only：没有 sessionId 时不可点击，不做身份跳转。
 */

import { injectStyle, registerProjectPanel } from "dsh-lab-agent/client-sdk";
import { NmrPanel } from "./components-nmr.js";
import { nmrCss } from "./nmr.css.js";
import { nmrProgressCss } from "./progress/nmr-progress.css.js";

export const inject = [];

export function apply(ctx) {
	ctx.effect(() => injectStyle("ib-nmr-plugin-styles", nmrCss), "nmr.client.css");
	ctx.effect(() => injectStyle("ib-nmr-progress-styles", nmrProgressCss), "nmr.client.progress.css");
	ctx.effect(
		() => registerProjectPanel({
			id: "characterization",
			pluginId: "nmr",
			override: true,
			render: NmrPanel
		}),
		"nmr.client.panel"
	);
}
