import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as contracts from "../lib/contracts.js";

const motherManifestPath = fileURLToPath(new URL("../../dsh-lab-agent/package.json", import.meta.url));
const motherManifest = JSON.parse(readFileSync(motherManifestPath, "utf8"));
const packageManifest = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8"));

/** 母包 exports 既有字符串，也有 {default} 条件导出；两种都算公开。 */
function hasMotherExport(specifier) {
	const subpath = "." + specifier.slice("dsh-lab-agent".length);
	const target = motherManifest.exports?.[subpath];
	return typeof target === "string" ||
		(target !== null && typeof target === "object" && typeof target.default === "string");
}

test("接管契约固定为 labNmrTasks + characterization override", () => {
	assert.equal(contracts.PACKAGE_NAME, "@ibm-lab/nmr");
	assert.equal(contracts.PLUGIN_VERSION, "0.1.0");
	assert.equal(contracts.PLUGIN_ID, "nmr");
	assert.equal(contracts.TASK_KIND, "nmr");
	assert.equal(contracts.SERVICE_NAME, "labNmrTasks");
	assert.equal(contracts.OVERRIDE_PANEL_ID, "characterization");
	assert.equal(contracts.NMR_DOMAIN, "lab_nmr");
	assert.equal(contracts.LEGACY_DOMAIN, "lab_characterization");
});

test("旧导出清理目标与母包兼容窗口符合 D1 方案", () => {
	assert.equal(contracts.LEGACY_EXPORTS_CLEANUP_TARGET, "0.10.0-preview.6");
	assert.equal(contracts.MOTHER_PEER_RANGE, ">=0.10.0-preview.1 <0.11.0");
	assert.equal(contracts.TYPERT_PEER_RANGE, ">=0.1.5-rc.1 <0.3.0");
	assert.equal(packageManifest.peerDependencies["dsh-lab-agent"], contracts.MOTHER_PEER_RANGE);
	assert.equal(packageManifest.peerDependencies["@deepseek-ai/dsh-typert-protocol"], contracts.TYPERT_PEER_RANGE);
	assert.deepEqual([...contracts.TASK_STATUSES], ["draft", "queued", "running", "completed", "failed"]);
	assert.deepEqual(
		[...contracts.DATASET_STATUSES],
		["prepared", "under-review", "approved-written", "visually-verified"]
	);
});

test("preview.6 前依赖的母包导出仍然存在", () => {
	for (const spec of contracts.LEGACY_MOTHER_EXPORTS) {
		assert.ok(hasMotherExport(spec), `${spec} 应仍是公开导出`);
	}
});

test("复用 ketcher / 旧域所需的母包导出仍在 exports 中（A3 契约）", () => {
	for (const spec of contracts.REQUIRED_MOTHER_EXPORTS) {
		assert.ok(hasMotherExport(spec), `${spec} 应保持公开`);
	}
});
