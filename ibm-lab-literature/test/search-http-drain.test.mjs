import test from "node:test";
import assert from "node:assert/strict";
import { searchAcademicLiterature } from "../lib/literature/search-engine.js";
import { abstractForDoi, publicSourcesTest } from "../lib/search-tasks-core.js";

test("open library search cancels error response bodies", async () => {
	const responses = [];
	const fetchImpl = async () => {
		const response = new Response(JSON.stringify({ error: "denied" }), { status: 503 });
		responses.push(response);
		return response;
	};
	const results = await searchAcademicLiterature("thrombus composition analysis", {
		fetchImpl, limit: 5, oaOnly: false
	});
	assert.equal(results.length, 0);
	assert.equal(results.meta.failures.length, 4);
	assert.equal(responses.length, 5);
	for (const response of responses) assert.equal(response.bodyUsed, true);
});

test("abstract lookup cancels every non-ok response body", async () => {
	const originalFetch = globalThis.fetch;
	const responses = [];
	globalThis.fetch = async () => {
		const response = new Response("not found", { status: 404 });
		responses.push(response);
		return response;
	};
	try {
		const abstract = await abstractForDoi("10.1000/drain-test");
		assert.equal(abstract, null);
	} finally {
		globalThis.fetch = originalFetch;
	}
	assert.equal(responses.length, 4);
	for (const response of responses) assert.equal(response.bodyUsed, true);
});

test("public source probe discards response bodies", async () => {
	const originalFetch = globalThis.fetch;
	const responses = [];
	globalThis.fetch = async () => {
		const response = new Response("unavailable", { status: 503 });
		responses.push(response);
		return response;
	};
	try {
		const result = await publicSourcesTest();
		assert.equal(result.publicSources.length, 4);
		assert.ok(result.publicSources.every(row => row.ok === false));
	} finally {
		globalThis.fetch = originalFetch;
	}
	assert.equal(responses.length, 4);
	for (const response of responses) assert.equal(response.bodyUsed, true);
});
