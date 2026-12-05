# D9 母包 0.10.0-preview.1 能力核对

核对对象：本地母包 `H:\tokenUSTC\dsh-lab-agent`，`package.json` 版本 `0.10.0-preview.1`（HEAD `c7b70c7`，工作区有其它子插件未提交改动）。插件侧 peer 声明现已放宽为 `dsh-lab-agent >=0.10.0-preview.1 <0.11.0`。

结论先行：**preview.1 的公开源码接口已覆盖本插件当前实际使用的全部装配点，peer 下限已按此核对结果放宽到 preview.1。** 本机没有运行中的 DSH 宿主可做实际挂载，以下结论是源码级核对；preview.1 的运行时装配仍需按第 5 节补一次实机验证。

## 1. 插件实际依赖

| 依赖 | 使用位置 | 用途 |
| --- | --- | --- |
| `dsh-lab-agent/client-sdk` | `client/src/entry.js`、`components-nmr.js`、`progress/nmr-progress.js`、`onboarding/*`、`journal/*` | `h`、`injectStyle`、`registerProjectPanel`、`SpinSvg`、`ReadingNoteSvg`、`EntryConversationButton`、`ReadingContextMenu`、`KetcherEditorModal`、`ketcherRenderSmiles`、`fileToBase64`、`nativeArtifact` |
| `dsh-lab-agent/project-context` | `lib/register-tools.js:10` | `resolveToolProjectId` |
| `dsh-lab-agent/json-boundary` | `lib/register-tools.js:11` | `cleanJson` |
| `dsh-lab-agent/paths` | `lib/mnova-runtime.js:15`、`lib/preflight.js:12` | `venvPython` |
| `@deepseek-ai/cordis` | `lib/*.js` | `Service`、`ctx.plugin` |
| `@deepseek-ai/dsh-storage-domain` | `lib/store.js` | 存储域 |
| `@deepseek-ai/dsh-tools` | `lib/register-tools.js:8` | `defineTool` |
| `@deepseek-ai/dsh-typert-protocol` | `lib/tasks.js:18` | `RemoteError` |

## 2. preview.1 逐项核对

| 能力 | preview.1 证据 | 状态 |
| --- | --- | --- |
| `client-sdk` 全部具名导出 | `client/src/sdk.js:8-57` 导出 `h`、`injectStyle`、`registerProjectPanel`、`projectPanelFor`、`SpinSvg`、`ReadingNoteSvg`、`EntryConversationButton`、`ReadingContextMenu`、`KetcherEditorModal`、`ketcherRenderSmiles`、`fileToBase64`、`nativeArtifact` | 通过 |
| `registerProjectPanel` / `projectPanelFor` | `client/src/panel-registry.js:23`、`:40`；`client/src/components-project.js:112` | 通过 |
| 课题页 render props | `client/src/components-project.js:112` 传入 `projectId`、`call`、`taskKind`、`nmrRows`、`onOpenConversation`、`onSubmitTask` | 通过 |
| `onSubmitTask(prompt, { taskId, attempt })` | `components-project.js` 的 `onSubmitTask` → `startTaskChat(prompt,true,undefined,identity)`；`client/src/apply.js:209` 用 `characterizationIdentity` 绑定会话；`client/src/project-task-session.js:12` 映射为 `{kind:'nmr',taskId}` | 通过 |
| `onOpenConversation(sessionId)` | `components-project.js:86` 的 `openEntryConversation` 使用 `openSessionId + entryOpenOnly`，不新建条目会话 | 通过（open-only；不支持携带 prompt） |
| `nmrRows` | `components-project.js:112` 传入 `characterization.nmr` | 通过（插件当前主要走 `characterization_list`） |
| `featureSnapshot.analysis` | `src/contracts/features.js` 要求 `ibmAnalysis`、`labNmr`、`labCharacterization`；插件 `lib/index.js` 同时注册这三个服务 | 通过 |
| `labNmrTasks` 优先级 | `lib/remote.js:397-405` 先查 `labNmrTasks`、`labPlotTasks`，再回落 `labCharacterization` | 通过 |
| 旧公开导出 | `dsh-lab-agent/package.json` 仍有 `./nmr`、`./characterization`、`./characterization-domain`、`./characterization-schema`、`./characterization-tool`、`./analysis`、`./analysis-remote`、`./ketcher-assets` | 通过（`test/contracts.test.mjs` 在 preview.1 上 7/7） |
| `dsh.bundle.patch` / profile bundle 装配 | 插件 `package.json` 声明 `dsh.bundle.patch: ["./cordis.patch.yml"]`；宿主 `dsh-plugin-manager`（安装的 DSH 0.5.8-rc.1 / plugin-manager 0.2.0-rc.2）支持 `dsh.bundle.patch`、`installBundle`、`setBundleEnabled` | 通过（宿主侧能力，不在母包源码内） |
| 子插件目录包含 `nmr` | `lib/plugin-settings.js:18` 的 `PLUGINS` 已有 `{ id: "nmr", package: "@ibm-lab/nmr" }` | 通过 |
| client 注入 | `package.json` 的 `dsh.client.inject` 需要 `@deepseek-ai/dsh-api-remotes`、`dsh-client-ui-workspace`、`dsh-client-ui-layout`；这些由 DSH 宿主提供 | 需宿主验证 |

## 3. 缺口 / 风险清单

### 3.1 peer 下限已放宽到 preview.1

- `ibm-lab-nmr/package.json`：`dsh-lab-agent >=0.10.0-preview.1 <0.11.0`
- `lib/contracts.js` 的 `MOTHER_PEER_RANGE` 与 `test/contracts.test.mjs` 同步为新范围；测试还校验 `package.json` 与常量一致。
- 依据：第 2 节列出的公开接口在 preview.1 源码中均存在。运行时挂载仍按第 5 节验证；若实际装配发现缺失，再回退 peer 或升级宿主。

### 3.2 工作台 `pluginProps` 不含会话回调

- `client/src/workbench.js:530-536` 的 `pluginProps` 只有 `call/project/ctx/activeSessionId/headerTarget/conversation/openChat`，没有 `onSubmitTask` / `onOpenConversation`。
- 当前核磁面板注册为 **project panel**，由 `components-project.js` 渲染并带上回调，所以不受影响。
- 如果后续把核磁注册成 `registerWorkbenchModule` 并在 `pluginProps` 路径渲染，追问和启动会拿不到回调。最低能力清单要求：要么继续使用 project panel，要么宿主补齐这两个 prop。

### 3.3 `dsh-typert-protocol` 的 `RemoteError`

- `lib/tasks.js:18` 导入 `RemoteError`；只有 `complete` 的 Markdown 报告分支使用。
- 旧 peer `*` 在部分安装中会落到 `@deepseek-ai/dsh-typert-protocol@0.0.1-rc.5`，该版本不导出 `RemoteError`，导入 `lib/tasks.js` 会失败：
  `does not provide an export named 'RemoteError'`。
- peer 现已钉到 `>=0.1.5-rc.1 <0.3.0`，覆盖实测可用的宿主版本 `0.1.5-rc.1` 与 `0.2.0-rc.2`，并排除 rc.5。
- 该 peer 不裸装任何包：如果宿主没有提供 protocol，npm 只会给出 peer warning；真正运行时仍以宿主注入的版本为准。

### 3.4 D6 open-only 追问无法携带 prompt

- preview.1 `onOpenConversation` 只能打开已有会话；`components-project.js:86` 没有 prompt 参数。
- 插件按 A5 约定在 open 模式下复制问题到剪贴板，不自动发送。这不是 preview.1 的装配缺失，而是已记录的 A5 能力缺口。

### 3.5 D4 只读探测不能发现 Mnova GUI 卡死

- 本次真实样本复测中 `mnova_status` 返回可执行文件、版本和桥接文件均正常，但 `mnova_prepare_structure_1d` 启动的 `MestReNova.exe` 进入 `Not Responding` 并超时。
- `lib/mnova-status.js`/`lib/mnova-probe.js` 深度探测只调用 `mnova_status`，不会真正执行处理；因此 D4 会把该环境标为 `ready`。这是探测边界，不是 preview.1 接口问题。

## 4. 最低可装配版本 / 最低能力清单

源码级最低版本：**0.10.0-preview.1**（peer 已同步放宽）。最低能力清单：

1. `dsh-lab-agent` 公开导出：`client-sdk`、`project-context`、`json-boundary`、`paths`，以及旧 `characterization*` / `analysis*` / `nmr` 导出。
2. `client-sdk` 导出：`h`、`injectStyle`、`registerProjectPanel`、`projectPanelFor`、`SpinSvg`、`ReadingNoteSvg`、`EntryConversationButton`、`ReadingContextMenu`、`KetcherEditorModal`、`ketcherRenderSmiles`、`fileToBase64`、`nativeArtifact`。
3. 课题页面板 render props：`projectId`、`call`、`nmrRows`、`onOpenConversation`、`onSubmitTask`；`onSubmitTask` 必须把 `{taskId, attempt}` 作为 characterization identity 传入 `onStartChat`。
4. `featureSnapshot.analysis` 所需 `ibmAnalysis`、`labNmr`、`labCharacterization` 三个服务名可同时存在（本插件已注册兼容壳）。
5. `lib/remote.js` 的 `taskService` 优先 `labNmrTasks`，`characterization_*` 路由可回溯到本插件。
6. 宿主提供 `@deepseek-ai/cordis`、`dsh-storage-domain`、`dsh-tools`、`dsh-typert-protocol >=0.1.5-rc.1 <0.3.0`，且 protocol 导出 `RemoteError`。
7. 宿主 `pluginManager` 支持 `dsh.bundle.patch` / `profile.bundles`，并能安装 `@ibm-lab/nmr` 包。
8. DSH 客户端提供 `dsh-api-remotes`、`dsh-client-ui-workspace`、`dsh-client-ui-layout` 注入。

## 5. 无法仅从源码判定的项与验证方法

| 项 | 验证方法 |
| --- | --- |
| preview.1 实际挂载 | 在 preview.1 宿主安装本包 tgz，启用 `nmr`，打开课题页「核磁解析」，确认插件面板替代母包旧面板 |
| peer 校验 | 查看安装日志 / `pluginManager.listBundles()`；preview.1 应满足 `>=0.10.0-preview.1 <0.11.0`，protocol 应解析到 `0.1.5-rc.1` / `0.2.0-rc.2` 而非 rc.5 |
| `pluginManager` 的 bundle patch | 在宿主执行 `listBundles`，确认 `@ibm-lab/nmr` 的 `installed/enabled`；检查 profile `dsh.profile.bundles` 已加入该包 |
| client 注入 | 打开 DevTools，确认 `window.__ModuleLoader__` 已加载 nmr client bundle，`registerProjectPanel("characterization")` 后旧面板被替换 |
| `onSubmitTask` 身份链路 | 条目绑定会话后点击追问，确认宿主调用 `characterization_bind_session` 且 `attempt` 匹配；会话不新建 |
| `onOpenConversation` | 无 `onSubmitTask` 时确认只打开绑定会话并把问题复制到剪贴板，不新建会话 |
| `RemoteError` | 在宿主 `node_modules/@deepseek-ai/dsh-typert-protocol` 执行 `import { RemoteError }`；或在宿主启动日志确认没有该导出错误 |
| D4 卡死边界 | 在 `mnova_status` 通过后执行一次真实 `mnova_prepare_structure_1d`，确认 D4 仍标 `ready` 而实际处理超时；需要新增“运行探针”才能覆盖 |

本机没有发现运行中的 DSH/Electron 宿主，因此以上实机项未执行；真实样本复测也只完成了不依赖 Mnova 进程的服务链路。protocol peer 已排除 rc.5，宿主仍需实际提供 `0.1.5-rc.1` 或 `0.2.0-rc.2`。
