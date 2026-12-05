import assert from "node:assert/strict";
import { test } from "node:test";
import {
	NmrCalcError,
	normalizedMol,
	compositionFromIntegrals,
	conversionFromIntegrals,
	endGroupDp,
	substitutionFromIntegrals,
	drugLoadingFromSubstitution
} from "../src/nmr/integration-calc.js";
import { molecularWeightFromFormula, normalizeFormula } from "../src/chemistry.js";

const near = (actual, expected, epsilon = 1e-12) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);

test("积分归一化与共聚组成", () => {
	assert.equal(normalizedMol(6, 2), 3);
	near(compositionFromIntegrals({ aIntegral: 3, aProtons: 3, bIntegral: 6, bProtons: 2 }).value, 0.25);
	const result = compositionFromIntegrals({ aIntegral: 3, aProtons: 3, bIntegral: 3, bProtons: 3 });
	assert.equal(result.sourceKind, "computed");
	assert.match(result.source, /formula\/mass calculation/);
});

test("转化率、端基 DP、取代度与载药量", () => {
	near(conversionFromIntegrals({ polyIntegral: 9, polyProtons: 3, residualIntegral: 1, residualProtons: 1 }).value, 0.75);
	near(endGroupDp({ repeatIntegral: 30, repeatProtons: 3, endGroupIntegral: 2, endGroupProtons: 2 }).value, 10);
	near(substitutionFromIntegrals({ drugIntegral: 2, drugProtons: 2, polymerIntegral: 10, polymerProtons: 10, sitesPerChain: 2 }).value, 50);
	const loading = drugLoadingFromSubstitution({ dsPercent: 50, sitesPerChain: 2, polymerMw: 1000, drugMw: 100 });
	near(loading.value, (100 / 1100) * 100);
	assert.equal(loading.unit, "%");
});

test("非法积分与越界输入抛出 NmrCalcError", () => {
	assert.throws(() => normalizedMol(0, 1), NmrCalcError);
	assert.throws(() => normalizedMol(1, -1), NmrCalcError);
	assert.throws(() => compositionFromIntegrals({ aIntegral: 1, aProtons: 1, bIntegral: 0, bProtons: 1 }), NmrCalcError);
	assert.throws(() => endGroupDp({ repeatIntegral: 1, repeatProtons: 1, endGroupIntegral: 0, endGroupProtons: 1 }), NmrCalcError);
	assert.throws(
		() => substitutionFromIntegrals({ drugIntegral: 20, drugProtons: 1, polymerIntegral: 10, polymerProtons: 1, sitesPerChain: 1 }),
		NmrCalcError
	);
	assert.throws(() => drugLoadingFromSubstitution({ dsPercent: 101, sitesPerChain: 1, polymerMw: 100, drugMw: 10 }), NmrCalcError);
});

test("分子式与分子量计算", () => {
	assert.equal(normalizeFormula("H6C2O"), "C2H6O");
	near(molecularWeightFromFormula("C2H6O"), 46.069, 1e-9);
	near(molecularWeightFromFormula("(C2H4)3"), 84.162, 1e-9);
	assert.throws(() => molecularWeightFromFormula("Xx2"));
});
