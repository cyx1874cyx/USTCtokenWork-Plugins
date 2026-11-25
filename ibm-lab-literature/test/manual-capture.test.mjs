import test from "node:test";
import assert from "node:assert/strict";
import {
	CAPTURE_MANUAL_PATH,
	createManualCaptureCancelHandler,
	createManualCaptureHandler,
	manualUploadToken
} from "../lib/capture-manual-http.js";

const SECRET = "bridge-secret";

function request({ method = "POST", origin, secret, body = {} } = {}) {
	return {
		method,
		headers: {
			...(origin ? { origin } : {}),
			...(secret ? { "x-capture-bridge-secret": secret } : {})
		},
		body: Buffer.from(JSON.stringify(body))
	};
}

function response() {
	const result = { status: 0, headers: {}, body: undefined };
	return {
		result,
		writeHead(status, headers) { result.status = status; result.headers = headers; },
		end(buffer) { result.body = JSON.parse(Buffer.from(buffer).toString("utf8")); }
	};
}

function fakeCapture(overrides = {}) {
	const calls = { armed: [], cancelled: [] };
	return {
		calls,
		bridgeAuthorized: (req) => req.headers["x-capture-bridge-secret"] === SECRET,
		uploadUrlForToken: (token) => `http://127.0.0.1:4567${CAPTURE_MANUAL_PATH}?token=${token}`,
		createManualCaptureTask: async (value) => {
			calls.armed.push(value);
			return {
				task: { id: "capture-manual1", kind: "pdf", expiresAt: "2099-01-01T00:00:00.000Z", projectId: "project-1" },
				token: "once",
				project: { name: "测试课题" }
			};
		},
		cancelManualTaskByToken: async (token) => {
			calls.cancelled.push(token);
			return { id: "capture-manual1", status: "cancelled" };
		},
		...overrides
	};
}

test("manual arm only accepts the native bridge secret and no browser Origin", async () => {
	const capture = fakeCapture();
	const handler = createManualCaptureHandler(capture);

	for (const req of [
		request({ origin: "chrome-extension://aaaa", secret: SECRET }),
		request({ secret: "wrong" }),
		request({})
	]) {
		const res = response();
		await handler(req, res);
		assert.equal(res.result.status, 403);
	}
	assert.deepEqual(capture.calls.armed, []);

	const res = response();
	await handler(request({ secret: SECRET, body: { kind: "pdf", expiresInMs: 60_000, projectId: "project-1" } }), res);
	assert.equal(res.result.status, 200);
	assert.deepEqual(capture.calls.armed, [{ projectId: "project-1", ttlMs: 60_000 }]);
	assert.deepEqual(res.result.body, {
		ok: true,
		taskId: "capture-manual1",
		kind: "pdf",
		expiresAt: "2099-01-01T00:00:00.000Z",
		projectId: "project-1",
		projectTitle: "测试课题",
		uploadUrl: `http://127.0.0.1:4567${CAPTURE_MANUAL_PATH}?token=once`
	});
});

test("manual cancel resolves the upload token and rejects foreign addresses", async () => {
	const capture = fakeCapture();
	const handler = createManualCaptureCancelHandler(capture);
	const uploadUrl = "http://127.0.0.1:4567/api/lab-capture-upload?token=once";
	const res = response();
	await handler(request({ secret: SECRET, body: { uploadUrl } }), res);
	assert.equal(res.result.status, 200);
	assert.deepEqual(capture.calls.cancelled, ["once"]);

	assert.throws(() => manualUploadToken("https://127.0.0.1/api/lab-capture-upload?token=once"), /本机/);
	assert.throws(() => manualUploadToken("http://example.com/api/lab-capture-upload?token=once"), /本机/);
	assert.throws(() => manualUploadToken("http://127.0.0.1/api/lab-capture-upload?token=once&x=1"), /令牌/);
});