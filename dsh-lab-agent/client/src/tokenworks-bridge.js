import { registerResearchLauncher } from "./tokenworks-launcher.js";
import { setMode } from "./mode.js";

const skin = Symbol.for("ibm.lab.host-skin");
const messages = {
	zh: { researchMode: "科研模式", researchModeHint: "打开 iBM Lab 科研工作台" },
	en: { researchMode: "Research mode", researchModeHint: "Open the iBM Lab workbench" }
};

export function installTokenworksBridge(ctx) {
	if (globalThis[skin] === "tokenworks") return;
	const previous = globalThis[skin];
	globalThis[skin] = "tokenworks";
	setMode("normal");
	const disposeLocale = ctx.locale.register("ibm.workbench", messages);
	const disposeLauncher = registerResearchLauncher(ctx, ctx.locale.bind("ibm.workbench"));
	return () => {
		disposeLauncher?.();
		disposeLocale?.();
		if (previous === undefined) delete globalThis[skin];
		else globalThis[skin] = previous;
	};
}
