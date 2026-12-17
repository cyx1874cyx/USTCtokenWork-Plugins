/**
 * 浏览器捕获的 loopback 入口（词元工坊等受认证宿主）。
 *
 * 宿主的 webServer 只对自家渲染层开放（cookie 鉴权），外部浏览器打不开；
 * 因此捕获页与上传端点改由本插件在 127.0.0.1 的临时端口上单独提供：
 *   - GET /lab/capture/?taskId=...   布防页（扩展 content script 注入）
 *   - PUT /api/lab-capture-upload    与宿主内路由共用同一个上传处理器
 * 令牌只走 URL fragment；任务/归档仍由 LabCaptureService 负责。
 */

import { createServer } from "node:http";

const TASK_ID_RE = /^capture-[a-z0-9]+$/;

/** handoff 路由由母插件定义；这里只使用同一常量，避免子插件自造路径。 */
export const DEFAULT_HANDOFF_PATH = "/lab/capture/";

export function buildHandoffUrl(origin, taskId, token, handoffPath = DEFAULT_HANDOFF_PATH) {
	return `${origin}${handoffPath}?taskId=${encodeURIComponent(taskId)}#t=${encodeURIComponent(token)}`;
}

function send(res, status, contentType, body, headers = {}) {
	const buffer = Buffer.from(body, "utf8");
	res.writeHead(status, {
		"content-type": contentType,
		"content-length": String(buffer.byteLength),
		"cache-control": "no-store",
		"x-content-type-options": "nosniff",
		...headers
	});
	res.end(buffer);
}

function handoffTaskId(requestUrl, handoffPath) {
	let url;
	try { url = new URL(String(requestUrl ?? ""), "http://localhost"); } catch { return undefined; }
	if (url.pathname !== handoffPath) return undefined;
	const keys = [...url.searchParams.keys()];
	if (keys.length !== 1 || keys[0] !== "taskId") return undefined;
	const id = url.searchParams.get("taskId") ?? "";
	return TASK_ID_RE.test(id) ? id : undefined;
}

/**
 * @param {object} options
 * @param {{ getTask: (id: string) => object | undefined }} options.capture
 * @param {(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => Promise<void>} options.uploadHandler
 * @param {string} options.uploadPath
 * @param {string} [options.cancelPath]
 * @param {(req, res) => Promise<void>} [options.cancelHandler]
 * @param {string} [options.manualPath]
 * @param {(req, res) => Promise<void>} [options.manualHandler]
 * @param {string} [options.manualCancelPath]
 * @param {(req, res) => Promise<void>} [options.manualCancelHandler]
 * @param {string} [options.batchPath]
 * @param {(req, res) => Promise<void>} [options.batchHandler]
 * @param {string} [options.browserLabel]
 * @param {{ warn?: (message: string) => void }} [options.logger]
 */
export async function startCaptureLoopbackServer({
	capture, uploadHandler, uploadPath, cancelHandler, cancelPath, handoffPath = DEFAULT_HANDOFF_PATH,
	renderPage, isLoopback, browserLabel, logger,
	manualHandler, manualPath, manualCancelHandler, manualCancelPath,
	batchHandler, batchPath
}) {
	if (typeof renderPage !== "function" || typeof isLoopback !== "function") {
		throw new Error("capture handoff page renderer unavailable");
	}
	const server = createServer((req, res) => {
		const run = async () => {
			if (!isLoopback(req)) {
				send(res, 403, "text/plain;charset=utf-8", "capture handoff is only served on loopback");
				return;
			}
			const method = String(req.method ?? "").toUpperCase();
			const pathname = (() => {
				try { return new URL(String(req.url ?? "/"), "http://localhost").pathname; } catch { return ""; }
			})();
			if (pathname === uploadPath) {
				await uploadHandler(req, res);
				return;
			}
			if (cancelPath && pathname === cancelPath && cancelHandler) {
				await cancelHandler(req, res);
				return;
			}
			if (batchPath && pathname === batchPath && batchHandler) {
				await batchHandler(req, res);
				return;
			}
			if (manualPath && pathname === manualPath && manualHandler) {
				await manualHandler(req, res);
				return;
			}
			if (manualCancelPath && pathname === manualCancelPath && manualCancelHandler) {
				await manualCancelHandler(req, res);
				return;
			}
			if (pathname !== handoffPath) {
				send(res, 404, "text/plain;charset=utf-8", "not found");
				return;
			}
			if (method !== "GET") {
				res.setHeader("allow", "GET");
				send(res, 405, "text/plain;charset=utf-8", "method not allowed");
				return;
			}
			const taskId = handoffTaskId(req.url, handoffPath);
			const task = taskId ? capture.getTask(taskId) : undefined;
			if (!task) {
				send(res, 404, "text/plain;charset=utf-8", "capture task not found");
				return;
			}
			send(res, 200, "text/html;charset=utf-8", renderPage({
				id: task.id,
				kind: task.kind,
				expiresAt: task.expiresAt,
				publisherUrl: task.publisherUrl ?? "",
				status: task.status
			}, { browserLabel }));
		};
		void run().catch((error) => {
			logger?.warn?.("labCapture: loopback request failed: " + String(error));
			if (!res.headersSent) send(res, 500, "text/plain;charset=utf-8", "capture handoff failed");
			else res.destroy?.();
		});
	});
	server.requestTimeout = 5 * 60_000;
	server.headersTimeout = 30_000;
	await new Promise((resolvePromise, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", reject);
			resolvePromise();
		});
	});
	const origin = `http://127.0.0.1:${server.address().port}`;
	return {
		origin,
		close: () => new Promise((resolvePromise) => {
			server.close(() => resolvePromise());
			server.closeAllConnections?.();
		})
	};
}