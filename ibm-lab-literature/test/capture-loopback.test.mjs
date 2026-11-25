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