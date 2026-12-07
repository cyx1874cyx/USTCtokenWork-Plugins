/**
 * Mnova 运行桥（自包含）。
 *
 * 与母包 `ibmRuntime.mnova()` 的职责相同，但：
 *   - 使用本包的 `scripts/runtime/mnova_job.py`；
 *   - vendor 路径解析到本包 `vendor/mnova-mcp`；
 *   - 不依赖母包内部实现，只使用公开 `dsh-lab-agent/paths` 与宿主注入的 Python。
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { venvPython } from "dsh-lab-agent/paths";
import { runMnovaJob } from "./mnova-job.js";
import { runSyntheticFid } from "./nmr-synthetic-fid.js";
import { bundledPythonFromEnv, officePythonFromEnv, pythonCandidates } from "./python-tools.js";

export const MNOVA_TOOLS = Object.freeze([
	"mnova_status",
	"mnova_probe_runtime",
	"mnova_process_1d",
	"mnova_prepare_structure_1d",
	"mnova_apply_assignments_1d"
]);

const VENDOR_MNOVA_SRC = fileURLToPath(new URL("../vendor/mnova-mcp/src", import.meta.url));
const VENDOR_MNOVA_RUNNER = join(VENDOR_MNOVA_SRC, "mnova_mcp", "runner.py");

export function mnovaVendorPrefix() {
	if (!existsSync(VENDOR_MNOVA_RUNNER)) return "";
	return `import sys; sys.path.insert(0, ${JSON.stringify(VENDOR_MNOVA_SRC)}); `;
}

function mnovaImportCode() {
	return `${mnovaVendorPrefix()}import mnova_mcp, sys; from mnova_mcp import runner; print(sys.executable)`;
}
const SYNTHETIC_IMPORT = "import sys, numpy, scipy, matplotlib; print(sys.executable)";

function probePython(command, code, { timeoutMs = 20000 } = {}) {
	return new Promise((resolve) => {
		const child = spawn(command[0], [...command.slice(1), "-I", "-c", code], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
		let stdout = "", stderr = "", settled = false;
		const finish = (value) => { if (settled) return; settled = true; clearTimeout(timer); resolve(value); };
		const timer = setTimeout(() => { child.kill("SIGKILL"); finish({ ok: false, error: `Python 探测超时（${timeoutMs} ms）` }); }, timeoutMs);
		child.stdout.on("data", (chunk) => { stdout += chunk; });
		child.stderr.on("data", (chunk) => { stderr += chunk; });
		child.on("error", (error) => finish({ ok: false, error: error.message }));
		child.on("exit", (codeValue) => {
			if (codeValue === 0) return finish({ ok: true, executable: stdout.trim() || command[0] });
			finish({ ok: false, error: (stderr || stdout || `退出码 ${codeValue}`).trim().slice(0, 800) });
		});
	});
}

function candidateCommands(runtime) {
	const managed = typeof runtime?.python === "function" ? runtime.python() : undefined;
	const bundled = bundledPythonFromEnv();
	const office = officePythonFromEnv();
	return pythonCandidates({
		venvPython: managed ?? venvPython(),
		bundledPython: bundled,
		officePython: office
	});
}

/**
 * 找第一个能 import 指定模块的 Python。
 * @param {object} runtime 宿主 ibmRuntime（可选，用于受管 venv）
 * @param {string} code `-c` 自检代码
 */
export async function resolvePythonFor(runtime, code, options = {}) {
	const attempts = [];
	for (const candidate of candidateCommands(runtime)) {
		const command = candidate.command;
		// `py`/`python` 是启动器，交给实际探测判断。
		if (command[0] !== "py" && command[0] !== "python" && command[0] !== "python3" && !existsSync(command[0])) {
			attempts.push({ source: candidate.source, command, ok: false, error: "可执行文件不存在" });
			continue;
		}
		const result = await probePython(command, code, options);
		attempts.push({ source: candidate.source, command, ...result });
		if (result.ok) return { command, source: candidate.source, executable: result.executable, attempts };
	}
	const detail = attempts.map((item) => `${item.source}: ${item.error}`).join("；") || "没有候选 Python";
	throw new Error(`未找到满足要求的 Python（${detail}）`);
}

export async function resolveMnovaPython(runtime, options = {}) {
	return resolvePythonFor(runtime, mnovaImportCode(), options);
}

export async function resolveSyntheticPython(runtime, options = {}) {
	return resolvePythonFor(runtime, SYNTHETIC_IMPORT, options);
}

export function mnovaEnv(workspacePath) {
	return {
		...process.env,
		MNOVA_MCP_TIMEOUT_SEC: process.env.MNOVA_MCP_TIMEOUT_SEC || "90",
		MNOVA_MCP_WORKSPACE: workspacePath,
		MNOVA_MCP_OUTPUT_ROOT: join(workspacePath, "mnova-output"),
		MNOVA_MCP_RUNTIME_ROOT: join(tmpdir(), "ibm-mnova-runtime", createHash("sha256").update(workspacePath).digest("hex").slice(0, 16))
	};
}

/**
 * 在课题目录内执行一次 Mnova 作业。
 * @param {object} ctx Cordis ctx（需要 ibmCore / ibmRuntime）
 */
export async function runMnova(ctx, projectId, tool, args, options = {}) {
	if (!MNOVA_TOOLS.includes(tool)) throw new Error(`不支持的 Mnova 操作：${tool}`);
	const workspace = await ctx.ibmCore.ensureProjectWorkspace(projectId);
	const runtime = ctx.get?.("ibmRuntime") ?? ctx.ibmRuntime;
	const python = await resolveMnovaPython(runtime);
	const config = { command: python.command, cwd: workspace.path, env: mnovaEnv(workspace.path) };
	return runMnovaJob(config, tool, args, { spawnImpl: (cmd, argv, opts) => spawn(cmd, argv, { ...opts, windowsHide: true }), signal: options.signal });
}

export async function runSyntheticNmrFid(ctx, modelPath, outputDir, options = {}) {
	const runtime = ctx.get?.("ibmRuntime") ?? ctx.ibmRuntime;
	const python = await resolveSyntheticPython(runtime);
	return runSyntheticFid(python.command, modelPath, outputDir, { spawnImpl: (cmd, argv, opts) => spawn(cmd, argv, { ...opts, windowsHide: true }), signal: options.signal });
}
