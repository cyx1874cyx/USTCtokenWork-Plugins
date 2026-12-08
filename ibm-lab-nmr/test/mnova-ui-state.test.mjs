import assert from "node:assert/strict";
import { test } from "node:test";
import { MNOVA_STATUS_PATH } from "../lib/mnova-detect.js";
import { MNOVA_STATUS_URL, mnovaActionDisabled, mnovaDiagnosticMeta, mnovaGuideLink, mnovaUiState } from "../client/src/mnova-state.js";

function report(level, capabilities, extra = {}) {
	return {
		ok: true,
		level,
		mnova: { version: "15.0.0.34764" },
		bridge: { syntheticBridge: level === "ready" },
		capabilities: {
			viewExisting: true,
			viewSimulationArtifacts: true,
			simulateSettings: true,
			openMnova: level !== "degraded",
			runMnova: level !== "degraded",
			simulationLabel: level === "ready",
			...capabilities
		},
		issues: [],
		guidance: [],
		...extra
	};
}

test("客户端与服务端使用同一状态路由", () => {
	assert.equal(MNOVA_STATUS_URL, MNOVA_STATUS_PATH);
	assert.equal(MNOVA_STATUS_URL, "/api/lab-nmr-mnova-status");
});

test("就绪状态允许全部 Mnova 动作", () => {
	const state = mnovaUiState(report("ready"));	assert.equal(state.phase, "ready");
	assert.equal(state.degraded, false);
	assert.equal(state.canUseMnova, true);
	assert.equal(state.canSimulationLabel, true);
	assert.match(state.banner, /Mnova 已就绪/);
	assert.equal(mnovaActionDisabled(state, "openMnova"), false);
	assert.equal(mnovaActionDisabled(state, "simulationLabel"), false);
});

test("partial 保留 Mnova 但提示自动标峰受限", () => {
	const state = mnovaUiState(report("partial", { simulationLabel: false }));
	assert.equal(state.phase, "partial");
	assert.equal(state.degraded, false);
	assert.equal(state.canUseMnova, true);
	assert.equal(state.canSimulationLabel, false);
	assert.match(state.banner, /自动标峰受限/);
	assert.equal(mnovaActionDisabled(state, "openMnova"), false);
	assert.equal(mnovaActionDisabled(state, "simulationLabel"), true);
});

test("degraded 禁用 Mnova 动作但保留已有数据说明", () => {
	const state = mnovaUiState(report("degraded", { openMnova: false, runMnova: false, simulationLabel: false }));
	assert.equal(state.phase, "degraded");
	assert.equal(state.degraded, true);
	assert.equal(state.canUseMnova, false);
	assert.match(state.banner, /只读\/预览模式/);
	assert.match(state.detail, /仍可查看/);
	assert.equal(mnovaActionDisabled(state, "openMnova"), true);
});

test("深度自检失败展示错误但仍允许尝试 Mnova 动作", () => {
	const source = report("ready", {}, { bridge: { available: true, syntheticBridge: true, error: "mnova_status 超时" } });
	const state = mnovaUiState(source);
	assert.equal(state.phase, "partial");
	assert.equal(state.canUseMnova, true);
	assert.match(state.banner, /桥接自检失败/);
	assert.match(state.detail, /mnova_status 超时/);
	assert.equal(mnovaActionDisabled(state, "openMnova"), false);
});

test("检测失败按 unknown 处理，不禁用现有操作", () => {
	const loading = mnovaUiState(null);
	assert.equal(loading.phase, "loading");
	assert.equal(mnovaActionDisabled(loading, "openMnova"), false);
	const unknown = mnovaUiState(null, "接口超时");
	assert.equal(unknown.phase, "unknown");
	assert.equal(unknown.canUseMnova, true);
	assert.match(unknown.detail, /仍可尝试/);
	assert.equal(mnovaActionDisabled(unknown, "openMnova"), false);
	const failed = mnovaUiState({ ok: false, error: "service unavailable" });
	assert.equal(failed.phase, "unknown");
	assert.equal(failed.canUseMnova, true);
});

test("mnovaDiagnosticMeta 仅在异常/受限状态标记 hasProblem，忽略已知模拟谱标记限制", () => {
	assert.deepEqual(mnovaDiagnosticMeta(mnovaUiState(null)), { label: "Mnova 检测中", tone: "loading", hasProblem: false });
	assert.deepEqual(mnovaDiagnosticMeta(mnovaUiState(report("ready"))), { label: "Mnova 已连接", tone: "ready", hasProblem: false });
	assert.deepEqual(
		mnovaDiagnosticMeta(mnovaUiState(report("partial", { simulationLabel: false }, { issues: [{ code: "synthetic-bridge-missing", severity: "warning", message: "missing" }] }))),
		{ label: "Mnova 已连接", tone: "ready", hasProblem: false }
	);
	assert.deepEqual(
		mnovaDiagnosticMeta(mnovaUiState(report("ready", {}, { bridge: { available: true, syntheticBridge: true, error: "mnova_status 超时" } }))),
		{ label: "Mnova 部分可用", tone: "warn", hasProblem: true }
	);
	assert.deepEqual(mnovaDiagnosticMeta(mnovaUiState(report("degraded", { openMnova: false, runMnova: false, simulationLabel: false }))), { label: "Mnova 未连接", tone: "danger", hasProblem: true });
	assert.deepEqual(mnovaDiagnosticMeta(mnovaUiState(null, "超时")), { label: "Mnova 状态异常", tone: "danger", hasProblem: true });
});

test("mnovaGuideLink 仅在缺失 Mnova/桥接且配置官网地址时展示安全 https 链接", () => {
	const readyState = mnovaUiState(report("ready", {}, { docsUrl: "https://example.edu.cn/docs/mnova" }));
	assert.equal(mnovaGuideLink(readyState).visible, false);

	const degradedWithUrl = mnovaUiState(report("degraded", { openMnova: false, runMnova: false }, { docsUrl: "https://example.edu.cn/docs/mnova" }));
	const link = mnovaGuideLink(degradedWithUrl);
	assert.equal(link.visible, true);
	assert.equal(link.url, "https://example.edu.cn/docs/mnova");

	const degradedUnsafe = mnovaUiState(report("degraded", { openMnova: false }, { docsUrl: "javascript:alert(1)" }));
	assert.equal(mnovaGuideLink(degradedUnsafe).visible, false);
});
