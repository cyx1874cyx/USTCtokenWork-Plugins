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
var import_react10 = require("react");
var import_react_dom3 = require("react-dom");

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
function findReagentField(row, pattern) {
  const candidates = [];
  for (const [label, value] of Object.entries(row?.values || {})) candidates.push({ label, value });
  for (const badge of row?.badges || []) candidates.push({ label: badge?.label || "", value: badge?.value || "" });
  for (const field of row?.fields || []) candidates.push({ label: field?.label || "", value: field?.value || "" });
  return candidates.find((item) => pattern.test(String(item.label).trim()) && String(item.value).trim()) || null;
}
function formatReagentClipboardText(row) {
  if (!row || typeof row !== "object") return "";
  const cas = findReagentField(row, /^CAS(?:号)?$/i);
  const catalogNumber = findReagentField(row, /^(?:货号|产品编号|编号|试剂编号)$/);
  const location2 = row.location || findReagentField(row, /^(?:位置|存放位置|存储位置|储存位置|库位)$/)?.value || "";
  const statusText = row.statusText || findReagentField(row, /^(?:数量|库存|库存数量|余量|状态|余量状态)$/)?.value || "";
  const extraBadges = (row.badges || []).filter((badge) => !/^CAS(?:号)?$/i.test(String(badge?.label || "")) && !/^(?:货号|产品编号|编号|试剂编号)$/.test(String(badge?.label || ""))).map((badge) => badge.label ? `${badge.label}：${badge.value}` : badge.value);
  const parts = [
    row.title || row.name ? `名称：${row.title || row.name}` : "",
    row.subtitle ? `说明：${row.subtitle}` : "",
    cas ? `CAS：${cas.value}` : "",
    catalogNumber ? `${catalogNumber.label}：${catalogNumber.value}` : "",
    location2 ? `存放位置：${location2}` : "",
    statusText ? `库存/状态：${statusText}` : "",
    ...extraBadges
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(" | ");
  return (row.fields || []).map((f) => `${f.label}：${f.value}`).join(" | ");
}
function formatSourceTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { hour12: false });
}

// client/src/reagents-onboarding-guide.js
var import_react9 = require("react");
var import_react_dom2 = require("react-dom");

// client/src/reagents-onboarding-state.js
var REAGENTS_ONBOARDING_STORAGE_KEY = "ibm-reagents-onboarding:v1";
var MEMORY_STATE_KEY = Symbol.for("ibm.lab.reagents:onboarding-state");
var DIRTY_STORAGES_KEY = Symbol.for("ibm.lab.reagents:onboarding-dirty-storages");
var REAGENTS_ONBOARDING_STAGE = Object.freeze({
  id: "main",
  badge: "试剂管理指引",
  steps: Object.freeze([
    Object.freeze({
      id: "import",
      target: '[data-reagents-guide="import"]',
      fallbackTarget: '[data-reagents-guide="empty-import"]',
      title: "导入任意 Excel 清单",
      body: "拖入或点击导入任意结构的 .xlsx 文件。无需固定表头或化学/生物/细胞分类，系统会先启发式解析，再交由 Agent 优化字段卡片。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "cloud",
      target: '[data-reagents-guide="cloud"]',
      fallbackTarget: '[data-reagents-guide="sources"]',
      title: "实验室云端库存",
      body: "在词元工坊登录科大账号后，会自动匹配实验室成员权限，并按原始 Excel 文件展示云端清单；未匹配时请先登录账号。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "sources",
      target: '[data-reagents-guide="sources"]',
      fallbackTarget: '[data-reagents-guide="search"]',
      title: "按文件来源切换清单",
      body: "每个本地文件或云端文件都是一个独立来源；选择「全部清单」可跨文件检索，修改原 Excel 保存后会自动同步。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "search",
      target: '[data-reagents-guide="search"]',
      fallbackTarget: '[data-reagents-guide="sources"]',
      title: "关键词检索任意单元格",
      body: "输入名称、CAS、货号、品牌、存放位置或任意单元格文本即可检索；支持所有关键词同时命中，并按标题/标识匹配度排序。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "filters",
      target: '[data-reagents-guide="filters"]',
      fallbackTarget: '[data-reagents-guide="search"]',
      title: "库存状态与字段筛选",
      body: "可按低库存、已用完、有库存、未识别筛选，也可使用解析出的分类/位置下拉框；筛选与关键词可以叠加。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "favorites",
      target: '[data-reagents-guide="favorites"]',
      fallbackTarget: '[data-reagents-guide="sources"]',
      title: "收藏本课题常用试剂",
      body: "点击条目左侧星标即可收藏到当前课题；收藏按内容稳定键保存，Excel 增删行或盘点更新库存后仍能命中。",
      placement: "bottom"
    }),
    Object.freeze({
      id: "mapping",
      target: '[data-reagents-guide="mapping"]',
      fallbackTarget: '[data-reagents-guide="search"]',
      title: "Agent 与手动字段映射",
      body: "导入后会自动调用 Agent 优化主标题、标签、位置与筛选项；也可点击「字段映射」手动指定列名，保存后立即生效。",
      placement: "bottom"
    })
  ])
});
function normalizeState(raw) {
  return { main: raw?.main === true };
}
function resolveStorage(storage) {
  if (storage !== void 0) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
function dirtyStorages() {
  if (!(globalThis[DIRTY_STORAGES_KEY] instanceof WeakSet)) {
    globalThis[DIRTY_STORAGES_KEY] = /* @__PURE__ */ new WeakSet();
  }
  return globalThis[DIRTY_STORAGES_KEY];
}
function readMemoryState() {
  return normalizeState(globalThis[MEMORY_STATE_KEY]);
}
function writeMemoryState(state2) {
  globalThis[MEMORY_STATE_KEY] = normalizeState(state2);
}
function readReagentsOnboardingState(storage) {
  const store2 = resolveStorage(storage);
  if (store2 && !dirtyStorages().has(store2)) {
    try {
      const raw = store2.getItem(REAGENTS_ONBOARDING_STORAGE_KEY);
      if (raw) {
        const parsed = normalizeState(JSON.parse(raw));
        writeMemoryState(parsed);
        return parsed;
      }
    } catch {
    }
  }
  return readMemoryState();
}
function writeReagentsOnboardingState(nextState, storage) {
  const normalized = normalizeState(nextState);
  writeMemoryState(normalized);
  const store2 = resolveStorage(storage);
  if (store2) {
    try {
      store2.setItem(REAGENTS_ONBOARDING_STORAGE_KEY, JSON.stringify(normalized));
      dirtyStorages().delete(store2);
    } catch {
      dirtyStorages().add(store2);
    }
  }
  return normalized;
}
function markReagentsOnboardingDone(storage) {
  return writeReagentsOnboardingState({ main: true }, storage);
}
function shouldAutoStartReagentsGuide(storage) {
  return readReagentsOnboardingState(storage).main !== true;
}
function resolveReagentsVisibleSteps(isTargetVisible) {
  const steps = REAGENTS_ONBOARDING_STAGE.steps;
  if (typeof isTargetVisible !== "function") return [...steps];
  const visible = steps.filter(
    (step) => isTargetVisible(step.target) || (step.fallbackTarget ? isTargetVisible(step.fallbackTarget) : false)
  );
  return visible.length > 0 ? visible : [...steps];
}
function computeReagentsPopoverLayout(targetRect, viewport, popover, preferred = "bottom") {
  const vw = Math.max(320, Number(viewport?.width) || 1280);
  const vh = Math.max(240, Number(viewport?.height) || 800);
  const pw = Math.min(vw - 24, Math.max(220, Number(popover?.width) || 340));
  const ph = Math.min(vh - 24, Math.max(140, Number(popover?.height) || 220));
  const margin = 16;
  const gap = 14;
  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      top: Math.round(Math.max(margin, (vh - ph) / 2)),
      left: Math.round(Math.max(margin, (vw - pw) / 2)),
      placement: "center"
    };
  }
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rectRight = targetRect.left + targetRect.width;
  const rectBottom = targetRect.top + targetRect.height;
  const candidates = {
    bottom: {
      fits: rectBottom + gap + ph + margin <= vh,
      top: rectBottom + gap,
      left: targetRect.left + (targetRect.width - pw) / 2
    },
    top: {
      fits: targetRect.top - gap - ph - margin >= 0,
      top: targetRect.top - gap - ph,
      left: targetRect.left + (targetRect.width - pw) / 2
    },
    right: {
      fits: rectRight + gap + pw + margin <= vw,
      top: targetRect.top + (targetRect.height - ph) / 2,
      left: rectRight + gap
    },
    left: {
      fits: targetRect.left - gap - pw - margin >= 0,
      top: targetRect.top + (targetRect.height - ph) / 2,
      left: targetRect.left - gap - pw
    }
  };
  const order = [preferred, "bottom", "top", "right", "left"].filter(
    (item, index, list) => item in candidates && list.indexOf(item) === index
  );
  const chosen = order.find((key2) => candidates[key2].fits) ?? order[0];
  const pos = candidates[chosen];
  return {
    top: Math.round(clamp(pos.top, margin, Math.max(margin, vh - ph - margin))),
    left: Math.round(clamp(pos.left, margin, Math.max(margin, vw - pw - margin))),
    placement: chosen
  };
}

// client/src/reagents-onboarding-guide.js
function findVisibleElement(selector, root) {
  const scope = root && typeof root.querySelector === "function" ? root : document;
  if (!selector || typeof scope?.querySelector !== "function") return null;
  const element = scope.querySelector(selector) || (scope !== document && typeof document?.querySelector === "function" ? document.querySelector(selector) : null);
  if (!element || typeof element.getBoundingClientRect !== "function") return null;
  const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
  if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return element;
}
function measureStepRect(step, root) {
  if (!step) return null;
  const element = findVisibleElement(step.target, root) || (step.fallbackTarget ? findVisibleElement(step.fallbackTarget, root) : null);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  const pad = 6;
  return {
    element,
    rect: {
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: rect.width + pad * 2,
      height: rect.height + pad * 2
    }
  };
}
function ReagentsOnboardingGuide({ active, onFinish, onSkip, scopeRef = null }) {
  const [index, setIndex] = (0, import_react9.useState)(0);
  const [targetRect, setTargetRect] = (0, import_react9.useState)(null);
  const [popoverSize, setPopoverSize] = (0, import_react9.useState)({ width: 368, height: 220 });
  const [viewport, setViewport] = (0, import_react9.useState)(() => ({
    width: typeof window !== "undefined" ? window.innerWidth : 1280,
    height: typeof window !== "undefined" ? window.innerHeight : 800
  }));
  const cardRef = (0, import_react9.useRef)(null);
  const [steps, setSteps] = (0, import_react9.useState)([]);
  const recomputeSteps = (0, import_react9.useCallback)(() => {
    if (!active) {
      setSteps((prev) => prev.length ? [] : prev);
      return;
    }
    const root = scopeRef?.current ?? null;
    const next = resolveReagentsVisibleSteps((selector) => Boolean(findVisibleElement(selector, root)));
    setSteps((prev) => {
      const same = prev.length === next.length && prev.every((item, idx) => item.id === next[idx].id);
      return same ? prev : next;
    });
  }, [active, scopeRef]);
  (0, import_react9.useEffect)(() => {
    recomputeSteps();
    if (!active) return void 0;
    const root = scopeRef?.current ?? null;
    if (!root || typeof MutationObserver === "undefined") return void 0;
    let raf = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(recomputeSteps);
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-reagents-guide", "hidden", "style", "class"]
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [active, recomputeSteps, scopeRef]);
  (0, import_react9.useEffect)(() => {
    if (active) setIndex(0);
  }, [active]);
  const safeIndex = Math.min(index, Math.max(0, steps.length - 1));
  const step = steps[safeIndex] ?? null;
  const syncPosition = (0, import_react9.useCallback)((shouldScroll = false) => {
    if (!active || !step) return;
    const root = scopeRef?.current ?? null;
    const measured = measureStepRect(step, root);
    if (shouldScroll && measured?.element && typeof measured.element.scrollIntoView === "function") {
      try {
        measured.element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      } catch {
        measured.element.scrollIntoView();
      }
    }
    const after = shouldScroll ? measureStepRect(step, root) : measured;
    setTargetRect(after ? after.rect : null);
    if (typeof window !== "undefined") {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    }
    if (cardRef.current) {
      const box = cardRef.current.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) setPopoverSize({ width: box.width, height: box.height });
    }
  }, [active, step, scopeRef]);
  (0, import_react9.useEffect)(() => {
    if (!active || !step) return void 0;
    syncPosition(true);
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => syncPosition(false));
    };
    const settle = setTimeout(() => syncPosition(false), 260);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [active, step, syncPosition]);
  const handleNext = (0, import_react9.useCallback)(() => {
    if (safeIndex + 1 >= steps.length) {
      onFinish?.();
      return;
    }
    setIndex((prev) => Math.min(steps.length - 1, prev + 1));
  }, [safeIndex, steps.length, onFinish]);
  const handlePrev = (0, import_react9.useCallback)(() => {
    setIndex((prev) => Math.max(0, prev - 1));
  }, []);
  const handleSkip = (0, import_react9.useCallback)(() => {
    onSkip?.();
  }, [onSkip]);
  (0, import_react9.useEffect)(() => {
    if (!active || !step) return void 0;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation?.();
        handleSkip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNext();
      } else if (event.key === "ArrowLeft" && safeIndex > 0) {
        event.preventDefault();
        handlePrev();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [active, step, safeIndex, handleNext, handlePrev, handleSkip]);
  if (!active || !step || typeof document === "undefined") return null;
  const layout = computeReagentsPopoverLayout(targetRect, viewport, popoverSize, step.placement);
  const isLast = safeIndex + 1 >= steps.length;
  const layer = h(
    "div",
    {
      className: "ib-reagents-guide-layer",
      "data-reagents-onboarding": REAGENTS_ONBOARDING_STAGE.id,
      "data-reagents-onboarding-step": step.id,
      onClick: (event) => {
        if (event.target === event.currentTarget) handleSkip();
      }
    },
    targetRect ? h("div", {
      className: "ib-reagents-guide-spotlight",
      "aria-hidden": true,
      style: {
        top: `${targetRect.top}px`,
        left: `${targetRect.left}px`,
        width: `${targetRect.width}px`,
        height: `${targetRect.height}px`
      }
    }) : h("div", { className: "ib-reagents-guide-backdrop", "aria-hidden": true }),
    h(
      "section",
      {
        ref: cardRef,
        className: "ib-reagents-guide-card",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": `${REAGENTS_ONBOARDING_STAGE.badge}：${step.title}`,
        "data-placement": layout.placement,
        style: { top: `${layout.top}px`, left: `${layout.left}px` }
      },
      h(
        "div",
        { className: "ib-reagents-guide-head" },
        h("span", { className: "ib-reagents-guide-badge" }, REAGENTS_ONBOARDING_STAGE.badge),
        h(
          "div",
          { className: "ib-reagents-guide-head-right" },
          h("span", { className: "ib-reagents-guide-count" }, `${safeIndex + 1} / ${steps.length}`),
          h("button", {
            type: "button",
            className: "ib-reagents-guide-close",
            title: "关闭指引",
            "aria-label": "关闭指引",
            onClick: handleSkip
          }, "×")
        )
      ),
      h("h3", { className: "ib-reagents-guide-title" }, step.title),
      h("p", { className: "ib-reagents-guide-body" }, step.body),
      h(
        "div",
        { className: "ib-reagents-guide-dots", "aria-hidden": true },
        steps.map((item, idx) => h("span", {
          key: item.id,
          className: "ib-reagents-guide-dot",
          "data-active": idx === safeIndex ? "true" : void 0
        }))
      ),
      h(
        "div",
        { className: "ib-reagents-guide-foot" },
        h("button", {
          type: "button",
          className: "ib-reagents-guide-skip",
          "data-reagents-onboarding-skip": true,
          onClick: handleSkip
        }, "跳过指引"),
        h(
          "div",
          { className: "ib-reagents-guide-actions" },
          safeIndex > 0 ? h("button", {
            type: "button",
            className: "ib-reagents-guide-btn",
            "data-reagents-onboarding-prev": true,
            onClick: handlePrev
          }, "上一步") : null,
          h("button", {
            type: "button",
            className: "ib-reagents-guide-btn",
            "data-primary": "true",
            "data-reagents-onboarding-next": true,
            onClick: handleNext
          }, isLast ? "完成" : "下一步")
        )
      )
    )
  );
  return (0, import_react_dom2.createPortal)(layer, document.body);
}

// client/src/reagents-panel.js
var CLOUD_SOURCE_ID = "lab-cloud";
var SEARCH_DEBOUNCE_MS = 280;
var STOCK_FILTERS = Object.freeze([
  ["all", "全部库存状态"],
  ["low", "低库存"],
  ["empty", "已用完"],
  ["normal", "有库存"],
  ["unknown", "未识别"]
]);
var STOCK_LABELS = Object.freeze({ empty: "已用完", low: "低库存", normal: "有库存", unknown: "未识别" });
function isCloudSourceId(value) {
  const id = String(value ?? "");
  return id === CLOUD_SOURCE_ID || id.startsWith("cloud-file-");
}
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
  return h(
    "svg",
    { className, viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true", focusable: "false" },
    h("path", { d, fill: "none", stroke: "currentColor", strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" })
  );
}
var closeIcon = () => svgIcon("ib-md3-svg-icon", 20, "M6 6l12 12M18 6L6 18");
var searchIcon = () => svgIcon("ib-reagent-search-icon", 20, "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2");
var flaskIcon = () => svgIcon("ib-reagent-flask-icon", 34, "M9 3h6M10 3v5.5L4.8 17.5A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 1.7-3L14 8.5V3M7.5 14h9", 1.7);
function ReagentMappingDialog({ source, onClose, onSave, saving, error }) {
  const columns = Array.isArray(source?.columns) ? source.columns : [];
  const initial = source?.schema || {};
  const [draft, setDraft] = (0, import_react10.useState)(() => ({
    titleColumn: initial.titleColumn || "",
    subtitleColumn: initial.subtitleColumn || "",
    badgeColumns: [...initial.badgeColumns || []],
    locationColumn: initial.locationColumn || "",
    statusColumn: initial.statusColumn || "",
    filterColumns: [...initial.filterColumns || []]
  }));
  (0, import_react10.useEffect)(() => {
    setDraft({
      titleColumn: initial.titleColumn || "",
      subtitleColumn: initial.subtitleColumn || "",
      badgeColumns: [...initial.badgeColumns || []],
      locationColumn: initial.locationColumn || "",
      statusColumn: initial.statusColumn || "",
      filterColumns: [...initial.filterColumns || []]
    });
  }, [source?.id, initial.titleColumn, initial.subtitleColumn, initial.locationColumn, initial.statusColumn, (initial.badgeColumns || []).join(""), (initial.filterColumns || []).join("")]);
  const setSingle = (key2, value) => setDraft((old) => ({ ...old, [key2]: value }));
  const toggleMulti = (key2, value, max) => setDraft((old) => {
    const list = old[key2] || [];
    if (list.includes(value)) return { ...old, [key2]: list.filter((item) => item !== value) };
    if (list.length >= max) return old;
    return { ...old, [key2]: [...list, value] };
  });
  const singleField = (label, key2) => h(
    "label",
    { className: "ib-reagent-mapping-field" },
    h("span", null, label),
    h(
      "select",
      { value: draft[key2] || "", onChange: (event) => setSingle(key2, event.target.value) },
      h("option", { value: "" }, "不设置"),
      columns.map((column) => h("option", { key: column, value: column }, column))
    )
  );
  const multiField = (label, key2, max) => h(
    "fieldset",
    { className: "ib-reagent-mapping-field" },
    h("legend", null, `${label}（最多 ${max} 个）`),
    h(
      "div",
      { className: "ib-reagent-mapping-options" },
      columns.map((column) => h(
        "label",
        { key: column },
        h("input", {
          type: "checkbox",
          checked: (draft[key2] || []).includes(column),
          disabled: !(draft[key2] || []).includes(column) && (draft[key2] || []).length >= max,
          onChange: () => toggleMulti(key2, column, max)
        }),
        h("span", null, column)
      ))
    )
  );
  return (0, import_react_dom3.createPortal)(h(
    "div",
    {
      className: "ib-overlay ib-reagent-modal ib-md3",
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose();
      }
    },
    h(
      "section",
      { className: "ib-reagent-detail ib-reagent-mapping", role: "dialog", "aria-modal": true, "aria-label": "试剂字段映射" },
      h(
        "header",
        null,
        h("h2", null, "调整字段映射"),
        h("button", { type: "button", className: "ib-md3-icon-btn", "aria-label": "关闭", title: "关闭", autoFocus: true, onClick: onClose }, closeIcon())
      ),
      h(
        "div",
        { className: "ib-reagent-dialog-body" },
        h("p", null, `清单：${source?.label || source?.fileName || "当前清单"}。所有列名来自当前工作表，保存后立即生效。`),
        error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
        h(
          "div",
          { className: "ib-reagent-mapping-grid" },
          singleField("主标题（必填）", "titleColumn"),
          singleField("副标题", "subtitleColumn"),
          singleField("存放位置", "locationColumn"),
          singleField("库存/状态", "statusColumn"),
          multiField("标签列", "badgeColumns", 3),
          multiField("筛选列", "filterColumns", 2)
        )
      ),
      h(
        "footer",
        null,
        h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text", onClick: onClose, disabled: saving }, "取消"),
        h("button", {
          type: "button",
          className: "ib-md3-btn ib-md3-btn-filled",
          disabled: saving || !draft.titleColumn,
          onClick: () => onSave({ ...draft, mode: "manual" })
        }, saving ? "保存中…" : "保存映射")
      )
    )
  ), document.body);
}
function useTokenWorksIdentity(ctx) {
  const [identity, setIdentity] = (0, import_react10.useState)({ userName: "", userId: "", email: "", loaded: false });
  (0, import_react10.useEffect)(() => {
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
function ReagentPanel({ call, project, ctx, active = true }) {
  const projectId = project?.id || "_lab";
  const identity = useTokenWorksIdentity(ctx);
  const panelRef = (0, import_react10.useRef)(null);
  const [guideOpen, setGuideOpen] = (0, import_react10.useState)(() => shouldAutoStartReagentsGuide());
  const [query, setQuery] = useProjectViewValue("_lab", "reagents-query", "");
  const [sourceId, setSourceId] = useProjectViewValue("_lab", "reagents-source", "all");
  const [filters, setFilters] = (0, import_react10.useState)({});
  const [stockLevel, setStockLevel] = (0, import_react10.useState)("all");
  const [onlyFavorites, setOnlyFavorites] = (0, import_react10.useState)(false);
  const [favorites, setFavorites] = (0, import_react10.useState)(() => loadFavoriteReagentIds(projectId));
  const [offset, setOffset] = (0, import_react10.useState)(0);
  const [data, setData] = (0, import_react10.useState)(null);
  const [loading, setLoading] = (0, import_react10.useState)(true);
  const [error, setError] = (0, import_react10.useState)("");
  const [revision, setRevision] = (0, import_react10.useState)(0);
  const [selected, setSelected] = (0, import_react10.useState)(null);
  const [copiedId, setCopiedId] = (0, import_react10.useState)("");
  const [dragging, setDragging] = (0, import_react10.useState)(false);
  const [exploringOverlay, setExploringOverlay] = (0, import_react10.useState)(null);
  const [agentExploringId, setAgentExploringId] = (0, import_react10.useState)("");
  const [agentNotice, setAgentNotice] = (0, import_react10.useState)("");
  const [mappingOpen, setMappingOpen] = (0, import_react10.useState)(false);
  const [mappingSaving, setMappingSaving] = (0, import_react10.useState)(false);
  const [mappingError, setMappingError] = (0, import_react10.useState)("");
  const [cloudStatus, setCloudStatus] = (0, import_react10.useState)(null);
  const [cloudData, setCloudData] = (0, import_react10.useState)(null);
  const [cloudLoading, setCloudLoading] = (0, import_react10.useState)(false);
  const [cloudAuthChecking, setCloudAuthChecking] = (0, import_react10.useState)(false);
  const isCloudActive = isCloudSourceId(sourceId) && cloudStatus?.matched === true;
  const cloudResolved = identity.loaded && cloudStatus !== null;
  const localSourceId = isCloudSourceId(sourceId) ? "all" : sourceId;
  const cloudAutoSelected = (0, import_react10.useRef)(false);
  const force = (0, import_react10.useRef)(false);
  const copyTimer = (0, import_react10.useRef)(0);
  (0, import_react10.useEffect)(() => {
    setFavorites(loadFavoriteReagentIds(projectId));
  }, [projectId]);
  (0, import_react10.useEffect)(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);
  (0, import_react10.useEffect)(() => {
    setCloudData(null);
    setCloudStatus(null);
    cloudAutoSelected.current = false;
    setSelected((current) => isCloudSourceId(current?.sourceId) ? null : current);
  }, [identity.userName, identity.userId, identity.email]);
  const refreshCloudStatus = (0, import_react10.useCallback)(async (forceCheck = false) => {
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
        setSelected((current) => isCloudSourceId(current?.sourceId) ? null : current);
        setSourceId((current) => isCloudSourceId(current) ? "all" : current);
      }
      return result;
    } catch (reason) {
      const failure = { matched: false, error: `连接实验室库存服务器失败：${reason?.message || String(reason)}` };
      setCloudData(null);
      setCloudStatus(failure);
      setSelected((current) => isCloudSourceId(current?.sourceId) ? null : current);
      setSourceId((current) => isCloudSourceId(current) ? "all" : current);
      return failure;
    }
  }, [call, identity.userName, identity.userId, identity.email, setSourceId]);
  (0, import_react10.useEffect)(() => {
    if (!identity.loaded) return;
    void refreshCloudStatus(false);
  }, [identity.loaded, identity.userName, refreshCloudStatus]);
  (0, import_react10.useEffect)(() => {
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
  (0, import_react10.useEffect)(() => {
    if (!isCloudActive) return;
    const files = cloudData?.sources;
    if (!Array.isArray(files) || files.length === 0) return;
    if (files.some((file) => file.id === sourceId)) return;
    setSourceId(files[0].id);
    setFilters({});
    setOffset(0);
  }, [isCloudActive, sourceId, cloudData?.sources, setSourceId]);
  (0, import_react10.useEffect)(() => {
    if (!identity.loaded || !cloudStatus?.error) return void 0;
    const timer = setInterval(() => void refreshCloudStatus(true), 3e4);
    return () => clearInterval(timer);
  }, [identity.loaded, cloudStatus?.error, refreshCloudStatus]);
  const favoriteIdsKey = onlyFavorites ? [...favorites].sort().join("\n") : "";
  const filtersKey = JSON.stringify(filters);
  (0, import_react10.useEffect)(() => {
    let active2 = true;
    let sequence = 0;
    const load2 = async () => {
      const id = ++sequence;
      setLoading(true);
      const refresh = force.current;
      force.current = false;
      try {
        const request = isCloudActive ? { query: "", sourceId: "all", filters: {}, offset: 0, limit: 1, refresh } : { query, sourceId: localSourceId, filters, stockLevel: stockLevel === "all" ? void 0 : stockLevel, offset, limit: 50, refresh };
        if (!isCloudActive && onlyFavorites) request.ids = [...favorites];
        const result = await call("reagents_search", { request });
        if (active2 && id === sequence) {
          setData(result);
          if (!isCloudActive) setError("");
        }
      } catch (reason) {
        if (active2 && id === sequence && !isCloudActive) {
          setCloudData(null);
          setSelected((current) => isCloudSourceId(current?.sourceId) ? null : current);
          setError(reason?.message || String(reason));
        }
      } finally {
        if (active2 && id === sequence) setLoading(false);
      }
    };
    const initial = setTimeout(load2, SEARCH_DEBOUNCE_MS);
    const timer = setInterval(load2, 25e3);
    return () => {
      active2 = false;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [call, isCloudActive, localSourceId, query, filtersKey, stockLevel, offset, onlyFavorites, favoriteIdsKey, revision]);
  (0, import_react10.useEffect)(() => {
    if (!isCloudActive) return void 0;
    let active2 = true;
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
          sourceId: sourceId === CLOUD_SOURCE_ID ? void 0 : sourceId,
          filters,
          stockLevel: stockLevel === "all" ? void 0 : stockLevel,
          offset,
          limit: 50
        };
        if (onlyFavorites) request.ids = [...favorites];
        const result = await call("reagents_search", { request });
        if (active2 && id === sequence) {
          setCloudData(result);
          setError("");
        }
      } catch (reason) {
        if (active2 && id === sequence) {
          setCloudData(null);
          setSelected((current) => isCloudSourceId(current?.sourceId) ? null : current);
          setError(reason?.message || String(reason));
        }
      } finally {
        if (active2 && id === sequence) setCloudLoading(false);
      }
    };
    const initial = setTimeout(loadCloud, SEARCH_DEBOUNCE_MS);
    return () => {
      active2 = false;
      clearTimeout(initial);
    };
  }, [call, isCloudActive, sourceId, cloudStatus?.endpoint, identity.userName, identity.userId, identity.email, query, filtersKey, stockLevel, offset, onlyFavorites, favoriteIdsKey, revision]);
  (0, import_react10.useEffect)(() => {
    if (!selected) return void 0;
    const onEscape = (event) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [selected]);
  const triggerRefresh = () => {
    force.current = true;
    if (!cloudStatus?.matched) void refreshCloudStatus(true);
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
  const handleCloudImport = async () => {
    setCloudAuthChecking(true);
    setError("");
    try {
      const result = await refreshCloudStatus(true);
      if (result?.matched) {
        setSourceId(CLOUD_SOURCE_ID);
        setFilters({});
        setOffset(0);
        setRevision((old) => old + 1);
        return;
      }
      setError(result?.error || result?.message || result?.reason || "未匹配到实验室库存权限，请先在词元工坊登录科大账号");
    } finally {
      setCloudAuthChecking(false);
    }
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
  const finishGuide = (0, import_react10.useCallback)(() => {
    markReagentsOnboardingDone();
    setGuideOpen(false);
  }, []);
  const handleSaveMapping = async (draft) => {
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
      setFilters({});
      setOffset(0);
      setAgentNotice(`已保存「${source.label || source.fileName}」的手动字段映射`);
      setRevision((old) => old + 1);
    } catch (reason) {
      setMappingError(reason?.message || String(reason));
    } finally {
      setMappingSaving(false);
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
  const localSources = data?.sources || [];
  const cloudFiles = cloudStatus?.matched ? cloudData?.sources || [] : [];
  const activeSource = localSources.find((item) => item.id === sourceId) || (localSources.length === 1 ? localSources[0] : null);
  const isLocalEmpty = !isCloudActive && !loading && localSources.length === 0 && !cloudStatus?.matched && cloudResolved && !exploringOverlay;
  const currentData = isCloudActive ? cloudData : data;
  const cloudAggregatePending = isCloudActive && sourceId === CLOUD_SOURCE_ID && cloudFiles.length > 0;
  const currentLoading = cloudAggregatePending ? true : isCloudActive ? cloudLoading : loading;
  const visibleRecords = cloudAggregatePending ? [] : currentData?.records || [];
  const visibleTotal = cloudAggregatePending ? 0 : currentData?.total || 0;
  const availableFilters = cloudAggregatePending ? [] : currentData?.availableFilters || [];
  const warnings = isCloudActive ? [] : localSources.filter((s) => s.error);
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
    const activeStep = Number(exploringOverlay.step) || 0;
    return h(
      "section",
      { className: "ib-reagents ib-md3 ib-reagent-fullscreen", "aria-label": "试剂管理" },
      h(
        "div",
        { className: "ib-reagent-exploring-card", role: "status", "aria-live": "polite" },
        h("div", { className: "ib-reagent-spinner", "aria-hidden": true }),
        h("h2", null, "正在导入并探索条目…"),
        h("p", { className: "ib-reagent-exploring-file" }, exploringOverlay.fileName),
        h("p", { className: "ib-reagent-exploring-stage" }, exploringOverlay.stage),
        h(
          "div",
          { className: "ib-reagent-progress", "aria-hidden": true },
          h("span", { style: { width: `${Math.min(100, 34 + activeStep * 33)}%` } })
        ),
        h(
          "div",
          { className: "ib-reagent-exploring-steps" },
          h("span", { "data-active": activeStep >= 0 ? "true" : void 0 }, "1. 读取并通用解析全部工作表"),
          h("span", { "data-active": activeStep >= 1 ? "true" : void 0 }, "2. 生成启发式条目与检索视图"),
          h("span", { "data-active": activeStep >= 2 ? "true" : void 0 }, "3. Agent 优化字段卡片")
        )
      )
    );
  }
  return h(
    "section",
    {
      ref: panelRef,
      className: `ib-reagents ib-md3${dragging ? " is-dragging" : ""}`,
      "aria-label": "试剂管理",
      ...dropHandlers
    },
    error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
    // 全屏状态 2：尚未导入任何本地清单时的全屏引导导入页
    isLocalEmpty ? h(
      "div",
      { className: `ib-reagent-empty-hero${dragging ? " is-dragging" : ""}` },
      h("div", { className: "ib-reagent-empty-icon", "aria-hidden": true }, flaskIcon()),
      h("h2", null, "请导入试剂清单"),
      h("p", null, "拖入任意结构的 Excel（.xlsx）文件到此处，或点击下方按钮选择文件。无需固定表头或试剂分类，Agent 将自动探索条目并生成检索视图。"),
      h(
        "div",
        { className: "ib-reagent-empty-actions" },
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
        }, "查看指引")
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
          { className: "ib-reagent-search-line", "data-reagents-guide": "search" },
          h(
            "div",
            { className: "ib-reagent-search-box" },
            searchIcon(),
            h("input", {
              id: "ib-reagent-query",
              type: "search",
              value: query,
              placeholder: isCloudActive ? "检索实验室云端库存…" : "输入任意关键词检索条目（名称、CAS、货号、位置或任意单元格）",
              onChange: (event) => {
                setQuery(event.target.value);
                setOffset(0);
              }
            })
          ),
          h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-filled", onClick: () => void handlePickAndImport() }, "+ 导入清单"),
          h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-tonal", disabled: currentLoading, onClick: triggerRefresh }, currentLoading ? "同步中…" : "刷新"),
          h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text", onClick: () => setGuideOpen(true) }, "指引")
        )
      ),
      // 文件来源胶囊：本地清单文件 + 已认证的实验室云端清单
      h(
        "div",
        { className: "ib-reagent-filters", "data-reagents-guide": "filters" },
        h(
          "div",
          { className: "ib-reagent-kinds", role: "group", "aria-label": "清单筛选", "data-reagents-guide": "sources" },
          localSources.length ? h("button", {
            type: "button",
            className: "ib-md3-chip",
            "aria-pressed": sourceId === "all",
            onClick: () => {
              setSourceId("all");
              setFilters({});
              setOffset(0);
            }
          }, "全部清单", h("span", null, String(data?.totalAll ?? 0))) : null,
          localSources.map((src) => h("button", {
            key: src.id,
            type: "button",
            className: "ib-md3-chip",
            "aria-pressed": sourceId === src.id,
            title: src.path,
            onClick: () => {
              setSourceId(src.id);
              setFilters({});
              setOffset(0);
            }
          }, src.label, h("span", null, String(src.count ?? 0)))),
          cloudFiles.length ? cloudFiles.map((file) => h("button", {
            key: file.id,
            type: "button",
            className: "ib-md3-chip",
            "aria-pressed": sourceId === file.id,
            title: `${cloudStatus?.labName || "实验室云端清单"} · ${file.label}`,
            onClick: () => {
              setSourceId(file.id);
              setFilters({});
              setOffset(0);
            }
          }, file.label, cloudIcon(), h("span", null, String(file.count ?? 0)))) : cloudStatus?.matched ? h("button", {
            key: CLOUD_SOURCE_ID,
            type: "button",
            className: "ib-md3-chip",
            "aria-pressed": sourceId === CLOUD_SOURCE_ID,
            title: "实验室云端清单",
            onClick: () => {
              setSourceId(CLOUD_SOURCE_ID);
              setFilters({});
              setOffset(0);
            }
          }, cloudStatus.labName || "实验室云端库存", cloudIcon()) : null,
          h("button", {
            type: "button",
            className: "ib-md3-chip ib-reagent-fav-filter",
            "aria-pressed": onlyFavorites,
            "data-reagents-guide": "favorites",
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
        )),
        h(
          "label",
          { className: "ib-reagent-stock-filter", "data-reagents-guide": "filters" },
          h("span", null, "库存状态"),
          h(
            "select",
            {
              "aria-label": "库存状态",
              value: stockLevel,
              onChange: (event) => {
                setStockLevel(event.target.value);
                setOffset(0);
              }
            },
            STOCK_FILTERS.map(([value, label]) => h("option", { key: value, value }, label))
          )
        )
      ),
      // Agent 探索提示条 / 选中清单操作条
      !isCloudActive && (agentNotice || activeSource) ? h(
        "div",
        { className: "ib-reagent-agent-bar", "data-reagents-guide": "mapping" },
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
            className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm",
            disabled: Boolean(agentExploringId),
            onClick: () => void runAgentExplore(activeSource.id, activeSource.label)
          }, agentExploringId === activeSource.id ? "识别中…" : "重新识别"),
          h("button", {
            type: "button",
            className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm",
            disabled: Boolean(agentExploringId),
            onClick: () => {
              setMappingError("");
              setMappingOpen(true);
            }
          }, "字段映射"),
          h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm", onClick: () => void handleOpenSource(activeSource.id) }, "打开原表"),
          h("button", { type: "button", className: "ib-md3-btn ib-md3-btn-danger ib-md3-btn-sm", onClick: () => void handleRemoveSource(activeSource.id) }, "移除")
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
        { className: "ib-reagent-results", key: `${sourceId}:${offset}`, "aria-busy": currentLoading },
        visibleRecords.map((row, idx) => {
          const favKey = reagentFavoriteKey(row);
          const starred = favorites.has(favKey) || Boolean(row.legacyStableKey && favorites.has(row.legacyStableKey));
          const copied = copiedId === row.id;
          return h(
            "article",
            { className: "ib-reagent-row", key: `${row.sourceId || sourceId}:${row.id}:${row.row ?? idx}`, "data-reagent-id": row.id },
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
                row.badges.map((badge, idx2) => h("span", { key: idx2 }, badge.label ? `${badge.label}：${badge.value}` : badge.value))
              ) : null,
              row.casAsDate ? h("div", { className: "ib-reagent-inline-warning" }, "CAS 列在 Excel 中被存为日期，原始文本可能已丢失") : null,
              h("small", null, `${row.sourceLabel}${row.fileName && row.fileName !== row.sourceLabel ? ` · ${row.fileName}` : ""} · ${row.sheet} · 第 ${row.row} 行`)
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
              h("span", null, row.statusText || "—"),
              row.stockLevel ? h("small", { className: "ib-reagent-stock-badge", "data-level": row.stockLevel }, STOCK_LABELS[row.stockLevel] || "未识别") : null
            ),
            h(
              "div",
              { className: "ib-reagent-row-actions" },
              h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", type: "button", onClick: () => void handleCopy(row) }, copied ? "已复制" : "复制"),
              h("button", { className: "ib-md3-btn ib-md3-btn-text ib-md3-btn-sm", type: "button", onClick: () => setSelected(row), "aria-label": `查看 ${row.title} 详情` }, "详情")
            )
          );
        })
      ),
      !currentLoading && !visibleRecords.length ? h(
        "div",
        { className: "ib-lit-empty" },
        onlyFavorites ? "当前筛选条件下没有收藏的条目，可点击条目左侧 ☆ 收藏。" : "没有匹配的条目，试试其他关键词或清空筛选条件。"
      ) : null,
      !cloudAggregatePending && currentData?.total > currentData?.limit ? h(
        "div",
        { className: "ib-reagent-pagination" },
        h("span", null, `${currentData.offset + 1}–${Math.min(currentData.offset + currentData.limit, currentData.total)} / ${currentData.total}`),
        h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", disabled: currentLoading || currentData.offset === 0, onClick: () => setOffset(Math.max(0, currentData.offset - currentData.limit)) }, "上一页"),
        h("button", { className: "ib-md3-btn ib-md3-btn-tonal ib-md3-btn-sm", disabled: currentLoading || currentData.offset + currentData.limit >= currentData.total, onClick: () => setOffset(currentData.offset + currentData.limit) }, "下一页")
      ) : null
    ),
    // 详情弹窗
    selected ? (0, import_react_dom3.createPortal)(
      h(
        "div",
        { className: "ib-overlay ib-reagent-modal ib-md3", onClick: (event) => {
          if (event.target === event.currentTarget) setSelected(null);
        } },
        h(
          "section",
          { className: "ib-reagent-detail", role: "dialog", "aria-modal": true, "aria-label": "试剂条目详情" },
          h(
            "header",
            null,
            h("h2", null, selected.title),
            h("button", { className: "ib-md3-icon-btn", type: "button", "aria-label": "关闭", title: "关闭", autoFocus: true, onClick: () => setSelected(null) }, closeIcon())
          ),
          h(
            "div",
            { className: "ib-reagent-dialog-body" },
            h("p", null, `${selected.sourceLabel} / ${selected.fileName} / ${selected.sheet} / 第 ${selected.row} 行`),
            selected.casAsDate ? h(
              "div",
              { className: "ib-reagent-source-warning", role: "status" },
              "检测到 CAS 列被 Excel 存为日期，原始 CAS 文本可能已丢失。请核对原表，并在 Excel 中将该列设为文本后重新保存/导入。"
            ) : null,
            h(
              "dl",
              null,
              (selected.fields || []).map((field, index) => h(
                "div",
                { key: index, "data-warning": /日期/.test(field.note || "") ? "true" : void 0 },
                h("dt", null, field.label),
                h("dd", null, field.value, field.note ? h("small", null, field.note) : null)
              ))
            )
          ),
          h(
            "footer",
            null,
            h("button", { className: "ib-md3-btn ib-md3-btn-tonal", type: "button", onClick: () => void handleCopy(selected) }, copiedId === selected.id ? "已复制摘要" : "复制条目信息"),
            selected.sourceId && !isCloudSourceId(selected.sourceId) ? h("button", { className: "ib-md3-btn ib-md3-btn-text", type: "button", onClick: () => void handleOpenSource(selected.sourceId) }, "打开原始清单") : null
          )
        )
      ),
      document.body
    ) : null,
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
    })
  );
}

// client/src/reagents.css.js
var m3FoundationCss = `
.ib-md3{
--m3-surface:var(--ib-bg,#F7FAF8);
--m3-surface-lowest:var(--ib-bg,#FFFFFF);
--m3-surface-low:var(--ib-panel,#F0F5F2);
--m3-surface-container-low:color-mix(in srgb,var(--ib-text,#171D1A) 4%,var(--ib-bg,#FFFFFF));
--m3-surface-container:var(--ib-panel2,#EAEFEC);
--m3-surface-container-high:color-mix(in srgb,var(--ib-text,#171D1A) 8%,var(--ib-bg,#FFFFFF));
--m3-surface-high:color-mix(in srgb,var(--ib-text,#171D1A) 12%,var(--ib-bg,#FFFFFF));
--m3-surface-highest:color-mix(in srgb,var(--ib-text,#171D1A) 16%,var(--ib-bg,#FFFFFF));
--m3-on-surface:var(--ib-text,#171D1A);
--m3-on-surface-variant:var(--ib-soft,var(--ib-muted,#404944));
--m3-outline:var(--ib-muted,#707974);
--m3-outline-variant:var(--ib-line,#D5DBD8);
--m3-primary:var(--ib-accent,#0B6B50);
--m3-on-primary:#FFFFFF;
--m3-primary-container:var(--ib-accent-soft,#C4EEDD);
--m3-on-primary-container:var(--ib-accent-ink,#002116);
--m3-secondary-container:color-mix(in srgb,var(--ib-accent,#0B6B50) 11%,var(--ib-bg,#FFFFFF));
--m3-on-secondary-container:var(--ib-accent-ink,var(--ib-text,#0D1F18));
--m3-error:var(--ib-red,#BA1A1A);
--m3-on-error:#FFFFFF;
--m3-error-container:color-mix(in srgb,var(--ib-red,#BA1A1A) 12%,var(--ib-bg,#FFFFFF));
--m3-on-error-container:var(--ib-red,#BA1A1A);
--m3-warning:color-mix(in srgb,#F59E0B 70%,var(--ib-text,#171D1A));
--m3-warning-container:color-mix(in srgb,#F59E0B 16%,var(--ib-bg,#FFFFFF));
--m3-on-warning-container:color-mix(in srgb,#F59E0B 62%,var(--ib-text,#171D1A));
--m3-success:color-mix(in srgb,#15803D 72%,var(--ib-text,#171D1A));
--m3-success-container:color-mix(in srgb,#15803D 14%,var(--ib-bg,#FFFFFF));
--m3-on-success-container:color-mix(in srgb,#15803D 62%,var(--ib-text,#171D1A));
--m3-state-hover:8%;
--m3-state-focus:10%;
--m3-state-pressed:10%;
--m3-elevation-1:0 1px 2px rgba(0,0,0,.3),0 1px 3px 1px rgba(0,0,0,.15);
--m3-elevation-3:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3);
--m3-ease:cubic-bezier(0.2,0,0,1);
color:var(--m3-on-surface);
font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;
}
.ib-md3 *,.ib-md3 *::before,.ib-md3 *::after{box-sizing:border-box}
.ib-md3 :focus-visible:not(input):not(textarea){outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3 input[type=checkbox]:focus-visible,.ib-md3 input[type=radio]:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3-btn{appearance:none;height:40px;padding:0 22px;border:0;border-radius:9999px;font:500 14px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease,box-shadow .15s ease;flex:none}
.ib-md3-btn-filled{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-md3-btn-filled:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3-btn-filled:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3-btn-filled:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3-btn-tonal{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-md3-btn-tonal:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-btn-tonal:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-btn-tonal:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-btn-outlined{background:transparent;color:var(--m3-primary);box-shadow:inset 0 0 0 1px var(--m3-outline-variant)}
.ib-md3-btn-outlined:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-outlined:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-outlined:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-text{background:transparent;color:var(--m3-primary);padding:0 16px}
.ib-md3-btn-text:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-text:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-text:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-danger{background:transparent;color:var(--m3-error);padding:0 14px}
.ib-md3-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-hover),transparent)}
.ib-md3-btn-danger:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-focus),transparent)}
.ib-md3-btn-danger:active:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-pressed),transparent)}
.ib-md3-btn-sm{height:32px;padding:0 14px;font-size:12.5px}
.ib-md3-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);box-shadow:none;cursor:not-allowed}
.ib-md3-btn-text:disabled,.ib-md3-btn-danger:disabled{background:transparent}
.ib-md3-btn-outlined:disabled{background:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--m3-on-surface) 12%,transparent)}
.ib-md3-icon-btn{appearance:none;width:38px;height:38px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s ease,color .15s ease;flex:none}
.ib-md3-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-icon-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-icon-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-icon-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip{appearance:none;min-height:32px;padding:4px 14px;border:1px solid var(--m3-outline-variant);border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;max-width:100%;transition:background .15s ease,border-color .15s ease,color .15s ease}
.ib-md3-chip:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-chip:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-chip:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-chip[aria-pressed=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-color:transparent;font-weight:600}
.ib-md3-chip[aria-pressed=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-chip:disabled{background:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip span{font-size:11.5px;font-weight:600;padding:1px 7px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-md3-chip[aria-pressed=true] span{background:color-mix(in srgb,var(--m3-on-secondary-container) 12%,transparent);color:var(--m3-on-secondary-container)}
.ib-md3.ib-md3 .ib-btn,.ib-md3.ib-md3 .ib-act{min-width:0;height:36px;padding:0 16px;border-radius:9999px;border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font:500 13px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-shadow:none;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease}
.ib-md3.ib-md3 .ib-btn:hover:enabled,.ib-md3.ib-md3 .ib-act:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:focus-visible:enabled,.ib-md3.ib-md3 .ib-act:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:active:enabled,.ib-md3.ib-md3 .ib-act:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn[data-primary],.ib-md3.ib-md3 .ib-btn[data-primary=true],.ib-md3.ib-md3 .ib-act[data-kind=accent]{background:var(--m3-primary);color:var(--m3-on-primary);border-color:transparent}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:hover:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:focus-visible:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:active:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:active:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3.ib-md3 .ib-act[data-kind=danger]{background:var(--m3-error);color:var(--m3-on-error);border-color:transparent}
.ib-md3.ib-md3 .ib-btn:disabled,.ib-md3.ib-md3 .ib-act:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]),.ib-md3.ib-md3 textarea{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;outline:none;box-sizing:border-box;transition:border-color .15s ease,box-shadow .15s ease}
.ib-md3.ib-md3 select{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;box-sizing:border-box;transition:border-color .15s ease}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):hover:not(:disabled),.ib-md3.ib-md3 textarea:hover:not(:disabled),.ib-md3.ib-md3 select:hover:not(:disabled){border-color:var(--m3-on-surface)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):focus,.ib-md3.ib-md3 textarea:focus{border-color:var(--m3-primary);box-shadow:0 0 0 2px var(--m3-primary)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):disabled,.ib-md3.ib-md3 textarea:disabled,.ib-md3.ib-md3 select:disabled{border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);background:color-mix(in srgb,var(--m3-on-surface) 4%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input[type=checkbox],.ib-md3.ib-md3 input[type=radio]{accent-color:var(--m3-primary);width:16px;height:16px}
.ib-md3.ib-md3 .ib-error{background:var(--m3-error-container);color:var(--m3-on-error-container);border:0;border-radius:14px;padding:12px 16px;font-size:13.5px;line-height:1.5}
.ib-md3.ib-md3 .ib-lit-empty{background:var(--m3-surface-low);border:0;border-radius:22px;padding:44px 24px;color:var(--m3-on-surface-variant);font-size:14px;line-height:1.6;text-align:center}
`;
var reagentsCss = m3FoundationCss + `
.ib-overlay .ib-reagents{container-type:inline-size;padding:4px 0 32px;font-size:14px;min-height:calc(100vh - 200px);display:flex;flex-direction:column;gap:14px}
.ib-overlay .ib-reagents.is-dragging{outline:2px dashed var(--m3-primary);outline-offset:8px;border-radius:24px;background:color-mix(in srgb,var(--m3-primary-container) 25%,transparent)}
.ib-overlay .ib-reagent-cloud-icon{width:14px;height:14px;flex:0 0 auto;opacity:.85}

/* 空状态 / 导入探索 */
.ib-overlay .ib-reagent-fullscreen{justify-content:center;align-items:center;min-height:62vh}
.ib-overlay .ib-reagent-empty-hero,.ib-overlay .ib-reagent-exploring-card{margin:auto;width:min(640px,100%);text-align:center;padding:44px 36px;border:0;border-radius:28px;background:var(--m3-surface-low);display:flex;flex-direction:column;align-items:center;gap:14px;box-shadow:none}
.ib-overlay .ib-reagent-empty-hero.is-dragging{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-reagent-empty-icon{width:72px;height:72px;border-radius:22px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:grid;place-items:center;margin-bottom:4px}
.ib-overlay .ib-reagent-empty-hero h2,.ib-overlay .ib-reagent-exploring-card h2{margin:0;font:600 22px/1.35 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--m3-on-surface);letter-spacing:-.2px}
.ib-overlay .ib-reagent-empty-hero p,.ib-overlay .ib-reagent-exploring-card p{margin:0;color:var(--m3-on-surface-variant);line-height:1.65;max-width:480px;font-size:14px}
.ib-overlay .ib-reagent-empty-hero small{color:var(--m3-on-surface-variant);font-size:12.5px;margin-top:4px}
.ib-overlay .ib-reagent-empty-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:10px}
.ib-overlay .ib-reagent-exploring-card{border-style:solid;text-align:center}
.ib-overlay .ib-reagent-exploring-file{font-weight:600;color:var(--m3-on-surface)!important;font-size:15px!important;background:var(--m3-surface-lowest);padding:6px 16px;border-radius:999px;max-width:100%;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-exploring-stage{font-size:13.5px;color:var(--m3-primary)!important}
.ib-overlay .ib-reagent-exploring-steps{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px;font-size:12.5px}
.ib-overlay .ib-reagent-exploring-steps span{padding:6px 12px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);transition:background .2s ease,color .2s ease}
.ib-overlay .ib-reagent-exploring-steps span[data-active=true]{background:var(--m3-primary-container);color:var(--m3-on-primary-container);font-weight:600}
.ib-overlay .ib-reagent-spinner{width:44px;height:44px;border:3.5px solid var(--m3-primary);border-top-color:transparent;border-radius:50%;animation:ib-reagent-spin .85s linear infinite}
.ib-overlay .ib-reagent-progress{width:100%;max-width:380px;height:6px;border-radius:999px;background:var(--m3-surface-container);overflow:hidden;margin-top:4px}
.ib-overlay .ib-reagent-progress span{display:block;height:100%;border-radius:inherit;background:var(--m3-primary);transition:width .3s var(--m3-ease)}
@keyframes ib-reagent-spin{to{transform:rotate(360deg)}}

/* 搜索栏 */
.ib-overlay .ib-reagent-search-line{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 6px 6px 0}
.ib-overlay .ib-reagent-search-box{flex:1 1 280px;min-width:0;display:flex;align-items:center;gap:10px;height:48px;padding:0 18px;border:0;border-radius:9999px;background:var(--m3-surface-container-high);box-shadow:var(--m3-elevation-3);transition:background .15s ease,box-shadow .15s ease}
.ib-overlay .ib-reagent-search-box:focus-within{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-overlay .ib-reagent-search-icon{flex:none;color:var(--m3-on-surface-variant);display:inline-flex}
.ib-overlay .ib-reagent-search-line input{flex:1;min-width:0;width:100%;height:auto;border:0;background:transparent;color:var(--m3-on-surface);font:400 14.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;padding:0;outline:none;box-shadow:none}
.ib-overlay .ib-reagent-search-line input:focus{outline:none;box-shadow:none;border:0}
.ib-overlay .ib-reagent-search-line input::placeholder{color:var(--m3-on-surface-variant)}

/* 来源 Chip 与筛选区 */
.ib-overlay .ib-reagent-filter-panel{border-radius:22px;background:var(--m3-surface-low);padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.ib-overlay .ib-reagent-filters{display:flex;flex-direction:row;align-items:center;gap:12px;flex-wrap:wrap;margin:0;border-radius:22px;background:var(--m3-surface-low);padding:14px 16px}
.ib-overlay .ib-reagent-kinds{display:flex;gap:8px;flex-wrap:wrap;margin-right:auto}
.ib-overlay .ib-reagent-workspace{display:flex;flex-direction:column;gap:14px;min-width:0}
.ib-overlay .ib-reagent-flask-icon{display:block}
.ib-overlay .ib-md3-svg-icon{display:block}
.ib-overlay .ib-reagent-selects{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ib-overlay .ib-reagent-filters label{display:inline-flex;gap:8px;align-items:center;font-size:12.5px;min-width:0;color:var(--m3-on-surface-variant);background:var(--m3-surface-lowest);padding:4px 8px 4px 12px;border-radius:12px;border:1px solid var(--m3-outline)}
.ib-overlay .ib-reagent-filters select{min-height:32px;height:32px;padding:0 28px 0 6px;max-width:210px;border:0;background:transparent;color:var(--m3-on-surface);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;border-radius:4px;cursor:pointer}
.ib-overlay .ib-reagent-filters select:disabled{color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}

/* Agent 映射状态条 */
.ib-overlay .ib-reagent-agent-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-radius:18px;background:var(--m3-surface-low);border:0;margin:0;font-size:13px}
.ib-overlay .ib-reagent-agent-info{display:flex;align-items:center;gap:10px;min-width:0;flex:1;flex-wrap:wrap;color:var(--m3-on-surface-variant);line-height:1.5}
.ib-overlay .ib-reagent-schema-pill{padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;background:var(--m3-primary-container);color:var(--m3-on-primary-container);flex:none}
.ib-overlay .ib-reagent-schema-pill[data-mode=heuristic]{background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-agent-actions{display:flex;gap:4px;flex-shrink:0;flex-wrap:wrap}
.ib-overlay .ib-reagent-source-warning{padding:12px 16px;border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-radius:14px;font-size:13.5px;margin:0;line-height:1.55}

/* 结果卡片列表 */
.ib-overlay .ib-reagent-results-head{display:flex;gap:12px;justify-content:space-between;align-items:center;margin:4px 4px -2px;font-size:14px}
.ib-overlay .ib-reagent-results-head b{font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-reagent-results-head span{color:var(--m3-on-surface-variant);font-size:12.5px}
.ib-overlay .ib-reagent-results{border-radius:22px;background:var(--m3-surface-low);padding:10px;display:grid;gap:8px;transition:opacity .2s ease}
.ib-overlay .ib-reagent-results[aria-busy=true]{opacity:.72}
.ib-overlay .ib-reagent-results:empty{display:none}
.ib-overlay .ib-reagent-row{display:grid;grid-template-columns:minmax(220px,2.6fr) minmax(110px,1fr) minmax(100px,.9fr) auto;gap:16px;align-items:center;padding:15px 18px;border:1px solid var(--m3-outline-variant);border-radius:16px;background:var(--m3-surface);overflow-wrap:anywhere;transition:box-shadow .15s ease,background .15s ease}
.ib-overlay .ib-reagent-row:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface));box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-reagent-row>div{display:grid;gap:5px;min-width:0;line-height:1.5}
.ib-overlay .ib-reagent-title-line{display:flex;align-items:flex-start;gap:4px;min-width:0}
.ib-overlay .ib-reagent-star{width:28px;height:28px;border:0;border-radius:999px;background:transparent;color:var(--m3-on-surface-variant);font-size:18px;line-height:1;padding:0;cursor:pointer;flex-shrink:0;display:inline-grid;place-items:center;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-reagent-star:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-overlay .ib-reagent-star:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-reagent-star[aria-pressed=true]{color:var(--m3-primary)}
.ib-overlay .ib-reagent-star:disabled{color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-overlay .ib-reagent-name{display:block;text-align:left;border:0;background:transparent;color:var(--m3-on-surface);font:600 15.5px/1.45 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;padding:2px 0;cursor:pointer;overflow-wrap:anywhere;border-radius:6px;min-width:0}
.ib-overlay .ib-reagent-name:hover{color:var(--m3-primary);background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-overlay .ib-reagent-name:active{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-reagent-subtitle{font-size:13px;color:var(--m3-on-surface-variant);padding-left:32px}
.ib-overlay .ib-reagent-identifiers{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--m3-on-surface-variant);padding-left:32px}
.ib-overlay .ib-reagent-identifiers span{padding:3px 10px;border-radius:999px;background:var(--m3-surface-low);border:0;color:var(--m3-on-surface-variant);font-size:11.5px;line-height:1.35}
.ib-overlay .ib-reagent-row small{font-size:11.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-main>small{padding-left:32px}
.ib-overlay .ib-reagent-place,.ib-overlay .ib-reagent-stock{padding-left:2px}
.ib-overlay .ib-reagent-place>span,.ib-overlay .ib-reagent-stock>span{font-size:13.5px;color:var(--m3-on-surface);font-weight:500}
.ib-overlay .ib-reagent-row-actions{display:flex!important;gap:6px;align-items:center;justify-content:flex-end}
.ib-overlay .ib-reagent-pagination{display:flex;justify-content:center;align-items:center;gap:12px;padding:4px 0;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-inline-warning{font-size:12px;color:var(--m3-on-error-container);background:var(--m3-error-container);border:0;border-radius:10px;padding:5px 10px;margin-top:2px;margin-left:32px;line-height:1.45;width:max-content;max-width:100%}

/* 库存胶囊 */
.ib-overlay .ib-reagent-stock-badge{display:inline-flex;width:max-content;padding:3px 10px;border-radius:999px;border:0;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);font-size:11.5px;font-weight:600;line-height:1.35}
.ib-overlay .ib-reagent-stock-badge[data-level=low]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-overlay .ib-reagent-stock-badge[data-level=empty]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-overlay .ib-reagent-stock-badge[data-level=normal]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}

/* 详情与映射对话框 */
.ib-overlay.ib-reagent-modal{position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.45);backdrop-filter:blur(3px);display:grid;place-items:center;padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail{width:min(780px,100%);max-height:calc(100vh - 48px);overflow:hidden;border:0;border-radius:28px;background:var(--m3-surface-container-high);color:var(--m3-on-surface);padding:0;box-sizing:border-box;display:flex;flex-direction:column;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-reagent-detail header{display:flex;align-items:center;gap:16px;justify-content:space-between;padding:20px 24px;flex:none;background:transparent;border-bottom:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent)}
.ib-overlay .ib-reagent-detail header h2{flex:1;min-width:0;font:600 20px/1.35 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;margin:0;color:var(--m3-on-surface);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-dialog-body{padding:20px 24px;overflow:auto;min-height:0;flex:1}
.ib-overlay .ib-reagent-detail p{font-size:13px;color:var(--m3-on-surface-variant);margin:0 0 14px;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dl{margin:0;border-radius:18px;background:var(--m3-surface-low);padding:4px 18px;overflow:hidden}
.ib-overlay .ib-reagent-detail dl>div{display:grid;grid-template-columns:160px minmax(0,1fr);gap:16px;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 40%,transparent);font-size:14px;line-height:1.6}
.ib-overlay .ib-reagent-detail dl>div:first-child{border-top:0}
.ib-overlay .ib-reagent-detail dt{color:var(--m3-on-surface-variant);font-weight:500}
.ib-overlay .ib-reagent-detail dd{margin:0;color:var(--m3-on-surface);white-space:pre-wrap;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dd small{display:block;color:var(--m3-on-surface-variant);font-size:12px;margin-top:4px}
.ib-overlay .ib-reagent-detail footer{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding:14px 24px;margin:0;flex:none;background:transparent;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent)}
.ib-overlay .ib-reagent-cloud-ok{padding:10px 14px;border-radius:12px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);font-size:13.5px;margin-bottom:12px}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true]{background:var(--m3-error-container);margin:0 -18px;padding-left:18px;padding-right:18px}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true] dd small{color:var(--m3-on-error-container)}

/* 字段映射 */
.ib-overlay .ib-reagent-mapping{width:min(880px,100%)}
.ib-overlay .ib-reagent-mapping-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:6px}
.ib-overlay .ib-reagent-mapping-field{display:grid;gap:8px;font-size:14px;min-width:0;margin:0;padding:0;border:0}
.ib-overlay .ib-reagent-mapping-field>span,.ib-overlay .ib-reagent-mapping-field>legend{padding:0;color:var(--m3-on-surface-variant);font:inherit;font-size:13px;font-weight:500}
.ib-overlay .ib-reagent-mapping-field select{width:100%;min-height:42px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);padding:8px 12px;font:inherit;min-width:0}
.ib-overlay .ib-reagent-mapping-options{display:flex;flex-wrap:wrap;gap:8px;max-height:150px;overflow:auto;padding:12px;border:1px solid var(--m3-outline-variant);border-radius:16px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-reagent-mapping-options label{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;min-width:calc(50% - 10px);overflow-wrap:anywhere;padding:5px 10px;border-radius:10px;background:var(--m3-surface-low);cursor:pointer}

@container(max-width:820px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr) minmax(120px,auto);gap:10px 14px}.ib-overlay .ib-reagent-main{grid-column:1/3}.ib-overlay .ib-reagent-row-actions{grid-column:2;grid-row:2}}
@container(max-width:560px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-reagent-main{grid-column:1}.ib-overlay .ib-reagent-row-actions{grid-column:1;grid-row:auto;justify-content:flex-start}.ib-overlay .ib-reagent-search-line{padding:0}.ib-overlay .ib-reagent-search-line .ib-md3-btn{flex:1}.ib-overlay .ib-reagent-detail dl>div{grid-template-columns:minmax(0,1fr);gap:4px}.ib-overlay .ib-reagent-mapping-grid{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-reagent-empty-hero{padding:32px 20px}.ib-overlay.ib-reagent-modal{padding:12px}.ib-overlay .ib-reagent-detail{max-height:calc(100dvh - 24px)}}
`;

// client/src/reagents-onboarding.css.js
var reagentsOnboardingCss = `
.ib-reagents-guide-layer{position:fixed;inset:0;z-index:2147483100;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-reagents-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.5);transition:opacity .2s ease}
.ib-reagents-guide-spotlight{position:fixed;border-radius:16px;border:2.5px solid var(--ib-accent,#0b6b50);box-shadow:0 0 0 9999px rgba(15,23,42,.5),0 0 0 5px color-mix(in srgb,var(--ib-accent,#0b6b50) 24%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-reagents-guide-card{position:fixed;width:min(404px,calc(100vw - 32px));border:0;border-radius:28px;background:var(--ib-panel,#f7faf8);color:var(--ib-text,#171d1a);padding:22px 24px 18px;box-sizing:border-box;box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1)}
.ib-reagents-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ib-reagents-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:var(--ib-accent-soft,#c4eedd);color:var(--ib-accent-ink,#002116);font-size:12px;font-weight:600;line-height:1.2}
.ib-reagents-guide-head-right{display:flex;align-items:center;gap:10px;flex:none}
.ib-reagents-guide-count{font-size:12px;color:var(--ib-soft,#64748b);font-variant-numeric:tabular-nums}
.ib-reagents-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--ib-soft,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0}
.ib-reagents-guide-close:hover{background:var(--ib-panel2,var(--ib-hover,rgba(15,23,42,.08)));color:var(--ib-text,#171d1a)}
.ib-reagents-guide-title{margin:0 0 8px;font-size:18px;font-weight:600;line-height:1.4;color:var(--ib-text,#171d1a)}
.ib-reagents-guide-body{margin:0;font-size:13.5px;line-height:1.7;color:var(--ib-soft,#475569)}
.ib-reagents-guide-dots{display:flex;align-items:center;gap:6px;margin:18px 0 14px}
.ib-reagents-guide-dot{width:7px;height:7px;border-radius:999px;background:var(--ib-line,#cbd5e1);transition:width .2s ease,background .2s ease}
.ib-reagents-guide-dot[data-active=true]{width:22px;background:var(--ib-accent,#0b6b50)}
.ib-reagents-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-reagents-guide-skip{border:0;border-radius:999px;background:transparent;color:var(--ib-soft,#64748b);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:8px 10px}
.ib-reagents-guide-skip:hover{background:var(--ib-panel,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-reagents-guide-actions{display:flex;align-items:center;gap:8px}
.ib-reagents-guide-btn{border:0;border-radius:999px;background:var(--ib-panel2,var(--ib-panel,#f1f5f9));color:var(--ib-text,#171d1a);font:inherit;font-size:13.5px;font-weight:500;height:38px;padding:0 18px;cursor:pointer;white-space:nowrap}
.ib-reagents-guide-btn:hover:not(:disabled){background:var(--ib-line,#e2e8f0);color:var(--ib-text,#171d1a)}
.ib-reagents-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#0b6b50));color:var(--ib-fill-ink,#fff);font-weight:600}
.ib-reagents-guide-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,#fff 8%,var(--ib-fill,var(--ib-accent,#0b6b50)));color:var(--ib-fill-ink,#fff)}
.ib-reagents-guide-btn:focus-visible,.ib-reagents-guide-close:focus-visible,.ib-reagents-guide-skip:focus-visible{outline:3px solid var(--ib-accent,#0b6b50);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.ib-reagents-guide-backdrop,.ib-reagents-guide-spotlight,.ib-reagents-guide-card,.ib-reagents-guide-dot{transition:none}}
`;

// client/src/entry.js
var inject = [];
function apply(ctx) {
  ctx.effect(() => injectStyle("ib-reagents-plugin-styles", reagentsCss), "reagents.css");
  ctx.effect(() => injectStyle("ib-reagents-onboarding-styles", reagentsOnboardingCss), "reagents.onboarding.css");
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
