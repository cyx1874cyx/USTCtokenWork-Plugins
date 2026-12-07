import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = rel => readFileSync(resolve(root, rel), "utf8");

test("preview.6 母包项目页不再捆绑旧 CharacterizationPanel，核磁与绘图缺失时展示明确状态", () => {
	const projectSource = read("client/src/components-project.js");
	assert.equal(projectSource.includes("components-characterization.js"), false);
	assert.match(projectSource, /projectPanelFor\("characterization"\)/);
	assert.match(projectSource, /projectPanelFor\("plotting"\)/);
	assert.match(projectSource, /projectPanelFor\("literature"\)/);
	assert.match(projectSource, /@ibm-lab\/nmr/);
	assert.match(projectSource, /@ibm-lab\/plotting/);
});

test("preview.6 母包工作台与样式表不再捆绑已拆分子插件的旧页面与旧 CSS", () => {
	const workbenchSource = read("client/src/workbench.js");
	assert.equal(workbenchSource.includes("components-reagents.js"), false);
	assert.match(workbenchSource, /@ibm-lab\/reagents/);

	const stylesSource = read("client/src/styles.js");
	assert.equal(stylesSource.includes("nmr.css.js"), false);
	assert.equal(stylesSource.includes("plotting.css.js"), false);
	assert.equal(stylesSource.includes("reagents.css.js"), false);
});
