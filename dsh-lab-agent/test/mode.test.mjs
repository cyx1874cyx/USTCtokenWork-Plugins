import test from "node:test";
import assert from "node:assert/strict";

const STATE_KEY = Symbol.for("ibm.lab:mode-state");

test("session mode is shared across bundles when storage is unavailable", async () => {
	const hadStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
	Object.defineProperty(globalThis, "localStorage", {
		configurable: true,
		get() { throw new Error("storage denied"); }
	});
	delete globalThis[STATE_KEY];
	try {
		// Two imports with distinct queries mimic the mother bundle and a plugin bundle,
		// each carrying its own copy of mode.js in the same realm.
		const mother = await import("../client/src/mode.js?mother");
		const plugin = await import("../client/src/mode.js?plugin");
		mother.setMode("normal");
		assert.equal(plugin.currentMode(), "normal");
		mother.setMode("research");
		assert.equal(plugin.currentMode(), "research");
	} finally {
		delete globalThis[STATE_KEY];
		if (hadStorage) Object.defineProperty(globalThis, "localStorage", hadStorage);
		else delete globalThis.localStorage;
	}
});
