// 宿主侧栏左下角的「科研模式」入口：位于账户行上方（sidebar.footer.action 在
// settingsArea 之前渲染）。只负责写模式开关，工作台由母包客户端按同一开关挂载。
import React, { useState } from "react";
import { setMode } from "./mode.js";

const h = React.createElement;

function FlaskIcon({ size = 19 }) {
	return h("svg", {
		viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor",
		strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
	}, h("path", { d: "M9 3h6M10 3v6L5 18a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8" }));
}

// 工作台由母包挂载：带 lab.workbench 槽位的宿主走槽位，学校官网安装包的
// 官方 AppFrame 则由母包顶替 root 入口。入口能渲染但点击无效，通常意味着
// 母插件客户端未激活；这里留一条明确诊断，避免再次出现「点了没反应」的无声失败。
function reportMissingWorkbench() {
	if (typeof document === "undefined") return;
	const started = Date.now();
	let seen = false;
	const check = () => {
		seen = seen || Boolean(document.querySelector(".ib-wb"));
		// 只要工作台出现过（随后被用户切回普通模式），就不是挂载失败。
		if (seen) return;
		// 工作台首次挂载包含会话/资源槽渲染，慢机器可能超过 1.5 秒；给足窗口再报。
		if (Date.now() - started < 4000) { setTimeout(check, 250); return; }
		const hostReady = globalThis.__ibmLabWorkbenchHost === true;
		console.error(hostReady
			? "[iBM Lab] 科研模式工作台渲染失败，请查看上方的客户端错误。"
			: "[iBM Lab] 科研模式工作台未挂载：母插件 dsh-lab-agent 客户端未激活，请确认插件已启用并重启应用。");
	};
	setTimeout(check, 800);
}

export function ResearchLauncher({ wide = true, t }) {
	const [hover, setHover] = useState(false);
	const title = t("researchMode"), hint = t("researchModeHint");
	const enter = () => {
		setMode("research");
		reportMissingWorkbench();
	};
	if (!wide) {
		return h("button", {
			type: "button", title, "aria-label": title, "data-ibm-research-launcher": "",
			onClick: enter,
			onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false),
			style: {
				display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36,
				border: 0, borderRadius: 9, padding: 0, cursor: "pointer", font: "inherit",
				background: hover ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
				color: "var(--dsw-alias-label-secondary)",
			},
		}, h(FlaskIcon, { size: 18 }));
	}
	return h("button", {
		type: "button", title, "aria-label": title, "data-ibm-research-launcher": "",
		onClick: enter,
		onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false),
		style: {
			display: "flex", alignItems: "center", gap: 10, width: "calc(100% - 16px)",
			margin: "2px 8px 4px", boxSizing: "border-box", padding: "6px 8px",
			border: 0, borderRadius: 8, cursor: "pointer", font: "inherit", textAlign: "left",
			background: hover ? "var(--dsw-alias-interactive-bg-hover)" : "transparent",
			color: "var(--dsw-alias-label-primary)",
		},
	},
	h("span", { style: { display: "flex", color: "var(--dsw-alias-state-business-primary)" } }, h(FlaskIcon)),
	h("span", { style: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.3 } },
		h("span", { style: { fontSize: 14, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, title),
		h("span", { style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, hint)));
}

export function registerResearchLauncher(ctx, t) {
	return ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
		name: "sidebar.footer.action",
		id: "ibm-lab-research-launcher",
		order: 20,
	}, (props) => h(ResearchLauncher, { ...props, t })));
}