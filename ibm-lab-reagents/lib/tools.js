import { defineTool } from "@deepseek-ai/dsh-tools";
import { createReagentSearchToolDefinition, formatReagentSearchSummary } from "./tool-core.js";

export { createReagentSearchToolDefinition, formatReagentSearchSummary };

export const name = "lab-reagents-tools";
export const inject = ["tools", "labReagents"];

export function apply(ctx) {
	const tools = ctx.tools ?? ctx.get?.("tools");
	const labReagents = ctx.labReagents ?? ctx.get?.("labReagents");
	if (!tools || !labReagents || typeof tools.register !== "function") return;
	const dispose = tools.register(defineTool(createReagentSearchToolDefinition(labReagents)));
	if (typeof dispose === "function") ctx.effect(() => dispose);
}
