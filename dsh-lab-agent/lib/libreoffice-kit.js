/**
 * 解析 DSH 自带的 LibreOffice kit CLI。
 *
 * DSH 安装包内置 `@deepseek-ai/libreoffice-kit`（Windows 附带原生
 * `libreoffice-kit-win32-x64`），Office 预览与 render-deck 共用这里的发现逻辑：
 * 先看显式环境变量，再试着 import 包，最后探 DSH 注入、桌面应用资源目录与插件树里的
 * node_modules。每个候选都要跑 `capabilities --json` 证伪，跑不通就当没有。
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { findHarnessNodeModules, harnessPackagePath } from "../src/harness-root.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT_PACKAGE = "@deepseek-ai/libreoffice-kit";

function probeKit(cliPath, args, { timeoutMs = 120000 } = {}) {
	return new Promise((resolve) => {
		let child;
		try {
			child = spawn(process.execPath, [cliPath, ...args], {
				stdio: ["ignore", "pipe", "pipe"],
				windowsHide: true,
				env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }
			});
		} catch (error) {
			resolve({ code: -1, stdout: "", stderr: error.message });
			return;
		}
		let stdout = "";
		let stderr = "";
		let settled = false;
		const finish = (value) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			resolve(value);
		};
		const timer = setTimeout(() => {
			try {
				child.kill("SIGKILL");
			} catch {
				/* 已退出 */
			}
			finish({ code: -1, stdout, stderr: `${stderr}\n[超时 ${timeoutMs} ms，已终止]` });
		}, timeoutMs);
		child.stdout?.on("data", (chunk) => { stdout += chunk; });
		child.stderr?.on("data", (chunk) => { stderr += chunk; });
		child.on("error", (error) => finish({ code: -1, stdout: "", stderr: `${stderr}\n${error.message}` }));
		child.on("close", (code) => finish({ code, stdout, stderr }));
	});
}

/** 桌面应用资源目录里的 DSH kit（Electron：win/linux 在 exe 同级 resources，macOS 用 resourcesPath）。 */
function desktopKitRoots() {
	const roots = [];
	const resources = typeof process.resourcesPath === "string" && process.resourcesPath !== "" ? process.resourcesPath : null;
	if (resources) {
		roots.push(
			join(resources, "app.asar.unpacked", "dsh", "node_modules"),
			join(resources, "app.asar.unpacked", "node_modules"),
			join(resources, "app", "node_modules")
		);
	}
	const exeDir = dirname(process.execPath || "");
	if (exeDir) {
		const siblingResources = join(exeDir, "resources");
		roots.push(
			join(siblingResources, "app.asar.unpacked", "dsh", "node_modules"),
			join(siblingResources, "app.asar.unpacked", "node_modules"),
			join(siblingResources, "app", "node_modules"),
			join(exeDir, "..", "Resources", "app.asar.unpacked", "dsh", "node_modules"),
			join(exeDir, "..", "Resources", "node_modules")
		);
	}
	return roots;
}

function kitFromNodeModulesRoot(root) {
	if (typeof root !== "string" || root === "") return null;
	const packageRoot = harnessPackagePath(root, KIT_PACKAGE);
	return packageRoot ? join(packageRoot, "lib", "cli.js") : null;
}

/**
 * Electron 能从 app.asar 读 JS，但无法 spawn 打包在其中的原生引擎。
 * 命中 asar 内路径时优先改用解包目录里的同路径候选。
 */
function unpackedAsarPath(path) {
	return path.replace(/([\\/])app\.asar(?=[\\/]|$)/, "$1app.asar.unpacked");
}

async function importKitRuntime() {
	const kit = await import(KIT_PACKAGE);
	return await kit.discoverRuntime();
}

export async function resolveOfficeKit({ env = process.env, probe = true, importKit = importKitRuntime } = {}) {
	// 允许显式关闭：环境变量给 `off` 与 render-deck 的 `--no-kit` 同一语义。
	if (String(env.IBM_LAB_AGENT_OFFICE_KIT ?? "").trim().toLowerCase() === "off") {
		return { cliPath: null, source: "disabled", backend: undefined };
	}
	const candidates = [];
	const seen = new Set();
	const addCandidate = (cliPath, source) => {
		if (typeof cliPath !== "string" || cliPath === "") return;
		const unpacked = unpackedAsarPath(cliPath);
		const resolvedPath = unpacked !== cliPath && existsSync(unpacked) ? unpacked : cliPath;
		if (seen.has(resolvedPath)) return;
		seen.add(resolvedPath);
		candidates.push({ cliPath: resolvedPath, source });
	};

	if (typeof env.IBM_LAB_AGENT_OFFICE_KIT === "string" && env.IBM_LAB_AGENT_OFFICE_KIT !== "") {
		addCandidate(env.IBM_LAB_AGENT_OFFICE_KIT, "env");
	}
	try {
		const runtime = await importKit();
		if (typeof runtime?.cliPath === "string") addCandidate(runtime.cliPath, "module");
	} catch {
		/* 解析不到就继续探路径 */
	}
	const roots = [
		env.DSH_HARNESS_NODE_MODULES,
		findHarnessNodeModules(env),
		...desktopKitRoots(),
		join(HERE, "..", "node_modules"),
		join(HERE, "..", "..", "node_modules"),
		join(HERE, "..", "..", "..", "node_modules")
	];
	for (const root of roots) {
		const cliPath = kitFromNodeModulesRoot(root);
		if (cliPath) addCandidate(cliPath, "path");
		else if (typeof root === "string" && root !== "") {
			addCandidate(join(root, "@deepseek-ai", "libreoffice-kit", "lib", "cli.js"), "path");
		}
	}
	for (const candidate of candidates) {
		if (!existsSync(candidate.cliPath)) continue;
		if (!probe) return candidate;
		const result = await probeKit(candidate.cliPath, ["capabilities", "--json"]);
		if (result.code === 0 && result.stdout.includes("\"conversions\"")) {
			let runtime;
			try {
				runtime = JSON.parse(result.stdout.trim().split("\n").pop())?.runtime;
			} catch {
				runtime = undefined;
			}
			const version = typeof runtime?.version === "string" ? `libreoffice-kit ${runtime.version}` : undefined;
			return { ...candidate, backend: runtime?.backend, ...(version ? { version } : {}) };
		}
	}
	return { cliPath: null, source: "unavailable", backend: undefined };
}
