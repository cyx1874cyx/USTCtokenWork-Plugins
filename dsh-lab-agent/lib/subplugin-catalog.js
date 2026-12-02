import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import semver from "semver";
import { labAgentRoot } from "../src/paths.js";

export function hasUpdate(current, available) {
	return Boolean(semver.valid(current) && semver.valid(available) && semver.gt(available, current));
}

const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
export const CURRENT_MOTHER_VERSION = manifest.version;

const GITLAB_RAW_BASE = "https://git.ustc.edu.cn/qbdeng2025/ibm-lab-tokenworks-plugins/-/raw/main/";
const GITHUB_RAW_BASE = "https://raw.githubusercontent.com/cyx1874cyx/ibm-lab-tokenworks-plugins/main/";

/**
 * 校验子插件条目与当前母插件版本是否兼容：
 * 默认与母插件版本解耦（未声明 mother 范围即兼容）；若声明 mother.min / mother.max 则按 semver 判断。
 */
export function isSubpluginCompatible(entry, motherVersion = CURRENT_MOTHER_VERSION) {
	const range = entry?.mother;
	if (!range || typeof range !== "object") return true;
	const current = semver.valid(motherVersion);
	if (!current) return true;
	if (range.min && semver.valid(range.min) && semver.lt(current, range.min)) return false;
	if (range.max && semver.valid(range.max) && semver.gt(current, range.max)) return false;
	return true;
}

/**
 * 子插件更新目录候选地址：优先读取与母插件版本解耦的独立目录 `catalogs/latest.json`，
 * 仅在独立目录尚未发布或不可达时回退到历史 `catalogs/<motherVersion>.json`。
 */
export function subpluginCatalogLocations({ motherVersion = CURRENT_MOTHER_VERSION } = {}) {
	const urls = [
		GITLAB_RAW_BASE + "catalogs/latest.json",
		GITHUB_RAW_BASE + "catalogs/latest.json"
	];
	if (motherVersion) {
		urls.push(
			GITLAB_RAW_BASE + "catalogs/" + motherVersion + ".json",
			GITHUB_RAW_BASE + "catalogs/" + motherVersion + ".json"
		);
	}
	return urls;
}

export async function readCatalog({ fetchImpl = fetch, localPath, motherVersion = CURRENT_MOTHER_VERSION } = {}) {
	const configured = process.env.IBM_LAB_SUBPLUGIN_CATALOG;
	if (configured) return loadSubpluginCatalog(configured, fetchImpl);
	try {
		return await loadSubpluginCatalog(localPath ?? join(labAgentRoot(), "subplugins.catalog.json"), fetchImpl);
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
	}
	const failures = [];
	for (const url of subpluginCatalogLocations({ motherVersion })) {
		try {
			return await loadSubpluginCatalog(url, fetchImpl);
		} catch (error) {
			failures.push(url + " (" + error.message + ")");
		}
	}
	throw new Error("无法读取子插件在线更新目录：" + failures.join("；"));
}

export async function loadSubpluginCatalog(location, fetchImpl = fetch) {
	const remote = location.startsWith("https://");
	let body;
	if (remote) {
		const response = await fetchImpl(location, { cache: "no-store", signal: AbortSignal.timeout(5000) });
		if (!response.ok) throw new Error("HTTP " + response.status);
		body = await response.text();
	} else {
		if (/^https?:\/\//i.test(location)) throw new Error("远程目录必须使用 HTTPS");
		body = await readFile(location, "utf8");
	}
	const catalog = JSON.parse(body.replace(/^\uFEFF/, ""));
	if (catalog.schema !== 1 || !catalog.plugins || Array.isArray(catalog.plugins) || typeof catalog.plugins !== "object") throw new Error("无效的子插件目录");
	for (const entry of Object.values(catalog.plugins)) {
		if (!semver.valid(entry.version) || !entry.package || !Array.isArray(entry.sources)) throw new Error("无效的子插件版本或下载源");
		if (entry.mother !== undefined) {
			if (!entry.mother || typeof entry.mother !== "object") throw new Error("无效的子插件母包兼容范围");
			for (const key of ["min", "max"]) {
				if (entry.mother[key] !== undefined && !semver.valid(entry.mother[key])) throw new Error("无效的子插件母包兼容版本：" + key);
			}
		}
		entry.sources = entry.sources.map(source => {
			const url = typeof source === "string" ? source : source.url;
			if (typeof url !== "string" || !url.trim()) throw new Error("子插件下载地址为空");
			const target = remote ? new URL(url, location).href : /^https?:\/\//.test(url) ? url : resolve(dirname(location), url);
			if (remote && !target.startsWith("https://")) throw new Error("远程目录需要 HTTPS 下载地址");
			return { ...typeof source === "object" ? source : {}, url: target };
		});
	}
	return catalog;
}
