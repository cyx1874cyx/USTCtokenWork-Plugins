import { createElement as h } from "react";
import { registerProjectPanel } from "dsh-lab-agent/client-sdk";
import { buildDescriptors } from "../../lib/remote-contract.js";
import { LiteratureProjectPanel } from "./project-panel.js";
import { registerReaderTab } from "./reader/reader-tab.js";
import { registerLiteratureEntry } from "./tokenworks-literature-pane.js";
import { NS, dictionaries } from "./tokenworks-locale.js";
import { litOnboardingCss } from "./lit-onboarding.css.js";

export const inject = ["remote", "sidebarRightTabs", "slots", "sessions"];

export async function apply(ctx) {
	const unmount = await ctx.remote.$mount({ package: "@ibm-lab/literature", descriptors: buildDescriptors() });
	ctx.effect(() => unmount, "literature.remote");
	ctx.effect(() => {
		if (typeof document === "undefined" || !document.head) return () => {};
		const style = document.createElement("style");
		style.dataset.pluginCss = "ibm-lab-literature-onboarding";
		style.textContent = litOnboardingCss;
		document.head.appendChild(style);
		return () => style.remove();
	}, "literature.onboarding-css");
	registerReaderTab(ctx);
	ctx.effect(() => registerProjectPanel({ id: "literature", label: "文献资料", render: props => h(LiteratureProjectPanel, { ...props, sessionList: ctx.sessions.list }) }), "literature.panel");
	ctx.inject(["remote.lab", "accountMenuEntries", "sessions", "sidebarRight", "locale"], surface => {
		surface.effect(() => surface.locale.register(NS, dictionaries));
		const call = async (method, request) => {
			const result = request === undefined ? await surface.remote.lab[method]() : await surface.remote.lab[method](request);
			if (!result.ok) throw new Error(result.error?.message || result.error?.code || method);
			return result.value;
		};
		registerLiteratureEntry(surface, call, surface.locale.bind(NS));
	});
}
