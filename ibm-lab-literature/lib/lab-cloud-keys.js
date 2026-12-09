/**
 * 实验室白名单云端数据库 API Key 自动授权客户端（纯内存缓存，不落盘）。
 *
 * 与试剂管理（@ibm-lab/reagents）共用同一套实验室白名单服务器与科大 OIDC 身份：
 * 1. 读取宿主当前已登录的科大 OIDC 身份（sub / email / userName）
 * 2. POST <endpoint>/auth/match 验证白名单并换取短期 HMAC accessToken
 * 3. POST <endpoint>/database-keys 拉取当前实验室授权的数据库 API Key
 *
 * 安全边界：
 * - 服务器下发的 API Key 仅存放在本进程内存中，不写入本地配置文件；
 * - 监听 oidc/accounts-changed，退出或切换账号立即清空缓存；
 * - 仅允许 HTTPS（本机测试允许 http://127.0.0.1 / localhost），且限制超时与响应体大小。
 */

import { request as httpsRequest } from "node:https";
import { checkServerIdentity } from "node:tls";

const DEFAULT_CLOUD_ENDPOINT = "https://polyprodrug.icu/reagents-api";
const DEFAULT_LAB_NAME = "iBM Lab 实验室";
const DIRECT_FALLBACK_IP = "47.117.183.248";
const DIRECT_FALLBACK_HOST = "polyprodrug.icu";
const DEFAULT_TIMEOUT_MS = 8000;
const USERINFO_TIMEOUT_MS = 4000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const ERROR_CACHE_TTL_MS = 45 * 1000;
const MAX_RESPONSE_BYTES = 512 * 1024;
const USTC_PROFILE_ID = "ustc";
const USTC_USERINFO_URL = "https://id.ustc.edu.cn/oidc/userinfo";

export const CLOUD_DATABASE_IDS = Object.freeze([
	"scopus", "wos", "openalex", "semanticscholar", "core", "pubmed", "crossref", "arxiv"
]);

function validateEndpoint(rawUrl) {
	const value = String(rawUrl ?? "").trim().replace(/\/+$/, "");
	if (!value) return "";
	let parsed;
	try { parsed = new URL(value); } catch { throw new Error("云端授权服务器地址格式无效"); }
	const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
	if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
		throw new Error("云端授权服务器地址必须使用 HTTPS");
	}
	return value;
}

function isDirectFallbackEndpoint(endpoint) {
	try {
		const url = new URL(endpoint);
		return url.protocol === "https:"
			&& url.hostname === DIRECT_FALLBACK_HOST
			&& (url.pathname === "/reagents-api" || url.pathname.startsWith("/reagents-api/"));
	} catch {
		return false;
	}
}

function requestViaDirectIp(endpoint, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
	const url = new URL(endpoint);
	const body = typeof init.body === "string" ? init.body : undefined;
	const headers = { ...(init.headers || {}), Host: DIRECT_FALLBACK_HOST };
	if (body !== undefined) headers["Content-Length"] = Buffer.byteLength(body);
	return new Promise((resolve, reject) => {
		const req = httpsRequest({
			host: DIRECT_FALLBACK_IP,
			port: 443,
			path: `${url.pathname}${url.search}`,
			method: init.method || "GET",
			headers,
			servername: "",
			signal: init.signal,
			timeout: timeoutMs,
			checkServerIdentity: (_host, cert) => checkServerIdentity(DIRECT_FALLBACK_HOST, cert)
		}, (res) => {
			const chunks = [];
			let size = 0;
			res.on("data", (chunk) => {
				size += chunk.length;
				if (size > MAX_RESPONSE_BYTES) {
					req.destroy(new Error("云端授权响应体过大"));
					return;
				}
				chunks.push(chunk);
			});
			res.on("error", reject);
			res.on("end", () => {
				const text = Buffer.concat(chunks).toString("utf8");
				resolve({
					ok: res.statusCode >= 200 && res.statusCode < 300,
					status: res.statusCode,
					text: async () => text,
					json: async () => JSON.parse(text)
				});
			});
		});
		req.on("timeout", () => req.destroy(new Error("云端授权请求超时")));
		req.on("error", reject);
		if (body !== undefined) req.write(body);
		req.end();
	});
}

function decodeJwtPayload(token) {
	try {
		const part = String(token || "").split(".")[1];
		if (!part) return null;
		return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
	} catch {
		return null;
	}
}

function normalizeIdentity(raw) {
	if (!raw || typeof raw !== "object") return null;
	const sub = String(raw.sub ?? raw.userId ?? "").trim();
	const userName = String(raw.userName ?? raw.name ?? "").trim();
	const email = raw.email_verified === false ? "" : String(raw.email ?? "").trim().toLowerCase();
	const affiliation = String(raw.affiliation ?? "").trim();
	if (!userName && !sub && !email) return null;
	return { sub, userId: sub, userName: userName || sub, email, affiliation };
}

function identityCacheKey(identity) {
	if (!identity) return "";
	return `${identity.sub}|${identity.email}|${identity.userName}`;
}

export class LabCloudDatabaseKeysClient {
	constructor(ctx, options = {}) {
		this.ctx = ctx;
		this.fetchImpl = typeof options.fetchImpl === "function" ? options.fetchImpl : globalThis.fetch;
		this.directRequest = typeof options.directRequest === "function" ? options.directRequest : requestViaDirectIp;
		this.allowDirectFallback = typeof options.directRequest === "function" || this.fetchImpl === globalThis.fetch;
		this.resolveIdentityOverride = typeof options.resolveIdentity === "function" ? options.resolveIdentity : null;
		this.endpointOverride = options.endpoint ?? null;
		this.staticTokenOverride = options.staticToken ?? null;
		this.timeoutMs = Math.max(1000, Math.min(30000, Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS));
		this.userinfoUrl = String(options.userinfoUrl || USTC_USERINFO_URL);
		this.preferDirect = false;
		this.cache = null;
		this.userinfoCache = null;
		this.accountEpoch = 0;
		this.inflight = null;
		this.authInflight = null;

		if (typeof ctx?.on === "function") {
			const off = ctx.on("oidc/accounts-changed", (event) => {
				if (!event?.profileID || event.profileID === USTC_PROFILE_ID) {
					this.accountEpoch += 1;
					this.userinfoCache = null;
					this.cache = null;
					this.inflight = null;
					this.authInflight = null;
				}
			});
			if (typeof off === "function" && typeof ctx?.effect === "function") {
				ctx.effect(() => off);
			}
		}
	}

	clearCache() {
		this.cache = null;
	}

	resolveEndpoint() {
		const raw = this.endpointOverride
			?? process.env.IBM_LAB_DATABASE_KEYS_CLOUD_URL
			?? process.env.IBM_LAB_REAGENTS_CLOUD_URL
			?? DEFAULT_CLOUD_ENDPOINT;
		return validateEndpoint(raw);
	}

	resolveStaticToken() {
		return String(
			this.staticTokenOverride
			?? process.env.IBM_LAB_DATABASE_KEYS_CLOUD_TOKEN
			?? process.env.IBM_LAB_REAGENTS_CLOUD_TOKEN
			?? ""
		).trim();
	}

	async resolveCurrentAuth(depth = 0) {
		if (depth === 0 && this.authInflight && this.authInflight.epoch === this.accountEpoch) {
			return this.authInflight.promise;
		}
		const startEpoch = this.accountEpoch;
		const promise = this._resolveCurrentAuthOnce(depth, startEpoch);
		if (depth === 0) {
			this.authInflight = { epoch: startEpoch, promise };
			promise.finally(() => {
				if (this.authInflight?.promise === promise) this.authInflight = null;
			});
		}
		return promise;
	}

	async _resolveCurrentAuthOnce(depth, startEpoch) {
		if (this.resolveIdentityOverride) {
			const override = await this.resolveIdentityOverride();
			if (typeof override === "string" && override.trim()) {
				return { token: override.trim(), identity: normalizeIdentity(decodeJwtPayload(override.trim())) };
			}
			if (override && typeof override === "object") {
				const token = String(override.token || "").trim();
				const identity = normalizeIdentity(override.identity || (token ? decodeJwtPayload(token) : override));
				if (token || identity) return { token, identity };
			}
			return null;
		}
		const accounts = this.ctx?.get?.("oidcAccounts");
		if (!accounts || typeof accounts.status !== "function") return null;

		let status;
		try {
			const res = await accounts.status(USTC_PROFILE_ID);
			status = res?.ok === true ? res.value : res;
		} catch {
			return null;
		}
		if (this.accountEpoch !== startEpoch) {
			return depth < 2 ? this.resolveCurrentAuth(depth + 1) : null;
		}
		if (!status || (status.state && status.state !== "connected")) {
			this.userinfoCache = null;
			return null;
		}

		const statusName = String(status.userName ?? status.name ?? "").trim();
		const statusAffiliation = String(status.affiliation ?? "").trim();
		let token = "";
		let claims = null;
		if (typeof accounts.identityToken === "function") {
			try {
				const tok = await accounts.identityToken(USTC_PROFILE_ID);
				token = String(tok?.token || "").trim();
				if (token) claims = decodeJwtPayload(token);
			} catch {
				token = "";
				claims = null;
			}
		}

		if (this.userinfoCache && this.userinfoCache.epoch === startEpoch && this.userinfoCache.statusName === statusName && Date.now() - this.userinfoCache.at < CACHE_TTL_MS) {
			return { token, identity: this.userinfoCache.identity };
		}

		if (!claims && typeof accounts.authorizedFetch === "function") {
			let timer;
			const controller = new AbortController();
			try {
				const timeoutPromise = new Promise((_, reject) => {
					timer = setTimeout(() => { controller.abort(); reject(new Error("OIDC UserInfo timeout")); }, USERINFO_TIMEOUT_MS);
				});
				const fetchTask = (async () => {
					const response = await accounts.authorizedFetch(USTC_PROFILE_ID, this.userinfoUrl, {
						headers: { accept: "application/json" },
						signal: controller.signal
					});
					return response?.ok ? response.json() : null;
				})();
				claims = await Promise.race([fetchTask, timeoutPromise]);
				fetchTask.catch(() => {});
			} catch {
				claims = null;
			} finally {
				if (timer) clearTimeout(timer);
			}
		}

		if (this.accountEpoch !== startEpoch) {
			return depth < 2 ? this.resolveCurrentAuth(depth + 1) : null;
		}
		const identity = normalizeIdentity({
			...(claims || {}),
			userName: statusName || claims?.name,
			affiliation: statusAffiliation || claims?.affiliation
		});
		if (identity) {
			this.userinfoCache = { epoch: startEpoch, statusName, at: Date.now(), identity };
		}
		return (token || identity) ? { token, identity } : null;
	}

	async postJson(url, payload, extraHeaders = {}) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		const init = {
			method: "POST",
			headers: { "Content-Type": "application/json", Accept: "application/json", ...extraHeaders },
			body: JSON.stringify(payload),
			signal: controller.signal
		};
		try {
			const canDirect = this.allowDirectFallback && isDirectFallbackEndpoint(url);
			let response;
			if (canDirect && this.preferDirect) {
				response = await this.directRequest(url, init, this.timeoutMs);
			} else {
				try {
					response = await this.fetchImpl(url, init);
				} catch (error) {
					if (!canDirect || controller.signal.aborted) throw error;
					response = await this.directRequest(url, init, this.timeoutMs);
					this.preferDirect = true;
				}
			}
			const text = await response.text();
			let data = {};
			try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
			return { ok: response.ok, status: response.status, data };
		} finally {
			clearTimeout(timer);
		}
	}

	async fetchAuthorizedKeys({ forceRefresh = false, accessCode = "" } = {}) {
		const startEpoch = this.accountEpoch;
		let endpoint;
		try {
			endpoint = this.resolveEndpoint();
		} catch (error) {
			return { status: "error", matched: false, labName: DEFAULT_LAB_NAME, message: error.message, keys: {}, authorizedIds: [] };
		}
		if (!endpoint) {
			return { status: "disabled", matched: false, labName: DEFAULT_LAB_NAME, message: "未配置云端授权服务", keys: {}, authorizedIds: [] };
		}

		const effectiveAccessCode = String(accessCode || process.env.IBM_LAB_DATABASE_KEYS_ACCESS_CODE || "").trim();
		const requestKey = `${startEpoch}:${endpoint}:${effectiveAccessCode ? "code" : "nocode"}`;
		if (!forceRefresh && this.cache && this.cache.requestKey === requestKey) {
			const ttl = this.cache.result.status === "error" ? ERROR_CACHE_TTL_MS : CACHE_TTL_MS;
			if (Date.now() - this.cache.at < ttl) return this.cache.result;
		}
		if (!forceRefresh && this.inflight && this.inflight.requestKey === requestKey) {
			return this.inflight.promise;
		}

		const run = (async () => {
			const auth = await this.resolveCurrentAuth();
			if (!auth || (!auth.token && !auth.identity)) {
				if (this.accountEpoch === startEpoch) this.cache = null;
				return {
					status: "unauthenticated",
					matched: false,
					labName: DEFAULT_LAB_NAME,
					message: "登录科大账号后，实验室白名单成员将自动获得数据库 API Key 授权",
					keys: {},
					authorizedIds: []
				};
			}

			const idKey = `${requestKey}:${identityCacheKey(auth.identity) || auth.token.slice(-16)}`;
			if (!forceRefresh && this.cache && this.cache.key === idKey) {
				const ttl = this.cache.result.status === "error" ? ERROR_CACHE_TTL_MS : CACHE_TTL_MS;
				if (Date.now() - this.cache.at < ttl) return this.cache.result;
			}

			let keysRes = null;
			let labName = DEFAULT_LAB_NAME;

			// 1. 优先直传宿主 OIDC ID Token（若宿主提供）
			if (auth.token) {
				try {
					keysRes = await this.postJson(`${endpoint}/database-keys`, {}, {
						Authorization: `Bearer ${auth.token}`
					});
				} catch (error) {
					return {
						status: "error",
						matched: false,
						labName,
						message: `实验室授权服务暂不可达：${error?.name === "AbortError" ? "请求超时" : (error?.message || "网络错误")}`,
						keys: {},
						authorizedIds: []
					};
				}
			}

			// 2. 宿主不暴露原始 ID Token（如 TokenWorks 桌面版）或 ID Token 未通过时，回退到与试剂管理一致的 /auth/match 白名单流程
			if ((!keysRes || keysRes.status === 401) && auth.identity) {
				const staticToken = this.resolveStaticToken();
				const matchHeaders = staticToken ? { Authorization: `Bearer ${staticToken}` } : {};
				let matchRes;
				try {
					matchRes = await this.postJson(`${endpoint}/auth/match`, {
						provider: USTC_PROFILE_ID,
						sub: auth.identity.sub || undefined,
						userName: auth.identity.userName,
						email: auth.identity.email || undefined,
						affiliation: auth.identity.affiliation || undefined
					}, matchHeaders);
				} catch (error) {
					return {
						status: "error",
						matched: false,
						labName,
						message: `实验室授权服务暂不可达：${error?.name === "AbortError" ? "请求超时" : (error?.message || "网络错误")}`,
						keys: {},
						authorizedIds: []
					};
				}
				if (!matchRes.ok) {
					return {
						status: "error",
						matched: false,
						labName,
						message: matchRes.data?.error || `实验室授权服务异常（HTTP ${matchRes.status}）`,
						keys: {},
						authorizedIds: []
					};
				}
				labName = String(matchRes.data?.labName || DEFAULT_LAB_NAME);
				if (!matchRes.data?.matched) {
					return {
						status: "not-matched",
						matched: false,
						labName,
						message: String(matchRes.data?.message || "当前账号不在实验室白名单中，可手动填写个人 API Key"),
						keys: {},
						authorizedIds: []
					};
				}
				const sessionToken = String(matchRes.data?.accessToken || staticToken || "").trim();
				const keyHeaders = {
					...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
					...(effectiveAccessCode ? { "X-Lab-Access-Code": effectiveAccessCode } : {})
				};
				try {
					keysRes = await this.postJson(`${endpoint}/database-keys`, {
						userName: auth.identity.userName,
						sub: auth.identity.sub || undefined,
						email: auth.identity.email || undefined
					}, keyHeaders);
				} catch (error) {
					return {
						status: "error",
						matched: true,
						labName,
						message: `拉取实验室数据库 Key 失败：${error?.name === "AbortError" ? "请求超时" : (error?.message || "网络错误")}`,
						keys: {},
						authorizedIds: []
					};
				}
			}

			if (!keysRes) {
				return {
					status: "error",
					matched: false,
					labName,
					message: "未能获取登录身份信息，请重新登录科大账号后重试",
					keys: {},
					authorizedIds: []
				};
			}
			if (keysRes.status === 404) {
				return {
					status: "unsupported",
					matched: false,
					labName,
					message: "实验室云端服务尚未启用数据库 Key 自动授权接口",
					keys: {},
					authorizedIds: []
				};
			}
			if (keysRes.status === 403) {
				return {
					status: "not-matched",
					matched: false,
					labName,
					message: String(keysRes.data?.error || "当前账号不在实验室白名单中，可手动填写个人 API Key"),
					keys: {},
					authorizedIds: []
				};
			}
			if (keysRes.status === 401) {
				const errText = String(keysRes.data?.error || "");
				if (errText.includes("授权码") || errText.includes("X-Lab-Access-Code")) {
					return {
						status: "access-code-required",
						matched: true,
						labName,
						message: "已验证实验室白名单，请输入实验室授权码以同步数据库 API Key",
						keys: {},
						authorizedIds: []
					};
				}
				return {
					status: "error",
					matched: false,
					labName,
					message: errText || "科大登录令牌无效或已过期，请重新登录科大账号后刷新授权",
					keys: {},
					authorizedIds: []
				};
			}
			if (!keysRes.ok) {
				return {
					status: "error",
					matched: false,
					labName,
					message: keysRes.data?.error || `拉取实验室数据库 Key 失败（HTTP ${keysRes.status}）`,
					keys: {},
					authorizedIds: []
				};
			}

			const finalLabName = String(keysRes.data?.labName || labName);
			const rawKeys = keysRes.data?.keys && typeof keysRes.data.keys === "object" ? keysRes.data.keys : {};
			const keys = {};
			for (const id of CLOUD_DATABASE_IDS) {
				const value = String(rawKeys[id] || "").trim();
				if (value) keys[id] = value;
			}
			const authorizedIds = Object.keys(keys);
			return {
				status: authorizedIds.length ? "authorized" : "empty",
				matched: true,
				labName: finalLabName,
				message: authorizedIds.length
					? `已自动获取「${finalLabName}」授权的 ${authorizedIds.length} 项数据库 Key`
					: `已验证「${finalLabName}」白名单，管理员暂未配置共享数据库 Key`,
				keys,
				authorizedIds
			};
		})();

		this.inflight = { requestKey, promise: run };
		try {
			const result = await run;
			if (this.accountEpoch === startEpoch && result.status !== "unauthenticated") {
				this.cache = { requestKey, key: `${requestKey}:${identityCacheKey(this.userinfoCache?.identity)}`, at: Date.now(), result };
			}
			return result;
		} finally {
			if (this.inflight?.promise === run) this.inflight = null;
		}
	}
}

const clientsByCtx = new WeakMap();

export function getCloudKeysClient(ctx) {
	if (!ctx || typeof ctx !== "object") return null;
	const rootCtx = ctx.root && typeof ctx.root === "object" ? ctx.root : ctx;
	let client = clientsByCtx.get(rootCtx);
	if (!client) {
		client = new LabCloudDatabaseKeysClient(rootCtx);
		clientsByCtx.set(rootCtx, client);
	}
	return client;
}

export async function resolveCloudDatabaseKeys(ctx, options = {}) {
	const client = options.cloudClient ?? getCloudKeysClient(ctx);
	if (!client) {
		return { status: "unavailable", matched: false, labName: DEFAULT_LAB_NAME, message: "", keys: {}, authorizedIds: [] };
	}
	return client.fetchAuthorizedKeys({ forceRefresh: Boolean(options.forceRefresh), accessCode: options.accessCode || "" });
}
