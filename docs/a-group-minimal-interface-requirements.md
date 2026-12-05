# A 组最小接口需求（A4/A5）

适用范围：`@ibm-lab/plotting` 0.1.0 已完成后端、前端与 Origin 诊断迁移，等待宿主侧 A4/A5 完成接入。

本文只定义**最小可用接口**，不要求重写现有工作台，也不把 E4 尚未完成的真实渲染/导出验收混入 A 组。所有路径和函数名均来自当前仓库代码。

## 结论

- 一键安装和课题概览的基础链路已经存在：`PLUGINS`、`OVERVIEW_TOOLS`、`plugins_install` 已包含 plotting。
- 当前真正的缺口是：绘图服务和工具尚未在 `cordis.patch.yml` 中挂载，Origin MCP 仍在母包预设里挂载，面板交接仍依赖母包的 `Project` 页签。
- A4/A5 的最小目标是：**让新包的服务/工具/Origin MCP 接替母包旧绑定，同时保持现有课题概览和面板行为不变**。

---

## 1. 一键安装入口

### 当前实现现状

后端已经有完整的子插件安装链路：

- `dsh-lab-agent/lib/plugin-settings.js` 的 `PLUGINS` 已包含：
  ```js
  { id: "plotting", name: "科研绘图", package: "@ibm-lab/plotting", detail: "Origin 图稿生成与编辑" }
  ```
- `dsh-lab-agent/lib/subplugin-installer.js` 提供 `catalog()`、`install()`、`status()`。
- `dsh-lab-agent/lib/remote.js` 已暴露：
  - `plugins_catalog`
  - `plugins_list`
  - `plugins_install`
  - `plugins_install_status`
- 前端已有入口：
  - `dsh-lab-agent/client/src/project-overview.js` 的 `OVERVIEW_TOOLS` 已包含 plotting；
  - 点击“添加”会进入 `dsh-lab-agent/client/src/workbench.js` 的 `addPluginTool(row)`，内部调用 `plugins_install` 并轮询 `plugins_install_status`；
  - 安装完成会显示重启提示，重启后生效。
- 发布侧已有登记：
  - `.github/release/build-assets.mjs` 的 `SUBPLUGIN_REGISTRY.plotting`；
  - `.github/workflows/release.yml` 支持 `plotting-v*-tokenworks` 和 `workflow_dispatch` 的 `target=plotting`；
  - 更新目录由发布工作流生成，不要求在仓库内提交 `subplugins.catalog.json`。

因此 A4/A5 **不需要新增安装 RPC**，只需要保证 plotting 目录条目发布正确，并保持现有概览入口。

### 期望的接口签名或配置形式

安装调用维持现有签名：

```js
// 前端调用，参数为插件稳定 id
const started = await call("plugins_install", { id: "plotting" });
// 可能返回：
// { status: "installing", requestId, package: "@ibm-lab/plotting", version: "0.1.0", sources: ["ustc", "github"] }
// { status: "already-installed", installed: true, enabled: true, restartRequired: false }
// { status: "enabled", installed: true, enabled: true, restartRequired: true }

const status = await call("plugins_install_status", { requestId: started.requestId });
// { status: "done", source: "ustc", application: "restart-required", restartRequired: true, result }
// { status: "failed", error: "..." }
```

安装目录条目需要是：

```json
{
  "schema": 1,
  "plugins": {
    "plotting": {
      "package": "@ibm-lab/plotting",
      "version": "0.1.0",
      "sources": [
        {
          "id": "ustc",
          "url": "https://git.ustc.edu.cn/api/v4/projects/10060/packages/generic/ibm-lab-tokenworks-plugins/plotting-v0.1.0-tokenworks/ibm-lab-plotting-0.1.0.tgz"
        },
        {
          "id": "github",
          "url": "https://github.com/cyx1874cyx/ibm-lab-tokenworks-plugins/releases/download/plotting-v0.1.0-tokenworks/ibm-lab-plotting-0.1.0.tgz"
        }
      ],
      "mother": {
        "min": "0.10.0-preview.1",
        "max": "0.10.999"
      }
    }
  }
}
```

`mother` 可省略；省略时按兼容处理。若保留，必须与 `package.json` 的 `peerDependencies.dsh-lab-agent` 一致。

### 验收方式

1. 在未安装 plotting 的干净 profile 中打开课题概览，能看到“科研绘图”卡片，状态为“未安装”。
2. 点击“添加”后，`plugins_install` 返回 `installing`，随后 `plugins_install_status` 返回 `done`。
3. 重启后 `plugins_list().plugins` 中 plotting 满足：
   ```js
   { id: "plotting", installed: true, enabled: true }
   ```
4. 将下载源全部置为不可达时，安装返回 `failed` 并展示原因，不能停留在“添加中”。
5. 插件版本高于母包兼容范围时，安装被拒绝并提示先更新母插件。

### 缺失时的影响

- 目录缺少 plotting：点击“添加”报“子插件尚未配置安装目录”，用户只能手工安装。
- 兼容范围写错：用户可能在不适用的母包上安装并加载失败。
- 概览入口缺失：用户无法发现“科研绘图”，但已安装用户仍可通过左侧研究工具进入。

---

## 2. Cordis 挂载点/注册方式

### 当前实现现状

`ibm-lab-plotting/cordis.patch.yml` 现在只挂一个空插件：

```yaml
- insert:
    - id: lab-plotting
      name: '@ibm-lab/plotting'
```

`ibm-lab-plotting/lib/index.js` 的 `apply()` 也是空实现。实际实现已经存在但未挂载：

- `lib/plot-records.js`：`LabPlotRecordsService`，服务名 `labPlotRecords`，`static inject = ["storageDomain", "ibmCore"]`。
- `lib/plotting-tool.js`：`registerPlotEditorTools(ctx)`，注册 `lab_plot_editor_state`、`lab_plot_editor_apply`、`lab_plot_origin_refine`；当前没有 `apply`/`inject` 导出。
- `lib/origin-mcp.js`：`name = "lab-origin-mcp"`、`inject = ["tools", "ibmRuntime"]`、`apply(ctx)`，内部调用 `ctx.ibmRuntime.mcpConfig("origin", { toolProfile: "full" })`。
- 母包侧仍有旧绑定：
  - `dsh-lab-agent/lib/analysis.js` 注入 `labPlotRecords`；
  - `dsh-lab-agent/lib/remote.js` 的 `plot_*` RPC 通过 `require('labPlotRecords')` 访问；
  - `dsh-lab-agent/presets/lab-research/preset.patch.yml` 仍挂 `dsh-lab-agent/origin-mcp`。

所以 A4/A5 不能只删除母包旧绑定；必须先挂载新包，并保证 `labPlotRecords` 服务名不变。

### 期望的接口签名或配置形式

最小 `cordis.patch.yml`：

```yaml
- insert:
    - id: lab-plotting
      name: '@ibm-lab/plotting/plot-records'
      inject: [storageDomain, ibmCore]

    - id: lab-plotting-tools
      name: '@ibm-lab/plotting/tools'
      inject: [tools, labPlotRecords]

    - id: lab-origin-mcp
      name: '@ibm-lab/plotting/origin-mcp'
      inject: [tools, ibmRuntime]
```

其中 `@ibm-lab/plotting/tools` 现在指向 `lib/plotting-tool.js`，最小改动是在该文件补充 Cordis 导出：

```js
export const name = "lab-plotting-tools";
export const inject = ["tools", "labPlotRecords"];

export function apply(ctx) {
  registerPlotEditorTools(ctx);
}
```

保留现有命名导出 `registerPlotEditorTools`，避免破坏已有测试和潜在调用方。

Origin MCP 的预设层绑定需要从母包迁到新包，或明确关闭旧行：

```yaml
# dsh-lab-agent/presets/lab-research/preset.patch.yml
- id: lab-origin-mcp
  name: '@ibm-lab/plotting/origin-mcp'
  disabled: !!js "!process.env['IBM_LAB_AGENT_BUNDLED_PYTHON']"
  inject: [tools, ibmRuntime]
```

服务名必须保持 `labPlotRecords`。如果改成其他名字，`dsh-lab-agent/lib/analysis.js`、`remote.js` 的 `plot_*` RPC、`artifact-download.js` 和 `research-read.js` 都会断链。

客户端不需要额外 Cordis 行：`package.json` 的 `dsh.client` 会让宿主加载 `./client`，入口自行注册工作台模块和课题面板。

### 验收方式

1. 重启后 `ctx.get("labPlotRecords")` 非空，`LabPlotRecordsService.init()` 正常打开 `lab_plot_records` 域。
2. `ctx.tools` 中存在三个工具名：
   - `lab_plot_editor_state`
   - `lab_plot_editor_apply`
   - `lab_plot_origin_refine`
3. 桌面环境中 `origin` MCP 的工具列表可见，且 `origin-mcp` 不再由母包重复挂载。
4. 前端调用 `plot_records_list`、`plot_workspace_render` 等 RPC 成功，说明 `remote.js` 仍能拿到同名服务。
5. 停用 plotting 后，服务、工具、Origin MCP 和客户端面板一并移除，不残留重复注册。
6. 迁移期同时挂旧母包和新包时，必须用配置开关只保留一套，避免同名服务冲突。

### 缺失时的影响

- 只挂空 `lab-plotting`：面板能打开，但请求报“科研绘图服务尚未就绪”，所有绘图记录和 RPC 不可用。
- 挂载服务但漏掉工具：面板可用，但 Agent 无法读写绘图条目。
- 漏掉 Origin MCP：面板和记录可用，但实际绘图/预览/导出失败。
- 新旧服务同时挂载：Cordis 同名服务冲突或工具重复，可能出现随机路由到旧实现。

---

## 3. 课题概览侧栏

### 当前实现现状

当前有两个相关区域：

- **左侧“研究工具”导航**：`dsh-lab-agent/client/src/workbench.js` 的 `navModules` 由 `allModules` 和 `plugins_list` 的 `installed` 状态计算，`registerWorkbenchModule` 注册的 plotting 模块会出现在导航中。
- **课题概览页**：`dsh-lab-agent/client/src/project-overview.js` 的 `OVERVIEW_TOOLS` 是硬编码数组，plotting 已写入；右侧 `ib-overview-org` 是静态“课题如何组织”说明栏，没有插件插槽。

当前 plotting 的导航和安装卡片能工作，但元数据存在三处：`PLUGINS`、`OVERVIEW_TOOLS`、`registerWorkbenchModule`。A4/A5 如果改标题/描述，三处容易漂移。

### 期望的接口签名或配置形式

最小 A4/A5 不新增侧栏插槽，继续使用现有导航；只需要保证 `registerWorkbenchModule` 的导航元数据正确：

```js
registerWorkbenchModule({
  id: "plotting",
  pluginId: "plotting",
  label: "科研绘图",
  icon: "chart",
  caption: "科研数据可视化、Origin 绘图与产物归档",
  order: 50,
  override: true,
  render: PlottingWorkbenchSeat
});
```

如果 A5 希望概览卡片也由插件自描述，建议增加一个可选字段，而不是再维护一份硬编码：

```js
registerWorkbenchModule({
  id: "plotting",
  pluginId: "plotting",
  label: "科研绘图",
  icon: "chart",
  order: 50,
  overview: {
    installId: "plotting",
    title: "科研绘图",
    desc: "Origin 图稿生成与编辑",
    icon: "chart"
  },
  render: PlottingWorkbenchSeat
});
```

宿主侧最小合并方式：

```js
const overviewTools = mergeOverviewTools(OVERVIEW_TOOLS, listWorkbenchModules());
// mergeOverviewTools 按 overview.installId ?? id 去重；
// 插件元数据覆盖硬编码的 title/desc/icon，但 installId 仍映射 plugins_list。
h(ProjectOverview, { ..., tools: overviewTools });
```

如果 A4/A5 暂不实现 `overview` 字段，则必须保留 `OVERVIEW_TOOLS` 中的 plotting 项，并在修改文案时同步 `PLUGINS` 和客户端注册。

### 验收方式

1. 未安装时，概览卡片显示“科研绘图 / 未安装”，点击可安装。
2. 安装并重启后，左侧“研究工具”出现“科研绘图”，顺序为 `order: 50`。
3. 点击左侧“科研绘图”后进入唯一一个绘图工作区，不出现重复导航项。
4. 停用 plotting 后，概览卡片和左侧导航同时消失或显示未启用，不留下可点击的死入口。
5. 修改插件 label/caption 后，导航和页头同步更新；若实现 `overview` 字段，概览卡片也同步更新。

### 缺失时的影响

- 只有 `PLUGINS` 没有 `OVERVIEW_TOOLS`：可安装但概览页不可发现。
- 只有概览卡片没有 `registerWorkbenchModule`：安装后左侧没有入口，只能通过内部状态进入。
- 元数据三处漂移：用户看到的标题/描述与实际插件不一致，验收截图和文档失真。

---

## 4. 面板交接

### 当前实现现状

`ibm-lab-plotting/client/src/entry.js` 采用“双注册”：

```js
export function apply(ctx) {
  ctx.effect(() => injectStyle("ib-plotting-plugin-styles", plottingCss), "plotting.css");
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
    caption: "科研数据可视化、Origin 绘图与产物归档",
    order: 50,
    override: true,
    render: PlottingWorkbenchSeat
  }), "plotting.workbench");
}
```

其中 `PlottingWorkbenchSeat` 返回 `null`。实际页面由 `dsh-lab-agent/client/src/components-project.js` 的 `projectPanelFor('plotting')` 渲染，并传入：

```js
{
  projectId,
  call,
  taskKind: "plot",
  headerTarget: plottingHeaderTarget,
  onOpenConversation,
  onRefineConversation
}
```

工作台侧 `dsh-lab-agent/client/src/workbench.js` 仍把 `plotting` 放进 `Project` 的 `contentOnly` 列表，并通过 `pluginProps` 提供 `project/call/ctx/activeSessionId/headerTarget`。因此当前实际页面只有一份，`registerWorkbenchModule.render` 只是导航占位。

### 期望的接口签名或配置形式

A4/A5 最小方案是**保留当前 Project 页签交接**，不要同时把完整 `PlottingPanel` 放进工作台模块：

```js
registerProjectPanel({
  id: "plotting",
  pluginId: "plotting",
  label: "科研绘图",
  render: PlottingPanel
});

registerWorkbenchModule({
  id: "plotting",
  pluginId: "plotting",
  label: "科研绘图",
  icon: "chart",
  order: 50,
  override: true,
  render: () => null
});
```

宿主必须保留：

- `Project` 的 plotting 页签与 `contentOnly` 分支；
- `projectPanelFor('plotting')?.render ?? ...` 的回落不应继续使用 `CharacterizationPanel`，应改为明确的“绘图插件尚未就绪”错误；
- `plottingHeaderTarget`、`onOpenConversation`、`onRefineConversation` 三个交接点。

preview.6 清理母包旧页面后，如果要改成工作台整页接管，再切换为：

```js
registerWorkbenchModule({
  id: "plotting",
  pluginId: "plotting",
  label: "科研绘图",
  icon: "chart",
  order: 50,
  override: true,
  render: PlottingPanel // 接收 pluginProps: { project, call, ctx, activeSessionId, headerTarget }
});
```

同时必须从 `Project` 的 `contentOnly`、`projectTab` 和页签列表中移除 plotting；否则会出现两个完整面板。

### 验收方式

1. 安装并启用后，打开“科研绘图”只出现一个 `PlottingPanel`，DOM 中没有第二个绘图工作区。
2. `projectId` 与当前课题一致；切换课题后面板重新绑定，不串数据。
3. 页头按钮能打开绘图条目对话，`onRefineConversation` 能带上 `{ kind: "plot", recordId }`。
4. 从绘图页切换到文献/核磁再切回，已加载的草稿、选中条目和页签状态不丢失。
5. 停用 plotting 后，页签、导航和面板一起消失；不会回落到核磁面板。
6. 若采用整页接管方案，`Project` 不再渲染绘图页签，且工作台只渲染一个完整面板。

### 缺失时的影响

- 只注册 `Project` 面板、不保留 `Project` 的 plotting 分支：页面空白或回落到错误面板。
- 同时注册完整工作台面板和 `Project` 面板：出现两个绘图页、两套状态，操作可能落到不同实例。
- 漏传 `projectId`/`call`/`headerTarget`：面板无法加载记录、无法打开对话或页头按钮失效。
- 停用插件后仍保留页签：用户会看到空面板或旧数据。

---

## A4/A5 最小交付顺序

1. 在 `ibm-lab-plotting/cordis.patch.yml` 挂载 `plot-records`、`tools`、`origin-mcp`。
2. 在 `lib/plotting-tool.js` 增加 `apply/inject` Cordis 导出，保持现有命名导出不变。
3. 将 `lab-research` 预设中的 `dsh-lab-agent/origin-mcp` 切换到新包，或配置开关关闭旧行。
4. 发布 plotting 更新目录，确认 `plugins_install` 能完成安装和重启。
5. 保留当前 `Project` + `registerProjectPanel` 面板交接，不提前做整页接管。
6. E5 在启动时调用 `startOriginDiagnostics({ workdir })`，把 `ready/degraded/blocked` 报告接入诊断与更新界面。
