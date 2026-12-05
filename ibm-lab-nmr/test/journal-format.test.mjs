import assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatJournal,
	formatJournalDataset,
	formatSolvent,
	normalizeMultiplicity,
	normalizeNucleus,
	normalizeJournalPeak,
	sortJournalPeaks
} from "../src/journal/format.js";

const protonPeaks = [
	{ shiftPpm: 1.23, multiplicity: "t", jHz: [7], integral: 3 },
	{ shiftPpm: 3.65, multiplicity: "q", jHz: [7], integral: 2 }
];

test("1H 期刊文本包含频率、溶剂、位移、多重度、J 与积分并按高到低排序", () => {
	assert.equal(
		formatJournal({ nucleus: "1H", solvent: "CDCl3", frequencyMHz: 400, peaks: protonPeaks }),
		"¹H NMR (400 MHz, CDCl₃) δ 3.65 (q, J = 7.0 Hz, 2H), 1.23 (t, J = 7.0 Hz, 3H)."
	);
});

test("13C 默认输出位移，显式要求时才带多重度/J/积分", () => {
	const peaks = [
		{ shiftPpm: 171.24, multiplicity: "s", integral: 1 },
		{ shiftPpm: 58.31 },
		{ shiftPpm: 14.12, multiplicity: "q", jHz: [126], integral: 1 }
	];
	assert.equal(formatJournal({ nucleus: "13C", solvent: "CDCl3", frequencyMHz: 101, peaks }), "¹³C NMR (101 MHz, CDCl₃) δ 171.2, 58.3, 14.1.");
	const detailed = formatJournal({ nucleus: "13C", frequencyMHz: 101, peaks, include13CDetails: true });
	assert.match(detailed, /171\.2 \(s, 1C\)/);
	assert.match(detailed, /14\.1 \(q, J = 126\.0 Hz, 1C\)/);
});

test("多重度别名、多个 J、溶剂下标与频率格式", () => {
	assert.equal(normalizeMultiplicity("Quartet"), "q");
	assert.equal(normalizeMultiplicity("quintet"), "quint");
	assert.equal(normalizeMultiplicity("broad singlet"), "br s");
	assert.equal(normalizeMultiplicity("dd"), "dd");
	assert.equal(formatSolvent("DMSO-d6"), "DMSO-d₆");
	assert.equal(formatSolvent("dmso-D6"), "DMSO-d₆");
	// Varian procpar / Mnova 实测值常为小写，不能退化成 cdcl3。
	assert.equal(formatSolvent("cdcl3"), "CDCl₃");
	assert.equal(formatSolvent("unknown-solvent"), "unknown-solvent");
	assert.equal(normalizeNucleus("13C"), "13C");
	assert.throws(() => normalizeNucleus("19F"), /仅支持/);
	const text = formatJournal({
		nucleus: "1H",
		frequencyMHz: 400.5,
		peaks: [{ shiftPpm: 7.25, multiplicity: "dd", jHz: [8.1, 1.9], integral: 1 }]
	});
	assert.equal(text, "¹H NMR (400.5 MHz) δ 7.25 (dd, J = 8.1, 1.9 Hz, 1H).");
	// 实测 Larmor 频率不是标称频率：期刊正文应回到 400 / 101。
	assert.equal(
		formatJournal({ nucleus: "1H", frequencyMHz: 400.0892201, peaks: [{ shiftPpm: 7.25, integral: 1 }] }),
		"¹H NMR (400 MHz) δ 7.25 (1H)."
	);
	assert.equal(
		formatJournal({ nucleus: "13C", frequencyMHz: 100.6, peaks: [{ shiftPpm: 49.1 }] }),
		"¹³C NMR (101 MHz) δ 49.1."
	);
});

test("排序、积分与峰表归一化", () => {
	const peaks = [
		{ shift: "1.20", multiplicity: "s", area: 6 },
		{ shift: "3.50", multiplicity: "q", couplingHz: ["7.0"], hydrogens: 2 }
	].map(normalizeJournalPeak);
	assert.deepEqual(sortJournalPeaks(peaks, "asc").map((peak) => peak.shiftPpm), [1.2, 3.5]);
	assert.equal(peaks[1].jHz[0], 7);
	assert.equal(peaks[0].integral, 6);
	assert.throws(() => normalizeJournalPeak({ shiftPpm: Number.NaN }), /化学位移/);
	assert.throws(() => formatJournal({ peaks: [] }), /缺少/);
	assert.throws(() => formatJournal({ peaks: protonPeaks, order: "up" }), /排序/);
});

test("整个数据集每个条目一行并保留各自谱核与溶剂", () => {
	const text = formatJournalDataset([
		{ nucleus: "1H", solvent: "CD3OD", frequencyMHz: 400, peaks: [{ shiftPpm: 3.3, multiplicity: "s", integral: 3 }] },
		{ nucleus: "13C", solvent: "CD3OD", frequencyMHz: 101, peaks: [{ shiftPpm: 49.1 }] }
	]);
	assert.equal(text, "¹H NMR (400 MHz, CD₃OD) δ 3.30 (s, 3H).\n¹³C NMR (101 MHz, CD₃OD) δ 49.1.");
	assert.throws(() => formatJournalDataset([]), /没有可导出/);
});
