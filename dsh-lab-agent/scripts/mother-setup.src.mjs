#!/usr/bin/env node
/**
 * First-install helper for the iBM mother plugin and the browser extension.
 *
 * It never writes into the DSH installation directory: the profile, cached
 * artifacts and extension live under DSH_HOME, so a Program Files install and
 * later DSH upgrades stay untouched. Run with --yes to apply; without it the
 * script only prints the plan.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import semver from "semver";
import { readPackageManifest, readMotherCatalog, selectArtifact, hashFile } from "../src/mother-update/catalog.js";
import { activateBundle, installMotherPackage, verifyInstalledVersion } from "../src/mother-update/dsh-cli.js";
import { downloadArtifact } from "../src/mother-update/download.js";
import { assertExtensionTarget, describeExtension } from "../src/mother-update/extension.js";
import { readJson, readUpdaterConfig, resolveCatalogLocation, resolveDshCli, resolveDshHome, writeJsonAtomic } from "../src/mother-update/host.js";
import { extensionRoot, extractZipTo } from "../src/mother-update/zip.js";
import { extractPackageArchive } from "../electron-next/release-runtime.mjs";

const argv = process.argv.slice(2);
const arg = name => {
	const index = argv.indexOf(name);
	return index < 0 ? undefined : argv[index + 1];
};
const flag = name => argv.includes(name);

if (flag("--help") || flag("-h")) {
	process.stdout.write([
		"用法：node scripts/mother-setup.mjs [选项]",
		"",
		"  --home <dir>            DSH_HOME（默认 DSH_HOME 或 ~/.dsh）",
		"  --profile <name>        profile 名（默认 ibm-lab）",
		"  --catalog <path|url>    母插件更新目录；默认读取在线目录",
		"  --channel <name>        在线目录通道（默认 rc）",
		"  --public-key-file <pem> 更新目录签名公钥",
		"  --cli <path>            dsh 命令行入口；默认自动探测",
		"  --extension-zip <zip>   本地扩展包（开发用）",
		"  --extension-sha256 <hex> 本地扩展包的 SHA-256",
		"  --extension-dir <dir>   扩展安装目录（默认 DSH_HOME/lab-agent/extension）",
		"  --no-extension          不安装浏览器扩展",
		"  --subplugin-catalog <path|url> 子插件目录（默认在线读取独立目录 catalogs/latest.json）",
		"  --plugins <ids>         初次安装的子插件，逗号分隔（如 literature）",
		"  --all-plugins           安装子插件目录里的全部插件",
		"  --stop-pid <pid>        安装前停止指定宿主进程",
		"  --yes                   实际执行；省略时只打印计划",
		""
	].join("\n"));
	process.exit(0);
}

const home = resolveDshHome(arg("--home"));
const profile = arg("--profile") ?? "ibm-lab";
const profileDir = join(home, "profiles", profile);
const channel = arg("--channel") ?? "rc";
const catalogLocation = resolveCatalogLocation(arg("--catalog"));
const publicKeyFile = arg("--public-key-file") ? resolve(arg("--public-key-file")) : undefined;
const publicKey = publicKeyFile ? await readFile(publicKeyFile, "utf8") : process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
const extensionDir = resolve(arg("--extension-dir") ?? join(home, "lab-agent", "extension"));

const log = message => process.stdout.write("[" + new Date().toISOString() + "] " + message + "\n");

await main().catch(error => {
	process.stderr.write("安装失败：" + (error?.stack ?? error?.message ?? String(error)) + "\n");
	process.exit(1);
});

async function main() {
	const catalog = await readMotherCatalog({ home, channel, catalog: catalogLocation, publicKey });
	const artifact = selectArtifact(catalog, "profile");
	if (!artifact) throw new Error("更新目录没有 profile 模式的母插件产物");
	const extensionArtifact = await resolveExtensionArtifact(catalog);
	const cli = resolveCli();
	if (!cli) throw new Error("找不到 dsh 命令行入口；请用 --cli 指定，例如 --cli \"<DSH 安装目录>/resources/runtime/cli/bin/dsh.cmd\"");

	log("DSH_HOME：" + home);
	log("profile：" + profile + " -> " + profileDir);
	log("母插件：" + catalog.package + "@" + catalog.version + "（" + artifact.url + "，SHA-256 " + artifact.sha256.slice(0, 12) + "…）");
	log("浏览器扩展：" + (extensionArtifact ? (catalog.extension?.version ?? "本地包") + "（" + extensionArtifact.url + "）" : "跳过"));
	const pluginSelection = selectedPluginIds();
	log("子插件：" + (pluginSelection === "all" ? "目录中的全部插件" : pluginSelection ? pluginSelection.join("、") : "跳过"));
	log("dsh CLI：" + (cli.target ?? cli.command));

	if (!flag("--yes")) {
		log("当前为预演。确认无误后加 --yes 执行。");
		return;
	}

	await stopRunningHost(arg("--stop-pid"));
	const cacheDir = join(home, "lab-agent", "updates", "setup", catalog.version);
	const tarball = join(cacheDir, safeName(artifact.url, catalog.package + "-" + catalog.version + ".tgz"));
	await downloadArtifact(artifact, tarball, { log });
	const stagedDir = join(cacheDir, "staging");
	await rm(stagedDir, { recursive: true, force: true });
	await extractPackageArchive(await readFile(tarball), stagedDir);
	const staged = await readPackageManifest(stagedDir);
	if (staged.name !== catalog.package || staged.version !== catalog.version) throw new Error("安装包内容与目录版本不一致：" + staged.name + "@" + staged.version);

	await ensureProfile(profileDir, profile);
	await installMotherPackage({ cli, profile, profileDir, tarball, log });
	await activateBundle(profileDir, catalog.package, log);
	await verifyInstalledVersion(profileDir, catalog.version, catalog.package);
	log("母插件已安装：" + catalog.package + "@" + catalog.version);

	const pluginFailures = await installSelectedPlugins(cli, catalog.version, cacheDir);
	if (pluginFailures.length) log("以下子插件未安装成功：" + pluginFailures.join("；"));

	if (extensionArtifact) await installExtension(extensionArtifact, catalog.extension?.version ?? null, cacheDir);

	const configFile = join(home, "lab-agent", "updater.json");
	const existing = readUpdaterConfig(home);
	const nextConfig = {
		...existing,
		channel,
		...(catalogLocation ? { catalog: catalogLocation } : {}),
		...(publicKeyFile ? { publicKeyFile } : {}),
		extensionDir
	};
	if (channel === "preview" && catalog.baseRc) nextConfig.baseRcVersion = catalog.baseRc;
	else delete nextConfig.baseRcVersion;
	await writeJsonAtomic(configFile, nextConfig);
	log("已写入更新配置：" + configFile);
	log("下一步：启动 DSH，确认母插件已启用；浏览器扩展请在 edge://extensions 或 chrome://extensions 中“加载已解压的扩展程序”选择 " + extensionDir + "，然后重启浏览器。");
}

function resolveCli() {
	const configured = arg("--cli");
	if (configured) {
		const path = resolve(configured);
		if (!existsSync(path)) throw new Error("--cli 指定的路径不存在：" + path);
		if (/\.(cmd|bat)$/i.test(path)) return { kind: "cmd", command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c"], target: path };
		if (/\.(js|mjs|cjs)$/i.test(path)) return { kind: "node", command: process.execPath, args: [path] };
		return { kind: "exe", command: path, args: [] };
	}
	const detected = resolveDshCli({ env: process.env });
	if (detected) detected.electronRunAsNode = false;
	return detected;
}

async function ensureProfile(profileDir, profile) {
	await mkdir(profileDir, { recursive: true });
	const manifestFile = join(profileDir, "package.json");
	if (!existsSync(manifestFile)) {
		await writeJsonAtomic(manifestFile, {
			name: "dsh-profile-" + profile,
			private: true,
			dependencies: {},
			dsh: { profile: { bundles: ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"] } }
		}, { mode: 0o644 });
	}
	if (!existsSync(join(profileDir, "cordis.yml"))) await writeFile(join(profileDir, "cordis.yml"), "[]\n");
	if (!existsSync(join(profileDir, "pnpm-workspace.yaml"))) await writeFile(join(profileDir, "pnpm-workspace.yaml"), "packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n");
}

async function stopRunningHost(stopPid) {
	const active = await readJson(join(home, "lab-agent", "updates", "active.json"), null);
	const pid = stopPid ? Number(stopPid) : active?.pid;
	if (!pid || !alive(pid)) return;
	if (!stopPid) throw new Error("检测到 DSH 正在运行（PID " + pid + "）。请先退出 DSH，或加 --stop-pid " + pid);
	log("停止宿主 PID " + pid);
	if (process.platform === "win32") await new Promise(done => spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "taskkill /PID " + Number(pid) + " /T /F"], { stdio: "ignore", windowsHide: true }).once("close", done));
	else { try { process.kill(pid, "SIGTERM"); } catch {} }
	const deadline = Date.now() + 8000;
	while (Date.now() < deadline && alive(pid)) await new Promise(done => setTimeout(done, 250));
	if (alive(pid)) throw new Error("无法停止宿主 PID " + pid);
}

function alive(pid) {
	try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; }
}

async function resolveExtensionArtifact(catalog) {
	const local = arg("--extension-zip");
	if (local) {
		const path = resolve(local);
		if (!existsSync(path)) throw new Error("--extension-zip 不存在：" + path);
		const information = await stat(path);
		const sha256 = arg("--extension-sha256") ?? await hashFile(path);
		return { id: "extension-local", url: path, size: information.size, sha256 };
	}
	if (flag("--no-extension")) return null;
	const artifact = catalog.extension?.artifacts?.[0];
	if (!artifact) {
		log("更新目录没有浏览器扩展产物，跳过扩展安装。");
		return null;
	}
	return artifact;
}

async function installExtension(artifact, version, cacheDir) {
	const target = resolve(extensionDir);
	assertExtensionTarget(target);
	const zipPath = join(cacheDir, safeName(artifact.url, "extension.zip"));
	await downloadArtifact(artifact, zipPath, { log });
	const staging = join(cacheDir, "extension-staging");
	await rm(staging, { recursive: true, force: true });
	await mkdir(staging, { recursive: true });
	await extractZipTo(await readFile(zipPath), staging);
	const source = extensionRoot(staging);
	const manifest = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));
	if (version && manifest.version !== version) throw new Error("扩展包版本不匹配：" + manifest.version + "，期望 " + version);
	await writeJsonAtomic(join(source, "extension.json"), { schema: 1, ...describeExtension(manifest), version: version ?? manifest.version, installedAt: new Date().toISOString(), source: artifact.url });
	const backup = target + ".backup-" + Date.now();
	const existed = existsSync(target);
	await mkdir(resolve(target, ".."), { recursive: true });
	if (existed) await rename(target, backup);
	try {
		await rename(source, target);
	} catch (error) {
		if (existed) await cp(backup, target, { recursive: true, force: true });
		throw error;
	}
	await rm(staging, { recursive: true, force: true });
	if (existed) await rm(backup, { recursive: true, force: true }).catch(error => log("旧扩展备份清理失败：" + error.message));
	log("浏览器扩展已安装：" + target);
}

function selectedPluginIds() {
	if (flag("--all-plugins")) return "all";
	const value = arg("--plugins");
	if (value === undefined) return null;
	const ids = [...new Set(value.split(",").map(id => id.trim()).filter(Boolean))];
	if (!ids.length) throw new Error("--plugins 不能为空；如需安装全部请使用 --all-plugins");
	return ids;
}

async function readSubpluginCatalog(motherVersion) {
	const configured = arg("--subplugin-catalog") ?? process.env.IBM_LAB_SUBPLUGIN_CATALOG;
	const locations = configured ? [configured] : [
		join(home, "lab-agent", "subplugins.catalog.json"),
		"https://git.ustc.edu.cn/qbdeng2025/ibm-lab-tokenworks-plugins/-/raw/main/catalogs/latest.json",
		"https://raw.githubusercontent.com/cyx1874cyx/ibm-lab-tokenworks-plugins/main/catalogs/latest.json",
		...(motherVersion ? [
			"https://git.ustc.edu.cn/qbdeng2025/ibm-lab-tokenworks-plugins/-/raw/main/catalogs/" + motherVersion + ".json",
			"https://raw.githubusercontent.com/cyx1874cyx/ibm-lab-tokenworks-plugins/main/catalogs/" + motherVersion + ".json"
		] : [])
	];
	const failures = [];
	for (const location of locations) {
		try {
			return await loadSubpluginCatalog(location);
		} catch (error) {
			failures.push(location + "（" + messageOf(error) + "）");
		}
	}
	throw new Error("无法读取子插件目录：" + failures.join("；"));
}

async function loadSubpluginCatalog(location) {
	if (!/^https:\/\//i.test(location) && /^https?:\/\//i.test(location)) throw new Error("只支持 HTTPS 目录地址");
	const remote = /^https:\/\//i.test(location);
	let body;
	if (remote) {
		const response = await fetch(location, { cache: "no-store", signal: AbortSignal.timeout(8000) });
		if (!response.ok) throw new Error("HTTP " + response.status);
		body = await response.text();
	} else {
		body = await readFile(location, "utf8");
	}
	const catalog = JSON.parse(body.replace(/^\uFEFF/, ""));
	if (catalog.schema !== 1 || !catalog.plugins || Array.isArray(catalog.plugins) || typeof catalog.plugins !== "object") throw new Error("无效的子插件目录");
	for (const entry of Object.values(catalog.plugins)) {
		if (!semver.valid(entry.version) || typeof entry.package !== "string" || !Array.isArray(entry.sources) || !entry.sources.length) throw new Error("无效的子插件版本或下载源");
		if (entry.mother !== undefined) {
			if (!entry.mother || typeof entry.mother !== "object") throw new Error("无效的子插件母包兼容范围");
			for (const key of ["min", "max"]) {
				if (entry.mother[key] !== undefined && !semver.valid(entry.mother[key])) throw new Error("无效的子插件母包兼容版本：" + key);
			}
		}
		entry.sources = entry.sources.map(source => {
			const url = typeof source === "string" ? source : source.url;
			if (typeof url !== "string" || !url.trim()) throw new Error("子插件下载地址为空");
			if (/^http:\/\//i.test(url)) throw new Error("子插件下载地址需要 HTTPS");
			const target = remote ? new URL(url, location).href : /^https?:\/\//i.test(url) ? url : resolve(dirname(location), url);
			if (remote && !/^https:\/\//i.test(target)) throw new Error("远程目录需要 HTTPS 下载地址");
			return { ...(typeof source === "object" ? source : {}), url: target };
		});
	}
	return catalog;
}

function isSubpluginCompatible(entry, motherVersion) {
	const range = entry?.mother;
	if (!range || typeof range !== "object") return true;
	const current = semver.valid(motherVersion);
	if (!current) return true;
	if (range.min && semver.valid(range.min) && semver.lt(current, range.min)) return false;
	if (range.max && semver.valid(range.max) && semver.gt(current, range.max)) return false;
	return true;
}

async function installSelectedPlugins(cli, motherVersion, cacheDir) {
	const selection = selectedPluginIds();
	if (!selection) return [];
	let catalog;
	try {
		catalog = await readSubpluginCatalog(motherVersion);
	} catch (error) {
		log("读取子插件目录失败：" + messageOf(error));
		return ["子插件目录不可用"];
	}
	const ids = selection === "all" ? Object.keys(catalog.plugins) : selection;
	const failures = [];
	for (const id of ids) {
		const plugin = catalog.plugins[id];
		if (!plugin) {
			failures.push(id + "：目录中没有该插件");
			continue;
		}
		if (!isSubpluginCompatible(plugin, motherVersion)) {
			const msg = "与当前母插件版本 " + motherVersion + " 不兼容";
			log("跳过子插件 " + id + "：" + msg);
			if (selection !== "all") failures.push(id + "：" + msg);
			continue;
		}
		try {
			await installPlugin(cli, id, plugin, cacheDir);
		} catch (error) {
			log("子插件安装失败 " + id + "：" + messageOf(error));
			failures.push(id + "：" + messageOf(error));
		}
	}
	return failures;
}

async function installPlugin(cli, id, plugin, cacheDir) {
	const installedFile = join(profileDir, "node_modules", ...plugin.package.split("/"), "package.json");
	if (existsSync(installedFile)) {
		const installed = JSON.parse(await readFile(installedFile, "utf8"));
		if (semver.valid(installed.version) && semver.gte(installed.version, plugin.version)) {
			log("子插件已是最新：" + plugin.package + "@" + installed.version);
			return;
		}
	}
	const folder = join(cacheDir, "plugins", id.replace(/[^A-Za-z0-9._-]/g, "_"));
	const artifact = plugin.sources[0];
	const tarball = join(folder, safeName(artifact.url, plugin.package.replace("/", "-") + "-" + plugin.version + ".tgz"));
	await downloadArtifact({ ...artifact, sha256: artifact.sha256 ?? plugin.sha256, size: artifact.size ?? plugin.size }, tarball, { log });
	const staging = join(folder, "staging");
	await rm(staging, { recursive: true, force: true });
	await extractPackageArchive(await readFile(tarball), staging);
	const manifest = await readPackageManifest(staging);
	if (manifest.name !== plugin.package || manifest.version !== plugin.version) throw new Error("安装包内容与目录版本不一致：" + manifest.name + "@" + manifest.version);
	await installMotherPackage({ cli, profile, profileDir, tarball, log });
	await activateBundle(profileDir, plugin.package, log);
	await verifyInstalledVersion(profileDir, plugin.version, plugin.package);
	log("子插件已安装：" + plugin.package + "@" + plugin.version);
}

function messageOf(error) {
	return error?.message ?? String(error);
}

function safeName(url, fallback) {
	try {
		const name = basename(decodeURIComponent(new URL(url).pathname));
		return name || fallback;
	} catch {
		return basename(String(url)) || fallback;
	}
}