import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const EXTENSION_ID = "ibm-lab-literature-capture";
export const EXTENSION_KEY_SHA256 = "5d8bd4cb75c7ae3086f2686b6749ba1de558e2ff4ea0f278816d84ad809e12ea";

export function extensionKeyHash(manifest) {
	return typeof manifest?.key === "string" && manifest.key ? createHash("sha256").update(manifest.key).digest("hex") : null;
}

/** Stable identity written into extension.json for diagnostics and future compatibility checks. */
export function describeExtension(manifest) {
	return { id: EXTENSION_ID, manifestKeyHash: extensionKeyHash(manifest) };
}

/**
 * Refuse to replace a non-empty directory unless its manifest key matches this
 * extension. The marker alone is not proof: older unpacked folders may predate it.
 */
export function assertExtensionTarget(target, { keyHash = EXTENSION_KEY_SHA256 } = {}) {
	if (!existsSync(target)) return;
	if (!statSync(target).isDirectory()) throw new Error("扩展目标不是目录：" + target);
	if (!readdirSync(target).length) return;
	let manifest;
	try {
		manifest = JSON.parse(readFileSync(join(target, "manifest.json"), "utf8"));
	} catch {
		throw new Error("扩展目标目录非空，且缺少可识别的 manifest.json：" + target);
	}
	if (extensionKeyHash(manifest) !== keyHash) throw new Error("扩展目标目录非空，且不是本扩展的安装目录：" + target);
}
