import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fileToBase64, h, useProjectViewValue } from "dsh-lab-agent/client-sdk";
import {
	reagentFavoriteKey,
	loadFavoriteReagentIds,
	saveFavoriteReagentIds,
	toggleFavoriteId,
	formatReagentClipboardText,
	formatSourceTime
} from "./reagents-helpers.js";
import { ReagentsOnboardingGuide } from "./reagents-onboarding-guide.js";
import { markReagentsOnboardingDone, shouldAutoStartReagentsGuide } from "./reagents-onboarding-state.js";

const CLOUD_SOURCE_ID = "lab-cloud";
const SEARCH_DEBOUNCE_MS = 280;
const STOCK_FILTERS = Object.freeze([
	["all", "全部库存状态"],
	["low", "低库存"],
	["empty", "已用完"],
	["normal", "有库存"],
	["unknown", "未识别"]
]);
const STOCK_LABELS = Object.freeze({ empty: "已用完", low: "低库存", normal: "有库存", unknown: "未识别" });

function isCloudSourceId(value) {
	const id = String(value ?? "");
	return id === CLOUD_SOURCE_ID || id.startsWith("cloud-file-");
}

function pickWorkbookFile() {	return new Promise(resolve => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
		input.style.display = "none";
		let settled = false;
		const finish = file => {
			if (settled) return;
			settled = true;
			input.remove();
			resolve(file ?? null);
		};
		input.addEventListener("change", () => finish(input.files?.[0]));
		input.addEventListener("cancel", () => finish(null));
		document.body.appendChild(input);
		input.click();
	});
}

async function writeClipboard(text) {
	if (navigator?.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
		return;
	}
	const textarea = document.createElement("textarea");
	textarea.value = text;
	textarea.setAttribute("readonly", "");
	textarea.style.position = "fixed";
	textarea.style.opacity = "0";
	document.body.appendChild(textarea);
	textarea.select();
	document.execCommand("copy");
	textarea.remove();
}

function cloudIcon() {
	return h("svg", {
		className: "ib-reagent-cloud-icon",
		viewBox: "0 0 24 24",
		width: 14,
		height: 14,
		"aria-hidden": "true",
		focusable: "false"
	}, h("path", {
		d: "M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 1.8,
		strokeLinecap: "round",
		strokeLinejoin: "round"
	}));
}

function svgIcon(className, size, d, strokeWidth = 2) {
	return h("svg", { className, viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true", focusable: "false" },
		h("path", { d, fill: "none", stroke: "currentColor", strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" }));
}

const closeIcon = () => svgIcon("ib-md3-svg-icon", 20, "M6 6l12 12M18 6L6 18");
const searchIcon = () => svgIcon("ib-reagent-search-icon", 20, "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2");
const flaskIcon = () => svgIcon("ib-reagent-flask-icon", 34, "M9 3h6M10 3v5.5L4.8 17.5A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 1.7-3L14 8.5V3M7.5 14h9", 1.7);

function ReagentMappingDialog({ source, onClose, onSave, saving, error }) {
	const columns = Array.isArray(source?.columns) ? source.columns : [];
	const initial = source?.schema || {};
	const [draft, setDraft] = useState(() => ({
		titleColumn: initial.titleColumn || "",
		subtitleColumn: initial.subtitleColumn || "",
		badgeColumns: [...(initial.badgeColumns || [])],
		locationColumn: initial.locationColumn || "",
		statusColumn: initial.statusColumn || "",
		filterColumns: [...(initial.filterColumns || [])]
	}));

	useEffect(() => {
		setDraft({
			titleColumn: initial.titleColumn || "",
			subtitleColumn: initial.subtitleColumn || "",
			badgeColumns: [...(initial.badgeColumns || [])],
			locationColumn: initial.locationColumn || "",
			statusColumn: initial.statusColumn || "",
			filterColumns: [...(initial.filterColumns || [])]
		});
	}, [source?.id, initial.titleColumn, initial.subtitleColumn, initial.locationColumn, initial.statusColumn, (initial.badgeColumns || []).join("\u001f"), (initial.filterColumns || []).join("\u001f")]);

	const setSingle = (key, value) => setDraft(old => ({ ...old, [key]: value }));
	const toggleMulti = (key, value, max) => setDraft(old => {
		const list = old[key] || [];
		if (list.includes(value)) return { ...old, [key]: list.filter(item => item !== value) };
		if (list.length >= max) return old;
		return { ...old, [key]: [...list, value] };
	});
	const singleField = (label, key) => h("label", { className: "ib-reagent-mapping-field" },
		h("span", null, label),
		h("select", { value: draft[key] || "", onChange: event => setSingle(key, event.target.value) },
			h("option", { value: "" }, "不设置"),
			columns.map(column => h("option", { key: column, value: column }, column))));
	const multiField = (label, key, max) => h("fieldset", { className: "ib-reagent-mapping-field" },
		h("legend", null, `${label}（最多 ${max} 个）`),
		h("div", { className: "ib-reagent-mapping-options" },
			columns.map(column => h("label", { key: column },
				h("input", {
					type: "checkbox",
					checked: (draft[key] || []).includes(column),
					disabled: !(draft[key] || []).includes(column) && (draft[key] || []).length >= max,
					onChange: () => toggleMulti(key, column, max)
				}),
				h("span", null, column)))));

	return createPortal(h("div", {
		className: "ib-overlay ib-reagent-modal ib-md3",
		onClick: event => { if (event.target === event.currentTarget) onClose(); }
	},
		h("section", { className: "ib-reagent-detail ib-reagent-mapping", role: "dialog", "aria-modal": true, "aria-label": "试剂字段映射" },
			h("header", null,
				h("h2", null, "调整字段映射"),
				h("button", { type: "button", className: "ib-md3-icon-btn", "aria-label": "关闭", title: "关闭", autoFocus: true, onClick: onClose }, closeIcon())),
			h("div", { className: "ib-reagent-dialog-body" },
				h("p", null, `清单：${source?.label || source?.fileName || "当前清单"}。所有列名来自当前工作表，保存后立即生效。`),
				error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
				h("div", { className: "ib-reagent-mapping-grid" },
					singleField("主标题（必填）", "titleColumn"),
					singleField("副标题", "subtitleColumn"),
					singleField("存放位置", "locationColumn"),
					singleField("库存/状态", "statusColumn"),
					multiField("标签列", "badgeColumns", 3),
					multiField("筛选列", "filterColumns", 2))),
			h("footer", null,
				h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text", onClick: onClose, disabled: saving }, "取消"),
				h("button", {
					type: "button",
					className: "ib-md3-btn ib-md3-btn-filled",
					disabled: saving || !draft.titleColumn,
					onClick: () => onSave({ ...draft, mode: "manual" })
				}, saving ? "保存中…" : "保存映射")))), document.body);
}

function useTokenWorksIdentity(ctx) {
	const [identity, setIdentity] = useState({ userName: "", userId: "", email: "", loaded: false });
	useEffect(() => {
		let alive = true;
		let timer = 0;
		let missingAttempts = 0;
		const read = async () => {
			if (!alive) return;
			let accounts = null;
			try { accounts = ctx?.get?.("remote.oidcAccounts") ?? null; } catch { /* 宿主服务尚未注册 */ }
			if (!accounts || typeof accounts.status !== "function") {
				missingAttempts += 1;
				if (alive) {
					setIdentity(old => (old.loaded ? old : { ...old, loaded: true }));
					// 启动阶段 remote.oidcAccounts 可能晚于插件面板注册，前 20 次持续轮询重试。
					if (missingAttempts < 20) timer = setTimeout(read, 1500);
				}
				return;
			}
			missingAttempts = 0;
			try {
				const result = await accounts.status("ustc");
				const status = result?.ok === true ? result.value : null;
				const userName = String(status?.userName ?? status?.name ?? "").trim();
				const userId = String(status?.userId ?? status?.sub ?? "").trim();
				const email = String(status?.email ?? "").trim();
				if (alive) {
					setIdentity({ userName, userId, email, loaded: true });
					timer = setTimeout(read, userName ? 60000 : 3000);
				}
			} catch {
				if (alive) {
					setIdentity(old => (old.loaded ? old : { ...old, loaded: true }));
					timer = setTimeout(read, 5000);
				}
			}
		};
		void read();
		return () => { alive = false; if (timer) clearTimeout(timer); };
	}, [ctx]);
	return identity;
}

export function ReagentPanel({ call, project, ctx, active = true }) {
	const projectId = project?.id || "_lab";
	const identity = useTokenWorksIdentity(ctx);
	const panelRef = useRef(null);
	const [guideOpen, setGuideOpen] = useState(() => shouldAutoStartReagentsGuide());

	const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
	const [sourceId, setSourceId] = useProjectViewValue("_lab", "reagents-source", "all");
	const [filters, setFilters] = useState({});
	const [stockLevel, setStockLevel] = useState("all");
	const [onlyFavorites, setOnlyFavorites] = useState(false);
	const [favorites, setFavorites] = useState(() => loadFavoriteReagentIds(projectId));
	const [offset, setOffset] = useState(0);

	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [revision, setRevision] = useState(0);
	const [selected, setSelected] = useState(null);
	const [copiedId, setCopiedId] = useState("");
	const [dragging, setDragging] = useState(false);

	// 引导式导入 / Agent 探索状态
	const [exploringOverlay, setExploringOverlay] = useState(null); // { fileName, stage }
	const [agentExploringId, setAgentExploringId] = useState("");
	const [agentNotice, setAgentNotice] = useState("");
	const [mappingOpen, setMappingOpen] = useState(false);
	const [mappingSaving, setMappingSaving] = useState(false);
	const [mappingError, setMappingError] = useState("");

	// 实验室云端库存状态
	const [cloudStatus, setCloudStatus] = useState(null);
	const [cloudData, setCloudData] = useState(null);
	const [cloudLoading, setCloudLoading] = useState(false);
	const [cloudAuthChecking, setCloudAuthChecking] = useState(false);

	const isCloudActive = isCloudSourceId(sourceId) && cloudStatus?.matched === true;
	const cloudResolved = identity.loaded && cloudStatus !== null;
	const localSourceId = isCloudSourceId(sourceId) ? "all" : sourceId;
	const cloudAutoSelected = useRef(false);

	const force = useRef(false);
	const copyTimer = useRef(0);

	useEffect(() => {
		setFavorites(loadFavoriteReagentIds(projectId));
	}, [projectId]);

	useEffect(() => () => {
		if (copyTimer.current) clearTimeout(copyTimer.current);
	}, []);

	// 登录账号切换或登出时立即清空上一账号的受保护云端库存数据与详情弹窗
	useEffect(() => {
		setCloudData(null);
		setCloudStatus(null);
		cloudAutoSelected.current = false;
		setSelected(current => (isCloudSourceId(current?.sourceId) ? null : current));
	}, [identity.userName, identity.userId, identity.email]);

	// 读取实验室云端连接与登录身份匹配状态
	const refreshCloudStatus = useCallback(async (forceCheck = false) => {
		try {
			const result = await call("reagents_search", {
				request: {
					op: "cloud_status",
					userName: identity.userName,
					userId: identity.userId,
					email: identity.email,
					force: forceCheck
				}
			});
			setCloudStatus(result);
			if (!result?.matched) {
				setCloudData(null);
				setSelected(current => (isCloudSourceId(current?.sourceId) ? null : current));
				setSourceId(current => (isCloudSourceId(current) ? "all" : current));
			}
			return result;
		} catch (reason) {
			const failure = { matched: false, error: `连接实验室库存服务器失败：${reason?.message || String(reason)}` };
			setCloudData(null);
			setCloudStatus(failure);
			setSelected(current => (isCloudSourceId(current?.sourceId) ? null : current));
			setSourceId(current => (isCloudSourceId(current) ? "all" : current));
			return failure;
		}
	}, [call, identity.userName, identity.userId, identity.email, setSourceId]);

	useEffect(() => {
		if (!identity.loaded) return;
		void refreshCloudStatus(false);
	}, [identity.loaded, identity.userName, refreshCloudStatus]);

	// 身份校验通过后默认选中实验室云端清单，无需额外点击切换
	useEffect(() => {
		if (!cloudStatus?.matched) {
			cloudAutoSelected.current = false;
			return;
		}
		if (cloudAutoSelected.current) return;
		cloudAutoSelected.current = true;
		if (sourceId !== "all") return;
		setSourceId(CLOUD_SOURCE_ID);
		setFilters({});
		setOffset(0);
	}, [cloudStatus?.matched, sourceId, setSourceId]);

	// 云端清单按原始 Excel 文件拆分，加载来源后默认选中第一个文件
	useEffect(() => {
		if (!isCloudActive) return;
		const files = cloudData?.sources;
		if (!Array.isArray(files) || files.length === 0) return;
		if (files.some(file => file.id === sourceId)) return;
		setSourceId(files[0].id);
		setFilters({});
		setOffset(0);
	}, [isCloudActive, sourceId, cloudData?.sources, setSourceId]);

	// 云端鉴权临时失败时定时重试，避免移除连接弹窗后只能重启恢复
	useEffect(() => {
		if (!identity.loaded || !cloudStatus?.error) return undefined;
		const timer = setInterval(() => void refreshCloudStatus(true), 30000);
		return () => clearInterval(timer);
	}, [identity.loaded, cloudStatus?.error, refreshCloudStatus]);

	const favoriteIdsKey = onlyFavorites ? [...favorites].sort().join("\n") : "";
	const filtersKey = JSON.stringify(filters);

	// 加载本地清单文件（云端选中时仍轻量刷新文件来源，供来源胶囊展示）
	useEffect(() => {
		let active = true;
		let sequence = 0;
		const load = async () => {
			const id = ++sequence;
			setLoading(true);
			const refresh = force.current;
			force.current = false;
			try {
				const request = isCloudActive
					? { query: "", sourceId: "all", filters: {}, offset: 0, limit: 1, refresh }
					: { query, sourceId: localSourceId, filters, stockLevel: stockLevel === "all" ? undefined : stockLevel, offset, limit: 50, refresh };
				if (!isCloudActive && onlyFavorites) request.ids = [...favorites];
				const result = await call("reagents_search", { request });
				if (active && id === sequence) {
					setData(result);
					if (!isCloudActive) setError("");
				}
			} catch (reason) {
				if (active && id === sequence && !isCloudActive) {
					setCloudData(null);
					setSelected(current => (isCloudSourceId(current?.sourceId) ? null : current));
					setError(reason?.message || String(reason));
				}
			} finally {
				if (active && id === sequence) setLoading(false);
			}
		};
		// 280ms 防抖：连续输入时先取消上一轮定时器，再用 sequence 丢弃过期响应。
		const initial = setTimeout(load, SEARCH_DEBOUNCE_MS);
		const timer = setInterval(load, 25000);
		return () => {
			active = false;
			clearTimeout(initial);
			clearInterval(timer);
		};
	}, [call, isCloudActive, localSourceId, query, filtersKey, stockLevel, offset, onlyFavorites, favoriteIdsKey, revision]);

	// 加载实验室云端库存
	useEffect(() => {
		if (!isCloudActive) return undefined;
		let active = true;
		let sequence = 0;
		const loadCloud = async () => {
			const id = ++sequence;
			setCloudLoading(true);
			try {
				const request = {
					op: "cloud_search",
					userName: identity.userName,
					userId: identity.userId,
					email: identity.email,
					query,
					sourceId: sourceId === CLOUD_SOURCE_ID ? undefined : sourceId,
					filters,
					stockLevel: stockLevel === "all" ? undefined : stockLevel,
					offset,
					limit: 50
				};
				if (onlyFavorites) request.ids = [...favorites];
				const result = await call("reagents_search", { request });
				if (active && id === sequence) {
					setCloudData(result);
					setError("");
				}
			} catch (reason) {
				if (active && id === sequence) {
					setCloudData(null);
					setSelected(current => (isCloudSourceId(current?.sourceId) ? null : current));
					setError(reason?.message || String(reason));
				}
			} finally {
				if (active && id === sequence) setCloudLoading(false);
			}
		};
		const initial = setTimeout(loadCloud, SEARCH_DEBOUNCE_MS);
		return () => { active = false; clearTimeout(initial); };
	}, [call, isCloudActive, sourceId, cloudStatus?.endpoint, identity.userName, identity.userId, identity.email, query, filtersKey, stockLevel, offset, onlyFavorites, favoriteIdsKey, revision]);

	useEffect(() => {
		if (!selected) return undefined;
		const onEscape = event => {
			if (event.key === "Escape") setSelected(null);
		};
		document.addEventListener("keydown", onEscape);
		return () => document.removeEventListener("keydown", onEscape);
	}, [selected]);

	const triggerRefresh = () => {
		force.current = true;
		if (!cloudStatus?.matched) void refreshCloudStatus(true);
		setRevision(old => old + 1);
	};

	const runAgentExplore = async (targetSourceId, displayName) => {
		setAgentExploringId(targetSourceId);
		setAgentNotice(`Agent 正在深度理解「${displayName}」的字段结构…`);
		try {
			const res = await call("reagents_search", { request: { op: "explore_schema", sourceId: targetSourceId } });
			if (res?.upgraded) {
				setAgentNotice(`Agent 已完成「${displayName}」列映射优化`);
				setRevision(old => old + 1);
			} else {
				setAgentNotice(res?.reason === "no-model"
					? "当前未配置默认 AI 模型，已使用启发式字段映射展示"
					: "已使用启发式字段映射展示（可随时点击「重新识别」重试）");
			}
		} catch (reason) {
			setAgentNotice(`Agent 识别未完成，当前保留启发式展示：${reason?.message || String(reason)}`);
		} finally {
			setAgentExploringId("");
		}
	};

	const importWorkbookFile = async (file, replaceId) => {
		if (!file) return;
		if (!/\.xlsx$/i.test(file.name)) {
			setError("仅支持导入 .xlsx 格式的 Excel 清单文件");
			return;
		}
		setError("");
		setExploringOverlay({ fileName: file.name, stage: "正在读取 Excel 文件并上传清单…", step: 0 });
		try {
			const hostPath = globalThis.__DSH_HOST_PATHS__?.pathFor?.(file) ?? null;
			let imported;
			if (hostPath) {
				setExploringOverlay({ fileName: file.name, stage: "正在解析工作表、表头与列结构…", step: 1 });
				imported = await call("reagents_choose_source", { request: { id: replaceId, path: hostPath } });
			} else {
				const contentBase64 = await fileToBase64(file);
				setExploringOverlay({ fileName: file.name, stage: "正在上传并解析工作表、表头与列结构…", step: 1 });
				imported = await call("reagents_choose_source", { request: { id: replaceId, fileName: file.name, contentBase64 } });
			}
			if (imported?.cancelled) {
				setExploringOverlay(null);
				return;
			}
			const warningCount = Array.isArray(imported.warnings) ? imported.warnings.length : 0;
			setExploringOverlay({
				fileName: file.name,
				stage: `已提取 ${imported.count} 条记录${warningCount ? `，发现 ${warningCount} 条解析提示` : ""}，正在准备检索视图…`,
				step: 2
			});
			setSourceId(imported.sourceId || "all");
			setFilters({});
			setOffset(0);
			force.current = true;
			setRevision(old => old + 1);

			// 启发式秒开列表（短暂过渡后关闭全屏探索页），同时后台触发 Agent 精准列映射
			setTimeout(() => setExploringOverlay(null), 550);
			if (imported.sourceId) {
				void runAgentExplore(imported.sourceId, imported.label || file.name);
			}
		} catch (reason) {
			setExploringOverlay(null);
			setError(reason?.message || String(reason));
		}
	};

	const handlePickAndImport = async replaceId => {
		const file = await pickWorkbookFile();
		if (file) await importWorkbookFile(file, replaceId);
	};

	const handleCloudImport = async () => {
		setCloudAuthChecking(true);
		setError("");
		try {
			const result = await refreshCloudStatus(true);
			if (result?.matched) {
				setSourceId(CLOUD_SOURCE_ID);
				setFilters({});
				setOffset(0);
				setRevision(old => old + 1);
				return;
			}
			setError(result?.error || result?.message || result?.reason || "未匹配到实验室库存权限，请先在词元工坊登录科大账号");
		} finally {
			setCloudAuthChecking(false);
		}
	};

	const handleDropFiles = event => {
		event.preventDefault();
		event.stopPropagation();
		setDragging(false);
		const file = Array.from(event.dataTransfer?.files || []).find(item => /\.xlsx$/i.test(item.name));
		if (!file) {
			setError("请拖入 .xlsx 格式的 Excel 文件");
			return;
		}
		void importWorkbookFile(file);
	};

	const handleRemoveSource = async targetId => {
		try {
			await call("reagents_search", { request: { op: "remove_source", sourceId: targetId } });
			if (sourceId === targetId) setSourceId("all");
			setFilters({});
			setOffset(0);
			setRevision(old => old + 1);
		} catch (reason) {
			setError(reason?.message || String(reason));
		}
	};

	const handleOpenSource = async targetId => {
		try {
			await call("reagents_open_source", { request: { id: targetId } });
		} catch (reason) {
			setError(reason?.message || String(reason));
		}
	};

	const finishGuide = useCallback(() => {
		markReagentsOnboardingDone();
		setGuideOpen(false);
	}, []);

	const handleSaveMapping = async draft => {
		const source = activeSource;
		if (!source) {
			setMappingError("当前没有可映射的清单");
			return;
		}
		setMappingSaving(true);
		setMappingError("");
		try {
			await call("reagents_search", { request: { op: "update_schema", sourceId: source.id, schema: draft } });
			setMappingOpen(false);
			// 新映射可能移除了某个筛选列；清空旧筛选，避免下拉消失后仍残留隐藏谓词。
			setFilters({});
			setOffset(0);
			setAgentNotice(`已保存「${source.label || source.fileName}」的手动字段映射`);
			setRevision(old => old + 1);
		} catch (reason) {
			setMappingError(reason?.message || String(reason));
		} finally {
			setMappingSaving(false);
		}
	};

	const handleToggleFavorite = (key, legacyKey) => {
		setFavorites(current => {
			let next;
			if (current.has(key) || (legacyKey && current.has(legacyKey))) {
				next = new Set(current);
				next.delete(key);
				if (legacyKey) next.delete(legacyKey);
			} else {
				next = toggleFavoriteId(current, key);
			}
			saveFavoriteReagentIds(projectId, next);
			return next;
		});
	};

	const handleCopy = async row => {
		const text = formatReagentClipboardText(row);
		if (!text) return;
		try {
			await writeClipboard(text);
			setCopiedId(row.id);
			if (copyTimer.current) clearTimeout(copyTimer.current);
			copyTimer.current = setTimeout(() => setCopiedId(""), 1800);
		} catch {
			setError("复制到剪贴板失败，请手动在详情弹窗中复制。");
		}
	};

	const localSources = data?.sources || [];
	const cloudFiles = cloudStatus?.matched ? (cloudData?.sources || []) : [];
	const activeSource = localSources.find(item => item.id === sourceId) || (localSources.length === 1 ? localSources[0] : null);
	const isLocalEmpty = !isCloudActive && !loading && localSources.length === 0 && !cloudStatus?.matched && cloudResolved && !exploringOverlay;

	const currentData = isCloudActive ? cloudData : data;
	const cloudAggregatePending = isCloudActive && sourceId === CLOUD_SOURCE_ID && cloudFiles.length > 0;
	const currentLoading = cloudAggregatePending ? true : (isCloudActive ? cloudLoading : loading);
	const visibleRecords = cloudAggregatePending ? [] : (currentData?.records || []);
	const visibleTotal = cloudAggregatePending ? 0 : (currentData?.total || 0);
	const availableFilters = cloudAggregatePending ? [] : (currentData?.availableFilters || []);
	const warnings = isCloudActive ? [] : localSources.filter(s => s.error);

	const dropHandlers = {
		onDragOver: event => { event.preventDefault(); setDragging(true); },
		onDragLeave: event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); },
		onDrop: handleDropFiles
	};

	// 全屏状态 1：Agent 正在探索条目
	if (exploringOverlay) {
		const activeStep = Number(exploringOverlay.step) || 0;
		return h("section", { className: "ib-reagents ib-md3 ib-reagent-fullscreen", "aria-label": "试剂管理" },
			h("div", { className: "ib-reagent-exploring-card", role: "status", "aria-live": "polite" },
				h("div", { className: "ib-reagent-spinner", "aria-hidden": true }),
				h("h2", null, "正在导入并探索条目…"),
				h("p", { className: "ib-reagent-exploring-file" }, exploringOverlay.fileName),
				h("p", { className: "ib-reagent-exploring-stage" }, exploringOverlay.stage),
				h("div", { className: "ib-reagent-progress", "aria-hidden": true },
					h("span", { style: { width: `${Math.min(100, 34 + activeStep * 33)}%` } })),
				h("div", { className: "ib-reagent-exploring-steps" },
					h("span", { "data-active": activeStep >= 0 ? "true" : undefined }, "1. 读取并通用解析全部工作表"),
					h("span", { "data-active": activeStep >= 1 ? "true" : undefined }, "2. 生成启发式条目与检索视图"),
					h("span", { "data-active": activeStep >= 2 ? "true" : undefined }, "3. Agent 优化字段卡片"))));
	}

	return h("section", {
		ref: panelRef,
		className: `ib-reagents ib-md3${dragging ? " is-dragging" : ""}`,
		"aria-label": "试剂管理",
		...dropHandlers
	},
		error ? h("div", { className: "ib-error", role: "alert" }, error) : null,

		// 全屏状态 2：尚未导入任何本地清单时的全屏引导导入页
		isLocalEmpty ? h("div", { className: `ib-reagent-empty-hero${dragging ? " is-dragging" : ""}` },
			h("div", { className: "ib-reagent-empty-icon", "aria-hidden": true }, flaskIcon()),
			h("h2", null, "请导入试剂清单"),
			h("p", null, "拖入任意结构的 Excel（.xlsx）文件到此处，或点击下方按钮选择文件。无需固定表头或试剂分类，Agent 将自动探索条目并生成检索视图。"),
			h("div", { className: "ib-reagent-empty-actions" },
				h("button", {
					type: "button",
					className: "ib-md3-btn ib-md3-btn-filled",
					"data-reagents-guide": "import",
					onClick: () => void handlePickAndImport()
				}, "导入 Excel 清单 (.xlsx)"),
				h("button", {
					type: "button",
					className: "ib-md3-btn ib-md3-btn-tonal ib-reagent-cloud-import",
					"data-reagents-guide": "cloud",
					disabled: cloudAuthChecking,
					onClick: () => void handleCloudImport()
				}, cloudAuthChecking ? "校验中…" : "从云端导入"),
				h("button", {
					type: "button",
					className: "ib-md3-btn ib-md3-btn-text",
					onClick: () => setGuideOpen(true)
				}, "查看指引")),
			h("small", null, "支持同时导入多份表格；修改原 Excel 保存后自动同步")) : h("div", { className: "ib-reagent-workspace" },
			// 搜索框行
			h("div", { className: "ib-reagent-search" },
				h("div", { className: "ib-reagent-search-line", "data-reagents-guide": "search" },
					h("div", { className: "ib-reagent-search-box" },
						searchIcon(),
						h("input", {
							id: "ib-reagent-query",
							type: "search",
							value: query,
							placeholder: isCloudActive ? "检索实验室云端库存…" : "输入任意关键词检索条目（名称、CAS、货号、位置或任意单元格）",
							onChange: event => { setQuery(event.target.value); setOffset(0); }
						})),
					h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-filled", onClick: () => void handlePickAndImport() }, "+ 导入清单"),
					h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-tonal", disabled: currentLoading, onClick: triggerRefresh }, currentLoading ? "同步中…" : "刷新"),
					h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text", onClick: () => setGuideOpen(true) }, "指引"))),

			// 文件来源胶囊：本地清单文件 + 已认证的实验室云端清单
			h("div", { className: "ib-reagent-filters", "data-reagents-guide": "filters" },
				h("div", { className: "ib-reagent-kinds", role: "group", "aria-label": "清单筛选", "data-reagents-guide": "sources" },
					localSources.length ? h("button", {
						type: "button",
						className: "ib-md3-chip",
						"aria-pressed": sourceId === "all",
						onClick: () => { setSourceId("all"); setFilters({}); setOffset(0); }
					}, "全部清单", h("span", null, String(data?.totalAll ?? 0))) : null,
					localSources.map(src => h("button", {
						key: src.id,
						type: "button",
						className: "ib-md3-chip",
						"aria-pressed": sourceId === src.id,
						title: src.path,
						onClick: () => { setSourceId(src.id); setFilters({}); setOffset(0); }
					}, src.label, h("span", null, String(src.count ?? 0)))),
					cloudFiles.length ? cloudFiles.map(file => h("button", {
						key: file.id,
						type: "button",
						className: "ib-md3-chip",
						"aria-pressed": sourceId === file.id,
						title: `${cloudStatus?.labName || "实验室云端清单"} · ${file.label}`,
						onClick: () => { setSourceId(file.id); setFilters({}); setOffset(0); }
					}, file.label, cloudIcon(), h("span", null, String(file.count ?? 0)))) : cloudStatus?.matched ? h("button", {
						key: CLOUD_SOURCE_ID,
						type: "button",
						className: "ib-md3-chip",
						"aria-pressed": sourceId === CLOUD_SOURCE_ID,
						title: "实验室云端清单",
						onClick: () => { setSourceId(CLOUD_SOURCE_ID); setFilters({}); setOffset(0); }
					}, cloudStatus.labName || "实验室云端库存", cloudIcon()) : null,
					h("button", {
						type: "button",
						className: "ib-md3-chip ib-reagent-fav-filter",
						"aria-pressed": onlyFavorites,
						"data-reagents-guide": "favorites",
						onClick: () => { setOnlyFavorites(old => !old); setOffset(0); }
					}, onlyFavorites ? "★ 仅看收藏" : "☆ 课题收藏", h("span", null, String(favorites.size)))),
				availableFilters.map(filterDef => h("label", { key: filterDef.column },
					h("span", null, filterDef.column),
					h("select", {
						"aria-label": filterDef.column,
						value: filters[filterDef.column] || "",
						onChange: event => {
							const val = event.target.value;
							setFilters(old => ({ ...old, [filterDef.column]: val }));
							setOffset(0);
						}
					},
						h("option", { value: "" }, `全部${filterDef.column}`),
						filterDef.options.map(option => h("option", { key: option, value: option }, option))))),
				h("label", { className: "ib-reagent-stock-filter", "data-reagents-guide": "filters" },
					h("span", null, "库存状态"),
					h("select", {
						"aria-label": "库存状态",
						value: stockLevel,
						onChange: event => { setStockLevel(event.target.value); setOffset(0); }
					},
						STOCK_FILTERS.map(([value, label]) => h("option", { key: value, value }, label))))),

			// Agent 探索提示条 / 选中清单操作条
			!isCloudActive && (agentNotice || activeSource) ? h("div", { className: "ib-reagent-agent-bar", "data-reagents-guide": "mapping" },
				h("div", { className: "ib-reagent-agent-info" },
					h("span", { className: "ib-reagent-schema-pill", "data-mode": activeSource?.schema?.mode || "heuristic" },
						agentExploringId ? "Agent 探索中…" : activeSource?.schema?.mode === "agent" ? "Agent 智能映射" : "启发式映射"),
					h("span", null, agentNotice || activeSource?.schema?.summary || "")),
				activeSource ? h("div", { className: "ib-reagent-agent-actions" },
					h("button", {
						type: "button",
						className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm",
						disabled: Boolean(agentExploringId),
						onClick: () => void runAgentExplore(activeSource.id, activeSource.label)
					}, agentExploringId === activeSource.id ? "识别中…" : "重新识别"),
					h("button", {
						type: "button",
						className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm",
						disabled: Boolean(agentExploringId),
						onClick: () => { setMappingError(""); setMappingOpen(true); }
					}, "字段映射"),
					h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm", onClick: () => void handleOpenSource(activeSource.id) }, "打开原表"),
					h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-danger ib-md3-btn-sm", onClick: () => void handleRemoveSource(activeSource.id) }, "移除")) : null) : null,

			warnings.map(source => h("div", { className: "ib-reagent-source-warning", role: "status", key: source.id },
				`${source.label}：${source.error}${source.stale ? "，当前显示上次读取的数据。" : "。"}`)),

			h("div", { className: "ib-reagent-results-head", role: "status" },
				h("b", null, currentLoading ? "正在检索…" : `找到 ${visibleTotal} 条${onlyFavorites ? "（已筛选收藏）" : ""}`),
				h("span", null, currentData?.checkedAt ? `最近同步 ${formatSourceTime(currentData.checkedAt)}` : "")),

			h("div", { className: "ib-reagent-results", key: `${sourceId}:${offset}`, "aria-busy": currentLoading },
				visibleRecords.map((row, idx) => {
					const favKey = reagentFavoriteKey(row);
					const starred = favorites.has(favKey) || Boolean(row.legacyStableKey && favorites.has(row.legacyStableKey));
					const copied = copiedId === row.id;
					return h("article", { className: "ib-reagent-row", key: `${row.sourceId || sourceId}:${row.id}:${row.row ?? idx}`, "data-reagent-id": row.id },
						h("div", { className: "ib-reagent-main" },
							h("div", { className: "ib-reagent-title-line" },
								h("button", {
									type: "button",
									className: "ib-reagent-star",
									"aria-pressed": starred,
									title: starred ? "取消本课题收藏" : "收藏到本课题常用试剂",
									onClick: () => handleToggleFavorite(favKey, row.legacyStableKey)
								}, starred ? "★" : "☆"),
								h("button", { className: "ib-reagent-name", onClick: () => setSelected(row) }, row.title)),
							row.subtitle ? h("div", { className: "ib-reagent-subtitle" }, row.subtitle) : null,
							(row.badges || []).length ? h("div", { className: "ib-reagent-identifiers" },
								row.badges.map((badge, idx) => h("span", { key: idx }, badge.label ? `${badge.label}：${badge.value}` : badge.value))) : null,
							row.casAsDate ? h("div", { className: "ib-reagent-inline-warning" }, "CAS 列在 Excel 中被存为日期，原始文本可能已丢失") : null,
							h("small", null, `${row.sourceLabel}${row.fileName && row.fileName !== row.sourceLabel ? ` · ${row.fileName}` : ""} · ${row.sheet} · 第 ${row.row} 行`)),
						h("div", { className: "ib-reagent-place" },
							row.location ? h("small", null, "位置") : null,
							h("span", null, row.location || "—")),
						h("div", { className: "ib-reagent-stock" },
							row.statusText ? h("small", null, "库存/状态") : null,
							h("span", null, row.statusText || "—"),
							row.stockLevel ? h("small", { className: "ib-reagent-stock-badge", "data-level": row.stockLevel }, STOCK_LABELS[row.stockLevel] || "未识别") : null),
						h("div", { className: "ib-reagent-row-actions" },
							h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
							h("button", { className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.title} 详情` }, "详情")));
				})),

			!currentLoading && !visibleRecords.length ? h("div", { className: "ib-lit-empty" },
				onlyFavorites
					? "当前筛选条件下没有收藏的条目，可点击条目左侧 ☆ 收藏。"
					: "没有匹配的条目，试试其他关键词或清空筛选条件。") : null,

			!cloudAggregatePending && currentData?.total > currentData?.limit ? h("div", { className: "ib-reagent-pagination" },
				h("span", null, `${currentData.offset + 1}–${Math.min(currentData.offset + currentData.limit, currentData.total)} / ${currentData.total}`),
				h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", disabled: currentLoading || currentData.offset === 0, onClick: () => setOffset(Math.max(0, currentData.offset - currentData.limit)) }, "上一页"),
				h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", disabled: currentLoading || currentData.offset + currentData.limit >= currentData.total, onClick: () => setOffset(currentData.offset + currentData.limit) }, "下一页")) : null),

		// 详情弹窗
		selected ? createPortal(
			h("div", { className: "ib-overlay ib-reagent-modal ib-md3", onClick: event => { if (event.target === event.currentTarget) setSelected(null); } },
				h("section", { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "试剂条目详情" },
					h("header", null,
						h("h2", null, selected.title),
						h("button", { className: "ib-md3-icon-btn", type: "button", "aria-label": "关闭", title: "关闭", autoFocus: true, onClick: () => setSelected(null) }, closeIcon())),
					h("div", { className: "ib-reagent-dialog-body" },
						h("p", null, `${selected.sourceLabel} / ${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
						selected.casAsDate ? h("div", { className: "ib-reagent-source-warning", role: "status" },
							"检测到 CAS 列被 Excel 存为日期，原始 CAS 文本可能已丢失。请核对原表，并在 Excel 中将该列设为文本后重新保存/导入。") : null,
						h("dl", null,
							(selected.fields || []).map((field, index) =>
								h("div", { key: index, "data-warning": /日期/.test(field.note || "") ? "true" : undefined },
									h("dt", null, field.label),
									h("dd", null, field.value, field.note ? h("small", null, field.note) : null))))),
					h("footer", null,
						h("button", { className: "ib-md3-btn ib-md3-btn-tonal", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制条目信息"),
						selected.sourceId && !isCloudSourceId(selected.sourceId)
							? h("button", { className: "ib-md3-btn ib-md3-btn-text", type: "button", onClick: () => void handleOpenSource(selected.sourceId) }, "打开原始清单")
							: null))),
			document.body) : null,
		mappingOpen && activeSource ? h(ReagentMappingDialog, {
			source: activeSource,
			onClose: () => setMappingOpen(false),
			onSave: handleSaveMapping,
			saving: mappingSaving,
			error: mappingError
		}) : null,
		h(ReagentsOnboardingGuide, {
			active: guideOpen && active,
			onFinish: finishGuide,
			onSkip: finishGuide,
			scopeRef: panelRef
		}));
}
