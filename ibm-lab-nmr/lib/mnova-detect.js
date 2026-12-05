/**
 * Mnova 桌面环境检测（D4，只读）。
 *
 * 目标：面板打开时快速给出「Mnova / Python 桥 / 合成桥」三件事的状态，
 * 缺失时提供定位指引；深度测试只执行 mnova_status，不启动 Mnova 分析。
 *
 * 本文件只包含可注入、可单测的判断逻辑；真实进程探测在 mnova-status.js。
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MNOVA_STATUS_PATH = "/api/lab-nmr-mnova-status";
export const MNOVA_STATUS_SCHEMA = "ibm-lab-nmr/mnova-status/v1";
export const SYNTHETIC_BRIDGE_MARKER = "IBM_SYNTHETIC_FID_BRIDGE_V1";

const WINDOWS_MNOVA_SUBPATH = ["Mestrelab Research S.L", "MestReNova", "MestReNova.exe"];
const VENDOR_BRIDGE = fileURLToPath(new URL("../vendor/mnova-mcp/src/mnova_mcp/assets/bridge.qs", import.meta.url));

/** 常见安装位置（不扫描磁盘，只做确定路径检查）。 */
export function mnovaExecutableCandidates({ env = process.env, platform = process.platform } = {}) {
	const candidates = [];
	const push = (path, source) => {
		if (typeof path !== "string" || !path.trim()) return;
		if (!candidates.some((item) => item.path.toLowerCase() === path.toLowerCase())) candidates.push({ path, source });
	};
	push(env.MNOVA_EXE, "MNOVA_EXE");
	push(env.IBM_MNOVA_EXE, "IBM_MNOVA_EXE");
	if (platform === "win32") {
		for (const key of ["ProgramFiles", "ProgramFiles(x86)", "C:/Program Files"]) {
			const root = key === "C:/Program Files" ? key : env[key];
			if (root) push(join(root, ...WINDOWS_MNOVA_SUBPATH), key === "C:/Program Files" ? "default" : key);
		}
		// 与母包 electron-next/mnova-open.mjs 保持一致：PATH 中的安装目录也属于
		// 受支持的安装方式，不能因为未配置 MNOVA_EXE 就误报缺失。
		for (const root of String(env.PATH || env.Path || "").split(";")) {
			if (root.trim()) push(join(root.trim(), "MestReNova.exe"), "PATH");
		}
	}
	return candidates;
}

export function findMnovaExecutable({ env = process.env, platform = process.platform, exists = existsSync } = {}) {
	return mnovaExecutableCandidates({ env, platform }).find((item) => exists(item.path));
}

/** bridge.qs 的已知能力（合成桥标记），不依赖 Python。 */
export function inspectMnovaBridgeAsset({ env = process.env, exists = existsSync, read = readFileSync } = {}) {
	const candidates = [env.MNOVA_MCP_BRIDGE_SCRIPT, VENDOR_BRIDGE].filter((item) => typeof item === "string" && item.trim());
	const bridgePath = candidates.find((item) => exists(item));
	if (!bridgePath) return { path: null, syntheticBridge: false, error: "未找到 bridge.qs" };
	try {
		return { path: bridgePath, syntheticBridge: String(read(bridgePath, "utf8")).includes(SYNTHETIC_BRIDGE_MARKER) };
	} catch (error) {
		return { path: bridgePath, syntheticBridge: false, error: error.message };
	}
}

function issue(code, severity, message) {
	return { code, severity, message };
}

/**
 * 纯函数：把安装、桥接与已知限制整理成前端可直接渲染的状态。
 * @returns {object} 面板状态 + 能力矩阵 + 指引 + 问题列表
 */
export function buildMnovaReport({ platform = process.platform, mnova = {}, bridge = {}, checkedAt = new Date().toISOString() } = {}) {
	const installed = mnova.installed === true;
	const bridgeAvailable = bridge.available === true;
	const desktop = platform === "win32";
	const ready = desktop && installed && bridgeAvailable;
	const syntheticBridge = bridge.syntheticBridge === true;
	const issues = [];
	const guidance = [];

	if (!desktop) {
		issues.push(issue("platform-unsupported", "error", "Mnova 桌面桥只支持 Windows；当前平台无法启动 MestReNova。"));
	}
	if (!installed) {
		issues.push(issue("mnova-missing", "error", "未检测到 MestReNova。"));
		guidance.push("安装 MestReNova 15 到默认目录 C:\\Program Files\\Mestrelab Research S.L\\MestReNova，或在环境变量 MNOVA_EXE 中填写 MestReNova.exe 的完整路径。");
	} else {
		guidance.push(`已检测到 Mnova：${mnova.path}${mnova.version ? `（${mnova.version}）` : ""}。`);
	}
	if (!bridgeAvailable) {
		issues.push(issue("bridge-missing", "error", "未找到可导入 mnova_mcp 的 Python。"));
		guidance.push("确认 Python 3.11/3.12 已安装 mnova-mcp，并在启动宿主的环境中设置 MNOVA_MCP_WORKSPACE / 项目工作区；点击「测试桥接」可查看探测细节。");
	} else if (bridge.error) {
		// 浅检测能 import 但深度自检失败时必须显式展示，不能继续只报「Mnova 可用」。
		issues.push(issue("bridge-test-failed", "error", `桥接深度测试失败：${bridge.error}`));
		guidance.push("检查 mnova_mcp 版本与 Mnova 安装是否匹配，或在本机终端执行 mnova_status 查看完整错误；修复后点击「重新检测」。");
	}
	if (bridgeAvailable && bridge.probeRuntime === false) {
		issues.push(issue("probe-runtime-missing", "warning", "mnova-mcp 0.3.1 未提供 runner.probe_runtime，当前使用只读兼容层（status + 数据集解析）。"));
	}
	if (bridge.syntheticBridge === false) {
		issues.push(issue("synthetic-bridge-missing", "warning", "bridge.qs 未包含 IBM_SYNTHETIC_FID_BRIDGE_V1；模拟谱自动标峰不可用。"));
	}
	guidance.push("没有 Mnova 时仍可查看已有核磁条目、结构、报告与模拟谱记录；模拟设置可打开，但生成合成 FID、标峰和打开 .mnova 需要 Mnova。");
	if (!ready) guidance.push("修复后点击「重新检测」；仍失败可先打开「测试桥接」记录具体错误。");

	const level = !ready ? "degraded" : (bridge.error || !syntheticBridge) ? "partial" : "ready";
	return {
		ok: true,
		schema: MNOVA_STATUS_SCHEMA,
		checkedAt,
		platform,
		desktop,
		level,
		degraded: !ready,
		mnova: {
			installed,
			path: mnova.path ?? null,
			version: mnova.version ?? null
		},
		bridge: {
			available: bridgeAvailable,
			python: bridge.python ?? null,
			probeRuntime: bridge.probeRuntime ?? null,
			syntheticBridge,
			bridgePath: bridge.bridgePath ?? null,
			error: bridge.error ?? null
		},
		capabilities: {
			viewExisting: true,
			viewSimulationArtifacts: true,
			simulateSettings: true,
			openMnova: ready,
			runMnova: ready,
			simulationLabel: ready && syntheticBridge
		},
		issues,
		guidance
	};
}
