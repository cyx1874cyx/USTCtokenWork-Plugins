import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { cleanJson } from "dsh-lab-agent/json-boundary";
import { labAgentRoot } from "dsh-lab-agent/paths";
import { GenericReagentCatalog } from "./generic-catalog.js";
import { LabCloudProvider } from "./lab-cloud-provider.js";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const USTC_PROFILE_ID = "ustc";
const USTC_USERINFO_URL = "https://id.ustc.edu.cn/oidc/userinfo";
const USERINFO_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_USERINFO_TIMEOUT_MS = 4000;
const LEGACY_SOURCE_LABELS = Object.freeze({ chemical: "化学试剂", biological: "生物试剂", cells: "细胞" });

function sanitizeFileName(rawName, fallbackId) {
	const base = basename(String(rawName || "")).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
	const stem = base.replace(/\.xlsx$/i, "").replace(/^\.+/, "").slice(0, 80) || fallbackId;
	return `${stem}.xlsx`;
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

function normalizeIdentityObject(raw) {
	if (!raw || typeof raw !== "object") return null;
	const sub = String(raw.sub ?? raw.userId ?? "").trim();
	const userName = String(raw.userName ?? raw.name ?? "").trim();
	const email = raw.email_verified === false ? "" : String(raw.email ?? "").trim().toLowerCase();
	const affiliation = String(raw.affiliation ?? "").trim();
	if (!userName && !sub && !email) return null;
	return {
		sub,
		userId: sub,
		userName: userName || sub,
		email,
		affiliation
	};
}

function publicHostIdentity(identity) {
	if (!identity) return null;
	return {
		userName: identity.userName || "",
		...(identity.email ? { email: identity.email } : {}),
		...(identity.affiliation ? { affiliation: identity.affiliation } : {}),
		hasSub: Boolean(identity.sub)
	};
}

function openFileWithOs(filePath) {
	return new Promise((resolve, reject) => {
		let command;
		let args;
		if (process.platform === "win32") {
			command = "explorer.exe";
			args = [filePath];
		} else if (process.platform === "darwin") {
			command = "open";
			args = [filePath];
		} else {
			command = "xdg-open";
			args = [filePath];
		}
		const child = spawn(command, args, {
			detached: true,
			stdio: "ignore",
			windowsHide: true,
			shell: false
		});
		child.once("error", reject);
		child.once("spawn", () => {
			child.unref();
			resolve({ opened: true, path: filePath });
		});
	});
}

export class ReagentsBackend {
	constructor(ctx, config = {}) {
		this.ctx = ctx;
		this.config = config ?? {};
		this._catalog = null;
		this._cloud = null;
		this._openWithOs = typeof config?.openWithOs === "function" ? config.openWithOs : openFileWithOs;
		this._explorer = typeof config?.explorer === "function" ? config.explorer : undefined;
		this._fetchImpl = typeof config?.fetchImpl === "function" ? config.fetchImpl : undefined;
		this._resolveIdentity = typeof config?.resolveIdentity === "function" ? config.resolveIdentity : null;
		this._userinfoUrl = String(config?.userinfoUrl || USTC_USERINFO_URL);
		this._userinfoTimeoutMs = Math.max(50, Math.min(15000, Number(config?.userinfoTimeoutMs) || DEFAULT_USERINFO_TIMEOUT_MS));
		this._userinfoCache = null;
		this._accountEpoch = 0;
		const threshold = Number(config?.lowStockThreshold);
		this._lowStockThreshold = Number.isFinite(threshold) && threshold >= 0 ? threshold : 1;

		if (typeof ctx?.on === "function") {
			const off = ctx.on("oidc/accounts-changed", event => {
				if (!event?.profileID || event.profileID === USTC_PROFILE_ID) {
					this._accountEpoch += 1;
					this._userinfoCache = null;
					this._cloud?.clearCache?.();
				}
			});
			if (typeof off === "function" && typeof ctx?.effect === "function") {
				ctx.effect(() => off);
			}
		}
	}

	rootDir() {
		return this.config.reagentsRoot || join(labAgentRoot(), "reagents");
	}

	catalog() {
		if (!this._catalog) {
			this._catalog = new GenericReagentCatalog(this.rootDir(), {
				explorer: this._explorer,
				lowStockThreshold: this._lowStockThreshold
			});
		}
		return this._catalog;
	}

	cloud() {
		if (!this._cloud) {
			this._cloud = new LabCloudProvider(this.rootDir(), {
				fetchImpl: this._fetchImpl,
				lowStockThreshold: this._lowStockThreshold
			});
		}
		return this._cloud;
	}

	#getBroker() {
		const desktop = this.ctx?.get?.("ibmScientificDesktop");
		if (!desktop || typeof desktop.requireBroker !== "function") return null;
		try {
			return desktop.requireBroker();
		} catch {
			return null;
		}
	}

	async resolveCurrentIdentity(depth = 0) {
		if (this._resolveIdentity) {
			return normalizeIdentityObject(await this._resolveIdentity());
		}
		const accounts = this.ctx?.get?.("oidcAccounts");
		if (!accounts || typeof accounts.status !== "function") return null;

		const startEpoch = this._accountEpoch;
		let status;
		try {
			const res = await accounts.status(USTC_PROFILE_ID);
			status = res?.ok === true ? res.value : res;
		} catch {
			return null;
		}
		if (this._accountEpoch !== startEpoch) {
			return depth < 2 ? this.resolveCurrentIdentity(depth + 1) : null;
		}
		if (!status || (status.state && status.state !== "connected")) {
			this._userinfoCache = null;
			return null;
		}

		const statusName = String(status.userName ?? status.name ?? "").trim();
		const statusAffiliation = String(status.affiliation ?? "").trim();
		const cached = this._userinfoCache;
		if (cached && cached.epoch === startEpoch && cached.statusName === statusName && Date.now() - cached.at < USERINFO_CACHE_TTL_MS) {
			return cached.identity;
		}

		// 在宿主进程内直接读取 OIDC 权威身份（ID Token 或带 Bearer Token 的 UserInfo），用户无需二次输入
		let claims = null;
		if (typeof accounts.identityToken === "function") {
			try {
				const tok = await accounts.identityToken(USTC_PROFILE_ID);
				claims = decodeJwtPayload(tok?.token);
			} catch (error) {
				if (error?.code && error.code !== "oidc_identity_token_unavailable") {
					claims = null;
				}
			}
		}
		if (!claims && typeof accounts.authorizedFetch === "function") {
			let timer;
			const controller = new AbortController();
			try {
				const timeoutPromise = new Promise((_, reject) => {
					timer = setTimeout(() => {
						controller.abort();
						reject(new Error("OIDC UserInfo request timed out"));
					}, this._userinfoTimeoutMs);
				});
				const fetchTask = (async () => {
					const response = await accounts.authorizedFetch(USTC_PROFILE_ID, this._userinfoUrl, {
						headers: { accept: "application/json" },
						signal: controller.signal
					});
					return response?.ok ? response.json() : null;
				})();
				claims = await Promise.race([fetchTask, timeoutPromise]);
				fetchTask.catch(() => {});
			} catch {
				// 离线、超时或校外网络不可达 UserInfo 时降级保留 status 中的已验证姓名与归属
				claims = null;
			} finally {
				if (timer) clearTimeout(timer);
			}
		}

		if (this._accountEpoch !== startEpoch) {
			return depth < 2 ? this.resolveCurrentIdentity(depth + 1) : null;
		}
		const merged = normalizeIdentityObject({
			...(claims || {}),
			userName: statusName || claims?.name,
			affiliation: statusAffiliation || claims?.affiliation
		});
		if (merged) {
			this._userinfoCache = { epoch: startEpoch, statusName, at: Date.now(), identity: merged };
		}
		return merged;
	}

	async #effectiveIdentity(request = {}) {
		const hasHostSource = Boolean(this._resolveIdentity || typeof this.ctx?.get?.("oidcAccounts")?.status === "function");
		if (hasHostSource) {
			const hostIdentity = await this.resolveCurrentIdentity();
			return {
				identity: hostIdentity || { userName: "", sub: "", userId: "", email: "", affiliation: "" },
				hostIdentity
			};
		}
		// 仅在无宿主 OIDC 服务的纯协议调试环境下允许请求体直接传入身份字段
		return {
			identity: normalizeIdentityObject(request) || { userName: "", sub: "", userId: "", email: "", affiliation: "" },
			hostIdentity: null
		};
	}

	async search(request = {}) {
		const op = request?.op;
		if (op === "cloud_status") {
			const startEpoch = this._accountEpoch;
			const { identity, hostIdentity } = await this.#effectiveIdentity(request);
			const status = await this.cloud().matchUser({ ...request, ...identity });
			if (this._accountEpoch !== startEpoch) {
				return cleanJson({ configured: status.configured, matched: false, endpoint: status.endpoint, userName: "", labName: status.labName, hostIdentity: null });
			}
			const { accessToken: _hidden, ...publicStatus } = status;
			return cleanJson({
				...publicStatus,
				hostIdentity: publicHostIdentity(hostIdentity)
			});
		}
		if (op === "cloud_search") {
			const startEpoch = this._accountEpoch;
			const { identity } = await this.#effectiveIdentity(request);
			if (this._accountEpoch !== startEpoch) {
				throw new Error("登录账户状态已变更，请重试");
			}
			const result = await this.cloud().search({ ...request, ...identity });
			if (this._accountEpoch !== startEpoch) {
				throw new Error("登录账户状态已变更，请重试");
			}
			return cleanJson(result);
		}
		if (op === "cloud_config") {
			return cleanJson(await this.cloud().setConfig(request));
		}
		if (op === "explore_schema") {
			return cleanJson(await this.catalog().exploreSchema(this.ctx, request.sourceId || request.id));
		}
		if (op === "update_schema") {
			return cleanJson(await this.catalog().updateSchema(request.sourceId || request.id, request.schema));
		}
		if (op === "remove_source") {
			return cleanJson(await this.catalog().removeSource(request.sourceId || request.id));
		}
		return cleanJson(await this.catalog().search(request));
	}

	async chooseSource(request = {}) {
		const id = typeof request?.id === "string" && request.id.trim() ? request.id.trim() : undefined;
		const label = typeof request?.label === "string" ? request.label.trim() : undefined;
		if (typeof request?.path === "string" && request.path.trim()) {
			return cleanJson(await this.catalog().addOrUpdateSource({ id, label, path: request.path.trim() }));
		}
		if (typeof request?.contentBase64 === "string" && request.contentBase64.length > 0) {
			if (request.contentBase64.length > Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 1024) {
				throw new Error("清单为空或超过 25 MB");
			}
			const fileName = sanitizeFileName(request.fileName, id || "reagents");
			if (extname(fileName).toLowerCase() !== ".xlsx") {
				throw new Error("请选择本机 .xlsx 清单文件");
			}
			const buffer = Buffer.from(request.contentBase64, "base64");
			if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
				throw new Error("清单为空或超过 25 MB");
			}
			const uploadsDir = join(this.rootDir(), "uploads");
			await mkdir(uploadsDir, { recursive: true });
			const savedPath = join(uploadsDir, `${randomUUID().slice(0, 8)}-${fileName}`);
			await writeFile(savedPath, buffer);
			try {
				return cleanJson(await this.catalog().addOrUpdateSource({
					id,
					label: label || LEGACY_SOURCE_LABELS[id] || basename(fileName, ".xlsx"),
					path: savedPath
				}));
			} catch (error) {
				await unlink(savedPath).catch(() => {});
				throw error;
			}
		}
		const broker = this.#getBroker();
		if (!broker) {
			throw new Error("当前运行环境未提供原生文件对话框，请在界面中通过文件选择器或拖拽导入 .xlsx 清单");
		}
		const selected = await broker.call("chooseReagentSource", {}, 300000);
		if (selected?.cancelled) return { cancelled: true };
		return cleanJson(await this.catalog().addOrUpdateSource({ id, label, path: selected.path }));
	}

	async openSource(request = {}) {
		const source = await this.catalog().source(request?.id);
		const broker = this.#getBroker();
		if (broker) {
			return cleanJson(await broker.call("openReagentSource", { path: source.path }));
		}
		return cleanJson(await this._openWithOs(source.path));
	}
}
