import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { buildHandoffUrl, startCaptureLoopbackServer } from "../lib/capture-loopback.js";

const TASK = {
	id: "capture-abc123",
	kind: "pdf",
	expiresAt: new Date(Date.now() + 20 * 60_000).toISOString(),
	publisherUrl: "https://doi.org/10.1000/xyz",
	status: "armed"
};

function hostHeaderRequest(origin, path, host) {
	const url = new URL(origin);
	return new Promise((resolve, reject) => {
		const req = http.request({ host: url.hostname, port: url.port, path, method: "GET", headers: { host } }, (res) => {
			res.resume();
			res.on("end", () => resolve(res.statusCode));
		});
		req.on("error", reject);
		req.end();
	});
}

test("handoff page and upload share one loopback origin", async (t) => {
	const uploads = [];
	const manual = [];
	const server = await startCaptureLoopbackServer({
		capture: { getTask: (id) => (id === TASK.id ? TASK : undefined) },
		uploadHandler: async (req, res) => {
			uploads.push(req.method);
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify({ ok: true }));
		},
		uploadPath: "/api/lab-capture-upload",
		manualPath: "/api/lab-capture-manual",
		manualHandler: async (req, res) => {
			manual.push(req.method);
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify({ ok: true, manual: true }));
		},
		renderPage: (task) => `<html data-task="${task.id}">${task.kind} https://doi.org/10.1000/xyz location.hash</html>`,
		isLoopback: (req) => /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(String(req.headers.host ?? ""))
	});
	t.after(() => server.close());
	assert.match(server.origin, /^http:\/\/127\.0\.0\.1:\d+$/);

	const page = await fetch(`${server.origin}/lab/capture/?taskId=${TASK.id}`);
	assert.equal(page.status, 200);
	const html = await page.text();
	assert.match(html, new RegExp(TASK.id));
	assert.match(html, /pdf/);
	assert.match(html, /location\.hash/);

	const upload = await fetch(`${server.origin}/api/lab-capture-upload?token=secret`, { method: "PUT", body: "x" });
	assert.equal(upload.status, 200);
	assert.deepEqual(uploads, ["PUT"]);

	const arm = await fetch(`${server.origin}/api/lab-capture-manual`, { method: "POST", body: "{}" });
	assert.equal(arm.status, 200);
	assert.equal((await arm.json()).manual, true);
	assert.deepEqual(manual, ["POST"]);

	assert.equal((await fetch(`${server.origin}/lab/capture/?taskId=capture-unknown`)).status, 404);
	assert.equal((await fetch(`${server.origin}/lab/capture/?taskId=${TASK.id}&x=1`)).status, 404);
	const post = await fetch(`${server.origin}/lab/capture/?taskId=${TASK.id}`, { method: "POST" });
	assert.equal(post.status, 405);
	assert.equal(await hostHeaderRequest(server.origin, `/lab/capture/?taskId=${TASK.id}`, "evil.example"), 403);
});

test("handoff URL keeps the token in the fragment", () => {
	const url = new URL(buildHandoffUrl("http://127.0.0.1:4567", TASK.id, "a b&c"));
	assert.equal(url.pathname, "/lab/capture/");
	assert.equal(url.searchParams.get("taskId"), TASK.id);
	assert.equal(url.searchParams.size, 1);
	assert.equal(url.hash, "#t=a%20b%26c");
});

test("batch loopback endpoint serves 200 items with token verification and constant-length URL", async (t) => {
	const {
		CAPTURE_BATCH_MAX_ITEMS,
		CAPTURE_BATCH_PATH,
		createCaptureBatchHandler,
		createCaptureBatchStore,
		isRetryableUploadError
	} = await import("../lib/capture-batch-http.js");

	assert.equal(CAPTURE_BATCH_MAX_ITEMS, 200);
	const store = createCaptureBatchStore();
	const server = await startCaptureLoopbackServer({
		capture: { getTask: (id) => (id === "capture-batch0" ? { ...TASK, id } : undefined) },
		uploadHandler: async (_req, res) => {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify({ ok: true }));
		},
		uploadPath: "/api/lab-capture-upload",
		batchHandler: createCaptureBatchHandler(store),
		batchPath: CAPTURE_BATCH_PATH,
		renderPage: (task) => `<html data-task="${task.id}"></html>`,
		isLoopback: (req) => /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(String(req.headers.host ?? ""))
	});
	t.after(() => server.close());

	const firstToken = "first-batch-token-secret";
	const expiresAt = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
	const items = Array.from({ length: 200 }, (_, index) => ({
		bundleId: `bundle-${index}`,
		title: `Long paper title #${index} with unicode 中文标题`,
		taskId: `capture-batch${index}`,
		kind: "pdf",
		expiresAt,
		publisherUrl: `https://doi.org/10.1000/paper-${index}`,
		uploadUrl: `${server.origin}/api/lab-capture-upload?token=${index === 0 ? firstToken : `tok-${index}`}`
	}));

	const { batchId, token } = store.registerBatch(items);
	const handoffUrl = new URL(`${buildHandoffUrl(server.origin, items[0].taskId, token)}&batchId=${encodeURIComponent(batchId)}`);
	assert.ok(handoffUrl.href.length < 300, `expected short constant-length URL, got ${handoffUrl.href.length}`);

	// Wrong token rejected with 403
	const badToken = await fetch(`${server.origin}${CAPTURE_BATCH_PATH}?batchId=${batchId}`, {
		headers: { "X-Capture-Token": "wrong-token" }
	});
	assert.equal(badToken.status, 403);

	// Foreign origin rejected with 403
	const badOrigin = await fetch(`${server.origin}${CAPTURE_BATCH_PATH}?batchId=${batchId}`, {
		headers: { "X-Capture-Token": firstToken, Origin: "https://evil.example" }
	});
	assert.equal(badOrigin.status, 403);

	// Valid token returns all 200 items
	const okBatch = await fetch(`${server.origin}${CAPTURE_BATCH_PATH}?batchId=${batchId}`, {
		headers: { "X-Capture-Token": firstToken }
	});
	assert.equal(okBatch.status, 200);
	const batchBody = await okBatch.json();
	assert.equal(batchBody.ok, true);
	assert.equal(batchBody.items.length, 200);

	// Retryable upload errors stay armed while unexpired; fatal/expired errors do not
	assert.equal(isRetryableUploadError("missing-pdf-header", expiresAt), true);
	assert.equal(isRetryableUploadError("payload-too-small", expiresAt), true);
	assert.equal(isRetryableUploadError("kind-mismatch", expiresAt), true);
	assert.equal(isRetryableUploadError("missing-pdf-header", new Date(Date.now() - 1000).toISOString()), false);
	assert.equal(isRetryableUploadError("already-archived", expiresAt), false);
	assert.equal(isRetryableUploadError("bundle-missing", expiresAt), false);
});