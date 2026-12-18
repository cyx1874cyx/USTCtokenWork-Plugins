/**
 * 批量文献捕获的本机 loopback 队列暂存与 HTTP 端点（纯 Node，不依赖 Cordis/宿主包）。
 *
 * 批量捕获队列可能包含多达 200 篇文献，直接塞进 URL fragment 会触发 Windows / 浏览器
 * URL 长度上限截断。本模块把队列暂存在当前进程内存中，URL 只携带定长 batchId，
 * handoff 页同源凭首个任务的一次性令牌（X-Capture-Token）拉取完整队列。
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const CAPTURE_BATCH_PATH = "/api/lab-capture-batch";

/** 单次批量捕获上限：200 篇；超出时自动取前 200 篇开始获取并提示剩余篇数。 */
export const CAPTURE_BATCH_MAX_ITEMS = 200;

/** 批量捕获任务最长有效期：4 小时（大批量连续下载不再在 20 分钟后全线过期）。 */
export const CAPTURE_BATCH_MAX_TTL_MS = 4 * 60 * 60 * 1000;

/** 文件校验类失败不烧毁一次性令牌：回到 armed，让扩展回退下载或用户重试本页生效。 */
export const RETRYABLE_UPLOAD_ERROR_CODES = new Set([
	"kind-mismatch",
	"payload-too-small",
	"missing-pdf-header",
	"missing-eof",
	"missing-zip-container",
	"too-large"
]);

const BATCH_ID_RE = /^batch-[a-z0-9]+$/;
const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/([a-p]{32})$/i;

function sendJson(res, status, payload) {
	const body = Buffer.from(JSON.stringify(payload), "utf8");
	res.writeHead(status, {
		"content-type": "application/json;charset=utf-8",
		"content-length": String(body.byteLength),
		"cache-control": "no-store"
	});
	res.end(body);
}

function sendError(res, status, message) {
	sendJson(res, status, { ok: false, error: String(message) });
}

function denyBatchOrigin(req) {
	const origin = req?.headers?.origin;
	if (!origin) return false;
	if (CHROME_EXTENSION_ORIGIN_RE.test(origin)) return false;
	try {
		const host = req?.headers?.host;
		if (host && new URL(origin).host === String(host)) return false;
	} catch { /* fallthrough */ }
	return true;
}

/** 判断上传校验失败是否可重试（未过期且属于可恢复的文件校验错误，不烧毁令牌）。 */
export function isRetryableUploadError(reasonCode, expiresAt, now = Date.now()) {
	return RETRYABLE_UPLOAD_ERROR_CODES.has(String(reasonCode ?? ""))
		&& new Date(expiresAt ?? 0).getTime() > now;
}

/** 创建进程内批量队列存储（按首篇一次性令牌的 SHA-256 校验）。 */
export function createCaptureBatchStore({ defaultTtlMs = 20 * 60 * 1000 } = {}) {
	const batches = new Map();

	function registerBatch(items, now = Date.now()) {
		const first = items?.[0];
		if (!first) throw new Error("批量捕获队列为空");
		const token = new URL(first.uploadUrl).searchParams.get("token") ?? "";
		if (!token) throw new Error("批量捕获首篇缺少一次性令牌");
		for (const [id, entry] of batches.entries()) {
			if (entry.expiresAt <= now) batches.delete(id);
		}
		const batchId = `batch-${now.toString(36)}${randomBytes(4).toString("hex")}`;
		const maxExpiresAt = items.reduce((max, item) => {
			const ms = new Date(item?.expiresAt ?? 0).getTime();
			return Number.isFinite(ms) ? Math.max(max, ms) : max;
		}, now + defaultTtlMs);
		const tokenSha256 = createHash("sha256").update(token).digest("hex");
		const entry = {
			id: batchId,
			tokenSha256,
			items: items.map((item) => ({ ...item })),
			expiresAt: Math.max(maxExpiresAt, now + defaultTtlMs),
			createdAt: now
		};
		batches.set(batchId, entry);
		return { batchId, token, entry };
	}

	function readBatch(batchId, token, now = Date.now()) {
		if (!BATCH_ID_RE.test(String(batchId ?? ""))) throw new Error("批量捕获队列编号无效");
		const entry = batches.get(batchId);
		if (!entry) throw new Error("批量捕获队列不存在或已失效，请回到客户端重新发起");
		if (entry.expiresAt <= now) {
			batches.delete(batchId);
			throw new Error("批量捕获队列已过期，请回到客户端重新发起");
		}
		const provided = createHash("sha256").update(String(token ?? "")).digest("hex");
		const left = Buffer.from(provided, "hex");
		const right = Buffer.from(entry.tokenSha256, "hex");
		if (left.length !== right.length || !timingSafeEqual(left, right)) {
			const error = new Error("批量捕获令牌校验失败");
			error.code = "unauthorized";
			throw error;
		}
		return entry;
	}

	return { registerBatch, readBatch, batches };
}

/**
 * 批量捕获队列拉取处理器：handoff 页同源携带首个任务令牌（X-Capture-Token）
 * 拉取完整队列，避免大量文献塞进 URL fragment 触发 Windows/浏览器长度上限。
 */
export function createCaptureBatchHandler(capture) {
	return async (req, res) => {
		const method = String(req.method ?? "").toUpperCase();
		if (method !== "GET") {
			sendError(res, 405, "method not allowed; use GET");
			return;
		}
		if (denyBatchOrigin(req)) {
			sendError(res, 403, "cross-site capture batch denied（非法 Origin）");
			return;
		}
		try {
			const url = new URL(req.url ?? CAPTURE_BATCH_PATH, "http://localhost");
			const batchId = url.searchParams.get("batchId") ?? "";
			const token = String(req?.headers?.["x-capture-token"] ?? "");
			const batch = capture.readBatch(batchId, token);
			sendJson(res, 200, { ok: true, batchId: batch.id, items: batch.items });
		} catch (error) {
			const status = error?.code === "unauthorized" ? 403 : 404;
			sendError(res, status, String(error?.message ?? error ?? "capture batch unavailable"));
		}
	};
}
