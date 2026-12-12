import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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

test("preview.6 母包不再保留未挂载的旧绘图实现副本", () => {
	const legacy = [
		"lib/plot-records.js",
		"lib/plot-workspace.js",
		"lib/plot-images.js",
		"lib/plot-layouts.js",
		"lib/plotting-tool.js",
		"src/plot/refinement.js",
		"src/plot/consistency.js",
		"client/src/components-plotting.js",
		"client/src/components-characterization.js",
		"client/src/plot-editor-controls.js",
		"client/src/plot-native-scene.js"
	];
	for (const rel of legacy) assert.equal(existsSync(resolve(root, rel)), false, rel);
	const pkg = JSON.parse(read("package.json"));
	assert.equal("./plot-records" in pkg.exports, false);
	assert.equal("./plot/*" in pkg.exports, false);
	assert.match(read("lib/origin-mcp.js"), /lab-origin-mcp/);
	// 记录 schema 仍在母包：project-files / characterization / nmr-intake 需要校验同一 storage 契约。
	for (const rel of ["src/plot/models.js", "src/plot/workspace.js", "src/plot/editor.js", "src/plot/image.js", "src/plot/layout.js"]) assert.equal(existsSync(resolve(root, rel)), true, rel);
});
