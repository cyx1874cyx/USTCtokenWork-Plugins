/**
 * 浏览器捕获的 Native Messaging 桥：写入 host manifest/wrapper，并注册到
 * 当前用户的 Chrome / Edge（32/64 位视图）。桥接脚本随插件分发，运行时只
 * 生成指向本机 Node 运行时的启动器；不依赖系统 Python。
 *
 * 只在用户明确点击「启用浏览器捕获」时调用 installCaptureBridge()；
 * 状态查询只读，失败不抛出（界面据此决定是否引导安装）。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";

export const HOST_NAME = "com.ibm.lab.capture";
export const DEFAULT_EXTENSION_ID = "jgmbofdnfjolmoipffalikkhmofnibaf";

const BROWSERS = [
	["Chrome", "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts"],
	["Edge", "HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts"]
];
const REGISTRY_VIEWS = ["32", "64"];

export function validExtensionId(value) {
	return typeof value === "string" && /^[a-p]{32}$/.test(value);
}

export function extensionId(env = process.env) {
	const configured = String(env.IBM_LAB_EXTENSION_ID ?? "").trim().toLowerCase();
	return validExtensionId(configured) ? configured : DEFAULT_EXTENSION_ID;
}

/**
 * Native Host 需要一个真正的 Node 可执行文件。宿主以 Electron Node 模式
 * 启动时 env 里带 DSH_DESKTOP_NODE_EXECUTABLE，优先使用它；否则退回当前进程。
 */
export function resolveNodeExecutable(env = process.env, exists = existsSync) {
	const candidates = [env.DSH_DESKTOP_NODE_EXECUTABLE, process.execPath];
	for (const candidate of candidates) {
		const value = String(candidate ?? "").trim();
		if (value && exists(value)) return value;
	}
	return undefined;
}

export function bridgeLayout(home) {
	const dir = join(home, "lab-agent", "capture-bridge");
	return {
		dir,
		manifest: join(dir, HOST_NAME + ".json"),
		wrapper: join(dir, "bridge.cmd"),
		launcher: join(dir, "bridge.ps1"),
		// 插件 loopback 服务的 origin 与主动捕获口令；由插件启动时写入。
		state: join(dir, "loopback.json")
	};
}

// 安装目录里的 exe 名含中文，cmd 按 GBK 解析 UTF-8 批处理会认不出路径，
// 所以 bridge.cmd 只保留 ASCII，真正的启动命令交给 UTF-8 BOM 的 .ps1。
export function renderWrapper() {
	return [
		"@echo off",
		"rem iBM Lab capture - Native Messaging host wrapper (generated; delete to rebuild).",
		"powershell -NoProfile -ExecutionPolicy Bypass -File \"%~dp0bridge.ps1\"",
		"exit /b %errorlevel%",
		""
	].join("\r\n");
}

function psQuote(value) {
	return `'${String(value).replace(/'/g, "''")}'`;
}

export function renderLauncher(nodeExe, hostScript, statePath) {
	return [
		"\uFEFF$env:ELECTRON_RUN_AS_NODE = '1'",
		`$env:IBM_LAB_CAPTURE_STATE = ${psQuote(resolve(statePath))}`,
		`& ${psQuote(resolve(nodeExe))} ${psQuote(resolve(hostScript))}`,
		"exit $LASTEXITCODE",
		""
	].join("\r\n");
}

export function renderManifest(wrapperPath, id) {
	return JSON.stringify({
		name: HOST_NAME,
		description: "iBM Lab 文献下载桥：将已布防的浏览器下载归档到课题",
		path: wrapperPath,
		type: "stdio",
		allowed_origins: [`chrome-extension://${id}/`]
	}, null, 2) + "\n";
}

function defaultRun(args) {
	return new TextDecoder("gbk").decode(execFileSync("reg", args, {
		encoding: "buffer", windowsHide: true, timeout: 5000
	}));
}

function queryRegistered(run, key, view) {
	try {
		const output = run(["query", key, "/ve", `/reg:${view}`]);
		const match = String(output).match(/REG_SZ\s+(.+)$/m);
		return match ? match[1].trim() : "";
	} catch {
		return "";
	}
}

function samePath(left, right) {
	return Boolean(left && right) && resolve(left).toLowerCase() === resolve(right).toLowerCase();
}

/**
 * 只读状态。ready 表示 manifest/wrapper/注册表都指向当前安装路径。
 */
export function captureBridgeStatus({
	home,
	hostScript,
	env = process.env,
	platform = process.platform,
	exists = existsSync,
	run = defaultRun
}) {
	const layout = bridgeLayout(home);
	const id = extensionId(env);
	const browsers = {};
	let reason = "";
	if (platform !== "win32") reason = "unsupported-platform";
	const nodeExe = reason ? undefined : resolveNodeExecutable(env, exists);
	if (!reason && !nodeExe) reason = "node-missing";
	if (!reason && !exists(hostScript)) reason = "host-missing";
	let manifest;
	if (!reason) {
		try {
			manifest = JSON.parse(readFileSync(layout.manifest, "utf8"));
		} catch {
			reason = exists(layout.manifest) ? "manifest-invalid" : "manifest-missing";
		}
	}
	if (!reason && (!manifest || manifest.name !== HOST_NAME || !samePath(manifest.path, layout.wrapper)
		|| !Array.isArray(manifest.allowed_origins) || !manifest.allowed_origins.includes(`chrome-extension://${id}/`))) {
		reason = "manifest-invalid";
	}
	if (!reason && !exists(layout.wrapper)) reason = "wrapper-missing";
	if (!reason) {
		let launcher;
		try { launcher = readFileSync(layout.launcher, "utf8"); } catch { launcher = null; }
		if (launcher === null) reason = "launcher-missing";
		else if (launcher !== renderLauncher(nodeExe, hostScript, layout.state)) reason = "launcher-stale";
	}
	if (!reason) {
		for (const [browser, key] of BROWSERS) {
			const subkey = `${key}\\${HOST_NAME}`;
			browsers[browser] = REGISTRY_VIEWS.every((view) => samePath(queryRegistered(run, subkey, view), layout.manifest));
		}
		if (!Object.values(browsers).some(Boolean)) reason = "registry-missing";
	}
	return {
		ok: !reason,
		ready: !reason,
		reason: reason || undefined,
		extensionId: id,
		nodeExe,
		hostScript,
		manifestPath: layout.manifest,
		wrapperPath: layout.wrapper,
		browsers: reason ? {} : browsers
	};
}

/**
 * 幂等安装：内容不变就不重写文件；注册表每次写入（成本低且能修复被清理的键）。
 * 任一注册表写入失败时抛出，界面据此展示原因。
 */
export function installCaptureBridge({
	home,
	hostScript,
	env = process.env,
	platform = process.platform,
	exists = existsSync,
	run = defaultRun,
	write = writeFileSync,
	mkdir = mkdirSync,
	read = readFileSync
}) {
	if (platform !== "win32") throw new Error("浏览器捕获桥接仅支持 Windows");
	const layout = bridgeLayout(home);
	const id = extensionId(env);
	const nodeExe = resolveNodeExecutable(env, exists);
	if (!nodeExe) throw new Error("未找到 Node 运行时，无法注册浏览器捕获桥接");
	if (!exists(hostScript)) throw new Error("浏览器捕获桥接脚本缺失，请重新安装 iBM Lab 文献插件");
	const wrapper = renderWrapper();
	const launcher = renderLauncher(nodeExe, hostScript, layout.state);
	const manifest = renderManifest(layout.wrapper, id);
	mkdir(dirname(layout.manifest), { recursive: true });
	const unchanged = (path, content) => {
		try { return read(path, "utf8") === content; } catch { return false; }
	};
	if (!unchanged(layout.wrapper, wrapper)) write(layout.wrapper, wrapper, "utf8");
	if (!unchanged(layout.launcher, launcher)) write(layout.launcher, launcher, "utf8");
	if (!unchanged(layout.manifest, manifest)) write(layout.manifest, manifest, "utf8");
	for (const [, key] of BROWSERS) {
		const subkey = `${key}\\${HOST_NAME}`;
		for (const view of REGISTRY_VIEWS) {
			run(["add", subkey, "/ve", "/t", "REG_SZ", "/d", layout.manifest, "/f", `/reg:${view}`]);
		}
	}
	return captureBridgeStatus({ home, hostScript, env, platform, exists, run });
}