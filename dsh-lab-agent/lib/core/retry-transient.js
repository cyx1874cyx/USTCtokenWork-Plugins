/**
 * Windows 上 rename 覆盖目标文件时，杀毒软件或索引器可能短暂持有刚写出的
 * 临时文件，抛出 EPERM/EACCES/EBUSY。有界退避重试让一次原子替换有机会完成。
 */
const TRANSIENT_WINDOWS_CODES = new Set(['EACCES', 'EBUSY', 'EPERM']);

export function isTransientWindowsError(error) {
	return TRANSIENT_WINDOWS_CODES.has(error?.code ?? '');
}

export async function retryTransientWindows(work, {
	platform = process.platform,
	retries = 6,
	initialDelayMs = 50,
	maxDelayMs = 800,
	wait = delay => new Promise(resolve => setTimeout(resolve, delay))
} = {}) {
	if (platform !== 'win32') return work();
	let delay = initialDelayMs;
	for (let attempt = 0; ; attempt += 1) {
		try {
			return await work();
		} catch (error) {
			if (!isTransientWindowsError(error) || attempt >= retries) throw error;
		}
		await wait(delay);
		delay = Math.min(delay * 2, maxDelayMs);
	}
}
