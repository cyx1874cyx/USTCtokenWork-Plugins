import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectStructure } from "../src/nmr/structure-worker.js";

test("SMILES 结构解析出分子式、环境与结构图", async () => {
	const result = await inspectStructure({ source: "CCO", format: "smiles" });
	assert.equal(result.synthetic, true);
	assert.equal(result.formula, "C2H6O");
	assert.ok(Math.abs(result.molecularWeight - 46.068) < 0.01);
	assert.equal(result.environments.length, 3);
	assert.deepEqual(result.environments.map((item) => item.id), ["a", "b", "c"]);
	assert.equal(result.environments[0].area, 3);
	assert.equal(result.environments[1].area, 2);
	assert.equal(result.environments[2].exchangeable, true);
	assert.ok(result.structureSvg.startsWith("<svg"));
	assert.ok(result.concentrationMm > 0);
	assert.equal(result.peaks, undefined);
});

test("峰模型补齐后生成模拟谱、未建模环境与警告", async () => {
	const result = await inspectStructure({
		source: "CCO",
		format: "smiles",
		parameters: { frequencyMHz: 400, linewidthHz: 1.2 },
		peakModel: {
			provenance: "unit-test",
			peaks: [
				{ environmentId: "a", ppm: 1.2, multiplicity: "t", jHz: 7, evidence: "CH3 与 CH2 偶合" },
				{ environmentId: "b", ppm: 3.6, multiplicity: "q", jHz: 7, evidence: "CH2 与 CH3 偶合" }
			]
		}
	});
	assert.equal(result.peaks.length, 2);
	assert.equal(result.unresolved.length, 1);
	assert.equal(result.unresolved[0].label, "c");
	assert.ok(result.warnings.length >= 4);
	assert.ok(result.warnings[0].includes("模拟谱"));
	assert.ok(result.spectrum.points.length >= 8193);
	assert.ok(result.svg.includes("模拟谱 / SYNTHETIC"));
});

test("拒绝多分子与不完整结构", async () => {
	await assert.rejects(inspectStructure({ source: "CCO.CC", format: "smiles" }), /单个、连接完整/);
	await assert.rejects(inspectStructure({ source: "not-a-structure", format: "smiles" }), /结构读取失败/);
});

test("峰模型必须注明来源并校验环境编号", async () => {
	await assert.rejects(
		inspectStructure({ source: "CCO", format: "smiles", peakModel: { provenance: " ", peaks: [] } }),
		/峰模型必须注明来源/
	);
	await assert.rejects(
		inspectStructure({
			source: "CCO",
			format: "smiles",
			peakModel: {
				provenance: "unit-test",
				peaks: [{ environmentId: "zz", ppm: 1.2, multiplicity: "s", jHz: 0, evidence: "x" }]
			}
		}),
		/环境编号无效/
	);
	await assert.rejects(
		inspectStructure({
			source: "CCO",
			format: "smiles",
			peakModel: {
				provenance: "unit-test",
				peaks: [{ environmentId: "a", ppm: 1.2, multiplicity: "t", jHz: 0, evidence: "x" }]
			}
		}),
		/峰位、多重性或 J 值无效/
	);
});
