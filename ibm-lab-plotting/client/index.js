window.__ModuleLoader__.load({ id: "@ibm-lab/plotting", factory: (require) => { var module = { exports: {} }; var exports = module.exports; Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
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
function store2() {
  const existing = globalThis[REGISTRY_KEY2];
  if (existing !== void 0) return existing;
  const created = { panels: /* @__PURE__ */ new Map() };
  globalThis[REGISTRY_KEY2] = created;
  return created;
}
function registerProjectPanel(panel) {
  if (panel === null || typeof panel !== "object") throw new TypeError("项目面板必须是对象");
  if (typeof panel.id !== "string" || panel.id.length === 0) throw new TypeError("项目面板缺少 id");
  if (typeof panel.render !== "function") throw new TypeError(`项目面板 ${panel.id} 缺少 render 组件`);
  const state2 = store2();
  const row = Object.freeze({ label: void 0, ...panel });
  state2.panels.set(row.id, row);
  for (const listener of state2.listeners ?? []) listener();
  return () => {
    const current = state2.panels.get(row.id);
    if (current !== row) return;
    state2.panels.delete(row.id);
    for (const listener of state2.listeners ?? []) listener();
  };
}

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

// ../dsh-lab-agent/client/src/sdk.js
function injectStyle(id, css2) {
  if (typeof document === "undefined" || document.head === void 0) return () => {
  };
  const previous = document.getElementById(id);
  if (previous !== null) previous.remove();
  const style = document.createElement("style");
  style.id = id;
  style.textContent = String(css2 ?? "");
  document.head.appendChild(style);
  return () => {
    if (style.parentNode !== null) style.remove();
  };
}

// client/src/studio/view.js
var import_react12 = require("react");

// client/src/studio/analysis.js
var methods = ["描述统计", "线性拟合", "二次拟合"];
var number = (v) => v == null ? "未定义" : String(Number(v.toPrecision(6)));
function analysisText(a) {
  if (!a) return "未启用";
  return [
    methods[a.degree],
    a.window ? "移动平均 " + a.window : "",
    a.degree && a.band !== false ? "95% 均值区间" : "",
    a.exclude?.length ? "排除行 " + a.exclude.join(",") + " · " + a.reason : "",
    a.color
  ].filter(Boolean).join(" / ");
}
function prepareSeries({ y, ...series }) {
  const a = series.analysis;
  if (a && typeof a.exclude === "string") {
    const text = a.exclude.trim();
    const exclude = text ? text.split(/[,，]/).map((n) => /^\d+$/.test(n.trim()) ? Number(n) : 0) : [];
    series.analysis = { ...a, exclude, reason: exclude.length ? a.reason ?? "" : "" };
  }
  return { ...series, width: Number(series.width), size: Number(series.size) };
}
function AnalysisEditor({ series, update }) {
  const a = series.analysis;
  const edit = (patch) => update({ ...a, ...patch });
  const bar = series.kind === "bar";
  return h(
    "div",
    { className: "analysis-fields" },
    h("strong", null, "数据分析"),
    h(
      "label",
      null,
      "方法",
      h(
        "select",
        {
          value: a?.degree ?? "",
          onChange: (e) => {
            const value = e.target.value;
            update(value === "" ? null : { version: 1, ...a, degree: Number(value) });
          }
        },
        h("option", { value: "" }, "不分析"),
        ...methods.slice(0, bar ? 1 : 3).map((name, i) => h("option", { key: i, value: i }, name))
      )
    ),
    a && !bar && h(
      "label",
      null,
      "平滑窗口",
      h("input", {
        type: "number",
        min: 0,
        max: 501,
        value: a.window ?? 0,
        onChange: (e) => edit({ window: Number(e.target.value) })
      })
    ),
    a && !bar && h("small", null, "0 关闭，或填 3–501 的奇数。居中移动平均仅用于对照。"),
    !!a?.degree && h(
      "label",
      null,
      "95% 均值区间",
      h("input", {
        type: "checkbox",
        checked: a.band !== false,
        onChange: (e) => edit({ band: e.target.checked })
      })
    ),
    !!(a?.degree || a?.window) && h(
      "label",
      null,
      "分析线色",
      h("input", {
        type: "color",
        value: a.color ?? series.color,
        onChange: (e) => edit({ color: e.target.value })
      })
    ),
    a && h(
      "label",
      null,
      "排除行",
      h("input", {
        type: "text",
        placeholder: "如 2,5",
        value: Array.isArray(a.exclude) ? a.exclude.join(",") : a.exclude ?? "",
        onChange: (e) => edit({ exclude: e.target.value })
      })
    ),
    !!a?.exclude?.length && h(
      "label",
      null,
      "理由",
      h("input", {
        type: "text",
        maxLength: 100,
        required: true,
        value: a.reason ?? "",
        onChange: (e) => edit({ reason: e.target.value })
      })
    ),
    a && h("small", null, "首条数据为 1，不计表头和空行。排除仅影响分析，原始点仍会绘制。"),
    !!a?.degree && h("small", null, "拟合使用未平滑的保留点，误差棒不参与加权。")
  );
}
function Results({ spec, preview }) {
  const reports = preview.analysis ?? {};
  if (!Object.keys(reports).length) return null;
  return h(
    "div",
    { className: "results" },
    h("strong", null, "分析结果"),
    ...spec.series.filter((s) => reports[s.id]).map((s) => {
      const { stats, fit } = reports[s.id];
      const a = s.analysis;
      const [c, b, q] = fit?.coefficients ?? [];
      return h(
        "div",
        { className: "series-result", key: s.id },
        h("strong", null, s.label + " · " + analysisText(a)),
        h(
          "div",
          null,
          "n = " + stats.n + "　均值 " + number(stats.mean) + "　样本标准差 " + number(stats.sd) + "　范围 " + number(stats.minimum) + " 至 " + number(stats.maximum)
        ),
        fit && h(
          "code",
          null,
          "y = " + number(c) + " + (" + number(b) + ")x" + (q != null ? " + (" + number(q) + ")x²" : "")
        ),
        fit && h(
          "div",
          null,
          "R² = " + number(fit.r2) + "　RMSE = " + number(fit.rmse) + "　残差自由度 " + fit.df
        ),
        fit && h("small", null, "未加权最小二乘法 · 系数保留 6 位有效数字，完整结果见工程包。")
      );
    })
  );
}

// client/src/studio/panels.js
var import_react9 = require("react");

// src/studio/layout.js
function grid(panels, cols = 2, width = 180, height = 140) {
  const rows = Math.ceil(panels.length / cols);
  const gap = 3, stepX = (width - gap) / cols, stepY = (height - gap) / rows;
  return {
    kind: "sheet",
    width,
    height,
    panels: panels.map(({ id, revision, label }, i) => ({
      id,
      revision,
      label: label ?? String.fromCharCode(97 + i),
      x: gap + i % cols * stepX,
      y: gap + Math.floor(i / cols) * stepY,
      w: stepX - gap,
      h: stepY - gap
    }))
  };
}
var clamp = (n, min, max) => Math.min(Math.max(Math.round(n * 10) / 10, min), max);
function adjust(layout, index, patch) {
  const p = { ...layout.panels[index], ...patch };
  if ("w" in patch) p.w = clamp(p.w, 34, layout.width);
  if ("h" in patch) p.h = clamp(p.h, 32, layout.height);
  if ("x" in patch || "w" in patch) p.x = clamp(p.x, 0, layout.width - p.w);
  if ("y" in patch || "h" in patch) p.y = clamp(p.y, 0, layout.height - p.h);
  return { ...layout, panels: layout.panels.map((old, i) => i === index ? p : old) };
}
function resize(layout, width, height) {
  const panels = layout.panels.map((p) => ({
    ...p,
    x: p.x * width / layout.width,
    y: p.y * height / layout.height,
    w: p.w * width / layout.width,
    h: p.h * height / layout.height
  }));
  return panels.reduce((s, p, i) => adjust(s, i, p), { ...layout, width, height, panels });
}

// client/src/studio/panels.js
function Quality({ preview }) {
  if (!preview.issues) return null;
  const issues = preview.issues;
  return h(
    "details",
    { className: "qc", open: !!issues.length },
    h(
      "summary",
      null,
      issues.length ? "图稿检查 · " + issues.length + " 项请复核" : "图稿检查 · 未发现异常"
    ),
    ...issues.map((item, i) => h("div", { key: i }, item.message)),
    h("small", null, "按预览检查文字边界、重叠、图例区域、非柱状原始曲线的最高点和线型。提示不阻止导出。")
  );
}
function NewSheet({ sources, create, cancel, busy }) {
  const [ids, pick2] = (0, import_react9.useState)([]), [name, rename] = (0, import_react9.useState)("组合图");
  return h(
    "fieldset",
    { disabled: busy, className: "new-sheet" },
    h("strong", null, "从项目单图创建组图"),
    h(
      "label",
      null,
      "图稿名",
      h("input", { value: name, maxLength: 100, onChange: (e) => rename(e.target.value) })
    ),
    h("small", null, "按选择顺序排列 2–6 张图，固定所选版本。后续可更换面板来源。"),
    ...sources.map(
      (item) => h(
        "label",
        { key: item.id },
        h("input", {
          type: "checkbox",
          checked: ids.includes(item.id),
          disabled: ids.length === 6 && !ids.includes(item.id),
          onChange: (e) => pick2(e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
        }),
        ids.includes(item.id) ? ids.indexOf(item.id) + 1 + " · " : "",
        item.name + " · v" + item.revision
      )
    ),
    h(
      "div",
      { className: "bar" },
      h("button", { onClick: cancel }, "取消"),
      h(
        "button",
        {
          className: "accent",
          disabled: !name.trim() || ids.length < 2,
          onClick: () => create(
            name,
            grid(
              ids.map((id) => sources.find((item) => item.id === id)),
              2,
              180,
              Math.ceil(ids.length / 2) * 70
            )
          )
        },
        "创建组图"
      )
    )
  );
}
function Measure({ label, value, apply: apply2, min, max }) {
  return h(
    "label",
    null,
    label,
    h("input", {
      type: "number",
      min,
      max,
      step: 0.1,
      key: value,
      defaultValue: +value.toFixed(2),
      onKeyDown: (e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      },
      onBlur: (e) => {
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n) && n >= min && n <= max && n !== +value.toFixed(2)) apply2(n);
        else e.target.value = +value.toFixed(2);
      }
    })
  );
}
function SheetEditor({ doc, draft, setDraft, sources, save, busy, dirty, btn, cancel }) {
  const [index, select] = (0, import_react9.useState)(0);
  const sheet = (0, import_react9.useRef)(null), gesture = (0, import_react9.useRef)(null);
  const { panels, width, height } = draft, p = panels[index];
  const origin = sources.find((s) => s.id === p.id);
  const update = (patch) => setDraft(adjust(draft, index, patch));
  function down(e, i) {
    if (busy || !e.isPrimary || e.button !== 0) return;
    select(i);
    gesture.current = {
      i,
      draft,
      startX: e.clientX,
      startY: e.clientY,
      rect: sheet.current.getBoundingClientRect(),
      resize: e.target.tagName === "SPAN"
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g = gesture.current;
    if (!g || busy || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = (e.clientX - g.startX) * width / g.rect.width, dy = (e.clientY - g.startY) * height / g.rect.height;
    const start = g.draft.panels[g.i];
    const patch = g.resize ? { w: Math.min(width - start.x, start.w + dx), h: Math.min(height - start.y, start.h + dy) } : { x: start.x + dx, y: start.y + dy };
    setDraft(adjust(g.draft, g.i, patch));
  }
  function end(e) {
    if (gesture.current && !busy && e.type !== "pointerup") setDraft(gesture.current.draft);
    gesture.current = null;
  }
  const size = (label, value, apply2, min, max) => h(Measure, { key: label + index, label, value, apply: apply2, min, max });
  return h(
    "div",
    { className: "sheet-editor" },
    h(
      "section",
      null,
      h(
        "div",
        { className: "bar" },
        h("strong", null, "组合排版"),
        ...[1, 2, 3].filter(
          (c) => c <= panels.length && width >= 37 * c + 3 && height >= 35 * Math.ceil(panels.length / c) + 3
        ).map((c) => btn(c + " 列", () => setDraft(grid(panels, c, width, height)))),
        btn(
          "横排",
          () => setDraft(grid(panels, Math.min(3, panels.length), 210, Math.ceil(panels.length / 3) * 70))
        ),
        btn(
          "竖排",
          () => setDraft(
            grid(
              panels,
              panels.length > 3 ? 2 : 1,
              panels.length > 3 ? 180 : 100,
              Math.min(295, Math.ceil(panels.length / (panels.length > 3 ? 2 : 1)) * 74)
            )
          )
        )
      ),
      h(
        "div",
        { className: "sheet-paper", ref: sheet, style: { aspectRatio: width + "/" + height } },
        h("img", {
          draggable: false,
          style: { opacity: dirty ? 0.36 : 1 },
          src: "data:image/png;base64," + doc.preview.base64,
          alt: "已保存的组图"
        }),
        ...panels.map(
          (v, i) => h(
            "button",
            {
              type: "button",
              key: i,
              disabled: busy,
              "aria-label": "面板 " + (i + 1),
              "aria-pressed": i === index,
              className: "frame" + (i === index ? " active" : ""),
              style: {
                left: v.x / width * 100 + "%",
                top: v.y / height * 100 + "%",
                width: v.w / width * 100 + "%",
                height: v.h / height * 100 + "%"
              },
              onClick: () => select(i),
              onPointerDown: (e) => down(e, i),
              onPointerMove: move,
              onPointerUp: end,
              onPointerCancel: end,
              onLostPointerCapture: end
            },
            dirty && h("b", null, v.label || i + 1),
            h("span", { title: "拖动调整大小" })
          )
        )
      ),
      h("small", null, "拖动边框移动面板，拖动右下角缩放。应用排版后重绘，边框不会导出。"),
      h(Quality, { preview: doc.preview })
    ),
    h(
      "fieldset",
      { disabled: busy },
      h("strong", null, "画布 · mm"),
      size("宽度", width, (n) => setDraft(resize(draft, n, height)), 85, 250),
      size("高度", height, (n) => setDraft(resize(draft, width, n)), 55, 300),
      h(
        "label",
        null,
        "选择面板",
        h(
          "select",
          { value: index, onChange: (e) => select(Number(e.target.value)) },
          ...panels.map((v, i) => h("option", { key: i, value: i }, i + 1 + " · " + v.label))
        )
      ),
      h(
        "label",
        null,
        "来源",
        h(
          "select",
          {
            value: p.id,
            onChange: (e) => {
              const s = sources.find((row) => row.id === e.target.value);
              update({ id: s.id, revision: s.revision });
            }
          },
          ...sources.map((s) => h("option", { key: s.id, value: s.id }, s.name))
        )
      ),
      h("small", null, "引用 v" + p.revision + " · 图稿更新不会自动替换此版本"),
      origin && origin.revision !== p.revision && btn("更新到 v" + origin.revision, () => update({ revision: origin.revision })),
      h(
        "label",
        null,
        "编号",
        h("input", { value: p.label, maxLength: 12, onChange: (e) => update({ label: e.target.value }) })
      ),
      size("左边距", p.x, (x) => update({ x }), 0, width - p.w + 0.01),
      size("上边距", p.y, (y) => update({ y }), 0, height - p.h + 0.01),
      size("面板宽", p.w, (w) => update({ w }), 34, width),
      size("面板高", p.h, (h2) => update({ h: h2 }), 32, height),
      h("div", { className: "bar" }, btn("取消", cancel, !dirty), btn("应用排版", save, !dirty, true))
    )
  );
}

// src/studio/catalog.js
var formats = ["png", "pdf", "svg", "tiff"];
function chart(label, line, points, errorY, limit = 5e4) {
  return { label, line, points, errorY, limit, exports: formats };
}
var charts = {
  line: chart("折线", true, false, true),
  scatter: chart("散点", false, true, true),
  linePoints: chart("点线", true, true, true),
  step: chart("阶梯", true, false, false),
  area: chart("面积", true, false, false),
  bar: chart("分组柱状", false, false, true, 500)
};
var strokes = { solid: "实线", dashed: "虚线", dotted: "点线", dashdot: "点划线" };
var palettes = {
  classic: { name: "经典", colors: ["#176b8a", "#dc6330", "#258368", "#7952b3", "#c44574", "#8d700f"] },
  accessible: {
    name: "蓝橙对比",
    colors: ["#0072b2", "#d55e00", "#009e73", "#cc79a7", "#e69f00", "#56b4e9", "#222222"]
  },
  cool: { name: "蓝绿渐变", colors: ["#183653", "#145580", "#11768c", "#198876", "#59a367", "#85b45c"] },
  gray: { name: "灰阶", colors: ["#181818", "#565656", "#939393", "#303030", "#737373", "#adadad"] }
};
var templates = {
  standard: { name: "常规", mm: [203.2, 127], title: 12, font: 10, tick: 10, line: 1.6, point: 4 },
  single: { name: "期刊单栏", mm: [85, 60], title: 9, font: 8, tick: 7, line: 1, point: 3 },
  double: { name: "期刊双栏", mm: [180, 110], title: 11, font: 9, tick: 8, line: 1.3, point: 4 }
};
function errorColumns(series) {
  return new Set(series.map((s) => s.errorY).filter((n) => n != null));
}
function applyTemplate(spec, template) {
  const t = templates[template];
  return {
    ...spec,
    template,
    titleSize: t.title,
    xlabelSize: t.font,
    ylabelSize: t.font,
    legendSize: t.font,
    series: spec.series.map((s) => ({ ...s, width: t.line, size: t.point }))
  };
}
function applyPalette(spec, palette) {
  const { colors } = palettes[palette];
  const errors = errorColumns(spec.series);
  let i = 0;
  return {
    ...spec,
    series: spec.series.map((s) => errors.has(s.y) ? s : { ...s, color: colors[i++ % colors.length] })
  };
}

// client/src/studio/review.js
var operations = new Map(
  Object.entries({
    compose: "新建组图",
    layout: "组合排版",
    upload: "导入数据",
    edit: "人工精修",
    ai: "AI 绘图",
    undo: "撤销",
    redo: "重做",
    restore: "恢复",
    legacy: "早期版本"
  })
);
var attributes = {
  template: "版式",
  stroke: "线型",
  errorY: "± Y 误差列",
  title: "标题",
  xlabel: "X 轴",
  ylabel: "Y 轴",
  legend: "图例",
  grid: "网格",
  reverse: "反转 X 轴",
  lx: "图例 X",
  ly: "图例 Y",
  color: "颜色",
  kind: "图型",
  size: "点径",
  width: "线宽",
  label: "系列名"
};
for (const key2 of ["title", "xlabel", "ylabel", "legend"]) {
  for (const [suffix, label] of [
    ["Size", "字号"],
    ["X", "右移"],
    ["Y", "下移"]
  ])
    attributes[key2 + suffix] = attributes[key2] + " " + label + " (pt)";
}
function format(value) {
  if (typeof value === "number") return String(+value.toFixed(4));
  if (typeof value === "boolean") return value ? "开" : "关";
  if (value === void 0) return "默认";
  return value || "空";
}
function differences(before, after, header) {
  const lines = [];
  if (after.kind === "sheet") {
    if (before.width !== after.width || before.height !== after.height)
      lines.push("画布尺寸 · " + after.width + " × " + after.height + " mm");
    after.panels.forEach((p, i) => {
      const prior = before.panels[i];
      if (JSON.stringify(prior) !== JSON.stringify(p))
        lines.push(
          "面板 " + (i + 1) + " · " + p.label + " · " + (prior?.id !== p.id ? "换源 · " : "") + "v" + p.revision + " · 位置 " + p.x + ", " + p.y + " · " + p.w + " × " + p.h + " mm"
        );
    });
    return lines;
  }
  function display(key2, value) {
    if (key2 === "errorY") return value == null ? "无" : header[value];
    if (key2 === "template") return templates[value ?? "standard"].name;
    if (key2 === "kind") return charts[value].label;
    if (key2 === "stroke") return strokes[value ?? "solid"];
    return format(value);
  }
  function compare(a, b, prefix = "") {
    for (const [key2, name] of Object.entries(attributes)) {
      if (a[key2] !== b[key2])
        lines.push(prefix + name + " · " + display(key2, a[key2]) + " → " + display(key2, b[key2]));
    }
  }
  compare(before, after);
  if (before.x !== after.x) lines.push("X 数据 · " + header[before.x] + " → " + header[after.x]);
  const order = (s) => s.series.map((row) => row.id).join(",");
  if (order(before) !== order(after))
    lines.push("Y 数据 · " + after.series.map((s) => header[s.y]).join("、"));
  for (const s of after.series) {
    const old = before.series.find((row) => row.id === s.id);
    if (analysisText(old?.analysis) !== analysisText(s.analysis))
      lines.push(
        header[s.y] + " / 分析 · " + analysisText(old?.analysis) + " → " + analysisText(s.analysis)
      );
    if (old) compare(old, s, header[s.y] + " / ");
    else {
      lines.push("新增系列 · " + s.label);
      if (s.errorY != null) lines.push(s.label + " / ± Y 误差列 · " + header[s.errorY]);
    }
  }
  for (const s of before.series)
    if (!after.series.some((row) => s.id === row.id)) lines.push("移除系列 · " + s.label);
  return lines;
}
function Review({ doc, candidate, btn, accept, cancel }) {
  const ai = !!candidate.proposalId;
  const changes = differences(doc.spec, candidate.spec, doc.header);
  function picture(title, img) {
    return h(
      "div",
      null,
      h("strong", null, title),
      h("img", { alt: title, src: "data:image/png;base64," + img.base64 })
    );
  }
  return h(
    "section",
    { className: "review" },
    h(
      "div",
      { className: "pair" },
      picture("当前 · v" + doc.revision, doc.preview),
      picture(ai ? "AI 预览 · 未保存" : "历史版本 · v" + candidate.source, candidate.preview)
    ),
    candidate.spec.kind !== "sheet" && h(Results, { spec: candidate.spec, preview: candidate.preview }),
    candidate.preview.warning && h("p", { className: "err" }, candidate.preview.warning),
    h("strong", null, changes.length ? "改动明细" : "图表设置相同"),
    h("ul", null, ...changes.map((line, i) => h("li", { key: i }, line))),
    h(
      "div",
      { className: "bar" },
      btn(ai ? "放弃预览" : "返回历史", cancel),
      btn(ai ? "确认应用" : "恢复为新版本", accept, false, true),
      h("small", null, "将保存为 v" + (doc.revision + 1) + "，保留已有版本。")
    )
  );
}
function Versions({ doc, page, btn, inspect, more, close }) {
  return h(
    "section",
    { className: "review" },
    h("div", { className: "bar" }, h("strong", null, "版本历史"), btn("返回画布", close)),
    ...page.entries.map(
      (e) => h(
        "div",
        { className: "revision", key: e.revision },
        h("strong", null, "v" + e.revision),
        h("span", null, (operations.get(e.kind) || "图稿") + (e.source ? " · v" + e.source : "")),
        h("small", null, e.time ? new Date(e.time).toLocaleString() : ""),
        e.revision === doc.revision ? h("small", null, "当前版本") : btn("查看 v" + e.revision, () => inspect(e.revision))
      )
    ),
    page.more && btn("加载更早版本", more)
  );
}

// client/src/studio/origin.js
var import_react10 = require("react");
function OriginExport({ current, name, rpc, run, btn, download: download2, busy }) {
  const [check, setCheck] = (0, import_react10.useState)(null);
  const [file, setFile] = (0, import_react10.useState)(null);
  const [source, consent] = (0, import_react10.useState)(false);
  const [snapshot, accept] = (0, import_react10.useState)(false);
  function inspect() {
    run("正在检查 Origin 环境和图形支持范围", async () => {
      setCheck(null);
      setFile(null);
      consent(false);
      accept(false);
      setCheck(await rpc({ ...current, op: "originCheck" }));
    });
  }
  function build() {
    run("正在生成 OPJU、重开并验证数据联动", async () => {
      setFile(null);
      const result = await rpc({
        ...current,
        op: "origin",
        includeSource: source,
        allowSnapshot: snapshot
      });
      setFile(result);
      consent(false);
      accept(false);
      download2(result, name);
    });
  }
  const box = (label, checked, change) => h(
    "label",
    null,
    h("input", {
      type: "checkbox",
      checked,
      disabled: !!busy,
      onChange: (e) => change(e.target.checked)
    }),
    label
  );
  const mm = (n) => n == null ? "未测" : n + " mm";
  const v = file?.visual, p = file?.integrity;
  return h(
    "section",
    { className: "bundle" },
    h("strong", null, "Origin 可编辑工程 · v" + current.revision + " "),
    btn(check ? "重新检查" : "检查兼容性", inspect),
    check && h(
      "div",
      null,
      check.problem && h("p", { className: "err" }, check.problem),
      ...[
        ["native", "原生"],
        ["snapshot", "快照"],
        ["unsupported", "暂不支持"]
      ].map(
        ([key2, title]) => check[key2].length > 0 && h("p", { key: key2 }, h("b", null, title + "　"), check[key2].join("；"))
      ),
      !check.problem && !check.unsupported.length && h(
        "div",
        null,
        h(
          "p",
          null,
          "在源表末尾追加完整行时请保持 X 顺序和柱图间距。轴范围固定，超出范围后需调整坐标轴。"
        ),
        box("确认导出完整数值工作表，含隐藏列和分析排除行。", source, consent),
        check.snapshot.length > 0 && box("接受静态快照，修改源数据后需返回 Python 重新计算。", snapshot, accept),
        btn("生成并下载 OPJU", build, !source || check.snapshot.length > 0 && !snapshot, true)
      )
    ),
    file && h(
      "div",
      { "aria-live": "polite" },
      h(
        "p",
        null,
        "工程完整性　",
        p.books + " 张表 · " + p.plots + " 条曲线 · 数值和 Y 列绑定已核对 · ",
        p.linked ? "逐列改值和重开验证通过" : "有曲线改值或重开未验证通过，请复核",
        p.appended.length > 0 && " · " + p.appended.length + " 个面板已验证追加一行",
        p.errors > 0 && " · " + p.errors + " 组误差棒",
        p.bands > 0 && " · " + p.bands + " 条置信带",
        p.recalculated.length > 0 && " · " + p.recalculated.length + " 条计算曲线已核对，最大绝对误差 " + Math.max(...p.recalculated.map((item) => item.maxAbsError)).toExponential(2)
      ),
      h(
        "p",
        null,
        "视觉对照　彩色轮廓 RMSE " + mm(v.contourRmseMm) + "，最大 " + mm(v.contourMaxMm) + "，未测颜色 " + v.unmeasuredColors + " 组。可匹配字符最大偏差 " + mm(v.glyphMaxMm) + "，缺失或多出 " + (v.missingGlyphs + v.extraGlyphs) + " 个字符，无法解码 " + v.unreadableGlyphs + " 个。请对照 PDF 复核。"
      ),
      v.spacingRatio != null && Math.abs(v.spacingRatio - 1) > 0.15 && h(
        "p",
        { className: "err" },
        "Origin 回读 PDF 字距约为 Python 的 " + v.spacingRatio + " 倍，请核对文字是否越界。建议用 Python PDF 交稿。"
      ),
      file.outline && h(
        "p",
        null,
        "跨设备 PDF 将文字转为矢量轮廓，无法搜索文字。整页像素平均绝对误差（归一化）从 " + v.pageError + " 变为 " + v.outlineError + "。" + (v.preferOutline ? "此版更接近 Python 原图。" : "建议优先使用原始回读 PDF。")
      ),
      file.outline && btn(
        "跨设备 PDF",
        () => download2({ ...current, format: "origin.outline.pdf", base64: file.outline }, name)
      ),
      v.pageScaleCorrection && h("p", { className: "err" }, "检测到 Origin 整页缩放异常，建议用 Python PDF 交稿。"),
      file.display && h("p", null, "显示校正 PDF 的整页误差从 " + v.pageError + " 降到 " + v.displayError + "。" + (v.displayMapped ? "此副本也补充了中文字符映射。" : "") + (v.dashPaths ? "使用 Origin 连续路径重新绘制了 " + v.dashPaths + " 处虚线（含图例）。" : "") + (v.deviceFactors ? "已校正页面比例舍入误差。" : "") + (v.mediaTrimPt?.some((n) => n > 0) ? "页面尺寸已对齐 Python 原图。" : "") + (v.phasePaths ? "已对齐 " + v.phasePaths + " 条虚线路径的末端相位。" : "") + (v.errorStems ? "已按原端帽位置连接 " + v.errorStems + " 条误差棒。" : "") + "工程和原生导出保持原样。"),
      file.display && btn(
        v.displayMapped ? "显示校正 PDF（含中文映射）" : "显示校正 PDF",
        () => download2({ ...current, format: "origin.display.pdf", base64: file.display }, name)
      ),
      file.searchable && btn(
        "补全中文映射的 PDF",
        () => download2({ ...current, format: "origin.unicode.pdf", base64: file.searchable }, name)
      ),
      btn("再次下载工程", () => download2(file, name)),
      btn("重开后的 PDF", () => download2({ ...current, format: "origin.pdf", base64: file.pdf }, name)),
      btn(
        "验证报告",
        () => download2(
          {
            ...current,
            format: "origin.json",
            base64: btoa(
              Array.from(
                new TextEncoder().encode(
                  JSON.stringify(
                    { ...current, capabilities: file.capabilities, visual: v, integrity: p },
                    null,
                    2
                  )
                ),
                (c) => String.fromCharCode(c)
              ).join("")
            )
          },
          name
        )
      )
    )
  );
}

// client/src/studio/canvas.js
var import_react11 = require("react");

// client/src/studio/geometry.js
var names = /* @__PURE__ */ new Map([
  ["title", "标题"],
  ["xlabel", "X 轴"],
  ["ylabel", "Y 轴"],
  ["legend", "图例"]
]);
var clamp2 = (x, lo, hi) => Math.min(Math.max(lo, x), Math.max(lo, hi));
function point(e, rect) {
  return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
}
function planes(hits) {
  return Object.entries(hits.masks).map(([id, encoded]) => [id, atob(encoded)]);
}
function covered(mask, index) {
  return mask.charCodeAt(index >> 3) & 128 >> (index & 7);
}
function pick([u, v], rect, hits, masks) {
  const { width: w, height: h2 } = hits;
  const sx = rect.width / w, sy = rect.height / h2;
  let best = 36, chosen = "";
  const left = Math.max(0, Math.floor(u * w - 6 / sx)), right = Math.min(w - 1, Math.ceil(u * w + 6 / sx));
  const top = Math.max(0, Math.floor(v * h2 - 6 / sy)), bottom = Math.min(h2 - 1, Math.ceil(v * h2 + 6 / sy));
  for (const [id, mask] of masks) {
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const dist = ((x + 0.5 - u * w) * sx) ** 2 + ((y + 0.5 - v * h2) * sy) ** 2;
        if (dist <= best && covered(mask, y * w + x)) {
          best = dist;
          chosen = id;
        }
      }
    }
  }
  return chosen;
}
function shift(id, preview, draft, saved) {
  const [x, y, w, h2] = preview.hits.boxes[id];
  if (id === "legend") {
    const [ax, ay, aw, ah] = preview.box;
    const left = draft.lx === saved.lx ? x : clamp2(ax + draft.lx * aw - w, ax, ax + aw - w);
    const top = draft.ly === saved.ly ? y : clamp2(ay + draft.ly * ah, ay, ay + ah - h2);
    return [left, top, w, h2];
  }
  return [
    x + ((draft[id + "X"] ?? 0) - (saved[id + "X"] ?? 0)) / (preview.hits.points?.[0] ?? 576),
    y + ((draft[id + "Y"] ?? 0) - (saved[id + "Y"] ?? 0)) / (preview.hits.points?.[1] ?? 360),
    w,
    h2
  ];
}
function drag(id, preview, draft, saved, dx, dy) {
  const [x, y, w, h2] = shift(id, preview, draft, saved);
  if (id === "legend") {
    const [ax, ay, aw, ah] = preview.box;
    return {
      lx: clamp2((x + dx + w - ax) / aw, Math.min(w / aw, 1), 1),
      ly: clamp2((y + dy - ay) / ah, 0, 1 - h2 / ah)
    };
  }
  const pt = (key2, n) => clamp2(Math.round(((draft[id + key2] ?? 0) + n) * 10) / 10, -576, 576);
  return {
    [id + "X"]: pt("X", (clamp2(x + dx, 3e-3, 0.997 - w) - x) * (preview.hits.points?.[0] ?? 576)),
    [id + "Y"]: pt("Y", (clamp2(y + dy, 3e-3, 0.997 - h2) - y) * (preview.hits.points?.[1] ?? 360))
  };
}

// client/src/studio/canvas.js
function Highlight({ hits, mask }) {
  const canvas = (0, import_react11.useRef)(null);
  (0, import_react11.useEffect)(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const pixels = ctx.createImageData(hits.width, hits.height);
    const tint = [0, 210, 180, 150];
    for (let i = 0; i < hits.width * hits.height; i++) {
      if (covered(mask, i)) pixels.data.set(tint, i * 4);
    }
    ctx.putImageData(pixels, 0, 0);
  }, [hits, mask]);
  return h("canvas", { ref: canvas, width: hits.width, height: hits.height, "aria-hidden": true });
}
function PlotCanvas({ doc, draft, setDraft, target, select, busy }) {
  const { preview, spec } = doc;
  const { hits } = preview;
  const cache = (0, import_react11.useRef)(null), paper = (0, import_react11.useRef)(null), gesture = (0, import_react11.useRef)(null);
  function getMasks() {
    if (cache.current?.hits !== hits) cache.current = { hits, masks: planes(hits) };
    return cache.current.masks;
  }
  const highlight = hits?.masks[target] && getMasks().find(([id]) => id === target)?.[1];
  function down(e, id) {
    if (busy || e.button !== 0 || !e.isPrimary) return;
    const rect = paper.current.getBoundingClientRect();
    const start = point(e, rect);
    if (!id) {
      select(hits ? pick(start, rect, hits, getMasks()) : "");
      return;
    }
    select(id);
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id, start, rect, draft, pointer: e.pointerId };
  }
  function finish(e) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    if (!busy && ["pointercancel", "lostpointercapture"].includes(e.type)) setDraft(g.draft);
  }
  function move(e) {
    const g = gesture.current;
    if (!g || busy || g.pointer !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const [x, y] = point(e, g.rect), dx = x - g.start[0], dy = y - g.start[1];
    if (!g.active && Math.hypot(dx * g.rect.width, dy * g.rect.height) < 3) return;
    g.active = true;
    setDraft({ ...g.draft, ...drag(g.id, preview, g.draft, spec, dx, dy) });
  }
  return h(
    "div",
    { className: "canvas" },
    h(
      "div",
      { className: "paper", ref: paper },
      h("img", {
        draggable: false,
        onPointerDown: (e) => down(e),
        src: "data:image/png;base64," + preview.base64,
        alt: spec.title || "科研绘图预览"
      }),
      highlight && h(Highlight, { hits, mask: highlight }),
      ...Object.keys(hits?.boxes ?? {}).filter((id) => id !== "legend" || draft.legend).map((id) => {
        const [x, y, w, height] = shift(id, preview, draft, spec);
        return h("button", {
          key: id,
          type: "button",
          disabled: !!busy,
          className: "object" + (target === id ? " picked" : ""),
          title: "选择或拖动" + names.get(id),
          "aria-pressed": target === id,
          onClick: () => select(id),
          onPointerDown: (e) => down(e, id),
          onPointerMove: move,
          onPointerUp: finish,
          onLostPointerCapture: finish,
          onPointerCancel: finish,
          style: {
            left: x * 100 + "%",
            top: y * 100 + "%",
            width: w * 100 + "%",
            height: height * 100 + "%"
          }
        });
      })
    )
  );
}

// client/src/studio/view.js
function download(file, name) {
  const url = URL.createObjectURL(
    new Blob([Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))], {
      type: "application/octet-stream"
    })
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/\.csv$/i, "").replace(/[\\/:*?"<>|]/g, "_") + "-v" + file.revision + "." + file.format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
function PlottingPanel({ projectId, call }) {
  return h(Studio, { key: projectId, projectId, call });
}
function Studio({ projectId, call }) {
  const [list, setList] = (0, import_react12.useState)([]);
  const [{ doc, draft }, update] = (0, import_react12.useState)({ doc: null, draft: null });
  const setDraft = (draft2) => update({ doc, draft: draft2 });
  const [target, select] = (0, import_react12.useState)(""), [prompt, type] = (0, import_react12.useState)(""), [fmt, format2] = (0, import_react12.useState)("png");
  const [busy, status] = (0, import_react12.useState)(""), [error, warn] = (0, import_react12.useState)("");
  const [candidate, review] = (0, import_react12.useState)(null), [page, versions] = (0, import_react12.useState)(null);
  const [includeSource, authorize] = (0, import_react12.useState)(false);
  const retry = (0, import_react12.useRef)(null);
  const locked = (0, import_react12.useRef)(false), picker = (0, import_react12.useRef)(null);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(doc.spec);
  const rpc = (request) => call("plot_studio", { request: { ...request, projectId } });
  const [creating, createMode] = (0, import_react12.useState)(false);
  const sources = list.filter((s) => s.kind !== "sheet");
  const blocked = dirty || !!candidate || !!page || creating;
  function create(name, spec) {
    run("绘制组图", async () => {
      const result = await rpc({ op: "compose", id: crypto.randomUUID(), name, spec });
      createMode(false);
      show(result, true);
    });
  }
  function layout() {
    run("应用排版", async () => show(await command({ ...current, op: "layout", spec: draft })));
  }
  async function command(request) {
    const key2 = JSON.stringify(request);
    if (retry.current?.key !== key2) retry.current = { key: key2, id: crypto.randomUUID() };
    const result = await rpc({ ...request, requestId: retry.current.id });
    retry.current = null;
    return result;
  }
  const current = { id: doc?.id, revision: doc?.revision };
  const selected = draft?.series?.find((s) => s.id === target);
  const errors = errorColumns(draft?.series ?? []);
  const chart2 = selected && charts[selected.kind];
  const usedFor = selected ? draft.series.filter((s) => s.errorY === selected.y) : [];
  async function run(label, work) {
    if (locked.current) return;
    locked.current = true;
    status(label);
    warn("");
    try {
      await work();
    } catch (e) {
      warn(String(e.message || e).slice(0, 350));
    } finally {
      locked.current = false;
      status("");
    }
  }
  (0, import_react12.useEffect)(() => {
    if (projectId) run("读取图稿", async () => setList((await rpc({ op: "list" })).figures));
  }, [projectId]);
  function show(next, reset = false) {
    authorize(false);
    if (!reset && target && !names.has(target) && !next.spec.series?.some((s) => s.id === target))
      select("");
    review(null);
    versions(null);
    retry.current = null;
    update({ doc: next, draft: next.spec });
    if (reset) {
      select("");
      type("");
    }
    setList(
      (items) => [next, ...items.filter((x) => x.id !== next.id)].map(({ id, name, revision, kind }) => ({
        kind,
        id,
        name,
        revision
      }))
    );
  }
  function upload(file) {
    if (!file) return;
    run("解析数据并绘制预览", async () => {
      if (file.size > 2097152) throw Error("文件超过 2 MiB");
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw Error("无法读取文件，请使用 UTF-8 CSV");
      }
      show(await rpc({ op: "upload", id: crypto.randomUUID(), name: file.name, text }), true);
    });
  }
  function save() {
    const { schemaVersion, x, series, ...chart3 } = draft;
    const patch = {
      chart: chart3,
      series: series.map(prepareSeries)
    };
    for (const { analysis: a } of patch.series) {
      if (a?.exclude?.length && (!a.reason?.trim() || a.exclude.some((i) => i < 1 || i > doc.rows) || a.exclude.length > 100 || new Set(a.exclude).size !== a.exclude.length)) {
        warn("请填写排除理由和有效数据行号，以逗号分隔，最多 100 条且不能重复。");
        return;
      }
      if (a?.window && (!(a.window % 2 === 1) || a.window < 3 || a.window > 501)) {
        warn("平滑窗口应为 0 或 3–501 的奇数");
        return;
      }
    }
    run("应用精修", async () => show(await command({ ...current, op: "edit", patch })));
  }
  function ai() {
    run(
      "AI 正在生成预览",
      async () => review(
        await command({ ...current, op: "propose", instruction: prompt, ...target ? { target } : {} })
      )
    );
  }
  function accept() {
    const request = candidate.proposalId ? { op: "confirm", proposalId: candidate.proposalId } : { op: "restore", source: candidate.source, previewHash: candidate.previewHash };
    run("正在保存", async () => {
      show(await command({ ...current, ...request }));
      type("");
    });
  }
  function cancel() {
    if (candidate.proposalId) {
      rpc({ ...current, op: "discard", proposalId: candidate.proposalId }).catch(() => {
      });
    }
    review(null);
    warn("");
  }
  function navigate(op) {
    run(op === "undo" ? "正在撤销" : "正在重做", async () => show(await command({ ...current, op })));
  }
  function history() {
    run("读取版本历史", async () => {
      const result = await rpc({
        ...current,
        op: "history",
        ...page ? { before: page.entries.at(-1).revision } : {}
      });
      versions({ ...result, entries: [...page?.entries ?? [], ...result.entries] });
    });
  }
  function inspect(source) {
    run("正在读取历史图稿", async () => review(await rpc({ ...current, op: "inspect", source })));
  }
  const btn = (label, onClick, disabled = false, active = false) => h(
    "button",
    { type: "button", onClick, disabled: !!busy || disabled, className: active ? "accent" : "" },
    label
  );
  const options = (items) => items.map(([value, label]) => h("option", { key: value, value }, label));
  function field(name, key2, kind = "text", extra = {}) {
    const local = ["label", "kind", "color", "width", "size", "stroke"].includes(key2);
    const value = (local ? selected : draft)[key2] ?? (key2 === "stroke" ? "solid" : void 0) ?? (key2.endsWith("Size") ? key2 === "titleSize" ? 12 : 10 : 0);
    const attrs = {
      ...extra,
      ...kind === "checkbox" ? { checked: value } : { value },
      onChange: (e) => {
        const change = {
          [key2]: kind === "checkbox" ? e.target.checked : kind === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value
        };
        setDraft({
          ...draft,
          ...local ? { series: draft.series.map((s) => s === selected ? { ...s, ...change } : s) } : change
        });
      }
    };
    return h(
      "label",
      { key: key2 },
      name,
      kind === "select" ? h(
        "select",
        attrs,
        options(
          key2 === "stroke" ? Object.entries(strokes) : Object.entries(charts).filter(
            ([kind2, v]) => (selected.errorY == null || v.errorY) && !(kind2 === "bar" && (selected.analysis?.degree || selected.analysis?.window))
          ).map(([id, v]) => [id, v.label])
        )
      ) : h("input", { type: kind, ...attrs })
    );
  }
  const objectName = names.get(target) || selected?.label;
  function errorField() {
    const choices = doc.header.map((name, i) => [i, name]).filter(
      ([i]) => i !== draft.x && i !== selected.y && !draft.series.some((s) => s.y === i && s.errorY != null)
    );
    if (!choices.length) return null;
    return h(
      "label",
      null,
      "± Y 误差",
      h(
        "select",
        {
          value: selected.errorY ?? "",
          onChange: (e) => {
            const errorY = e.target.value === "" ? null : Number(e.target.value);
            setDraft({
              ...draft,
              series: draft.series.map((s) => s === selected ? { ...s, errorY } : s)
            });
          }
        },
        options([["", "无"], ...choices])
      )
    );
  }
  function themes() {
    const id = draft.template ?? "standard", paper = templates[id];
    return h(
      "div",
      { className: "themes" },
      h(
        "label",
        null,
        "版式",
        h(
          "select",
          { value: id, onChange: (e) => setDraft(applyTemplate(draft, e.target.value)) },
          options(Object.entries(templates).map(([id2, t]) => [id2, t.name]))
        )
      ),
      h("small", null, paper.mm.join(" × ") + " mm · 切换会调整字号、线宽与点径"),
      h("strong", null, "系列配色"),
      ...Object.entries(palettes).map(
        ([id2, p]) => h(
          "button",
          { key: id2, type: "button", onClick: () => setDraft(applyPalette(draft, id2)) },
          p.name,
          h("span", null, ...p.colors.map((c) => h("i", { key: c, style: { background: c } })))
        )
      ),
      h("small", null, "按系列顺序应用，颜色不足时循环。")
    );
  }
  function objectFields() {
    const size = field("字号 pt", target + "Size", "number", { min: 6, max: 36 });
    if (target === "legend")
      return [
        field("显示图例", "legend", "checkbox"),
        size,
        field("右端 X", "lx", "number", { min: 0, max: 1, step: 0.01 }),
        field("上端 Y", "ly", "number", { min: 0, max: 1, step: 0.01 }),
        btn("重置位置", () => setDraft({ ...draft, lx: 0.98, ly: 0.04 })),
        h("small", null, "拖动图例框定位。坐标为轴框比例，左上角为零。")
      ];
    return [
      field("文字", target),
      size,
      field("右移 pt", target + "X", "number", { min: -576, max: 576, step: 0.5 }),
      field("下移 pt", target + "Y", "number", { min: -360, max: 360, step: 0.5 }),
      target === "xlabel" && field("反转 X 轴", "reverse", "checkbox"),
      btn("重置位置", () => setDraft({ ...draft, [target + "X"]: 0, [target + "Y"]: 0 })),
      h("small", null, "拖动文字框调整位置，负数向左或向上。")
    ];
  }
  return h(
    "div",
    { className: "pym1" },
    h(
      "header",
      { "data-plot-guide": "panel-new" },
      h("strong", null, "科研绘图"),
      h("small", null, "Python · Matplotlib"),
      h("span", { style: { flex: 1 } }),
      h("input", {
        ref: picker,
        type: "file",
        hidden: true,
        accept: ".csv,text/csv",
        onChange: (e) => {
          upload(e.target.files[0]);
          e.target.value = "";
        }
      }),
      btn(
        "新建组图",
        () => run("读取项目单图", async () => {
          setList((await rpc({ op: "list" })).figures);
          createMode(true);
        }),
        blocked || !projectId
      ),
      btn("＋ 上传 CSV", () => picker.current.click(), blocked || !projectId, true)
    ),
    h(
      "div",
      { className: "bar" },
      h(
        "select",
        {
          "aria-label": "打开图稿",
          value: doc?.id || "",
          disabled: blocked || !!busy,
          onChange: (e) => {
            const id = e.target.value;
            run("打开图稿", async () => show(await rpc({ op: "read", id }), true));
          }
        },
        h("option", { value: "", disabled: true }, "项目图稿 · " + list.length),
        options(
          list.map((f) => [f.id, (f.kind === "sheet" ? "[组图] " : "") + f.name + " · v" + f.revision])
        )
      ),
      doc && btn(
        "重新打开",
        () => run("打开图稿", async () => {
          setList((await rpc({ op: "list" })).figures);
          show(await rpc({ op: "read", id: doc.id }), true);
        }),
        dirty || creating
      ),
      doc && !creating && !page && !candidate && btn("撤销", () => navigate("undo"), dirty || !doc.canUndo),
      doc && !creating && !page && !candidate && btn("重做", () => navigate("redo"), dirty || !doc.canRedo),
      doc && !creating && !page && !candidate && btn("版本历史", history, dirty),
      doc && h(
        "small",
        null,
        doc.kind === "sheet" ? doc.spec.panels.length + " 个面板" : doc.rows + " 行 · " + doc.header.length + " 列"
      ),
      h("span", { style: { flex: 1 } }),
      doc && h(
        "select",
        {
          "aria-label": "导出格式",
          "data-plot-guide": "panel-export",
          value: fmt,
          disabled: !!busy,
          onChange: (e) => {
            authorize(false);
            format2(e.target.value);
          }
        },
        options([
          ...formats.map((v) => [v, v.toUpperCase()]),
          ["zip", "可复现工程 ZIP"],
          ["opju", "Origin 工程 OPJU"]
        ])
      ),
      doc && fmt !== "opju" && btn(
        "导出 v" + doc.revision,
        () => run("生成导出文件", async () => {
          const file = await rpc(
            fmt === "zip" ? { ...current, op: "bundle", includeSource } : { ...current, op: "export", format: fmt }
          );
          download(file, doc.name);
          authorize(false);
        }),
        blocked || fmt === "zip" && !includeSource,
        true
      )
    ),
    doc && fmt === "opju" && !blocked && h(OriginExport, {
      key: doc.id + ":" + doc.revision,
      current,
      name: doc.name,
      rpc,
      run,
      btn,
      download,
      busy
    }),
    doc && fmt === "opju" && blocked && h("small", null, "请先完成编辑并返回已保存图稿"),
    doc && fmt === "zip" && !blocked && h(
      "label",
      { className: "bundle" },
      h("input", {
        type: "checkbox",
        disabled: !!busy,
        checked: includeSource,
        onChange: (e) => authorize(e.target.checked)
      }),
      "确认导出 v" + doc.revision + " 的完整 CSV（含隐藏列和排除行）、排除理由、分析表、图稿、环境清单及复现脚本。外发前请核对分享范围。"
    ),
    h(
      "div",
      { "aria-live": "polite", className: error ? "err" : "note" },
      error || busy || (dirty ? "精修尚未应用，画布显示已保存版本。请应用或取消后再继续。" : doc?.preview.warning)
    ),
    creating ? h(NewSheet, {
      sources,
      busy: !!busy,
      create,
      cancel: () => {
        createMode(false);
        warn("");
      }
    }) : candidate ? h(Review, { doc, candidate, btn, accept, cancel }) : page ? h(Versions, {
      doc,
      page,
      btn,
      inspect,
      more: history,
      close: () => {
        warn("");
        versions(null);
      }
    }) : !doc ? h(
      "div",
      { className: "empty", "data-plot-guide": "panel-empty" },
      h("strong", null, projectId ? "从实验数据开始" : "请先选择项目"),
      h("p", null, "UTF-8 CSV · 首行为列名 · 2–13 列纯数字 · 最大 2 MiB"),
      h("p", null, "默认用首列作 X，其余列作 Y。上传后可让 AI 重新选列、设定图型与配色。"),
      btn("选择数据文件", () => picker.current.click(), !projectId, true)
    ) : doc.kind === "sheet" ? h(SheetEditor, {
      key: doc.id,
      doc,
      draft,
      setDraft,
      sources,
      save: layout,
      busy: !!busy,
      dirty,
      btn,
      cancel: () => {
        setDraft(doc.spec);
        warn("");
      }
    }) : h(
      "div",
      { className: "layout" },
      h(
        "nav",
        { className: "objects", "aria-label": "图形对象" },
        h("strong", null, "图形对象"),
        btn("整张图", () => select(""), false, !target),
        h("small", null, "文字与图例"),
        ...Array.from(
          names,
          ([key2, label]) => h(
            "button",
            {
              key: key2,
              type: "button",
              disabled: !!busy,
              "aria-pressed": target === key2,
              className: target === key2 ? "accent" : "",
              onClick: () => select(key2)
            },
            label
          )
        ),
        h("small", null, "数据系列 · " + draft.series.length),
        ...draft.series.map(
          (s) => h(
            "button",
            {
              key: s.id,
              type: "button",
              disabled: !!busy,
              "aria-pressed": target === s.id,
              onClick: () => select(s.id),
              className: target === s.id ? "accent" : "",
              title: "Y · " + doc.header[s.y]
            },
            h("i", { style: { background: s.color } }),
            errors.has(s.y) ? s.label + " · 误差列" : s.label
          )
        )
      ),
      h(
        "section",
        null,
        h(PlotCanvas, {
          key: doc.id + ":" + doc.revision,
          doc,
          draft,
          setDraft,
          target,
          select,
          busy
        }),
        h(Quality, { preview: doc.preview }),
        h(Results, { spec: doc.spec, preview: doc.preview }),
        h(
          "div",
          { className: "ai", "data-plot-guide": "panel-ai" },
          h("strong", null, target ? "仅修改 · " + objectName : "AI · 整张图"),
          h("textarea", {
            value: prompt,
            disabled: !!busy,
            maxLength: 1200,
            onChange: (e) => type(e.target.value),
            placeholder: names.has(target) ? "例如，字号改为 12 pt" : selected ? "例如，改成橙色散点，点径 5 pt" : doc.canPlan ? "例如，以 " + doc.header[0] + " 为 X，仅画 " + doc.header[1] + "，使用蓝色点线图" : "例如，反转 X 轴并隐藏网格"
          }),
          h(
            "div",
            { className: "bar" },
            h(
              "small",
              null,
              "先预览，确认后保存。模型接收指令、列名与图表设置，不上传数据行。"
            ),
            btn(
              target ? "AI 局部修改" : doc.canPlan ? "AI 绘图" : "AI 修改",
              ai,
              dirty || !!usedFor.length || !prompt.trim(),
              true
            )
          )
        )
      ),
      h(
        "fieldset",
        { disabled: !!busy },
        h("strong", null, "精修 · " + (objectName || "整张图")),
        selected ? h("small", null, "Y · " + doc.header[selected.y]) : !target && h("small", null, "X · " + doc.header[draft.x]),
        ...names.has(target) ? objectFields() : usedFor.length ? [
          h(
            "small",
            null,
            "该列用作 " + usedFor.map((s) => s.label).join("、") + " 的对称误差，不单独绘制。请在对应系列中解除绑定。"
          )
        ] : selected ? [
          field("系列名", "label"),
          field("图型", "kind", "select"),
          field("颜色", "color", "color"),
          chart2.line && field("线型", "stroke", "select"),
          chart2.line && field("线宽 pt", "width", "number", { min: 0.25, max: 8, step: 0.25 }),
          chart2.errorY && errorField(),
          chart2.errorY && h("small", null, "误差列按非负数读取，绑定后不再单独绘制。"),
          selected.kind === "bar" && h("small", null, "相同 X 的多个柱系列自动分组，每系列最多 500 行。"),
          chart2.points && field("点径 pt", "size", "number", { min: 1, max: 18 }),
          h(AnalysisEditor, {
            series: selected,
            update: (analysis) => setDraft({
              ...draft,
              series: draft.series.map(
                (s) => s === selected ? { ...s, analysis } : s
              )
            })
          })
        ] : [
          themes(),
          field("标题", "title"),
          field("X 轴", "xlabel"),
          field("Y 轴", "ylabel"),
          field("显示网格", "grid", "checkbox"),
          field("反转 X 轴", "reverse", "checkbox"),
          field("显示图例", "legend", "checkbox"),
          draft.legend && h("small", null, "拖动画布中的图例或文字，应用后更新。")
        ],
        h(
          "div",
          { className: "bar" },
          btn(
            "取消",
            () => {
              setDraft(doc.spec);
              warn("");
            },
            !dirty
          ),
          btn("应用精修", save, !dirty, true)
        ),
        h("small", null, "点击画布或对象列表选择。重叠时可按系列名选取。")
      )
    )
  );
}

// client/src/studio/style.js
var css = `
.pym1{height:100%;overflow:auto;background:#f4f7f8;color:#203441;padding:16px;font:14px/1.55 system-ui;container-type:inline-size}
.pym1 *,.pym1{box-sizing:border-box}
.pym1 header,.pym1 .bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.pym1 header strong,.pym1 .empty strong{font-size:20px}
.pym1 button,.pym1 select,.pym1 input,.pym1 textarea{border:1px solid #d4dfe4;color:inherit;background:white;border-radius:7px;font:inherit;padding:6px 10px;min-width:0;max-width:100%}
.pym1 button{cursor:pointer;overflow-wrap:anywhere}
.pym1 button.accent{color:white;background:#096863;border-color:#096863}
.pym1 button:disabled{opacity:.52;cursor:default}
.pym1 button:hover:enabled{border-color:#0a9281}
.pym1 small,.pym1 .note{color:#516a76;overflow-wrap:anywhere}
.pym1 .err{color:#a33113;background:#fff1e8;padding:8px;overflow-wrap:anywhere}
.pym1 .layout{display:grid;grid-template-columns:154px minmax(0,1fr) 236px;gap:14px;margin-top:10px}
.pym1 .empty,.pym1 fieldset,.pym1 .ai,.pym1 .canvas{border:1px solid #dae4e7;background:white;border-radius:12px;padding:14px;margin:0 0 12px;min-width:0}
.pym1 .empty{text-align:center;padding:12% 10px}
.pym1 fieldset{display:flex;flex-direction:column;gap:12px;align-self:start}
.pym1 label{display:flex;align-items:center;justify-content:space-between;gap:6px}
.pym1 label input:not([type=checkbox]),.pym1 label select{width:65%}
.pym1 input[type=color]{height:34px;padding:2px}
.pym1 textarea{width:100%;margin:8px 0;resize:vertical}
.pym1 .ai .bar{justify-content:space-between;margin:0}
.pym1 .paper{position:relative;max-width:880px;margin:auto}
.pym1 img{display:block;width:100%}
.pym1 i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;border:1px solid white}
.pym1 .objects{align-self:start;background:white;border:1px solid #dae4e7;border-radius:12px;display:flex;flex-direction:column;gap:5px;padding:10px;min-width:0}
.pym1 .objects button{text-align:left;border-color:transparent}
.pym1 .objects small{margin-top:8px}
.pym1 .paper img{cursor:crosshair;user-select:none}
.pym1 .paper canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;filter:drop-shadow(0 0 3px #00a99d)}
.pym1 .paper .object{position:absolute;cursor:move;touch-action:none;background:transparent;border:1px solid transparent;border-radius:3px;padding:0;min-height:0;min-width:0}
.pym1 .paper .object:is(:hover,:focus-visible,.picked){outline:2px solid #008578;outline-offset:2px;background:#00bbaa14}
@container(max-width:960px){.pym1 .layout{grid-template-columns:minmax(0,1fr) 230px}.pym1 .objects{grid-column:1/-1;flex-direction:row;align-items:center;flex-wrap:wrap}.pym1 .objects small{margin:0 0 0 6px}}
.pym1 .themes{display:grid;gap:7px;padding-bottom:10px;border-bottom:1px solid #dae4e7}
.pym1 .themes button{display:flex;align-items:center;justify-content:space-between;font-size:12px}
.pym1 .themes i{height:14px;width:14px;margin:0;border:0;border-radius:0}
.pym1 .analysis-fields{display:grid;gap:9px;border-top:1px solid #dae4e7;padding-top:10px}
.pym1 .results,.pym1 .bundle{border:1px solid #c6dedb;background:#f1fbfa;border-radius:10px;padding:12px;margin-bottom:12px;overflow-wrap:anywhere}
.pym1 .series-result{border-top:1px solid #c6dedb;margin-top:8px;padding-top:8px}
.pym1 .series-result code{color:#08554c;white-space:normal}
.pym1 label.bundle{justify-content:flex-start;cursor:pointer}
.pym1 .sheet-editor{display:grid;grid-template-columns:minmax(0,1fr) 235px;gap:14px}
.pym1 .sheet-paper{position:relative;background:white;isolation:isolate}
.pym1 .sheet-paper img{width:100%;height:100%;user-select:none;pointer-events:none}
.pym1 .frame{position:absolute;padding:0;border:1px dashed #799f9a;border-radius:0;background:transparent;touch-action:none;cursor:move;min-height:0}
.pym1 .frame.active{outline:2px solid #018a80;z-index:1}
.pym1 .frame span{position:absolute;bottom:-2px;right:-2px;background:#018a80;width:14px;height:14px;cursor:nwse-resize}
.pym1 .frame b{background:white;padding:3px}
.pym1 .qc{margin:8px 0;padding:10px;background:white;border:1px solid #d5e2e4;border-radius:8px}
.pym1 .qc summary{font-weight:600;cursor:pointer}
.pym1 .qc div{color:#884309}
.pym1 .new-sheet label{justify-content:flex-start}
.pym1 .review{background:white;padding:16px;border:1px solid #dae4e7;border-radius:12px;overflow-wrap:anywhere}
.pym1 .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:14px}
.pym1 .pair img{margin-top:8px;border:1px solid #e4edef}
.pym1 .review ul{max-height:180px;overflow:auto;padding-inline-start:22px}
.pym1 .revision{display:grid;grid-template-columns:50px 1fr 1fr auto;align-items:center;gap:8px;padding:8px 0;border-top:1px solid #e4edef}
@container(max-width:720px){.pym1 .pair{grid-template-columns:1fr}}
@container(max-width:720px){.pym1 .sheet-editor,.pym1 .layout{grid-template-columns:minmax(0,1fr)}}
`;

// client/src/entry.js
var inject = [];
function PlottingWorkbenchSeat() {
  return null;
}
function apply(ctx) {
  ctx.effect(() => injectStyle("ib-plotting-plugin-styles", css), "plotting.css");
  ctx.effect(() => registerProjectPanel({
    id: "plotting",
    pluginId: "plotting",
    label: "科研绘图",
    render: PlottingPanel
  }), "plotting.project-panel");
  ctx.effect(() => registerWorkbenchModule({
    id: "plotting",
    pluginId: "plotting",
    label: "科研绘图",
    icon: "chart",
    caption: "Python 科研绘图、AI 局部修改与导出",
    order: 50,
    override: true,
    render: PlottingWorkbenchSeat
  }), "plotting.workbench");
}
exports.apply = apply; exports.inject = inject; return module.exports; } });
