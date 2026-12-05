// 词元工坊宿主内的文献入口：单个侧栏标签，数据全部走 lab remote。
// 不依赖母包 client（母包 UI 的 CSS/面板注册在 rc.3 下不适用）；控件用宿主 primitives，文案走 locale。
import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Button, Pill, Tag } from "@deepseek-ai/dsh-client-ui-primitives";
import { currentMode, subscribeMode } from "dsh-lab-agent/client-sdk";
import { TaskProgressList, useTaskProgress, taskProgressCss } from "./progress/task-progress.js";

const h = React.createElement;
const ENTRY_ID = "ibm-literature";
const READER_PREFIX = "dsh-resource://lab-reader/";

const color = {
	text: "var(--dsw-alias-label-primary)",
	secondary: "var(--dsw-alias-label-secondary)",
	tertiary: "var(--dsw-alias-label-tertiary)",
	line: "var(--dsw-alias-border-l2)",
	bg: "var(--dsw-alias-bg-base)",
	layer: "var(--dsw-alias-bg-layer-2)",
	error: "var(--dsw-alias-state-error-primary)"
};

function readerAddress({ projectId, bundleId, kind = "pdf" }) {
	return READER_PREFIX + [projectId, bundleId, kind].map(encodeURIComponent).join("/");
}

function fill(template, values) {
	return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function countHint(t, key, n) {
	return fill(t(n === 1 ? `${key}One` : key), { n });
}

const CAPTURE_TERMINAL = new Set(["completed", "failed", "expired", "cancelled"]);

function hasPublisherPage(bundle) {
	if (bundle.doi) return true;
	return bundle.sourceType !== "wechat" && Boolean(bundle.sourceUrl);
}

function captureKinds(bundle) {
	return [
		{ kind: "pdf", missing: !bundle.pdfPath },
		{ kind: "si", missing: !bundle.siPath }
	].filter((entry) => entry.missing && hasPublisherPage(bundle));
}

function ErrorBox({ message }) {
	return h("div", {
		role: "alert",
		style: { padding: "8px 10px", borderRadius: 7, border: `1px solid ${color.error}`, color: color.error, fontSize: 12, lineHeight: 1.5 }
	}, message);
}

function Section({ title, hint, children }) {
	return h("section", { style: { display: "grid", gap: 6, marginTop: 12 } },
		h("div", { style: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 } },
			h("strong", { style: { fontSize: 12.5, color: color.text } }, title),
			hint ? h("span", { style: { fontSize: 10.5, color: color.tertiary } }, hint) : null),
		children);
}

function Empty({ children }) {
	return h("div", {
		style: { padding: "14px 12px", border: `1px dashed ${color.line}`, borderRadius: 8, color: color.tertiary, fontSize: 11.5, textAlign: "center" }
	}, children);
}

function Row({ title, meta, tag, actions }) {
	return h("div", {
		style: { display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: `1px solid ${color.line}`, borderRadius: 8, background: color.bg }
	},
		h("div", { style: { flex: 1, minWidth: 0, display: "grid", gap: 2 } },
			h("b", { style: { fontSize: 11.5, fontWeight: 600, color: color.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, title),
			meta ? h("small", { style: { fontSize: 10, color: color.secondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, meta) : null),
		tag ?? null,
		actions ?? null);
}

function basename(path, fallback) {
	const parts = String(path || "").replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean);
	return parts[parts.length - 1] || fallback;
}

export function LiteraturePane(props) {
	const { call, sidebarRight, sessions, t } = props;
	const list = useSyncExternalStore(sessions.list.subscribe, sessions.list.getSnapshot, sessions.list.getSnapshot);
	const sessionId = props.sessionId ?? list.current;
	const cwd = (sessionId ? list.byId[sessionId]?.cwd : "") || "";
	const [revision, setRevision] = useState(0);
	const [state, setState] = useState({ phase: "idle", loading: false, error: "", project: null, workspace: null, reviews: [] });
	const [notice, setNotice] = useState("");
	const [pendingCapture, setPendingCapture] = useState(null);
	const [bridgePrompt, setBridgePrompt] = useState(null);
	const [capturingKey, setCapturingKey] = useState("");
	const reload = useCallback(() => setRevision(value => value + 1), []);
	const progress = useTaskProgress({ projectId: state.project?.id, call, active: state.phase === "ready" });
	useEffect(() => {
		const style = document.createElement("style");
		style.setAttribute("data-ib-task-progress", "");
		style.textContent = taskProgressCss;
		document.head.append(style);
		return () => style.remove();
	}, []);

	useEffect(() => {
		let cancelled = false;
		if (!cwd) {
			setState({ phase: "no-cwd", loading: false, error: "", project: null, workspace: null, reviews: [] });
			return;
		}
		setState(old => ({ ...old, loading: true, error: "" }));
		(async () => {
			try {
				const bound = await call("projects_by_cwd", { path: cwd });
				const project = bound?.bound?.project ?? bound?.bound ?? null;
				if (!project) {
					if (!cancelled) setState({ phase: "unbound", loading: false, error: "", project: null, workspace: null, reviews: [] });
					return;
				}
				const [workspace, reviews] = await Promise.all([
					call("literature_workspace", { projectId: project.id }),
					call("review_list", { projectId: project.id }).catch(() => [])
				]);
				if (!cancelled) setState({ phase: "ready", loading: false, error: "", project, workspace: { literature: workspace }, reviews: Array.isArray(reviews) ? reviews : [] });
			} catch (error) {
				if (!cancelled) setState({ phase: "error", loading: false, error: error.message || String(error), project: null, workspace: null, reviews: [] });
			}
		})();
		return () => { cancelled = true; };
	}, [call, cwd, revision]);

	// 浏览器布防后轮询任务状态；完成/失败后刷新工作区并停止。
	useEffect(() => {
		if (!pendingCapture?.taskId) return;
		let cancelled = false;
		const timer = setInterval(async () => {
			try {
				const result = await call("manual_capture_get", { taskId: pendingCapture.taskId });
				if (cancelled) return;
				const task = result?.task;
				if (!task || !CAPTURE_TERMINAL.has(task.status)) return;
				setPendingCapture(null);
				if (task.status === "completed") {
					setNotice(fill(t("captureDone"), { file: basename(task.fileName, t("captureFile")) }));
					reload();
				} else {
					setNotice(fill(t("captureFailed"), { error: task.error || task.reasonCode || task.status }));
				}
			} catch {
				// 轮询失败不打扰用户；下一次继续。
			}
		}, 3000);
		return () => { cancelled = true; clearInterval(timer); };
	}, [call, pendingCapture?.taskId, reload, t]);

	const createProject = async () => {
		const folder = cwd.replace(/[\\/]+$/, "");
		const name = basename(folder, t("projectFallback"));
		const projectFilePath = `${folder}/${name}.ibmproject`;
		const message = fill(t("createConfirm"), { path: projectFilePath });
		if (!window.confirm(message)) return;
		setState(old => ({ ...old, loading: true, error: "" }));
		try {
			await call("projects_create", { fields: { name, projectFilePath } });
			setNotice(t("projectCreated"));
			reload();
		} catch (error) {
			setState(old => ({ ...old, loading: false, error: error.message || String(error) }));
		}
	};

	const openBundle = async (bundle) => {
		try {
			await sidebarRight.openResource(readerAddress({ projectId: state.project.id, bundleId: bundle.id }));
			if (!sidebarRight.isExpanded()) sidebarRight.toggleExpanded();
		} catch (error) {
			setNotice(error.message || String(error));
		}
	};

	const openCapture = async (bundle, kind) => {
		const result = await call("manual_capture_browser", { projectId: state.project.id, bundleId: bundle.id, kind });
		if (result?.needsBridge) {
			setBridgePrompt({ bundle, kind, reason: result.bridge?.reason ?? "" });
			setNotice(t("captureNeedsBridge"));
			return;
		}
		if (!result?.handoffUrl || !result?.task?.id) throw new Error(t("captureNoTask"));
		setBridgePrompt(null);
		setPendingCapture({ taskId: result.task.id, bundleId: bundle.id, kind });
		setNotice(t("captureStarted"));
		window.open(result.handoffUrl, "_blank");
	};

	const startCapture = async (bundle, kind) => {
		const key = `${bundle.id}:${kind}`;
		if (capturingKey || pendingCapture) return;
		setCapturingKey(key);
		try {
			await openCapture(bundle, kind);
		} catch (error) {
			setNotice(fill(t("captureFailed"), { error: error?.message || String(error) }));
		} finally {
			setCapturingKey("");
		}
	};

	const enableCaptureBridge = async () => {
		if (!bridgePrompt || capturingKey) return;
		if (!window.confirm(t("captureBridgeConfirm"))) return;
		const target = bridgePrompt;
		setCapturingKey("bridge");
		try {
			const result = await call("manual_capture_bridge_install");
			if (!result?.bridge?.ready) throw new Error(t("captureBridgeIncomplete"));
			setBridgePrompt(null);
			setNotice(t("captureBridgeReady"));
			setCapturingKey("");
			await startCapture(target.bundle, target.kind);
		} catch (error) {
			setNotice(fill(t("captureFailed"), { error: error?.message || String(error) }));
		} finally {
			setCapturingKey("");
		}
	};

	const literature = state.workspace?.literature ?? null;
	const searches = literature?.searches ?? [];
	const bundles = literature?.bundles ?? [];
	const reports = literature?.reports ?? [];
	const counts = [
		[t("searchCount"), searches.length],
		[t("bundleCount"), bundles.length],
		[t("reportCount"), reports.length],
		[t("reviewCount"), state.reviews.length]
	];

	return h("div", {
		"data-ibm-literature-pane": true,
		style: { height: "100%", minHeight: 0, overflow: "auto", padding: "12px 14px 20px", boxSizing: "border-box", background: color.bg, color: color.text, fontSize: 12.5 }
	},
		h("div", { style: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 } },
			h("div", { style: { flex: 1, minWidth: 0 } },
				h("strong", { style: { fontSize: 14 } }, t("literature")),
				h("div", { style: { marginTop: 2, fontSize: 10.5, color: color.secondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: cwd }, state.project?.name ?? (cwd || t("noWorkspace")))),
			h(Button, { size: "sm", variant: "outline", onClick: reload, disabled: state.loading, title: t("refresh") }, state.loading ? t("reading") : t("refresh"))),
		notice ? h("div", { style: { marginTop: 8, fontSize: 11, color: color.secondary } }, notice) : null,
		bridgePrompt ? h("div", {
			style: { marginTop: 10, padding: "10px 12px", border: `1px solid ${color.line}`, borderRadius: 8, display: "grid", gap: 8 }
		},
			h("span", { style: { fontSize: 11.5, color: color.secondary } }, t("captureBridgeHint")),
			h("div", null, h(Button, {
				size: "sm",
				variant: "primary",
				disabled: capturingKey === "bridge",
				onClick: enableCaptureBridge
			}, capturingKey === "bridge" ? t("reading") : t("captureBridgeEnable")))) : null,
		pendingCapture ? h("div", { style: { marginTop: 8, fontSize: 11, color: color.secondary } },
			fill(t("capturePending"), { kind: pendingCapture.kind === "pdf" ? t("capturePdf") : t("captureSi") })) : null,
		state.error ? h("div", { style: { marginTop: 10 } }, h(ErrorBox, { message: state.error })) : null,

		state.phase === "no-cwd" ? h("div", { style: { marginTop: 12 } }, h(Empty, null, t("noWorkspace"))) : null,
		state.phase === "unbound" ? h("div", { style: { marginTop: 12, display: "grid", gap: 10 } },
			h(Empty, null, t("unbound")),
			h("div", { style: { display: "flex", justifyContent: "center" } },
				h(Button, { size: "sm", variant: "primary", onClick: createProject }, t("createProject")))) : null,

		state.phase === "ready" ? h(React.Fragment, null,
			h("div", { style: { display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 } },
				counts.map(([label, count]) => h(Pill, { key: label }, `${label} ${count}`))),
			progress.tasks.length || progress.error ? h(Section, { title: "任务进度", hint: `${progress.tasks.length} 个` },
				h(TaskProgressList, {
					tasks: progress.tasks,
					now: progress.now,
					error: progress.error,
					variant: "tray",
					title: null,
					maxVisible: 3,
					onRefresh: progress.refresh,
					notify: setNotice
				})) : null,
			!literature ? h("div", { style: { marginTop: 10 } }, h(Empty, null, t("literatureDisabled"))) : null,
			h(Section, { title: t("searches"), hint: searches.length ? countHint(t, "searchHint", searches.length) : "" },
				searches.length ? searches.map(run => h(Row, {
					key: run.id,
					title: run.title || run.query || run.id,
					meta: [`${(run.results ?? []).length} ${t("papersUnit")}`, run.createdAt ? String(run.createdAt).slice(0, 16).replace("T", " ") : ""].filter(Boolean).join(" · ")
				})) : h(Empty, null, t("noSearches"))),
			h(Section, { title: t("bundles"), hint: bundles.length ? countHint(t, "bundleHint", bundles.length) : "" },
				bundles.length ? bundles.map(bundle => h(Row, {
					key: bundle.id,
					title: bundle.title || bundle.doi || bundle.id,
					meta: [bundle.year, bundle.doi].filter(Boolean).join(" · "),
					tag: bundle.pdfIntake?.status === "rejected" ? h(Tag, { tone: "danger" }, t("fileRejected")) : null,
					actions: h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" } },
						h(Button, { size: "sm", variant: "outline", onClick: () => openBundle(bundle) }, t("read")),
						captureKinds(bundle).map(({ kind }) => h(Button, {
							key: kind,
							size: "sm",
							variant: "outline",
							disabled: Boolean(capturingKey || pendingCapture),
							onClick: () => startCapture(bundle, kind)
						}, kind === "pdf" ? t("capturePdf") : t("captureSi"))))
				})) : h(Empty, null, t("noBundles"))),
			h(Section, { title: t("reviews"), hint: state.reviews.length ? countHint(t, "reviewHint", state.reviews.length) : "" },
				state.reviews.length ? state.reviews.map(review => h(Row, {
					key: review.id,
					title: review.title || review.id,
					meta: [review.runStatus, review.stage || review.phase, review.updatedAt ? String(review.updatedAt).slice(0, 16).replace("T", " ") : ""].filter(Boolean).join(" · ")
				})) : h(Empty, null, t("noReviews")))) : null,

		state.phase === "idle" ? h("div", { style: { marginTop: 12 } }, h(Empty, null, t("loadingProject"))) : null
	);
}

export function registerLiteratureEntry(surface, call, t) {
	const disposers = [];
	let typeDispose;
	let syncedMode;
	let closed = false;
	const sync = () => {
		// 模式事件可能因工作台挂载失败被同步回退而变得陈旧；始终读实时模式。
		const mode = currentMode();
		if (closed || mode === syncedMode) return;
		syncedMode = mode;
		typeDispose?.();
		// 科研模式由科研工作台承载文献入口；此时再贡献 guide 条目会让右侧栏
		// 首次展开的默认页从直接打开「文件」变成「选择类型」开始页。
		// 类型本身仍保留（只是不带 guide），已打开或持久化的文献标签才能继续解析。
		typeDispose = surface.effect(
			() => surface.sidebarRightTabs.register({
				id: ENTRY_ID,
				kind: ENTRY_ID,
				title: () => t("literature"),
				...(mode === "normal" ? { guide: [{ id: ENTRY_ID, order: 40, title: () => t("literature"), description: () => t("literatureGuide") }] } : {})
			}),
			"iBM literature sidebar tab");
	};
	sync();
	disposers.push(surface.effect(() => subscribeMode(sync), "iBM literature sidebar mode"));
	// 正文与模式无关，常驻注册，避免切换模式时已打开的标签落到「不可用」占位。
	disposers.push(surface.effect(
		() => surface.slots.inject("sidebar.right.pane.tab", () => surface.slots.register(
			{ name: "sidebar.right.pane.tab", key: ENTRY_ID, inject: () => ({ call, sidebarRight: surface.sidebarRight, sessions: surface.sessions, t }) },
			LiteraturePane)),
		"iBM literature sidebar content"));
	return () => { closed = true; for (const dispose of disposers) dispose?.(); typeDispose?.(); };
}
