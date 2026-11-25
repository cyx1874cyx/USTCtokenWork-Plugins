#!/usr/bin/env node
/**
 * dsh-lab-agent: 环境自检（lab doctor）。
 *
 * 一次性输出科研工作台所需 Python 环境的完整状态：
 *   - Python 版本与 pip 管理策略（PEP 668）
 *   - markitdown / PyMuPDF / python-pptx 可用性（含用户级 ~/.local 路径）
 *   - PDF 渲染器（pdftoppm / ghostscript / mutool）与 venv 组件（ensurepip）
 *   - 修复建议（缺失项给出安装命令）
 *
 * Usage: node scripts/lab-doctor.mjs [--python <cmd>] [--json]
 */

import { spawn } from "node:child_process";
import { describeApplications } from "../lib/applications/registry.js";

import { resolveAgentRuntime } from "../src/lab-runtime.js";
import { fileURLToPath } from "node:url";

const pythonArgv = process.argv.includes("--python")
	? [process.argv[process.argv.indexOf("--python") + 1]]
	: (await resolveAgentRuntime()).python.argv;
const python = pythonArgv[0];
if (!python) throw new Error("未找到科研 Python，请检查宿主运行时及 DSH_HOME。");
const asJson = process.argv.includes("--json");

function probePython(code) {
	return new Promise((resolve2) => {
		const child = spawn(python, [...pythonArgv.slice(1), "-I", "-X", "utf8", "-c", code], { stdio: ["ignore", "pipe", "pipe"] });
		let out = "";
		let err = "";
		child.stdout.on("data", (c) => (out += c));
		child.stderr.on("data", (c) => (err += c));
		child.on("error", (e) => resolve2({ ok: false, out, err: e.message }));
		child.on("close", (code) => resolve2({ ok: code === 0, out: out.trim(), err: err.trim() }));
	});
}

function probeBin(name) {
	return new Promise((resolve2) => {
		const child = spawn(process.platform === "win32" ? "where.exe" : "which", [name], { stdio: ["ignore", "pipe", "pipe"] });
		child.on("error", () => resolve2(false));
		child.on("close", (code) => resolve2(code === 0));
	});
}

async function main() {
	const report = {
		python: { command: python },
		pip: {},
		packages: {},
		renderers: {},
		venv: {},
		// 外部应用（Mnova / Origin）：哪些在当前形态下可用，以及为什么不可用。
		// 由 lib/applications/registry.js 的 availableOn 决定，不做形态条件分支。
		applications: describeApplications(),
		fixes: []
	};

	const ver = await probePython("import sys; print(sys.version.split()[0])");
	report.python.version = ver.ok ? ver.out : `unavailable (${ver.err})`;

	// pip 可用性与 PEP 668
	const pip = await probePython("import pip; print(pip.__version__)");
	report.pip.version = pip.ok ? pip.out : "not available";
	// PEP 668: EXTERNALLY-MANAGED 文件存在
	const pep668file = await probePython(`
import sys, os, sysconfig
p = os.path.join(sysconfig.get_paths().get("stdlib",""), "EXTERNALLY-MANAGED")
print("yes" if os.path.exists(p) else "no")
`);
	report.pip.pep668 = pep668file.ok && pep668file.out === "yes" ? "yes (externally-managed; need --break-system-packages or --user)" : "no";
	if (report.pip.pep668 !== "no") report.fixes.push("系统 pip 受 PEP 668 保护；用户级安装请用：python3 -m pip install --user --break-system-packages <pkg>");

	const checker = fileURLToPath(new URL("../python/check_environment.py", import.meta.url));
	const inventory = await probePython(`import runpy; print(__import__("json").dumps(runpy.run_path(${JSON.stringify(checker)})["inventory"]()))`);
	if (inventory.ok) {
		const { modules, pins, optional, errors } = JSON.parse(inventory.out);
		report.packages = modules;
		report.pins = pins;
		report.optional = optional;
		report.fixes.push(...errors);
	} else {
		report.fixes.push(inventory.err || "Python dependency check failed");
	}

	// 渲染器
	for (const name of ["pdftoppm", "gs", "mutool", "magick", "soffice"]) {
		report.renderers[name] = (await probeBin(name)) ? "ok" : "missing";
	}
	if (report.renderers.pdftoppm === "missing" && report.renderers.gs === "missing" && !report.packages.pymupdf) {
		report.fixes.push("无 PDF 渲染器且无 PyMuPDF：配图渲染不可用。装 PyMuPDF（node scripts/install-pymupdf.mjs）或系统 pdftoppm/ghostscript");
	}

	// venv 组件（ensurepip）
	const venvOk = await probePython(`
import ensurepip, venv
print("ok")
`);
	report.venv.create = venvOk.ok && venvOk.out === "ok" ? "ok" : venvOk.out ?? "fail";
	if (report.venv.create !== "ok") report.fixes.push("venv 组件缺失（ensurepip 不可用）。Ubuntu/Debian: sudo apt install python3-venv；或直接用 --user --break-system-packages 装到用户级");

	// 输出
	if (asJson) {
		console.log(JSON.stringify(report, null, 2));
		return;
	}
	console.log("=== dsh-lab-agent 环境自检 ===");
	console.log(`Python      : ${report.python.command} ${report.python.version}`);
	console.log(`pip         : ${report.pip.version}  PEP668=${report.pip.pep668}`);
	console.log("");
	console.log("--- 关键包 ---");
	for (const [k, v] of Object.entries(report.packages)) console.log(`  ${k.padEnd(14)} ${v}`);
	console.log("");
	console.log("--- 可选集成 ---");
	for (const [name, found] of Object.entries(report.optional ?? {})) console.log(`  ${name}: ${found ? "已安装" : "未安装"}`);
	console.log("--- PDF 渲染器 ---");
	for (const [k, v] of Object.entries(report.renderers)) console.log(`  ${k.padEnd(14)} ${v}`);
	console.log("");
	console.log(`--- venv ---`);
	console.log(`  create      ${report.venv.create}`);
	console.log("");
	console.log(`--- 外部应用（形态：${report.applications.form}）---`);
	for (const app of report.applications.available) {
		console.log(`  ${app.appKey.padEnd(14)} 可用（${app.label}；启动方式 ${app.launch.kind}:${app.launch.module}）`);
	}
	for (const app of report.applications.unavailable) {
		console.log(`  ${app.appKey.padEnd(14)} 不可用（${app.reason}）`);
	}
	console.log("");
	if (report.fixes.length) {
		console.log("--- 建议修复 ---");
		for (const f of report.fixes) console.log(`  * ${f}`);
	} else {
		console.log("环境就绪，无缺失依赖。");
	}
}

main().catch((error) => {
	console.error(`lab-doctor failed: ${error.message}`);
	process.exit(1);
});
