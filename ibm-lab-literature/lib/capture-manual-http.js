/**
 * 浏览器主动捕获的本机 HTTP 端点（纯 Node，不依赖 Cordis/宿主包）。
 *
 * Native Host 从插件启动器注入的状态文件里取得 loopback origin 与进程口令，
 * 以无 Origin + `x-capture-bridge-secret` 请求布防或作废监听窗口。网页即使
 * 猜到随机端口也无法布防；任务与归档仍由 LabCaptureService 负责。
 */

const UPLOAD_PATH = "/api/lab-capture-upload";

export const CAPTURE_MANUAL_PATH = "/api/lab-capture-manual";
export const CAPTURE_MANUAL_CANCEL_PATH = "/api/lab-capture-manual/cancel";

const MANUAL_ARM_BODY_LIMIT = 8 * 1024;
const MANUAL_LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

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

async function readJsonBody(req, limit = MANUAL_ARM_BODY_LIMIT) {
	if (req.body instanceof Buffer) {
		if (req.body.byteLength > limit) throw new Error("body too large");
		return req.body.byteLength ? JSON.parse(req.body.toString("utf8")) : {};
	}
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		total += chunk.length;
		if (total > limit) throw new Error("body too large");
		chunks.push(chunk);
	}
	const raw = Buffer.concat(chunks).toString("utf8");
	return raw ? JSON.parse(raw) : {};
}

/** 从扩展回传的 uploadUrl 中取出一次性令牌；地址必须是本机捕获上传端点。 */
export function manualUploadToken(value) {
	let url;
	try { url = new URL(String(value ?? "")); } catch { throw new Error("uploadUrl 无效"); }
	if (url.protocol !== "http:" || !MANUAL_LOOPBACK_HOSTS.has(url.hostname.toLowerCase())
		|| url.pathname !== UPLOAD_PATH || url.username || url.password || url.hash) {
		throw new Error("uploadUrl 不是本机捕获上传地址");
	}
	const keys = [...url.searchParams.keys()];
	if (keys.length !== 1 || keys[0] !== "token" || !url.searchParams.get("token")) {
		throw new Error("uploadUrl 必须只包含一次性令牌");
	}
	return url.searchParams.get("token");
}

/**
 * 主动捕获布防：扩展在没有桌面任务时向插件申请一个监听窗口。
 * 只接受 Native Host（无 Origin + 本机 + 启动器注入的口令）。
 */
export function createManualCaptureHandler(capture) {
	return async (req, res) => {
		if (String(req.method ?? "").toUpperCase() !== "POST") {
			sendError(res, 405, "method not allowed; use POST");
			return;
		}
		if (req.headers?.origin) {
			sendError(res, 403, "capture manual arm only accepts the native bridge");
			return;
		}
		if (!capture.bridgeAuthorized?.(req)) {
			sendError(res, 403, "capture manual arm requires the bridge secret");
			return;
		}
		let body;
		try { body = await readJsonBody(req); }
		catch {
			sendError(res, 400, "capture manual arm expects a JSON body");
			return;
		}
		try {
			if (body?.kind !== undefined && body.kind !== "pdf") throw new Error("主动捕获只支持 PDF");
			const projectId = body?.projectId ? String(body.projectId) : undefined;
			const { task, token, project } = await capture.createManualCaptureTask({
				projectId,
				ttlMs: Number(body?.expiresInMs)
			});
			sendJson(res, 200, {
				ok: true,
				taskId: task.id,
				kind: task.kind,
				expiresAt: task.expiresAt,
				projectId: task.projectId,
				projectTitle: String(project?.name ?? ""),
				uploadUrl: capture.uploadUrlForToken(token)
			});
		} catch (error) {
			sendError(res, 409, String(error?.message ?? error ?? "无法启动主动捕获"));
		}
	};
}

/** 主动捕获取消：扩展结束监听窗口或桌面开始新任务时作废旧令牌。 */
export function createManualCaptureCancelHandler(capture) {
	return async (req, res) => {
		if (String(req.method ?? "").toUpperCase() !== "POST") {
			sendError(res, 405, "method not allowed; use POST");
			return;
		}
		if (req.headers?.origin) {
			sendError(res, 403, "capture manual cancel only accepts the native bridge");
			return;
		}
		if (!capture.bridgeAuthorized?.(req)) {
			sendError(res, 403, "capture manual cancel requires the bridge secret");
			return;
		}
		try {
			const body = await readJsonBody(req);
			const task = await capture.cancelManualTaskByToken(manualUploadToken(body?.uploadUrl));
			sendJson(res, 200, { ok: true, taskId: task?.id, status: task?.status });
		} catch (error) {
			sendJson(res, 409, { ok: false, error: String(error?.message ?? error ?? "cancel failed") });
		}
	};
}