import { injectStyle, registerWorkbenchModule } from "dsh-lab-agent/client-sdk";
import { ReagentPanel } from "./reagents-panel.js";
import { reagentsCss } from "./reagents.css.js";
import { reagentsOnboardingCss } from "./reagents-onboarding.css.js";

export const inject = [];

export function apply(ctx) {
	ctx.effect(() => injectStyle("ib-reagents-plugin-styles", reagentsCss), "reagents.css");
	ctx.effect(() => injectStyle("ib-reagents-onboarding-styles", reagentsOnboardingCss), "reagents.onboarding.css");
	ctx.effect(() => registerWorkbenchModule({
		id: "reagents",
		pluginId: "reagents",
		label: "试剂管理",
		icon: "flask",
		caption: "化学试剂、生物试剂与细胞清单检索",
		order: 30,
		override: true,
		render: ReagentPanel
	}), "reagents.workbench");
}
