/**
 * NMR 预检：定位同时具备 numpy/scipy/matplotlib/nmrglue 的 Python，并读取
 * FID 数据形状/采集参数。只读，不修改原始数据。
 *
 * 与母包 characterization-tool 的预检逻辑保持一致，但实现自包含；不 deep-import
 * 母包内部模块。
 */

import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, parse, relative } from "node:path";
import { venvPython } from "dsh-lab-agent/paths";
import { bundledPythonFromEnv, officePythonFromEnv, pythonCandidates } from "./python-tools.js";

export const NMR_PREFLIGHT_SCRIPT = String.raw`
import importlib, json, pathlib, sys
required = ["numpy", "scipy", "matplotlib", "nmrglue"]
versions = {}
for name in required:
    module = importlib.import_module(name)
    versions[name] = getattr(module, "__version__", "available")
root = pathlib.Path(sys.argv[1])
if root.is_file():
    root = root.parent
result = {"python": sys.executable, "version": sys.version.split()[0], "packages": versions, "vendor": "unknown"}
def proc_value(procpar, name):
    row = procpar.get(name, {})
    values = row.get("values", []) if isinstance(row, dict) else []
    return values[0] if values else None
if root.is_dir() and (root / "fid").exists() and (root / "procpar").exists():
    import nmrglue as ng
    dic, data = ng.varian.read(str(root))
    procpar = dic.get("procpar", {})
    result.update({"vendor": "varian-agilent", "data_shape": list(data.shape), "metadata": {key: proc_value(procpar, key) for key in ["np", "sw", "sfrq", "at", "d1", "nt", "tn", "solvent"]}})
elif root.is_dir() and ((root / "fid").exists() or (root / "ser").exists()) and (root / "acqus").exists():
    import nmrglue as ng
    dic, data = ng.bruker.read(str(root))
    acqus = dic.get("acqus", {})
    result.update({"vendor": "bruker", "data_shape": list(data.shape), "metadata": {key: acqus.get(key) for key in ["SW_h", "SFO1", "AQ", "D", "NS", "NUC1", "SOLVENT"]}})
print(json.dumps(result, ensure_ascii=False, default=str))
`;

export function runProbe(command, inputPath, timeoutMs = 30000, signal) {
	signal?.throwIfAborted();
	return new Promise((resolve) => {
		const child = spawn(command[0], [...command.slice(1), "-I", "-c", NMR_PREFLIGHT_SCRIPT, inputPath], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
		let stdout = "", stderr = "", settled = false;
		const finish = (value) => { if (settled) return; settled = true; clearTimeout(timer); signal?.removeEventListener("abort", abort); resolve(value); };
		const abort = () => { child.kill("SIGKILL"); finish({ ok: false, error: "分析已终止" }); };
		const timer = setTimeout(() => { child.kill("SIGKILL"); finish({ ok: false, error: `探测超时（${timeoutMs} ms）` }); }, timeoutMs);
		child.stdout.on("data", (chunk) => { stdout += chunk; });
		child.stderr.on("data", (chunk) => { stderr += chunk; });
		child.on("error", (error) => finish({ ok: false, error: error.message }));
		child.on("exit", (code) => {
			if (code !== 0) return finish({ ok: false, error: (stderr || stdout || `退出码 ${code}`).trim().slice(0, 1200) });
			try { finish({ ok: true, value: JSON.parse(stdout) }); }
			catch { finish({ ok: false, error: `探测输出不是 JSON：${(stdout || stderr).trim().slice(0, 1200)}` }); }
		});
		signal?.addEventListener("abort", abort, { once: true });
		if (signal?.aborted) abort();
	});
}

export function pathInside(root, path) {
	if (!root || !path) return false;
	const rel = relative(root, path);
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

export function datasetVenvCandidates(inputPath) {
	const suffix = process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"];
	const found = [];
	let cursor = existsSync(inputPath) && statSync(inputPath).isFile() ? dirname(inputPath) : inputPath;
	const filesystemRoot = parse(cursor).root;
	while (cursor && cursor !== filesystemRoot) {
		for (const name of [".venv", "venv", ".nmr_env"]) {
			const executable = join(cursor, name, ...suffix);
			if (existsSync(executable)) found.push({ command: [executable], source: `dataset-${name}` });
		}
		const parent = dirname(cursor);
		if (parent === cursor) break;
		cursor = parent;
	}
	return found;
}

/**
 * 找到第一个可用 Python 并执行预检。
 * @returns {{selected: {candidate: object, value: object}|null, attempts: object[]}}
 */
export async function probeNmrPython({ inputPath, signal, timeoutMs = 30000 } = {}) {
	const bundledPython = bundledPythonFromEnv();
	const candidates = [
		...(bundledPython ? [] : datasetVenvCandidates(inputPath)),
		...pythonCandidates({ venvPython: venvPython(), bundledPython, officePython: officePythonFromEnv() })
	].filter((candidate, index, all) => all.findIndex((item) => item.command.join("\0") === candidate.command.join("\0")) === index);
	const attempts = [];
	for (const candidate of candidates) {
		const result = await runProbe(candidate.command, inputPath, timeoutMs, signal);
		signal?.throwIfAborted();
		attempts.push({ source: candidate.source, command: candidate.command, ok: result.ok, error: result.error });
		if (result.ok) return { selected: { candidate, value: result.value }, attempts };
	}
	return { selected: null, attempts };
}
