/**
 * Host-side helpers shared by the mother updater service and its CLI.
 * Kept free of Electron imports so the updater can run with plain Node.
 */
import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chmod, mkdir, readdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { homedir } from "node:os";
import semver from "semver";

export const MOTHER_PACKAGE = "dsh-lab-agent";
export const LOCK_STALE_MS = 15 * 60 * 1000;

export function pidAlive(pid) {
	try {
		process.kill(Number(pid), 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}

/** A live owner keeps the lock; a lock without a live owner expires after the stale window. */
export function lockActive(lock, now = Date.now()) {
	if (!lock || typeof lock !== "object") return false;
	if (lock.pid) return pidAlive(lock.pid);
	const started = Date.parse(lock.startedAt ?? "");
	return Number.isFinite(started) && now - started < LOCK_STALE_MS;
}

/**
 * Publish the lock and its owner in one atomic rename, then move ownership to
 * the detached updater before the host stops so the lock stays live.
 */
export async function acquireLock(path, value, { beforeEmptyCleanup } = {}) {
	await mkdir(dirname(path), { recursive: true });
	const existingNames = await readdir(path).catch(() => null);
	if (existingNames) {
		if (existingNames.some(isOwnerFile)) return false;
		// Only an empty directory may be removed. A recursive delete could erase
		// a lock that another task publishes between this check and the removal.
		await beforeEmptyCleanup?.();
		const removed = await rmdir(path).then(() => true).catch(() => false);
		if (!removed) return false;
	} else {
		const legacy = readJsonFile(path, null);
		if (legacy && lockActive(legacy)) return false;
		await rm(path, { force: true }).catch(() => {});
	}
	const temporary = path + ".acquire-" + randomUUID();
	await mkdir(temporary, { mode: 0o700 });
	const ownerPath = join(temporary, "owner-" + randomUUID() + ".json");
	await writeFile(ownerPath, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
	try {
		for (let attempt = 0; attempt < 2; attempt += 1) {
			try {
				await rename(temporary, path);
				return true;
			} catch (error) {
				if (!["EEXIST", "ENOTEMPTY", "ENOTDIR", "EPERM", "EACCES"].includes(error.code)) throw error;
				const names = await readdir(path).catch(() => null);
				if (names) {
					if (names.some(isOwnerFile)) return false;
					await beforeEmptyCleanup?.();
					const removed = await rmdir(path).then(() => true).catch(() => false);
					if (!removed) return false;
					continue;
				}
				// Legacy single-file lock: never replace a live owner.
				const legacy = readJsonFile(path, null);
				if (legacy && lockActive(legacy)) return false;
				await rm(path, { force: true }).catch(() => {});
			}
		}
		return false;
	} finally {
		await rm(temporary, { recursive: true, force: true }).catch(() => {});
	}
}

export async function readLock(path) {
	const names = await readdir(path).catch(() => null);
	if (!names) return readJsonFile(path, null);
	const owner = names.find(isOwnerFile);
	return owner ? readJson(join(path, owner), null) : null;
}

/** Move a lock to its new owner without releasing the directory. */
export async function updateLockOwner(path, nonce, value) {
	const names = await readdir(path).catch(() => null);
	if (!names) {
		const legacy = readJsonFile(path, null);
		if (legacy?.nonce !== nonce) return false;
		await writeJsonAtomic(path, value);
		return true;
	}
	for (const name of names) {
		if (!isOwnerFile(name)) continue;
		const ownerPath = join(path, name);
		const lock = await readJson(ownerPath, null);
		if (lock?.nonce !== nonce) continue;
		const temporary = ownerPath + ".tmp-" + randomUUID();
		try {
			await writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
			await rename(temporary, ownerPath);
		} catch (error) {
			await rm(temporary, { force: true }).catch(() => {});
			throw error;
		}
		return true;
	}
	return false;
}

/** Remove a lock only when the caller owns its nonce. */
export async function releaseLock(path, nonce) {
	if (!nonce) return false;
	const names = await readdir(path).catch(() => null);
	if (!names) {
		const legacy = readJsonFile(path, null);
		if (legacy?.nonce !== nonce) return false;
		await rm(path, { force: true });
		return true;
	}
	for (const name of names) {
		if (!isOwnerFile(name)) continue;
		const ownerPath = join(path, name);
		const lock = await readJson(ownerPath, null);
		if (lock?.nonce !== nonce) continue;
		await rm(ownerPath, { force: true });
		await rmdir(path).catch(() => {});
		return true;
	}
	return false;
}

function isOwnerFile(name) {
	return name.startsWith("owner-") && name.endsWith(".json");
}

export function resolveDshHome(explicit) {
	return resolve(explicit || process.env.DSH_HOME || join(homedir(), ".dsh"));
}

export function readJsonFile(path, fallback = null) {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return fallback;
	}
}

export async function readJson(path, fallback = null) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return fallback;
	}
}

export async function writeJsonAtomic(path, value, options = {}) {
	await mkdir(dirname(path), { recursive: true });
	const temporary = path + "." + process.pid + "." + Date.now() + ".tmp";
	await writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: options.mode ?? 0o600 });
	await rename(temporary, path);
	if (options.mode !== undefined) {
		try { await chmod(path, options.mode); } catch { /* Windows may not support POSIX modes. */ }
	}
}

/** Persist local catalog paths as absolute; HTTPS URLs stay unchanged. */
export function resolveCatalogLocation(value) {
	if (!value) return undefined;
	return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : resolve(value);
}

/** Read the catalog public key from inline config, environment, or the configured PEM file. */
export async function readPublicKey(config = {}) {
	if (typeof config.publicKey === "string" && config.publicKey.trim()) return config.publicKey;
	if (process.env.IBM_LAB_MOTHER_PUBLIC_KEY) return process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
	if (typeof config.publicKeyFile === "string" && config.publicKeyFile.trim()) return readFile(config.publicKeyFile, "utf8");
	return undefined;
}

export function readUpdaterConfig(home) {
	const file = join(resolveDshHome(home), "lab-agent", "updater.json");
	const parsed = readJsonFile(file, {});
	return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

export function readHostVersion({ home, env = process.env } = {}) {
	if (env.DSH_VERSION) return { version: env.DSH_VERSION, source: "DSH_VERSION" };
	if (env.IBM_LAB_HOST_VERSION) return { version: env.IBM_LAB_HOST_VERSION, source: "IBM_LAB_HOST_VERSION" };
	const marker = readJsonFile(join(resolveDshHome(home), "ibm-release.json"), null);
	for (const key of ["kernel", "next"]) {
		if (marker && semver.valid(marker[key])) return { version: marker[key], source: "ibm-release.json:" + key };
	}
	return { version: null, source: null };
}

export function isDesktopManaged({ home, profileDir } = {}) {
	const dshHome = resolveDshHome(home);
	if (existsSync(join(dshHome, "ibm-release.json")) && !profileDir) return true;
	if (!profileDir) return false;
	const manifest = readJsonFile(join(profileDir, "package.json"), null);
	const spec = manifest?.dependencies?.[MOTHER_PACKAGE];
	if (typeof spec !== "string") return existsSync(join(dshHome, "ibm-release.json"));
	return /^file:/i.test(spec) && /([\\/])archives([\\/])|resources/i.test(spec);
}

/**
 * Find the dsh CLI used by the running host. The updater must use the same
 * profile/package manager path as the host, not a globally unrelated install.
 */
export function resolveDshCli({ execPath = process.execPath, argv = process.argv, resourcesPath = process.resourcesPath, env = process.env, platform = process.platform, exists = existsSync } = {}) {
	const configured = env.IBM_LAB_DSH_CLI || env.DSH_CLI;
	if (configured) return cliFromPath(configured, execPath, platform, exists);
	const script = argv?.[1];
	if (script && exists(script)) {
		const extension = extname(script).toLowerCase();
		const looksLikeDsh = /^dsh(\.cmd|\.exe)?$/i.test(basename(script)) || /(^|[\\/])@deepseek-ai[\\/]dsh([\\/]|$)/i.test(script);
		if ([".js", ".mjs", ".cjs"].includes(extension) && looksLikeDsh) return { kind: "node", command: execPath, args: [script] };
		if (/^dsh(\.cmd|\.exe)?$/i.test(basename(script))) return cliFromPath(script, execPath, platform, exists);
	}
	if (resourcesPath) {
		const candidates = platform === "win32"
			? [
				join(resourcesPath, "runtime", "cli", "bin", "dsh.cmd"),
				join(resourcesPath, "runtime", "cli", "bin", "dsh.exe"),
				join(resourcesPath, "app.asar.unpacked", "node_modules", "@deepseek-ai", "dsh", "bin", "dsh.js"),
				join(resourcesPath, "app.asar", "node_modules", "@deepseek-ai", "dsh", "bin", "dsh.js")
			]
			: [
				join(resourcesPath, "runtime", "cli", "bin", "dsh"),
				join(resourcesPath, "app.asar.unpacked", "node_modules", "@deepseek-ai", "dsh", "bin", "dsh.js"),
				join(resourcesPath, "app.asar", "node_modules", "@deepseek-ai", "dsh", "bin", "dsh.js")
			];
		for (const candidate of candidates) if (exists(candidate)) return cliFromPath(candidate, execPath, platform, exists);
	}
	const pathValue = env.PATH ?? env.Path ?? "";
	for (const directory of pathValue.split(platform === "win32" ? ";" : ":")) {
		if (!directory) continue;
		for (const name of platform === "win32" ? ["dsh.cmd", "dsh.exe", "dsh"] : ["dsh"]) {
			const candidate = join(directory, name);
			if (exists(candidate)) return cliFromPath(candidate, execPath, platform, exists);
		}
	}
	return null;
}

function cliFromPath(path, execPath, platform, exists) {
	if (!path || !exists(path)) return null;
	const extension = extname(path).toLowerCase();
	if ([".js", ".mjs", ".cjs"].includes(extension)) return { kind: "node", command: execPath, args: [path] };
	if (platform === "win32" && [".cmd", ".bat"].includes(extension)) return { kind: "cmd", command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c"], target: path };
	return { kind: "exe", command: path, args: [] };
}

/** Restart with the same command line; the updater inherits the host environment, so no secrets are written to disk. */
export function resolveRestart({ execPath = process.execPath, argv = process.argv, cwd = process.cwd(), config = {} } = {}) {
	const configured = config?.restart;
	if (configured && typeof configured.command === "string" && configured.command.trim()) {
		return {
			command: configured.command,
			args: Array.isArray(configured.args) ? configured.args.map(String) : [],
			cwd: configured.cwd || cwd,
			env: configured.env && typeof configured.env === "object" ? configured.env : {}
		};
	}
	return {
		command: execPath,
		args: argv.slice(1).map(String),
		cwd,
		env: {}
	};
}

export function profileNameOf(profileDir) {
	return profileDir ? basename(profileDir) : null;
}