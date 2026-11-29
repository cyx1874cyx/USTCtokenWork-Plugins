import { createServer as createHttpServer } from "node:http";
import { createServer as createNetServer } from "node:net";

const FINAL_RESULT_STATUSES = new Set(["success", "partial", "failed", "rolled-back"]);

/** Reserve a loopback port for the updater progress endpoint. */
export function findFreeLoopbackPort() {
	return new Promise((resolvePort, reject) => {
		const server = createNetServer();
		server.unref();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address ? address.port : 0;
			server.close(error => error ? reject(error) : resolvePort(port));
		});
	});
}

function publicState(state) {
	const progress = state?.progress ? { ...state.progress } : null;
	const result = state?.result ? { ...state.result } : null;
	if (progress) delete progress.log;
	if (result) delete result.log;
	return { progress, result };
}

/**
 * Serve updater progress over loopback so the page keeps showing download and
 * install stages while the host is stopped for the mother update. The nonce in
 * the path keeps unrelated local pages from discovering the endpoint.
 */
export function startProgressServer({ port, nonce, getState, onError }) {
	return new Promise(resolve => {
		let listening = false;
		const server = createHttpServer((request, response) => {
			const send = (status, value) => {
				const body = JSON.stringify(value);
				response.writeHead(status, {
					"content-type": "application/json; charset=utf-8",
					"content-length": String(Buffer.byteLength(body)),
					"cache-control": "no-store",
					"access-control-allow-origin": "*",
					"access-control-allow-methods": "GET, OPTIONS",
					"access-control-allow-headers": "content-type",
					"x-content-type-options": "nosniff"
				});
				response.end(body);
			};
			if (request.method === "OPTIONS") {
				response.writeHead(204, {
					"access-control-allow-origin": "*",
					"access-control-allow-methods": "GET, OPTIONS",
					"access-control-allow-headers": "content-type"
				});
				response.end();
				return;
			}
			if (request.method !== "GET") {
				send(405, { error: "method-not-allowed" });
				return;
			}
			const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
			if (path === "/progress/" + nonce + "/ack") {
				const result = getState?.()?.result;
				if (!result || result.nonce !== nonce || !FINAL_RESULT_STATUSES.has(result.status)) {
					send(409, { error: "result-not-ready" });
					return;
				}
				server.delivered = true;
				send(200, { ok: true });
				return;
			}
			if (path !== "/progress/" + nonce) {
				send(404, { error: "not-found" });
				return;
			}
			send(200, publicState(getState?.() ?? {}));
		});
		server.delivered = false;
		server.on("error", error => {
			onError?.(error);
			if (!listening) resolve(null);
		});
		server.listen(port, "127.0.0.1", () => {
			listening = true;
			server.unref();
			resolve(server);
		});
	});
}
