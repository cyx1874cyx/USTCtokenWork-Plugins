import assert from "node:assert/strict";
import { test } from "node:test";
import { taskPrompt, taskSchema } from "../src/task-schema.js";
import { journalDataFromSimulation, normalizeJournalData } from "../lib/journal.js";

function baseTask() {
	return {
		id: "task-1",
		projectId: "proj-1",
		kind: "nmr",
		title: "乙醇",
		date: "2026-12-05",
		inputPath: "fid",
		structurePath: "ethanol.mol",
		instructions: "分析",
		status: "completed",
		attempt: 1,
		createdAt: "2026-12-05T12:00:00.000Z",
		updatedAt: "2026-12-05T12:00:00.000Z"
	};
}

test("峰表归一化支持常用别名并保留来源", () => {
	const data = normalizeJournalData({
		peaks: [
			{ ppm: 3.65, splitting: "Quartet", couplingHz: ["7.0"], area: 2 },
			{ shift: 1.23, multiplicity: "t", j: 7, hydrogens: 3 }
		],
		solvent: "CDCl3",
		frequency: "400"
	}, {
		nucleus: "1H",
		source: "measured",
		now: "2026-12-05T12:00:00.000Z"
	});
	assert.equal(data.nucleus, "1H");
	assert.equal(data.solvent, "CDCl3");
	assert.equal(data.frequencyMHz, 400);
	assert.equal(data.peaks.length, 2);
	assert.equal(data.peaks[0].multiplicity, "q");
	assert.deepEqual(data.peaks[0].jHz, [7]);
	assert.equal(data.source, "measured");
	assert.equal(data.updatedAt, "2026-12-05T12:00:00.000Z");
	const fallback = normalizeJournalData({ peaks: [{ ppm: 1 }], solvent: "", nucleus: "" }, { solvent: "CD3OD" });
	assert.equal(fallback.nucleus, "1H");
	assert.equal(fallback.solvent, "CD3OD");
});

test("峰表归一化拒绝空表、坏位移与无效积分", () => {
	assert.throws(() => normalizeJournalData({ peaks: [] }), /至少/);
	assert.throws(() => normalizeJournalData({ peaks: [{ ppm: Number.NaN }] }), /第 1 个峰/);
	assert.throws(() => normalizeJournalData({ peaks: [{ ppm: 1.2, integral: 0 }] }), /积分/);
	assert.throws(() => normalizeJournalData({ nucleus: "19F", peaks: [{ ppm: 1 }] }), /仅支持/);
});

test("任务 schema 保存期刊峰表并拒绝非法值", () => {
	const row = taskSchema.parse({
		...baseTask(),
		journalData: {
			nucleus: "1H",
			solvent: "CDCl3",
			frequencyMHz: 400,
			peaks: [{ shiftPpm: 1.23, multiplicity: "t", jHz: [7], integral: 3 }],
			source: "measured",
			updatedAt: "2026-12-05T12:00:00.000Z"
		}
	});
	assert.equal(row.journalData.peaks[0].shiftPpm, 1.23);
	assert.throws(() => taskSchema.parse({ ...baseTask(), journalData: { peaks: [] } }));
});

test("模拟谱结果登记为 simulation 峰表并保留 dd 的两个 J", () => {
	const data = journalDataFromSimulation({
		parameters: { nucleus: "1H", solvent: "CDCl3", frequencyMHz: 400 },
		peaks: [
			{ label: "a", ppm: 3.65, area: 2, multiplicity: "q", jHz: 7, extraJHz: 0 },
			{ label: "b", ppm: 1.23, area: 3, multiplicity: "dd", jHz: 8.1, extraJHz: 1.9 }
		]
	});
	assert.equal(data.source, "simulation");
	assert.equal(data.peaks.length, 2);
	assert.deepEqual(data.peaks[1].jHz, [8.1, 1.9]);
	assert.equal(data.peaks[0].integral, 2);
});

test("任务提示要求 journalData.integral 使用氢原子数而非 Mnova 归一化面积", () => {
	const prompt = taskPrompt({ ...baseTask(), status: "queued", inputPath: "fid", structurePath: "ethanol.mol" });
	assert.match(prompt, /integral 使用结构对应的氢原子数 nH/);
	assert.match(prompt, /不是 Mnova 归一化面积/);
});
