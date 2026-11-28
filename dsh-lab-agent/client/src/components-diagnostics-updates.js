import { useEffect, useRef, useState } from "react";
import { h } from "./h.js";
import { CHECKS, diagnosticStatus, runDiagnostics } from "./components-diagnostics.js";

const FINAL_STAGES = new Set(["done", "partial", "failed", "rolled-back"]);
const FINAL_STATUSES = new Set(["success", "partial", "failed", "rolled-back"]);

const MOTHER_STAGES = [
	{ id: "preparing", label: "准备更新" },
	{ id: "download-mother", label: "下载安装包" },
	{ id: "verify-mother", label: "校验安装包" },
	{ id: "staging-mother", label: "解压并校验内容" },
	{ id: "backup", label: "备份当前版本" },
	{ id: "stop-host", label: "停止宿主" },
	{ id: "install-mother", label: "安装新版本" },
	{ id: "restart-host", label: "重启并检查" }
];
const EXTENSION_STAGES = [
	{ id: "download-extension", label: "下载扩展" },
	{ id: "verify-extension", label: "校验扩展" },
	{ id: "install-extension", label: "写入扩展目录" }
];

const ICONS = {
	pulse: "M3 12h4l2-5 4 10 2-5h6",
	cube: "m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 0v18M4 7.5l8 4.5 8-4.5",
	puzzle: "M10 4a2 2 0 0 1 4 0v1h3a1 1 0 0 1 1 1v3h1a2 2 0 0 1 0 4h-1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 0 0-4 0v1H5a1 1 0 0 1-1-1v-4H3a2 2 0 0 1 0-4h1V6a1 1 0 0 1 1-1h5V4Z",
	download: "M12 4v10m0 0 4-4m-4 4-4-4M4 18h16",
	refresh: "M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5",
	close: "m6 6 12 12M18 6 6 18",
	chevron: "m9 6 6 6-6 6"
};

function Svg({ name, size = 18 }) {
	return h("svg", { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, h("path", { d: ICONS[name] }));
}

function formatBytes(value) {
	if (!Number.isFinite(value) || value <= 0) return "";
	const units = ["B", "KB", "MB", "GB"];
	let size = value;
	let index = 0;
	while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
	return (index === 0 ? String(Math.round(size)) : size.toFixed(1)) + " " + units[index];
}

function diagnosticTone(status) {
	if (status === "失败") return "bad";
	if (status === "正常" || status === "可用") return "ok";
	return "idle";
}

function updateTone(badge) {
	if (badge === "已是最新") return "ok";
	if (badge === "可更新" || badge === "可安装" || badge === "宿主不兼容" || badge === "缺少安装包") return "warn";
	return "idle";
}

function motherBadgeOf(update, motherUpdate) {
	if (!update) return "检查中";
	if (motherUpdate?.updateAvailable) return update.canUpdateMother ? "可更新" : "需安装包";
	if (motherUpdate?.reason === "host-incompatible") return "宿主不兼容";
	if (motherUpdate?.reason === "artifact-missing") return "缺少安装包";
	return "已是最新";
}

function motherHintOf(update, motherUpdate, updateBusy) {
	if (!update) return updateBusy ? "正在检查更新…" : "尚未读取更新信息。";
	if (motherUpdate?.updateAvailable) return update.canUpdateMother ? null : update.motherBlockedReason ?? "请使用完整安装包更新。";
	if (motherUpdate?.reason === "host-incompatible") return "当前宿主版本不在该版本的兼容范围内。";
	if (motherUpdate?.reason === "artifact-missing") return "目录没有当前形态可用的安装包。";
	return "已是最新版本。";
}

function extensionBadgeOf(extension) {
	if (!extension) return "检查中";
	if (extension.updateAvailable) return extension.installed ? "可更新" : "可安装";
	if (extension.reason === "not-published") return "未发布";
	return extension.installed ? "已是最新" : "未安装";
}

function extensionHintOf(extension, updateBusy) {
	if (!extension) return updateBusy ? "正在检查更新…" : "尚未读取扩展信息。";
	if (extension.updateAvailable) return null;
	if (!extension.installed) return extension.availableVersion ? "目录没有可安装的扩展。" : "目录未发布浏览器扩展。";
	return "扩展已是最新版本。";
}

function resultLabel(status) {
	return status === "success" ? "成功" : status === "rolled-back" ? "已回滚" : status === "partial" ? "部分成功" : "失败";
}

function progressFlow(actions) {
	const list = [{ id: "preparing", label: "准备更新" }];
	if (actions?.includes("mother")) list.push(...MOTHER_STAGES.slice(1));
	if (actions?.includes("extension")) list.push(...EXTENSION_STAGES);
	list.push({ id: "done", label: "完成" });
	return list;
}

export function DiagnosticsUpdatesModal({ call, onClose }) {
	const [report, setReport] = useState(null);
	const [diagBusy, setDiagBusy] = useState(false);
	const [showReport, setShowReport] = useState(false);
	const [update, setUpdate] = useState(null);
	const [updateBusy, setUpdateBusy] = useState(false);
	const [live, setLive] = useState(null);
	const [watching, setWatching] = useState(false);
	const [actions, setActions] = useState(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [confirm, setConfirm] = useState(null);
	const [showLog, setShowLog] = useState(false);
	const [hostDown, setHostDown] = useState(false);
	const appliedNonce = useRef(null);
	const progressUrl = useRef(null);

	const refreshDiagnostics = async () => {
		setDiagBusy(true);
		try { setReport(await runDiagnostics(call)); }
		catch (reason) { setError(reason.message); }
		finally { setDiagBusy(false); }
	};
	const loadUpdate = async () => {
		setUpdateBusy(true);
		try { setUpdate(await call("mother_update_check")); }
		catch (reason) { setError(reason.message); }
		finally { setUpdateBusy(false); }
	};

	useEffect(() => {
		void refreshDiagnostics();
		void loadUpdate();
		let cancelled = false;
		void (async () => {
			try {
				const value = await call("mother_update_status");
				if (cancelled) return;
				setLive(value);
				if (value?.running) {
					setActions(value?.progress?.actions ?? value?.pending?.actions ?? ["mother"]);
					setWatching(true);
				}
			} catch { /* 宿主可能正在重启，打开时忽略。 */ }
		})();
		return () => { cancelled = true; };
	}, [call]);

	useEffect(() => {
		const onKey = event => {
			if (event.key !== "Escape") return;
			if (confirm) setConfirm(null);
			else onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [confirm, onClose]);

	useEffect(() => {
		if (!watching) return undefined;
		let stopped = false;
		let failures = 0;
		let polls = 0;
		const tick = async () => {
			if (stopped) return;
			polls += 1;
			if (polls > 1200) {
				setWatching(false);
				progressUrl.current = null;
				setError("等待更新结果超时，请稍后重新检查。");
				return;
			}
			try {
				const value = await call("mother_update_status");
				if (stopped) return;
				failures = 0;
				setHostDown(false);
				setLive(value);
				const progress = value?.progress;
				const result = value?.result;
				const resultSettled = !value?.running && Boolean(appliedNonce.current) && result?.nonce === appliedNonce.current && FINAL_STATUSES.has(result?.status);
				const progressSettled = !value?.running && progress && FINAL_STAGES.has(progress.stage) && (!appliedNonce.current || result?.nonce === appliedNonce.current);
				const abandoned = !value?.running && Boolean(appliedNonce.current) && (!progress || progress.nonce === appliedNonce.current) && !FINAL_STAGES.has(progress?.stage) && result?.nonce !== appliedNonce.current;
				if (abandoned) {
					setWatching(false);
					setActions(null);
					appliedNonce.current = null;
					progressUrl.current = null;
					setError("更新进程已退出，请重新检查更新状态。");
					void loadUpdate();
				} else if (resultSettled || progressSettled) {
					setWatching(false);
					setActions(null);
					setMessage(result?.message ?? "更新已结束。");
					appliedNonce.current = null;
					progressUrl.current = null;
					void loadUpdate();
					void refreshDiagnostics();
				}
			} catch {
				failures += 1;
				if (!stopped && failures >= 2) setHostDown(true);
				// The host is stopped during install/restart; read the updater's
				// loopback endpoint so the progress bar keeps moving anyway.
				if (progressUrl.current && !stopped) {
					try {
						const response = await fetch(progressUrl.current, { cache: "no-store" });
						if (response.ok) {
							const payload = await response.json();
							if (!stopped && payload?.progress) {
								setLive(previous => ({ ...(previous ?? {}), progress: payload.progress, running: true }));
							}
						}
					} catch { /* 更新器可能尚未开始监听。 */ }
				}
			}
		};
		const timer = setInterval(() => void tick(), 1500);
		void tick();
		return () => { stopped = true; clearInterval(timer); };
	}, [watching, call]);

	const startApply = async () => {
		const next = confirm;
		if (!next || busy) return;
		setConfirm(null);
		setBusy(true);
		setError("");
		setMessage("");
		try {
			const value = await call("mother_update_apply", { actions: next });
			appliedNonce.current = value?.nonce ?? null;
			progressUrl.current = value?.progressUrl ?? null;
			setActions(next);
			setMessage(value?.message ?? "更新器已启动。");
			setWatching(true);
		} catch (reason) {
			setError(reason.message);
		} finally {
			setBusy(false);
		}
	};

	const exportReport = () => {
		if (!report) return;
		const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
		const a = document.createElement("a");
		a.href = url;
		a.download = `ibm-plugin-diagnostics-${Date.now()}.json`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 30000);
	};

	const motherUpdate = update?.update;
	const extension = update?.extension;
	const result = live?.result ?? update?.result;
	const progress = live?.progress;
	const activeActions = progress?.actions ?? actions ?? [];
	const flow = progressFlow(activeActions);
	const stageIndex = flow.findIndex(row => row.id === progress?.stage);
	const finalProgress = Boolean(progress && FINAL_STAGES.has(progress.stage));
	const isRollback = progress?.stage === "rollback";
	const percent = Number.isFinite(progress?.percent) ? progress.percent : null;
	const showProgress = Boolean((watching || hostDown) && (actions || progress));
	const motherBadge = motherBadgeOf(update, motherUpdate);
	const extensionBadge = extensionBadgeOf(extension);
	const stepState = index => {
		if (finalProgress) return "done";
		if (stageIndex < 0) return index === 0 ? "active" : "pending";
		if (index < stageIndex) return "done";
		return index === stageIndex ? "active" : "pending";
	};
	const diagnosticsSection = h("section", { className: "ib-du-section" },
		h("div", { className: "ib-du-section-head" },
			h("h3", null, "系统诊断"),
			h("small", null, report ? "检查于 " + new Date(report.checkedAt).toLocaleTimeString() : diagBusy ? "检查中…" : "")),
		h("div", { className: "ib-du-diag" },
			h("div", { className: "ib-du-diag-grid" }, CHECKS.map(row => {
				const check = report?.checks?.[row.method];
				const status = check ? diagnosticStatus(row.method, check) : diagBusy ? "检查中" : "未检查";
				return h("div", { className: "ib-du-diag-row", key: row.method },
					h("span", null, row.label),
					h("span", { className: "ib-du-diag-status", "data-tone": diagnosticTone(status) }, h("i"), status));
			})),
			h("button", { type: "button", className: "ib-du-detail", "aria-expanded": showReport ? "true" : undefined, onClick: () => setShowReport(value => !value) },
				h("span", null, showReport ? "收起诊断详情" : "查看诊断详情"),
				h(Svg, { name: "chevron", size: 14 })),
			showReport ? h("pre", { className: "ib-du-report" }, report ? JSON.stringify(report, null, 2) : "尚未生成诊断报告。") : null));

	return h("div", {
		className: "ib-du-modal", role: "presentation",
		onClick: event => { if (event.target === event.currentTarget && !busy) onClose(); }
	},
		h("section", { className: "ib-du-card", role: "dialog", "aria-modal": "true", "aria-label": "诊断与更新" },
			h("div", { className: "ib-du-head" },
				h("span", { className: "ib-du-head-icon" }, h(Svg, { name: "pulse", size: 22 })),
				h("h2", null, "诊断与更新"),
				h("button", { type: "button", className: "ib-du-close", "aria-label": "关闭", onClick: onClose }, h(Svg, { name: "close", size: 16 }))),
			h("div", { className: "ib-du-body" },
				error ? h("div", { role: "alert", className: "ib-error" }, error) : null,
				message ? h("div", { role: "status", className: "ib-du-message" }, message) : null,
				showProgress ? h("div", { className: "ib-du-progress" },
					h("div", { className: "ib-du-progress-head" },
						h("b", null, progress?.label ?? (hostDown ? "等待宿主重启…" : "正在准备更新")),
						percent !== null ? h("span", null, Math.round(percent) + "%") : null),
					h("div", { className: "ib-du-bar", "data-indeterminate": (percent === null && !finalProgress) || (!progress && hostDown) ? "true" : undefined, "data-tone": progress?.stage === "failed" ? "bad" : undefined },
						h("i", { style: percent !== null ? { width: Math.round(percent) + "%" } : undefined })),
					progress?.stage?.startsWith("download") && Number.isFinite(progress.total) && progress.total > 0
						? h("small", null, formatBytes(progress.received) + " / " + formatBytes(progress.total))
						: null,
					isRollback ? h("div", { className: "ib-du-warn" }, h(Svg, { name: "pulse", size: 16 }), h("span", null, "更新失败，正在恢复旧版本…")) : null,
					hostDown ? h("div", { className: "ib-du-warn" }, h(Svg, { name: "pulse", size: 16 }), h("span", null, "宿主正在重启，等待重新连接…")) : null,
					activeActions.includes("mother") && !hostDown && !isRollback
						? h("div", { className: "ib-du-warn" }, h(Svg, { name: "pulse", size: 16 }), h("span", null, "更新会停止并重启 iBM Lab，页面将短暂断开；请勿关闭应用，重启后会自动检查新版本。"))
						: null,
					!finalProgress && !isRollback
						? h("div", { className: "ib-du-steps" }, flow.map((row, index) => {
							const state = stepState(index);
							return h("div", { className: "ib-du-step", key: row.id, "data-state": state },
								h("span", { className: "ib-du-step-dot" }, state === "done" ? "✓" : ""),
								h("span", null, row.label));
						}))
						: null) : null,
				h("section", { className: "ib-du-section" },
					h("div", { className: "ib-du-section-head" }, h("h3", null, "插件更新")),
					h("div", { className: "ib-du-plugin" },
						h("div", { className: "ib-du-plugin-head" },
							h("span", { className: "ib-du-plugin-icon" }, h(Svg, { name: "cube", size: 20 })),
							h("div", { className: "ib-du-plugin-title" }, h("b", null, "母插件"), h("small", null, "dsh-lab-agent")),
							h("span", { className: "ib-du-badge", "data-tone": updateTone(motherBadge) }, h("i"), motherBadge)),
						h("div", { className: "ib-du-meta" },
							h("div", null, h("span", null, "当前版本"), h("b", null, update?.currentVersion ?? "未知")),
							h("div", null, h("span", null, "目录版本"), h("b", null, update?.catalogVersion ?? "未知")),
							h("div", null, h("span", null, "宿主版本"), h("b", null, update?.hostVersion ?? "未知")),
							h("div", null, h("span", null, "安装形态"), h("b", null, update?.mode === "desktop" ? "桌面安装版" : "DSH profile"))),
						motherUpdate?.notes ? h("details", { className: "ib-du-notes" }, h("summary", null, "更新说明"), h("pre", null, motherUpdate.notes)) : null,
						h("div", { className: "ib-du-actions" },
							motherUpdate?.updateAvailable && update?.canUpdateMother
								? h("button", { type: "button", className: "ib-du-primary", disabled: busy || watching, onClick: () => setConfirm(["mother"]) }, busy ? "处理中…" : "更新到 " + motherUpdate.availableVersion)
								: h("span", { className: "ib-du-hint" }, motherHintOf(update, motherUpdate, updateBusy)))),
					h("div", { className: "ib-du-plugin" },
						h("div", { className: "ib-du-plugin-head" },
							h("span", { className: "ib-du-plugin-icon" }, h(Svg, { name: "puzzle", size: 20 })),
							h("div", { className: "ib-du-plugin-title" }, h("b", null, "浏览器捕获扩展"), h("small", null, "Edge / Chrome")),
							h("span", { className: "ib-du-badge", "data-tone": updateTone(extensionBadge) }, h("i"), extensionBadge)),
						h("div", { className: "ib-du-meta ib-du-meta-two" },
							h("div", null, h("span", null, "当前版本"), h("b", null, extension?.currentVersion ?? "未安装")),
							h("div", null, h("span", null, "目录版本"), h("b", null, extension?.availableVersion ?? "未知"))),
						h("div", { className: "ib-du-actions" },
							extension?.updateAvailable
								? h("button", { type: "button", className: "ib-du-primary", disabled: busy || watching || !update?.canUpdateExtension, onClick: () => setConfirm(["extension"]) }, busy ? "处理中…" : extension.installed ? "更新扩展" : "安装扩展")
								: h("span", { className: "ib-du-hint" }, extensionHintOf(extension, updateBusy))),
						h("p", { className: "ib-du-note" }, "开发者模式下，更新后请到 edge://extensions 或 chrome://extensions 重新加载，或重启浏览器。"))),
				result ? h("section", { className: "ib-du-section" },
					h("div", { className: "ib-du-section-head" }, h("h3", null, "上次更新")),
					h("div", { className: "ib-du-last" },
						h("div", { className: "ib-du-last-main" },
							h("div", { className: "ib-du-last-line" },
								h("span", { className: "ib-du-badge", "data-tone": result.status === "success" ? "ok" : result.status === "partial" ? "warn" : "bad" }, h("i"), resultLabel(result.status)),
								h("b", null, result.message ?? "")),
							h("small", null, result.finishedAt ? new Date(result.finishedAt).toLocaleString() : "时间未知")),
						h("button", {
							type: "button", className: "ib-du-link",
							onClick: () => {
								setShowLog(value => !value);
								if (!live) void call("mother_update_status").then(setLive).catch(() => {});
							}
						}, "查看日志", h(Svg, { name: "chevron", size: 14 }))),
					showLog ? h("pre", { className: "ib-du-log" }, live?.logTail ?? result.log ?? "暂无日志") : null) : null,
				diagnosticsSection),
			h("div", { className: "ib-du-foot" },
				h("button", { type: "button", className: "ib-du-ghost", disabled: diagBusy || !report, onClick: exportReport }, h(Svg, { name: "download", size: 16 }), "导出插件诊断"),
				h("button", {
					type: "button", className: "ib-du-ghost ib-du-refresh", disabled: diagBusy || updateBusy,
					onClick: () => { void refreshDiagnostics(); void loadUpdate(); }
				}, h(Svg, { name: "refresh", size: 16 }), diagBusy || updateBusy ? "检查中…" : "重新检查")),
			confirm ? h("div", { className: "ib-du-confirm" },
				h("div", { className: "ib-du-confirm-card", role: "alertdialog", "aria-modal": "true", "aria-label": confirm.includes("mother") ? "更新母插件并重启" : "更新浏览器扩展" },
					h("h3", null, confirm.includes("mother") ? "更新母插件并重启 iBM Lab" : "更新浏览器扩展"),
					h("p", null, confirm.includes("mother")
						? "更新器会先下载并校验安装包，然后停止 iBM Lab、安装新版本并自动重启。请先保存正在编辑的内容；重启期间页面会短暂断开，通常一两分钟后恢复。"
						: "更新器会下载并校验扩展，然后写入本机扩展目录。完成后需要重启浏览器，或在扩展管理页重新加载。"),
					h("div", { className: "ib-du-confirm-actions" },
						h("button", { type: "button", className: "ib-du-ghost", onClick: () => setConfirm(null) }, "取消"),
						h("button", { type: "button", className: "ib-du-primary", onClick: () => void startApply() }, confirm.includes("mother") ? "保存好了，开始更新" : "开始更新")))) : null));
}
