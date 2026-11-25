import { existsSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import JSZip from "jszip";

/** Extract a browser-extension zip after rejecting absolute and traversal paths. */
export async function extractZipTo(buffer, destination) {
	const zip = await JSZip.loadAsync(buffer);
	const root = resolve(destination);
	for (const [name, entry] of Object.entries(zip.files)) {
		if (entry.dir) continue;
		if (name.startsWith("/") || name.includes("\\") || name.split("/").some(part => part === "..")) throw new Error("压缩包包含非法路径：" + name);
		const target = resolve(root, name);
		const rel = relative(root, target);
		if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("压缩包包含非法路径：" + name);
		await mkdir(resolve(target, ".."), { recursive: true });
		await writeFile(target, await entry.async("nodebuffer"));
	}
	return root;
}

/** Accept a zip that wraps its extension in a single top-level directory. */
export function extensionRoot(directory) {
	if (existsSync(join(directory, "manifest.json"))) return directory;
	const directories = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory());
	if (directories.length === 1) {
		const candidate = join(directory, directories[0].name);
		if (existsSync(join(candidate, "manifest.json"))) return candidate;
	}
	return directory;
}