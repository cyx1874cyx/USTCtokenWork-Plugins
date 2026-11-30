import test from "node:test";
import assert from "node:assert/strict";
import { searchPdf, runPdfSearch } from "../client/src/reader/reader-search.js";

function deferred() {
	let resolve, reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function pdfOf(textContent) {
	return { numPages: 1, getPage: async () => ({ getTextContent: textContent }) };
}

test("查找期间切换 PDF 后，旧结果不会跳页", async () => {
	const gate = deferred();
	const pdfA = pdfOf(() => gate.promise);
	const pdfB = pdfOf(async () => ({ items: [{ str: "needle" }] }));
	let current = pdfA;
	const run = searchPdf({ pdf: pdfA, from: 1, query: "needle", isCurrent: () => current === pdfA });
	current = pdfB;
	gate.resolve({ items: [{ str: "needle" }] });
	assert.equal(await run, null);
});

test("查找期间切换文档后抛出的旧错误被丢弃", async () => {
	const gate = deferred();
	const pdfA = pdfOf(() => gate.promise);
	let current = pdfA;
	const run = searchPdf({ pdf: pdfA, from: 1, query: "needle", isCurrent: () => current === pdfA });
	current = { numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items: [] }) }) };
	gate.reject(new Error("文档已卸载"));
	assert.equal(await run, null);
});

test("当前文档的查找错误仍会上报", async () => {
	const pdf = pdfOf(async () => {
		throw new Error("读取失败");
	});
	await assert.rejects(searchPdf({ pdf, from: 1, query: "needle", isCurrent: () => true }), /读取失败/);
});

test("当前文档命中返回页码，未命中返回 0", async () => {
	const pdf = pdfOf(async () => ({ items: [{ str: "x" }, { str: "Needle text" }] }));
	assert.equal(await searchPdf({ pdf, from: 1, query: "needle", isCurrent: () => true }), 1);
	const empty = pdfOf(async () => ({ items: [{ str: "other" }] }));
	assert.equal(await searchPdf({ pdf: empty, from: 1, query: "needle", isCurrent: () => true }), 0);
});

test("结果返回后再切换文档，命中与未命中都不会应用", async () => {
	for (const items of [[{ str: "needle" }], [{ str: "other" }]]) {
		const gate = deferred();
		const pdf = pdfOf(() => gate.promise);
		let current = true, found = 0, missing = 0;
		const run = runPdfSearch({ pdf, from: 1, query: "needle", isCurrent: () => current, onFound: () => (found += 1), onMissing: () => (missing += 1) });
		current = false;
		gate.resolve({ items });
		await run;
		assert.equal(found, 0);
		assert.equal(missing, 0);
	}
});

test("结果应用前切换文档，旧异常被丢弃", async () => {
	const gate = deferred();
	const pdf = pdfOf(() => gate.promise);
	let current = true;
	const run = runPdfSearch({ pdf, from: 1, query: "needle", isCurrent: () => current, onFound: () => {}, onMissing: () => {} });
	current = false;
	gate.reject(new Error("文档已卸载"));
	await run;
});

test("当前文档的查找异常仍会从 runPdfSearch 抛出", async () => {
	const pdf = pdfOf(async () => {
		throw new Error("读取失败");
	});
	await assert.rejects(runPdfSearch({ pdf, from: 1, query: "needle", isCurrent: () => true, onFound: () => {}, onMissing: () => {} }), /读取失败/);
});
