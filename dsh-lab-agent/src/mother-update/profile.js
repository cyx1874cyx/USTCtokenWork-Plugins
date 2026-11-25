import { existsSync } from "node:fs";
import { cp, lstat, mkdir, readFile, readlink, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

const PROFILE_FILES = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"];
const LAYOUT_FILE = "layout.json";
const STORE_DIR = "store";

/**
 * Snapshot the installed mother package. A pnpm link is backed by a virtual
 * store folder that also contains the package's dependency links; copy that
 * whole folder so restoring the link keeps dependency resolution working.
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
	const info = await lstat(packageDir);
	let layout;
	if (info.isSymbolicLink()) {
		const target = resolve(dirname(packageDir), await readlink(packageDir));
		const container = basename(dirname(target)) === "node_modules" ? dirname(target) : null;
		layout = { type: "link", target, container };
		await cp(container ?? target, join(backupDir, STORE_DIR), { recursive: true, force: true });
	} else {
		layout = { type: "directory" };
		await cp(packageDir, join(backupDir, STORE_DIR), { recursive: true, force: true });
	}
	await writeFile(join(backupDir, LAYOUT_FILE), JSON.stringify(layout, null, 2) + "\n");
}

export async function restoreProfile(plan, backupDir, packageName = "dsh-lab-agent") {
	const packageDir = join(plan.profileDir, "node_modules", ...packageName.split("/"));
	const store = join(backupDir, STORE_DIR);
	if (!existsSync(store)) throw new Error("回滚备份缺少 " + packageName + "：" + store);
	const layout = JSON.parse(await readFile(join(backupDir, LAYOUT_FILE), "utf8").catch(() => '{"type":"directory"}'));
	await removeEntry(packageDir);
	if (layout.type === "link" && typeof layout.target === "string" && insideProfile(plan.profileDir, layout.target)) {
		if (layout.container && insideProfile(plan.profileDir, layout.container)) {
			await removeEntry(layout.container);
			await mkdir(dirname(layout.container), { recursive: true });
			await cp(store, layout.container, { recursive: true, force: true });
		} else {
			await removeEntry(layout.target);
			await mkdir(dirname(layout.target), { recursive: true });
			await cp(store, layout.target, { recursive: true, force: true });
		}
		await mkdir(dirname(packageDir), { recursive: true });
		await symlink(layout.target, packageDir, process.platform === "win32" ? "junction" : "dir");
	} else {
		await mkdir(dirname(packageDir), { recursive: true });
		await cp(store, packageDir, { recursive: true, force: true });
	}
	for (const name of PROFILE_FILES) {
		const file = join(backupDir, name);
		if (existsSync(file)) await cp(file, join(plan.profileDir, name));
	}
}

function insideProfile(profileDir, path) {
	const rel = relative(resolve(profileDir), resolve(path));
	return Boolean(rel) && !rel.startsWith("..") && !isAbsolute(rel);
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