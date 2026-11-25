import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** 原子写入：临时文件 + rename（Windows 目标已存在时先移除再重试）。 */
export async function atomicWrite(targetPath, buffer) {
	await mkdir(dirname(targetPath), { recursive: true });
	const tmpPath = join(dirname(targetPath), `.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
	await writeFile(tmpPath, buffer);
	try {
		await rename(tmpPath, targetPath);
	} catch {
		await rm(targetPath, { force: true });
		await rename(tmpPath, targetPath);
	}
	return targetPath;
}
