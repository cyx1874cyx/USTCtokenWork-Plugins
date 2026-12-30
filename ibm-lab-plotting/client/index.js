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
var import_react9 = require("react");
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
  const [list, setList] = (0, import_react9.useState)([]);
  const [{ doc, draft }, update] = (0, import_react9.useState)({ doc: null, draft: null });
  const setDraft = (draft2) => update({ doc, draft: draft2 });
  const [target, select] = (0, import_react9.useState)(""), [prompt, type] = (0, import_react9.useState)(""), [fmt, format] = (0, import_react9.useState)("png");
  const [busy, status] = (0, import_react9.useState)(""), [error, warn] = (0, import_react9.useState)("");
  const locked = (0, import_react9.useRef)(false), image = (0, import_react9.useRef)(null), picker = (0, import_react9.useRef)(null);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(doc.spec);
  const rpc = (request) => call("plot_studio", { request: { ...request, projectId } });
  const current = { id: doc?.id, revision: doc?.revision };
  const selected = draft?.series.find((s) => s.id === target);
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
  (0, import_react9.useEffect)(() => {
    if (projectId) run("读取图稿", async () => setList((await rpc({ op: "list" })).figures));
  }, [projectId]);
  function show(next, reset = false) {
    update({ doc: next, draft: next.spec });
    if (reset) {
      select("");
      type("");
    }
    setList(
      (items) => [next, ...items.filter((x) => x.id !== next.id)].map(({ id, name, revision }) => ({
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
    const { schemaVersion, x, series, ...chart } = draft;
    const patch = {
      chart,
      series: series.map(({ y, ...s }) => ({ ...s, width: Number(s.width), size: Number(s.size) }))
    };
    run(
      "应用精修",
      async () => show(await rpc({ ...current, op: "edit", patch, requestId: crypto.randomUUID() }))
    );
  }
  function ai() {
    run("AI 正在绘图", async () => {
      show(
        await rpc({
          ...current,
          op: "ai",
          instruction: prompt,
          ...target ? { target } : {},
          requestId: crypto.randomUUID()
        })
      );
      type("");
    });
  }
  const btn = (label, onClick, disabled = false, active = false) => h(
    "button",
    { type: "button", onClick, disabled: !!busy || disabled, className: active ? "accent" : "" },
    label
  );
  const options = (items) => items.map(([value, label]) => h("option", { key: value, value }, label));
  function field(name, key2, kind = "text", extra = {}) {
    const local = ["label", "kind", "color", "width", "size"].includes(key2);
    const value = (local ? selected : draft)[key2];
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
        options([
          ["line", "折线"],
          ["scatter", "散点"],
          ["linePoints", "点线"]
        ])
      ) : h("input", { type: kind, ...attrs })
    );
  }
  function move(e) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = image.current.getBoundingClientRect(), [x, y, w, height] = doc.preview.box;
    const clamp = (n) => Math.min(1, Math.max(0, n));
    setDraft({
      ...draft,
      lx: clamp(((e.clientX - rect.left) / rect.width - x) / w),
      ly: clamp(((e.clientY - rect.top) / rect.height - y) / height)
    });
  }
  const box = doc?.preview.box;
  const anchor = doc && draft.lx === doc.spec.lx && draft.ly === doc.spec.ly && doc.preview.anchor || [
    draft?.lx,
    draft?.ly
  ];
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
      btn("＋ 上传 CSV", () => picker.current.click(), dirty || !projectId, true)
    ),
    h(
      "div",
      { className: "bar" },
      h(
        "select",
        {
          "aria-label": "打开图稿",
          value: doc?.id || "",
          disabled: dirty || !!busy,
          onChange: (e) => {
            const id = e.target.value;
            run("打开图稿", async () => show(await rpc({ op: "read", id }), true));
          }
        },
        h("option", { value: "", disabled: true }, "项目图稿 · " + list.length),
        options(list.map((f) => [f.id, f.name + " · v" + f.revision]))
      ),
      doc && btn(
        "重新打开",
        () => run("打开图稿", async () => show(await rpc({ op: "read", id: doc.id }), true)),
        dirty
      ),
      doc && h("small", null, doc.rows + " 行 · " + doc.header.length + " 列"),
      h("span", { style: { flex: 1 } }),
      doc && h(
        "select",
        {
          "aria-label": "导出格式",
          "data-plot-guide": "panel-export",
          value: fmt,
          onChange: (e) => format(e.target.value)
        },
        options(["png", "pdf", "svg", "tiff"].map((v) => [v, v.toUpperCase()]))
      ),
      doc && btn(
        "导出 v" + doc.revision,
        () => run(
          "生成导出文件",
          async () => download(await rpc({ ...current, op: "export", format: fmt }), doc.name)
        ),
        dirty,
        true
      )
    ),
    h(
      "div",
      { "aria-live": "polite", className: error ? "err" : "note" },
      error || busy || (dirty ? "精修尚未应用，画布显示已保存版本。请应用或取消后再继续。" : doc?.preview.warning)
    ),
    !doc ? h(
      "div",
      { className: "empty", "data-plot-guide": "panel-empty" },
      h("strong", null, projectId ? "从实验数据开始" : "请先选择项目"),
      h("p", null, "UTF-8 CSV · 首行为列名 · 2–13 列纯数字 · 最大 2 MiB"),
      h("p", null, "默认用首列作 X，其余列作 Y。上传后可让 AI 重新选列、设定图型与配色。"),
      btn("选择数据文件", () => picker.current.click(), !projectId, true)
    ) : h(
      "div",
      { className: "layout" },
      h(
        "section",
        null,
        h(
          "div",
          { className: "canvas" },
          h(
            "div",
            { className: "paper" },
            h("img", {
              ref: image,
              src: "data:image/png;base64," + doc.preview.base64,
              alt: doc.spec.title || "科研绘图预览"
            }),
            draft.legend && h("button", {
              className: "anchor",
              title: "拖动定位图例右上角，应用后更新",
              disabled: !!busy,
              onPointerDown: (e) => e.currentTarget.setPointerCapture(e.pointerId),
              onPointerMove: move,
              style: {
                left: 100 * (box[0] + box[2] * anchor[0]) + "%",
                top: 100 * (box[1] + box[3] * anchor[1]) + "%"
              }
            })
          )
        ),
        h(
          "div",
          { className: "bar" },
          btn("整张图", () => select(""), false, !target),
          ...draft.series.map(
            (s) => h(
              "button",
              {
                key: s.id,
                disabled: !!busy,
                onClick: () => select(s.id),
                className: s.id === target ? "accent" : ""
              },
              h("i", { style: { background: s.color } }),
              s.label
            )
          )
        ),
        h(
          "div",
          { className: "ai", "data-plot-guide": "panel-ai" },
          h("strong", null, selected ? "仅修改 · " + selected.label : "AI · 整张图"),
          h("textarea", {
            value: prompt,
            disabled: !!busy,
            maxLength: 1200,
            onChange: (e) => type(e.target.value),
            placeholder: selected ? "例如，改成橙色散点，点径 5 pt" : doc.revision === 1 ? "例如，以 " + doc.header[0] + " 为 X，仅画 " + doc.header[1] + "，使用蓝色点线图" : "例如，反转 X 轴并隐藏网格"
          }),
          h(
            "div",
            { className: "bar" },
            h("small", null, "默认模型接收指令、列名与图表设置，不上传数据行。"),
            btn(
              selected ? "AI 局部修改" : doc.revision === 1 ? "AI 绘图" : "AI 修改",
              ai,
              dirty || !prompt.trim(),
              true
            )
          )
        )
      ),
      h(
        "fieldset",
        { disabled: !!busy },
        h("strong", null, "人工精修"),
        selected ? h("small", null, "Y · " + doc.header[selected.y]) : h("small", null, "X · " + doc.header[draft.x]),
        ...selected ? [
          field("系列名", "label"),
          field("图型", "kind", "select"),
          field("颜色", "color", "color"),
          selected.kind !== "scatter" && field("线宽 pt", "width", "number", { min: 0.25, max: 8, step: 0.25 }),
          selected.kind !== "line" && field("点径 pt", "size", "number", { min: 1, max: 18 })
        ] : [
          field("标题", "title"),
          field("X 轴", "xlabel"),
          field("Y 轴", "ylabel"),
          field("显示网格", "grid", "checkbox"),
          field("反转 X 轴", "reverse", "checkbox"),
          field("显示图例", "legend", "checkbox"),
          draft.legend && h("small", null, "拖动画布圆点可调整图例位置。")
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
        h("small", null, "点击画布下方的系列名，可单独编辑该曲线。")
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
.pym1 .layout{display:grid;grid-template-columns:minmax(0,1fr) 236px;gap:14px;margin-top:10px}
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
.pym1 button.anchor{position:absolute;transform:translate(-50%,-50%);padding:0;width:14px;height:14px;background:#16a195;border:2px solid white;box-shadow:0 0 0 1px #00645a;touch-action:none;cursor:move}
@container(max-width:720px){.pym1 .layout{grid-template-columns:minmax(0,1fr)}}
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
