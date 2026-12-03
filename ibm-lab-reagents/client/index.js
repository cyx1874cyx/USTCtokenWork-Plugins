window.__ModuleLoader__.load({ id: "@ibm-lab/reagents", factory: (require) => { var module = { exports: {} }; var exports = module.exports; Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// client/src/entry.js
var entry_exports = {};
__export(entry_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(entry_exports);

// ../dsh-lab-agent/client/src/h.js
var import_react = __toESM(require("react"), 1);
var h = import_react.default.createElement;

// ../dsh-lab-agent/client/src/project-view-state.js
var import_react2 = require("react");
var cache = /* @__PURE__ */ new Map();
var viewKey = (projectId, field) => `ib-project-view:${encodeURIComponent(projectId)}:${field}`;
function readValue(key2, fallback) {
  try {
    const raw = localStorage.getItem(key2);
    if (raw !== null) {
      const value = JSON.parse(raw);
      if (typeof value === typeof fallback && (typeof value !== "number" || Number.isFinite(value) && value >= 0)) {
        cache.set(key2, value);
        return value;
      }
    }
  } catch {
  }
  return cache.has(key2) ? cache.get(key2) : fallback;
}
function writeValue(key2, value) {
  cache.set(key2, value);
  try {
    localStorage.setItem(key2, JSON.stringify(value));
  } catch {
  }
}
function useProjectViewValue(projectId, field, fallback) {
  const key2 = viewKey(projectId, field);
  const [state2, setState] = (0, import_react2.useState)(() => ({ key: key2, value: readValue(key2, fallback) }));
  const value = state2.key === key2 ? state2.value : readValue(key2, fallback);
  if (state2.key !== key2) setState({ key: key2, value });
  const update = (0, import_react2.useCallback)((next) => {
    const value2 = typeof next === "function" ? next(readValue(key2, fallback)) : next;
    writeValue(key2, value2);
    setState({ key: key2, value: value2 });
  }, [key2, fallback]);
  return [value, update];
}

// ../dsh-lab-agent/client/src/plugin-switches.js
var STORAGE_KEY = "ibm-lab:plugin-soft";
function load() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}");
    return parsed !== null && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
var state = load();

// ../dsh-lab-agent/client/src/module-registry.js
var REGISTRY_KEY = Symbol.for("ibm.lab.workbench");
function store() {
  const existing = globalThis[REGISTRY_KEY];
  if (existing !== void 0) return existing;
  const created = { modules: /* @__PURE__ */ new Map(), listeners: /* @__PURE__ */ new Set() };
  globalThis[REGISTRY_KEY] = created;
  return created;
}
function notify(state2) {
  for (const listener of [...state2.listeners]) {
    try {
      listener();
    } catch {
    }
  }
}
function registerWorkbenchModule(module2) {
  if (module2 === null || typeof module2 !== "object") throw new TypeError("工作台模块必须是对象");
  if (typeof module2.id !== "string" || module2.id.length === 0) throw new TypeError("工作台模块缺少 id");
  if (typeof module2.label !== "string" || module2.label.length === 0) throw new TypeError(`工作台模块 ${module2.id} 缺少 label`);
  if (typeof module2.render !== "function") throw new TypeError(`工作台模块 ${module2.id} 缺少 render 组件`);
  const state2 = store();
  const row = Object.freeze({ caption: "", icon: "file", order: 100, override: false, ...module2 });
  state2.modules.set(row.id, row);
  notify(state2);
  return () => {
    if (state2.modules.get(module2.id)?.label === row.label && state2.modules.get(module2.id)?.render === row.render) {
      state2.modules.delete(module2.id);
      notify(state2);
    }
  };
}

// ../dsh-lab-agent/client/src/panel-registry.js
var REGISTRY_KEY2 = Symbol.for("ibm.lab.project-panels");

// ../dsh-lab-agent/client/src/mode.js
var STATE_KEY = Symbol.for("ibm.lab:mode-state");

// ../dsh-lab-agent/client/src/components-core.js
var import_react3 = __toESM(require("react"), 1);

// ../dsh-lab-agent/client/src/desktop-client.js
var key = Symbol.for("ibm.lab.desktop-client");

// ../dsh-lab-agent/client/src/components-templates.js
var import_react4 = require("react");

// ../dsh-lab-agent/client/src/entry-conversation.js
var import_react5 = require("react");

// ../dsh-lab-agent/client/src/reading-context-menu.js
var import_react6 = require("react");
var import_react_dom = require("react-dom");

// ../dsh-lab-agent/client/src/reading-interactions.js
var import_react7 = require("react");

// ../dsh-lab-agent/client/src/reading-link-upload.js
var import_react8 = require("react");

// ../dsh-lab-agent/client/src/reader-host.js
var HOST_KEY = Symbol.for("ibm.lab.reader-host");

// ../dsh-lab-agent/client/src/subagent-host.js
var HOST_KEY2 = Symbol.for("ibm.lab.subagent-host");

// ../dsh-lab-agent/client/src/file-encoding.js
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`无法读取文件：${file?.name ?? "未命名"}`));
    reader.onload = () => {
      const value = String(reader.result ?? "");
      const comma = value.indexOf(",");
      if (comma < 0) reject(new Error(`无法编码文件：${file?.name ?? "未命名"}`));
      else resolve(value.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

// ../dsh-lab-agent/client/src/sdk.js
function injectStyle(id, css) {
  if (typeof document === "undefined" || document.head === void 0) return () => {
  };
  const previous = document.getElementById(id);
  if (previous !== null) previous.remove();
  const style = document.createElement("style");
  style.id = id;
  style.textContent = String(css ?? "");
  document.head.appendChild(style);
  return () => {
    if (style.parentNode !== null) style.remove();
  };
}

// client/src/reagents-panel.js
var import_react9 = require("react");
var import_react_dom2 = require("react-dom");

// client/src/reagents-helpers.js
var FAVORITES_PREFIX = "ibm-lab:reagents-favorites:";
function normalizedPart(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
}
function reagentFavoriteKey(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.stableKey === "string" && row.stableKey.length > 0) return row.stableKey;
  const entries = Object.entries(row.values || {}).sort(([a], [b]) => a.localeCompare(b, "zh-CN")).map(([k, v]) => `${normalizedPart(k)}=${normalizedPart(v)}`).join("");
  if (entries) return `${normalizedPart(row.fileName)}|${entries}`;
  return [row.sourceId, row.title || row.name, row.location, row.statusText].map(normalizedPart).join("");
}
function favoritesStorageKey(projectId) {
  return `${FAVORITES_PREFIX}${projectId || "_global"}`;
}
function loadFavoriteReagentIds(projectId, storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(favoritesStorageKey(projectId));
    if (!raw) return /* @__PURE__ */ new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string" && id.length > 0) : []);
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function saveFavoriteReagentIds(projectId, ids, storage = globalThis.localStorage) {
  try {
    const list = [...ids].filter((id) => typeof id === "string" && id.length > 0);
    storage?.setItem?.(favoritesStorageKey(projectId), JSON.stringify(list));
  } catch {
  }
}
function toggleFavoriteId(current, id) {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}
function formatReagentClipboardText(row) {
  if (!row || typeof row !== "object") return "";
  const badges = (row.badges || []).map((b) => b.label ? `${b.label}：${b.value}` : b.value);
  const parts = [
    row.title || row.name ? `名称：${row.title || row.name}` : "",
    row.subtitle ? `说明：${row.subtitle}` : "",
    ...badges,
    row.location ? `存放位置：${row.location}` : "",
    row.statusText ? `库存/状态：${row.statusText}` : ""
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(" | ");
  return (row.fields || []).map((f) => `${f.label}：${f.value}`).join(" | ");
}
function formatSourceTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { hour12: false });
}

// client/src/reagents-panel.js
function pickWorkbookFile() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    input.style.display = "none";
    let settled = false;
    const finish = (file) => {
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
function useTokenWorksIdentity(ctx) {
  const [identity, setIdentity] = (0, import_react9.useState)({ userName: "", userId: "", email: "", loaded: false });
  (0, import_react9.useEffect)(() => {
    let alive = true;
    let timer = 0;
    let missingAttempts = 0;
    const read = async () => {
      if (!alive) return;
      let accounts = null;
      try {
        accounts = ctx?.get?.("remote.oidcAccounts") ?? null;
      } catch {
      }
      if (!accounts || typeof accounts.status !== "function") {
        missingAttempts += 1;
        if (alive) {
          setIdentity((old) => old.loaded ? old : { ...old, loaded: true });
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
          timer = setTimeout(read, userName ? 6e4 : 3e3);
        }
      } catch {
        if (alive) {
          setIdentity((old) => old.loaded ? old : { ...old, loaded: true });
          timer = setTimeout(read, 5e3);
        }
      }
    };
    void read();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [ctx]);
  return identity;
}
function ReagentPanel({ call, project, ctx }) {
  const projectId = project?.id || "_lab";
  const identity = useTokenWorksIdentity(ctx);
  const [tab, setTab] = (0, import_react9.useState)("local");
  const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
  const [sourceId, setSourceId] = useProjectViewValue("_lab", "reagents-source", "all");
  const [filters, setFilters] = (0, import_react9.useState)({});
  const [onlyFavorites, setOnlyFavorites] = (0, import_react9.useState)(false);
  const [favorites, setFavorites] = (0, import_react9.useState)(() => loadFavoriteReagentIds(projectId));
  const [offset, setOffset] = (0, import_react9.useState)(0);
  const [data, setData] = (0, import_react9.useState)(null);
  const [loading, setLoading] = (0, import_react9.useState)(true);
  const [error, setError] = (0, import_react9.useState)("");
  const [revision, setRevision] = (0, import_react9.useState)(0);
  const [selected, setSelected] = (0, import_react9.useState)(null);
  const [copiedId, setCopiedId] = (0, import_react9.useState)("");
  const [dragging, setDragging] = (0, import_react9.useState)(false);
  const [exploringOverlay, setExploringOverlay] = (0, import_react9.useState)(null);
  const [agentExploringId, setAgentExploringId] = (0, import_react9.useState)("");
  const [agentNotice, setAgentNotice] = (0, import_react9.useState)("");
  const [cloudStatus, setCloudStatus] = (0, import_react9.useState)(null);
  const [cloudData, setCloudData] = (0, import_react9.useState)(null);
  const [cloudLoading, setCloudLoading] = (0, import_react9.useState)(false);
  const [cloudModalOpen, setCloudModalOpen] = (0, import_react9.useState)(false);
  const [cloudEndpointInput, setCloudEndpointInput] = (0, import_react9.useState)("");
  const [cloudLabNameInput, setCloudLabNameInput] = (0, import_react9.useState)("实验室云端库存");
  const [cloudSaving, setCloudSaving] = (0, import_react9.useState)(false);
  const force = (0, import_react9.useRef)(false);
  const copyTimer = (0, import_react9.useRef)(0);
  (0, import_react9.useEffect)(() => {
    setFavorites(loadFavoriteReagentIds(projectId));
  }, [projectId]);
  (0, import_react9.useEffect)(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  (0, import_react9.useEffect)(() => {
    setCloudData(null);
    setCloudStatus(null);
    setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
  }, [identity.userName, identity.userId, identity.email]);
  const refreshCloudStatus = (0, import_react9.useCallback)(async (forceCheck = false) => {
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
        setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
        setTab((current) => current === "cloud" ? "local" : current);
      }
      if (result?.endpoint) setCloudEndpointInput(result.endpoint);
      if (result?.labName) setCloudLabNameInput(result.labName);
    } catch {
      setCloudData(null);
      setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
      setTab((current) => current === "cloud" ? "local" : current);
    }
  }, [call, identity.userName, identity.userId, identity.email]);
  (0, import_react9.useEffect)(() => {
    if (!identity.loaded) return;
    void refreshCloudStatus(false);
  }, [identity.loaded, identity.userName, refreshCloudStatus]);
  const favoriteIdsKey = onlyFavorites ? [...favorites].sort().join("\n") : "";
  const filtersKey = JSON.stringify(filters);
  (0, import_react9.useEffect)(() => {
    if (tab !== "local") return void 0;
    let active = true;
    let sequence = 0;
    const load2 = async () => {
      const id = ++sequence;
      setLoading(true);
      const refresh = force.current;
      force.current = false;
      try {
        const request = { query, sourceId, filters, offset, limit: 50, refresh };
        if (onlyFavorites) request.ids = [...favorites];
        const result = await call("reagents_search", { request });
        if (active && id === sequence) {
          setData(result);
          setError("");
        }
      } catch (reason) {
        if (active && id === sequence) {
          setCloudData(null);
          setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
          setError(reason?.message || String(reason));
        }
      } finally {
        if (active && id === sequence) setLoading(false);
      }
    };
    const initial = setTimeout(load2, 120);
    const timer = setInterval(load2, 25e3);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [call, tab, query, sourceId, filtersKey, offset, onlyFavorites, favoriteIdsKey, revision]);
  (0, import_react9.useEffect)(() => {
    if (tab !== "cloud") return void 0;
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
          setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
          setError(reason?.message || String(reason));
        }
      } finally {
        if (active && id === sequence) setCloudLoading(false);
      }
    };
    const initial = setTimeout(loadCloud, 120);
    return () => {
      active = false;
      clearTimeout(initial);
    };
  }, [call, tab, cloudStatus?.endpoint, identity.userName, identity.userId, identity.email, query, filtersKey, offset, onlyFavorites, favoriteIdsKey, revision]);
  (0, import_react9.useEffect)(() => {
    if (!selected && !cloudModalOpen) return void 0;
    const onEscape = (event) => {
      if (event.key === "Escape") {
        setSelected(null);
        setCloudModalOpen(false);
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [selected, cloudModalOpen]);
  const triggerRefresh = () => {
    force.current = true;
    setRevision((old) => old + 1);
  };
  const runAgentExplore = async (targetSourceId, displayName) => {
    setAgentExploringId(targetSourceId);
    setAgentNotice(`Agent 正在深度理解「${displayName}」的字段结构…`);
    try {
      const res = await call("reagents_search", { request: { op: "explore_schema", sourceId: targetSourceId } });
      if (res?.upgraded) {
        setAgentNotice(`Agent 已完成「${displayName}」列映射优化`);
        setRevision((old) => old + 1);
      } else {
        setAgentNotice(res?.reason === "no-model" ? "当前未配置默认 AI 模型，已使用启发式字段映射展示" : "已使用启发式字段映射展示（可随时点击「重新识别」重试）");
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
      setTab("local");
      setSourceId(imported.sourceId || "all");
      setFilters({});
      setOffset(0);
      force.current = true;
      setRevision((old) => old + 1);
      setTimeout(() => setExploringOverlay(null), 550);
      if (imported.sourceId) {
        void runAgentExplore(imported.sourceId, imported.label || file.name);
      }
    } catch (reason) {
      setExploringOverlay(null);
      setError(reason?.message || String(reason));
    }
  };
  const handlePickAndImport = async (replaceId) => {
    const file = await pickWorkbookFile();
    if (file) await importWorkbookFile(file, replaceId);
  };
  const handleDropFiles = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = Array.from(event.dataTransfer?.files || []).find((item) => /\.xlsx$/i.test(item.name));
    if (!file) {
      setError("请拖入 .xlsx 格式的 Excel 文件");
      return;
    }
    void importWorkbookFile(file);
  };
  const handleRemoveSource = async (targetId) => {
    try {
      await call("reagents_search", { request: { op: "remove_source", sourceId: targetId } });
      if (sourceId === targetId) setSourceId("all");
      setFilters({});
      setOffset(0);
      setRevision((old) => old + 1);
    } catch (reason) {
      setError(reason?.message || String(reason));
    }
  };
  const handleOpenSource = async (targetId) => {
    try {
      await call("reagents_open_source", { request: { id: targetId } });
    } catch (reason) {
      setError(reason?.message || String(reason));
    }
  };
  const handleToggleFavorite = (key2, legacyKey) => {
    setFavorites((current) => {
      let next;
      if (current.has(key2) || legacyKey && current.has(legacyKey)) {
        next = new Set(current);
        next.delete(key2);
        if (legacyKey) next.delete(legacyKey);
      } else {
        next = toggleFavoriteId(current, key2);
      }
      saveFavoriteReagentIds(projectId, next);
      return next;
    });
  };
  const handleCopy = async (row) => {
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
  const handleSaveCloudConfig = async (event) => {
    event.preventDefault();
    setCloudSaving(true);
    setError("");
    try {
      setCloudData(null);
      setSelected((current) => current?.sourceId === "lab-cloud" ? null : current);
      setFilters({});
      setOffset(0);
      await call("reagents_search", {
        request: {
          op: "cloud_config",
          endpoint: cloudEndpointInput.trim(),
          labName: cloudLabNameInput.trim() || "实验室云端库存"
        }
      });
      await refreshCloudStatus(true);
      setRevision((old) => old + 1);
      setCloudModalOpen(false);
    } catch (reason) {
      setError(reason?.message || String(reason));
    } finally {
      setCloudSaving(false);
    }
  };
  const localSources = data?.sources || [];
  const activeSource = localSources.find((item) => item.id === sourceId) || (localSources.length === 1 ? localSources[0] : null);
  const isLocalEmpty = tab === "local" && !loading && localSources.length === 0 && !exploringOverlay;
  const isCloudActive = tab === "cloud" && cloudStatus?.matched === true;
  const currentData = isCloudActive ? cloudData : data;
  const currentLoading = isCloudActive ? cloudLoading : loading;
  const visibleRecords = currentData?.records || [];
  const visibleTotal = currentData?.total || 0;
  const availableFilters = currentData?.availableFilters || [];
  const warnings = tab === "local" ? localSources.filter((s) => s.error) : [];
  const dropHandlers = {
    onDragOver: (event) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    },
    onDrop: handleDropFiles
  };
  if (exploringOverlay) {
    return h(
      "section",
      { className: "ib-reagents ib-reagent-fullscreen", "aria-label": "试剂管理" },
      h(
        "div",
        { className: "ib-reagent-exploring-card", role: "status", "aria-live": "polite" },
        h("div", { className: "ib-reagent-spinner", "aria-hidden": true }),
        h("h2", null, "Agent 正在探索条目…"),
        h("p", { className: "ib-reagent-exploring-file" }, exploringOverlay.fileName),
        h("p", { className: "ib-reagent-exploring-stage" }, exploringOverlay.stage),
        h(
          "div",
          { className: "ib-reagent-exploring-steps" },
          h("span", null, "1. 通用解析全部工作表"),
          h("span", null, "2. 启发式秒开条目列表"),
          h("span", null, "3. Agent 智能优化字段卡片")
        )
      )
    );
  }
  return h(
    "section",
    {
      className: `ib-reagents${dragging ? " is-dragging" : ""}`,
      "aria-label": "试剂管理",
      ...dropHandlers
    },
    // 顶部双模式切换条（开放本地清单 / 实验室云端库存）
    h(
      "div",
      { className: "ib-reagent-mode-bar" },
      h(
        "div",
        { className: "ib-reagent-mode-tabs", role: "tablist" },
        h("button", {
          type: "button",
          role: "tab",
          className: "ib-act",
          "aria-selected": tab === "local",
          onClick: () => {
            setTab("local");
            setFilters({});
            setOffset(0);
          }
        }, "本地清单", localSources.length ? h("span", null, String(data?.totalAll ?? 0)) : null),
        cloudStatus?.matched ? h("button", {
          type: "button",
          role: "tab",
          className: "ib-act",
          "aria-selected": tab === "cloud",
          onClick: () => {
            setTab("cloud");
            setFilters({});
            setOffset(0);
          }
        }, cloudStatus.labName || "实验室云端库存", h("span", { className: "ib-reagent-cloud-badge" }, "已认证")) : null
      ),
      h(
        "div",
        { className: "ib-reagent-mode-right" },
        cloudStatus?.hostIdentity?.userName || identity.userName ? h("span", {
          className: "ib-reagent-user-chip",
          title: cloudStatus?.hostIdentity?.email ? `词元工坊已认证身份：${cloudStatus.hostIdentity.userName} (${cloudStatus.hostIdentity.email})` : "当前词元工坊登录账号"
        }, `账号：${cloudStatus?.hostIdentity?.userName || identity.userName}${cloudStatus?.hostIdentity?.email ? ` · ${cloudStatus.hostIdentity.email}` : ""}`) : null,
        h("button", {
          type: "button",
          className: "ib-act",
          onClick: () => setCloudModalOpen(true)
        }, cloudStatus?.configured ? cloudStatus.matched ? "云端已连接" : "云端设置" : "实验室云端")
      )
    ),
    error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
    // 全屏状态 2：尚未导入任何本地清单时的全屏引导导入页
    isLocalEmpty ? h(
      "div",
      { className: `ib-reagent-empty-hero${dragging ? " is-dragging" : ""}` },
      h("div", { className: "ib-reagent-empty-icon", "aria-hidden": true }, "🧪"),
      h("h2", null, "请导入试剂清单"),
      h("p", null, "拖入任意结构的 Excel（.xlsx）文件到此处，或点击下方按钮选择文件。无需固定表头或试剂分类，Agent 将自动探索条目并生成检索视图。"),
      h(
        "div",
        { className: "ib-reagent-empty-actions" },
        h("button", {
          type: "button",
          className: "ib-btn",
          "data-primary": true,
          onClick: () => void handlePickAndImport()
        }, "导入 Excel 清单 (.xlsx)")
      ),
      h("small", null, "支持同时导入多份表格；修改原 Excel 保存后自动同步")
    ) : h(
      "div",
      { className: "ib-reagent-workspace" },
      // 搜索框行
      h(
        "div",
        { className: "ib-reagent-search" },
        h(
          "div",
          { className: "ib-reagent-search-line" },
          h("input", {
            id: "ib-reagent-query",
            type: "search",
            value: query,
            placeholder: tab === "cloud" ? "检索实验室云端库存…" : "输入任意关键词检索条目（名称、CAS、货号、位置或任意单元格）",
            onChange: (event) => {
              setQuery(event.target.value);
              setOffset(0);
            }
          }),
          tab === "local" ? h("button", { type: "button", className: "ib-act", onClick: () => void handlePickAndImport() }, "+ 导入清单") : null,
          h("button", { type: "button", className: "ib-act", disabled: currentLoading, onClick: triggerRefresh }, currentLoading ? "同步中…" : "刷新")
        )
      ),
      // 本地清单胶囊 + 收藏 + 动态筛选器
      h(
        "div",
        { className: "ib-reagent-filters" },
        h(
          "div",
          { className: "ib-reagent-kinds", role: "group", "aria-label": "清单筛选" },
          tab === "local" ? h("button", {
            type: "button",
            className: "ib-act",
            "aria-pressed": sourceId === "all",
            onClick: () => {
              setSourceId("all");
              setFilters({});
              setOffset(0);
            }
          }, "全部清单", h("span", null, String(data?.totalAll ?? 0))) : null,
          tab === "local" ? localSources.map((src) => h("button", {
            key: src.id,
            type: "button",
            className: "ib-act",
            "aria-pressed": sourceId === src.id,
            title: src.path,
            onClick: () => {
              setSourceId(src.id);
              setFilters({});
              setOffset(0);
            }
          }, src.label, h("span", null, String(src.count ?? 0)))) : null,
          h("button", {
            type: "button",
            className: "ib-act ib-reagent-fav-filter",
            "aria-pressed": onlyFavorites,
            onClick: () => {
              setOnlyFavorites((old) => !old);
              setOffset(0);
            }
          }, onlyFavorites ? "★ 仅看收藏" : "☆ 课题收藏", h("span", null, String(favorites.size)))
        ),
        availableFilters.map((filterDef) => h(
          "label",
          { key: filterDef.column },
          h("span", null, filterDef.column),
          h(
            "select",
            {
              "aria-label": filterDef.column,
              value: filters[filterDef.column] || "",
              onChange: (event) => {
                const val = event.target.value;
                setFilters((old) => ({ ...old, [filterDef.column]: val }));
                setOffset(0);
              }
            },
            h("option", { value: "" }, `全部${filterDef.column}`),
            filterDef.options.map((option) => h("option", { key: option, value: option }, option))
          )
        ))
      ),
      // Agent 探索提示条 / 选中清单操作条
      tab === "local" && (agentNotice || activeSource) ? h(
        "div",
        { className: "ib-reagent-agent-bar" },
        h(
          "div",
          { className: "ib-reagent-agent-info" },
          h(
            "span",
            { className: "ib-reagent-schema-pill", "data-mode": activeSource?.schema?.mode || "heuristic" },
            agentExploringId ? "Agent 探索中…" : activeSource?.schema?.mode === "agent" ? "Agent 智能映射" : "启发式映射"
          ),
          h("span", null, agentNotice || activeSource?.schema?.summary || "")
        ),
        activeSource ? h(
          "div",
          { className: "ib-reagent-agent-actions" },
          h("button", {
            type: "button",
            className: "ib-act",
            disabled: Boolean(agentExploringId),
            onClick: () => void runAgentExplore(activeSource.id, activeSource.label)
          }, agentExploringId === activeSource.id ? "识别中…" : "重新识别"),
          h("button", { type: "button", className: "ib-act", onClick: () => void handleOpenSource(activeSource.id) }, "打开原表"),
          h("button", { type: "button", className: "ib-act", onClick: () => void handleRemoveSource(activeSource.id) }, "移除")
        ) : null
      ) : null,
      warnings.map((source) => h(
        "div",
        { className: "ib-reagent-source-warning", role: "status", key: source.id },
        `${source.label}：${source.error}${source.stale ? "，当前显示上次读取的数据。" : "。"}`
      )),
      h(
        "div",
        { className: "ib-reagent-results-head", role: "status" },
        h("b", null, currentLoading ? "正在检索…" : `找到 ${visibleTotal} 条${onlyFavorites ? "（已筛选收藏）" : ""}`),
        h("span", null, currentData?.checkedAt ? `最近同步 ${formatSourceTime(currentData.checkedAt)}` : "")
      ),
      h(
        "div",
        { className: "ib-reagent-results", "aria-busy": currentLoading },
        visibleRecords.map((row) => {
          const favKey = reagentFavoriteKey(row);
          const starred = favorites.has(favKey) || Boolean(row.legacyStableKey && favorites.has(row.legacyStableKey));
          const copied = copiedId === row.id;
          return h(
            "article",
            { className: "ib-reagent-row", key: row.id, "data-reagent-id": row.id },
            h(
              "div",
              { className: "ib-reagent-main" },
              h(
                "div",
                { className: "ib-reagent-title-line" },
                h("button", {
                  type: "button",
                  className: "ib-reagent-star",
                  "aria-pressed": starred,
                  title: starred ? "取消本课题收藏" : "收藏到本课题常用试剂",
                  onClick: () => handleToggleFavorite(favKey, row.legacyStableKey)
                }, starred ? "★" : "☆"),
                h("button", { className: "ib-reagent-name", onClick: () => setSelected(row) }, row.title)
              ),
              row.subtitle ? h("div", { className: "ib-reagent-subtitle" }, row.subtitle) : null,
              (row.badges || []).length ? h(
                "div",
                { className: "ib-reagent-identifiers" },
                row.badges.map((badge, idx) => h("span", { key: idx }, badge.label ? `${badge.label}：${badge.value}` : badge.value))
              ) : null,
              h("small", null, `${row.sourceLabel} · ${row.sheet} · 第 ${row.row} 行`)
            ),
            h(
              "div",
              { className: "ib-reagent-place" },
              row.location ? h("small", null, "位置") : null,
              h("span", null, row.location || "—")
            ),
            h(
              "div",
              { className: "ib-reagent-stock" },
              row.statusText ? h("small", null, "库存/状态") : null,
              h("span", null, row.statusText || "—")
            ),
            h(
              "div",
              { className: "ib-reagent-row-actions" },
              h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
              h("button", { className: "ib-act", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.title} 详情` }, "详情")
            )
          );
        })
      ),
      !currentLoading && !visibleRecords.length ? h(
        "div",
        { className: "ib-lit-empty" },
        onlyFavorites ? "当前筛选条件下没有收藏的条目，可点击条目左侧 ☆ 收藏。" : "没有匹配的条目，试试其他关键词或清空筛选条件。"
      ) : null,
      currentData?.total > currentData?.limit ? h(
        "div",
        { className: "ib-reagent-pagination" },
        h("span", null, `${currentData.offset + 1}–${Math.min(currentData.offset + currentData.limit, currentData.total)} / ${currentData.total}`),
        h("button", { className: "ib-act", disabled: currentLoading || currentData.offset === 0, onClick: () => setOffset(Math.max(0, currentData.offset - currentData.limit)) }, "上一页"),
        h("button", { className: "ib-act", disabled: currentLoading || currentData.offset + currentData.limit >= currentData.total, onClick: () => setOffset(currentData.offset + currentData.limit) }, "下一页")
      ) : null
    ),
    // 详情弹窗
    selected ? (0, import_react_dom2.createPortal)(
      h(
        "div",
        { className: "ib-overlay ib-reagent-modal", onClick: (event) => {
          if (event.target === event.currentTarget) setSelected(null);
        } },
        h(
          "section",
          { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "试剂条目详情" },
          h(
            "header",
            null,
            h("h2", null, selected.title),
            h("button", { className: "ib-act", autoFocus: true, onClick: () => setSelected(null) }, "关闭")
          ),
          h("p", null, `${selected.sourceLabel} / ${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
          h(
            "dl",
            null,
            (selected.fields || []).map((field, index) => h(
              "div",
              { key: index },
              h("dt", null, field.label),
              h("dd", null, field.value, field.note ? h("small", null, field.note) : null)
            ))
          ),
          h(
            "footer",
            null,
            h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制条目信息"),
            selected.sourceId && selected.sourceId !== "lab-cloud" ? h("button", { className: "ib-act", type: "button", onClick: () => void handleOpenSource(selected.sourceId) }, "打开原始清单") : null
          )
        )
      ),
      document.body
    ) : null,
    // 实验室云端库存配置与协议弹窗
    cloudModalOpen ? (0, import_react_dom2.createPortal)(
      h(
        "div",
        { className: "ib-overlay ib-reagent-modal", onClick: (event) => {
          if (event.target === event.currentTarget) setCloudModalOpen(false);
        } },
        h(
          "section",
          { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "实验室云端库存设置" },
          h(
            "header",
            null,
            h("h2", null, "实验室云端库存连接"),
            h("button", { className: "ib-act", onClick: () => setCloudModalOpen(false) }, "关闭")
          ),
          h("p", null, cloudStatus?.hostIdentity?.userName || identity.userName ? `当前词元工坊已认证身份：${cloudStatus?.hostIdentity?.userName || identity.userName}${cloudStatus?.hostIdentity?.email ? `（${cloudStatus.hostIdentity.email}）` : ""}${cloudStatus?.hostIdentity?.affiliation ? ` · ${cloudStatus.hostIdentity.affiliation}` : ""}${cloudStatus?.hostIdentity?.hasSub ? " · 含唯一 OIDC sub" : ""}` : "当前词元工坊登录状态：未登录（请先在词元工坊左下角登录科大账号，无需二次输入信息）"),
          cloudStatus?.error ? h("div", { className: "ib-error", role: "alert" }, cloudStatus.error) : null,
          cloudStatus?.matched ? h("div", { className: "ib-reagent-cloud-ok" }, `已匹配实验室权限：${cloudStatus.labName}${cloudStatus.role ? `（${cloudStatus.role}）` : ""}`) : null,
          h(
            "form",
            { className: "ib-reagent-cloud-form", onSubmit: handleSaveCloudConfig },
            h(
              "label",
              null,
              h("span", null, "服务器基地址（HTTPS 或本机 http://127.0.0.1，留空即停用）"),
              h("input", {
                type: "url",
                value: cloudEndpointInput,
                placeholder: "https://lab-server.example.com/api/reagents",
                onChange: (event) => setCloudEndpointInput(event.target.value)
              })
            ),
            h(
              "label",
              null,
              h("span", null, "显示名称"),
              h("input", {
                type: "text",
                value: cloudLabNameInput,
                placeholder: "实验室云端库存",
                onChange: (event) => setCloudLabNameInput(event.target.value)
              })
            ),
            h(
              "div",
              { className: "ib-reagent-protocol-box" },
              h("b", null, "服务端零二次输入对接协议（宿主自动提取科大 OIDC 权威身份）"),
              h(
                "pre",
                null,
                '1) POST <endpoint>/auth/match\n   Req: { provider: "ustc", sub, userName, email, gid?, affiliation? }\n   Res: { matched: true, labName: "课题组库存", accessToken? }\n\n2) POST <endpoint>/search\n   Req: { userName, sub?, email?, query, filters, offset, limit }\n   Res: { total, records: [{ id, title, badges, location, statusText, fields }] }'
              )
            ),
            h(
              "footer",
              null,
              h("button", { type: "button", className: "ib-act", onClick: () => setCloudModalOpen(false) }, "取消"),
              h("button", { type: "submit", className: "ib-btn", "data-primary": true, disabled: cloudSaving }, cloudSaving ? "保存并校验…" : "保存并验证")
            )
          )
        )
      ),
      document.body
    ) : null
  );
}

// client/src/reagents.css.js
var reagentsCss = `
.ib-overlay .ib-reagents{container-type:inline-size;padding:0 0 28px;font-size:15px;min-height:calc(100vh - 200px);display:flex;flex-direction:column}
.ib-overlay .ib-reagents.is-dragging{outline:2px dashed var(--ib-accent);outline-offset:6px;border-radius:12px}
.ib-overlay .ib-reagent-mode-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid var(--ib-hair)}
.ib-overlay .ib-reagent-mode-tabs{display:flex;gap:8px;flex-wrap:wrap}
.ib-overlay .ib-reagent-mode-tabs button{display:flex;align-items:center;gap:6px}
.ib-overlay .ib-reagent-mode-tabs button[aria-selected=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-color:var(--ib-accent)}
.ib-overlay .ib-reagent-mode-right{display:flex;align-items:center;gap:10px}
.ib-overlay .ib-reagent-user-chip{font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-cloud-badge{font-size:11px;padding:1px 6px;border-radius:999px;background:var(--ib-accent);color:#fff}
.ib-overlay .ib-reagent-fullscreen{justify-content:center;align-items:center;min-height:60vh}
.ib-overlay .ib-reagent-empty-hero,.ib-overlay .ib-reagent-exploring-card{margin:auto;width:min(560px,100%);text-align:center;padding:48px 32px;border:2px dashed var(--ib-line);border-radius:16px;background:var(--ib-row-base);display:flex;flex-direction:column;align-items:center;gap:14px}
.ib-overlay .ib-reagent-empty-hero.is-dragging{border-color:var(--ib-accent);background:var(--ib-accent-soft)}
.ib-overlay .ib-reagent-empty-icon{font-size:44px;line-height:1}
.ib-overlay .ib-reagent-empty-hero h2,.ib-overlay .ib-reagent-exploring-card h2{margin:0;font-size:22px}
.ib-overlay .ib-reagent-empty-hero p,.ib-overlay .ib-reagent-exploring-card p{margin:0;color:var(--ib-soft);line-height:1.65;max-width:440px}
.ib-overlay .ib-reagent-empty-hero small{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-empty-actions{margin-top:6px}
.ib-overlay .ib-reagent-exploring-card{border-style:solid}
.ib-overlay .ib-reagent-exploring-file{font-weight:600;color:var(--ib-text)!important}
.ib-overlay .ib-reagent-exploring-stage{font-size:14px;color:var(--ib-accent-ink)!important}
.ib-overlay .ib-reagent-exploring-steps{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px;font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-spinner{width:38px;height:38px;border:3px solid var(--ib-line);border-top-color:var(--ib-accent);border-radius:50%;animation:ib-reagent-spin .85s linear infinite}
@keyframes ib-reagent-spin{to{transform:rotate(360deg)}}
.ib-overlay .ib-reagent-search-line{display:flex;gap:10px;align-items:center}
.ib-overlay .ib-reagent-search input{flex:1;min-width:0;height:44px;border:1px solid var(--ib-line);border-radius:8px;padding:10px 14px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-reagent-search input:focus{outline:2px solid var(--ib-accent);outline-offset:1px}
.ib-overlay .ib-reagent-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0}
.ib-overlay .ib-reagent-kinds{display:flex;gap:7px;flex-wrap:wrap;margin-right:auto}
.ib-overlay .ib-reagent-kinds button{display:flex;gap:7px;align-items:center}
.ib-overlay .ib-reagent-kinds button[aria-pressed=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-color:var(--ib-accent)}
.ib-overlay .ib-reagent-kinds button span{font-size:12px;opacity:.8}
.ib-overlay .ib-reagent-filters label{display:flex;gap:7px;align-items:center;font-size:14px;min-width:0}
.ib-overlay .ib-reagent-filters select{min-height:34px;max-width:220px;border:1px solid var(--ib-line);border-radius:7px;background:var(--ib-bg);color:var(--ib-text);padding:4px 8px;font:inherit}
.ib-overlay .ib-reagent-agent-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border-radius:9px;background:var(--ib-row-alt);border:1px solid var(--ib-hair);margin-bottom:14px;font-size:13px}
.ib-overlay .ib-reagent-agent-info{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}
.ib-overlay .ib-reagent-schema-pill{padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-agent-actions{display:flex;gap:6px;flex-shrink:0}
.ib-overlay .ib-reagent-source-warning{padding:10px 12px;border:1px solid var(--ib-line);background:var(--ib-accent-soft);border-radius:7px;font-size:14px;margin-bottom:12px}
.ib-overlay .ib-reagent-results-head{display:flex;gap:12px;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:14px}
.ib-overlay .ib-reagent-results-head span{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-row{display:grid;grid-template-columns:minmax(220px,2.4fr) minmax(110px,1fr) minmax(90px,.8fr) auto;gap:14px;align-items:center;padding:16px 12px;border-bottom:1px solid var(--ib-hair);background:var(--ib-row-base);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-row:nth-child(even){background:var(--ib-row-alt)}
.ib-overlay .ib-reagent-row:hover{background:var(--ib-accent-soft)}
.ib-overlay .ib-reagent-row>div{display:grid;gap:5px;min-width:0;line-height:1.55}
.ib-overlay .ib-reagent-title-line{display:flex;align-items:flex-start;gap:6px;min-width:0}
.ib-overlay .ib-reagent-star{border:0;background:transparent;color:var(--ib-soft);font-size:17px;line-height:1.5;padding:0 2px;cursor:pointer;flex-shrink:0}
.ib-overlay .ib-reagent-star[aria-pressed=true]{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-star:hover{color:var(--ib-accent)}
.ib-overlay .ib-reagent-name{display:block;text-align:left;border:0;background:transparent;color:var(--ib-text);font:inherit;font-size:16px;font-weight:600;padding:0;cursor:pointer;overflow-wrap:anywhere;line-height:1.55}
.ib-overlay .ib-reagent-name:hover{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-subtitle{font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-identifiers{display:flex;gap:5px 10px;flex-wrap:wrap;font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-identifiers span{padding:1px 7px;border-radius:6px;background:var(--ib-bg);border:1px solid var(--ib-hair)}
.ib-overlay .ib-reagent-row small{font-size:12px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-row-actions{display:flex!important;gap:6px;align-items:center;justify-content:flex-end}
.ib-overlay .ib-reagent-pagination{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:18px 0;font-size:14px;color:var(--ib-soft)}
.ib-overlay.ib-reagent-modal{position:fixed;inset:0;z-index:9000;background:#0005;display:grid;place-items:center;padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail{width:min(760px,100%);max-height:calc(100vh - 48px);overflow:auto;border:1px solid var(--ib-line);border-radius:13px;background:var(--ib-bg);padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail header{display:flex;align-items:flex-start;gap:16px;justify-content:space-between}
.ib-overlay .ib-reagent-detail h2{font-size:20px;line-height:1.5;margin:0;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail p{font-size:14px;color:var(--ib-soft);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dl>div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;padding:9px 0;border-top:1px solid var(--ib-hair);font-size:14px;line-height:1.6}
.ib-overlay .ib-reagent-detail dt{color:var(--ib-soft)}
.ib-overlay .ib-reagent-detail dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dd small{display:block;color:var(--ib-soft);font-size:12px;margin-top:4px}
.ib-overlay .ib-reagent-detail footer{display:flex;gap:10px;justify-content:flex-end;margin-top:18px}
.ib-overlay .ib-reagent-cloud-ok{padding:10px 12px;border-radius:8px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);font-size:14px;margin-bottom:12px}
.ib-overlay .ib-reagent-cloud-form{display:grid;gap:14px;margin-top:12px}
.ib-overlay .ib-reagent-cloud-form label{display:grid;gap:6px;font-size:14px}
.ib-overlay .ib-reagent-cloud-form input{height:40px;padding:8px 12px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-reagent-protocol-box{padding:12px 14px;border-radius:8px;background:var(--ib-row-alt);border:1px solid var(--ib-hair);font-size:12px}
.ib-overlay .ib-reagent-protocol-box pre{margin:8px 0 0;white-space:pre-wrap;font-family:ui-monospace,Consolas,monospace;line-height:1.5;color:var(--ib-soft)}
@container(max-width:760px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr) auto;gap:10px}.ib-overlay .ib-reagent-main{grid-column:1/3}.ib-overlay .ib-reagent-row-actions{grid-column:2}}
`;

// client/src/entry.js
var inject = [];
function apply(ctx) {
  ctx.effect(() => injectStyle("ib-reagents-plugin-styles", reagentsCss), "reagents.css");
  ctx.effect(() => registerWorkbenchModule({
    id: "reagents",
    pluginId: "reagents",
    label: "试剂管理",
    icon: "flask",
    caption: "化学试剂、生物试剂与细胞清单检索",
    order: 30,
    override: true,
    render: ReagentPanel
  }), "reagents.workbench");
}
exports.apply = apply; exports.inject = inject; return module.exports; } });
