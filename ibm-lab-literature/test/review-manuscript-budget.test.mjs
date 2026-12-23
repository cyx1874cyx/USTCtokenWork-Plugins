import test from "node:test";
import assert from "node:assert/strict";
import { fitManuscript } from "../lib/review/manuscript-budget.js";

const bytes = (task, data) => Buffer.byteLength(task + JSON.stringify(data));

test("an oversized manuscript gets a validated index without changing source text", async () => {
	const rows = Array.from({ length: 6 }, (_, i) => ({ key: "S" + i, title: "标题", text: "测试".repeat(21000) + "[E1]" }));
	const seen = [];
	const job = async (label, task, data, check) => {
		assert.ok(job.fits(task, data));
		const notes = data.passages.map(({ key, part, text }) => {
			seen.push(text);
			return { key, part, text: text.includes("[E1]") ? "判断[E1]" : "上下文" };
		});
		assert.throws(() => check({ notes: notes.map(n => ({ ...n, text: "越界[E2]" })) }));
		check({ notes });
		return { notes };
	};
	job.fits = (task, data) => bytes(task, data) <= 414000;
	const result = await fitManuscript(job, "核验", rows, body => ({ body }));
	assert.equal(seen.join(""), rows.map(r => r.text).join(""));
	assert.equal(result.length, 6);
	assert.ok(result.every(r => r.condensed && r.text.endsWith("[E1]")));
	assert.equal(await fitManuscript(job, "核验", result, body => ({ body })), result);
});

test("evidence markers survive every internal cut at the passage byte limit", async () => {
	const marker = "[E123]";
	const rows = Array.from({ length: marker.length - 1 }, (_, i) => ({
		key: "S" + i, title: "标题", text: "a".repeat(119999 - i) + marker + "中文"
	}));
	const seen = [];
	const job = async (label, task, { passages }, check) => {
		const notes = passages.map(({ key, part, text }) => {
			seen.push(text);
			assert.ok(Buffer.byteLength(text) <= 120000);
			if (part === 2) assert.equal(text, marker + "中文");
			return { key, part, text: part === 2 ? "判断" + marker : "上下文" };
		});
		assert.throws(() => check({ notes: notes.map(n => ({ ...n, text: "遗漏" })) }));
		check({ notes });
		return { notes };
	};
	job.fits = (task, data) => bytes(task, data) <= 414000;
	const result = await fitManuscript(job, "核验", rows, body => ({ body }));
	assert.equal(seen.join(""), rows.map(r => r.text).join(""));
	assert.ok(result.every(r => r.text.endsWith(marker)));
});
