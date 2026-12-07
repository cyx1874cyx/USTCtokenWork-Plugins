import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("typert gateway RPC methods in remote.js use plain identifier parameters without defaults, destructuring, or rest", () => {
	const source = readFileSync(resolve(import.meta.dirname, "../lib/remote.js"), "utf8");
	const bad = [];
	for (const match of source.matchAll(/^\s*async\s+([a-z][a-z0-9_]*)\(([^)]*)\)/gm)) {
		const [, name, params] = match;
		if (!name.includes("_")) continue;
		if (/[={}\[\].]/.test(params)) {
			bad.push(`${name}(${params})`);
		}
	}
	assert.deepEqual(bad, [], `以下 RPC 方法参数不符合 typert gateway 约束: ${bad.join(", ")}`);
});
