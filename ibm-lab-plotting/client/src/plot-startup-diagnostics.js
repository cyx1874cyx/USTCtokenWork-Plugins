import { useEffect, useRef, useState } from 'react';
import { h } from 'dsh-lab-agent/client-sdk';

const STARTUP_CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

const STATUS_TEXT = { ready: '就绪', degraded: '部分可用', blocked: '不可用', unknown: '未检查' };
const BRIDGE_TEXT = { ready: '已连接', not_running: '未启动', port_occupied: '端口被占用', auth_failed: '认证失败', unhealthy: '连接异常', unknown: '未知' };
/** 官网 Origin 安装与桥接配置指引页预留入口（可通过服务端 report.docsUrl 或 globalThis.__IBM_LAB_DOCS__.originSetupUrl 覆盖）。 */
export const ORIGIN_SETUP_GUIDE_URL = 'https://polyprodrug.icu/faq-plotting.html';

function withTimeout(promise, timeoutMs) {
	if (!(timeoutMs > 0)) return promise;
	let timer;
	return Promise.race([
		promise,
		new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('启动诊断超时')), timeoutMs); })
	]).finally(() => clearTimeout(timer));
}

/** 把 E4 诊断报告或旧连接状态收敛成启动提示所需的最小结构。 */
export function normalizeStartupDiagnostics(result, { projectId = null, source = 'diagnostics' } = {}) {
	const report = result?.report ?? result;
	if (report?.diagnostic) return normalizeStartupDiagnostics(report.diagnostic, { projectId, source: 'diagnostics' });
	if (report && ['ready', 'degraded', 'blocked'].includes(report.status)) {
		return {
			projectId,
			source,
			status: report.status,
			ok: report.ok === true,
			summary: String(report.summary ?? STATUS_TEXT[report.status] ?? 'Origin 环境检查完成'),
			primaryIssue: report.primaryIssue ?? null,
			issues: Array.isArray(report.issues) ? report.issues : [],
			suggestions: Array.isArray(report.suggestions) ? report.suggestions.filter(Boolean).slice(0, 6) : [],
			checkedAt: report.checkedAt ?? null,
			origin: report.origin ?? null,
			python: report.python ?? null,
			bridge: report.bridge ?? null,
			docsUrl: report.docsUrl ?? null
		};
	}
	if (report && typeof report.connected === 'boolean') {
		const ready = report.connected === true;
		const blocked = report.connected === false && report.busy !== true;
		const status = ready ? 'ready' : blocked ? 'blocked' : 'degraded';
		return {
			projectId,
			source: 'connection',
			status,
			ok: ready,
			summary: ready
				? `Origin 已连接${report.bridgeVersion ? ` · 桥接 ${report.bridgeVersion}` : ''}`
				: report.busy
					? 'Origin 正在执行绘图任务，连接状态暂时无法确认'
					: `Origin 未连接${report.error ? `：${report.error}` : ''}`,
			primaryIssue: null,
			issues: [],
			suggestions: ready ? [] : report.busy ? ['等待当前绘图任务结束后重新检测。'] : ['打开 Origin 2025b 并启动 GUI 桥接服务，然后重新检测。'],
			checkedAt: report.checkedAt ?? null,
			origin: null,
			python: null,
			bridge: { state: ready ? 'ready' : 'unknown', bridgeVersion: report.bridgeVersion ?? null }
		};
	}
	return {
		projectId,
		source,
		status: 'unknown',
		ok: false,
		summary: report?.error ? `启动诊断未完成：${report.error}` : '尚未获得 Origin 环境状态',
		primaryIssue: null,
		issues: [],
		suggestions: ['稍后重新检测；若持续失败，请查看诊断与更新中的详细报告。'],
		checkedAt: report?.checkedAt ?? null,
		origin: null,
		python: null,
		bridge: null
	};
}

/**
 * 前端启动检测：优先调用 E4 的 `startOriginDiagnostics` 后端 RPC；
 * 宿主尚未暴露该 RPC 时退回到既有 `plot_origin_connection`，任何失败都只
 * 返回可展示的提示，不抛出、不阻塞绘图主流程。
 */
export async function loadPlotStartupDiagnostics({
	call,
	projectId,
	trigger = 'startup',
	timeoutMs = 15_000,
	invoke = null,
	useCache = true
} = {}) {
	const cacheKey = `${projectId ?? ''}:${trigger}`;
	if (useCache && STARTUP_CACHE.has(cacheKey)) {
		const cached = STARTUP_CACHE.get(cacheKey);
		if (Date.now() - cached.time < CACHE_TTL_MS) return cached.report;
	}
	const invokeCall = typeof invoke === 'function' ? invoke : call;
	if (typeof invokeCall !== 'function') return normalizeStartupDiagnostics(null, { projectId, source: 'unavailable' });
	const request = (method, args) => withTimeout(Promise.resolve().then(() => invokeCall(method, args)), timeoutMs);
	try {
		const report = await request('plot_origin_diagnostics', { request: { projectId, trigger } });
		const normalized = normalizeStartupDiagnostics(report, { projectId, source: 'diagnostics' });
		if (normalized.status !== 'unknown') {
			if (useCache) STARTUP_CACHE.set(cacheKey, { time: Date.now(), report: normalized });
			return normalized;
		}
	} catch {
		// 宿主尚未注册 E4 RPC；继续尝试已有的连接状态接口。
	}
	try {
		const connection = await request('plot_origin_connection', { request: { projectId, diagnostic: true } });
		const normalized = normalizeStartupDiagnostics(connection, { projectId, source: 'connection' });
		if (useCache) STARTUP_CACHE.set(cacheKey, { time: Date.now(), report: normalized });
		return normalized;
	} catch (reason) {
		const normalized = normalizeStartupDiagnostics({ error: String(reason?.message ?? reason) }, { projectId, source: 'error' });
		if (useCache) STARTUP_CACHE.set(cacheKey, { time: Date.now(), report: normalized });
		return normalized;
	}
}

export function clearPlotStartupDiagnosticsCache() {
	STARTUP_CACHE.clear();
}

function originLabel(report) {
	const product = report?.origin?.product;
	const bridge = report?.bridge?.state;
	if (!product && !bridge) return '';
	return [product ? `Origin ${product}` : 'Origin', bridge ? `MCP ${BRIDGE_TEXT[bridge] ?? bridge}` : ''].filter(Boolean).join(' · ');
}

export function summarizeOriginDiagnostics(connectionStatus, startupReport) {
	const rawIssues = Array.isArray(startupReport?.issues) ? startupReport.issues : [];
	const hasUsablePython = startupReport?.python?.originMcp === true;
	const nonBundledIssues = hasUsablePython
		? rawIssues.filter((item) => item?.code !== 'origin_mcp_missing_bundled')
		: rawIssues;
	const onlyBundledPythonHint = startupReport?.status === 'degraded'
		&& startupReport?.bridge?.state === 'ready'
		&& hasUsablePython
		&& rawIssues.length > 0
		&& nonBundledIssues.length === 0;
	const bridgeNotRunningOnly = hasUsablePython
		&& startupReport?.bridge?.state === 'not_running'
		&& nonBundledIssues.length > 0
		&& nonBundledIssues.every((item) => item?.code === 'origin_bridge_not_running' || item?.code === 'bridge_not_running');
	const busy = connectionStatus?.busy === true;
	const connected = connectionStatus?.connected === true;
	const disconnected = connectionStatus?.connected === false && !busy;
	const staleBridgeOnly = connected
		&& startupReport?.status === 'blocked'
		&& startupReport?.bridge?.state !== 'ready'
		&& (
			startupReport?.source === 'connection'
			|| (rawIssues.length > 0
				&& rawIssues.every((item) => /^bridge_|^origin_bridge_|^origin_mcp_missing_bundled$/.test(String(item?.code ?? ''))))
		);
	const effectiveStatus = !startupReport ? null : (onlyBundledPythonHint || staleBridgeOnly ? 'ready' : (startupReport.status ?? 'unknown'));
	const hasProblem = !busy && (disconnected || effectiveStatus === 'blocked' || effectiveStatus === 'degraded');

	let label = 'Origin 检查中';
	let tone = 'loading';
	if (busy) {
		label = 'Origin 忙碌，等待响应';
		tone = 'warn';
	} else if (disconnected || effectiveStatus === 'blocked') {
		label = 'Origin 未连接';
		tone = 'danger';
	} else if (effectiveStatus === 'degraded') {
		label = 'Origin 部分可用';
		tone = 'warn';
	} else if (connected || effectiveStatus === 'ready') {
		label = 'Origin 已连接';
		tone = 'ready';
	} else if (connectionStatus || startupReport) {
		label = 'Origin 未检查';
		tone = 'loading';
	}

	const originInstalled = typeof startupReport?.origin?.installed === 'boolean'
		? startupReport.origin.installed
		: null;
	const filteredSuggestions = (Array.isArray(startupReport?.suggestions) ? startupReport.suggestions : [])
		.filter((text) => !(hasUsablePython && /桌面端捆绑 Python 缺少 origin_mcp/.test(String(text))));

	return {
		label,
		tone,
		hasProblem,
		effectiveStatus,
		originInstalled,
		hideRawError: bridgeNotRunningOnly || originInstalled === false,
		summary: onlyBundledPythonHint
			? 'Origin 绘图环境就绪（已自动使用可用的 origin_mcp Python 环境）'
			: staleBridgeOnly
				? `Origin 已连接${connectionStatus?.bridgeVersion ? ` · 桥接 ${connectionStatus.bridgeVersion}` : ''}`
				: originInstalled === false
					? '未检测到本机 Origin 安装，请先前往安装指引完成安装。'
					: bridgeNotRunningOnly
						? '检测到已安装 Origin，但桥接未启动。点击「一键修复并启动 Origin」自动打开并连接。'
						: (startupReport?.summary ?? ''),
		productLine: originLabel(startupReport),
		issues: onlyBundledPythonHint || staleBridgeOnly || bridgeNotRunningOnly || originInstalled === false ? [] : nonBundledIssues,
		suggestions: onlyBundledPythonHint || staleBridgeOnly || bridgeNotRunningOnly || originInstalled === false ? [] : filteredSuggestions
	};
}

/**
 * 预留官网指导页跳转解析：
 * 当用户未安装 Origin 或桥接未启动/异常时显示跳转入口。
 * 优先级：overrides.url > startupReport.docsUrl (服务端 env IBM_PLOT_DOCS_URL) > globalThis.__IBM_LAB_DOCS__.originSetupUrl > ORIGIN_SETUP_GUIDE_URL。
 */
export function originGuideLink(summary, startupReport = null, overrides = {}) {
	const needsSetup = Boolean(summary?.hasProblem);
	const raw = overrides.url
		?? startupReport?.docsUrl
		?? globalThis.__IBM_LAB_DOCS__?.originSetupUrl
		?? ORIGIN_SETUP_GUIDE_URL;
	const url = typeof raw === 'string' && /^https?:\/\//i.test(raw.trim()) ? raw.trim() : '';
	return {
		visible: Boolean(needsSetup && url),
		needsSetup,
		url,
		label: '查看安装与配置指引 ↗'
	};
}

/**
 * 嵌入式启动提示。失败只显示建议，不阻断页面；`load` 与 `call` 都可替换，
 * 便于后续接入宿主事件总线或不同诊断通道。
 */
export function PlottingStartupCheck({ call, projectId, load = loadPlotStartupDiagnostics, onOpenDiagnostics = null, onRetry = null, guideTarget = null }) {
	const [state, setState] = useState({ pending: true, report: null });
	const [dismissed, setDismissed] = useState(false);
	const request = useRef(0);
	const run = async ({ force = false } = {}) => {
		const id = ++request.current;
		setState((previous) => ({ pending: true, report: previous.report }));
		const report = await load({ call, projectId, trigger: force ? 'retry' : 'startup', useCache: !force });
		if (id !== request.current) return;
		setState({ pending: false, report });
		onRetry?.(report);
	};
	useEffect(() => { setDismissed(false); void run(); return () => { request.current += 1; }; }, [call, projectId]);
	if (dismissed) return null;
	const report = state.report;
	if (state.pending && !report) {
		return h('div', { className: 'ib-plot-startup-check', 'data-status': 'pending', role: 'status', 'data-plot-guide': guideTarget || undefined },
			h('span', { className: 'ib-plot-startup-icon', 'aria-hidden': true }, '…'),
			h('div', { className: 'ib-plot-startup-body' }, h('strong', null, '正在检查 Origin 与 MCP 环境'), h('p', null, '检测在后台进行，不会启动 Origin，也不会阻塞绘图操作。')));
	}
	if (!report) return null;
	const onlyBundledPythonHint = report.status === 'degraded'
		&& report.bridge?.state === 'ready'
		&& report.python?.originMcp === true
		&& Array.isArray(report.issues)
		&& report.issues.length > 0
		&& report.issues.every((item) => item?.code === 'origin_mcp_missing_bundled');
	const status = onlyBundledPythonHint ? 'ready' : (report.status ?? 'unknown');
	const label = STATUS_TEXT[status] ?? status;
	const summary = onlyBundledPythonHint ? 'Origin 绘图环境就绪（已自动使用可用的 origin_mcp Python 环境）' : report.summary;
	const visibleSuggestions = onlyBundledPythonHint ? [] : (report.suggestions ?? []);
	const details = originLabel(report);
	return h('div', { className: 'ib-plot-startup-check', 'data-status': status, role: 'status', 'aria-live': 'polite', 'data-plot-guide': guideTarget || undefined },
		h('span', { className: 'ib-plot-startup-icon', 'aria-hidden': true }, status === 'ready' ? '✓' : status === 'degraded' ? '!' : '×'),
		h('div', { className: 'ib-plot-startup-body' },
			h('strong', null, `Origin / MCP：${label}`),
			h('p', null, summary),
			details ? h('p', null, details) : null,
			visibleSuggestions.length ? h('ul', { className: 'ib-plot-startup-suggestions' }, ...visibleSuggestions.slice(0, 4).map((text, index) => h('li', { key: `${index}:${text}` }, text))) : null,
			h('div', { className: 'ib-plot-startup-actions' },
				h('button', { type: 'button', className: 'ib-btn', disabled: state.pending, onClick: () => void run({ force: true }) }, state.pending ? '检测中…' : '重新检测'),
				onOpenDiagnostics ? h('button', { type: 'button', className: 'ib-btn', onClick: onOpenDiagnostics }, '查看诊断与更新') : null,
				status === 'ready' || status === 'degraded' ? h('button', { type: 'button', className: 'ib-btn', onClick: () => setDismissed(true) }, '收起') : null)));
}
