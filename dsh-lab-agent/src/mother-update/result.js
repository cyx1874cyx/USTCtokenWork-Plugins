import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Serialize result.json updates across the host and the detached updater.
 * Writers read and commit while holding this lock, and a commit re-checks the
 * owner token right before replacing the file, so a writer whose lock was taken
 * over as stale can no longer overwrite the result of its successor.
 */
export async function withResultLock(path, run, { timeoutMs = 15000, staleMs = 10000, heartbeat = true } = {}) {
	const lockPath = path + ".lock";
	await mkdir(dirname(path), { recursive: true });
	const token = randomUUID();
	const deadline = Date.now() + timeoutMs;
	let handle = null;
	while (!handle) {
		let opened = null;
		try {
			opened = await open(lockPath, "wx", 0o600);
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
		}
		if (opened) {
			try {
				await opened.writeFile(token, "utf8");
				handle = opened;
			} catch (error) {
				await opened.close().catch(() => {});
				await rm(lockPath, { force: true }).catch(() => {});
				throw error;
			}
		} else {
			await clearStaleLock(lockPath, staleMs);
		}
		if (!handle) {
			if (Date.now() >= deadline) throw new Error("更新结果写入锁超时");
			await new Promise(resolvePromise => setTimeout(resolvePromise, 50));
		}
	}
	// Keep the mtime fresh so a live but slow writer is not mistaken for a
	// crashed one and taken over.
	const heartbeatTimer = heartbeat
		? setInterval(() => {
			handle.utimes(new Date(), new Date()).catch(() => {});
		}, Math.max(25, Math.floor(staleMs / 4)))
		: null;
	heartbeatTimer?.unref?.();
	try {
		return await run({
			read: () => readJsonFile(path),
			write: value => commitResult(path, lockPath, token, value)
		});
	} finally {
		if (heartbeatTimer) clearInterval(heartbeatTimer);
		await handle.close().catch(() => {});
		await releaseIfOwner(lockPath, token);
	}
}

async function commitResult(path, lockPath, token, value) {
	const temporary = path + ".tmp-" + process.pid + "-" + randomUUID();
	try {
		await writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
		if (!(await isOwner(lockPath, token))) {
			await rm(temporary, { force: true });
			return false;
		}
		await rename(temporary, path);
		return true;
	} catch (error) {
		await rm(temporary, { force: true }).catch(() => {});
		throw error;
	}
}

async function readJsonFile(path) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return null;
	}
}

async function isOwner(lockPath, token) {
	try {
		return (await readFile(lockPath, "utf8")) === token;
	} catch {
		return false;
	}
}

async function clearStaleLock(lockPath, staleMs) {
	try {
		const before = await stat(lockPath);
		if (Date.now() - before.mtimeMs <= staleMs) return;
		const token = await readFile(lockPath, "utf8").catch(() => null);
		const after = await stat(lockPath).catch(() => null);
		if (!after || Date.now() - after.mtimeMs <= staleMs) return;
		if (token !== null) {
			const current = await readFile(lockPath, "utf8").catch(() => null);
			if (current !== token) return;
		}
		await rm(lockPath, { force: true });
	} catch { /* The lock vanished; the caller retries. */ }
}

async function releaseIfOwner(lockPath, token) {
	if (!(await isOwner(lockPath, token))) return;
	await rm(lockPath, { force: true }).catch(() => {});
}
