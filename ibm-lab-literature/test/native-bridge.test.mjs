import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HOST = createRequire(import.meta.url)("../native-bridge/host.js");
const SECRET = "bridge-secret-for-test";

async function withServer(handler, work) {
	const server = http.createServer(handler);
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const origin = `http://127.0.0.1:${server.address().port}`;
	try {
		return await work(origin);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
}

test("arm-manual reads the launcher state file and presents the bridge secret", async () => {
	const calls = [];
	await withServer(async (req, res) => {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		calls.push({
			method: req.method,
			path: req.url,
			secret: req.headers["x-capture-bridge-secret"],
			body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")
		});
		const payload = Buffer.from(JSON.stringify({
			ok: true,
			taskId: "capture-manual1",
			kind: "pdf",
			expiresAt: "2099-01-01T00:00:00.000Z",
			projectId: "project-1",
			projectTitle: "测试课题",
			uploadUrl: "http://127.0.0.1:1/api/lab-capture-upload?token=once"
		}));
		res.writeHead(200, { "content-type": "application/json", "content-length": String(payload.length) });
		res.end(payload);
	}, async (origin) => {
		const dir = mkdtempSync(join(tmpdir(), "ibm-bridge-state-"));
		const state = join(dir, "loopback.json");
		writeFileSync(state, JSON.stringify({ origin, secret: SECRET }));
		const previous = process.env.IBM_LAB_CAPTURE_STATE;
		process.env.IBM_LAB_CAPTURE_STATE = state;
		try {
			const result = await HOST.armManual({ kind: "pdf", expiresInMs: 60_000, projectId: "project-1" });
			assert.equal(result.ok, true);
			assert.equal(result.taskId, "capture-manual1");
			assert.deepEqual(calls, [{
				method: "POST",
				path: HOST.CAPTURE_MANUAL_PATH,
				secret: SECRET,
				body: { kind: "pdf", expiresInMs: 60_000, projectId: "project-1" }
			}]);
		} finally {
			if (previous === undefined) delete process.env.IBM_LAB_CAPTURE_STATE;
			else process.env.IBM_LAB_CAPTURE_STATE = previous;
		}
	});
});

test("cancel-manual posts the validated upload URL and bridge commands stay loopback-only", async () => {
	const calls = [];
	await withServer(async (req, res) => {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		calls.push({ path: req.url, secret: req.headers["x-capture-bridge-secret"], body: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
		const payload = Buffer.from(JSON.stringify({ ok: true, status: "cancelled" }));
		res.writeHead(200, { "content-type": "application/json", "content-length": String(payload.length) });
		res.end(payload);
	}, async (origin) => {
		const dir = mkdtempSync(join(tmpdir(), "ibm-bridge-state-"));
		const state = join(dir, "loopback.json");
		writeFileSync(state, JSON.stringify({ origin, secret: SECRET }));
		const previous = process.env.IBM_LAB_CAPTURE_STATE;
		process.env.IBM_LAB_CAPTURE_STATE = state;
		try {
			const uploadUrl = `${origin}/api/lab-capture-upload?token=once`;
			const result = await HOST.cancelManual({ uploadUrl });
			assert.equal(result.ok, true);
			assert.equal(calls.length, 1);
			assert.equal(calls[0].path, HOST.CAPTURE_MANUAL_CANCEL_PATH);
			assert.equal(calls[0].secret, SECRET);
			assert.equal(calls[0].body.uploadUrl, uploadUrl);
			assert.throws(() => HOST.validateUploadUrl("http://example.com/api/lab-capture-upload?token=once"));
			assert.throws(() => HOST.validateUploadUrl("http://127.0.0.1:9/api/lab-capture-upload?token=once&x=1"));
		} finally {
			if (previous === undefined) delete process.env.IBM_LAB_CAPTURE_STATE;
			else process.env.IBM_LAB_CAPTURE_STATE = previous;
		}
	});
});

test("arm-manual refuses non-loopback origins in the state file", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-bridge-state-"));
	const state = join(dir, "loopback.json");
	writeFileSync(state, JSON.stringify({ origin: "http://example.com", secret: SECRET }));
	const previous = process.env.IBM_LAB_CAPTURE_STATE;
	process.env.IBM_LAB_CAPTURE_STATE = state;
	try {
		await assert.rejects(HOST.armManual({ kind: "pdf" }), /loopback/);
	} finally {
		if (previous === undefined) delete process.env.IBM_LAB_CAPTURE_STATE;
		else process.env.IBM_LAB_CAPTURE_STATE = previous;
	}
});