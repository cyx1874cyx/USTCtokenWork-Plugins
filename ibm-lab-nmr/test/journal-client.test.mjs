import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
	assistantGate,
	assistantPrompt,
	copyText,
	journalConfigFor,
	journalDataOf,
	journalDatasetText,
	journalPreview,
	journalRows,
	journalTextFor
} from "../client/src/journal/state.js";

const measured = {
	id: "task-1",
	title: "乙醇",
	nucleus: "1H",
	deuteratedSolvent: "CDCl3",
	attempt: 2,
	sessionId: "sess-1",
	journalData: {
		nucleus: "1H",
		solvent: "CDCl3",
		frequencyMHz: 400,
		source: "measured",
		updatedAt: "2026-12-05T12:00:00.000Z",
		peaks: [
			{ shiftPpm: 1.23, multiplicity: "t", jHz: [7], integral: 3 },
			{ shiftPpm: 3.65, multiplicity: "q", jHz: [7], integral: 2 }
		]
	}
};

test("条目复制文本与配置默认值", () => {
	assert.ok(journalDataOf(measured));
	assert.equal(journalRows([measured, { id: "legacy", status: "prepared" }]).length, 1);
	assert.equal(
		journalTextFor(measured),
		"¹H NMR (400 MHz, CDCl₃) δ 3.65 (q, J = 7.0 Hz, 2H), 1.23 (t, J = 7.0 Hz, 3H)."
	);
	assert.equal(
		journalTextFor(measured, { solvent: "DMSO-d6", frequencyMHz: "500", order: "asc" }),
		"¹H NMR (500 MHz, DMSO-d₆) δ 1.23 (t, J = 7.0 Hz, 3H), 3.65 (q, J = 7.0 Hz, 2H)."
	);
	assert.deepEqual(journalConfigFor([measured]), { nuclei: ["1H"], frequencies: { "1H": 400 }, solvent: "CDCl3" });
	assert.throws(() => journalTextFor({ id: "missing" }), /尚未登记/);
});

test("同一谱核的不同登记频率不会被数据集默认值覆盖", () => {
	const highField = {
		...measured,
		id: "task-3",
		journalData: { ...measured.journalData, frequencyMHz: 600 }
	};
	const config = journalConfigFor([measured, highField]);
	assert.equal(config.frequencies["1H"], "");
	const mixed = journalDatasetText([measured, highField], { frequencies: config.frequencies, order: "desc" });
	assert.match(mixed.text, /^¹H NMR \(400 MHz/);
	assert.match(mixed.text, /\n¹H NMR \(600 MHz/);
	const overridden = journalDatasetText([measured, highField], { frequencies: { "1H": 500 }, order: "desc" });
	assert.equal((overridden.text.match(/500 MHz/g) || []).length, 2);
});

test("整个数据集复制会跳过缺峰表记录并标记模拟来源", () => {
	const simulated = {
		id: "task-2",
		nucleus: "13C",
		deuteratedSolvent: "CD3OD",
		journalData: {
			nucleus: "13C",
			solvent: "CD3OD",
			frequencyMHz: 101,
			source: "simulation",
			updatedAt: "2026-12-05T12:00:00.000Z",
			peaks: [{ shiftPpm: 49.1, multiplicity: "s", integral: 1 }]
		}
	};
	const result = journalDatasetText([measured, simulated, { id: "legacy" }], {
		frequencies: { "1H": 500, "13C": 126 },
		order: "desc"
	});
	assert.equal(result.count, 2);
	assert.equal(result.missing, 1);
	assert.equal(result.hasSimulation, true);
	assert.match(result.text, /^¹H NMR \(500 MHz, CDCl₃\)/);
	assert.match(result.text, /\n¹³C NMR \(126 MHz, CD₃OD\) δ 49\.1\.$/);
	const preview = journalPreview({
		mode: "dataset",
		rows: [measured, simulated],
		frequencies: { "1H": 500, "13C": 126 },
		order: "desc"
	});
	assert.equal(preview.text, result.text);
	const detailed = journalDatasetText([simulated], { include13CDetails: true });
	assert.match(detailed.text, /49\.1 \(s, 1C\)/);
});

test("追问入口保持 open-only，并根据回调选择发送或仅打开", () => {
	const row = { ...measured };
	assert.equal(assistantGate({ ...row, sessionId: "" }, { onSubmitTask() {} }).enabled, false);
	assert.equal(assistantGate(row, { onSubmitTask() {} }).mode, "submit");
	assert.equal(assistantGate(row, { onOpenConversation() {} }).mode, "open");
	const missing = assistantGate(row, {});
	assert.equal(missing.enabled, false);
	assert.match(missing.reason, /A5/);
});

test("追问 prompt 携带条目身份、期刊文本与问题，且不自行构造跳转身份", () => {
	const prompt = assistantPrompt({
		projectId: "proj-1",
		row: measured,
		journalText: "¹H NMR (400 MHz, CDCl₃) δ 3.65 (q, J = 7.0 Hz, 2H).",
		question: "δ 3.65 的积分是否为 2H？"
	});
	assert.match(prompt, /taskId=task-1/);
	assert.match(prompt, /δ 3\.65 的积分是否为 2H？/);
	assert.match(prompt, /不要修改条目产物/);
});

test("复制优先使用 Clipboard API，并提供 textarea 回退", async () => {
	let copied = "";
	await copyText("text", { navigatorObject: { clipboard: { writeText: async (value) => { copied = value; } } } });
	assert.equal(copied, "text");
	let appended;
	const node = { style: {}, setAttribute() {}, select() {} };
	const documentObject = {
		createElement: () => node,
		body: { appendChild(value) { appended = value; }, removeChild(value) { assert.equal(value, node); } },
		execCommand: () => true
	};
	await copyText("fallback", { navigatorObject: {}, documentObject });
	assert.equal(appended, node);
	await assert.rejects(() => copyText("", { navigatorObject: {} }), /没有/);
});

test("面板接入期刊导出/追问，追问按条目身份提交且不自行跳转", () => {
	const components = readFileSync(new URL("../client/src/components-nmr.js", import.meta.url), "utf8");
	const dialog = readFileSync(new URL("../client/src/journal/nmr-journal-dialog.js", import.meta.url), "utf8");
	assert.match(components, /NmrJournalDialog/);
	assert.match(components, /NmrAssistantDialog/);
	assert.match(components, /assistantGate/);
	assert.match(components, /期刊格式 · 全部/);
	assert.match(dialog, /onSubmitTask\(prompt, \{ taskId: row\.id, attempt: row\.attempt \}\)/);
	assert.match(dialog, /onOpenConversation\(gate\.sessionId\)/);
	assert.doesNotMatch(dialog, /entryIdentity/);
});
