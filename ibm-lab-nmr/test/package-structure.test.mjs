import assert from "node:assert/strict";
import { test } from "node:test";
import {
	inspectPackage,
	PACKAGE_ROOT,
	REQUIRED_EXPORT_KEYS,
	REQUIRED_PLANNED_TOOLS
} from "../scripts/check-structure.mjs";

test("包结构、exports 与装配配置自检通过", () => {
	const result = inspectPackage(PACKAGE_ROOT);
	assert.deepEqual(result.failures, [], "结构检查不应有失败项");
	assert.equal(result.ok, true);
	assert.equal(result.manifest.name, "@ibm-lab/nmr");
	assert.equal(result.manifest.version, "0.1.0");
});

test("所有公开导出键都有对应文件", () => {
	const { manifest } = inspectPackage(PACKAGE_ROOT);
	for (const key of REQUIRED_EXPORT_KEYS) {
		assert.equal(typeof manifest.exports[key], "string", `缺少 exports[${key}]`);
	}
});

test("D2 工具清单覆盖母包当前缺失的模拟工具", () => {
	const { ok } = inspectPackage(PACKAGE_ROOT);
	assert.equal(ok, true);
	assert.ok(REQUIRED_PLANNED_TOOLS.includes("lab_nmr_simulation_structure"));
	assert.ok(REQUIRED_PLANNED_TOOLS.includes("lab_nmr_simulation_run"));
	assert.ok(REQUIRED_PLANNED_TOOLS.filter((name) => name.startsWith("mnova_")).length >= 5);
});
