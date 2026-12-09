import assert from "node:assert/strict";
import { test } from "node:test";
import {
	MNOVA_STATUS_PATH,
	SYNTHETIC_BRIDGE_MARKER,
	buildMnovaReport,
	findMnovaExecutable,
	inspectMnovaBridgeAsset,
	mnovaExecutableCandidates
} from "../lib/mnova-detect.js";

test("Mnova 安装路径候选包含环境变量与 Program Files", () => {
	const candidates = mnovaExecutableCandidates({
		platform: "win32",
		env: {
			MNOVA_EXE: "D:/Mnova/MestReNova.exe",
			ProgramFiles: "C:/Program Files",
			"ProgramFiles(x86)": "C:/Program Files (x86)"
		}
	});
	const paths = candidates.map((item) => item.path.replaceAll("\\", "/"));
	assert.ok(paths.includes("D:/Mnova/MestReNova.exe"));
	assert.ok(paths.includes("C:/Program Files/Mestrelab Research S.L/MestReNova/MestReNova.exe"));
	assert.ok(paths.includes("C:/Program Files (x86)/Mestrelab Research S.L/MestReNova/MestReNova.exe"));
	assert.equal(findMnovaExecutable({ platform: "win32", env: { MNOVA_EXE: "D:/Mnova/MestReNova.exe" }, exists: (path) => path === "D:/Mnova/MestReNova.exe" })?.source, "MNOVA_EXE");
	assert.equal(findMnovaExecutable({ platform: "linux", env: {}, exists: () => false }), undefined);
});

test("PATH 安装与默认 Program Files 也能被识别（与母包启动逻辑一致）", () => {
	const env = { PATH: "C:/Tools/bin;C:/Apps/MestReNova", Path: "D:/Other" };
	const candidates = mnovaExecutableCandidates({ platform: "win32", env });
	const paths = candidates.map((item) => item.path.replaceAll("\\", "/"));
	assert.ok(paths.includes("C:/Apps/MestReNova/MestReNova.exe"));
	assert.ok(paths.includes("C:/Program Files/Mestrelab Research S.L/MestReNova/MestReNova.exe"));
	assert.equal(findMnovaExecutable({
		platform: "win32",
		env,
		exists: (path) => path.replaceAll("\\", "/") === "C:/Apps/MestReNova/MestReNova.exe"
	})?.source, "PATH");
});

test("bridge.qs 合成桥标记可独立检测", () => {
	const withMarker = inspectMnovaBridgeAsset({
		env: { MNOVA_MCP_BRIDGE_SCRIPT: "C:/bridge.qs" },
		exists: (path) => path === "C:/bridge.qs",
		read: () => `// ${SYNTHETIC_BRIDGE_MARKER}\n`
	});
	assert.equal(withMarker.syntheticBridge, true);
	const withoutMarker = inspectMnovaBridgeAsset({
		env: { MNOVA_MCP_BRIDGE_SCRIPT: "C:/bridge.qs" },
		exists: () => true,
		read: () => "// legacy\n"
	});
	assert.equal(withoutMarker.syntheticBridge, false);
	assert.equal(inspectMnovaBridgeAsset({ env: {}, exists: () => false }).path, null);
});

test("Mnova 就绪时能力全开且无问题", () => {
	const report = buildMnovaReport({
		platform: "win32",
		mnova: { installed: true, path: "C:/MestReNova.exe", version: "15.0.0.34764" },
		bridge: { available: true, probeRuntime: true, syntheticBridge: true, python: { executable: "C:/python.exe" } }
	});
	assert.equal(report.level, "ready");
	assert.equal(report.degraded, false);
	assert.deepEqual(report.capabilities, {
		viewExisting: true,
		viewSimulationArtifacts: true,
		simulateSettings: true,
		openMnova: true,
		runMnova: true,
		simulationLabel: true
	});
	assert.deepEqual(report.issues, []);
	assert.equal(report.schema, "ibm-lab-nmr/mnova-status/v1");
	assert.equal(MNOVA_STATUS_PATH, "/api/lab-nmr-mnova-status");
});

test("缺合成桥时降为 partial，但 Mnova 仍可用", () => {
	const report = buildMnovaReport({
		platform: "win32",
		mnova: { installed: true, path: "C:/MestReNova.exe" },
		bridge: { available: true, probeRuntime: false, syntheticBridge: false }
	});
	assert.equal(report.level, "partial");
	assert.equal(report.degraded, false);
	assert.equal(report.capabilities.openMnova, true);
	assert.equal(report.capabilities.simulationLabel, false);
	const codes = report.issues.map((item) => item.code);
	assert.ok(!codes.includes("probe-runtime-missing"));
	assert.ok(codes.includes("synthetic-bridge-missing"));
});

test("深度自检失败会显式进入 partial 并列出错误", () => {
	const report = buildMnovaReport({
		platform: "win32",
		mnova: { installed: true, path: "C:/MestReNova.exe" },
		bridge: { available: true, probeRuntime: false, syntheticBridge: true, error: "mnova_status 超时" }
	});
	assert.equal(report.level, "partial");
	assert.equal(report.capabilities.openMnova, true);
	assert.equal(report.capabilities.simulationLabel, true);
	assert.ok(report.issues.some((item) => item.code === "bridge-test-failed" && item.message.includes("mnova_status 超时")));
	assert.ok(report.guidance.some((line) => line.includes("mnova_status")));
});

test("缺 Mnova/桥接时降级，但保留已有数据与模拟设置", () => {
	const report = buildMnovaReport({
		platform: "win32",
		mnova: { installed: false },
		bridge: { available: false, syntheticBridge: false, error: "mnova_mcp missing" }
	});
	assert.equal(report.level, "degraded");
	assert.equal(report.degraded, true);
	assert.equal(report.capabilities.viewExisting, true);
	assert.equal(report.capabilities.viewSimulationArtifacts, true);
	assert.equal(report.capabilities.simulateSettings, true);
	assert.equal(report.capabilities.openMnova, false);
	assert.equal(report.capabilities.simulationLabel, false);
	assert.ok(report.issues.some((item) => item.code === "mnova-missing"));
	assert.ok(report.issues.some((item) => item.code === "bridge-missing"));
	assert.ok(report.guidance.some((line) => line.includes("MNOVA_EXE")));
	assert.ok(report.guidance.some((line) => line.includes("仍可查看已有核磁条目")));
});

test("非 Windows 平台明确不支持", () => {
	const report = buildMnovaReport({ platform: "linux", mnova: { installed: false }, bridge: { available: false } });
	assert.equal(report.desktop, false);
	assert.equal(report.level, "degraded");
	assert.ok(report.issues.some((item) => item.code === "platform-unsupported"));
});
