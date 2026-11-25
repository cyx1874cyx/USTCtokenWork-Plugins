import { existsSync } from "node:fs";
import { cp, lstat, mkdir, realpath, rm, unlink } from "node:fs/promises";
import { join } from "node:path";

const PROFILE_FILES = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"];

/**
 * Snapshot the installed mother package. pnpm may expose it as a junction or
 * symlink into the virtual store, so dereference it: the store entry can be
 * replaced or pruned while the update runs.
 */
export async function snapshotProfile(plan, backupDir, packageName = "dsh-lab-agent") {
	await rm(backupDir, { recursive: true, force: true });
	await mkdir(backupDir, { recursive: true });
	for (const name of PROFILE_FILES) {
		const file = join(plan.profileDir, name);
		if (existsSync(file)) await cp(file, join(backupDir, name));
	}
	const packageDir = join(plan.profileDir, "node_modules", ...packageName.split("/"));
	if (!existsSync(packageDir)) throw new Error("找不到已安装的 " + packageName + "：" + packageDir);
	// Resolve a pnpm link to its real package directory, then copy that tree
	// without following dependency links (which may contain cycles).
	const source = await realpath(packageDir);
	await cp(source, join(backupDir, packageName), { recursive: true, force: true, dereference: false });
}

export async function restoreProfile(plan, backupDir, packageName = "dsh-lab-agent") {
	const packageDir = join(plan.profileDir, "node_modules", ...packageName.split("/"));
	const backupPackage = join(backupDir, packageName);
	if (!existsSync(backupPackage)) throw new Error("回滚备份缺少 " + packageName + "：" + backupPackage);
	await removeEntry(packageDir);
	await cp(backupPackage, packageDir, { recursive: true, force: true });
	for (const name of PROFILE_FILES) {
		const file = join(backupDir, name);
		if (existsSync(file)) await cp(file, join(plan.profileDir, name));
	}
}

async function removeEntry(path) {
	try {
		const info = await lstat(path);
		if (info.isSymbolicLink()) await unlink(path);
		else await rm(path, { recursive: true, force: true });
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
	}
}