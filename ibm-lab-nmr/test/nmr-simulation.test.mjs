import assert from "node:assert/strict";
import { test } from "node:test";
import { simulationStructure } from "../lib/nmr-simulation.js";
import {
	SIMULATION_SOLVENTS,
	simulationParameters,
	letterLabel,
	simulateLines,
	simulationJcamp,
	simulationSvg
} from "../src/nmr/simulation.js";

test("模拟参数校验与默认值", () => {
	const p = simulationParameters({});
	assert.equal(p.nucleus, "1H");
	assert.equal(p.solvent, "CDCl3");
	assert.equal(p.frequencyMHz, 400);
	assert.equal(p.scans, 16);
	assert.equal(p.includeExchangeable, false);

	const carbon = simulationParameters({ nucleus: "13C" });
	assert.equal(carbon.frequencyMHz, 100);

	assert.throws(() => simulationParameters({ nucleus: "19F" }));
	assert.throws(() => simulationParameters({ solvent: "H2O" }));
	assert.throws(() => simulationParameters({ scans: 1.5 }));
	assert.throws(() => simulationParameters({ frequencyMHz: 5 }));
	assert.throws(() => simulationParameters({ linewidthHz: 0 }));
	assert.ok(SIMULATION_SOLVENTS.includes("DMSO-d6"));
});

test("环境编号按字母序列生成", () => {
	assert.equal(letterLabel(0), "a");
	assert.equal(letterLabel(25), "z");
	assert.equal(letterLabel(26), "aa");
	assert.equal(letterLabel(27), "ab");
	assert.equal(letterLabel(51), "az");
	assert.equal(letterLabel(52), "ba");
});

test("一阶谱线模拟展开多重峰并保留峰型面积", () => {
	const result = simulateLines(
		[
			{ label: "a", ppm: 3.5, area: 3, jHz: 7, weights: [1, 2, 1] },
			{ label: "b", ppm: 1.2, area: 3 }
		],
		{ frequencyMHz: 400, linewidthHz: 1.5 }
	);
	assert.ok(result.low <= -1);
	assert.ok(result.high >= 13);
	assert.equal(result.components.length, 4);
	assert.ok(result.points.length >= 8193);
	assert.ok(result.points.every(([ppm, intensity]) => Number.isFinite(ppm) && Number.isFinite(intensity) && intensity >= 0));
	const totalArea = result.components.reduce((sum, c) => sum + c.area, 0);
	assert.ok(Math.abs(totalArea - 6) < 1e-9);
	assert.throws(() => simulateLines([], {}));
	assert.throws(() => simulateLines([{ label: "a", ppm: Number.NaN, area: 1 }], {}));
});

function sampleResult() {
	const spectrum = simulateLines([{ label: "a", ppm: 3.5, area: 2 }], { frequencyMHz: 400, linewidthHz: 1.2 });
	return {
		formula: "C2H6O",
		parameters: simulationParameters({ frequencyMHz: 400, linewidthHz: 1.2 }),
		peaks: [{ label: "a", ppm: 3.5 }],
		spectrum
	};
}

test("JCAMP 导出包含必需头部与数据点", () => {
	const jcamp = simulationJcamp(sampleResult());
	assert.ok(jcamp.startsWith("##TITLE=SIMULATED NMR - C2H6O"));
	assert.ok(jcamp.includes("##JCAMP-DX=5.00"));
	assert.ok(jcamp.includes("##.OBSERVE NUCLEUS=1H"));
	assert.ok(jcamp.includes("##NPOINTS=32768"));
	assert.ok(jcamp.trimEnd().endsWith("##END="));
	assert.ok(jcamp.split("\n").length > 100);
});

test("SVG 导出包含峰标签与模拟谱声明", () => {
	const svg = simulationSvg(sampleResult());
	assert.ok(svg.startsWith("<svg "));
	assert.ok(svg.includes("模拟谱 / SYNTHETIC"));
	assert.ok(svg.includes(">a 3.50<"));
	assert.ok(svg.includes("δ / ppm"));
});

test("结构图片不能直接用于模拟谱，但有 SMILES 时回退到 SMILES", async () => {
	const service = {
		ctx: { ibmCore: { getProject: (id) => ({ id }) } },
		get: () => null,
		filePath: async () => "unused.png"
	};
	await assert.rejects(
		simulationStructure(service, { projectId: "proj-1", structurePath: "structure.png" }),
		/read_image.*lab_nmr_recognize_structure/
	);
	const result = await simulationStructure(service, {
		projectId: "proj-1",
		structurePath: "structure.png",
		smiles: "CCO"
	});
	assert.equal(result.result.formula, "C2H6O");
});
