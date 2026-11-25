/**
 * dsh-lab-agent: python environment management (pure logic).
 *
 * The vendored nature skills run their own python scripts (pdf parsing,
 * academic search, pptx generation). This module owns a pinned, managed
 * virtualenv at $DSH_HOME/lab-agent/.venv installed from a hash-pinned
 * requirements.lock — no system-site mutation, no auto-install at boot.
 *
 * Platform-aware (win32 venv layout and `py` launcher support).
 *
 * P1-2: unified Windows resolver. [resolvePythonExecutable] and
 * [pythonCandidates] give every consumer (RDKit / MarkItDown / nature
 * skills / Doctor) one deterministic resolution order:
 *   desktop/bundled: managed venv, then bundled python
 *   source/Linux install: managed venv → platform system python
 * A packaged desktop process must never silently escape to a system Python.
 */

import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { spawn } from "node:child_process";

/**
 * Seed the managed lock from the copy shipped inside the package. The
 * virtualenv is installed from this hash-pinned file; without it a fresh
 * profile has nothing to bootstrap from.
 */
export async function seedLockFile(lockFile, sourceLock) {
	if (existsSync(lockFile) && await sha256OfFile(lockFile) === await sha256OfFile(sourceLock)) return false;
	await mkdir(dirname(lockFile), { recursive: true });
	const temp = lockFile + "." + randomUUID() + ".tmp";
	await copyFile(sourceLock, temp);
	await rename(temp, lockFile);
	return true;
}

/** sha256 of a lock file — the pin the venv was installed from. */
export async function sha256OfFile(path) {
	const buffer = await readFile(path);
	return createHash("sha256").update(buffer).digest("hex");
}

export function venvPythonPath(venvDir, platform = process.platform) {
	return platform === "win32" ? join(venvDir, "Scripts", "python.exe") : join(venvDir, "bin", "python");
}

/** Locate a system python for creating the venv (prefers py launcher on win32). */
export function systemPythonCommand(platform = process.platform) {
	return platform === "win32" ? ["py", "-3"] : ["python3"];
}

/** Run a command, streaming output, resolving on exit code 0. */
export function runCommand(args, { cwd, env }) {
	return new Promise((resolve, reject) => {
		const child = spawn(args[0], args.slice(1), {
			cwd,
			env: { ...process.env, ...env },
			stdio: ["ignore", "inherit", "inherit"],
			windowsHide: true
		});
		child.on("error", reject);
		child.on("exit", (code, signal) => {
			if (code === 0) resolve();
			else reject(new Error(`command exited with ${signal ?? code}: ${args.join(" ")}`));
		});
	});
}

/** Synchronous-ish state probe: what exists where, and the lock's hash. */
export async function preflight({ venvDir, lockFile, platform = process.platform }) {
	const python = venvPythonPath(venvDir, platform);
	const lockExists = existsSync(lockFile);
	const venvExists = existsSync(python);
	const issues = [];
	if (!lockExists) issues.push(`missing lock file: ${lockFile}`);
	if (!venvExists) issues.push(`missing venv python: ${python}`);
	const lockHash = lockExists ? await sha256OfFile(lockFile) : undefined;
	return { venvDir, python, lockFile, lockExists, venvExists, lockHash, ok: issues.length === 0, issues };
}

/** Parse 'Python 3.12.10' → [3, 12]. */
export function parsePythonVersion(text) {
	const match = /Python\s+(\d+)\.(\d+)/.exec(text);
	if (!match) return undefined;
	return [Number(match[1]), Number(match[2])];
}

/**
 * Create the venv and install the pinned lock. Idempotent-ish: a venv whose
 * lock hash differs is reinstalled (pip install -r is incremental).
 */
export async function bootstrap({ venvDir, lockFile, platform = process.platform, basePython, pipArgs = [] }) {
	const state = await preflight({ venvDir, lockFile, platform });
	if (!state.lockExists) throw new Error(`cannot bootstrap python env: ${state.issues[0]}`);

	// Prefer the host's bundled interpreter (tokenworks ships DSH_OFFICE_PYTHON);
	// fall back to the platform launcher only when no bundled python is provided.
	const py = basePython ? [basePython] : platform === "win32" ? ["py", "-3.12"] : systemPythonCommand(platform);
	const sysVersion = await pythonVersionFrom(py, platform);
	const parsed = sysVersion ? parsePythonVersion(sysVersion) : undefined;
	// 0.5.4：lock 基准从 Python 3.11 升到 3.12（与 Linux 线 PYTHON_VERSION=3.12.11
	// 对齐）。区间两端都要提醒：3.11 装不上 pptx-cli（它要求 >=3.12），
	// 3.13+ 则可能还没有对应的 wheel。
	if (parsed && (parsed[0] !== 3 || parsed[1] < 12 || parsed[1] >= 13)) {
		console.warn(`WARNING: system python ${sysVersion} is outside the pinned range; the lock targets ` +
			"Python 3.12 (3.11 cannot install pptx-cli, 3.13+ may lack wheels) — expect possible build failures.");
	}

	const recreate = !state.venvExists || !(await pythonIsUsable(state.python, platform));
	if (recreate) {
		if (existsSync(venvDir)) {
			await rm(venvDir, { recursive: true, force: true });
			console.warn(`removed incomplete python venv: ${venvDir}`);
		}
		await runCommand([...py, "-m", "venv", venvDir], {});
	}
	await runCommand([venvPythonPath(venvDir, platform), "-m", "pip", "install", "--disable-pip-version-check", ...pipArgs, "-r", lockFile], {});
	return await preflight({ venvDir, lockFile, platform });
}

/** A version-only probe can succeed even when a venv has a broken stdlib path. */
async function pythonIsUsable(python, platform) {
	try {
		const child = spawn(python, ["-I", "-c", "import encodings, sys; assert sys.prefix"], {
			stdio: "ignore",
			windowsHide: true
		});
		await new Promise((resolve, reject) => {
			child.on("error", reject);
			child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("python stdlib probe failed"))));
		});
		return true;
	} catch {
		return false;
	}
}

/** Run a python command and return its version line ('' when unavailable). */
async function pythonVersionFrom(args, platform) {
	try {
		const child = spawn(args[0], [...args.slice(1), "--version"], {
			stdio: ["ignore", "pipe", "pipe"],
			windowsHide: true
		});
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => (stdout += chunk));
		child.stderr.on("data", (chunk) => (stderr += chunk));
		await new Promise((resolve, reject) => {
			child.on("error", reject);
			child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("python --version failed"))));
		});
		return (stdout || stderr).trim();
	} catch {
		return "";
	}
}

/** Report the venv's python version (null when the venv does not exist). */
export async function pythonVersion(venvDir, platform = process.platform) {
	const python = venvPythonPath(venvDir, platform);
	if (!existsSync(python)) return null;
	const { stdout, stderr } = await new Promise((resolve, reject) => {
		const child = spawn(python, ["--version"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk) => (stdout += chunk));
		child.stderr.on("data", (chunk) => (stderr += chunk));
		child.on("error", reject);
		child.on("exit", (code) => (code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`python --version failed: ${stderr || stdout}`))));
	});
	return (stdout || stderr).trim();
}

/**
 * P1-2：统一 Python Resolver 的候选解释器序列（高→低优先级）。
 *
 *   1. managed venv python（存在时）
 *   2. bundled Python（桌面壳指定的基础解释器）
 *   3. 宿主 Office Python（DSH_OFFICE_PYTHON，词元工坊）
 *   4. win32: py -3.12 → py -3 → python.exe；unix: python3
 *
 * 每个候选形如 `{ command: string[], source }`，command 可直接作为
 * `spawn(...command, args)` 的前缀（py launcher 需要多 token 表达）。
 */

/**
 * 桌面打包环境注入的捆绑 Python（Rust 启动 DSH 子进程时设置
 * IBM_LAB_AGENT_BUNDLED_PYTHON 环境变量）。只要变量已设置就返回该路径；
 * 即使文件损坏/缺失也不能隐式回退到系统 Python。
 *
 * 词元工坊宿主提供的 DSH_OFFICE_PYTHON 不是 iBM 的隔离边界，而是宿主的通用
 * Office Python，所以单独走 officePythonFromEnv，允许受管 venv 优先。
 */
export function bundledPythonFromEnv(env = process.env) {
	return env.IBM_LAB_AGENT_BUNDLED_PYTHON || undefined;
}

/** 宿主自带的 Office Python（词元工坊），作为受管 venv 缺失时的基础解释器。 */
export function officePythonFromEnv(env = process.env) {
	return env.DSH_OFFICE_PYTHON || undefined;
}

export function pythonCandidates({ venvPython, bundledPython, officePython, platform = process.platform, allowSystemFallback } = {}) {
	const candidates = [];
	if (venvPython && existsSync(venvPython)) candidates.push({ command: [venvPython], source: "venv" });
	// After the managed venv, the launcher may supply its base Python. In that
	// environment the bundled interpreter is an isolation boundary, not merely
	// a preference: falling through to py/python would make results depend on
	// arbitrary user installations and could load unpinned packages.
	if (bundledPython) {
		if (existsSync(bundledPython)) candidates.push({ command: [bundledPython], source: "bundled" });
		if (allowSystemFallback !== true) return candidates;
	}
	if (officePython && existsSync(officePython)) candidates.push({ command: [officePython], source: "office" });
	if (platform === "win32") {
		candidates.push({ command: ["py", "-3.12"], source: "py" });
		candidates.push({ command: ["py", "-3"], source: "py" });
		candidates.push({ command: ["python"], source: "python" });
	} else {
		candidates.push({ command: ["python3"], source: "python3" });
	}
	return candidates;
}

/**
 * P1-2：统一 Python Resolver。
 * 返回第一个版本可用的候选 `{ command, source, version }`；
 * 全部不可用时返回 `{ command: null, source: "unavailable", version: "" }`。
 * Windows 上绝不回退到不存在的 "python3"；Store alias（python.exe）的
 * 非零退出码会被 [pythonVersionFrom] 过滤，不会误判为已安装。
 * 桌面打包环境自动纳入 bundled Python（默认参数读取环境变量）。
 */
export async function resolvePythonExecutable({ venvPython, bundledPython = bundledPythonFromEnv(), officePython = officePythonFromEnv(), platform = process.platform, allowSystemFallback } = {}) {
	for (const candidate of pythonCandidates({ venvPython, bundledPython, officePython, platform, allowSystemFallback })) {
		const version = await pythonVersionFrom(candidate.command, platform);
		if (version) return { ...candidate, version };
	}
	return { command: null, source: "unavailable", version: "" };
}

/**
 * Python 环境聚合状态（供 Doctor 一屏展示）：venv 路径/存在/版本、
 * lock 存在/hash、统一 resolver 结果。检测只读，不修改任何内容。
 */
export async function pythonEnvironmentStatus({ venvDir, lockFile, bundledPython, officePython, platform = process.platform } = {}) {
	const venvPython = venvDir ? venvPythonPath(venvDir, platform) : undefined;
	const venvExists = venvPython ? existsSync(venvPython) : false;
	const lockExists = lockFile ? existsSync(lockFile) : false;
	const [venvVersion, lockHash, resolved] = await Promise.all([
		venvExists ? pythonVersion(venvDir, platform) : null,
		lockExists ? sha256OfFile(lockFile) : undefined,
		resolvePythonExecutable({ venvPython, bundledPython, officePython, platform })
	]);
	return {
		venv: { dir: venvDir ?? null, python: venvPython ?? null, exists: venvExists, version: venvVersion },
		lock: { file: lockFile ?? null, exists: lockExists, hash: lockHash ?? null },
		resolved,
		available: resolved.source !== "unavailable",
		summary: resolved.source === "unavailable"
			? "未找到可用 Python（无 venv，且 py/python 均不可用）"
			: `${resolved.version}（${resolved.source}）`
	};
}
