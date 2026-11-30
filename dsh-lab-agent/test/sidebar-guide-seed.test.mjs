import test from "node:test";
import assert from "node:assert/strict";

import { installResearchGuideSeed } from "../client/src/sidebar-guide-seed.js";
import { setMode } from "../client/src/mode.js";

const STATE_KEY = Symbol.for("ibm.lab:mode-state");
const PATCHED = Symbol.for("ibm.lab:research-guide-seed");

test("research mode narrows the guide entries to files and restores on normal", () => {
	delete globalThis[STATE_KEY];
	const files = { kind: "files", id: "workspace" };
	const browser = { kind: "browser", id: "new" };
	const terminal = { kind: "terminal", id: "new" };
	const entries = [files, browser, terminal];
	const tabs = Object.create({ guide() { return entries; } });
	const cleanups = [];
	const ctx = { effect(callback) { cleanups.push(callback()); return () => {}; } };
	try {
		setMode("normal");
		const restore = installResearchGuideSeed(ctx, tabs);
		assert.equal(tabs.guide(), entries);
		assert.equal(tabs.guide(), entries, "normal mode keeps the source array");

		setMode("research");
		const narrowed = tabs.guide();
		assert.deepEqual(narrowed.map(entry => entry.kind), ["files"]);
		assert.equal(tabs.guide(), narrowed, "filtered result is cached while inputs are unchanged");

		setMode("normal");
		assert.equal(tabs.guide(), entries, "normal mode restores the full list");

		restore();
		assert.equal(tabs.guide(), entries, "restore removes the own override");
		assert.equal(tabs[PATCHED], undefined);
	} finally {
		for (const cleanup of cleanups) cleanup?.();
		delete globalThis[STATE_KEY];
		delete tabs.guide;
	}
});
