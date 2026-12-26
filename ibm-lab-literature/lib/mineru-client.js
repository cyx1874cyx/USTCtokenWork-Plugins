/**
 * MinerU 4.5.5 官方异步任务 API 客户端（可选 PDF 解析后端，失败自动降级回本地 MarkItDown）。
 *
 * 配置来源（环境变量优先，其次本机配置文件 %APPDATA%\tokenworks-desktop-harness\mineru.json）：
 *   MINERU_BASE_URL        例如 http://127.0.0.1:18000 或 http://127.0.0.1:8000
 *   MINERU_API_KEY         Bearer Token（或通过 MINERU_API_KEY_FILE 指定密钥文件）
 *   MINERU_TIER            默认 basic
 *   MINERU_MAX_CONCURRENCY 默认 1（保护 8GB GPU 显存）
 *   MINERU_TIMEOUT         单篇超时秒数，默认 900
 *   MINERU_POLL_INTERVAL   状态轮询间隔秒数，默认 2
 */

import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import JSZip from "jszip";

const MAX_ZIP_BYTES = 100 * 1024 * 1024;
const MAX_MD_BYTES = 20 * 1024 * 1024;
const DONE_STATUS = new Set(["succeeded", "completed", "done", "finished", "success"]);
const FAILED_STATUS = new Set(["failed", "error", "cancelled", "canceled", "expired"]);

const semaphores = new Map();

function acquireSlot(key, limit, signal) {
	if (signal?.aborted) return Promise.reject(signal.reason ?? new Error("aborted"));
	let state = semaphores.get(key);
	if (!state) {
		state = { active: 0, queue: [] };
		semaphores.set(key, state);
	}
	const cap = Math.max(1, Math.min(8, Math.trunc(limit) || 1));
	return new Promise((resolve, reject) => {
		let settled = false;
		const grant = () => {
			if (settled) return false;
			settled = true;
			signal?.removeEventListener?.("abort", onAbort);
			state.active += 1;
			let released = false;
			resolve(() => {
				if (released) return;
				released = true;
				state.active = Math.max(0, state.active - 1);
				while (state.queue.length) {
					const next = state.queue.shift();
					if (next()) return;
				}
				if (state.active === 0) semaphores.delete(key);
			});
			return true;
		};
		const onAbort = () => {
			if (settled) return;
			settled = true;
			const idx = state.queue.indexOf(grant);
			if (idx >= 0) state.queue.splice(idx, 1);
			if (state.active === 0 && state.queue.length === 0) semaphores.delete(key);
			reject(signal.reason ?? new Error("aborted"));
		};
		if (state.active < cap) {
			grant();
		} else {
			state.queue.push(grant);
			signal?.addEventListener?.("abort", onAbort, { once: true });
		}
	});
}

function defaultConfigPath(env = process.env) {
	if (env.MINERU_CONFIG_PATH) return env.MINERU_CONFIG_PATH;
	if (process.platform === "win32" && env.APPDATA) {
		return join(env.APPDATA, "tokenworks-desktop-harness", "mineru.json");
	}
	if (env.HOME) {
		return join(env.HOME, ".config", "tokenworks", "mineru.json");
	}
	return null;
}

function readJsonFileSafe(filePath) {
	if (!filePath || !existsSync(filePath)) return null;
	try {
		const parsed = JSON.parse(readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
		return parsed && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
}

function readSecretFileSafe(filePath) {
	if (!filePath || !existsSync(filePath)) return "";
	try {
		return readFileSync(filePath, "utf8").replace(/^\uFEFF/, "").trim();
	} catch {
		return "";
	}
}

/**
 * 解析 MinerU 配置；未配置 MINERU_BASE_URL（且本机配置文件不存在）时返回 null。
 */
export function resolveMineruConfig({ env = process.env, configPath } = {}) {
	const fileCfg = readJsonFileSafe(configPath ?? defaultConfigPath(env)) ?? {};
	const rawUrl = String(env.MINERU_BASE_URL ?? fileCfg.baseUrl ?? fileCfg.MINERU_BASE_URL ?? "").trim().replace(/\/+$/, "");
	if (!rawUrl) return null;
	let parsed;
	try {
		parsed = new URL(rawUrl);
	} catch {
		return null;
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
	let apiKey = String(env.MINERU_API_KEY ?? fileCfg.apiKey ?? fileCfg.MINERU_API_KEY ?? "").trim();
	if (!apiKey) {
		const keyFile = String(env.MINERU_API_KEY_FILE ?? fileCfg.apiKeyFile ?? "").trim();
		if (keyFile) apiKey = readSecretFileSafe(keyFile);
	}
	const tier = String(env.MINERU_TIER ?? fileCfg.tier ?? "basic").trim() || "basic";
	const maxConcurrency = Math.max(1, Math.min(4, Math.trunc(Number(env.MINERU_MAX_CONCURRENCY ?? fileCfg.maxConcurrency ?? 1)) || 1));
	const timeoutSec = Math.max(30, Math.min(1800, Number(env.MINERU_TIMEOUT ?? fileCfg.timeoutSec ?? 900) || 900));
	const pollIntervalSec = Math.max(0.2, Math.min(30, Number(env.MINERU_POLL_INTERVAL ?? fileCfg.pollIntervalSec ?? 2) || 2));
	return {
		baseUrl: rawUrl,
		apiKey,
		tier,
		maxConcurrency,
		timeoutMs: Math.round(timeoutSec * 1000),
		pollIntervalMs: Math.round(pollIntervalSec * 1000)
	};
}

function authHeaders(apiKey, extra = {}) {
	return {
		...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
		...extra
	};
}

function extractResultFileId(task) {
	if (!task || typeof task !== "object") return null;
	const direct = task.result_file_id ?? task.output_file_id ?? task.zip_file_id ?? task.result?.file_id;
	if (direct) return String(direct);
	const list = task.files ?? task.outputs ?? task.artifacts ?? task.results ?? [];
	if (Array.isArray(list)) {
		for (const item of list) {
			const candidate = item?.result_file_id ?? item?.output_file_id ?? item?.zip_file_id ?? item?.result?.file_id ?? item?.outputs?.[0]?.file_id;
			if (candidate) return String(candidate);
		}
		// 若 outputs/artifacts 数组里直接是产出文件对象（含 file_id/id）
		if (Array.isArray(task.outputs) && task.outputs[0]) {
			const id = task.outputs[0].file_id ?? task.outputs[0].id;
			if (id) return String(id);
		}
		if (Array.isArray(task.artifacts) && task.artifacts[0]) {
			const id = task.artifacts[0].file_id ?? task.artifacts[0].id;
			if (id) return String(id);
		}
	}
	return null;
}

function readBoundedZipEntry(entry, maxBytes) {
	return new Promise((resolve, reject) => {
		const stream = entry.nodeStream("nodebuffer");
		const chunks = [];
		let total = 0;
		let settled = false;
		const finish = (err, value) => {
			if (settled) return;
			settled = true;
			if (err) reject(err);
			else resolve(value);
		};
		stream.on("data", (chunk) => {
			total += chunk.length;
			if (total > maxBytes) {
				stream.destroy();
				finish(new Error(`MinerU 解压条目超过 ${Math.round(maxBytes / 1048576)} MB 安全上限`));
				return;
			}
			chunks.push(chunk);
		});
		stream.on("error", (err) => finish(err));
		stream.on("end", () => finish(null, Buffer.concat(chunks, total)));
	});
}

async function readBoundedResponse(res, maxBytes) {
	const headerLen = Number(res.headers?.get?.("content-length"));
	if (Number.isFinite(headerLen) && headerLen > maxBytes) {
		await res.body?.cancel?.().catch(() => {});
		throw new Error(`MinerU 返回内容超过 ${Math.round(maxBytes / 1048576)} MB 安全上限`);
	}
	if (typeof res.body?.getReader === "function") {
		const reader = res.body.getReader();
		const chunks = [];
		let total = 0;
		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				if (!value) continue;
				total += value.byteLength;
				if (total > maxBytes) {
					await reader.cancel().catch(() => {});
					throw new Error(`MinerU 返回内容超过 ${Math.round(maxBytes / 1048576)} MB 安全上限`);
				}
				chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
			}
		} finally {
			reader.releaseLock?.();
		}
		return Buffer.concat(chunks, total);
	}
	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length > maxBytes) {
		throw new Error(`MinerU 返回内容超过 ${Math.round(maxBytes / 1048576)} MB 安全上限`);
	}
	return buf;
}

function extractResultTarget(task, baseUrl) {
	if (!task || typeof task !== "object") return null;
	const directUrl = task.result_url ?? task.files?.[0]?.result_url ?? task.outputs?.[0]?.url;
	if (typeof directUrl === "string" && directUrl.trim()) {
		return new URL(directUrl.trim(), `${baseUrl}/`).toString();
	}
	const fileId = extractResultFileId(task) ?? task.files?.[0]?.file_id ?? task.files?.[0]?.id ?? null;
	if (!fileId) return null;
	return `${baseUrl}/v1/files/${encodeURIComponent(String(fileId))}/content`;
}
export async function extractMarkdownFromMineruZip(buffer, { maxZipBytes = MAX_ZIP_BYTES, maxMdBytes = MAX_MD_BYTES } = {}) {
	if (!buffer || buffer.length === 0) throw new Error("MinerU 返回内容为空");
	if (buffer.length > maxZipBytes) throw new Error("MinerU 返回 ZIP 超过安全上限");
	const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
	if (!isZip) {
		if (buffer.length > maxMdBytes) throw new Error("MinerU 返回文本超过安全上限");
		return buffer.toString("utf8").trim();
	}
	const zip = await JSZip.loadAsync(buffer);
	const mdEntries = [];
	for (const [name, entry] of Object.entries(zip.files)) {
		if (entry.dir) continue;
		const normalized = name.replace(/\\/g, "/");
		if (normalized.startsWith("__MACOSX/") || normalized.split("/").includes("..")) continue;
		if (!/\.md$/i.test(normalized)) continue;
		mdEntries.push({ name: normalized, entry });
	}
	if (!mdEntries.length) throw new Error("MinerU 返回的 ZIP 中未找到 Markdown 文件");
	let bestText = "";
	for (const { entry } of mdEntries) {
		let raw;
		try {
			raw = await readBoundedZipEntry(entry, maxMdBytes);
		} catch {
			continue;
		}
		const text = raw.toString("utf8").trim();
		if (text.length > bestText.length) bestText = text;
	}
	if (!bestText) throw new Error("MinerU 返回的 Markdown 内容为空或超出安全上限");
	return bestText;
}

/**
 * 调用 MinerU 4.5.5 异步任务 API 解析单个 PDF 文件：
 *   POST /v1/tasks → PUT /v1/tasks/{task_id}/uploads/{file_id} → 轮询 GET /v1/tasks/{task_id} → GET /v1/files/{file_id}/content
 */
export async function parsePdfWithMineru(pdfPath, config, { fetchImpl = fetch, signal } = {}) {
	if (!config?.baseUrl) throw new Error("MinerU 未配置 baseUrl");
	const pdfBuffer = await readFile(pdfPath);
	if (!pdfBuffer.length) throw new Error("PDF 文件为空");
	const fileName = basename(pdfPath) || "document.pdf";
	const timeoutSignal = AbortSignal.timeout(config.timeoutMs);
	const activeSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
	const release = await acquireSlot(config.baseUrl, config.maxConcurrency, activeSignal);
	try {
		activeSignal.throwIfAborted();
		// 1. 创建任务
		const createRes = await fetchImpl(`${config.baseUrl}/v1/tasks`, {
			method: "POST",
			headers: authHeaders(config.apiKey, { "Content-Type": "application/json" }),
			body: JSON.stringify({
				files: [{ file_name: fileName, bytes: pdfBuffer.length }],
				tier: config.tier
			}),
			signal: activeSignal
		});
		if (!createRes.ok) {
			await createRes.body?.cancel?.().catch(() => {});
			throw new Error(`MinerU 创建任务失败（HTTP ${createRes.status}）`);
		}
		const created = await createRes.json();
		const taskId = String(created?.task_id ?? created?.id ?? "").trim();
		const fileInfo = created?.files?.[0] ?? created?.uploads?.[0] ?? null;
		const uploadFileId = String(fileInfo?.file_id ?? fileInfo?.id ?? "").trim();
		const rawUploadUrl = fileInfo?.upload?.url ?? fileInfo?.upload_url ?? null;
		if (!taskId || (!uploadFileId && !rawUploadUrl)) {
			throw new Error("MinerU 创建任务响应缺少 task_id 或 file_id");
		}
		const parsedBaseOrigin = new URL(config.baseUrl).origin;
		const parsedUploadUrl = rawUploadUrl
			? new URL(rawUploadUrl, `${config.baseUrl}/`)
			: new URL(`${config.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}/uploads/${encodeURIComponent(uploadFileId)}`);
		if (parsedUploadUrl.protocol !== "http:" && parsedUploadUrl.protocol !== "https:") {
			throw new Error("MinerU 返回的上传地址协议不受支持");
		}
		const sameOriginUpload = parsedUploadUrl.origin === parsedBaseOrigin;
		const serverUploadHeaders = fileInfo?.upload?.headers && typeof fileInfo.upload.headers === "object" ? fileInfo.upload.headers : {};

		// 2. 上传 PDF（仅当上传地址与 MinerU 同源时附带 Bearer Token，避免向外部对象存储泄露密钥）
		const uploadRes = await fetchImpl(parsedUploadUrl.toString(), {
			method: "PUT",
			headers: sameOriginUpload
				? authHeaders(config.apiKey, { "Content-Type": "application/pdf", ...serverUploadHeaders })
				: { "Content-Type": "application/pdf", ...serverUploadHeaders },
			body: pdfBuffer,
			signal: activeSignal
		});
		if (!uploadRes.ok) {
			await uploadRes.body?.cancel?.().catch(() => {});
			throw new Error(`MinerU 上传 PDF 失败（HTTP ${uploadRes.status}）`);
		}
		await uploadRes.body?.cancel?.().catch(() => {});

		// 3. 轮询状态直到完成
		let taskState = null;
		while (true) {
			activeSignal.throwIfAborted();
			const statusRes = await fetchImpl(`${config.baseUrl}/v1/tasks/${encodeURIComponent(taskId)}`, {
				method: "GET",
				headers: authHeaders(config.apiKey),
				signal: activeSignal
			});
			if (!statusRes.ok) {
				await statusRes.body?.cancel?.().catch(() => {});
				throw new Error(`MinerU 查询任务失败（HTTP ${statusRes.status}）`);
			}
			taskState = await statusRes.json();
			const status = String(taskState?.status ?? taskState?.state ?? "").toLowerCase();
			if (DONE_STATUS.has(status)) break;
			if (FAILED_STATUS.has(status)) {
				const reason = String(taskState?.error?.message ?? taskState?.error ?? taskState?.message ?? status).slice(0, 160);
				throw new Error(`MinerU 解析失败：${reason}`);
			}
			await sleep(config.pollIntervalMs, undefined, { signal: activeSignal });
		}

		// 4. 下载结果 ZIP 并提取 Markdown（支持 files[0].result_url 与 /v1/files/{file_id}/content，同源才附带 Bearer Token）
		const resultUrlStr = extractResultTarget(taskState, config.baseUrl);
		if (!resultUrlStr) throw new Error("MinerU 任务已完成但未返回结果地址或 file_id");
		const parsedResultUrl = new URL(resultUrlStr);
		if (parsedResultUrl.protocol !== "http:" && parsedResultUrl.protocol !== "https:") {
			throw new Error("MinerU 返回的下载地址协议不受支持");
		}
		const sameOriginResult = parsedResultUrl.origin === parsedBaseOrigin;
		const contentRes = await fetchImpl(parsedResultUrl.toString(), {
			method: "GET",
			headers: sameOriginResult ? authHeaders(config.apiKey) : {},
			signal: activeSignal
		});
		if (!contentRes.ok) {
			await contentRes.body?.cancel?.().catch(() => {});
			throw new Error(`MinerU 下载结果失败（HTTP ${contentRes.status}）`);
		}
		const buf = await readBoundedResponse(contentRes, MAX_ZIP_BYTES);
		const text = await extractMarkdownFromMineruZip(buf);
		return { available: true, text, source: "mineru" };
	} finally {
		release();
	}
}

/**
 * 统一 PDF 转换入口：若本机已配置 MinerU 且目标为 PDF，优先调 MinerU；
 * 不可达/超时/报错时自动记录脱敏警告并降级回宿主本地 MarkItDown 转换。
 */
export async function convertDocumentWithMineruFallback(sourcePath, {
	runtime,
	runtimeOptions = {},
	env = process.env,
	config,
	logger,
	signal,
	fetchImpl = fetch
} = {}) {
	const isPdf = extname(String(sourcePath ?? "")).toLowerCase() === ".pdf";
	const mineruConfig = config !== undefined ? config : resolveMineruConfig({ env });
	if (isPdf && mineruConfig) {
		try {
			return await parsePdfWithMineru(sourcePath, mineruConfig, { fetchImpl, signal });
		} catch (error) {
			if (signal?.aborted) throw error;
			const msg = String(error?.message ?? error ?? "unknown error").slice(0, 200);
			logger?.warn?.(`mineru: fallback to local converter (${msg})`);
		}
	}
	return runtime.convert(sourcePath, runtimeOptions);
}
