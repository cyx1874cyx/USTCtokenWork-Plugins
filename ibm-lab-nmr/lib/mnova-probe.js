/**
 * Mnova 环境探测流程（D4）。
 *
 * 与 Cordis 解耦，便于单测和本机实测：
 *   probeMnovaEnvironment({ runtime, deep })
 * 浅检测只做安装路径 + Python 可导入 mnova_mcp；深度检测额外执行
 * probe_runtime 检查与一次只读 mnova_status，不启动 Mnova 分析。
 */

import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildMnovaReport, findMnovaExecutable, inspectMnovaBridgeAsset } from "./mnova-detect.js";
import { mnovaEnv, mnovaVendorPrefix, resolveMnovaPython } from "./mnova-runtime.js";
import { runMnovaJob } from "./mnova-job.js";

function bridgeDetailCode() {
	return [
		mnovaVendorPrefix().trim(),
		"import json, sys",
		"from importlib.metadata import version as package_version",
		"from mnova_mcp import runner",
		"try:",
		"    package = package_version('mnova-mcp')",
		"except Exception:",
		"    package = ''",
		"print(json.dumps({'executable': sys.executable, 'packageVersion': package, 'probeRuntime': hasattr(runner, 'probe_runtime')}))"
	].filter(Boolean).join("\n");
}

export function runPythonJson(command, code = bridgeDetailCode(), timeoutMs = 8000, spawnImpl = spawn) {
	return new Promise((resolve) => {
		const argv = Array.isArray(command) ? command : [command];
		const child = spawnImpl(argv[0], [...argv.slice(1), "-I", "-c", code], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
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
			child.kill("SIGKILL");
			finish({ ok: false, error: `Python 探测超时（${timeoutMs} ms）` });
		}, timeoutMs);
		child.stdout.on("data", (chunk) => { stdout += chunk; });
		child.stderr.on("data", (chunk) => { stderr += chunk; });
		child.once("error", (error) => finish({ ok: false, error: error.message }));
		child.once("close", (codeValue) => {
			if (codeValue !== 0) return finish({ ok: false, error: (stderr || stdout || `退出码 ${codeValue}`).trim().slice(0, 800) });
			try {
				finish({ ok: true, value: JSON.parse(stdout) });
			} catch {
				finish({ ok: false, error: `探测输出不是 JSON：${(stdout || stderr).trim().slice(0, 800)}` });
			}
		});
	});
}

/**
 * @param {object} options
 * @param {object} [options.runtime] 宿主 ibmRuntime（可提供受管 Python）
 * @param {boolean} [options.deep] 是否执行 mnova_status
 * @param {Function} [options.resolvePython] 便于测试注入
 * @param {Function} [options.runJob] 便于测试注入
 * @param {Function} [options.runDetail] 便于测试注入
 * @param {Function} [options.spawnImpl]
 * @param {string} [options.platform]
 * @param {object} [options.env]
 */
export async function probeMnovaEnvironment({
	runtime,
	deep = false,
	resolvePython = resolveMnovaPython,
	runJob = runMnovaJob,
	runDetail = runPythonJson,
	spawnImpl = spawn,
	platform = process.platform,
	env = process.env
} = {}) {
	const install = findMnovaExecutable({ env, platform });
	const asset = inspectMnovaBridgeAsset({ env });
	const bridge = {
		available: false,
		python: null,
		probeRuntime: null,
		syntheticBridge: asset.syntheticBridge,
		bridgePath: asset.path,
		error: asset.error ?? null
	};
	let python;
	try {
		python = await resolvePython(runtime, { timeoutMs: deep ? 10000 : 5000 });
		bridge.available = true;
		bridge.python = { command: python.command, executable: python.executable, source: python.source };
	} catch (error) {
		bridge.error = error.message;
	}

	let version = null;
	if (deep && python) {
		const detail = await runDetail(python.command, bridgeDetailCode(), 8000, spawnImpl);
		if (detail.ok) {
			bridge.probeRuntime = detail.value.probeRuntime === true;
			bridge.python = { ...bridge.python, packageVersion: detail.value.packageVersion || null };
		} else {
			bridge.probeRuntime = false;
			bridge.error = detail.error;
		}
		try {
			const workspace = join(tmpdir(), "ibm-lab-nmr-mnova-status");
			await mkdir(workspace, { recursive: true });
			const status = await runJob(
				{ command: python.command, cwd: workspace, env: mnovaEnv(workspace) },
				"mnova_status",
				{},
				{ spawnImpl, timeoutMs: 30000 }
			);
			version = typeof status.mnova_version === "string" ? status.mnova_version : null;
			if (typeof status.bridge_script === "string") bridge.bridgePath = status.bridge_script;
		} catch (error) {
			bridge.error = error.message;
		}
	}

	return buildMnovaReport({
		platform,
		mnova: { installed: Boolean(install), path: install?.path ?? null, version },
		bridge
	});
}
