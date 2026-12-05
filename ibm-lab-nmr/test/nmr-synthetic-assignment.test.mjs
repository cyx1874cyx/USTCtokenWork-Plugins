import assert from "node:assert/strict";
import { test } from "node:test";
import { syntheticAssignmentPlan } from "../src/nmr/synthetic-assignment.js";

function result() {
	return {
		parameters: { nucleus: "1H", linewidthHz: 1.5, frequencyMHz: 400 },
		peaks: [
			{ label: "a", ppm: 1.2, attachedAtomIds: [1] },
			{ label: "b", ppm: 3.6, attachedAtomIds: [2] }
		]
	};
}

function analysis() {
	return {
		status: "ok",
		operation: "prepare_structure_1d",
		job_id: "job-1",
		atoms: [
			{ index: 1, non_equivalent_h_indices: [0] },
			{ index: 2, non_equivalent_h_indices: [1] }
		],
		multiplets: [
			{ uuid: "m1", ppm: 1.21, range_min_ppm: 1.2, range_max_ppm: 1.22 },
			{ uuid: "m2", ppm: 3.61, range_min_ppm: 3.6, range_max_ppm: 3.62 }
		]
	};
}

test("模拟谱峰与 Mnova 多重峰一一对应时生成标峰计划", () => {
	const plan = syntheticAssignmentPlan(result(), analysis());
	assert.equal(plan.synthetic, true);
	assert.equal(plan.source_job_id, "job-1");
	assert.equal(plan.assignments.length, 2);
	assert.deepEqual(plan.unresolved, []);
	assert.deepEqual(plan.unmatchedEnvironments, []);
	const [first, second] = plan.assignments;
	assert.equal(first.atom_index, 1);
	assert.equal(first.h_index, 0);
	assert.equal(first.multiplet_uuid, "m1");
	assert.equal(second.atom_index, 2);
	assert.equal(second.h_index, 1);
	assert.equal(second.confidence, "medium");
});

test("无法匹配或 Mnova 结果无效时拒绝生成", () => {
	assert.throws(() => syntheticAssignmentPlan(result(), { ...analysis(), status: "failed" }));
	assert.throws(() => syntheticAssignmentPlan(result(), { ...analysis(), operation: "process_1d" }));

	const ambiguous = analysis();
	ambiguous.multiplets.push({ uuid: "m3", ppm: 1.2, range_min_ppm: 1.19, range_max_ppm: 1.21 });
	const plan = syntheticAssignmentPlan(result(), ambiguous);
	assert.equal(plan.assignments.length, 1);
	assert.equal(plan.unmatchedEnvironments.length, 1);
	assert.equal(plan.unresolved.length, 2);

	const noAtoms = analysis();
	noAtoms.atoms = [];
	noAtoms.multiplets = [];
	assert.throws(() => syntheticAssignmentPlan(result(), noAtoms));
});
