import { existsSync } from "node:fs";
import { cp, lstat, mkdir, readdir, readFile, readlink, rm, stat, symlink, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

const PROFILE_FILES = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"];
const LAYOUT_FILE = "layout.json";

/**
 * Snapshot the installed mother package and the pnpm virtual-store folders it
 * reaches. An upgrade may prune the old package and dependency versions, so a
 * single copy of the package link target is not enough to make rollback loadable.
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
		const topContainer = containerOf(target);
		const containers = [];
		if (topContainer) {
			await collectContainer(topContainer, backupDir, containers, new Set());
			layout = { type: "link", target, containers };
		} else {
			await cp(target, join(backupDir, "store"), { recursive: true, force: true });
			layout = { type: "link", target, containers: [], store: "store" };
		}
	} else {
		await cp(packageDir, join(backupDir, "store"), { recursive: true, force: true });
		layout = { type: "directory", store: "store" };
	}
	await writeFile(join(backupDir, LAYOUT_FILE), JSON.stringify(layout, null, 2) + "\n");
}

export async function restoreProfile(plan, backupDir, packageName = "dsh-lab-agent") {
	const packageDir = join(plan.profileDir, "node_modules", ...packageName.split("/"));
	const layout = JSON.parse(await readFile(join(backupDir, LAYOUT_FILE), "utf8"));
	await removeEntry(packageDir);
	if (layout.type === "link" && typeof layout.target === "string" && isAbsolute(layout.target)) {
		for (const container of layout.containers ?? []) {
			if (!isAbsolute(container.path) || basename(container.path) !== "node_modules") throw new Error("回滚备份包含无效的 pnpm 目录：" + container.path);
			await removeEntry(container.path);
			await mkdir(dirname(container.path), { recursive: true });
			await cp(join(backupDir, container.store), container.path, { recursive: true, force: true });
		}
		if (!layout.containers?.length) {
			await removeEntry(layout.target);
			await mkdir(dirname(layout.target), { recursive: true });
			await cp(join(backupDir, layout.store ?? "store"), layout.target, { recursive: true, force: true });
		}
		for (const container of layout.containers ?? []) {
			for (const link of container.links ?? []) {
				if (!isAbsolute(link.target)) throw new Error("回滚备份包含无效的依赖链接：" + link.target);
				const linkPath = join(container.path, ...(link.path ?? link.name).split("/"));
				await mkdir(dirname(linkPath), { recursive: true });
				await removeEntry(linkPath);
				await symlink(link.target, linkPath, process.platform === "win32" ? "junction" : "dir");
			}
		}
		await mkdir(dirname(packageDir), { recursive: true });
		await symlink(layout.target, packageDir, process.platform === "win32" ? "junction" : "dir");
	} else {
		await mkdir(dirname(packageDir), { recursive: true });
		await cp(join(backupDir, layout.store ?? "store"), packageDir, { recursive: true, force: true });
	}
	for (const name of PROFILE_FILES) {
		const file = join(backupDir, name);
		if (existsSync(file)) await cp(file, join(plan.profileDir, name));
	}
}

function containerOf(packageTarget) {
	const parent = dirname(packageTarget);
	if (basename(parent) === "node_modules") return parent;
	if (basename(parent).startsWith("@") && basename(dirname(parent)) === "node_modules") return dirname(parent);
	return null;
}

async function collectContainer(container, backupDir, list, seen) {
	const path = resolve(container);
	if (seen.has(path)) return;
	seen.add(path);
	const store = join("store", String(list.length));
	await cp(path, join(backupDir, store), {
		recursive: true,
		force: true,
		filter: async source => !(await lstat(source)).isSymbolicLink()
	});
	const links = [];
	list.push({ path, store, links });
	const entries = await readdir(path, { withFileTypes: true });
	for (const entry of entries) {
		if (entry.isSymbolicLink()) {
			await collectLink(path, entry.name, links, backupDir, list, seen);
		} else if (entry.isDirectory() && entry.name.startsWith("@")) {
			for (const scoped of await readdir(join(path, entry.name), { withFileTypes: true })) {
				if (scoped.isSymbolicLink()) await collectLink(path, entry.name + "/" + scoped.name, links, backupDir, list, seen);
			}
		}
	}
}

async function collectLink(container, relativePath, links, backupDir, list, seen) {
	const linkPath = join(container, ...relativePath.split("/"));
	const target = resolve(dirname(linkPath), await readlink(linkPath));
	let isDirectory = false;
	try { isDirectory = (await stat(target)).isDirectory(); } catch { /* a broken link is not restorable */ }
	if (!isDirectory) return;
	links.push({ path: relativePath, target });
	const dependencyContainer = containerOf(target);
	if (dependencyContainer) await collectContainer(dependencyContainer, backupDir, list, seen);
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