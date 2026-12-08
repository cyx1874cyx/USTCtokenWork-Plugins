#!/usr/bin/env node
/**
 * 物化 pinned mnova-mcp 0.3.1 载荷（不提交 vendor 树）。
 *
 * 用法：
 *   npm run vendor:mnova
 *   npm run vendor:mnova -- --check
 *
 * 产物：
 *   vendor/mnova-mcp/                # src + skill + mnova bridge（gitignored）
 *   vendor/mnova-mcp.lock.json       # 提交入库，记录 commit/version/文件数/内容哈希
 *
 * 为什么需要：Mnova 工具、合成 FID 与 `.qs` 桥都依赖这棵树；发布/CI 必须在构建期
 * 或部署期物化，不能把第三方源码提交进仓库。
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const USER_REPO = "cyx1874cyx/mnova-mcp";
export const PINNED_COMMIT = "553de9ae1cae1c8a363d08e795061b5a5177cb98";
export const EXPECTED_VERSION = "0.3.2";
export const VENDOR_DIR = "vendor/mnova-mcp";
export const LOCK_PATH = "vendor/mnova-mcp.lock.json";

const KEEP_PREFIXES = [
	"src/mnova_mcp/",
	"skill/nmr-analyze-simulate/",
	"mnova/",
	"pyproject.toml",
	"LICENSE",
	"README.md",
	".gitignore"
];

const TREE_URL = (sha) => `https://data.jsdelivr.com/v1/packages/gh/${USER_REPO}@${sha}?structure=flat`;
const FILE_URL = (sha, path) => `https://cdn.jsdelivr.net/gh/${USER_REPO}@${sha}${path}`;
const REQUEST_TIMEOUT_MS = 60000;

async function fetchJson(url, retries = 3) {
	let lastError;
	for (let i = 0; i < retries; i += 1) {
		try {
			const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
			if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`);
			return await response.json();
		} catch (error) {
			lastError = error;
			await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
		}
	}
	throw lastError;
}

async function fetchBuffer(url, retries = 4) {
	let lastError;
	for (let i = 0; i < retries; i += 1) {
		try {
			const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
			if (!response.ok) throw new Error(`GET ${url} -> ${response.status}`);
			const buffer = Buffer.from(await response.arrayBuffer());
			if (!buffer.length) throw new Error(`empty body: ${url}`);
			return buffer;
		} catch (error) {
			lastError = error;
			await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
		}
	}
	throw lastError;
}

function selectFiles(files) {
	return files.filter((file) => {
		const name = file.name.startsWith("/") ? file.name.slice(1) : file.name;
		return KEEP_PREFIXES.some((prefix) => name === prefix || name.startsWith(prefix.endsWith("/") ? prefix : prefix + "/"));
	});
}

function contentHash(files) {
	const hash = createHash("sha256");
	for (const file of files.map((item) => item.name.replace(/^\//, "")).sort()) hash.update(`${file}\n`);
	return hash.digest("hex");
}

async function verify(root) {
	const vendorDir = join(root, VENDOR_DIR);
	const failures = [];
	const check = async (relative, label) => {
		try {
			const text = await readFile(join(vendorDir, relative), "utf8");
			if (!text.trim()) failures.push(`${label} 为空`);
		} catch {
			failures.push(`${label} 缺失：${relative}`);
		}
	};
	await check("src/mnova_mcp/__init__.py", "mnova_mcp 包");
	await check("src/mnova_mcp/assets/bridge.qs", "bridge.qs");
	await check("skill/nmr-analyze-simulate/SKILL.md", "nmr-analyze-simulate 技能");
	try {
		const pyproject = await readFile(join(vendorDir, "pyproject.toml"), "utf8");
		const version = pyproject.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
		if (version !== EXPECTED_VERSION) failures.push(`pyproject version=${version ?? "none"}，期望 ${EXPECTED_VERSION}`);
	} catch {
		failures.push("pyproject.toml 缺失");
	}
	try {
		const license = await readFile(join(vendorDir, "LICENSE"), "utf8");
		if (!/MIT/i.test(license.slice(0, 200))) failures.push("LICENSE 不是 MIT");
	} catch {
		failures.push("LICENSE 缺失");
	}
	return failures;
}

export async function fetchMnovaMcp(root = resolve(dirname(fileURLToPath(import.meta.url)), "..")) {
	const tree = await fetchJson(TREE_URL(PINNED_COMMIT));
	const files = tree.files.filter((file) => file.type !== "directory");
	const selected = selectFiles(files);
	if (!selected.length) throw new Error("pinned tree 没有可物化文件");
	const vendorDir = join(root, VENDOR_DIR);
	await rm(vendorDir, { recursive: true, force: true });
	await mkdir(vendorDir, { recursive: true });
	for (const file of selected) {
		const rel = file.name.startsWith("/") ? file.name.slice(1) : file.name;
		const target = join(vendorDir, rel);
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, await fetchBuffer(FILE_URL(PINNED_COMMIT, file.name)));
	}
	const failures = await verify(root);
	if (failures.length) throw new Error(`mnova-mcp 载荷校验失败：${failures.join("；")}`);
	const lock = {
		schema: "ibm-lab-nmr/vendor-component-lock/v1",
		name: "mnova-mcp",
		version: EXPECTED_VERSION,
		repo: `https://github.com/${USER_REPO}.git`,
		pinnedCommit: PINNED_COMMIT,
		license: "MIT",
		skill: "skill/nmr-analyze-simulate",
		vendoredFileCount: selected.length,
		contentHash: contentHash(selected),
		fetchedAt: new Date().toISOString()
	};
	await writeFile(join(root, LOCK_PATH), JSON.stringify(lock, null, 2) + "\n", "utf8");
	return lock;
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
	const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
	const checkOnly = process.argv.includes("--check");
	try {
		if (checkOnly) {
			if (!existsSync(join(root, VENDOR_DIR))) throw new Error(`缺少 ${VENDOR_DIR}；先运行 npm run vendor:mnova`);
			const failures = await verify(root);
			if (failures.length) throw new Error(failures.join("；"));
			const lock = JSON.parse(await readFile(join(root, LOCK_PATH), "utf8"));
			if (lock.pinnedCommit !== PINNED_COMMIT) throw new Error(`lock commit ${lock.pinnedCommit} 与脚本 ${PINNED_COMMIT} 不一致`);
			console.log(`mnova-mcp ${EXPECTED_VERSION} 载荷校验通过（${lock.vendoredFileCount} files @ ${PINNED_COMMIT.slice(0, 12)}）`);
		} else {
			const lock = await fetchMnovaMcp(root);
			console.log(`mnova-mcp ${lock.version} 已物化到 ${VENDOR_DIR}（${lock.vendoredFileCount} files @ ${lock.pinnedCommit.slice(0, 12)}）`);
			console.log("下一步：在具备 numpy/scipy/matplotlib/nmrglue 与 mnova_mcp 的 Python 中运行 Mnova 工具。");
		}
	} catch (error) {
		console.error(`fetch-mnova-mcp failed: ${error.message}`);
		process.exit(1);
	}
}
