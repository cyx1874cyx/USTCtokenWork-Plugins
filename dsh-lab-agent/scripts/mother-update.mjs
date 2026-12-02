#!/usr/bin/env node
/**
 * Detached mother-plugin updater.
 *
 * Invoked by lib/mother-updater.js through a plan file. It downloads and
 * verifies artifacts, stops the host, installs the new mother tarball through
 * the same dsh CLI, restarts the host, waits for the active marker and rolls
 * back the profile snapshot on failure. It never executes downloaded code.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, cp, mkdir, readFile, rename, rm } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { readPackageManifest } from "../src/mother-update/catalog.js";
import { activateBundle, installMotherPackage, quoteCmd, runCommand, verifyInstalledVersion } from "../src/mother-update/dsh-cli.js";
import { downloadArtifact } from "../src/mother-update/download.js";
import { assertExtensionTarget, describeExtension } from "../src/mother-update/extension.js";
import { acquireLock, lockActive, readJson, readLock, readUpdaterConfig, releaseLock, updateLockOwner, writeJsonAtomic } from "../src/mother-update/host.js";
import { startProgressServer } from "../src/mother-update/progress-server.js";
import { restoreProfile, snapshotProfile } from "../src/mother-update/profile.js";
import { writeTaskResult } from "../src/mother-update/result.js";
import { extensionRoot, extractZipTo } from "../src/mother-update/zip.js";
import { extractPackageArchive } from "../electron-next/release-runtime.mjs";

const args = process.argv.slice(2);
const planIndex = args.indexOf("--plan");
if (planIndex < 0 || !args[planIndex + 1]) {
	process.stderr.write("用法：mother-update.mjs --plan <plan.json>\n");
	process.exit(2);
}

const planPath = resolve(args[planIndex + 1]);
const plan = JSON.parse(await readFile(planPath, "utf8"));
validatePlan(plan);
const stateDir = resolve(plan.home, "lab-agent", "updates");
const logDir = join(stateDir, "logs");
const logPath = join(logDir, "update-" + Date.now() + "-" + plan.nonce.slice(0, 8) + ".log");
await mkdir(logDir, { recursive: true });

const pendingPath = join(stateDir, "pending.json");
const lockPath = join(stateDir, "lock.json");
const activePath = join(stateDir, "active.json");
const progressPath = join(stateDir, "progress.json");

const STAGE_LABELS = {
	preparing: "准备更新",
	"download-mother": "下载母插件安装包",
	"verify-mother": "校验母插件安装包",
	"staging-mother": "解压并校验安装包",
	backup: "备份当前版本",
	"stop-host": "停止宿主（即将重启）",
	"install-mother": "安装新版本",
	"restart-host": "重启并检查版本",
	rollback: "更新失败，正在回滚",
	"download-extension": "下载浏览器扩展",
	"verify-extension": "校验浏览器扩展",
	"install-extension": "安装浏览器扩展",
	done: "更新完成",
	partial: "母插件已更新，扩展写入失败",
	failed: "更新失败",
	"rolled-back": "已回滚到旧版本"
};

let progressWrittenAt = 0;
let progressWrite = Promise.resolve();
let currentProgress = null;
let currentResult = null;
let hostStoppedAt = 0;
// The detached updater cannot talk to the host, so progress is persisted as a
// file the client polls through mother_update_status. Writes are serialized and
// throttled to keep download reporting cheap.
function setProgress(stage, extra = {}, { force = false } = {}) {
	const now = Date.now();
	if (!force && now - progressWrittenAt < 300) return progressWrite;
	progressWrittenAt = now;
	const payload = {
		schema: 1,
		nonce: plan.nonce,
		stage,
		label: STAGE_LABELS[stage] ?? stage,
		fromVersion: plan.fromVersion,
		toVersion: plan.toVersion,
		actions: plan.actions,
		startedAt: plan.createdAt,
		updatedAt: new Date(now).toISOString(),
		log: logPath
	};
	if (Number.isFinite(extra.percent)) payload.percent = Math.max(0, Math.min(100, Math.round(extra.percent)));
	if (Number.isFinite(extra.received)) payload.received = extra.received;
	if (Number.isFinite(extra.total)) payload.total = extra.total;
	if (Number.isInteger(plan.progressPort)) payload.port = plan.progressPort;
	currentProgress = payload;
	progressWrite = progressWrite.then(() => writeJsonAtomic(progressPath, payload).catch(() => {}));
	return progressWrite;
}

await log("更新器启动：" + planPath);
await setProgress("preparing", {}, { force: true });
// The host is stopped for install/restart, so the page also polls this loopback
// endpoint to keep showing live stages without the host.
const progressServer = plan.progressPort
	? await startProgressServer({
		port: plan.progressPort,
		nonce: plan.nonce,
		getState: () => ({ progress: currentProgress, result: currentResult }),
		onError: error => void log("进度服务不可用：" + (error?.message ?? error))
	})
	: null;
let result;
try {
	const existing = await readLock(lockPath);
	if (existing && existing.nonce !== plan.nonce && lockActive(existing)) throw new Error("另一个更新任务正在进行：" + existing.nonce);
	if (existing && existing.nonce !== plan.nonce) await releaseLock(lockPath, existing.nonce);
	if (!(await acquireLock(lockPath, { pid: process.pid, nonce: plan.nonce, startedAt: new Date().toISOString() }))) {
		const owner = await readLock(lockPath);
		if (owner?.nonce !== plan.nonce) throw new Error("另一个更新任务正在进行：" + (owner?.nonce ?? "unknown"));
		if (owner.pid !== process.pid) {
			// Take over the host's lock before stopping it, otherwise the owner PID
			// dies with the host and the task looks idle to status and other updates.
			const moved = await updateLockOwner(lockPath, plan.nonce, {
				...owner,
				pid: process.pid,
				startedAt: owner.startedAt ?? new Date().toISOString()
			});
			if (!moved) throw new Error("更新锁已失效，请重试");
		}
	}
	if (plan.actions.includes("mother")) {
		await writeJsonAtomic(pendingPath, {
			schema: 1,
			nonce: plan.nonce,
			fromVersion: plan.fromVersion,
			toVersion: plan.toVersion,
			actions: plan.actions,
			createdAt: plan.createdAt
		});
	}
	result = await run(plan);
} catch (error) {
	await log("更新失败：" + (error?.stack ?? error?.message ?? String(error)));
	result = { schema: 1, nonce: plan.nonce, status: "failed", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: error?.message ?? String(error), log: logPath };
}
currentResult = result;
await writeTaskResult(stateDir, plan.nonce, result);
await setProgress(
	result.status === "success" ? "done" : result.status === "partial" ? "partial" : result.status === "rolled-back" ? "rolled-back" : "failed",
	result.status === "success" ? { percent: 100 } : {},
	{ force: true }
);
const pending = await readJson(pendingPath, null);
if (!pending || pending.nonce === plan.nonce) await rm(pendingPath, { force: true });
await releaseLock(lockPath, plan.nonce);
await log("更新结束：" + result.status + " / " + (result.message ?? ""));
// Keep the final state readable so a dialog that is watching only the loopback
// channel cannot miss the result. When a failed update left no host, keep
// serving until the client actually received the result; a restarted host may
// exist before its status interface is ready, so its marker alone is no proof.
if (progressServer) {
	if (result.status === "failed" && hostStoppedAt) {
		await log("等待客户端读取失败结果（最长 24 小时）");
		await waitForResultDelivery(progressServer, 24 * 60 * 60 * 1000);
	} else {
		await delay(15000);
	}
}
try { progressServer?.close(); } catch { /* The process exits below. */ }
process.exit(result.status === "failed" ? 1 : 0);

async function run(plan) {
	const cacheDir = join(stateDir, "cache", plan.nonce);
	const stagingDir = join(stateDir, "staging", plan.nonce);
	await mkdir(cacheDir, { recursive: true });
	await mkdir(stagingDir, { recursive: true });

	if (!plan.actions.includes("mother")) {
		await applyExtension(plan, cacheDir, stagingDir);
		return { schema: 1, nonce: plan.nonce, status: "success", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: "浏览器扩展已更新，请重启浏览器或重新加载扩展。", log: logPath, browserReloadRequired: true };
	}

	const tarball = join(cacheDir, safeName(plan.mother.url, plan.mother.version + ".tgz"));
	await setProgress("download-mother", {}, { force: true });
	await downloadArtifact(plan.mother, tarball, {
		log,
		onProgress: (received, total) => setProgress("download-mother", { received, total, percent: total > 0 ? received / total * 100 : undefined })
	});
	await setProgress("verify-mother", { percent: 100 }, { force: true });
	await log("母插件产物校验通过：" + tarball);
	const packageDir = join(stagingDir, "package");
	await setProgress("staging-mother", {}, { force: true });
	await extractPackageArchive(await readFile(tarball), packageDir);
	const staged = await readPackageManifest(packageDir);
	if (staged.name !== plan.package || staged.version !== plan.toVersion) throw new Error("更新包内容与目录版本不一致：" + staged.name + "@" + staged.version);
	await log("更新包暂存校验通过：" + staged.name + "@" + staged.version);

	const backupDir = join(stateDir, "backup", plan.fromVersion + "-" + plan.nonce.slice(0, 8));
	await setProgress("backup", {}, { force: true });
	await snapshotProfile(plan, backupDir);
	await log("已备份当前 profile：" + backupDir);

	await setProgress("stop-host", {}, { force: true });
	await stopHost(plan.host.pid);
	hostStoppedAt = Date.now();
	await log("宿主已停止，开始安装 " + plan.toVersion);
	const startSince = Date.now();
	let startedHost = null;
	try {
		await setProgress("install-mother", {}, { force: true });
		await installMotherPackage({ cli: plan.cli, profile: plan.profile, profileDir: plan.profileDir, tarball, log });
		await activateBundle(plan.profileDir, plan.package, log);
		await verifyInstalledVersion(plan.profileDir, plan.toVersion);
		await setProgress("restart-host", {}, { force: true });
		startedHost = await startHost(plan.restart);
		const active = await waitForActive({ version: plan.toVersion, nonce: plan.nonce, since: startSince, notPid: plan.host.pid, timeoutMs: 120000 });
		await clearActiveNonce(active);
		if (plan.channel === "rc" || plan.channel === "preview") {
			const updaterConfigPath = join(plan.home, "lab-agent", "updater.json");
			const existingConfig = readUpdaterConfig(plan.home);
			const nextConfig = { ...existingConfig, channel: plan.channel };
			if (plan.channel === "preview" && plan.baseRcVersion) nextConfig.baseRcVersion = plan.baseRcVersion;
			else delete nextConfig.baseRcVersion;
			await writeJsonAtomic(updaterConfigPath, nextConfig).catch(err => log("写入更新通道配置失败：" + err.message));
		}
		await log("新版本已启动：" + plan.toVersion);
	} catch (error) {
		await setProgress("rollback", {}, { force: true });
		await log("安装或启动失败，开始回滚：" + error.message);
		try {
			await stopStartedHost(startedHost);
			await stopHostByName(plan);
			if (startedHost) await stopLateRestart(plan, startSince);
			await restoreProfile(plan, backupDir);
			const rollbackSince = Date.now();
			const rollbackHost = await startHost(plan.restart);
			try {
				await waitForActive({ version: plan.fromVersion, nonce: null, since: rollbackSince, notPid: plan.host.pid, timeoutMs: 120000 });
			} catch (rollbackStartError) {
				await stopStartedHost(rollbackHost);
				throw rollbackStartError;
			}
			await log("已回滚到 " + plan.fromVersion);
			return { schema: 1, nonce: plan.nonce, status: "rolled-back", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: "更新失败，已回滚到 " + plan.fromVersion + "：" + error.message, log: logPath, browserReloadRequired: false };
		} catch (rollbackError) {
			await log("回滚失败：" + rollbackError.message);
			return { schema: 1, nonce: plan.nonce, status: "failed", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: "更新失败且回滚失败：" + error.message + "；回滚：" + rollbackError.message, log: logPath, browserReloadRequired: false };
		}
	}

	if (plan.actions.includes("extension")) {
		try {
			await applyExtension(plan, cacheDir, stagingDir);
		} catch (error) {
			await log("扩展更新失败：" + error.message);
			return { schema: 1, nonce: plan.nonce, status: "partial", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: "母插件已更新，但浏览器扩展更新失败：" + error.message, log: logPath, browserReloadRequired: false };
		}
	}
	return { schema: 1, nonce: plan.nonce, status: "success", fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions, startedAt: plan.createdAt, finishedAt: new Date().toISOString(), message: "母插件已更新到 " + plan.toVersion + "。" + (plan.actions.includes("extension") ? "浏览器扩展已更新，请重启浏览器或重新加载扩展。" : ""), log: logPath, browserReloadRequired: plan.actions.includes("extension") };
}

function validatePlan(plan) {
	if (!plan || plan.schema !== 1) throw new Error("更新计划版本无效");
	if (typeof plan.nonce !== "string" || !plan.nonce) throw new Error("更新计划缺少 nonce");
	if (typeof plan.home !== "string" || !isAbsolute(plan.home)) throw new Error("更新计划 home 无效");
	if (typeof plan.profileDir !== "string" || !isAbsolute(plan.profileDir)) throw new Error("更新计划 profileDir 无效");
	if (!/^[a-z0-9._-]+$/i.test(plan.profile ?? "")) throw new Error("更新计划 profile 名无效");
	const rel = relative(resolve(plan.home), resolve(plan.profileDir));
	if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("profileDir 不在 DSH_HOME 内");
	if (plan.package !== "dsh-lab-agent") throw new Error("更新计划包名无效");
	if (plan.progressPort !== undefined && (!Number.isInteger(plan.progressPort) || plan.progressPort <= 0 || plan.progressPort > 65535)) throw new Error("更新计划进度端口无效");
	if (!Array.isArray(plan.actions) || !plan.actions.length) throw new Error("更新计划动作无效");
	for (const action of plan.actions) if (!["mother", "extension"].includes(action)) throw new Error("未知更新动作：" + action);
	if (plan.actions.includes("mother")) {
		if (!plan.mother || !plan.toVersion) throw new Error("更新计划缺少母插件产物");
		validateArtifact(plan.mother);
		if (!plan.cli) throw new Error("更新计划缺少 DSH CLI");
		if (!plan.restart?.command) throw new Error("更新计划缺少重启命令");
	}
	if (plan.actions.includes("extension")) {
		if (!plan.extension) throw new Error("更新计划缺少扩展产物");
		validateArtifact(plan.extension);
		if (typeof plan.extension.targetDir !== "string" || !isAbsolute(plan.extension.targetDir)) throw new Error("扩展目录必须是绝对路径");
	}
}

function validateArtifact(artifact) {
	if (typeof artifact.url !== "string" || !artifact.url) throw new Error("更新产物地址为空");
	if (typeof artifact.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(artifact.sha256)) throw new Error("更新产物 SHA-256 无效");
	if (!Number.isSafeInteger(artifact.size) || artifact.size <= 0) throw new Error("更新产物大小无效");
}

async function applyExtension(plan, cacheDir, stagingDir) {
	const target = resolve(plan.extension.targetDir);
	assertExtensionTarget(target);
	const zipPath = join(cacheDir, safeName(plan.extension.url, "extension-" + plan.extension.version + ".zip"));
	await setProgress("download-extension", {}, { force: true });
	await downloadArtifact(plan.extension, zipPath, {
		log,
		onProgress: (received, total) => setProgress("download-extension", { received, total, percent: total > 0 ? received / total * 100 : undefined })
	});
	await setProgress("verify-extension", { percent: 100 }, { force: true });
	const staging = join(stagingDir, "extension");
	await rm(staging, { recursive: true, force: true });
	await mkdir(staging, { recursive: true });
	await extractZipTo(await readFile(zipPath), staging);
	const source = extensionRoot(staging);
	const manifest = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));
	if (manifest.version !== plan.extension.version) throw new Error("扩展包版本不匹配：" + manifest.version + "，期望 " + plan.extension.version);
	await log("扩展暂存校验通过：" + manifest.version + "（" + (manifest.name ?? "extension") + "）");
	await setProgress("install-extension", {}, { force: true });
	await writeJsonAtomic(join(source, "extension.json"), {
		schema: 1,
		...describeExtension(manifest),
		version: plan.extension.version,
		installedAt: new Date().toISOString(),
		source: plan.extension.url
	});
	const backup = target + ".backup-" + Date.now();
	const existed = existsSync(target);
	await mkdir(resolve(target, ".."), { recursive: true });
	if (existed) await rename(target, backup);
	try {
		await rename(source, target);
	} catch (error) {
		if (existed) await cp(backup, target, { recursive: true, force: true });
		throw error;
	}
	await rm(staging, { recursive: true, force: true });
	if (existed) await rm(backup, { recursive: true, force: true }).catch(error => log("旧扩展备份清理失败：" + error.message));
	await log("浏览器扩展已写入：" + target);
}


async function stopHost(pid) {
	if (!pid) return;
	if (!(await waitForExit(pid, 3000))) {
		await log("宿主未在等待时间内退出，发送终止信号");
		await killTree(pid);
		if (!(await waitForExit(pid, 5000))) throw new Error("无法停止宿主进程 " + pid);
	}
}

async function stopStartedHost(child) {
	if (!child?.pid || child.exitCode !== null) return;
	if (await waitForExit(child.pid, 1500)) return;
	await log("停止未确认启动的新宿主 PID " + child.pid);
	await killProcessTree(child.pid);
	if (!(await waitForExit(child.pid, 5000))) throw new Error("无法停止新宿主进程 " + child.pid);
}

async function killProcessTree(pid) {
	if (process.platform === "win32") {
		await runCommand(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "taskkill /PID " + Number(pid) + " /T /F"], { timeoutMs: 20000 }).catch(() => {});
		return;
	}
	try { process.kill(-pid, "SIGTERM"); } catch {}
	await delay(2000);
	try { process.kill(-pid, "SIGKILL"); } catch {}
}

async function stopHostByName(plan) {
	const active = await readJson(join(plan.home, "lab-agent", "updates", "active.json"), null);
	if (active?.pid && active.pid !== process.pid) await stopHost(active.pid);
}

/**
 * A launcher script may exit before the real host writes active.json, so a dead
 * launcher PID does not prove the restarted host is gone. Give a late marker a
 * short window and stop whatever annotated itself as a restarted host, so the
 * rollback never rewrites files under a live process.
 */
async function stopLateRestart(plan, since) {
	const deadline = Date.now() + 8000;
	while (Date.now() < deadline) {
		const active = await readJson(activePath, null);
		const started = active?.startedAt ? Date.parse(active.startedAt) : 0;
		if (active?.pid && active.pid !== plan.host.pid && active.pid !== process.pid && started >= since) {
			await log("检测到延迟写入启动标记的宿主 PID " + active.pid);
			await stopHost(active.pid);
			return;
		}
		await delay(400);
	}
}

async function waitForExit(pid, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (!alive(pid)) return true;
		await delay(250);
	}
	return !alive(pid);
}

function alive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}

async function killTree(pid) {
	if (process.platform === "win32") {
		// Do not use /T: the updater is a detached child of the host and must survive the stop.
		await runCommand(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "taskkill /PID " + Number(pid) + " /F"], { timeoutMs: 20000 }).catch(() => {});
		return;
	}
	try { process.kill(pid, "SIGTERM"); } catch {}
	await delay(2000);
	try { process.kill(pid, "SIGKILL"); } catch {}
}

async function startHost(restart) {
	const env = { ...process.env, ...(restart.env ?? {}) };
	const child = process.platform === "win32" && /\.(cmd|bat)$/i.test(restart.command)
		? spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"${[restart.command, ...(restart.args ?? [])].map(quoteCmd).join(" ")}"`], { cwd: restart.cwd, env, detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true })
		: spawn(restart.command, restart.args ?? [], { cwd: restart.cwd, env, detached: true, stdio: "ignore", windowsHide: true });
	await new Promise((resolvePromise, reject) => {
		child.once("spawn", resolvePromise);
		child.once("error", reject);
	});
	child.on("error", error => void log("宿主启动错误：" + (error?.message ?? String(error))));
	child.unref();
	await log("已请求启动宿主：" + restart.command);
	return child;
}

async function waitForActive({ version, nonce, since, notPid, timeoutMs }) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const active = await readJson(activePath, null);
		const started = active?.startedAt ? Date.parse(active.startedAt) : 0;
		const fresh = Boolean(active?.pid && active.pid !== notPid && started >= since);
		if (fresh && active.version !== version) throw new Error("新宿主版本不匹配：" + active.version + "，期望 " + version);
		if (fresh && (nonce === null || active.nonce === nonce)) return active;
		await delay(500);
	}
	throw new Error("等待宿主启动超时（目标版本 " + version + "）");
}

function safeName(url, fallback) {
	try {
		const pathname = new URL(url).pathname;
		const name = basename(decodeURIComponent(pathname));
		return name || fallback;
	} catch {
		return basename(String(url)) || fallback;
	}
}

function delay(ms) {
	return new Promise(resolvePromise => setTimeout(resolvePromise, ms));
}

async function waitForResultDelivery(server, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (server.delivered) return true;
		await delay(1000);
	}
	return false;
}

/** Keep the instance and start time; drop the task nonce once confirmed. */
async function clearActiveNonce(active) {
	if (!active?.nonce) return;
	try {
		await writeJsonAtomic(activePath, { ...active, nonce: null, confirmedAt: new Date().toISOString() });
	} catch (error) {
		await log("清理启动任务标记失败：" + (error?.message ?? error));
	}
}

async function log(message) {
	const line = "[" + new Date().toISOString() + "] " + message + "\n";
	process.stdout.write(line);
	await appendFile(logPath, line, "utf8").catch(() => {});
}