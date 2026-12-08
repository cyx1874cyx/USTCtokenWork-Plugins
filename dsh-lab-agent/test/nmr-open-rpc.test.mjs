import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("characterization_nmr_open and characterization_nmr_open_folder are registered in remote.js and descriptors.js", () => {
	const remoteSource = readFileSync(new URL("../lib/remote.js", import.meta.url), "utf8");
	const descriptorsSource = readFileSync(new URL("../client/src/descriptors.js", import.meta.url), "utf8");
	for (const method of ["characterization_nmr_open", "characterization_nmr_open_folder"]) {
		assert.match(remoteSource, new RegExp(`async ${method}\\(request\\)`));
		assert.match(remoteSource, new RegExp(`"${method}"`));
		assert.match(descriptorsSource, new RegExp(`"${method}"`));
	}
});
