/**
 * Mnova 状态到面板语义的纯映射（可在 Node 单测）。
 *
 * 关键约定：
 * - 检测失败（接口不可用/超时）按 unknown 处理，但不禁用现有数据操作；
 * - Mnova 或桥接缺失才进入 degraded，只禁用 Mnova 相关动作；
 * - bridge 缺合成标记时进入 partial：Mnova 可用，但模拟谱自动标峰不可用。
 */

export const MNOVA_STATUS_URL = "/api/lab-nmr-mnova-status";
/** 官网 Mnova 安装与桥接配置指引页预留入口（可通过服务端 report.docsUrl 或 globalThis.__IBM_LAB_DOCS__.mnovaSetupUrl 覆盖）。 */
export const MNOVA_SETUP_GUIDE_URL = "https://polyprodrug.icu/faq-nmr.html";

export function mnovaUiState(report, error = "") {
	if (!report) {
		const unknown = Boolean(error);
		return {
			phase: unknown ? "unknown" : "loading",
			degraded: false,
			canUseMnova: true,
			canSimulationLabel: true,
			level: unknown ? "unknown" : "loading",
			banner: unknown ? "无法检测本机 Mnova 状态" : "正在检测本机 Mnova…",
			detail: unknown ? `${error}；仍可尝试打开条目，失败时再按提示处理。` : "只读检测，不会启动 Mnova。",
			issues: [],
			guidance: [],
			report: null
		};
	}
	if (report.ok === false) {
		return {
			phase: "unknown",
			degraded: false,
			canUseMnova: true,
			canSimulationLabel: true,
			level: "unknown",
			banner: "无法检测本机 Mnova 状态",
			detail: `${report.error || error || "检测接口返回失败"}；仍可尝试打开条目，失败时再按提示处理。`,
			issues: [],
			guidance: [],
			report
		};
	}
	const capabilities = report.capabilities ?? {};
	const ready = capabilities.openMnova === true;
	const synthetic = report.bridge?.syntheticBridge === true;
	const bridgeError = report.bridge?.available === true && report.bridge?.error ? String(report.bridge.error) : "";
	const level = ready ? (bridgeError || !synthetic ? "partial" : "ready") : "degraded";
	const version = report.mnova?.version ? ` · ${report.mnova.version}` : "";
	return {
		phase: level,
		degraded: !ready,
		canUseMnova: ready,
		canSimulationLabel: ready && synthetic,
		level,
		banner: ready
			? bridgeError
				? `Mnova 可用${version}；桥接自检失败`
				: synthetic ? `Mnova 已就绪${version}` : `Mnova 可用${version}；模拟谱自动标峰受限`
			: "未检测到 Mnova 或 Python 桥接，当前为只读/预览模式",
		detail: ready
			? bridgeError
				? `${bridgeError}；仍可尝试已有操作，失败时按定位指引修复。`
				: "Mnova 处理、标峰、打开 .mnova 可用。"
			: "已有核磁条目、结构、报告与模拟谱记录仍可查看；安装 Mnova 和 mnova_mcp 后点击「重新检测」。",
		issues: Array.isArray(report.issues) ? report.issues : [],
		guidance: Array.isArray(report.guidance) ? report.guidance : [],
		report
	};
}

export function mnovaActionDisabled(state, capability = "openMnova") {
	if (!state || state.phase === "loading" || state.phase === "unknown") return false;
	if (capability === "simulationLabel") return state.canSimulationLabel !== true;
	return state.canUseMnova !== true;
}

export function mnovaDiagnosticMeta(state) {
	const phase = state?.phase ?? "loading";
	if (phase === "ready") {
		return { label: "Mnova 已连接", tone: "ready", hasProblem: false };
	}
	if (phase === "partial") {
		const issues = Array.isArray(state?.issues) ? state.issues : [];
		const hasBridgeError = Boolean(state?.report?.bridge?.error);
		const onlyKnownSyntheticLimitation = !hasBridgeError
			&& state?.canUseMnova === true
			&& (issues.length === 0 || issues.every((item) => item?.code === "synthetic-bridge-missing"));
		if (onlyKnownSyntheticLimitation) {
			return { label: "Mnova 已连接", tone: "ready", hasProblem: false };
		}
		return { label: "Mnova 部分可用", tone: "warn", hasProblem: true };
	}
	if (phase === "degraded") {
		return { label: "Mnova 未连接", tone: "danger", hasProblem: true };
	}
	if (phase === "unknown") {
		return { label: "Mnova 状态异常", tone: "danger", hasProblem: true };
	}
	return { label: "Mnova 检测中", tone: "loading", hasProblem: false };
}

/**
 * 预留官网指导页跳转解析：
 * 当用户未安装 Mnova 或桥接缺失/异常时显示跳转入口。
 * 优先级：overrides.url > report.docsUrl (服务端 env IBM_NMR_DOCS_URL) > globalThis.__IBM_LAB_DOCS__.mnovaSetupUrl > MNOVA_SETUP_GUIDE_URL。
 */
export function mnovaGuideLink(state, overrides = {}) {
	const phase = state?.phase ?? "loading";
	const issues = Array.isArray(state?.issues) ? state.issues : [];
	const hasBridgeError = Boolean(state?.report?.bridge?.error);
	const needsSetup = phase === "degraded"
		|| hasBridgeError
		|| issues.some((item) => item?.code && item.code !== "synthetic-bridge-missing");
	const raw = overrides.url
		?? state?.report?.docsUrl
		?? globalThis.__IBM_LAB_DOCS__?.mnovaSetupUrl
		?? MNOVA_SETUP_GUIDE_URL;
	const url = typeof raw === "string" && /^https?:\/\//i.test(raw.trim()) ? raw.trim() : "";
	return {
		visible: Boolean(needsSetup && url),
		needsSetup,
		url,
		label: "查看安装与配置指引 ↗"
	};
}
