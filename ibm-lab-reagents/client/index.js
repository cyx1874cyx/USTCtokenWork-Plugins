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
var REAGENT_KIND_LABELS = Object.freeze({
  chemical: "化学试剂",
  biological: "生物试剂",
  cells: "细胞"
});
var FAVORITES_PREFIX = "ibm-lab:reagents-favorites:";
function normalizedPart(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
}
function reagentFavoriteKey(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.stableKey === "string" && row.stableKey.length > 0) return row.stableKey;
  return [row.kind, row.name, row.cas, row.catalogNumber, row.spec, row.brand, row.location].map(normalizedPart).join("");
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
  const quantity = row.quantity ? `${row.quantity}${row.unit && !String(row.quantity).includes(row.unit) ? ` ${row.unit}` : ""}` : "";
  const parts = [
    row.name ? `名称：${row.name}` : "",
    row.cas ? `CAS：${row.cas}${row.casAsDate ? "（原表为日期格式）" : ""}` : "",
    row.catalogNumber ? `货号：${row.catalogNumber}` : "",
    row.spec ? `规格：${row.spec}` : "",
    row.brand ? `品牌：${row.brand}` : "",
    row.location ? `存放位置：${row.location}` : "",
    quantity ? `数量：${quantity}` : "",
    row.used ? "状态：已标记用完" : ""
  ].filter(Boolean);
  return parts.join(" | ");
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
function ReagentPanel({ call, project }) {
  const projectId = project?.id || "_lab";
  const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
  const [kind, setKind] = useProjectViewValue("_lab", "reagents-kind", "all");
  const [location2, setLocation] = (0, import_react9.useState)("");
  const [status, setStatus] = (0, import_react9.useState)("all");
  const [onlyFavorites, setOnlyFavorites] = (0, import_react9.useState)(false);
  const [favorites, setFavorites] = (0, import_react9.useState)(() => loadFavoriteReagentIds(projectId));
  const [offset, setOffset] = (0, import_react9.useState)(0);
  const [data, setData] = (0, import_react9.useState)(null);
  const [loading, setLoading] = (0, import_react9.useState)(true);
  const [error, setError] = (0, import_react9.useState)("");
  const [busy, setBusy] = (0, import_react9.useState)(false);
  const [revision, setRevision] = (0, import_react9.useState)(0);
  const [selected, setSelected] = (0, import_react9.useState)(null);
  const [copiedId, setCopiedId] = (0, import_react9.useState)("");
  const force = (0, import_react9.useRef)(false);
  const copyTimer = (0, import_react9.useRef)(0);
  (0, import_react9.useEffect)(() => {
    setFavorites(loadFavoriteReagentIds(projectId));
  }, [projectId]);
  (0, import_react9.useEffect)(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  const favoriteIdsKey = onlyFavorites ? [...favorites].sort().join("\n") : "";
  (0, import_react9.useEffect)(() => {
    let active = true;
    let sequence = 0;
    const load2 = async () => {
      const id = ++sequence;
      setLoading(true);
      const refresh2 = force.current;
      force.current = false;
      try {
        const request = { query, kind, location: location2, status, offset, limit: 50, refresh: refresh2 };
        if (onlyFavorites) request.ids = [...favorites];
        const result = await call("reagents_search", { request });
        if (active && id === sequence) {
          setData(result);
          setError("");
        }
      } catch (reason) {
        if (active && id === sequence) setError(reason?.message || String(reason));
      } finally {
        if (active && id === sequence) setLoading(false);
      }
    };
    const initial = setTimeout(load2, 180);
    const timer = setInterval(load2, 2e4);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [call, query, kind, location2, status, offset, onlyFavorites, favoriteIdsKey, revision]);
  (0, import_react9.useEffect)(() => {
    if (!selected) return void 0;
    const onEscape = (event) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [selected]);
  const refresh = () => {
    force.current = true;
    setRevision((old) => old + 1);
  };
  const chooseSourceViaPicker = async (id) => {
    const file = await pickWorkbookFile();
    if (!file) return { cancelled: true };
    const hostPath = globalThis.__DSH_HOST_PATHS__?.pathFor?.(file) ?? null;
    if (hostPath) {
      return call("reagents_choose_source", { request: { id, path: hostPath } });
    }
    const contentBase64 = await fileToBase64(file);
    return call("reagents_choose_source", { request: { id, fileName: file.name, contentBase64 } });
  };
  const sourceAction = async (method, id) => {
    setBusy(true);
    setError("");
    try {
      let result;
      if (method === "reagents_choose_source") {
        if (typeof globalThis.__DSH_HOST_PATHS__?.pathFor === "function") {
          result = await chooseSourceViaPicker(id);
        } else {
          try {
            result = await call(method, { request: { id } });
          } catch {
            result = await chooseSourceViaPicker(id);
          }
        }
      } else {
        result = await call(method, { request: { id } });
      }
      if (method === "reagents_choose_source" && !result?.cancelled) {
        setOffset(0);
        refresh();
      }
    } catch (reason) {
      setError(reason?.message || String(reason));
    } finally {
      setBusy(false);
    }
  };
  const handleToggleFavorite = (id) => {
    setFavorites((current) => {
      const next = toggleFavoriteId(current, id);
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
  const sources = data?.sources || Object.entries(REAGENT_KIND_LABELS).map(([id, label]) => ({ id, label, configured: false, count: 0 }));
  const configuredCount = sources.filter((source) => source.configured).length;
  const warnings = sources.filter((source) => source.error);
  const visibleRecords = data?.records || [];
  const visibleTotal = data?.total || 0;
  return h(
    "section",
    { className: "ib-reagents", "aria-label": "试剂管理" },
    h(
      "div",
      { className: "ib-reagent-search" },
      h("label", { className: "ib-reagent-search-label", htmlFor: "ib-reagent-query" }, "检索清单"),
      h(
        "div",
        { className: "ib-reagent-search-line" },
        h("input", {
          id: "ib-reagent-query",
          type: "search",
          value: query,
          placeholder: "名称、CAS、货号、品牌或存放位置",
          onChange: (event) => {
            setQuery(event.target.value);
            setOffset(0);
          }
        }),
        h("button", { className: "ib-act", disabled: busy || loading, onClick: refresh }, loading ? "同步中…" : "刷新清单")
      )
    ),
    h(
      "div",
      { className: "ib-reagent-filters" },
      h(
        "div",
        { className: "ib-reagent-kinds", role: "group", "aria-label": "清单类型" },
        [["all", "全部"], ...Object.entries(REAGENT_KIND_LABELS)].map(([id, label]) => h("button", {
          key: id,
          className: "ib-act",
          "aria-pressed": kind === id,
          onClick: () => {
            setKind(id);
            setLocation("");
            setOffset(0);
          }
        }, label, h("span", null, String(data?.counts?.[id] ?? 0)))),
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
      h(
        "label",
        null,
        h("span", null, "存放位置"),
        h("select", {
          "aria-label": "存放位置",
          value: location2,
          onChange: (event) => {
            setLocation(event.target.value);
            setOffset(0);
          }
        }, h("option", { value: "" }, "全部位置"), (data?.locations || []).map((value) => h("option", { value, key: value }, value)))
      ),
      h(
        "label",
        null,
        h("span", null, "清单标记"),
        h(
          "select",
          {
            "aria-label": "清单标记",
            value: status,
            onChange: (event) => {
              setStatus(event.target.value);
              setOffset(0);
            }
          },
          h("option", { value: "all" }, "全部标记"),
          h("option", { value: "unmarked" }, "未标记用完"),
          h("option", { value: "used" }, "已标记用完")
        )
      )
    ),
    error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
    warnings.map((source) => h(
      "div",
      { className: "ib-reagent-source-warning", role: "status", key: source.id },
      `${source.label}：${source.error}${source.stale ? "，当前显示上次读取的数据。" : "。"}`
    )),
    h(
      "details",
      { className: "ib-reagent-sources", open: !loading && configuredCount === 0 ? true : void 0 },
      h("summary", null, "数据来源", h("span", null, `${configuredCount} 份清单 · 保存 Excel 后自动同步`)),
      sources.map((source) => h(
        "div",
        { className: "ib-reagent-source", key: source.id },
        h(
          "div",
          null,
          h("b", null, source.label),
          h("span", { title: source.path }, source.fileName || "尚未关联清单"),
          h("small", null, source.configured ? `${source.count} 条${source.modifiedAt ? ` · 文件更新 ${formatSourceTime(source.modifiedAt)}` : ""}` : "选择本机 Excel（.xlsx）文件"),
          (source.warnings || []).map((text) => h("small", { key: text }, text))
        ),
        h(
          "div",
          null,
          h("button", { className: "ib-act", disabled: busy || !source.configured, onClick: () => void sourceAction("reagents_open_source", source.id) }, "打开清单"),
          h("button", { className: "ib-act", disabled: busy, onClick: () => void sourceAction("reagents_choose_source", source.id) }, source.configured ? "更换清单" : "关联清单")
        )
      ))
    ),
    h(
      "div",
      { className: "ib-reagent-results-head", role: "status" },
      h("b", null, loading ? "正在检索…" : `找到 ${visibleTotal} 条${onlyFavorites ? "（已筛选收藏）" : ""}`),
      h("span", null, data?.checkedAt ? `最近同步 ${formatSourceTime(data.checkedAt)} · 数量与用完标记按原表显示` : "数量与用完标记按原表显示")
    ),
    h(
      "div",
      { className: "ib-reagent-results", "aria-busy": loading },
      visibleRecords.map((row) => {
        const favKey = reagentFavoriteKey(row);
        const starred = favorites.has(favKey);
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
                onClick: () => handleToggleFavorite(favKey)
              }, starred ? "★" : "☆"),
              h("button", { className: "ib-reagent-name", onClick: () => setSelected(row) }, row.name)
            ),
            h(
              "div",
              { className: "ib-reagent-identifiers" },
              row.cas ? h(
                "span",
                { className: row.casAsDate ? "ib-reagent-cas-warn" : void 0, title: row.casAsDate ? "Excel 将该 CAS 号按日期存储，建议在原表中设为文本格式" : void 0 },
                (row.casAsDate ? "⚠ CAS 原表为日期：" : "CAS ") + row.cas
              ) : null,
              row.catalogNumber ? h("span", null, "货号 " + row.catalogNumber) : null
            ),
            h("small", null, `${REAGENT_KIND_LABELS[row.kind] || row.kind} · ${row.sheet} · 第 ${row.row} 行`)
          ),
          h(
            "div",
            { className: "ib-reagent-spec" },
            h("span", null, row.spec || "规格未填写"),
            h("small", null, row.brand || "品牌未填写")
          ),
          h(
            "div",
            { className: "ib-reagent-place" },
            h("small", null, "存放位置"),
            h("span", null, row.location)
          ),
          h(
            "div",
            { className: "ib-reagent-stock" },
            h("span", null, row.quantity ? `${row.quantity}${row.unit && !String(row.quantity).includes(row.unit) ? " " + row.unit : ""}` : "数量未填写"),
            row.used ? h("small", { "data-used": true }, "已标记用完") : null
          ),
          h(
            "div",
            { className: "ib-reagent-row-actions" },
            h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
            h("button", { className: "ib-act", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.name} 详情` }, "详情")
          )
        );
      })
    ),
    !loading && !visibleRecords.length ? h(
      "div",
      { className: "ib-lit-empty" },
      configuredCount === 0 ? "请先在上方「数据来源」中关联本机 Excel（.xlsx）试剂清单。" : onlyFavorites ? "当前筛选条件下没有收藏的试剂条目，可点击条目左侧 ☆ 收藏常用试剂。" : "没有匹配的条目，试试其他名称、CAS 或货号。"
    ) : null,
    data?.total > data?.limit ? h(
      "div",
      { className: "ib-reagent-pagination" },
      h("span", null, `${data.offset + 1}–${Math.min(data.offset + data.limit, data.total)} / ${data.total}`),
      h("button", { className: "ib-act", disabled: loading || data.offset === 0, onClick: () => setOffset(Math.max(0, data.offset - data.limit)) }, "上一页"),
      h("button", { className: "ib-act", disabled: loading || data.offset + data.limit >= data.total, onClick: () => setOffset(data.offset + data.limit) }, "下一页")
    ) : null,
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
            h("h2", null, selected.name),
            h("button", { className: "ib-act", autoFocus: true, onClick: () => setSelected(null) }, "关闭")
          ),
          h("p", null, `${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
          h(
            "dl",
            null,
            h("div", null, h("dt", null, "存放位置"), h("dd", null, selected.location)),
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
            h("button", { className: "ib-act", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制试剂信息"),
            h("button", { className: "ib-act", disabled: busy, onClick: () => void sourceAction("reagents_open_source", selected.sourceId) }, "打开原始清单")
          )
        )
      ),
      document.body
    ) : null
  );
}

// client/src/reagents.css.js
var reagentsCss = `
.ib-overlay .ib-reagents{container-type:inline-size;padding:0 0 28px;font-size:16px}
.ib-overlay .ib-reagent-search-label{display:block;font-size:18px;font-weight:600;margin-bottom:12px}
.ib-overlay .ib-reagent-search-line{display:flex;gap:12px;align-items:center}
.ib-overlay .ib-reagent-search input{flex:1;min-width:0;height:46px;border:1px solid var(--ib-line);border-radius:8px;padding:10px 14px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-reagent-search input:focus{outline:2px solid var(--ib-accent);outline-offset:1px}
.ib-overlay .ib-reagent-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0}
.ib-overlay .ib-reagent-kinds{display:flex;gap:7px;flex-wrap:wrap;margin-right:auto}
.ib-overlay .ib-reagent-kinds button{display:flex;gap:8px;align-items:center}
.ib-overlay .ib-reagent-kinds button[aria-pressed=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-color:var(--ib-accent)}
.ib-overlay .ib-reagent-kinds button span{font-size:13px;opacity:.8}
.ib-overlay .ib-reagent-filters label{display:flex;gap:7px;align-items:center;font-size:14px;min-width:0}
.ib-overlay .ib-reagent-filters select{min-height:35px;max-width:230px;border:1px solid var(--ib-line);border-radius:7px;background:var(--ib-bg);color:var(--ib-text);padding:5px 7px;font:inherit}
.ib-overlay .ib-reagent-sources{border-bottom:1px solid var(--ib-hair);padding:4px 0 16px;margin-bottom:18px;font-size:14px}
.ib-overlay .ib-reagent-sources summary{cursor:pointer;color:var(--ib-text)}
.ib-overlay .ib-reagent-sources summary>span{margin-left:14px;color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-source{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0 0}
.ib-overlay .ib-reagent-source>div:first-child{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-source>div:last-child{display:flex;gap:8px;flex-shrink:0}
.ib-overlay .ib-reagent-source small{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-source-warning{padding:10px 12px;border:1px solid var(--ib-line);background:var(--ib-accent-soft);border-radius:7px;font-size:14px;margin-bottom:12px}
.ib-overlay .ib-reagent-results-head{display:flex;gap:12px;justify-content:space-between;align-items:center;margin-bottom:12px;font-size:15px}
.ib-overlay .ib-reagent-results-head span{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-row{display:grid;grid-template-columns:minmax(200px,2fr) minmax(110px,1fr) minmax(110px,1fr) 85px auto;gap:16px;align-items:center;padding:18px 12px;border-bottom:1px solid var(--ib-hair);background:var(--ib-row-base);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-row:nth-child(even){background:var(--ib-row-alt)}
.ib-overlay .ib-reagent-row:hover{background:var(--ib-accent-soft)}
.ib-overlay .ib-reagent-row>div{display:grid;gap:6px;min-width:0;line-height:1.6}
.ib-overlay .ib-reagent-title-line{display:flex;align-items:flex-start;gap:6px;min-width:0}
.ib-overlay .ib-reagent-star{border:0;background:transparent;color:var(--ib-soft);font-size:17px;line-height:1.5;padding:0 2px;cursor:pointer;flex-shrink:0}
.ib-overlay .ib-reagent-star[aria-pressed=true]{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-star:hover{color:var(--ib-accent)}
.ib-overlay .ib-reagent-name{display:block;text-align:left;border:0;background:transparent;color:var(--ib-text);font:inherit;font-size:17px;font-weight:600;padding:0;cursor:pointer;overflow-wrap:anywhere;line-height:1.6}
.ib-overlay .ib-reagent-name:hover{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-identifiers{display:flex;gap:4px 12px;flex-wrap:wrap;font-size:14px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-cas-warn{color:var(--ib-red);font-weight:500}
.ib-overlay .ib-reagent-row small{font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-row small[data-used=true]{color:var(--ib-red)}
.ib-overlay .ib-reagent-row-actions{display:flex!important;gap:6px;align-items:center;justify-content:flex-end}
.ib-overlay .ib-reagent-pagination{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:18px 0;font-size:14px;color:var(--ib-soft)}
.ib-overlay.ib-reagent-modal{position:fixed;inset:0;z-index:9000;background:#0005;display:grid;place-items:center;padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail{width:min(800px,100%);max-height:calc(100vh - 48px);overflow:auto;border:1px solid var(--ib-line);border-radius:13px;background:var(--ib-bg);padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail header{display:flex;align-items:flex-start;gap:16px;justify-content:space-between}
.ib-overlay .ib-reagent-detail h2{font-size:22px;line-height:1.5;margin:0;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail p{font-size:14px;color:var(--ib-soft);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dl>div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;padding:10px 0;border-top:1px solid var(--ib-hair);font-size:15px;line-height:1.6}
.ib-overlay .ib-reagent-detail dt{color:var(--ib-soft)}
.ib-overlay .ib-reagent-detail dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dd small{display:block;color:var(--ib-soft);font-size:13px;margin-top:4px}
.ib-overlay .ib-reagent-detail footer{display:flex;gap:10px;justify-content:flex-end;margin-top:18px}
@container(max-width:850px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,2fr) minmax(0,1fr) auto;gap:12px}.ib-overlay .ib-reagent-main{grid-column:1/3}.ib-overlay .ib-reagent-row-actions{grid-column:3;grid-row:1}.ib-overlay .ib-reagent-stock{grid-column:3}.ib-overlay .ib-reagent-sources summary>span{display:block;margin:6px 0 0 16px}}
@container(max-width:450px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr) auto}.ib-overlay .ib-reagent-main{grid-column:1}.ib-overlay .ib-reagent-row-actions{grid-column:2}.ib-overlay .ib-reagent-stock{grid-column:2;grid-row:2}.ib-overlay .ib-reagent-place{grid-column:1/3}.ib-overlay .ib-reagent-filters label{flex-wrap:wrap}.ib-overlay .ib-reagent-filters select{max-width:100%}.ib-overlay .ib-reagent-source{align-items:flex-start;flex-wrap:wrap}.ib-overlay .ib-reagent-results-head{align-items:flex-start;flex-direction:column;gap:4px}}
@media(max-width:600px){.ib-overlay .ib-reagent-detail dl>div{grid-template-columns:100px minmax(0,1fr);gap:10px}}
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
