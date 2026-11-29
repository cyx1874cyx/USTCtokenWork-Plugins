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
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { MOTHER_PACKAGE, evaluateUpdate, readMotherCatalog, selectArtifact } from "../src/mother-update/catalog.js";
import { findFreeLoopbackPort } from "../src/mother-update/progress-server.js";
import { readLatestResult, readTaskResult, writeTaskResult } from "../src/mother-update/result.js";
import {
	acquireLock,
	isDesktopManaged,
	lockActive,
	profileNameOf,
	readHostVersion,
	readJson,
	readPublicKey,
	readUpdaterConfig,
	releaseLock,
	resolveDshCli,
	resolveDshHome,
	resolveRestart,
	writeJsonAtomic
} from "../src/mother-update/host.js";
import { PluginSettingsBackend } from "./plugin-settings.js";

const packageManifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const updaterScript = fileURLToPath(new URL("../scripts/mother-update.mjs", import.meta.url));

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
		this.instance = randomUUID();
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

	get progressPath() {
		return join(this.stateDir, "progress.json");
	}

	get lockPath() {
		return join(this.stateDir, "lock.json");
	}

	get extensionDir() {
		return resolve(this.config.extensionDir || process.env.IBM_LAB_EXTENSION_DIR || join(this.home, "lab-agent", "extension"));
	}

	get profileDir() {
		if (this.config.profileDir) return this.config.profileDir;
		return new PluginSettingsBackend({ home: this.home, profileDir: this.config.profileDir }).profileDir;
	}

	get packageVersion() {
		return packageManifest.version;
	}

	async publicKey(config) {
		return readPublicKey(config ?? (await this.updateConfig()));
	}

	async catalog() {
		const config = await this.updateConfig();
		return readMotherCatalog({
			home: this.home,
			channel: config.channel,
			catalog: config.catalog,
			publicKey: await this.publicKey(config)
		});
	}

	async updateConfig() {
		return { ...readUpdaterConfig(this.home), ...this.config };
	}

	/** Write the active marker on startup and finish a pending update when the new version is loaded. */
	async markActive() {
		try {
			const pending = await readJson(this.pendingPath, null);
			const current = await readJson(this.activePath, null);
			const mine = current?.instance === this.instance && current?.pid === process.pid && current?.version === this.packageVersion;
			if (!mine) {
				const active = {
					schema: 1,
					version: this.packageVersion,
					pid: process.pid,
					instance: this.instance,
					nonce: pending?.nonce ?? null,
					startedAt: new Date().toISOString()
				};
				await writeJsonAtomic(this.activePath, active);
			}
			// Do not consume the pending task here: the independent updater removes
			// it only after persisting the final result, so a crash leaves the task
			// available for timeout recovery.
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
		let result = await readLatestResult(this.stateDir, this.resultPath);
		let pending = await readJson(this.pendingPath, null);
		const lock = await readJson(this.lockPath, null);
		const progress = await readJson(this.progressPath, null);
		if (pending?.createdAt && Date.now() - Date.parse(pending.createdAt) > 60 * 60 * 1000 && !lockActive(lock)) {
			const cleanup = await this.cleanupStalePending(pending);
			if (cleanup?.timedOut) result = await readLatestResult(this.stateDir, this.resultPath);
			pending = await readJson(this.pendingPath, null);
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
			progress,
			running: lockActive(lock),
			result,
			restartRequired: Boolean(pending)
		};
	}

	/**
	 * Remove a stale pending task under the update lock. A concurrent new update
	 * writes its own pending only while holding this lock, so an old cleanup can
	 * never delete the newer task's record.
	 */
	async cleanupStalePending(pending) {
		const cleanupNonce = "cleanup-" + pending.nonce;
		const currentLock = await readJson(this.lockPath, null);
		if (currentLock && !lockActive(currentLock)) await releaseLock(this.lockPath, currentLock.nonce);
		if (!(await acquireLock(this.lockPath, { pid: process.pid, nonce: cleanupNonce, startedAt: new Date().toISOString() }))) return null;
		try {
			const currentPending = await readJson(this.pendingPath, null);
			if (currentPending?.nonce !== pending.nonce) return null;
			let timedOut = false;
			// A result written just before a crash must not be replaced by a timeout.
			if (!(await readTaskResult(this.stateDir, pending.nonce))) {
				await writeTaskResult(this.stateDir, pending.nonce, {
					schema: 1,
					nonce: pending.nonce,
					status: "failed",
					fromVersion: pending.fromVersion,
					toVersion: pending.toVersion,
					actions: pending.actions,
					startedAt: pending.createdAt,
					finishedAt: new Date().toISOString(),
					message: "更新器已超时退出，已清理未完成的更新"
				});
				timedOut = true;
			}
			await rm(this.pendingPath, { force: true });
			return { timedOut };
		} finally {
			await releaseLock(this.lockPath, cleanupNonce);
		}
	}

	extensionStatus(catalog, config) {
		const available = catalog.extension;
		if (!available) return { installed: false, currentVersion: null, availableVersion: null, updateAvailable: false, artifact: null, reason: "not-published" };
		let installed = null;
		try {
			const marker = JSON.parse(readFileSync(join(resolve(config.extensionDir || this.extensionDir), "extension.json"), "utf8"));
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
		const [active, pending, result, progress, lock] = await Promise.all([
			readJson(this.activePath, null),
			readJson(this.pendingPath, null),
			readLatestResult(this.stateDir, this.resultPath),
			readJson(this.progressPath, null),
			readJson(this.lockPath, null)
		]);
		const running = lockActive(lock);
		return {
			currentVersion: this.packageVersion,
			active,
			pending,
			progress,
			running,
			result,
			logTail: await readLogTail(result?.log, join(this.stateDir, "logs")),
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
		const existing = await readJson(this.lockPath, null);
		if (lockActive(existing)) throw new MotherUpdateError("updating", "已有更新任务正在进行，请稍后再试");
		if (existing) await releaseLock(this.lockPath, existing.nonce);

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
		const progressPort = await findFreeLoopbackPort().catch(() => null);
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
			extension: actions.includes("extension") ? { version: catalog.extension.version, targetDir: resolve(config.extensionDir || this.extensionDir), ...artifactPlan(extension.artifact) } : null,
			host: { pid: process.pid, execPath: process.execPath, argv: process.argv.slice(0, 2), cwd: process.cwd() },
			cli,
			restart,
			progressPort: progressPort ?? undefined
		};
		await mkdir(this.stateDir, { recursive: true });
		if (!(await acquireLock(this.lockPath, { pid: process.pid, nonce, startedAt: new Date().toISOString() }))) throw new MotherUpdateError("updating", "已有更新任务正在进行，请稍后再试");
		try {
			const startedAt = new Date().toISOString();
			await writeJsonAtomic(this.progressPath, {
				schema: 1,
				nonce,
				stage: "preparing",
				label: "准备更新",
				fromVersion: plan.fromVersion,
				toVersion: plan.toVersion,
				actions,
				startedAt,
				updatedAt: startedAt
			}).catch(() => {});
			const planPath = join(this.stateDir, "plan-" + nonce + ".json");
			await writeJsonAtomic(planPath, plan);
			await this.launch(planPath, nonce);
		} catch (error) {
			await releaseLock(this.lockPath, nonce);
			throw error instanceof MotherUpdateError ? error : new MotherUpdateError("launch-failed", "无法启动更新器：" + (error?.message ?? String(error)));
		}
		return {
			status: "updating",
			nonce,
			actions,
			fromVersion: plan.fromVersion,
			toVersion: plan.toVersion,
			restartRequired: actions.includes("mother"),
			progressUrl: progressPort ? "http://127.0.0.1:" + progressPort + "/progress/" + nonce : null,
			message: actions.includes("mother") ? "更新器已启动，校验和备份完成后会自动停止并重启宿主。" : "扩展更新器已启动，完成后请重启浏览器。"
		};
	}

	async launch(planPath, nonce) {
		if (!existsSync(updaterScript)) throw new Error("更新器脚本不存在：" + updaterScript);
		const env = { ...process.env };
		if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = "1";
		const launchedAt = Date.now();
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
			void releaseLock(this.lockPath, nonce).catch(() => {});
			void this.writeFallbackFailure(nonce, launchedAt, "更新器启动失败：" + (error?.message ?? String(error))).catch(() => {});
		});
		child.once("exit", code => {
			void (async () => {
				await releaseLock(this.lockPath, nonce);
				await this.writeFallbackFailure(nonce, launchedAt, "更新器异常退出，退出码 " + code);
			})().catch(error => this.ctx?.logger?.warn?.("mother updater: exit cleanup failed", error));
		});
		child.unref();
	}

	/**
	 * Record a crash message only for a task that has no result yet. Results
	 * live in per-task files, so a late exit of an older updater writes its own
	 * file and can never replace a newer task's result.
	 */
	async writeFallbackFailure(nonce, launchedAt, message) {
		if (await readTaskResult(this.stateDir, nonce)) return;
		await writeTaskResult(this.stateDir, nonce, {
			schema: 1,
			nonce,
			status: "failed",
			startedAt: new Date(launchedAt).toISOString(),
			finishedAt: new Date().toISOString(),
			message
		});
	}
}

function publicArtifact(artifact) {
	return { id: artifact.id, url: artifact.url, size: artifact.size, sha256: artifact.sha256 };
}

/** Only expose log tails that live under the updater log directory. */
async function readLogTail(path, logsDir, { maxLines = 80, maxChars = 8000 } = {}) {
	if (!path) return null;
	const base = resolve(logsDir);
	const target = resolve(path);
	const rel = relative(base, target);
	if (!rel || rel.startsWith("..") || isAbsolute(rel)) return null;
	try {
		const text = await readFile(target, "utf8");
		return text.split(/\r?\n/).filter(Boolean).slice(-maxLines).join("\n").slice(-maxChars);
	} catch {
		return null;
	}
}

function artifactPlan(artifact) {
	if (!artifact) throw new MotherUpdateError("artifact-missing", "更新目录没有可下载的产物");
	return publicArtifact(artifact);
}
