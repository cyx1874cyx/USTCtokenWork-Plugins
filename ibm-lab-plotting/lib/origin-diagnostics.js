/**
 * Origin 本机桥接诊断。
 *
 * 该模块只读取安装、Python、MCP 端口和工作目录状态，不启动 Origin、不修改
 * 用户配置、不执行上传代码。报告是纯 JSON 数据，供 E5 在启动时直接消费。
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants as fsConstants, existsSync, readdirSync } from "node:fs";
import { access, open, readFile as readFileAsync, stat, unlink } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const ORIGIN_DIAGNOSTIC_VERSION = 1;

export const ORIGIN_DIAGNOSTIC_CODES = Object.freeze({
	READY: "ready",
	UNSUPPORTED_PLATFORM: "unsupported_platform",
	ORIGIN_NOT_INSTALLED: "origin_not_installed",
	ORIGIN_VERSION_MISMATCH: "origin_version_mismatch",
	ORIGIN_COM_NOT_REGISTERED: "origin_com_not_registered",
	PYTHON_MISSING: "python_missing",
	ORIGIN_MCP_MISSING: "origin_mcp_missing",
	ORIGIN_MCP_DEPENDENCY_MISSING: "origin_mcp_dependency_missing",
	ORIGIN_MCP_MISSING_BUNDLED: "origin_mcp_missing_bundled",
	BRIDGE_NOT_RUNNING: "origin_bridge_not_running",
	BRIDGE_PORT_OCCUPIED: "origin_bridge_port_occupied",
	BRIDGE_AUTH_FAILED: "origin_bridge_auth_failed",
	BRIDGE_UNHEALTHY: "origin_bridge_unhealthy",
	WORKDIR_PERMISSION_DENIED: "workdir_permission_denied",
	PROBE_FAILED: "probe_failed"
});

const CATEGORY = Object.freeze({
	[ORIGIN_DIAGNOSTIC_CODES.READY]: "ready",
	[ORIGIN_DIAGNOSTIC_CODES.UNSUPPORTED_PLATFORM]: "platform",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_NOT_INSTALLED]: "installation",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_VERSION_MISMATCH]: "version",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_COM_NOT_REGISTERED]: "com",
	[ORIGIN_DIAGNOSTIC_CODES.PYTHON_MISSING]: "python",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING]: "mcp",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_DEPENDENCY_MISSING]: "mcp",
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING_BUNDLED]: "mcp",
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_NOT_RUNNING]: "bridge",
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_PORT_OCCUPIED]: "bridge",
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_AUTH_FAILED]: "bridge",
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_UNHEALTHY]: "bridge",
	[ORIGIN_DIAGNOSTIC_CODES.WORKDIR_PERMISSION_DENIED]: "permission",
	[ORIGIN_DIAGNOSTIC_CODES.PROBE_FAILED]: "probe"
});

const REPAIRS = Object.freeze({
	[ORIGIN_DIAGNOSTIC_CODES.UNSUPPORTED_PLATFORM]: [
		"Origin 本机桥接仅在 Windows 桌面端可用；请在受支持的桌面环境运行。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_NOT_INSTALLED]: [
		"安装 Origin 2025b（64 位）；安装完成后至少启动一次 Origin，以写入当前用户配置。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_VERSION_MISMATCH]: [
		"安装并切换到受支持的 Origin 2025b；如确需其他版本，请在诊断调用中显式设置 expectedProducts。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_COM_NOT_REGISTERED]: [
		"以管理员身份启动一次 Origin，或在 Origin 安装程序中执行修复安装，确认 COM ProgID 与 LocalServer32 注册存在。",
		"检查 32/64 位注册视图：reg query HKCR\\Origin.ApplicationSI\\CLSID /reg:32（以及 /reg:64）。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.PYTHON_MISSING]: [
		"设置 IBM_PLOT_PYTHON 指向带 origin_mcp 的 Python，或修复桌面端捆绑 Python 运行时。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING]: [
		"在目标 Python 中安装 origin-mcp 与 mcp；桌面端请修复或重装捆绑运行时，不要依赖系统 Python 碰巧存在。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_DEPENDENCY_MISSING]: [
		"重新安装 origin-mcp 的运行依赖（mcp、pandas、numpy、Pillow），或修复桌面端捆绑运行时。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING_BUNDLED]: [
		"桌面端捆绑 Python 缺少 origin_mcp：修复或重装捆绑运行时；若宿主允许，也可通过 IBM_PLOT_PYTHON 指定已安装 origin_mcp 的解释器。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_NOT_RUNNING]: [
		"启动 Origin，然后在 Origin 中运行 Origin MCP Bridge Start App；状态文件应显示 running=true。",
		"再用 plot 状态探测确认 127.0.0.1:47631 可连接。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_PORT_OCCUPIED]: [
		"用 netstat -ano | findstr :47631 找到占用进程；停止冲突进程，或通过 ORIGIN_MCP_BRIDGE_PORT 换端口并同步重启桥接。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_AUTH_FAILED]: [
		"关闭并重新启动 Origin MCP Bridge，使 %TEMP%\\origin-mcp\\bridge.json 重新生成；确保 MCP 与 Origin 使用同一用户和临时目录。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.BRIDGE_UNHEALTHY]: [
		"重启 Origin MCP Bridge；关闭 Origin 模态对话框，检查状态文件与 Origin 进程后重试。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.WORKDIR_PERMISSION_DENIED]: [
		"改用课题工作区内可写目录，或授予当前用户读写权限；不要把工作目录设在 Program Files 等受保护位置。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.PROBE_FAILED]: [
		"检查系统命令、注册表访问权限与路径后重试；报告中的未知字段不能被当作可用。"
	],
	[ORIGIN_DIAGNOSTIC_CODES.READY]: []
});

/** 返回某个诊断码的可执行修复建议。未知码返回空数组。 */
export function repairForOriginIssue(code) {
	return [...(REPAIRS[code] ?? [])];
}

const REQUIRED_PYTHON_MODULES = Object.freeze(["origin_mcp", "mcp", "pandas", "numpy", "PIL", "openpyxl", "pydantic"]);

const PYTHON_PROBE_SOURCE = `
import importlib.metadata as metadata
import importlib.util as util
import json
import sys

names = ["origin_mcp", "mcp", "pandas", "numpy", "PIL", "openpyxl", "pydantic", "originpro"]
distributions = ["origin-mcp", "mcp", "pandas", "numpy", "pillow", "openpyxl", "pydantic", "originpro"]
modules = {}
versions = {}
for name in names:
    try:
        modules[name] = util.find_spec(name) is not None
    except Exception:
        modules[name] = False
for name in distributions:
    try:
        versions[name] = metadata.version(name)
    except Exception:
        versions[name] = None
print(json.dumps({
    "exe": sys.executable,
    "prefix": sys.prefix,
    "version": sys.version.split()[0],
    "modules": modules,
    "versions": versions,
}, ensure_ascii=False))
`;

function runFile(command, args, options = {}) {
	return new Promise((resolve) => {
		execFile(
			command,
			args,
			{
				cwd: options.cwd,
				env: options.env ?? process.env,
				encoding: "utf8",
				maxBuffer: 8 * 1024 * 1024,
				timeout: options.timeoutMs ?? 10_000,
				windowsHide: true
			},
			(error, stdout = "", stderr = "") => {
				resolve({
					ok: !error,
					code: error?.code ?? 0,
					stdout: String(stdout),
					stderr: String(stderr),
					error: error ? String(error.message ?? error) : null
				});
			}
		);
	});
}

function text(value) {
	return typeof value === "string" ? value : "";
}

function samePath(left, right) {
	if (!left || !right) return false;
	return left.replaceAll("/", "\\").toLowerCase() === right.replaceAll("/", "\\").toLowerCase();
}

function parseRegString(output) {
	const match = text(output).match(/REG_SZ\s+(.+?)\s*$/m);
	return match ? match[1].trim().replace(/^"|"$/g, "") : null;
}

function parseClsid(output) {
	const match = text(output).match(/\{[0-9a-f-]{36}\}/i);
	return match ? match[0] : null;
}

function normalizePort(value, fallback = 47_631) {
	const port = Number(value);
	return Number.isInteger(port) && port >= 1 && port <= 65_535 ? port : fallback;
}

function isLoopbackHost(host) {
	const normalized = String(host ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "");
	return normalized === "127.0.0.1" || normalized === "localhost" || normalized === "::1";
}

function executableCandidates(directory) {
	return ["Origin64.exe", "Origin.exe"].map((name) => join(directory, name));
}

function findExecutable(directory, exists = existsSync) {
	if (!directory) return null;
	return executableCandidates(directory).find((candidate) => exists(candidate)) ?? null;
}

function productFromPath(path) {
	const match = text(path).match(/Origin[ _-]?(20\d{2}[a-z]?)/i);
	return match ? match[1].toLowerCase() : null;
}

async function readWindowsFileVersion(executable, run) {
	if (!executable) return null;
	const escaped = executable.replaceAll("'", "''");
	const result = await run(
		"powershell.exe",
		["-NoProfile", "-NonInteractive", "-Command", `(Get-Item -LiteralPath '${escaped}' -ErrorAction Stop).VersionInfo.FileVersion`],
		{ timeoutMs: 5_000 }
	);
	if (!result.ok) return null;
	return text(result.stdout).trim().split(/\r?\n/).at(-1)?.trim() || null;
}

async function probeComRegistration(run) {
	let clsid = null;
	let view = null;
	for (const bitness of ["32", "64"]) {
		const result = await run("reg.exe", ["query", "HKCR\\Origin.ApplicationSI\\CLSID", "/ve", `/reg:${bitness}`], { timeoutMs: 5_000 });
		const found = parseClsid(result.stdout);
		if (found) {
			clsid = found;
			view = bitness;
			break;
		}
	}
	if (!clsid) return { registered: false, clsid: null, server: null, view: null, reason: "ProgID Origin.ApplicationSI 未注册" };

	let server = null;
	let serverView = null;
	let serverKey = null;
	for (const bitness of ["32", "64"]) {
		for (const key of ["LocalServer32", "InprocServer32"]) {
			const result = await run("reg.exe", ["query", `HKCR\\CLSID\\${clsid}\\${key}`, "/ve", `/reg:${bitness}`], { timeoutMs: 5_000 });
			const value = parseRegString(result.stdout);
			if (value) {
				server = value;
				serverView = bitness;
				serverKey = key;
				break;
			}
		}
		if (server) break;
	}
	if (!server) {
		return { registered: false, clsid, server: null, view, reason: "CLSID 已映射但没有 LocalServer32/InprocServer32" };
	}
	return { registered: true, clsid, server, view: serverView, registryView: serverView, serverKey };
}

/**
 * 探测 Origin 安装、可执行文件、版本与 COM 注册。只读，不启动 Origin。
 * run、exists、readdir 可注入以便测试。
 */
export async function probeOriginInstallation(options = {}) {
	const platform = options.platform ?? process.platform;
	const env = options.env ?? process.env;
	const exists = options.exists ?? existsSync;
	const readdir = options.readdir ?? readdirSync;
	const run = options.run ?? runFile;
	const result = {
		supportedPlatform: platform === "win32",
		platform,
		installed: false,
		installPath: null,
		executable: null,
		product: null,
		version: null,
		fileVersion: null,
		registryVersion: null,
		comRegistered: null,
		com: null,
		running: null,
		processes: []
	};
	if (platform !== "win32") return result;

	const installDirectories = [];
	const addDirectory = (directory) => {
		if (!directory) return;
		const normalized = String(directory).replace(/[\\/]+$/, "");
		if (!installDirectories.some((item) => samePath(item, normalized))) installDirectories.push(normalized);
	};

	if (env.ORIGIN_HOME) addDirectory(env.ORIGIN_HOME);
	for (const root of [env.ProgramFiles, env.ProgramW6432, env["ProgramFiles(x86)"]]) {
		if (!root) continue;
		const originRoot = join(root, "OriginLab");
		try {
			for (const entry of readdir(originRoot, { withFileTypes: true })) {
				if (entry.isDirectory() && /^Origin/i.test(entry.name)) addDirectory(join(originRoot, entry.name));
			}
		} catch {
			// Missing Program Files/OriginLab is normal.
		}
	}

	const registryEntries = [];
	const keys = await run("reg.exe", ["query", "HKCU\\SOFTWARE\\OriginLab"], { timeoutMs: 5_000 });
	for (const match of text(keys.stdout).matchAll(/Origin\s+([\d.]+[a-z]?)\s*$/gim)) {
		const versionKey = match[1];
		const value = await run(
			"reg.exe",
			["query", `HKCU\\SOFTWARE\\OriginLab\\Origin ${versionKey}\\International`, "/v", "Executable Path"],
			{ timeoutMs: 5_000 }
		);
		const path = parseRegString(value.stdout);
		if (path) registryEntries.push({ versionKey, path: path.replace(/[\\/]+$/, "") });
	}
	const registryEntry = registryEntries.find((entry) => findExecutable(entry.path, exists)) ?? registryEntries.at(-1) ?? null;
	const registryInstallPath = registryEntry?.path ?? null;
	if (registryEntry) result.registryVersion = registryEntry.versionKey;
	if (registryInstallPath) addDirectory(registryInstallPath);

	const com = await probeComRegistration(run);
	result.com = com;
	result.comRegistered = com.registered;
	const comDirectory = com.server ? dirname(com.server.replace(/^"|"$/g, "")) : null;
	if (comDirectory) addDirectory(comDirectory);

	result.executable = findExecutable(registryInstallPath, exists);
	if (!result.executable) {
		for (const directory of installDirectories) {
			const executable = findExecutable(directory, exists);
			if (executable) {
				result.executable = executable;
				break;
			}
		}
	}
	if (!result.executable && com.server) {
		const raw = com.server.replace(/^"|"$/g, "").split(/\s+/)[0];
		if (exists(raw)) result.executable = raw;
	}
	result.installPath = result.executable ? dirname(result.executable) : registryInstallPath;
	result.installed = Boolean(result.executable || (result.installPath && exists(result.installPath)) || com.registered);
	result.product = productFromPath(result.installPath) ?? productFromPath(result.executable);
	result.version = result.registryVersion;
	if (result.executable && options.resolveFileVersion !== false) {
		result.fileVersion = await readWindowsFileVersion(result.executable, run);
	}

	const tasks = await run("tasklist.exe", ["/FI", "IMAGENAME eq Origin64.exe", "/FO", "CSV", "/NH"], { timeoutMs: 5_000 });
	if (tasks.ok) {
		for (const line of text(tasks.stdout).split(/\r?\n/)) {
			if (!/Origin64\.exe/i.test(line)) continue;
			const columns = line.split('","').map((cell) => cell.replace(/^"|"$/g, ""));
			result.processes.push({ image: columns[0] ?? "Origin64.exe", pid: Number(columns[1]) || null });
		}
		result.running = result.processes.length > 0;
	}
	return result;
}

function defaultPythonCandidates(env) {
	const candidates = [];
	const add = (path, source) => {
		if (path) candidates.push({ path, source });
	};
	add(env.IBM_PLOT_PYTHON, "env:IBM_PLOT_PYTHON");
	add(env.ORIGIN_MCP_PYTHON, "env:ORIGIN_MCP_PYTHON");
	add(env.IBM_LAB_AGENT_BUNDLED_PYTHON, "env:IBM_LAB_AGENT_BUNDLED_PYTHON");
	if (env.APPDATA) {
		add(join(env.APPDATA, "tokenworks-desktop-harness", "lab-agent", ".venv", "Scripts", "python.exe"), "harness-venv");
		add(join(env.APPDATA, "tokenworks-desktop-harness", "dsh-runtimes", "dsh-primary-runtime", "dependencies", "python", "python.exe"), "harness-runtime");
	}
	if (env.LOCALAPPDATA) {
		add(join(env.LOCALAPPDATA, "Programs", "tokenworks-desktop", "resources", "runtime", "primary-runtime", "dependencies", "python", "python.exe"), "desktop-bundled-python");
		for (const version of ["Python313", "Python312", "Python311"]) {
			add(join(env.LOCALAPPDATA, "Programs", "Python", version, "python.exe"), `system-${version.toLowerCase()}`);
		}
	}
	return candidates;
}

function summarizePythonCandidate(path, source, probe, error = null) {
	const modules = probe?.modules ?? {};
	const versions = probe?.versions ?? {};
	const missing = REQUIRED_PYTHON_MODULES.filter((name) => modules[name] !== true);
	return {
		path,
		source,
		available: Boolean(probe),
		version: probe?.version ?? null,
		originMcp: modules.origin_mcp === true,
		originMcpVersion: versions["origin-mcp"] ?? null,
		modules,
		versions,
		missing,
		error
	};
}

/**
 * 探测 Python 解释器及其 origin_mcp 依赖。默认会尝试桌面/词元工作台已知
 * 运行时；显式传入 pythonPath 时只检查该路径。
 */
export async function probePythonRuntime(options = {}) {
	const env = options.env ?? process.env;
	const exists = options.exists ?? existsSync;
	const run = options.run ?? runFile;
	const explicit = options.pythonPath ? [{ path: options.pythonPath, source: "explicit" }] : [];
	const candidates = explicit.length
		? explicit
		: (options.candidates ?? defaultPythonCandidates(env)).filter((candidate) => exists(candidate.path));
	const evaluated = [];
	for (const candidate of candidates) {
		if (!exists(candidate.path)) {
			evaluated.push(summarizePythonCandidate(candidate.path, candidate.source, null, "路径不存在"));
			continue;
		}
		const result = await run(candidate.path, ["-I", "-c", PYTHON_PROBE_SOURCE], { timeoutMs: options.timeoutMs ?? 10_000 });
		if (!result.ok) {
			evaluated.push(summarizePythonCandidate(candidate.path, candidate.source, null, result.error ?? result.stderr.trim() ?? "Python 探测失败"));
			continue;
		}
		let parsed = null;
		try {
			parsed = JSON.parse(text(result.stdout).trim().split(/\r?\n/).at(-1));
		} catch {
			evaluated.push(summarizePythonCandidate(candidate.path, candidate.source, null, "Python 探测未返回有效 JSON"));
			continue;
		}
		evaluated.push(summarizePythonCandidate(candidate.path, candidate.source, parsed));
	}
	const complete = evaluated.find((candidate) => candidate.available && candidate.missing.length === 0);
	const runnable = evaluated.find((candidate) => candidate.available);
	const selected = complete ?? runnable ?? evaluated[0] ?? null;
	const managedPath = env.IBM_LAB_AGENT_BUNDLED_PYTHON ?? null;
	const managed = managedPath
		? evaluated.find((candidate) => samePath(candidate.path, managedPath)) ?? summarizePythonCandidate(managedPath, "env:IBM_LAB_AGENT_BUNDLED_PYTHON", null, "未探测")
		: null;
	const bundled = evaluated.find((candidate) => candidate.source === "desktop-bundled-python") ?? null;
	return {
		path: selected?.path ?? null,
		source: selected?.source ?? null,
		available: selected?.available ?? false,
		version: selected?.version ?? null,
		originMcp: selected?.originMcp ?? false,
		originMcpVersion: selected?.originMcpVersion ?? null,
		modules: selected?.modules ?? {},
		versions: selected?.versions ?? {},
		missing: selected?.missing ?? [...REQUIRED_PYTHON_MODULES],
		managedPath,
		managed,
		bundled,
		candidates: evaluated,
		error: selected?.error ?? null
	};
}

export function probeTcp({ host = "127.0.0.1", port = 47_631, timeoutMs = 1_200 } = {}) {
	return new Promise((resolve) => {
		const socket = connect({ host, port });
		let settled = false;
		const finish = (result) => {
			if (settled) return;
			settled = true;
			socket.destroy();
			resolve(result);
		};
		socket.setTimeout(timeoutMs, () => finish({ connected: false, errorCode: "ETIMEDOUT", error: `连接 ${host}:${port} 超时` }));
		socket.once("connect", () => {
			socket.setTimeout(0);
			finish({ connected: true });
		});
		socket.once("error", (error) => finish({ connected: false, errorCode: error.code ?? "ERR", error: String(error.message ?? error) }));
	});
}

/**
 * 按 origin_mcp 的 JSON-lines 协议做一次只读 ping。只接受本机
 * 127.0.0.1；超时或非 JSON 响应会降级为可分类的失败，不修改任何状态。
 */
export function pingOriginBridge(options = {}) {
	const host = options.host ?? "127.0.0.1";
	const port = options.port ?? 47_631;
	const timeoutMs = options.timeoutMs ?? 2_000;
	if (!isLoopbackHost(host)) {
		return Promise.resolve({ ok: false, errorCode: "unsupported_host", message: "Origin 桥接诊断只允许本机回环地址" });
	}
	const id = randomUUID();
	const payload = {
		id,
		method: "ping",
		params: {},
		client_id: randomUUID()
	};
	if (options.token) payload.token = options.token;
	if (options.generation) payload.generation = options.generation;
	if (options.leaseId) payload.lease_id = options.leaseId;
	return new Promise((resolve) => {
		const socket = connect({ host, port });
		let buffer = "";
		let settled = false;
		const finish = (result) => {
			if (settled) return;
			settled = true;
			socket.destroy();
			resolve(result);
		};
		socket.setEncoding("utf8");
		socket.setTimeout(timeoutMs, () => finish({ ok: false, errorCode: "timeout", message: `Origin 桥接 ${host}:${port} 未在 ${timeoutMs}ms 内响应` }));
		socket.once("connect", () => socket.write(JSON.stringify(payload) + "\n"));
		socket.once("error", (error) => finish({ ok: false, errorCode: error.code ?? "error", message: String(error.message ?? error) }));
		socket.on("data", (chunk) => {
			buffer += chunk;
			const newline = buffer.indexOf("\n");
			if (newline < 0) return;
			const line = buffer.slice(0, newline).trim();
			let response;
			try {
				response = JSON.parse(line);
			} catch {
				finish({ ok: false, errorCode: "invalid_response", message: "端口返回的不是 Origin MCP JSON 响应" });
				return;
			}
			if (response.id !== id) {
				finish({ ok: false, errorCode: "invalid_response", message: "Origin 桥接响应 id 不匹配" });
				return;
			}
			if (!response.ok) {
				finish({
					ok: false,
					errorCode: String(response.error_code ?? "bridge_error"),
					message: String(response.message ?? "Origin 桥接请求失败")
				});
				return;
			}
			const result = response.result && typeof response.result === "object" ? response.result : {};
			finish({
				ok: true,
				version: result.version ?? null,
				originPid: Number(result.origin_pid ?? result.pid) || null,
				message: null
			});
		});
	});
}

async function defaultReadFile(path) {
	return readFileAsync(path, "utf8");
}

async function readJson(path, reader) {
	try {
		const raw = await reader(path);
		return raw ? JSON.parse(String(raw).replace(/^\uFEFF/, "")) : null;
	} catch {
		return null;
	}
}

function sanitizeHandshake(raw, path) {
	if (!raw) return { found: false, path, tokenPresent: false };
	return {
		found: true,
		path,
		host: raw.host ?? null,
		port: Number(raw.port) || null,
		generation: raw.generation ?? null,
		leaseId: raw.lease_id ?? null,
		originPid: Number(raw.origin_pid ?? raw.pid) || null,
		updatedAt: raw.updated_at ?? null,
		tokenPresent: typeof raw.token === "string" && raw.token.length > 0
	};
}

function sanitizeStatus(raw, path) {
	if (!raw) return { found: false, path };
	return {
		found: true,
		path,
		running: raw.running === true,
		message: raw.message ?? null,
		installPhase: raw.install_phase ?? null,
		updatedAt: raw.updated_at ?? null,
		lastSuccessfulStart: raw.last_successful_start ?? null,
		originPid: Number(raw.origin_pid) || null,
		authEnabled: typeof raw.auth_enabled === "boolean" ? raw.auth_enabled : null,
		missingRuntimePackages: Array.isArray(raw.missing_runtime_packages) ? raw.missing_runtime_packages : null,
		pythonExecutable: raw.python_executable ?? null,
		pythonVersion: raw.python_version ?? null,
		host: raw.host ?? null,
		port: Number(raw.port) || null
	};
}

/**
 * 探测 127.0.0.1:47631、handshake 与 Origin 状态文件。端口被其他服务占用时
 * 会通过无效 JSON / 超时归因，而不会把连接成功直接当成桥接可用。
 */
export async function probeOriginBridge(options = {}) {
	const env = options.env ?? process.env;
	const host = options.host ?? env.ORIGIN_MCP_BRIDGE_HOST ?? "127.0.0.1";
	const initialPort = normalizePort(options.port ?? env.ORIGIN_MCP_BRIDGE_PORT);
	const reader = options.readFile ?? defaultReadFile;
	const handshakePath = options.handshakePath ?? env.ORIGIN_MCP_BRIDGE_HANDSHAKE ?? join(tmpdir(), "origin-mcp", "bridge.json");
	const statusPath = options.statusPath ?? (env.LOCALAPPDATA
		? join(env.LOCALAPPDATA, "OriginLab", "Apps", "Origin MCP Bridge Start", "origin-bridge.status.txt")
		: null);
	const handshakeRaw = await readJson(handshakePath, reader);
	const handshake = sanitizeHandshake(handshakeRaw, handshakePath);
	const statusFile = sanitizeStatus(statusPath ? await readJson(statusPath, reader) : null, statusPath);
	const port = normalizePort(handshake.port ?? statusFile.port ?? initialPort, initialPort);
	if (!isLoopbackHost(host)) {
		return {
			host,
			port,
			listening: false,
			reachable: false,
			responsive: false,
			state: "unknown",
			error: "Origin 桥接诊断只允许本机回环地址",
			errorCode: "unsupported_host",
			bridgeVersion: null,
			originPid: null,
			handshake,
			statusFile
		};
	}
	const tcp = await (options.probeTcp ?? probeTcp)({ host, port, timeoutMs: options.connectTimeoutMs ?? 1_200 });
	const result = {
		host,
		port,
		listening: tcp.connected,
		reachable: tcp.connected,
		responsive: false,
		state: "unknown",
		error: tcp.error ?? null,
		errorCode: tcp.errorCode ?? null,
		bridgeVersion: null,
		originPid: null,
		handshake,
		statusFile
	};
	if (!tcp.connected) {
		result.state = statusFile.running ? "unhealthy" : "not_running";
		result.error = tcp.error ?? result.error;
		return result;
	}
	const ping = await (options.ping ?? pingOriginBridge)({
		host,
		port,
		token: options.token ?? (typeof handshakeRaw?.token === "string" ? handshakeRaw.token : undefined),
		generation: options.generation ?? handshakeRaw?.generation,
		leaseId: options.leaseId ?? handshakeRaw?.lease_id,
		timeoutMs: options.pingTimeoutMs ?? 2_000
	});
	result.ping = {
		ok: ping.ok,
		errorCode: ping.errorCode ?? null,
		message: ping.message ?? null
	};
	if (ping.ok) {
		result.state = "ready";
		result.responsive = true;
		result.bridgeVersion = ping.version ?? null;
		result.originPid = ping.originPid ?? null;
		return result;
	}
	result.error = ping.message ?? result.error;
	result.errorCode = ping.errorCode ?? result.errorCode;
	result.responsive = false;
	result.originPid = statusFile.originPid ?? null;
	if (/unauthor|auth|token|forbidden/i.test(String(ping.errorCode ?? "")) || /认证|令牌|token|unauthor/i.test(String(ping.message ?? ""))) {
		result.state = "auth_failed";
	} else if (ping.errorCode === "invalid_response") {
		result.state = "port_occupied";
	} else if (ping.errorCode === "timeout" || ping.errorCode === "ETIMEDOUT") {
		result.state = handshake.found ? "unhealthy" : "port_occupied";
	} else {
		result.state = "unhealthy";
	}
	return result;
}

/** 在指定目录真实写入并删除一个探针文件，验证读写权限。 */
export async function probeWorkdir(options = {}) {
	const path = options.path ?? process.cwd();
	const result = { path, checked: true, exists: false, directory: false, readable: false, writable: false, error: null };
	let info;
	try {
		info = await stat(path);
	} catch (error) {
		result.checked = false;
		result.error = String(error.message ?? error);
		return result;
	}
	result.exists = true;
	result.directory = info.isDirectory();
	if (!result.directory) {
		result.error = "工作目录不是文件夹";
		return result;
	}
	try {
		await access(path, fsConstants.R_OK);
		result.readable = true;
	} catch (error) {
		result.error = String(error.message ?? error);
	}
	const probeFile = join(path, `.ibm-plotting-write-probe-${process.pid}-${randomUUID()}.tmp`);
	try {
		const handle = await open(probeFile, "wx");
		try {
			await handle.writeFile("probe");
		} finally {
			await handle.close();
		}
		result.writable = true;
	} catch (error) {
		result.writable = false;
		result.error = String(error.message ?? error);
	} finally {
		try {
			await unlink(probeFile);
		} catch {
			// The probe file may never have been created.
		}
	}
	return result;
}

/**
 * 把四段探测结果合成为稳定报告。该函数不执行 IO，便于 E5 缓存或测试。
 */
export function buildOriginDiagnosticReport(input = {}) {
	const origin = input.origin ?? {};
	const python = input.python ?? {};
	const bridge = input.bridge ?? {};
	const workdir = input.workdir ?? {};
	const expectedProducts = input.expectedProducts === null
		? null
		: (Array.isArray(input.expectedProducts) ? input.expectedProducts : [input.expectedProducts ?? "2025b"])
			.map((product) => String(product).toLowerCase());
	const issues = [];
	const add = (code, severity, message, extra = {}) => {
		issues.push({
			code,
			category: CATEGORY[code] ?? "unknown",
			severity,
			message,
			action: repairForOriginIssue(code)[0] ?? null,
			suggestions: repairForOriginIssue(code),
			...extra
		});
	};

	for (const [section, error] of Object.entries(input.probeErrors ?? {})) {
		add(
			ORIGIN_DIAGNOSTIC_CODES.PROBE_FAILED,
			section === "workdir" ? "warning" : "blocking",
			`${section} 探测失败：${String(error?.message ?? error).slice(0, 300)}`,
			{ section }
		);
	}

	if (origin.supportedPlatform === false) {
		add(ORIGIN_DIAGNOSTIC_CODES.UNSUPPORTED_PLATFORM, "blocking", `当前平台 ${origin.platform ?? process.platform} 不是 Windows 桌面端`);
	} else if (origin.installed === false) {
		add(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_NOT_INSTALLED, "blocking", "未检测到 Origin 安装");
	} else if (origin.installed === true) {
		if (expectedProducts && origin.product && !expectedProducts.includes(String(origin.product).toLowerCase())) {
			add(
				ORIGIN_DIAGNOSTIC_CODES.ORIGIN_VERSION_MISMATCH,
				"blocking",
				`检测到 Origin ${origin.product}，要求 ${expectedProducts.join("/")}`
			);
		}
		if (origin.comRegistered === false) {
			add(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_COM_NOT_REGISTERED, "blocking", origin.com?.reason ?? "Origin COM 未注册");
		}
	}

	if (python.path == null || python.available === false) {
		add(ORIGIN_DIAGNOSTIC_CODES.PYTHON_MISSING, "blocking", python.error ?? "未找到可用的 Python 解释器");
	} else {
		const missing = Array.isArray(python.missing) ? python.missing : [];
		if (python.originMcp !== true) {
			add(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING, "blocking", `Python 中未安装 origin_mcp：${python.path}`);
		} else if (missing.length > 0) {
			add(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_DEPENDENCY_MISSING, "blocking", `origin_mcp 依赖缺失：${missing.join(", ")}`);
		}
		if (
			python.bundled?.available &&
			python.bundled.path !== python.path &&
			python.bundled.originMcp !== true
		) {
			add(
				ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING_BUNDLED,
				"warning",
				`桌面端捆绑 Python 缺少 origin_mcp：${python.bundled.path}；当前诊断改选了 ${python.path}`
			);
		}
	}

	const bridgeState = bridge.state ?? "unknown";
	const bridgeAddress = `${bridge.host ?? "127.0.0.1"}:${bridge.port ?? 47_631}`;
	const bridgeDetail = bridge.error ? { detail: bridge.error } : {};
	if (bridgeState === "not_running") {
		const stopped = bridge.statusFile?.running === false ? `（状态：${bridge.statusFile.message ?? "stopped"}）` : "";
		add(ORIGIN_DIAGNOSTIC_CODES.BRIDGE_NOT_RUNNING, "blocking", `Origin MCP 未在 ${bridgeAddress} 监听${stopped}`, bridgeDetail);
	} else if (bridgeState === "port_occupied") {
		add(ORIGIN_DIAGNOSTIC_CODES.BRIDGE_PORT_OCCUPIED, "blocking", `端口 ${bridgeAddress} 已被其他服务占用`, bridgeDetail);
	} else if (bridgeState === "auth_failed") {
		add(ORIGIN_DIAGNOSTIC_CODES.BRIDGE_AUTH_FAILED, "blocking", "Origin MCP 认证失败", bridgeDetail);
	} else if (["unhealthy", "unknown"].includes(bridgeState)) {
		add(ORIGIN_DIAGNOSTIC_CODES.BRIDGE_UNHEALTHY, "blocking", `Origin MCP 在 ${bridgeAddress} 连接异常`, bridgeDetail);
	}

	if (workdir.writable === false || workdir.directory === false) {
		add(ORIGIN_DIAGNOSTIC_CODES.WORKDIR_PERMISSION_DENIED, "blocking", workdir.error ?? `工作目录不可写：${workdir.path}`);
	} else if (workdir.checked === false) {
		add(ORIGIN_DIAGNOSTIC_CODES.WORKDIR_PERMISSION_DENIED, "warning", workdir.error ?? `无法检查工作目录：${workdir.path}`);
	}

	const blocking = issues.filter((issue) => issue.severity === "blocking");
	const status = blocking.length ? "blocked" : issues.length ? "degraded" : "ready";
	const primary = blocking[0] ?? issues[0] ?? null;
	const suggestions = [...new Set(issues.flatMap((issue) => issue.suggestions))];
	const rawDocsUrl = String(input.docsUrl ?? process.env.IBM_PLOT_DOCS_URL ?? "").trim();
	const docsUrl = /^https?:\/\//i.test(rawDocsUrl) ? rawDocsUrl : undefined;
	return {
		diagnosticVersion: ORIGIN_DIAGNOSTIC_VERSION,
		checkedAt: input.checkedAt ?? new Date().toISOString(),
		host: input.host ?? bridge.host ?? "127.0.0.1",
		port: input.port ?? bridge.port ?? 47_631,
		trigger: input.trigger ?? "manual",
		ok: status === "ready",
		status,
		summary: status === "ready"
			? "Origin 绘图环境就绪"
			: status === "blocked"
				? `Origin 绘图环境不可用：${primary.message}`
				: `Origin 绘图环境基本可用，存在 ${issues.length} 项警告`,
		primaryIssue: primary,
		issues,
		suggestions,
		probeErrors: input.probeErrors ?? {},
		origin,
		python,
		bridge,
		workdir,
		durationMs: input.durationMs ?? null,
		...(docsUrl ? { docsUrl } : {})
	};
}

/**
 * 启动时入口：并行探测安装、Python、MCP 与工作目录，任何单段失败都不会让
 * 整个诊断抛错，而是保留未知字段并给出 probe_failed 修复建议。
 */
export async function diagnoseOriginEnvironment(options = {}) {
	const started = Date.now();
	const probeErrors = {};
	const safe = async (name, fn) => {
		try {
			return await fn();
		} catch (error) {
			probeErrors[name] = { message: String(error?.message ?? error).slice(0, 500) };
			return null;
		}
	};
	const [origin, python, bridge, workdir] = await Promise.all([
		safe("origin", () => (options.originProbe ?? probeOriginInstallation)(options.origin ?? {})),
		safe("python", () => (options.pythonProbe ?? probePythonRuntime)(options.python ?? {})),
		safe("bridge", () => (options.bridgeProbe ?? probeOriginBridge)(options.bridge ?? {})),
		safe("workdir", () => (options.workdirProbe ?? probeWorkdir)({ path: options.workdir ?? process.cwd() }))
	]);
	return buildOriginDiagnosticReport({
		origin: origin ?? { installed: null, comRegistered: null },
		python: python ?? { path: null, available: false, missing: [...REQUIRED_PYTHON_MODULES] },
		bridge: bridge ?? { state: "unknown" },
		workdir: workdir ?? { path: options.workdir ?? process.cwd(), checked: false, writable: false },
		probeErrors,
		expectedProducts: options.expectedProducts,
		checkedAt: new Date().toISOString(),
		trigger: options.trigger ?? "startup",
		durationMs: Date.now() - started
	});
}

/** 启动阶段入口别名：E5 可在插件初始化时直接 await 本函数。 */
export function startOriginDiagnostics(options = {}) {
	return diagnoseOriginEnvironment({ ...options, trigger: "startup" });
}

/** 为日志/UI 生成一行摘要；不包含 token 或敏感路径以外的新信息。 */
export function formatOriginDiagnosticSummary(report) {
	const prefix = report.ok ? "OK" : report.status === "blocked" ? "BLOCKED" : "DEGRADED";
	const code = report.primaryIssue?.code ? ` (${report.primaryIssue.code})` : "";
	return `${prefix}${code}: ${report.summary}`;
}
