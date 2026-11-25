/**
 * dsh-lab-agent: python environment service (Cordis host service).
 *
 * Provides `ctx.labPython`: preflight + bootstrap of the pinned venv for
 * nature skill scripts. The lock ships with the package and is seeded into the
 * DSH home on first use; `ibmRuntime` calls [ensure] once at startup so the
 * pinned dependencies are installed without a separate installer step.
 */

import { Service } from "@deepseek-ai/cordis";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as py from "../src/python-env.js";
import { applyMarkitdownPatch, MARKITDOWN_PATCH_VERSION } from "../src/markitdown-patch.js";

/** Lock shipped with the package; copied into the DSH home on first use. */
const PACKAGED_LOCK = fileURLToPath(new URL("../python/requirements.lock", import.meta.url));
/** markitdown 格式依赖（本体另行 --no-deps 安装并打补丁）。 */
const PACKAGED_MARKITDOWN_LOCK = fileURLToPath(new URL("../python/requirements-markitdown.lock", import.meta.url));
/** Marker recording the lock hash a venv was successfully installed from. */
const wheelhouse = fileURLToPath(new URL("../python/wheels/win-AMD64-cp312", import.meta.url));
const pipArgs = process.platform === "win32" && process.arch === "x64" ? ["--no-index", "--find-links", wheelhouse] : [];
const checkScript = fileURLToPath(new URL("../python/check_environment.py", import.meta.url));
const READY_MARKER = ".ibm-ready";

/**
 * VC++ 运行库：onnxruntime 1.30（rapidocr-onnxruntime 的 OCR 后端）由 VS2022
 * 构建，依赖 14.4x 的 MSVCP140。系统只装 14.29 时 `import onnxruntime` 会崩溃，
 * 因此随包携带并在 venv 就绪后复制到解释器目录与 onnxruntime 的 capi 目录。
 */
const PACKAGED_VCRT = fileURLToPath(new URL("../python/vcrt/x64", import.meta.url));
const VC_RUNTIME_DLLS = [
	"msvcp140.dll",
	"msvcp140_1.dll",
	"msvcp140_2.dll",
	"msvcp140_atomic_wait.dll",
	"msvcp140_codecvt_ids.dll",
	"concrt140.dll",
	"vcruntime140.dll",
	"vcruntime140_1.dll",
	"vcruntime140_threads.dll"
];

async function installVCRuntime(venvDir) {
	if (process.platform !== "win32") return;
	const targets = [
		join(venvDir, "Scripts"),
		join(venvDir, "Lib", "site-packages", "onnxruntime", "capi")
	];
	for (const target of targets) {
		if (!existsSync(target)) continue;
		for (const name of VC_RUNTIME_DLLS) {
			const source = join(PACKAGED_VCRT, name);
			if (!existsSync(source)) continue;
			try {
				await copyFile(source, join(target, name));
			} catch (error) {
				console.warn(`[iBM Lab] VC runtime install failed (${name} -> ${target}): ${error?.message ?? error}`);
			}
		}
	}
}

const LOCATE_MARKITDOWN = [
	"import os, site",
	"candidates = [os.path.join(root, 'markitdown', '_markitdown.py') for root in site.getsitepackages()]",
	"try:",
	"    candidates.append(os.path.join(site.getusersitepackages(), 'markitdown', '_markitdown.py'))",
	"except Exception:",
	"    pass",
	"print(next((p for p in candidates if os.path.exists(p)), ''))"
].join("\n");

function capture(args) {
	return new Promise((resolve, reject) => {
		const child = spawn(args[0], args.slice(1), { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
		let out = "", err = "";
		child.stderr.on("data", chunk => { err = (err + chunk).slice(-3000); });
		child.stdout.on("data", (chunk) => (out += chunk));
		child.on("error", reject);
		child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`command failed (${code}): ${args.join(" ")} ${err}`))));
	});
}

export class LabPythonService extends Service {
	/** @param config {{ venvDir?: string, lockFile?: string }} */
	constructor(ctx, config = {}) {
		super(ctx, "labPython");
		this.config = config;
	}

	// public (not #private): Cordis proxies method calls with shadow receivers
	paths() {
		const venvDir = this.config.venvDir;
		const lockFile = this.config.lockFile;
		if (!venvDir || !lockFile) throw new Error("labPython requires venvDir and lockFile (config or arguments)");
		return { venvDir, lockFile };
	}

	async prepare() {
		const paths = this.paths();
		await py.seedLockFile(paths.lockFile, PACKAGED_LOCK);
		return paths;
	}

	/** Probe venv/lock state (seeds the shipped lock when the home copy is absent). */
	async preflight() {
		return await py.preflight(await this.prepare());
	}

	/** Create the venv and install the pinned lock. */
	async bootstrap(repair = false) {
		const paths = await this.prepare();
		const basePython = py.bundledPythonFromEnv() ?? py.officePythonFromEnv();
		return await py.bootstrap({ ...paths, basePython, pipArgs: repair ? [...pipArgs, "--force-reinstall"] : pipArgs });
	}

	/**
	 * markitdown 三步安装（格式依赖 → 本体 --no-deps → magika 可选补丁）。
	 * 失败只告警：核心文献功能不依赖它，下次启动会重试。
	 */
	async installMarkitdown({ venvDir }, repair) {
		const python = py.venvPythonPath(venvDir);
		try {
			await py.runCommand([python, "-m", "pip", "install", "--disable-pip-version-check", ...pipArgs, ...(repair ? ["--force-reinstall"] : []), "-r", PACKAGED_MARKITDOWN_LOCK], {});
			await py.runCommand([python, "-m", "pip", "install", "--disable-pip-version-check", ...pipArgs, "--force-reinstall", "--no-deps", `markitdown==${MARKITDOWN_PATCH_VERSION}`], {});
			const target = (await capture([python, "-I", "-X", "utf8", "-c", LOCATE_MARKITDOWN])).trim();
			if (!target) throw new Error("找不到 markitdown/_markitdown.py");
			const source = await readFile(target, "utf8");
			const patched = applyMarkitdownPatch(source);
			if (patched !== source) await writeFile(target, patched, "utf8");
			await py.runCommand([python, "-c", "import markitdown; markitdown.MarkItDown()"], {});
			return true;
		} catch (error) {
			throw new Error(`MarkItDown 安装失败（${python}）：${error.message}`, { cause: error });
		}
	}

	async ensure() {
		const paths = await this.prepare();
		const state = await py.preflight(paths);
		const marker = join(paths.venvDir, READY_MARKER);
		const formatHash = await py.sha256OfFile(PACKAGED_MARKITDOWN_LOCK);
		const fingerprint = [state.lockHash, formatHash, MARKITDOWN_PATCH_VERSION].join(":");
		const recorded = existsSync(marker) ? (await readFile(marker, "utf8")).trim() : "";
		const verify = async () => JSON.parse(await capture([state.python, "-I", "-X", "utf8", checkScript]));
		const previouslyReady = state.venvExists && recorded === fingerprint;
		if (previouslyReady) {
			try {
				const inventory = await verify();
				return { ...state, inventory, bootstrapped: false };
			} catch {
				// Restore missing dependencies even when a previous install wrote a marker.
			}
		}
		const next = await this.bootstrap(previouslyReady);
		await installVCRuntime(paths.venvDir);
		await this.installMarkitdown(paths, previouslyReady);
		const inventory = await verify();
		await writeFile(marker, fingerprint + "\n");
		return { ...next, inventory, bootstrapped: true, markitdownInstalled: true };
	}

	/** The venv's python version, or null when the venv does not exist. */
	async pythonVersion() {
		return await py.pythonVersion(this.paths().venvDir);
	}
}

export default LabPythonService;
