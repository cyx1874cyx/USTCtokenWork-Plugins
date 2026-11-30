import { h } from "./h.js";

const ID = "dsh-lab-agent/webvpn";
const title = () => "已停用的标签";

export function registerRetiredWebVpnTab(ctx) {
	// 保留历史会话中的类型和标题派发键，让恢复的标签可以正常关闭。
	ctx.effect(() => ctx.sidebarRightTabs.register({
		id: ID,
		kind: "lab-webvpn",
		title
	}), "iBM retired sidebar tab");
	ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
		name: "sidebar.right.pane.tab",
		key: ID
	}, () => h("p", null, "此标签已停用，可以关闭。"))), "iBM retired sidebar tab body");
	ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab.title", () => ctx.slots.register({
		name: "sidebar.right.pane.tab.title",
		key: ID
	}, title)), "iBM retired sidebar tab title");
}
