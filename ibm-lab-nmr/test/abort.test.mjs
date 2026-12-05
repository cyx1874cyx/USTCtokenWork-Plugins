import assert from "node:assert/strict";
import { test } from "node:test";
import { combineSignals } from "../lib/abort.js";

test("未提供信号时返回 undefined，单个信号原样返回", () => {
	assert.equal(combineSignals(), undefined);
	const controller = new AbortController();
	assert.equal(combineSignals(controller.signal), controller.signal);
});

test("任一来源中止都会中止合并信号", () => {
	const first = new AbortController();
	const second = new AbortController();
	const signal = combineSignals(first.signal, second.signal);
	assert.equal(signal.aborted, false);
	second.abort(new Error("用户取消"));
	assert.equal(signal.aborted, true);
});

test("已中止的来源立即返回中止信号", () => {
	const first = new AbortController();
	first.abort(new Error("已取消"));
	const signal = combineSignals(first.signal, new AbortController().signal);
	assert.equal(signal.aborted, true);
});
