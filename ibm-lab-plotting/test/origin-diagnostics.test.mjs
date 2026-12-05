import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
	ORIGIN_DIAGNOSTIC_CODES,
	buildOriginDiagnosticReport,
	diagnoseOriginEnvironment,
	formatOriginDiagnosticSummary,
	pingOriginBridge,
	probeOriginBridge,
	probeOriginInstallation,
	probePythonRuntime,
	probeWorkdir,
	repairForOriginIssue,
	startOriginDiagnostics
} from "../lib/origin-diagnostics.js";

const READY = Object.freeze({
	origin: {
		supportedPlatform: true,
		platform: "win32",
		installed: true,
		product: "2025b",
		comRegistered: true
	},
	python: {
		path: "C:\\tools\\python.exe",
		available: true,
		originMcp: true,
		missing: []
	},
	bridge: {
		host: "127.0.0.1",
		port: 47_631,
		state: "ready"
	},
	workdir: {
		path: "C:\\workspace",
		checked: true,
		directory: true,
		readable: true,
		writable: true
	}
});

function readyInput(overrides = {}) {
	return {
		origin: { ...READY.origin, ...overrides.origin },
		python: { ...READY.python, ...overrides.python },
		bridge: { ...READY.bridge, ...overrides.bridge },
		workdir: { ...READY.workdir, ...overrides.workdir },
		expectedProducts: overrides.expectedProducts ?? ["2025b"],
		checkedAt: "2026-12-05T00:00:00.000Z"
	};
}

function codes(report) {
	return report.issues.map((issue) => issue.code);
}

test("全部就绪时报告为 ready，且不产生修复项", () => {
	const report = buildOriginDiagnosticReport(readyInput());
	assert.equal(report.status, "ready");
	assert.equal(report.ok, true);
	assert.deepEqual(report.issues, []);
	assert.equal(report.primaryIssue, null);
	assert.equal(formatOriginDiagnosticSummary(report), "OK: Origin 绘图环境就绪");
});

test("启动入口固定使用 startup 触发类型", async () => {
	const report = await startOriginDiagnostics({
		originProbe: async () => READY.origin,
		pythonProbe: async () => READY.python,
		bridgeProbe: async () => READY.bridge,
		workdirProbe: async () => READY.workdir
	});
	assert.equal(report.trigger, "startup");
	assert.equal(report.status, "ready");
});

test("安装、版本与 COM 原因分别分类", () => {
	const missing = buildOriginDiagnosticReport(readyInput({ origin: { installed: false } }));
	assert.equal(missing.status, "blocked");
	assert.ok(codes(missing).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_NOT_INSTALLED));

	const version = buildOriginDiagnosticReport(readyInput({ origin: { product: "2024b" } }));
	assert.ok(codes(version).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_VERSION_MISMATCH));
	assert.match(version.primaryIssue.message, /2024b/);

	const com = buildOriginDiagnosticReport(readyInput({
		origin: { comRegistered: false, com: { reason: "CLSID 未注册" } }
	}));
	assert.ok(codes(com).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_COM_NOT_REGISTERED));
	assert.match(com.primaryIssue.message, /CLSID 未注册/);
});

test("Python、origin_mcp 与依赖缺失分别分类", () => {
	const python = buildOriginDiagnosticReport(readyInput({
		python: { path: null, available: false, originMcp: false, missing: [] }
	}));
	assert.ok(codes(python).includes(ORIGIN_DIAGNOSTIC_CODES.PYTHON_MISSING));

	const mcp = buildOriginDiagnosticReport(readyInput({
		python: { path: "C:\\py.exe", available: true, originMcp: false, missing: ["origin_mcp"] }
	}));
	assert.ok(codes(mcp).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING));

	const dependency = buildOriginDiagnosticReport(readyInput({
		python: { path: "C:\\py.exe", available: true, originMcp: true, missing: ["mcp", "PIL"] }
	}));
	assert.ok(codes(dependency).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_DEPENDENCY_MISSING));
	assert.match(dependency.primaryIssue.message, /mcp, PIL/);
});

test("桌面捆绑 Python 缺 origin_mcp 时给出警告，但不覆盖已选解释器", () => {
	const report = buildOriginDiagnosticReport(readyInput({
		python: {
			path: "C:\\harness\\python.exe",
			available: true,
			originMcp: true,
			missing: [],
			bundled: {
				path: "C:\\bundled\\python.exe",
				available: true,
				originMcp: false,
				missing: ["origin_mcp", "mcp"]
			}
		}
	}));
	assert.ok(codes(report).includes(ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING_BUNDLED));
	const issue = report.issues.find((item) => item.code === ORIGIN_DIAGNOSTIC_CODES.ORIGIN_MCP_MISSING_BUNDLED);
	assert.equal(issue.severity, "warning");
	assert.equal(report.status, "degraded");
});

test("MCP 未启动、端口占用、认证失败与异常分别分类", () => {
	const cases = [
		["not_running", ORIGIN_DIAGNOSTIC_CODES.BRIDGE_NOT_RUNNING],
		["port_occupied", ORIGIN_DIAGNOSTIC_CODES.BRIDGE_PORT_OCCUPIED],
		["auth_failed", ORIGIN_DIAGNOSTIC_CODES.BRIDGE_AUTH_FAILED],
		["unhealthy", ORIGIN_DIAGNOSTIC_CODES.BRIDGE_UNHEALTHY],
		["unknown", ORIGIN_DIAGNOSTIC_CODES.BRIDGE_UNHEALTHY]
	];
	for (const [state, code] of cases) {
		const report = buildOriginDiagnosticReport(readyInput({
			bridge: { state, error: `状态 ${state}` }
		}));
		assert.ok(codes(report).includes(code), `${state} 应映射为 ${code}`);
		assert.equal(report.status, "blocked");
	}
	const notRunning = buildOriginDiagnosticReport(readyInput({
		bridge: { state: "not_running", error: "ECONNREFUSED" }
	}));
	assert.match(notRunning.primaryIssue.message, /未在 127\.0\.0\.1:47631 监听/);
	assert.equal(notRunning.primaryIssue.detail, "ECONNREFUSED");
});

test("工作目录不可写映射为权限不足", () => {
	const report = buildOriginDiagnosticReport(readyInput({
		workdir: { path: "C:\\Program Files\\OriginLab", checked: true, directory: true, writable: false, error: "EACCES" }
	}));
	assert.ok(codes(report).includes(ORIGIN_DIAGNOSTIC_CODES.WORKDIR_PERMISSION_DENIED));
	assert.match(report.primaryIssue.action, /可写目录/);
});

test("每个诊断码都有可执行修复建议", () => {
	for (const code of Object.values(ORIGIN_DIAGNOSTIC_CODES)) {
		if (code === ORIGIN_DIAGNOSTIC_CODES.READY) {
			assert.deepEqual(repairForOriginIssue(code), []);
			continue;
		}
		assert.ok(repairForOriginIssue(code).length > 0, `${code} 缺少修复建议`);
	}
	const report = buildOriginDiagnosticReport(readyInput({ bridge: { state: "not_running" } }));
	assert.ok(report.suggestions.some((suggestion) => suggestion.includes("Origin MCP Bridge Start")));
});

test("单个探测抛错时降级为 probe_failed，不伪造可用状态", async () => {
	const report = await diagnoseOriginEnvironment({
		originProbe: async () => {
			throw new Error("registry denied");
		},
		pythonProbe: async () => ({
			path: "C:\\py.exe",
			available: true,
			originMcp: true,
			missing: []
		}),
		bridgeProbe: async () => ({ host: "127.0.0.1", port: 47_631, state: "ready" }),
		workdirProbe: async () => ({ path: "C:\\work", checked: true, directory: true, writable: true }),
		workdir: "C:\\work"
	});
	assert.equal(report.status, "blocked");
	assert.ok(codes(report).includes(ORIGIN_DIAGNOSTIC_CODES.PROBE_FAILED));
	assert.equal(report.origin.installed, null);
	assert.match(report.probeErrors.origin.message, /registry denied/);
});

test("四段探测全部失败时仍返回可序列化报告", async () => {
	const boom = async () => {
		throw new Error("probe down");
	};
	const report = await diagnoseOriginEnvironment({
		originProbe: boom,
		pythonProbe: boom,
		bridgeProbe: boom,
		workdirProbe: boom,
		workdir: "C:\\work"
	});
	assert.equal(report.status, "blocked");
	assert.equal(report.issues.filter((issue) => issue.code === ORIGIN_DIAGNOSTIC_CODES.PROBE_FAILED).length, 4);
	assert.doesNotThrow(() => JSON.stringify(report));
});

test("Python 探测可识别完整运行时、缺依赖与执行失败", async () => {
	const complete = await probePythonRuntime({
		pythonPath: "C:\\py.exe",
		exists: () => true,
		run: async () => ({
			ok: true,
			stdout: JSON.stringify({
				version: "3.12.16",
				modules: { origin_mcp: true, mcp: true, pandas: true, numpy: true, PIL: true, openpyxl: true, pydantic: true },
				versions: { "origin-mcp": "0.1.4" }
			})
		})
	});
	assert.equal(complete.available, true);
	assert.equal(complete.originMcp, true);
	assert.deepEqual(complete.missing, []);
	assert.equal(complete.originMcpVersion, "0.1.4");

	const incomplete = await probePythonRuntime({
		pythonPath: "C:\\py.exe",
		exists: () => true,
		run: async () => ({
			ok: true,
			stdout: JSON.stringify({
				version: "3.12.16",
				modules: { origin_mcp: true, mcp: false, pandas: true, numpy: true, PIL: true, openpyxl: true, pydantic: true },
				versions: {}
			})
		})
	});
	assert.equal(incomplete.originMcp, true);
	assert.deepEqual(incomplete.missing, ["mcp"]);

	const failed = await probePythonRuntime({
		pythonPath: "C:\\missing.exe",
		exists: () => false,
		run: async () => {
			throw new Error("should not run");
		}
	});
	assert.equal(failed.available, false);
	assert.match(failed.error, /路径不存在/);
});

test("Origin 探测解析注册表、可执行文件、COM 与版本", async () => {
	const executable = "C:\\Program Files\\OriginLab\\Origin2025b\\Origin64.exe";
	const run = async (command, args) => {
		if (command === "reg.exe" && args[1] === "HKCU\\SOFTWARE\\OriginLab") {
			return { ok: true, stdout: "HKEY_CURRENT_USER\\SOFTWARE\\OriginLab\\Origin 10.2b\r\n" };
		}
		if (command === "reg.exe" && args[1].includes("International")) {
			return { ok: true, stdout: "Executable Path    REG_SZ    C:\\Program Files\\OriginLab\\Origin2025b\\\r\n" };
		}
		if (command === "reg.exe" && args[1].includes("Origin.ApplicationSI")) {
			return { ok: true, stdout: "    (默认)    REG_SZ    {2F234A01-A4EB-4EAB-A130-A13C97953F0B}\r\n" };
		}
		if (command === "reg.exe" && args[1].includes("LocalServer32")) {
			return { ok: true, stdout: `    (默认)    REG_SZ    ${executable}\r\n` };
		}
		if (command === "tasklist.exe") {
			return { ok: true, stdout: '"Origin64.exe","4321","Console","1","120,000 K"\r\n' };
		}
		if (command === "powershell.exe") {
			return { ok: true, stdout: "10.2.5\r\n" };
		}
		return { ok: false, stdout: "", stderr: "not found" };
	};
	const origin = await probeOriginInstallation({
		platform: "win32",
		env: {},
		run,
		exists: (candidate) => candidate === executable || candidate === "C:\\Program Files\\OriginLab\\Origin2025b",
		readdir: () => [],
		resolveFileVersion: true
	});
	assert.equal(origin.installed, true);
	assert.equal(origin.product, "2025b");
	assert.equal(origin.registryVersion, "10.2b");
	assert.equal(origin.executable, executable);
	assert.equal(origin.fileVersion, "10.2.5");
	assert.equal(origin.comRegistered, true);
	assert.equal(origin.running, true);
	assert.deepEqual(origin.processes, [{ image: "Origin64.exe", pid: 4321 }]);
});

test("桥接探测区分未监听、端口占用、认证失败与就绪，并隐藏 token", async () => {
	const readFile = async (path) => {
		if (path.endsWith("bridge.json")) {
			return JSON.stringify({ host: "127.0.0.1", port: 47_631, token: "secret-token", generation: "g1", lease_id: "l1" });
		}
		if (path.endsWith("origin-bridge.status.txt")) {
			return JSON.stringify({ running: false, auth_enabled: true, message: "stopped", origin_pid: 32308 });
		}
		throw new Error("ENOENT");
	};
	const notRunning = await probeOriginBridge({
		readFile,
		probeTcp: async () => ({ connected: false, errorCode: "ECONNREFUSED", error: "refused" })
	});
	assert.equal(notRunning.state, "not_running");
	assert.equal(JSON.stringify(notRunning).includes("secret-token"), false);

	const occupied = await probeOriginBridge({
		readFile: async () => null,
		probeTcp: async () => ({ connected: true }),
		ping: async () => ({ ok: false, errorCode: "invalid_response", message: "not origin" })
	});
	assert.equal(occupied.state, "port_occupied");

	const auth = await probeOriginBridge({
		readFile,
		probeTcp: async () => ({ connected: true }),
		ping: async () => ({ ok: false, errorCode: "origin_bridge_unauthorized", message: "unauthorized" })
	});
	assert.equal(auth.state, "auth_failed");

	let receivedToken = null;
	const ready = await probeOriginBridge({
		readFile,
		probeTcp: async () => ({ connected: true }),
		ping: async (options) => {
			receivedToken = options.token;
			return { ok: true, version: "0.1.4", originPid: 32308 };
		}
	});
	assert.equal(ready.state, "ready");
	assert.equal(receivedToken, "secret-token");
	assert.equal(JSON.stringify(ready).includes("secret-token"), false);
	assert.equal(ready.originPid, 32308);
});

test("桥接探测拒绝非回环地址，避免向外发送 token", async () => {
	const result = await probeOriginBridge({
		host: "192.168.1.10",
		readFile: async () => null,
		probeTcp: async () => {
			throw new Error("should not connect");
		}
	});
	assert.equal(result.state, "unknown");
	assert.equal(result.errorCode, "unsupported_host");
	const ping = await pingOriginBridge({ host: "192.168.1.10", token: "secret" });
	assert.equal(ping.ok, false);
	assert.equal(ping.errorCode, "unsupported_host");
});

test("工作目录探测真实创建并清理探针文件", async () => {
	const directory = await mkdtemp(join(tmpdir(), "plot-diag-"));
	try {
		const result = await probeWorkdir({ path: directory });
		assert.equal(result.checked, true);
		assert.equal(result.directory, true);
		assert.equal(result.readable, true);
		assert.equal(result.writable, true);
		assert.equal(result.error, null);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
	const missing = await probeWorkdir({ path: join(tmpdir(), `plot-diag-missing-${randomUUID()}`) });
	assert.equal(missing.checked, false);
	assert.equal(missing.writable, false);
	assert.ok(missing.error);
});
