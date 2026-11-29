import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Serialize result.json updates across the host and the detached updater.
 * Writers decide and write while holding this lock, so a late crash record
 * cannot race a newer result that was written between its read and its write.
 * The lock carries an owner token so a slow writer whose lock was taken over
 * as stale never removes the lock of the writer that succeeded it.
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
		return await run();
	} finally {
		if (heartbeatTimer) clearInterval(heartbeatTimer);
		await handle.close().catch(() => {});
		await releaseIfOwner(lockPath, token);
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
	try {
		const current = await readFile(lockPath, "utf8");
		if (current === token) await rm(lockPath, { force: true });
	} catch { /* Already removed or replaced by another writer. */ }
}
