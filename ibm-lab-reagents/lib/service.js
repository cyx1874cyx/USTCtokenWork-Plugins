import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { cleanJson } from "dsh-lab-agent/json-boundary";
import { labAgentRoot } from "dsh-lab-agent/paths";
import { GenericReagentCatalog } from "./generic-catalog.js";
import { LabCloudProvider } from "./lab-cloud-provider.js";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function sanitizeFileName(rawName, fallbackId) {
	const base = basename(String(rawName || "")).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
	const stem = base.replace(/\.xlsx$/i, "").replace(/^\.+/, "").slice(0, 80) || fallbackId;
	return `${stem}.xlsx`;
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
	}

	async resolveCurrentIdentity() {
		if (this._resolveIdentity) {
			const raw = await this._resolveIdentity();
			if (!raw || typeof raw !== "object") return null;
			const userName = String(raw.userName ?? raw.name ?? "").trim();
			if (!userName) return null;
			return {
				userName,
				userId: String(raw.userId ?? raw.sub ?? "").trim(),
				email: String(raw.email ?? "").trim()
			};
		}
		const accounts = this.ctx?.get?.("oidcAccounts");
		if (!accounts || typeof accounts.status !== "function") return null;
		try {
			const result = await accounts.status("ustc");
			const status = result?.ok === true ? result.value : result;
			const userName = String(status?.userName ?? status?.name ?? "").trim();
			if (!userName) return null;
			return {
				userName,
				userId: String(status?.userId ?? status?.sub ?? "").trim(),
				email: String(status?.email ?? "").trim()
			};
		} catch {
			return null;
		}
	}

	rootDir() {
		return this.config.reagentsRoot || join(labAgentRoot(), "reagents");
	}

	catalog() {
		if (!this._catalog) {
			this._catalog = new GenericReagentCatalog(this.rootDir(), { explorer: this._explorer });
		}
		return this._catalog;
	}

	cloud() {
		if (!this._cloud) {
			this._cloud = new LabCloudProvider(this.rootDir(), { fetchImpl: this._fetchImpl });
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

	async search(request = {}) {
		const op = request?.op;
		if (op === "cloud_status") {
			const status = await this.cloud().matchUser(request);
			const { accessToken: _hidden, ...publicStatus } = status;
			return cleanJson(publicStatus);
		}
		if (op === "cloud_search") {
			const hasExplicitIdentity = Boolean(
				String(request.userName ?? "").trim()
				|| String(request.userId ?? "").trim()
				|| String(request.email ?? "").trim()
			);
			const identity = hasExplicitIdentity
				? {
					userName: String(request.userName ?? "").trim(),
					userId: String(request.userId ?? "").trim(),
					email: String(request.email ?? "").trim()
				}
				: ((await this.resolveCurrentIdentity()) || { userName: "", userId: "", email: "" });
			return cleanJson(await this.cloud().search({ ...request, ...identity }));
		}
		if (op === "cloud_config") {
			return cleanJson(await this.cloud().setConfig(request));
		}
		if (op === "explore_schema") {
			return cleanJson(await this.catalog().exploreSchema(this.ctx, request.sourceId || request.id));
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
					label: label || basename(fileName, ".xlsx"),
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
