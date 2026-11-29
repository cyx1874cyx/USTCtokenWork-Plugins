import { mkdir, open, rm, stat } from "node:fs/promises";
import { dirname } from "node:path";

/**
 * Serialize result.json updates across the host and the detached updater.
 * Writers decide and write while holding this lock, so a late crash record
 * cannot race a newer result that was written between its read and its write.
 */
export async function withResultLock(path, run, { timeoutMs = 15000, staleMs = 10000 } = {}) {
	const lockPath = path + ".lock";
	await mkdir(dirname(path), { recursive: true });
	const deadline = Date.now() + timeoutMs;
	let handle = null;
	while (!handle) {
		try {
			handle = await open(lockPath, "wx", 0o600);
			break;
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
		}
		try {
			const info = await stat(lockPath);
			if (Date.now() - info.mtimeMs > staleMs) await rm(lockPath, { force: true });
		} catch { /* The lock vanished; retry below. */ }
		if (Date.now() >= deadline) throw new Error("更新结果写入锁超时");
		await new Promise(resolvePromise => setTimeout(resolvePromise, 50));
	}
	try {
		return await run();
	} finally {
		await handle.close().catch(() => {});
		await rm(lockPath, { force: true }).catch(() => {});
	}
}
