import assert from "node:assert/strict";
import { test } from "node:test";
import {
	NMR_STATUSES,
	NMR_TRANSITIONS,
	IMMUTABLE_FIELDS,
	canTransitNmr,
	integralSchema,
	nmrDatasetSchema
} from "../src/nmr/models.js";

test("数据集状态机只允许既定迁移", () => {
	assert.deepEqual(NMR_STATUSES, ["prepared", "under-review", "approved-written", "visually-verified"]);
	assert.equal(canTransitNmr("prepared", "under-review"), true);
	assert.equal(canTransitNmr("under-review", "approved-written"), true);
	assert.equal(canTransitNmr("approved-written", "visually-verified"), true);
	assert.equal(canTransitNmr("visually-verified", "prepared"), true);
	assert.equal(canTransitNmr("prepared", "approved-written"), false);
	assert.equal(canTransitNmr("approved-written", "under-review"), false);
	assert.equal(canTransitNmr("unknown", "prepared"), false);
	assert.deepEqual([...IMMUTABLE_FIELDS], ["fidPath", "structurePath", "createdAt"]);
	for (const [from, targets] of Object.entries(NMR_TRANSITIONS)) {
		for (const to of targets) assert.ok(NMR_STATUSES.includes(from) && NMR_STATUSES.includes(to), `${from} -> ${to}`);
	}
});

test("数据集 schema 填充默认值并拒绝非法积分", () => {
	const row = nmrDatasetSchema.parse({
		id: "ds-1",
		name: "test",
		fidPath: "fid/1",
		createdAt: "2026-12-05T00:00:00.000Z",
		updatedAt: "2026-12-05T00:00:00.000Z"
	});
	assert.equal(row.nucleus, "1H");
	assert.equal(row.status, "prepared");
	assert.deepEqual(row.draftIntegrals, []);
	assert.deepEqual(row.approvedIntegrals, []);
	assert.deepEqual(row.results, {});

	assert.throws(() =>
		nmrDatasetSchema.parse({
			id: "ds-1",
			name: "test",
			fidPath: "fid/1",
			status: "done",
			createdAt: "2026-12-05T00:00:00.000Z",
			updatedAt: "2026-12-05T00:00:00.000Z"
		})
	);
	assert.throws(() => integralSchema.parse({ peak: "1.2", integral: -1, protons: 1, assignment: "CH3" }));
	assert.deepEqual(
		integralSchema.parse({ peak: "1.2", ppm: 1.2, integral: 3, protons: 3, assignment: "CH3", notes: "ok" }),
		{ peak: "1.2", ppm: 1.2, integral: 3, protons: 3, assignment: "CH3", notes: "ok" }
	);
});
