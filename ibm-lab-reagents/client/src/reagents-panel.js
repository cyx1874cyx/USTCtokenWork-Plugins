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

const CLOUD_SOURCE_ID = "lab-cloud";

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

export function ReagentPanel({ call, project, ctx }) {
	const projectId = project?.id || "_lab";
	const identity = useTokenWorksIdentity(ctx);

	const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
	const [sourceId, setSourceId] = useProjectViewValue("_lab", "reagents-source", "all");
	const [filters, setFilters] = useState({});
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
					: { query, sourceId: localSourceId, filters, offset, limit: 50, refresh };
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
		const initial = setTimeout(load, 120);
		const timer = setInterval(load, 25000);
		return () => {
			active = false;
			clearTimeout(initial);
			clearInterval(timer);
		};
	}, [call, isCloudActive, localSourceId, query, filtersKey, offset, onlyFavorites, favoriteIdsKey, revision]);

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
		const initial = setTimeout(loadCloud, 120);
		return () => { active = false; clearTimeout(initial); };
	}, [call, isCloudActive, sourceId, cloudStatus?.endpoint, identity.userName, identity.userId, identity.email, query, filtersKey, offset, onlyFavorites, favoriteIdsKey, revision]);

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
		setExploringOverlay({ fileName: file.name, stage: "正在解析 Excel 工作表与列结构…" });
		try {
			const hostPath = globalThis.__DSH_HOST_PATHS__?.pathFor?.(file) ?? null;
			let imported;
			if (hostPath) {
				imported = await call("reagents_choose_source", { request: { id: replaceId, path: hostPath } });
			} else {
				const contentBase64 = await fileToBase64(file);
				imported = await call("reagents_choose_source", { request: { id: replaceId, fileName: file.name, contentBase64 } });
			}
			if (imported?.cancelled) {
				setExploringOverlay(null);
				return;
			}
			setExploringOverlay({
				fileName: file.name,
				stage: `已提取 ${imported.count} 条记录，Agent 正在探索最优条目展示…`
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
		return h("section", { className: "ib-reagents ib-reagent-fullscreen", "aria-label": "试剂管理" },
			h("div", { className: "ib-reagent-exploring-card", role: "status", "aria-live": "polite" },
				h("div", { className: "ib-reagent-spinner", "aria-hidden": true }),
				h("h2", null, "Agent 正在探索条目…"),
				h("p", { className: "ib-reagent-exploring-file" }, exploringOverlay.fileName),
				h("p", { className: "ib-reagent-exploring-stage" }, exploringOverlay.stage),
				h("div", { className: "ib-reagent-exploring-steps" },
					h("span", null, "1. 通用解析全部工作表"),
					h("span", null, "2. 启发式秒开条目列表"),
					h("span", null, "3. Agent 智能优化字段卡片"))));
	}

	return h("section", {
		className: `ib-reagents${dragging ? " is-dragging" : ""}`,
		"aria-label": "试剂管理",
		...dropHandlers
	},
		// 顶部账号信息条（云端清单已作为文件来源展示）
		h("div", { className: "ib-reagent-mode-bar" },
			h("div", { className: "ib-reagent-mode-right" },
				(cloudStatus?.hostIdentity?.userName || identity.userName) ? h("span", {
					className: "ib-reagent-user-chip",
					title: cloudStatus?.hostIdentity?.email
						? `词元工坊已认证身份：${cloudStatus.hostIdentity.userName} (${cloudStatus.hostIdentity.email})`
						: "当前词元工坊登录账号"
				}, `账号：${cloudStatus?.hostIdentity?.userName || identity.userName}${cloudStatus?.hostIdentity?.email ? ` · ${cloudStatus.hostIdentity.email}` : ""}`) : null)),

		error ? h("div", { className: "ib-error", role: "alert" }, error) : null,

		// 全屏状态 2：尚未导入任何本地清单时的全屏引导导入页
		isLocalEmpty ? h("div", { className: `ib-reagent-empty-hero${dragging ? " is-dragging" : ""}` },
			h("div", { className: "ib-reagent-empty-icon", "aria-hidden": true }, "🧪"),
			h("h2", null, "请导入试剂清单"),
			h("p", null, "拖入任意结构的 Excel（.xlsx）文件到此处，或点击下方按钮选择文件。无需固定表头或试剂分类，Agent 将自动探索条目并生成检索视图。"),
			h("div", { className: "ib-reagent-empty-actions" },
				h("button", {
					type: "button",
					className: "ib-btn",
					"data-primary": true,
					onClick: () => void handlePickAndImport()
				}, "导入 Excel 清单 (.xlsx)"),
				h("button", {
					type: "button",
					className: "ib-btn ib-reagent-cloud-import",
					disabled: cloudAuthChecking,
					onClick: () => void handleCloudImport()
				}, cloudAuthChecking ? "校验中…" : "从云端导入")),
			h("small", null, "支持同时导入多份表格；修改原 Excel 保存后自动同步")) : h("div", { className: "ib-reagent-workspace" },
			// 搜索框行
			h("div", { className: "ib-reagent-search" },
				h("div", { className: "ib-reagent-search-line" },
					h("input", {
						id: "ib-reagent-query",
						type: "search",
						value: query,
						placeholder: isCloudActive ? "检索实验室云端库存…" : "输入任意关键词检索条目（名称、CAS、货号、位置或任意单元格）",
						onChange: event => { setQuery(event.target.value); setOffset(0); }
					}),
					h("button", { type: "button", className: "ib-act", onClick: () => void handlePickAndImport() }, "+ 导入清单"),
					h("button", { type: "button", className: "ib-act", disabled: currentLoading, onClick: triggerRefresh }, currentLoading ? "同步中…" : "刷新"))),

			// 文件来源胶囊：本地清单文件 + 已认证的实验室云端清单
			h("div", { className: "ib-reagent-filters" },
				h("div", { className: "ib-reagent-kinds", role: "group", "aria-label": "清单筛选" },
					localSources.length ? h("button", {
						type: "button",
						className: "ib-act",
						"aria-pressed": sourceId === "all",
						onClick: () => { setSourceId("all"); setFilters({}); setOffset(0); }
					}, "全部清单", h("span", null, String(data?.totalAll ?? 0))) : null,
					localSources.map(src => h("button", {
						key: src.id,
						type: "button",
						className: "ib-act",
						"aria-pressed": sourceId === src.id,
						title: src.path,
						onClick: () => { setSourceId(src.id); setFilters({}); setOffset(0); }
					}, src.label, h("span", null, String(src.count ?? 0)))),
					cloudFiles.length ? cloudFiles.map(file => h("button", {
						key: file.id,
						type: "button",
						className: "ib-act",
						"aria-pressed": sourceId === file.id,
						title: `${cloudStatus?.labName || "实验室云端清单"} · ${file.label}`,
						onClick: () => { setSourceId(file.id); setFilters({}); setOffset(0); }
					}, file.label, cloudIcon(), h("span", null, String(file.count ?? 0)))) : cloudStatus?.matched ? h("button", {
						key: CLOUD_SOURCE_ID,
						type: "button",
						className: "ib-act",
						"aria-pressed": sourceId === CLOUD_SOURCE_ID,
						title: "实验室云端清单",
						onClick: () => { setSourceId(CLOUD_SOURCE_ID); setFilters({}); setOffset(0); }
					}, cloudStatus.labName || "实验室云端库存", cloudIcon()) : null,
					h("button", {
						type: "button",
						className: "ib-act ib-reagent-fav-filter",
						"aria-pressed": onlyFavorites,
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
						filterDef.options.map(option => h("option", { key: option, value: option }, option)))))),

			// Agent 探索提示条 / 选中清单操作条
			!isCloudActive && (agentNotice || activeSource) ? h("div", { className: "ib-reagent-agent-bar" },
				h("div", { className: "ib-reagent-agent-info" },
					h("span", { className: "ib-reagent-schema-pill", "data-mode": activeSource?.schema?.mode || "heuristic" },
						agentExploringId ? "Agent 探索中…" : activeSource?.schema?.mode === "agent" ? "Agent 智能映射" : "启发式映射"),
					h("span", null, agentNotice || activeSource?.schema?.summary || "")),
				activeSource ? h("div", { className: "ib-reagent-agent-actions" },
					h("button", {
						type: "button",
						className: "ib-act",
						disabled: Boolean(agentExploringId),
						onClick: () => void runAgentExplore(activeSource.id, activeSource.label)
					}, agentExploringId === activeSource.id ? "识别中…" : "重新识别"),
					h("button", { type: "button", className: "ib-act", onClick: () => void handleOpenSource(activeSource.id) }, "打开原表"),
					h("button", { type: "button", className: "ib-act", onClick: () => void handleRemoveSource(activeSource.id) }, "移除")) : null) : null,

			warnings.map(source => h("div", { className: "ib-reagent-source-warning", role: "status", key: source.id },
				`${source.label}：${source.error}${source.stale ? "，当前显示上次读取的数据。" : "。"}`)),

			h("div", { className: "ib-reagent-results-head", role: "status" },
				h("b", null, currentLoading ? "正在检索…" : `找到 ${visibleTotal} 条${onlyFavorites ? "（已筛选收藏）" : ""}`),
				h("span", null, currentData?.checkedAt ? `最近同步 ${formatSourceTime(currentData.checkedAt)}` : "")),

			h("div", { className: "ib-reagent-results", "aria-busy": currentLoading },
				visibleRecords.map(row => {
					const favKey = reagentFavoriteKey(row);
					const starred = favorites.has(favKey) || Boolean(row.legacyStableKey && favorites.has(row.legacyStableKey));
					const copied = copiedId === row.id;
					return h("article", { className: "ib-reagent-row", key: row.id, "data-reagent-id": row.id },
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
							h("small", null, `${row.sourceLabel}${row.fileName && row.fileName !== row.sourceLabel ? ` · ${row.fileName}` : ""} · ${row.sheet} · 第 ${row.row} 行`)),
						h("div", { className: "ib-reagent-place" },
							row.location ? h("small", null, "位置") : null,
							h("span", null, row.location || "—")),
						h("div", { className: "ib-reagent-stock" },
							row.statusText ? h("small", null, "库存/状态") : null,
							h("span", null, row.statusText || "—")),
						h("div", { className: "ib-reagent-row-actions" },
							h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
							h("button", { className: "ib-act", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.title} 详情` }, "详情")));
				})),

			!currentLoading && !visibleRecords.length ? h("div", { className: "ib-lit-empty" },
				onlyFavorites
					? "当前筛选条件下没有收藏的条目，可点击条目左侧 ☆ 收藏。"
					: "没有匹配的条目，试试其他关键词或清空筛选条件。") : null,

			!cloudAggregatePending && currentData?.total > currentData?.limit ? h("div", { className: "ib-reagent-pagination" },
				h("span", null, `${currentData.offset + 1}–${Math.min(currentData.offset + currentData.limit, currentData.total)} / ${currentData.total}`),
				h("button", { className: "ib-act", disabled: currentLoading || currentData.offset === 0, onClick: () => setOffset(Math.max(0, currentData.offset - currentData.limit)) }, "上一页"),
				h("button", { className: "ib-act", disabled: currentLoading || currentData.offset + currentData.limit >= currentData.total, onClick: () => setOffset(currentData.offset + currentData.limit) }, "下一页")) : null),

		// 详情弹窗
		selected ? createPortal(
			h("div", { className: "ib-overlay ib-reagent-modal", onClick: event => { if (event.target === event.currentTarget) setSelected(null); } },
				h("section", { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "试剂条目详情" },
					h("header", null,
						h("h2", null, selected.title),
						h("button", { className: "ib-act", autoFocus: true, onClick: () => setSelected(null) }, "关闭")),
					h("p", null, `${selected.sourceLabel} / ${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
					h("dl", null,
						(selected.fields || []).map((field, index) =>
							h("div", { key: index },
								h("dt", null, field.label),
								h("dd", null, field.value, field.note ? h("small", null, field.note) : null)))),
					h("footer", null,
						h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制条目信息"),
						selected.sourceId && !isCloudSourceId(selected.sourceId)
							? h("button", { className: "ib-act", type: "button", onClick: () => void handleOpenSource(selected.sourceId) }, "打开原始清单")
							: null))),
			document.body) : null);
}
