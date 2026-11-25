/**
 * Mother-plugin updater (host side).
 *
 * The host never replaces its own files. It writes a signed-update plan and
 * launches the detached updater CLI, which stops the host, installs the new
 * package, restarts it, checks the active marker and rolls back on failure.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { MOTHER_PACKAGE, evaluateUpdate, readMotherCatalog, selectArtifact } from "../src/mother-update/catalog.js";
import {
	isDesktopManaged,
	profileNameOf,
	readHostVersion,
	readJson,
	readUpdaterConfig,
	resolveDshCli,
	resolveDshHome,
	resolveRestart,
	writeJsonAtomic
} from "../src/mother-update/host.js";
import { PluginSettingsBackend } from "./plugin-settings.js";

const packageManifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const updaterScript = fileURLToPath(new URL("../scripts/mother-update.mjs", import.meta.url));
const LOCK_STALE_MS = 15 * 60 * 1000;

export class MotherUpdateError extends Error {
	constructor(code, message, details) {
		super(message);
		this.name = "MotherUpdateError";
		this.code = code;
		this.details = details;
	}
}

export class MotherUpdater {
	constructor(ctx, config = {}) {
		this.ctx = ctx;
		this.config = config ?? {};
	}

	get home() {
		return resolveDshHome(this.config.home);
	}

	get stateDir() {
		return this.config.stateDir || join(this.home, "lab-agent", "updates");
	}

	get activePath() {
		return join(this.stateDir, "active.json");
	}

	get pendingPath() {
		return join(this.stateDir, "pending.json");
	}

	get resultPath() {
		return join(this.stateDir, "result.json");
	}

	get lockPath() {
		return join(this.stateDir, "lock.json");
	}

	get extensionDir() {
		return this.config.extensionDir || process.env.IBM_LAB_EXTENSION_DIR || join(this.home, "lab-agent", "extension");
	}

	get profileDir() {
		if (this.config.profileDir) return this.config.profileDir;
		return new PluginSettingsBackend({ home: this.home, profileDir: this.config.profileDir }).profileDir;
	}

	get packageVersion() {
		return packageManifest.version;
	}

	async publicKey() {
		if (this.config.publicKey) return this.config.publicKey;
		if (process.env.IBM_LAB_MOTHER_PUBLIC_KEY) return process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
		if (this.config.publicKeyFile) return readFile(this.config.publicKeyFile, "utf8");
		return undefined;
	}

	async catalog() {
		const config = { ...readUpdaterConfig(this.home), ...this.config };
		return readMotherCatalog({
			home: this.home,
			channel: config.channel,
			catalog: config.catalog,
			publicKey: await this.publicKey()
		});
	}

	async updateConfig() {
		return { ...readUpdaterConfig(this.home), ...this.config };
	}

	/** Write the active marker on startup and finish a pending update when the new version is loaded. */
	async markActive() {
		try {
			const pending = await readJson(this.pendingPath, null);
			const active = {
				schema: 1,
				version: this.packageVersion,
				pid: process.pid,
				nonce: pending?.nonce ?? null,
				startedAt: new Date().toISOString()
			};
			await writeJsonAtomic(this.activePath, active);
			if (pending?.nonce && pending?.toVersion === this.packageVersion) {
				await writeJsonAtomic(this.resultPath, {
					schema: 1,
					status: "success",
					fromVersion: pending.fromVersion,
					toVersion: pending.toVersion,
					actions: pending.actions,
					startedAt: pending.createdAt,
					finishedAt: new Date().toISOString(),
					message: "母插件已启动并确认版本生效"
				});
				await rm(this.pendingPath, { force: true });
			}
		} catch (error) {
			this.ctx?.logger?.warn?.("mother updater: cannot write active marker", error);
		}
	}

	async check() {
		await this.markActive();
		const config = await this.updateConfig();
		const catalog = await this.catalog();
		const profileDir = this.profileDir;
		const host = readHostVersion({ home: this.home });
		const mode = isDesktopManaged({ home: this.home, profileDir }) ? "desktop" : "profile";
		const update = evaluateUpdate({ catalog, currentVersion: this.packageVersion, hostVersion: host.version, mode });
		const extension = this.extensionStatus(catalog, config);
		const result = await readJson(this.resultPath, null);
		let pending = await readJson(this.pendingPath, null);
		const lock = await readJson(this.lockPath, null);
		if (pending?.createdAt && Date.now() - Date.parse(pending.createdAt) > 60 * 60 * 1000 && (!lock?.pid || !pidAlive(lock.pid))) {
			await writeJsonAtomic(this.resultPath, {
				schema: 1,
				status: "failed",
				fromVersion: pending.fromVersion,
				toVersion: pending.toVersion,
				actions: pending.actions,
				startedAt: pending.createdAt,
				finishedAt: new Date().toISOString(),
				message: "更新器已超时退出，已清理未完成的更新"
			});
			await rm(this.pendingPath, { force: true });
			await rm(this.lockPath, { force: true });
			pending = null;
		}
		const canUpdateMother = update.updateAvailable && mode !== "desktop";
		return {
			currentVersion: this.packageVersion,
			hostVersion: host.version,
			hostVersionSource: host.source,
			mode,
			channel: catalog.channel ?? config.channel ?? "rc",
			catalogVersion: catalog.version,
			update: { ...update, artifact: update.artifact ? publicArtifact(update.artifact) : null },
			canUpdateMother,
			motherBlockedReason: mode === "desktop" ? "当前为桌面安装版，母插件由安装包管理；请使用完整安装包更新。" : update.reason === "host-incompatible" ? "当前宿主版本不在该母插件版本的兼容范围内。" : null,
			extension,
			canUpdateExtension: extension.updateAvailable,
			pending,
			result,
			restartRequired: Boolean(pending)
		};
	}

	extensionStatus(catalog, config) {
		const available = catalog.extension;
		if (!available) return { installed: false, currentVersion: null, availableVersion: null, updateAvailable: false, artifact: null, reason: "not-published" };
		let installed = null;
		try {
			const marker = JSON.parse(readFileSync(join(config.extensionDir || this.extensionDir, "extension.json"), "utf8"));
			installed = typeof marker?.version === "string" ? marker.version : null;
		} catch {
			installed = null;
		}
		const hasNewer = Boolean(installed && semver.valid(installed) && semver.valid(available.version) && semver.gt(available.version, installed));
		const artifact = selectArtifact(catalog, "extension") ?? available.artifacts?.[0] ?? null;
		return {
			installed: installed !== null,
			currentVersion: installed,
			availableVersion: available.version,
			updateAvailable: Boolean(artifact && (!installed || hasNewer)),
			artifact: artifact ? publicArtifact(artifact) : null,
			reason: !installed ? "not-installed" : hasNewer ? "available" : "latest"
		};
	}

	async status() {
		return {
			currentVersion: this.packageVersion,
			active: await readJson(this.activePath, null),
			pending: await readJson(this.pendingPath, null),
			result: await readJson(this.resultPath, null),
			extensionDir: this.extensionDir
		};
	}

	async apply(request = {}) {
		request = request ?? {};
		const actions = Array.isArray(request.actions) && request.actions.length ? [...new Set(request.actions)] : ["mother"];
		for (const action of actions) if (!["mother", "extension"].includes(action)) throw new MotherUpdateError("invalid-action", "未知更新动作：" + action);
		const profileDir = this.profileDir;
		const mode = isDesktopManaged({ home: this.home, profileDir }) ? "desktop" : "profile";
		if (actions.includes("mother") && mode === "desktop") throw new MotherUpdateError("desktop-managed", "当前为桌面安装版，母插件由安装包管理；请使用完整安装包更新。");
		if (!profileDir) throw new MotherUpdateError("profile-missing", "找不到可更新的 DSH profile");
		const lock = await readJson(this.lockPath, null);
		if (lock?.startedAt && Date.now() - Date.parse(lock.startedAt) < LOCK_STALE_MS && (!lock.pid || pidAlive(lock.pid))) throw new MotherUpdateError("updating", "已有更新任务正在进行，请稍后再试");

		const config = await this.updateConfig();
		const catalog = await this.catalog();
		const update = evaluateUpdate({ catalog, currentVersion: this.packageVersion, hostVersion: readHostVersion({ home: this.home }).version, mode });
		const extension = this.extensionStatus(catalog, config);
		if (actions.includes("mother") && !update.updateAvailable) throw new MotherUpdateError("latest", "母插件已是最新版本");
		if (actions.includes("extension") && !extension.updateAvailable) throw new MotherUpdateError("extension-latest", "浏览器扩展已是最新版本");

		const cli = actions.includes("mother") ? resolveDshCli({ env: process.env }) : null;
		if (actions.includes("mother") && !cli) throw new MotherUpdateError("cli-missing", "找不到 DSH 命令行入口，无法安全安装母插件");
		if (cli) cli.electronRunAsNode = Boolean(process.versions.electron);
		const restart = resolveRestart({ env: process.env, config });
		const nonce = randomUUID();
		const plan = {
			schema: 1,
			nonce,
			createdAt: new Date().toISOString(),
			home: this.home,
			profile: profileNameOf(profileDir),
			profileDir,
			package: MOTHER_PACKAGE,
			fromVersion: this.packageVersion,
			toVersion: actions.includes("mother") ? update.availableVersion : this.packageVersion,
			actions,
			mother: actions.includes("mother") ? { version: update.availableVersion, ...artifactPlan(update.artifact) } : null,
			extension: actions.includes("extension") ? { version: catalog.extension.version, targetDir: config.extensionDir || this.extensionDir, ...artifactPlan(extension.artifact) } : null,
			host: { pid: process.pid, execPath: process.execPath, argv: process.argv.slice(0, 2), cwd: process.cwd() },
			cli,
			restart
		};
		await mkdir(this.stateDir, { recursive: true });
		const planPath = join(this.stateDir, "plan-" + nonce + ".json");
		await writeJsonAtomic(planPath, plan);
		await writeJsonAtomic(this.lockPath, { pid: process.pid, nonce, startedAt: new Date().toISOString() });
		try {
			await this.launch(planPath);
		} catch (error) {
			await rm(this.lockPath, { force: true });
			throw new MotherUpdateError("launch-failed", "无法启动更新器：" + (error?.message ?? String(error)));
		}
		if (actions.includes("mother")) {
			setTimeout(() => {
				try { process.exit(0); } catch { /* updater will stop the host if this fails */ }
			}, 2000).unref?.();
		}
		return {
			status: "updating",
			nonce,
			actions,
			fromVersion: plan.fromVersion,
			toVersion: plan.toVersion,
			restartRequired: actions.includes("mother"),
			message: actions.includes("mother") ? "更新器已启动，宿主即将重启完成安装。" : "扩展更新器已启动，完成后请重启浏览器。"
		};
	}

	async launch(planPath) {
		if (!existsSync(updaterScript)) throw new Error("更新器脚本不存在：" + updaterScript);
		const env = { ...process.env };
		if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = "1";
		const child = spawn(process.execPath, [updaterScript, "--plan", planPath], {
			cwd: process.cwd(),
			detached: true,
			stdio: "ignore",
			windowsHide: true,
			env
		});
		await new Promise((resolve, reject) => {
			child.once("spawn", resolve);
			child.once("error", reject);
		});
		child.on("error", error => {
			void writeJsonAtomic(this.resultPath, {
				schema: 1,
				status: "failed",
				finishedAt: new Date().toISOString(),
				message: "更新器启动失败：" + (error?.message ?? String(error))
			}).catch(() => {});
		});
		child.once("exit", code => {
			if (code !== 0 && !existsSync(this.resultPath)) {
				void writeJsonAtomic(this.resultPath, {
					schema: 1,
					status: "failed",
					finishedAt: new Date().toISOString(),
					message: "更新器异常退出，退出码 " + code
				}).catch(() => {});
			}
		});
		child.unref();
	}
}

function publicArtifact(artifact) {
	return { id: artifact.id, url: artifact.url, size: artifact.size, sha256: artifact.sha256 };
}

function artifactPlan(artifact) {
	if (!artifact) throw new MotherUpdateError("artifact-missing", "更新目录没有可下载的产物");
	return publicArtifact(artifact);
}

function pidAlive(pid) {
	try {
		process.kill(Number(pid), 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}