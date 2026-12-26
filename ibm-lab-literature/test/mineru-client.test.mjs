import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import {
	convertDocumentWithMineruFallback,
	extractMarkdownFromMineruZip,
	parsePdfWithMineru,
	resolveMineruConfig
} from "../lib/mineru-client.js";

test("resolveMineruConfig reads env vars and falls back to mineru.json cleanly", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-mineru-cfg-"));
	try {
		const cfgFile = join(dir, "mineru.json");
		const keyFile = join(dir, "api.key");
		await writeFile(keyFile, "secret-from-file\n", "utf8");
		await writeFile(cfgFile, JSON.stringify({
			baseUrl: "http://127.0.0.1:18000/",
			apiKeyFile: keyFile,
			tier: "basic",
			maxConcurrency: 1,
			timeoutSec: 600,
			pollIntervalSec: 1
		}));
		const fromFile = resolveMineruConfig({ env: {}, configPath: cfgFile });
		assert.equal(fromFile.baseUrl, "http://127.0.0.1:18000");
		assert.equal(fromFile.apiKey, "secret-from-file");
		assert.equal(fromFile.tier, "basic");
		assert.equal(fromFile.maxConcurrency, 1);
		assert.equal(fromFile.timeoutMs, 600_000);
		assert.equal(fromFile.pollIntervalMs, 1000);

		const fromEnv = resolveMineruConfig({
			env: { MINERU_BASE_URL: "http://127.0.0.1:8000", MINERU_API_KEY: "env-token", MINERU_TIER: "basic" },
			configPath: cfgFile
		});
		assert.equal(fromEnv.baseUrl, "http://127.0.0.1:8000");
		assert.equal(fromEnv.apiKey, "env-token");

		assert.equal(resolveMineruConfig({ env: {}, configPath: join(dir, "missing.json") }), null);
		assert.equal(resolveMineruConfig({ env: { MINERU_BASE_URL: "ftp://bad" }, configPath: join(dir, "missing.json") }), null);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("parsePdfWithMineru executes 4-step MinerU 4.5.5 async task flow, enforces concurrency=1, and extracts ZIP markdown", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-mineru-flow-"));
	try {
		const pdfPath = join(dir, "sample.pdf");
		await writeFile(pdfPath, Buffer.from("%PDF-1.4 sample content"));
		const zip = new JSZip();
		zip.file("../evil.md", "should be ignored");
		zip.file("__MACOSX/._full.md", "ignored");
		zip.file("sample/full.md", "# Title\n\nParsed thrombus impedance 42.5 kHz.");
		const zipBuf = await zip.generateAsync({ type: "nodebuffer" });

		const calls = [];
		let pollCount = 0;
		let inFlight = 0;
		let maxInFlight = 0;
		const fakeFetch = async (url, init = {}) => {
			calls.push({ url, method: init.method, auth: init.headers?.Authorization });
			if (url.endsWith("/v1/tasks") && init.method === "POST") {
				inFlight += 1;
				maxInFlight = Math.max(maxInFlight, inFlight);
				const body = JSON.parse(init.body);
				assert.equal(body.tier, "basic");
				assert.equal(body.files[0].file_name, "sample.pdf");
				assert.ok(body.files[0].bytes > 0);
				return {
					ok: true, status: 200,
					json: async () => ({ task_id: "t-1", files: [{ file_id: "f-up-1" }] })
				};
			}
			if (url.endsWith("/v1/tasks/t-1/uploads/f-up-1") && init.method === "PUT") {
				return { ok: true, status: 200, body: { cancel: async () => {} } };
			}
			if (url.endsWith("/v1/tasks/t-1") && init.method === "GET") {
				pollCount += 1;
				return {
					ok: true, status: 200,
					json: async () => pollCount < 2
						? { task_id: "t-1", status: "running" }
						: { task_id: "t-1", status: "succeeded", result_file_id: "f-res-1" }
				};
			}
			if (url.endsWith("/v1/files/f-res-1/content") && init.method === "GET") {
				inFlight -= 1;
				return { ok: true, status: 200, arrayBuffer: async () => zipBuf };
			}
			throw new Error(`unexpected fetch ${init.method} ${url}`);
		};

		const cfg = {
			baseUrl: "http://127.0.0.1:18000",
			apiKey: "tok-123",
			tier: "basic",
			maxConcurrency: 1,
			timeoutMs: 30_000,
			pollIntervalMs: 10
		};
		const [r1, r2] = await Promise.all([
			parsePdfWithMineru(pdfPath, cfg, { fetchImpl: fakeFetch }),
			parsePdfWithMineru(pdfPath, cfg, { fetchImpl: fakeFetch })
		]);
		assert.equal(maxInFlight, 1, "concurrency=1 must serialize concurrent MinerU calls");
		assert.equal(r1.source, "mineru");
		assert.match(r1.text, /42\.5 kHz/);
		assert.equal(r2.source, "mineru");
		assert.ok(calls.every(c => c.auth === "Bearer tok-123"));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("convertDocumentWithMineruFallback falls back to local runtime.convert on MinerU failure", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-mineru-fb-"));
	try {
		const pdfPath = join(dir, "paper.pdf");
		await writeFile(pdfPath, "%PDF-1.4");
		const warnings = [];
		const result = await convertDocumentWithMineruFallback(pdfPath, {
			config: { baseUrl: "http://127.0.0.1:18000", apiKey: "bad", tier: "basic", maxConcurrency: 1, timeoutMs: 5000, pollIntervalMs: 10 },
			fetchImpl: async () => ({ ok: false, status: 401, body: { cancel: async () => {} } }),
			logger: { warn: msg => warnings.push(msg) },
			runtime: { convert: async () => ({ available: true, text: "fallback markitdown text" }) }
		});
		assert.equal(result.text, "fallback markitdown text");
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /401/);
		assert.ok(!warnings[0].includes("bad"), "warning must not leak API key");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("extractMarkdownFromMineruZip rejects path traversal, enforces streaming entry size cap, and selects valid markdown", async () => {
	const zip = new JSZip();
	zip.file("../../etc/passwd.md", "malicious");
	zip.file("paper/main.md", "# Clean Markdown\n\nContent");
	const buf = await zip.generateAsync({ type: "nodebuffer" });
	const text = await extractMarkdownFromMineruZip(buf);
	assert.equal(text, "# Clean Markdown\n\nContent");

	const bombZip = new JSZip();
	bombZip.file("paper/huge.md", "A".repeat(4096));
	const bombBuf = await bombZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
	await assert.rejects(
		extractMarkdownFromMineruZip(bombBuf, { maxMdBytes: 512 }),
		/为空或超出安全上限/
	);
});

test("parsePdfWithMineru omits Bearer token when upload_url points to a cross-origin host", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-mineru-xorigin-"));
	try {
		const pdfPath = join(dir, "sample.pdf");
		await writeFile(pdfPath, Buffer.from("%PDF-1.4 sample"));
		let uploadAuthHeader = "NOT_CALLED";
		const fakeFetch = async (url, init = {}) => {
			if (url.endsWith("/v1/tasks")) {
				return {
					ok: true, status: 200,
					json: async () => ({ task_id: "t-2", files: [{ file_id: "f-2", upload_url: "https://storage.example.com/presigned/f-2" }] })
				};
			}
			if (url.startsWith("https://storage.example.com/")) {
				uploadAuthHeader = init.headers?.Authorization ?? null;
				return { ok: true, status: 200, body: { cancel: async () => {} } };
			}
			if (url.endsWith("/v1/tasks/t-2")) {
				return { ok: true, status: 200, json: async () => ({ task_id: "t-2", status: "succeeded", result_file_id: "r-2" }) };
			}
			if (url.endsWith("/v1/files/r-2/content")) {
				return { ok: true, status: 200, arrayBuffer: async () => Buffer.from("# OK") };
			}
			throw new Error(`unexpected ${url}`);
		};
		const res = await parsePdfWithMineru(pdfPath, {
			baseUrl: "http://127.0.0.1:18000",
			apiKey: "super-secret-key",
			tier: "basic",
			maxConcurrency: 1,
			timeoutMs: 10_000,
			pollIntervalMs: 10
		}, { fetchImpl: fakeFetch });
		assert.equal(res.text, "# OK");
		assert.equal(uploadAuthHeader, null, "external upload_url must not receive MinerU Bearer token");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("parsePdfWithMineru supports MinerU 4.5.5 nested upload.url/headers and result_url with origin-scoped auth", async () => {
	const dir = await mkdtemp(join(tmpdir(), "tw-mineru-v455-"));
	try {
		const pdfPath = join(dir, "sample.pdf");
		await writeFile(pdfPath, Buffer.from("%PDF-1.4 v455"));

		// 1. Same-origin nested upload.url + headers + relative result_url
		let seenUploadHeaders = null;
		let seenDownloadAuth = null;
		const sameOriginFetch = async (url, init = {}) => {
			if (url.endsWith("/v1/tasks")) {
				return {
					ok: true, status: 200,
					json: async () => ({
						task_id: "t-455",
						status: "waiting-file",
						files: [{
							file_id: "f-455",
							file_name: "sample.pdf",
							status: "waiting-file",
							upload: { url: "/v1/tasks/t-455/uploads/f-455", headers: { "X-Custom-Upload": "yes" }, expires_at: 9999999999 }
						}]
					})
				};
			}
			if (url === "http://127.0.0.1:18000/v1/tasks/t-455/uploads/f-455" && init.method === "PUT") {
				seenUploadHeaders = init.headers;
				return { ok: true, status: 200, body: { cancel: async () => {} } };
			}
			if (url === "http://127.0.0.1:18000/v1/tasks/t-455") {
				return {
					ok: true, status: 200,
					json: async () => ({
						task_id: "t-455",
						status: "completed",
						files: [{ file_id: "f-455", status: "completed", result_url: "/v1/files/f-out-455/content" }]
					})
				};
			}
			if (url === "http://127.0.0.1:18000/v1/files/f-out-455/content") {
				seenDownloadAuth = init.headers?.Authorization ?? null;
				return { ok: true, status: 200, arrayBuffer: async () => Buffer.from("# Same Origin OK") };
			}
			throw new Error(`unexpected ${url}`);
		};
		const cfg = { baseUrl: "http://127.0.0.1:18000", apiKey: "tok-455", tier: "basic", maxConcurrency: 1, timeoutMs: 10_000, pollIntervalMs: 10 };
		const res1 = await parsePdfWithMineru(pdfPath, cfg, { fetchImpl: sameOriginFetch });
		assert.equal(res1.text, "# Same Origin OK");
		assert.equal(seenUploadHeaders["X-Custom-Upload"], "yes");
		assert.equal(seenUploadHeaders.Authorization, "Bearer tok-455");
		assert.equal(seenDownloadAuth, "Bearer tok-455");

		// 2. Cross-origin result_url must omit Bearer token
		let crossDownloadAuth = "NOT_CALLED";
		const crossOriginFetch = async (url, init = {}) => {
			if (url.endsWith("/v1/tasks")) {
				return {
					ok: true, status: 200,
					json: async () => ({ task_id: "t-x", files: [{ file_id: "f-x" }] })
				};
			}
			if (init.method === "PUT") return { ok: true, status: 200, body: { cancel: async () => {} } };
			if (url.endsWith("/v1/tasks/t-x")) {
				return {
					ok: true, status: 200,
					json: async () => ({
						task_id: "t-x",
						status: "completed",
						files: [{ file_id: "f-x", result_url: "https://cdn.example.com/results/out.zip" }]
					})
				};
			}
			if (url === "https://cdn.example.com/results/out.zip") {
				crossDownloadAuth = init.headers?.Authorization ?? null;
				return { ok: true, status: 200, arrayBuffer: async () => Buffer.from("# Cross Origin OK") };
			}
			throw new Error(`unexpected ${url}`);
		};
		const res2 = await parsePdfWithMineru(pdfPath, cfg, { fetchImpl: crossOriginFetch });
		assert.equal(res2.text, "# Cross Origin OK");
		assert.equal(crossDownloadAuth, null, "cross-origin result_url must not receive Bearer token");
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
