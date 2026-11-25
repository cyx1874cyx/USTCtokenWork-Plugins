import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import semver from "semver";
import { labAgentRoot } from "../src/paths.js";

export function hasUpdate(current, available) {
	return Boolean(semver.valid(current) && semver.valid(available) && semver.gt(available, current));
}

const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const catalogPath = "catalogs/" + manifest.version + ".json";
const releaseCatalogs = [
	"https://git.ustc.edu.cn/qbdeng2025/ibm-lab-tokenworks-plugins/-/raw/main/" + catalogPath,
	"https://raw.githubusercontent.com/cyx1874cyx/ibm-lab-tokenworks-plugins/main/" + catalogPath
];

export async function readCatalog() {
	const configured = process.env.IBM_LAB_SUBPLUGIN_CATALOG;
	if (configured) return loadCatalog(configured);
	try {
		return await loadCatalog(join(labAgentRoot(), "subplugins.catalog.json"));
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
	}
	const failures = [];
	for (const url of releaseCatalogs) {
		try {
			return await loadCatalog(url);
		} catch (error) {
			failures.push(url + " (" + error.message + ")");
		}
	}
	throw new Error("无法读取母插件 " + manifest.version + " 的在线更新目录：" + failures.join("；"));
}

async function loadCatalog(location) {
	const remote = location.startsWith("https://");
	let body;
	if (remote) {
		const response = await fetch(location, { cache: "no-store", signal: AbortSignal.timeout(5000) });
		if (!response.ok) throw new Error("HTTP " + response.status);
		body = await response.text();
	} else {
		body = await readFile(location, "utf8");
	}
	const catalog = JSON.parse(body.replace(/^\uFEFF/, ""));
	if (catalog.schema !== 1 || !catalog.plugins || Array.isArray(catalog.plugins) || typeof catalog.plugins !== "object") throw new Error("无效的子插件目录");
	for (const entry of Object.values(catalog.plugins)) {
		if (!semver.valid(entry.version) || !entry.package || !Array.isArray(entry.sources)) throw new Error("无效的子插件版本或下载源");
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
