import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { request as httpsRequest } from "node:https";
import { join } from "node:path";
import { checkServerIdentity } from "node:tls";
import { classifyStock } from "./stock.js";

const DEFAULT_TIMEOUT_MS = 8000;
const MATCH_CACHE_TTL_MS = 5 * 60 * 1000;
// 实验室内部云端服务，地址固定写死；环境变量与本地配置仅用于开发调试时覆盖。
const DEFAULT_CLOUD_ENDPOINT = "https://polyprodrug.icu/reagents-api";
const DEFAULT_LAB_NAME = "iBM Lab 实验室库存";
// 部分网络会按 SNI 拦截 polyprodrug.icu；直连固定 IP 并校验证书域名可绕过 SNI 过滤。
const DIRECT_FALLBACK_IP = "47.117.183.248";
const DIRECT_FALLBACK_HOST = "polyprodrug.icu";
const MAX_DIRECT_RESPONSE_BYTES = 10 * 1024 * 1024;

/**
 * 实验室内部云端库存标准 HTTP 协议说明（供后端服务器实现对照）：
 *
 * 1. POST <endpoint>/auth/match
 *    Request:  { provider: "ustc", userName: string, userId?: string, email?: string }
 *    Response: { matched: boolean, labName?: string, role?: string, accessToken?: string, message?: string }
 *
 * 2. POST <endpoint>/search
 *    Headers:  Authorization: Bearer <accessToken>（若 match 返回了 accessToken）
 *              X-Lab-User-Name: <encodeURIComponent(userName)>
 *    Request:  { userName: string, query?: string, filters?: Record<string,string>, offset?: number, limit?: number }
 *    Response: { total: number, offset?: number, limit?: number, labName?: string, availableFilters?: Array<{column,options}>, records: Array<{ id, title, subtitle?, badges?, location?, statusText?, fields?, values? }> }
 */
export const LAB_CLOUD_PROTOCOL_SPEC = Object.freeze({
	matchEndpoint: "POST <endpoint>/auth/match",
	searchEndpoint: "POST <endpoint>/search",
	matchRequest: {
		provider: "ustc",
		sub: "科大OIDC唯一标识(可选)",
		userName: "张三",
		email: "zhangsan@mail.ustc.edu.cn(可选)",
		affiliation: "院系/身份(可选)"
	},
	matchResponse: { matched: true, labName: "实验室库存", role: "member", accessToken: "(可选)" },
	searchRequest: { userName: "张三", sub: "(可选)", email: "(可选)", query: "", filters: {}, offset: 0, limit: 50, sourceId: "cloud-file-xxx(可选)" },
	searchResponse: {
		total: 1,
		offset: 0,
		limit: 50,
		sources: [{ id: "cloud-file-xxx", label: "化学试剂清单.xlsx", count: 1203 }],
		records: [{ id: "cloud-1", title: "无水乙醇", badges: [{ label: "CAS", value: "64-17-5" }], location: "防爆柜-1层", statusText: "3 瓶", fields: [] }]
	}
});

export function validateCloudEndpoint(rawUrl) {
	const value = String(rawUrl ?? "").trim().replace(/\/+$/, "");
	if (!value) return "";
	let parsed;
	try {
		parsed = new URL(value);
	} catch {
		throw new Error("云端库存服务器地址格式无效");
	}
	const isLocal = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
	if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
		throw new Error("云端库存服务器地址必须使用 HTTPS（本机测试允许 http://127.0.0.1）");
	}
	return value;
}

function normalizeCloudRecord(row, index, lowStockThreshold = 1) {
	const values = row?.values && typeof row.values === "object" ? row.values : {};
	const fields = Array.isArray(row?.fields)
		? row.fields.map(field => ({ label: String(field?.label ?? ""), value: String(field?.value ?? ""), ...(field?.note ? { note: String(field.note) } : {}) }))
		: Object.entries(values).map(([label, value]) => ({ label, value: String(value ?? "") }));
	const badges = Array.isArray(row?.badges)
		? row.badges.map(b => (typeof b === "string" ? { label: "", value: b } : { label: String(b?.label ?? ""), value: String(b?.value ?? "") })).filter(b => b.value)
		: [];
	const id = String(row?.id ?? `cloud-${index + 1}`);
	const statusText = String(row?.statusText || row?.status || row?.quantity || "");
	const stock = classifyStock({ statusText, values, threshold: lowStockThreshold });
	return {
		id,
		stableKey: String(row?.stableKey || `cloud:${id}`),
		sourceId: "lab-cloud",
		sourceLabel: String(row?.sourceLabel || "实验室云端库存"),
		fileName: String(row?.fileName || "实验室服务器"),
		sheet: String(row?.sheet || "云端库存"),
		row: Number.isFinite(Number(row?.row)) ? Number(row.row) : index + 1,
		title: String(row?.title || row?.name || fields[0]?.value || "未命名条目"),
		subtitle: String(row?.subtitle || ""),
		badges,
		location: String(row?.location || ""),
		statusText,
		stockLevel: String(row?.stockLevel || stock.level),
		stockValue: row?.stockValue !== undefined ? row.stockValue : stock.value,
		stockUnit: String(row?.stockUnit || stock.unit || ""),
		fields,
		values
	};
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
		}, res => {
			const chunks = [];
			let size = 0;
			res.on("data", chunk => {
				size += chunk.length;
				if (size > MAX_DIRECT_RESPONSE_BYTES) {
					req.destroy(new Error("实验室云端响应体过大"));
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
		req.on("timeout", () => req.destroy(new Error("实验室云端请求超时")));
		req.on("error", reject);
		if (body !== undefined) req.write(body);
		req.end();
	});
}

function normalizeCloudSource(item) {
	const id = String(item?.id ?? "").trim();
	if (!id) return null;
	return {
		id,
		label: String(item?.label || id),
		count: Number.isFinite(Number(item?.count)) ? Number(item.count) : 0
	};
}

export class LabCloudProvider {
	constructor(root, { fetchImpl = fetch, directRequest, lowStockThreshold = 1 } = {}) {
		this.root = root;
		this.configPath = join(root, "cloud-config.json");
		this.fetchImpl = fetchImpl;
		this.lowStockThreshold = Number.isFinite(Number(lowStockThreshold)) && Number(lowStockThreshold) >= 0
			? Number(lowStockThreshold)
			: 1;
		this.directRequest = typeof directRequest === "function" ? directRequest : requestViaDirectIp;
		this.allowDirectFallback = typeof directRequest === "function" || fetchImpl === globalThis.fetch;
		this.preferDirect = false;
		this.matchCache = new Map();
		this._configVersion = 0;
	}

	async getConfig() {
		const envUrl = process.env.IBM_LAB_REAGENTS_CLOUD_URL;
		const envToken = process.env.IBM_LAB_REAGENTS_CLOUD_TOKEN;
		let fileConfig = {};
		try {
			fileConfig = JSON.parse(await readFile(this.configPath, "utf8")) || {};
		} catch (error) {
			if (error.code !== "ENOENT") throw error;
		}
		const endpoint = validateCloudEndpoint(envUrl || fileConfig.endpoint || DEFAULT_CLOUD_ENDPOINT);
		const timeoutMs = Math.max(1500, Math.min(30000, Number(fileConfig.timeoutMs) || DEFAULT_TIMEOUT_MS));
		return {
			configured: Boolean(endpoint),
			endpoint,
			timeoutMs,
			labName: String(fileConfig.labName || DEFAULT_LAB_NAME),
			hasStaticToken: Boolean(envToken || fileConfig.staticToken),
			staticToken: String(envToken || fileConfig.staticToken || "")
		};
	}

	async setConfig({ endpoint, labName, timeoutMs } = {}) {
		const normalizedUrl = validateCloudEndpoint(endpoint);
		const current = await this.getConfig().catch(() => ({}));
		const next = {
			version: 1,
			endpoint: normalizedUrl,
			labName: String(labName || current.labName || "实验室云端库存").trim() || "实验室云端库存",
			timeoutMs: Math.max(1500, Math.min(30000, Number(timeoutMs) || current.timeoutMs || DEFAULT_TIMEOUT_MS))
		};
		await mkdir(this.root, { recursive: true });
		const tmp = join(this.root, `cloud-config-${randomUUID()}.tmp`);
		await writeFile(tmp, JSON.stringify(next, null, 2) + "\n", "utf8");
		await rename(tmp, this.configPath);
		this._configVersion += 1;
		this.preferDirect = false;
		this.matchCache.clear();
		return { configured: Boolean(next.endpoint), endpoint: next.endpoint, labName: next.labName, timeoutMs: next.timeoutMs };
	}

	clearCache() {
		this._configVersion += 1;
		this.matchCache.clear();
	}

	async #request(endpoint, init, timeoutMs) {
		const canDirect = this.allowDirectFallback && isDirectFallbackEndpoint(endpoint);
		const directAttempt = () => this.directRequest(
			endpoint,
			{ ...init, signal: AbortSignal.timeout(timeoutMs) },
			timeoutMs
		);
		if (canDirect && this.preferDirect) {
			try {
				return await directAttempt();
			} catch (directError) {
				this.preferDirect = false;
				try {
					return await this.fetchImpl(endpoint, { ...init, signal: AbortSignal.timeout(timeoutMs) });
				} catch {
					throw directError;
				}
			}
		}
		try {
			return await this.fetchImpl(endpoint, init);
		} catch (error) {
			if (!canDirect) throw error;
			const response = await directAttempt();
			this.preferDirect = true;
			return response;
		}
	}

	async matchUser({ userName, sub, userId, email, affiliation, provider = "ustc", force = false } = {}) {
		const startVersion = this._configVersion;
		const config = await this.getConfig();
		const cleanName = String(userName ?? "").trim();
		const cleanSub = String(sub ?? userId ?? "").trim();
		const cleanEmail = String(email ?? "").trim().toLowerCase();
		const cleanAffiliation = String(affiliation ?? "").trim();
		if (!config.configured) {
			return {
				configured: false,
				matched: false,
				endpoint: "",
				userName: cleanName,
				email: cleanEmail || undefined,
				affiliation: cleanAffiliation || undefined,
				labName: config.labName,
				protocol: LAB_CLOUD_PROTOCOL_SPEC
			};
		}
		if (!cleanName && !cleanSub && !cleanEmail) {
			return {
				configured: true,
				matched: false,
				endpoint: config.endpoint,
				userName: "",
				labName: config.labName,
				reason: "尚未获取到词元工坊登录用户信息"
			};
		}

		const cleanProvider = String(provider || "ustc").trim();
		const cacheKey = JSON.stringify([config.endpoint, cleanProvider, cleanSub, cleanName, cleanEmail, cleanAffiliation]);
		const cached = this.matchCache.get(cacheKey);
		if (!force && cached && Date.now() - cached.at < MATCH_CACHE_TTL_MS) {
			return cached.value;
		}

		try {
			const headers = { "Content-Type": "application/json" };
			if (config.staticToken) headers.Authorization = `Bearer ${config.staticToken}`;
			const response = await this.#request(`${config.endpoint}/auth/match`, {
				method: "POST",
				headers,
				body: JSON.stringify({
					provider: cleanProvider,
					userName: cleanName || undefined,
					sub: cleanSub || undefined,
					userId: cleanSub || undefined,
					email: cleanEmail || undefined,
					affiliation: cleanAffiliation || undefined
				}),
				signal: AbortSignal.timeout(config.timeoutMs)
			}, config.timeoutMs);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}
			const payload = await response.json();
			const value = {
				configured: true,
				matched: payload?.matched === true,
				endpoint: config.endpoint,
				userName: cleanName,
				labName: String(payload?.labName || config.labName),
				role: payload?.role ? String(payload.role) : undefined,
				accessToken: typeof payload?.accessToken === "string" ? payload.accessToken : "",
				message: payload?.message ? String(payload.message) : ""
			};
			if (this._configVersion === startVersion) {
				this.matchCache.set(cacheKey, { at: Date.now(), value });
			}
			return value;
		} catch (error) {
			return {
				configured: true,
				matched: false,
				endpoint: config.endpoint,
				userName: cleanName,
				labName: config.labName,
				error: `连接实验室库存服务器失败：${error?.message || String(error)}`
			};
		}
	}

	async search({ userName, sub, userId, email, affiliation, query = "", sourceId = "", filters = {}, stockLevel = "", offset = 0, limit = 50, ids } = {}) {
		const startVersion = this._configVersion;
		const auth = await this.matchUser({ userName, sub, userId, email, affiliation });
		if (!auth.configured) throw new Error("尚未配置实验室云端库存服务器地址");
		if (!auth.matched) throw new Error(auth.error || auth.message || "当前登录账号未匹配到实验室库存访问权限");

		const config = await this.getConfig();
		if (this._configVersion !== startVersion || config.endpoint !== auth.endpoint) {
			throw new Error("实验室云端服务器配置已变更，请重新检索");
		}
		const targetEndpoint = auth.endpoint;
		const headers = {
			"Content-Type": "application/json",
			"X-Lab-User-Name": encodeURIComponent(auth.userName || "")
		};
		const token = auth.accessToken || config.staticToken;
		if (token) headers.Authorization = `Bearer ${token}`;

		const cleanSub = String(sub ?? userId ?? "").trim();
		const cleanEmail = String(email ?? "").trim().toLowerCase();
		const response = await this.#request(`${targetEndpoint}/search`, {
			method: "POST",
			headers,
			body: JSON.stringify({
				userName: auth.userName,
				sub: cleanSub || undefined,
				email: cleanEmail || undefined,
				query: String(query || "").slice(0, 300),
				sourceId: String(sourceId || "").trim() || undefined,
				filters: filters && typeof filters === "object" ? filters : {},
				stockLevel: String(stockLevel || "").trim() || undefined,
				ids: Array.isArray(ids) ? ids : undefined,
				offset: Math.max(0, Math.floor(Number(offset) || 0)),
				limit: Math.max(1, Math.min(100, Number(limit) || 50))
			}),
			signal: AbortSignal.timeout(config.timeoutMs)
		}, config.timeoutMs);
		if (!response.ok) {
			throw new Error(`实验室云端库存检索失败：HTTP ${response.status}`);
		}
		const payload = await response.json();
		const rawRecords = Array.isArray(payload?.records) ? payload.records : [];
		const requestedStock = String(stockLevel || "").trim();
		// 旧版服务端不会识别 stockLevel：记录里也没有 stockLevel 字段。此时必须显式提示，
		// 不能返回未筛选的结果，否则“低库存”等筛选会展示正常/用尽条目。
		if (requestedStock && rawRecords.length > 0 && rawRecords.every(row => !row || row.stockLevel === undefined || row.stockLevel === null || row.stockLevel === "")) {
			throw new Error("当前实验室库存服务器版本不支持库存状态筛选，请升级服务器后重试");
		}
		const records = rawRecords.map((row, index) => normalizeCloudRecord(row, index, this.lowStockThreshold));
		return {
			mode: "cloud",
			labName: String(payload?.labName || auth.labName),
			total: Number.isFinite(Number(payload?.total)) ? Number(payload.total) : records.length,
			offset: Number.isFinite(Number(payload?.offset)) ? Number(payload.offset) : Math.max(0, Math.floor(Number(offset) || 0)),
			limit: Number.isFinite(Number(payload?.limit)) ? Number(payload.limit) : Math.max(1, Math.min(100, Number(limit) || 50)),
			sources: Array.isArray(payload?.sources) ? payload.sources.map(normalizeCloudSource).filter(Boolean) : [],
			records,
			availableFilters: Array.isArray(payload?.availableFilters) ? payload.availableFilters : [],
			checkedAt: new Date().toISOString()
		};
	}
}
