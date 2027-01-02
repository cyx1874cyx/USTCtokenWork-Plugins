/** Python 科研绘图工作台，Origin 仅用于可选工程导出。 */

export const PLOTTING_PACKAGE = Object.freeze({
	id: "plotting",
	package: "@ibm-lab/plotting",
	version: "0.2.0",
	stage: "M18-plot-studio"
});

export const PLANNED_ENTRIES = Object.freeze([
	"@ibm-lab/plotting/plot-records",
	"@ibm-lab/plotting/plot/index",
	"@ibm-lab/plotting/plot/progress",
	"@ibm-lab/plotting/plot/presets",
	"@ibm-lab/plotting/plot/templates",
	"@ibm-lab/plotting/plot/plan",
	"@ibm-lab/plotting/plot/export",
	"@ibm-lab/plotting/plot/artifacts",
	"@ibm-lab/plotting/plot/onboarding",
	"@ibm-lab/plotting/plot-runtime-progress",
	"@ibm-lab/plotting/origin-mcp",
	"@ibm-lab/plotting/origin-diagnostics",
	"@ibm-lab/plotting/tools"
]);

export const name = "lab-plotting";

export const inject = [];

import { mount } from './studio/host.js';

export function apply(ctx) {
	mount(ctx);
}
