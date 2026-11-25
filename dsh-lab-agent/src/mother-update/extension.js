import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Refuse to replace a non-empty directory that is not a prior install of this extension. */
export function assertExtensionTarget(target) {
	if (!existsSync(target)) return;
	if (!statSync(target).isDirectory()) throw new Error("扩展目标不是目录：" + target);
	if (!readdirSync(target).length) return;
	try {
		const marker = JSON.parse(readFileSync(join(target, "extension.json"), "utf8"));
		if (marker?.schema === 1) return;
	} catch { /* fall through to the error below */ }
	throw new Error("扩展目标目录非空，且不是本扩展的安装目录：" + target);
}