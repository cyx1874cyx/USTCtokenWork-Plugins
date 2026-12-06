# D10 UI 实机验收清单

> 状态：待执行。本文只定义 A4/A5 授权后的验收单，不代表已经安装 r3、已经装配宿主或已经跑通 UI。
>
> 目标包：`@ibm-lab/nmr@0.1.0`（`nmr-0.1.0-preview.4-r3.tgz`）
> r3 源码基线：`88bc91d`（含 PR #47、#48）；当前 `main` 见 D11 第 14 节
> 目标宿主：`dsh-lab-agent >=0.10.0-preview.1 <0.11.0`

## 1. 执行基线

### 1.1 安装来源硬规矩（A4/A5 前置第一条）

本轮验收只允许以下两种包来源；其他来源一律视为污染，不进入验收：

| 允许来源 | 可直接执行的要求 |
| --- | --- |
| 发布 tgz | `H:\tokenUSTC-release\nmr-0.1.0-preview.4-r3.tgz`；大小 264,043 字节；SHA-256 `f8676c7fb09c47ead3a5cff848f1d4c051f555112fe44f0c0c73a6fd1f1b9b27` |
| 干净 worktree | 从 `88bc91d69142edf7724a4d0c43d260fbe008d95b` 新建 detached worktree；初始 `git status --porcelain` 必须为空。按下方命令物化 `vendor/mnova-mcp`、还原 lock 的 `fetchedAt`、确认物化文件数为 19（含 `.gitignore`），再 `npm pack`；tgz 内实际为 18 个（`.gitignore` 被 npm pack 排除），记录 tgz SHA-256 |

干净 worktree 打包命令（PowerShell，按顺序执行；不要在 `H:\tokenUSTC` 内执行）：

```powershell
git worktree add --detach H:\tokenUSTC-nmr-r3-clean 88bc91d69142edf7724a4d0c43d260fbe008d95b
Set-Location H:\tokenUSTC-nmr-r3-clean\ibm-lab-nmr
git status --porcelain   # 必须为空
npm.cmd ci --legacy-peer-deps
npm.cmd run vendor:mnova
git restore --source=HEAD -- vendor/mnova-mcp.lock.json
git status --porcelain   # 必须为空（vendor/ 被 gitignore）
(Get-ChildItem -Recurse vendor/mnova-mcp -File).Count   # 必须为 19（含 .gitignore；tgz 内为 18）
npm.cmd pack
Get-FileHash *.tgz -Algorithm SHA256
```

禁止项：

- 禁止 `npm link`、junction、symlink 指向 `H:\tokenUSTC\ibm-lab-nmr` 或其他主工作区的未跟踪副本。
- 禁止 `package.json` 使用 `file:../ibm-lab-nmr`、`file:H:\tokenUSTC\...` 这类工作区依赖；`file:` 只允许指向已经生成并记录哈希的 tgz。
- 禁止在 `H:\tokenUSTC` 主工作区直接 `npm pack` / `npm install` 做本验收冒烟。
- 禁止使用未核对 commit 的 worktree 或本地旧 `main`（`d688407`，仍是 preview.3）作为包源。

安装后自检（必须记录输出；任一不符即卸载重装并记 BLOCKED）：

```powershell
node -p "require('./node_modules/@ibm-lab/nmr/package.json').version"
node -p "require('./node_modules/@ibm-lab/nmr/package.json').peerDependencies['dsh-lab-agent']"
(Get-Item .\node_modules\@ibm-lab\nmr).LinkType
Resolve-Path .\node_modules\@ibm-lab\nmr
```

| 自检项 | 通过值 |
| --- | --- |
| 已安装版本 | 精确为 `0.1.0` |
| 母包 peer | 精确为 `>=0.10.0-preview.1 <0.11.0`，不是 preview.3 |
| 链接类型 | `LinkType` 为空；出现 `Junction` / `SymbolicLink` 即视为指向工作区，FAIL |
| 安装路径 | `Resolve-Path` 落在本次冒烟目录，不能是 `H:\tokenUSTC\...` |
| 锁文件来源 | `package-lock.json` 的 `node_modules/@ibm-lab/nmr.resolved` 必须是 r3 tgz 或本次干净 worktree 生成的 tgz |
| 载荷 | `node_modules/@ibm-lab/nmr/vendor/mnova-mcp/src/mnova_mcp/runner.py` 存在（r3 物化文件共 18 个） |

背景：2026-12-06 Origin 误读了 `H:\tokenUSTC` 中**未跟踪**的 `ibm-lab-nmr/`（该副本 HEAD 在 `feat/reagents-c4-c7-onboarding`，peer 仍为 preview.3）；`origin/main` 与 r3 均为 `>=0.10.0-preview.1 <0.11.0`。该未跟踪目录保留不动，等待用户处置；验收不得读取。

执行前先填写下表；未记录环境的“通过”不算通过。

| 项 | 值 |
| --- | --- |
| 执行日期 / 执行人 | 待填 |
| 操作系统 | 待填（UI 与 Mnova 项要求 Windows 桌面） |
| DSH / Electron 宿主版本 | 待填 |
| `@ibm-lab/nmr` 安装方式与版本 | 待填（本次验收目标为 r3，`0.1.0`） |
| 母包 `dsh-lab-agent` 版本 | 待填（必须满足 `>=0.10.0-preview.1 <0.11.0`） |
| `@deepseek-ai/dsh-typert-protocol` 实际版本 | 待填（应在 `>=0.1.5-rc.1 <0.3.0`，且导出 `RemoteError`） |
| Mnova 版本 / 路径 | 待填（参考环境 `15.0.0.34764`） |
| Python / venv / `mnova-mcp` 版本 | 待填（参考 Python 3.11.x、`mnova-mcp 0.3.1`） |
| 验收课题 ID | 待填 |
| 桌面 / 无 Mnova 对照环境 | 待填 |

待验包基线（只读记录，不在本清单中重新构建）：

| 产物 | 值 |
| --- | --- |
| r3 tgz | `H:\tokenUSTC-release\nmr-0.1.0-preview.4-r3.tgz` |
| 大小 | 264,043 字节 |
| SHA-256 | `f8676c7fb09c47ead3a5cff848f1d4c051f555112fe44f0c0c73a6fd1f1b9b27` |
| 内容文件数 | 117 |
| 源码基线 | `88bc91d69142edf7724a4d0c43d260fbe008d95b` |

真实样本基线：

| 项目 | 值 |
| --- | --- |
| FID 目录 | `...\聚合物研究_迁移验证\nmr-inputs\nmr-2221f960-39a9-4bd0-8de5-88f48bac76a5-d8e36f9207da\DEGMA-CDCL3-20260803-HNMR.fid` |
| `fid` 文件 SHA-256 | `67dc51e53f822dd8cc5a5f54e46bf2c12073f2f871e5a92428e7103a7ad26003` |
| 真实 `.mnova` | `H:\107-iBM-Agent\DEGMA.mnova`，237,990 B |
| `.mnova` SHA-256 | `f841af4181c8f992400e2d289c7fde8bfab8036a610c12a979f5ef0913b2de61` |
| 结构 MOL | `uploads\mvj9nrcz-a129b14f-2-(2-hydroxyethoxy)ethyl_methacrylate.mol` |
| 结构 SHA-256 | `9b5ee1866223ce8001d51b6cc19af3ce83f1750eef9b1f7424525a4379d64b1f` |
| 参考 `assigned.mnova` | 663,683 B，SHA-256 `b0ec18f795f265987dab791d9aa6face9790b2c31c1d2457200a0ff872b89125` |
| 参考报告 `.docx` | 60,277 B，SHA-256 `78b4d456fed74147151bbd0af2f9439d67f8d2daa03f7eb58b2d6e3ac8ae60e6` |

真实 `analysis.json` 预期：7 个 multiplet、14.001 H、`400.0892201 MHz`、`cdcl3`。

真实 1H 期刊文本预期：

```text
¹H NMR (400 MHz, CDCl₃) δ 6.11 (dd, J = 0.9, 1.6 Hz, 1H), 5.56 (p, J = 1.6, 1.6 Hz, 1H), 4.30 (m, 2H), 3.71 (m, 4H), 3.59 (dd, J = 3.9, 5.3 Hz, 2H), 2.22 (s, 1H), 1.93 (dd, J = 1.0, 1.6 Hz, 3H).
```

## 2. 判定、标记与证据规则

### 2.1 判定

- **PASS**：全部“期望”成立，且至少有一项可复核证据。
- **FAIL**：任一“期望”不成立，或出现空白页、重复面板、错误状态被标成功、数据被静默覆盖等回归。
- **BLOCKED**：前置环境不满足（缺 Mnova、Mnova GUI 卡死、未获 A4/A5 授权、没有真实 13C 样本等）。BLOCKED 不能记作 PASS，也不能直接记作代码 FAIL。
- **可选**：不影响本轮放行，但需记录。

### 2.2 标记

- `[用户]`：需要用户本人观察、拖拽文件或在桌面 UI 中操作，不能仅靠接口断言。
- `[桌面/Mnova]`：依赖可正常启动的 Windows 桌面与 Mnova GUI；无头环境无法完成。
- `[A4/A5]`：依赖宿主 profile 组合、插件安装/启停或宿主回调，当前代码仓库内不能单独验证。
- `[阻塞]`：已知环境阻塞，执行时按第 3 节处理，不把环境问题误判为代码缺陷。
- `[夹具]`：使用测试任务/测试峰表验证格式化与状态，不代表真实采集数据。

### 2.3 证据

每个条目至少保留一种证据：

- UI：截图或录屏，必须能看到条目编号中的界面元素、按钮状态或提示文案。
- DOM：DevTools 中 `[data-*]` 属性、按钮 `disabled`、弹窗 `aria-label`。
- 接口：请求 URL、HTTP 状态、响应 JSON 的关键字段。
- 文件：路径、大小、SHA-256；进程：取消前后 `python.exe` / `MestReNova.exe` 列表。
- 日志：宿主启动日志、插件控制台错误、`job.request.json` / stderr。

证据放在仓库外的验收目录（例如 `H:\tokenUSTC-nmr-acceptance-artifacts\<日期>\<条目号>\`），不要提交真实样本或截图到仓库。

## 3. 执行前必读的已知边界

1. **当前固定载荷预计只能到 `partial`。** `mnova-mcp@0.3.1` 的 `bridge.qs` 不含 `IBM_SYNTHETIC_FID_BRIDGE_V1`，因此 `ready` 需要上游桥接或隔离测试环境的带标记副本；当前载荷下 `partial` 是预期结果，不应当作失败。`ready` 条目按 B-01 单独判定。
2. **真实 Mnova GUI 在本机曾卡死。** D8 复测中 `mnova_prepare_structure_1d` 启动 `MestReNova.exe` 后进入 `Not Responding`，90 秒与 300 秒均超时，只留下 `job.request.json`。这是环境阻塞；D-01/D-02/J-01 在能正常启动 Mnova 的桌面上才算可执行。
3. **FID 目录不能通过文件选择器选择。** 输入区文件选择器只接受 `.zip`、`.mnova`、`.jdx`、`.dx`、`.jcamp`；FID 目录必须拖入（前端用 JSZip 打包）或先压成 ZIP。验收步骤按产品实际交互执行。
4. **`.mnova` 当前用于导入与打开。** 处理链路以 FID + 结构为主；如果 A4/A5 期望直接对 `.mnova` 重新处理/标峰，属于待确认的范围问题，不在本轮预设通过条件内。
5. **没有真实 13C 样本。** 13C 的期刊格式验收使用测试峰表夹具（`[夹具]`），只验证格式与“缺字段不推断”，不把它当作实测数据。
6. **工作台 `pluginProps` 不含会话回调。** 当前只验证课题页 project panel；open-only 回退在课题页无法完整复现，记为 A5 待对齐，不计入本轮失败。
7. **新手指引只做本机 localStorage。** 不验证跨设备/账号同步；隐私模式下会退回内存存储，刷新可能再次出现。
8. **D4 只读探测不能发现 Mnova GUI 卡死。** 状态条显示 `ready/partial` 不代表真实处理一定成功；D-01/D-04 必须单独执行。

## 4. 最小可执行闭环（建议先跑）

在完整验收前，先确认“不依赖真实 Mnova 处理”的可见能力：

1. A-01、A-02、A-03：包已装配、面板已接管、服务已注册。
2. B-02、B-03、B-04：`partial`、`degraded`、`unknown` 三种状态与降级。
3. C-03、C-04：真实 `.mnova` 导入、Ketcher/结构输入。
4. E-07：无峰表条目导出按钮禁用。
5. F-01：无绑定会话时追问入口禁用并给出原因。
6. G-04：过期 `jobId` 取消返回 400。
7. H-01、H-03、H-05：首次指引、跳过持久化、按课题隔离。

这组全部 PASS 后，再进入需要正常 Mnova 的 D/J 组。

## 5. A. 装配、入口与注册

### A-01 包已安装、启用且版本正确 `[A4/A5]`

- 前置：A4/A5 已授权；r3 已安装到宿主 profile；宿主已重启。
- 步骤：打开插件管理/设置页；查看已安装插件；在 DevTools 查看客户端模块加载。
- 期望：`@ibm-lab/nmr` 显示为已安装、已启用，版本 `0.1.0`；设置页“核磁解析”条目不报“尚未配置安装目录”；客户端 bundle 被加载。
- 判定依据：`pluginManager.listBundles()` 中 `@ibm-lab/nmr` 的 `installed=true`、`enabled=true`、版本 `0.1.0`；DevTools 中能看到 `@ibm-lab/nmr` 的模块注册；无模块加载错误。
- 备注：安装失败或 peer 解析失败时记录完整 npm/宿主日志，不要继续后续条目。

### A-02 `registerProjectPanel` 接管 `characterization`，停用/注册失败可区分 `[A4/A5]`

- 前置：A-01 通过；打开一个已有课题。
- 步骤：进入课题页，打开“核磁解析”；确认面板来自子插件；在设置中软停用“核磁解析”后刷新课题页；再重新启用；如条件允许，单独模拟一次客户端 bundle 注册失败（不实际改代码）。
- 期望：启用时只出现一个核磁面板，标题“核磁解析”；软停用后课题页不再显示“核磁解析”tab（`components-project.js:89,93` 的 `isPluginEnabled('nmr')` 过滤），不出现空白页；重新启用后子插件面板恢复。若 nmr 仍启用但客户端 bundle 未注册/加载失败，当前会回退母包旧 `CharacterizationPanel`（不是空白页）；A4/A5 若停用母包 `labCharacterization`，应按 D11 改为“未就绪”提示。
- 判定依据：启用时 DOM 有 `[data-ibm-nmr-mnova-status]`、`aria-label` 含“核磁解析”；软停用后 tab 消失且无该属性；客户端 bundle 中包含 `registerProjectPanel` 与 `id:"characterization"`、`pluginId:"nmr"`；注册失败时记录实际回退/not-ready 行为。
- 备注：`override:true` 在当前 host 由同 id 替换实现；若出现两个同名面板，直接 FAIL。

### A-03 `labNmrTasks` 优先路由与兼容服务 `[A4/A5]`

- 前置：A-01/A-02 通过。
- 步骤：打开核磁面板；触发一次条目列表刷新；检查宿主服务注册与启动日志。
- 期望：`labNmrTasks` 已注册并优先于旧 `labCharacterization` 处理核磁；`labNmrStore` 只打开一次 `lab_nmr` 域；`labCharacterization`、`ibmAnalysis`、`labNmr` 兼容壳存在，供旧 remote/featureSnapshot 使用。
- 判定依据：`characterization_list` 返回当前课题的 `kind:"nmr"` 任务；启动日志无 `lab_nmr` 重复 open/域冲突；`featureSnapshot.analysis` 所需 `ibmAnalysis`、`labNmr`、`labCharacterization` 均可解析。
- 备注：如果 remote 仍走旧服务，记录响应中的任务来源；不要把“列表有数据”当作路由通过，必须确认新服务优先。

### A-04 课题页面板 props 与会话按钮 open-only `[A4/A5]`

- 前置：存在一条无绑定会话的条目和一条已绑定会话的条目。
- 步骤：观察两条条目的 `EntryConversationButton`；分别点击；检查是否新建会话。
- 期望：无 `sessionId` 时按钮禁用并提示尚未绑定对话；有 `sessionId` 时只打开该会话，不新建条目会话；课题页面板能拿到 `onSubmitTask` / `onOpenConversation`。
- 判定依据：无会话按钮 `disabled=true` 且有说明；点击已绑定按钮后会话列表数量不增加，打开的是 `row.sessionId || row.conversationSessionId`；网络/日志中没有 `entryIdentity` 跳转或新建会话。
- 备注：工作台路径不在本条通过条件内，见 F-04。

## 6. B. Mnova 环境检测与三态

### B-01 `ready`：Mnova + Python + 合成桥全部可用 `[A4/A5] [桌面/Mnova] [用户] [阻塞]`

- 前置：Windows；Mnova 15 可启动；Python 可 import `mnova_mcp`；`bridge.qs` 含 `IBM_SYNTHETIC_FID_BRIDGE_V1`（当前 pinned 载荷不含，需上游版本或隔离测试副本）。
- 步骤：打开核磁面板；等待自动检测；点击“测试桥接”；再点击“重新检测”。
- 期望：状态条 `data-state="ready"`；横幅显示“Mnova 已就绪 · <版本>”；明细说明 Mnova 处理、标峰、打开 `.mnova` 可用；Mnova 动作未被禁用；没有 `synthetic-bridge-missing` 警告。
- 判定依据：`GET /api/lab-nmr-mnova-status` 返回 `level:"ready"`、`capabilities.openMnova=true`、`runMnova=true`、`simulationLabel=true`、`bridge.syntheticBridge=true`；DOM 状态条与按钮状态一致；截图。
- 备注：当前固定载荷下此项应记 BLOCKED，不应记 FAIL；只有使用带标记桥接重跑后才判 PASS。

### B-02 `partial`：Mnova 可用但合成桥受限（当前预期） `[A4/A5] [桌面/Mnova]`

- 前置：Windows；Mnova 可启动；Python 桥可用；`bridge.qs` 不含合成桥标记（当前 D8 环境）。
- 步骤：打开面板；等待自动检测；展开“定位与已知限制”；点击“测试桥接”。
- 期望：`data-state="partial"`；横幅含“模拟谱自动标峰受限”；明细说明已有数据可处理，模拟谱自动标峰/合成 FID 需修复桥接；问题列表至少包含 `synthetic-bridge-missing`，如深度检测不可用还包含 `probe-runtime-missing`；Mnova 处理/打开动作仍可用。
- 判定依据：接口返回 `level:"partial"`、`capabilities.openMnova=true`、`simulationLabel=false`、`bridge.syntheticBridge=false`；DOM 文案与 issue code 一致；“测试桥接”触发深度探测但不启动 Mnova 分析。
- 备注：这是当前 r3 的预期状态；若显示 `ready` 反而要检查桥接标记是否被伪造。

### B-03 `degraded`：缺 Mnova 或缺 Python 桥 `[A4/A5] [桌面/Mnova] [用户]`

- 前置：隔离环境或用户可控制的启动环境；让 `MNOVA_EXE` 指向不存在的文件，或让 Python 缺少 `mnova_mcp`（不要破坏现有安装）。
- 步骤：启动宿主；打开核磁面板；观察状态条；尝试“开始分析”、打开原始 `.mnova`、打开已有报告、打开模拟设置。
- 期望：`data-state="degraded"`；横幅为“未检测到 Mnova 或 Python 桥接，当前为只读/预览模式”；Mnova 动作（开始分析、打开原始/标峰 `.mnova`）禁用；已有条目、结构预览、报告预览、模拟设置仍可打开；指引中给出安装/配置路径。
- 判定依据：接口 `level:"degraded"`、`capabilities.openMnova=false`；按钮 `disabled=true` 且 title 说明原因；已有条目仍渲染；展开“定位与已知限制”能看到安装指引。
- 备注：禁用按钮被点击时不应触发后端进程；如点击仍启动 Mnova，FAIL。

### B-04 `unknown`：检测失败时 fail-open `[A4/A5]`

- 前置：使 `/api/lab-nmr-mnova-status` 返回错误/超时，或临时阻断该请求（不改代码、不改数据）。
- 步骤：打开面板；点击“重新检测”；尝试点击一个已有条目的“开始分析”。
- 期望：`data-state="unknown"`；横幅“无法检测本机 Mnova 状态”；不提前禁用已有操作；点击操作后由后端返回可读错误；页面不空白、不崩溃。
- 判定依据：接口失败/超时；DOM 状态为 unknown；按钮未因 `loading/unknown` 被禁用；错误提示可见。
- 备注：不要通过删除本地状态来伪造 unknown；记录实际失败方式。

### B-05 检测只读、缓存与深度检测边界 `[A4/A5] [桌面/Mnova]`

- 前置：B-02 环境；记录检测前 `MestReNova.exe` 进程。
- 步骤：点击“重新检测”；立即再次刷新；点击“测试桥接”；检查请求 URL 和进程列表。
- 期望：浅检测使用缓存（60 秒内不重复全量探测）；“重新检测”带 `force=1`；“测试桥接”带 `deep=1`；检测不会启动 `MestReNova.exe` 做分析。
- 判定依据：网络请求参数；检测前后进程列表无新增 `MestReNova.exe`；深度响应含 `probeRuntime`/`mnova_status` 结果或明确的兼容层提示。
- 备注：D4 只读探测无法发现 GUI 卡死，不能把 `partial` 当作真实处理能力通过。

## 7. C. 导入与真实输入

### C-01 真实 FID 目录拖入 `[用户] [A4/A5]`

- 前置：C-01 使用第 1 节真实 FID 目录；结构 MOL；课题工作区可写。
- 步骤：点击“+ 新建条目”；把 **FID 文件夹**拖到“核磁原始数据”区域（不要用文件选择器）；把 MOL 拖到“分子结构式”区域；确认选择状态后点击“新建条目”。
- 期望：输入区显示 `已选择 2 / 2 项（结构必选）`；导入进度出现“导入文件 → 解包并识别 FID/.mnova → 读取采集元数据”；条目创建为 `draft`；标题取 MOL 首行；采集日期为 `2026-08-03`；溶剂登记为 `cdcl3`（期刊格式化时输出 `CDCl₃`）。
- 判定依据：`characterization_list` 返回条目的 `inputPath`、`structurePath`、`attempt`、`status:"draft"`；登记日期/溶剂与 `procpar` 一致；复制到工作区的 `fid` 文件 SHA-256 为 `67dc51e...`；DOM `data-nmr-id`、`data-status="draft"`。
- 备注：如果只能用文件选择器而无法选择目录，记录为交互缺陷；FID 支持路径是拖拽/ZIP。

### C-02 FID ZIP 导入 `[用户] [A4/A5]`

- 前置：把 C-01 的 FID 目录压成 ZIP；结构 MOL。
- 步骤：新建条目；拖入 ZIP；拖入结构；提交。
- 期望：ZIP 被接受并解包；`inputPath` 指向解包后的 FID 目录或 ZIP 物化结果；采集元数据与 C-01 一致；不出现路径穿越或解包到课题目录之外。
- 判定依据：条目 `inputPath` 位于当前课题工作区；`fid` 哈希一致；无 `..`/绝对路径穿越错误；进度阶段完整。
- 备注：不要用文件选择器选 ZIP 以外的目录；ZIP 内多数据集时按产品提示选择。

### C-03 真实 `.mnova` 导入与打开 `[用户] [A4/A5] [桌面/Mnova]`

- 前置：第 1 节真实 `.mnova`；结构 MOL；C-01 环境。
- 步骤：新建条目；拖入 `.mnova`；拖入结构；提交；点击条目的“核磁原始文件 · Mnova”。
- 期望：`.mnova` 被接受；`inputPath` 保留 `.mnova` 路径；复制到工作区的文件 SHA-256 与源文件 `f841af...` 一致；点击原始文件动作能交给 Mnova 打开，且不修改源文件；没有 FID 解包阶段。
- 判定依据：条目 `inputPath` 尾缀 `.mnova`；文件 SHA-256；Mnova 打开的是该文件；源文件哈希前后不变。
- 备注：本条只验证导入/打开；不把 `.mnova` 重新处理当作通过条件。若 A5 要求重新处理，另立条目。

### C-04 Ketcher 绘制结构并提交 `[用户] [A4/A5]`

- 前置：新建条目；有一个核磁输入。
- 步骤：点击结构区的绘制入口；在 Ketcher 中画一个简单结构；保存；确认结构预览；提交。
- 期望：`compound.smiles` 被保存；`structurePath` 为空或按产品约定保留；分子式由结构计算；条目可提交；结构预览可见。
- 判定依据：条目 `compound.smiles` 非空、`compound.formula` 与绘制结构一致；`structurePath` 为空时仍满足“结构必选”；DOM 结构预览 `data-state="loaded"`。
- 备注：绘制结构不能伪造 `structurePath`；如果提交后又要求文件，记录交互缺陷。

### C-05 输入校验与不支持格式 `[用户]`

- 前置：新建条目。
- 步骤：只选结构不选数据；只选数据不选结构；尝试选择 `.txt` 作为核磁数据；拖入混合文件；观察提交按钮。
- 期望：结构是必选；数据缺失或结构缺失时“新建条目”禁用；不支持的扩展名被拒绝并给出提示；不创建半成品条目；不产生未捕获异常。
- 判定依据：提交按钮 `disabled=true`；错误提示可见；`characterization_list` 条数不变；控制台无未处理异常。
- 备注：FID 目录拖入是受支持路径，不能把目录当普通文件拒绝。

### C-06 真实 FID 元数据与哈希 `[A4/A5]`

- 前置：C-01 已创建条目。
- 步骤：查看条目/接口中的采集日期、溶剂、标题、输入哈希；与原始 FID 和参考 `analysis.json` 对照。
- 期望：采集日期 `2026-08-03` 来自 `procpar time_run`，不是验收当天；溶剂来源为 `cdcl3`；标题取 MOL 首行；输入文件哈希与源 `fid` 一致；不伪造缺失的元数据。
- 判定依据：条目字段与 `procpar` 对照；哈希 `67dc51e...`；期刊格式化后溶剂为 `CDCl₃`、频率为 `400 MHz`。
- 备注：这是 #47 修复的回归点；如果日期变成验收当天，直接 FAIL。

## 8. D. 真实处理与标峰

### D-01 从 FID 启动分析并观察真实阶段 `[桌面/Mnova] [用户] [阻塞]`

- 前置：C-01/C-06 通过；Mnova GUI 能正常启动；B-02 至少 `partial`。
- 步骤：在条目上点击“开始分析”；观察条目按钮变为“正在分析/停止核磁分析”；观察进度托盘；等待完成；检查会话绑定。
- 期望：任务进入 `queued/running`，`attempt` 有值；进度出现真实阶段“定位科学 Python → 读取数据与采集参数 → 检查 Mnova 工作区”后进入“基线/相位校正与峰位识别”“结构与谱图准备”“积分与标峰写入”；状态最终 `completed`；条目绑定分析会话。
- 判定依据：`characterization_list` 中 `status:"completed"`、`conversationSessionId` 非空；`GET /api/lab-nmr-progress` 的 stage/事件与实际工具调用一致；无伪造的未发生子步骤；截图/录屏。
- 备注：当前 D8 环境 `MestReNova.exe` 进入 `Not Responding`，任务应停在失败/超时并留下 `job.request.json`；此时记 BLOCKED，不记代码 FAIL。

### D-02 产物归档：标峰 `.mnova` 与报告 `.docx` `[桌面/Mnova] [用户] [阻塞]`

- 前置：D-01 成功完成。
- 步骤：点击“标峰后核磁文件 · Mnova”和“标峰报告 · 软件内预览”；检查任务产物字段与文件。
- 期望：`artifacts.spectrum` 指向 `.mnova`，`artifacts.report` 指向 `.docx`；两个文件都能打开/预览；报告不是空白模板；产物登记在当前课题工作区。
- 判定依据：条目 `artifacts` 字段；文件存在且可打开；参考对照：`analysis.json` 为 7 个 multiplet、14.001 H、`400.0892201 MHz`、`cdcl3`；若重新生成的文件与参考哈希不同，记录差异原因（Mnova 版本/路径），但峰表与参考一致才算通过。
- 备注：参考 `assigned.mnova`/`.docx` 的哈希见第 1 节；不要用其他任务的旧产物冒充本次产物。

### D-03 标峰后登记 `journalData`（实测） `[桌面/Mnova] [A4/A5]`

- 前置：D-01/D-02 完成。
- 步骤：检查条目 `journalData`；打开“期刊格式文本”预览。
- 期望：`journalData.source="measured"`；`nucleus="1H"`；`solvent` 为真实溶剂；`frequencyMHz` 为实测频率；`peaks` 为 7 条，积分 `[1,1,2,4,2,1,3]`，合计 14 H；积分是氢原子数而不是 Mnova 归一化面积；导出文本与第 1 节预期一致。
- 判定依据：接口行字段；预览文本逐字对照；不得出现 `1.03H` 之类归一化面积。
- 备注：如果助手未登记峰表，条目应保持“尚未登记峰表”，不能生成空标题/示例数据。

### D-04 处理失败时不伪装成功 `[桌面/Mnova] [阻塞]`

- 前置：D-01 环境出现 Mnova 卡死、超时或工具缺失。
- 步骤：启动分析；等待失败/超时；观察条目、进度托盘和重试入口。
- 期望：条目进入 `failed` 并显示可读错误；进度为 `failed` 或超时状态；不出现“已完成”或伪造产物；重试入口可用；失败不会覆盖旧的成功产物。
- 判定依据：`status:"failed"`、`error` 非空；`artifacts` 没有被空文件覆盖；进度 `state:"failed"`；重试按钮出现。
- 备注：本机 D8 的 GUI 卡死属于此类；BLOCKED 只针对“无法完成成功路径”，失败路径本身仍应可观察。

## 9. E. 期刊格式导出（¹H / ¹³C、单条 / 数据集、不推断）

### E-01 实测峰表可导出 `[A4/A5]`

- 前置：D-03 或带 `journalData` 的真实条目。
- 步骤：点击条目“期刊格式文本”；观察对话框。
- 期望：对话框 `aria-label="期刊格式核磁文本"`、`data-ibm-nmr-journal`；标题/当前条目说明可见；预览非空；峰表来自登记值。
- 判定依据：DOM 属性；预览文本与 `journalData` 逐项对应；无“示例数据”。
- 备注：历史条目无 `journalData` 时走 E-07。

### E-02 单条 ¹H 复制精确文本 `[用户] [A4/A5]`

- 前置：D-03 真实条目。
- 步骤：打开条目“期刊格式文本”；保持默认溶剂/频率/排序；点击“复制到剪贴板”；粘贴到记事本/Word。
- 期望：提示“已复制到剪贴板”；粘贴文本与第 1 节预期完全一致：`¹H NMR (400 MHz, CDCl₃) δ …`；7 个峰、J 值 1 位小数、积分 nH；不出现 `400.1 MHz`、`cdcl3` 或归一化积分。
- 判定依据：剪贴板内容逐字对照；截图；必要时读取浏览器剪贴板权限日志。
- 备注：如剪贴板 API 不可用，组件应回退到 textarea；回退成功也算 PASS，但需记录提示。

### E-03 整个数据集汇总 `[用户] [A4/A5]`

- 前置：当前课题至少 2 条有 `journalData` 的条目（至少一条真实 1H；另一条可用 `[夹具]` 补 13C）。
- 步骤：点击面板标题栏“期刊格式 · 全部”；观察标题、预览、缺失提示；复制。
- 期望：对话框显示“整个数据集 · n 条已登记峰表”；每条记录一行，保留各自谱核/溶剂/频率；同谱核频率不一致时频率输入框留空并逐条使用登记频率；缺峰表记录提示“有 n 条记录未登记峰表，已跳过。”；不把某一条的频率施加给全部记录。
- 判定依据：预览行数 = 已登记峰表条数；接口 `journalData` 对照；混合频率场景下频率输入为空；复制文本逐行核对。
- 备注：如果数据集只有一条，先补一条夹具再测。

### E-04 ¹³C 单条与数据集 `[夹具] [用户]`

- 前置：创建测试任务，`journalData.nucleus="13C"`，峰表含 171.2、58.3、14.1 等；至少一条带多重度/J/积分，另一条只含位移。
- 步骤：打开该条“期刊格式文本”；保持“13C 细节”关闭；再勾选“13C 细节”；分别预览/复制；在数据集中重复。
- 期望：默认标题 `¹³C NMR (101 MHz, CDCl₃) δ 171.2, 58.3, 14.1.`；默认只列位移，不输出多重度/J/积分；勾选细节后才输出登记的多重度/J/积分，积分单位为 `C`；数据集每条保留自己的 13C 频率与溶剂。
- 判定依据：预览文本；`13C 细节` 复选框状态；频率标签“¹³C 频率（MHz）”；不得把 1H 规则套到 13C。
- 备注：`[夹具]` 只验证格式，不声明为真实 13C 实测；如果未来有真实 13C 样本，用真实样本重跑本条并替换证据。

### E-05 缺字段不推断 `[夹具] [用户]`

- 前置：夹具峰表只有 `shiftPpm`，不提供多重度、J、积分；可再准备一条只提供位移和积分的记录。
- 步骤：打开单条与数据集导出；检查预览。
- 期望：只输出已登记字段；没有多重度就不出现 `(s)`/`(m)` 等；没有 J 就不出现 `J =`；没有积分就不出现 `nH`；不补空括号、不补默认单峰、不根据峰形猜多重度。
- 判定依据：预览文本用正则检查：不得出现 `()`、`J =`、`H` 计数（除标题频率外）；与输入峰表逐项对照。
- 备注：这是“不得推断”的核心验收；任何自动补全都 FAIL。

### E-06 溶剂、频率、排序控制 `[用户]`

- 前置：E-02 条目。
- 步骤：将溶剂改为 `DMSO-d6`；频率改为 `400.5`；排序改为“由低到高”；预览并复制；恢复默认。
- 期望：溶剂输出 `DMSO-d₆`；显式 `400.5` 保留为 `400.5 MHz`（不被四舍五入成 400）；排序反转且同位移保持登记顺序；修改只影响本次预览，不写回条目。
- 判定依据：预览文本；关闭重开后条目 `journalData` 未变；排序后的位移序列。
- 备注：默认频率仍按标称规则：实测 `400.0892201` 输出 `400 MHz`，`13C 100.6` 输出 `101 MHz`；只有用户显式填写小数才保留。

### E-07 无峰表条目禁用导出 `[用户] [A4/A5]`

- 前置：存在一条没有 `journalData.peaks` 的条目（draft 或历史行）。
- 步骤：观察“期刊格式文本”图标；点击（如可点）；观察“期刊格式 · 全部”。
- 期望：单条按钮禁用，title 为“尚未登记峰表；完成分析时由科研助手从 Mnova 登记”；不打开空对话框、不生成空标题；如果全课题都没有峰表，“期刊格式 · 全部”禁用并提示“还没有登记峰表的条目”。
- 判定依据：按钮 `disabled=true`、aria/title 文案；点击无弹窗；数据集按钮状态。
- 备注：不能把模拟谱或示例峰表自动填入无峰表条目。

### E-08 模拟峰表警示且不覆盖实测 `[夹具] [用户]`

- 前置：一条实测 `journalData.source="measured"`；另一条模拟 `source="simulation"`（真实模拟或夹具）。
- 步骤：打开单条模拟条目导出；打开数据集导出；检查警示；对照实测条目字段/哈希。
- 期望：模拟对话框显示“包含模拟谱峰表（source=simulation）。模拟数据不能作为实测数据引用，请核对后再使用。”；数据集同样警示；实测条目的 `journalData.source` 仍为 `measured`，峰表和产物哈希未被模拟结果覆盖。
- 判定依据：警示文案；两条 `journalData.source`；实测条目 `updatedAt`/产物哈希前后一致。
- 备注：模拟结果只能写入模拟任务/模拟来源，不能静默替换实测峰表。

## 10. F. 异常峰位问科研助手

### F-01 无绑定会话时禁用并说明原因 `[用户] [A4/A5]`

- 前置：一条没有 `sessionId`/`conversationSessionId` 的条目。
- 步骤：观察“异常峰位问科研助手”图标；尝试点击；查看 title/提示。
- 期望：按钮禁用；提示“该条目尚未绑定科研助手对话；完成一次分析后可追问”；不新建会话、不发送消息。
- 判定依据：`disabled=true`；title/aria 文案；会话列表数量不变。
- 备注：open-only 原则；不能在无会话时偷偷创建。

### F-02 已绑定会话自动发送追问 `[用户] [A4/A5]`

- 前置：D-01 完成且条目绑定 `sessionId`；课题页面板提供 `onSubmitTask`。
- 步骤：点击“异常峰位问科研助手”；确认预填的期刊文本；输入疑问；点击“发送追问”。
- 期望：对话框显示“将发送到该条目已绑定的科研助手对话，并自动提交。”；发送后提示“异常峰位问题已发送到条目对话”；条目对话中出现新用户消息；不新建条目会话；任务状态/产物不被修改。
- 判定依据：对话消息内容；`characterization_list` 的 `sessionId` 未变；会话数量未增加；任务产物哈希/`updatedAt` 未变；截图/录屏。
- 备注：如果 `onSubmitTask` 缺失但 `onOpenConversation` 存在，走 F-04，不应按 F-02 判失败。

### F-03 追问 prompt 内容与“不改产物”约束 `[用户] [A4/A5]`

- 前置：F-02 的已发送消息。
- 步骤：查看对话中的实际发送内容。
- 期望：包含课题 ID、条目标题/ID、谱核、氘代溶剂、当前期刊格式文本、用户疑问；包含“在我明确要求前不要修改条目产物”；不包含伪造的实测/模拟来源。
- 判定依据：消息文本逐项核对；任务产物哈希未变。
- 备注：若期刊文本为空，应允许只发送疑问，但不能伪造峰表。

### F-04 open-only 回退（工作台/无 `onSubmitTask`）`[A4/A5] [可选]`

- 前置：宿主工作台 `pluginProps` 或某个渲染路径没有 `onSubmitTask`，但有 `onOpenConversation`。
- 步骤：在该路径点击追问；观察是否打开会话并复制问题。
- 期望：打开绑定会话并把 prompt 复制到剪贴板，提示“当前入口不支持自动发送（A5 待对齐）”；不自动发送、不新建会话。
- 判定依据：剪贴板内容；会话消息无新增；提示文案。
- 备注：当前课题页始终提供 `onSubmitTask`，本条在现有宿主不可复现；只作为 A5 工作台对齐项，不计入本轮失败。

## 11. G. 进度托盘、按任务/按模拟取消与重试

### G-01 进度阶段与实际操作一致 `[A4/A5] [桌面/Mnova]`

- 前置：执行一次导入、一次处理、一次模拟（可分别执行）。
- 步骤：打开 `[data-ibm-nmr-progress]`；轮询 `/api/lab-nmr-progress`；对照工具调用/日志。
- 期望：导入显示“导入文件 → 解包并识别 FID/.mnova → 读取采集元数据”；处理显示“定位科学 Python → 读取数据与采集参数 → 检查 Mnova 工作区”“基线/相位校正与峰位识别”“结构与谱图准备”“积分与标峰写入”；模拟显示“解析结构 → 生成合成 FID → Mnova 准备模拟谱 → 写入模拟峰归属 → 登记模拟产物”；不把未发生的子步骤逐个标完成。
- 判定依据：`GET /api/lab-nmr-progress` 的 `stage.key/label`；事件序列；`data-kind`、`data-state`、`data-liveness`；与工具日志对照。
- 备注：一次 `mnova_process_1d` 内 Mnova 自己做的基线/相位不拆成多个阶段，避免伪造。

### G-02 只取消分析任务 `[桌面/Mnova] [用户]`

- 前置：任务处于 `queued/running`；最好同时启动一个模拟任务。
- 步骤：点击条目“停止核磁分析”或进度托盘该任务的“取消”；检查 `POST /api/lab-nmr-progress/cancel` 请求；等待刷新。
- 期望：只取消 `kind="nmr-task"`；任务回到 `draft`，`attempt + 1`，保留 `conversationSessionId`；模拟任务继续运行；进度条目 `cancelled`；Python/Mnva 分析子进程退出。
- 判定依据：请求体 `kind`/`taskId`/`attempt`；任务行；模拟 `simulationJob.status` 仍为 `running`；进程列表；进度 `state`。
- 备注：如果只取消分析却把模拟也停掉，FAIL。

### G-03 只取消模拟任务 `[桌面/Mnova] [用户]`

- 前置：同一任务同时有分析/模拟，或单独模拟运行中。
- 步骤：在进度托盘模拟条目点击“取消”；检查请求体 `kind="nmr-simulation"`、`jobId`；观察任务与模拟状态。
- 期望：只中止模拟；`simulationJob.status="cancelled"`；任务状态不变、`attempt` 不递增；分析继续；条目显示“模拟谱已取消，可从进度托盘重试”。
- 判定依据：POST 请求体；`simulationJob.status`；任务 `attempt` 前后一致；分析进度仍为 running；进程列表。
- 备注：如果 `jobId` 缺失或过期，见 G-04。

### G-04 过期/不匹配 `jobId` 返回 400 且不取消任何东西 `[A4/A5]`

- 前置：运行中的模拟任务，记录当前 `jobId`。
- 步骤：用旧 `jobId` 或伪造 `jobId` 调用 `POST /api/lab-nmr-progress/cancel`，`kind="nmr-simulation"`；再检查任务。
- 期望：HTTP 400；模拟仍在运行；任务状态/attempt 不变；不产生 `cancelled` 事件。
- 判定依据：响应状态/错误信息；`simulationJob.status` 仍 `running`；进度事件无取消。
- 备注：这是防止误取消其他模拟任务的关键校验。

### G-05 失败任务重试 `[桌面/Mnova] [用户]`

- 前置：任务 `failed`（真实失败或可控失败）。
- 步骤：点击进度托盘“重试”；观察 `characterization_nmr_start` 与提示词；检查任务状态/attempt/会话。
- 期望：重试调用 `characterization_nmr_start`；`attempt + 1`；新提示词交给 `onSubmitTask`；旧进度记录保留；不覆盖旧产物；会话按产品规则复用/重建，且不串到其他任务。
- 判定依据：请求/响应；任务 `attempt`；进度历史；产物哈希；会话 ID。
- 备注：如果旧产物被覆盖且没有历史，FAIL。

### G-06 模拟失败/取消后重试 `[桌面/Mnova] [用户]`

- 前置：模拟 `failed` 或 `cancelled`，且 `simulationJob.parameters` 存在。
- 步骤：从进度托盘模拟条目点击“重试”；观察参数是否复用；检查 `job.attempt`/`history`。
- 期望：复用上次参数重新提交；`attempt + 1`；旧尝试写入 history；不要求用户重新填表；不覆盖实测产物。
- 判定依据：新 `simulationJob.parameters` 与旧一致；`history` 增加；任务 `journalData.source` 未被改写。
- 备注：参数缺失时允许打开模拟设置，不应静默用默认值。

### G-07 卡住只标 `stalled`，不自动失败 `[桌面/Mnova] [可选]`

- 前置：长时间无进度写入（例如 Mnova GUI 卡死，天然满足）。
- 步骤：等待超过 45 秒；观察托盘/条目。
- 期望：`data-liveness="stalled"`、警示色调；不自动改成 `failed`；仍可取消/重试；不重复弹错。
- 判定依据：DOM `data-liveness`；进度 `liveness.state`；无自动失败事件。
- 备注：如果环境无法稳定制造 45 秒停顿，可记为未执行；不要改代码缩短阈值来通过。

### G-08 轮询不产生重复事件 `[A4/A5]`

- 前置：任意运行中任务；记录第一次响应的 `latestSequence`。
- 步骤：等待 2–3 个轮询周期；带 `after=<latestSequence>` 请求；观察 `events` 与 DOM。
- 期望：只返回新事件；相同状态不重复写 `operation.stage`；托盘不闪烁/不重复条目。
- 判定依据：`GET /api/lab-nmr-progress?after=...` 的 `events` 序列严格递增；DOM 条目数稳定。
- 备注：事件是短期日志，最终状态以 `tasks` 为准。

## 12. H. D7 新手指引

### H-01 全新课题首次自动出现四步指引 `[用户] [A4/A5]`

- 前置：全新课题；`localStorage` 中没有 `ibm-lab-nmr:onboarding:v1:<projectId>`。
- 步骤：打开核磁面板；观察是否自动打开；逐步点击“下一步”；检查四步标题。
- 期望：自动打开 `data-ibm-nmr-onboarding`；第一步 `data-step="import"`；四步依次为“导入核磁数据与结构”“处理与标峰”“结构式模拟谱”“期刊导出与助手联动”；首次自动打开不显示右上角关闭，只能“跳过指引”或“完成并关闭”；最后一步按钮为“完成并关闭”。
- 判定依据：DOM `data-ibm-nmr-onboarding`、`data-step`；截图；localStorage 初始无记录。
- 备注：如果面板挂载时 `mnova` 还在加载，第二步文案可先显示检测中，但不应跳过指引。

### H-02 第二步与 Mnova 降级状态联动 `[A4/A5] [桌面/Mnova]`

- 前置：分别准备 `partial` 和 `degraded`（B-02/B-03）。
- 步骤：清除指引状态；打开面板；进入第二步；展开定位提示。
- 期望：`data-phase` 与当前状态一致；`partial` 显示“Mnova 可用，但桥接能力部分受限……”；`degraded` 显示“当前未检测到可用的 Mnova 或 Python 桥接……”；警告色；最多 3 条定位提示；不重复探测/不阻塞面板。
- 判定依据：`data-phase`；第二步文案/tone；guidance 条数；网络请求无额外重复探测。
- 备注：D4 检测失败时第二步应显示检测中/失败说明，不能强行写“已就绪”。

### H-03 跳过指引并按课题持久化 `[用户]`

- 前置：H-01 首次打开。
- 步骤：点击“跳过指引”；检查 `localStorage`；刷新页面；再次打开面板；点击标题栏“新手指引”。
- 期望：写入 `{version:1,status:"skipped",updatedAt:...}`；刷新后不自动弹出；帮助入口仍能打开，帮助模式显示“关闭”；关闭帮助不改写状态。
- 判定依据：`localStorage["ibm-lab-nmr:onboarding:v1:<projectId>"]`；刷新后无自动弹窗；帮助弹窗按钮为“关闭”。
- 备注：跳过不阻塞面板操作。

### H-04 完成指引与帮助重开 `[用户]`

- 前置：清除指引状态。
- 步骤：逐步走完四步；点击“完成并关闭”；刷新；点击“新手指引”；关闭帮助。
- 期望：写入 `status:"read"`；刷新后不自动弹出；帮助可再次打开；关闭帮助不改写 `read`。
- 判定依据：localStorage；DOM；刷新前后状态。
- 备注：首次自动打开时没有右上角关闭，必须完成或跳过才能落盘。

### H-05 按课题隔离 `[用户]`

- 前置：课题 A 已读/已跳过；课题 B 从未打开核磁面板。
- 步骤：打开课题 A 核磁面板；再打开课题 B 核磁面板。
- 期望：A 不自动弹出；B 自动弹出；两个 key 分别为 `...:<projectA>`、`...:<projectB>`。
- 判定依据：localStorage 两个 key；DOM 弹窗状态。
- 备注：不能用一个全局标记代替课题隔离。

### H-06 坏数据按未读处理 `[用户]`

- 前置：在 DevTools 把指引 key 设为非法 JSON、旧 `version` 或非法 `status`。
- 步骤：刷新并打开面板；观察是否弹出；再执行跳过/完成。
- 期望：按 `unseen` 处理并自动展示；不抛异常；不删除坏数据（除非用户完成/跳过覆盖）；完成后恢复正常。
- 判定依据：控制台无异常；DOM 自动弹出；localStorage 原始坏值在用户操作前仍存在。
- 备注：如果坏数据导致面板崩溃，FAIL。

### H-07 窄屏布局 `[用户] [可选]`

- 前置：H-01 指引打开。
- 步骤：把窗口缩到约 360 px 和 768 px 宽；逐步查看四步。
- 期望：指引不横向溢出；按钮“跳过/上一步/下一步”可见可点；文本可读；不遮挡面板关键操作。
- 判定依据：截图/录屏；无横向滚动条（或仅内容区可滚动）。
- 备注：如宿主最小宽度大于 360 px，按实际最小宽度记录。

### H-08 localStorage 不可用时内存回退 `[用户] [可选]`

- 前置：隐私模式或禁用 localStorage。
- 步骤：打开面板；走指引；刷新。
- 期望：指引仍能工作，无控制台异常；刷新后可能再次出现（已记录为限制），不阻塞业务。
- 判定依据：控制台无未捕获异常；指引可操作。
- 备注：不要求跨刷新保持。

## 13. I. 模拟谱来源与不覆盖实测

### I-01 模拟入口与设置项 `[用户] [A4/A5]`

- 前置：条目有结构（`structurePath` 或 SMILES）。
- 步骤：点击“模拟谱 · Mnova”；检查设置项；输入非法值（0/空/负数）后点击“生成”；再填合法值。
- 期望：打开 `aria-label="核磁模拟设置"`；含核种（1H/13C）、氘代溶剂、样品质量 mg、溶剂体积 mL；“更多条件”含观测核频率、线宽、温度、扫描次数、显示交换氢预测；非法值提示“请填写有效的正数参数”，不发任务；合法值可生成。
- 判定依据：DOM/截图；错误提示；`characterization_nmr_simulation_start` 请求参数。
- 备注：无结构时按钮应禁用；当前 UI 对无结构条目不提供模拟入口。

### I-02 模拟完成后的来源标记 `[桌面/Mnova] [用户] [阻塞]`

- 前置：I-01；Mnova 能处理；桥接支持合成 FID（或使用可生成模拟谱的隔离环境）。
- 步骤：提交模拟；观察进度；完成后检查 `simulationJob`、`journalData`、模拟产物；打开模拟 `.mnova`。
- 期望：模拟任务 `completed`；`journalData.source="simulation"`；模拟产物可见/可打开；条目显示模拟来源，不冒充实测；若桥接缺合成标记，应在进度/错误中明确失败原因，不显示成功。
- 判定依据：`simulationJob.status`、`journalData.source`、模拟产物路径；导出警示；截图。
- 备注：当前 pinned 桥接缺 `IBM_SYNTHETIC_FID_BRIDGE_V1`，真实模拟自动标峰可能 BLOCKED；不能用测试夹具冒充真实模拟完成。

### I-03 模拟不覆盖实测峰表 `[夹具] [A4/A5]`

- 前置：同一任务已有实测 `journalData`；再写入模拟结果（真实或夹具）。
- 步骤：对比模拟前后 `journalData`、实测产物哈希、`updatedAt`；打开导出。
- 期望：实测 `source="measured"` 与峰表保持不变；模拟结果写入独立的模拟字段/模拟来源；导出出现模拟警示；不把实测峰表替换成模拟峰表。
- 判定依据：`journalData.source`；峰表数组；产物哈希；`updatedAt`。
- 备注：模拟任务可以在同一任务行有 `simulationJob`，但不得改写实测 `journalData`。

## 14. J. 真实样本端到端

### J-01 真实 DEGMA FID：导入 → 处理 → 标峰 → 期刊文本 `[桌面/Mnova] [用户] [阻塞]`

- 前置：C-01、D-01、D-02、D-03、E-02 全部通过；Mnova GUI 正常。
- 步骤：按 C-01 导入真实 FID + MOL；启动分析；等待完成；打开标峰 `.mnova`/报告；复制单条期刊文本；对照参考。
- 期望：条目 `completed`；产物 `.mnova`/`.docx` 可打开；`analysis.json` 为 7 multiplets、14.001 H、`400.0892201 MHz`、`cdcl3`；期刊文本与第 1 节逐字一致；进度、会话、产物均可追溯。
- 判定依据：第 1 节参考哈希/大小；`analysis.json` 字段；剪贴板；截图/录屏。
- 备注：当前本机 Mnova GUI 卡死，J-01 记 BLOCKED；等环境恢复后重跑。不要用参考产物代替本次处理产物。

### J-02 真实 `.mnova` 来源可追溯 `[用户] [桌面/Mnova]`

- 前置：C-03 通过。
- 步骤：导入真实 `.mnova`；打开原始文件；对比源文件哈希；刷新任务列表。
- 期望：条目 `inputPath` 指向 `.mnova`；复制到工作区的文件哈希等于 `f841af...`；Mnova 打开的是该文件；源文件未被修改；任务状态/字段稳定。
- 判定依据：文件哈希前后；任务字段；截图。
- 备注：本条不要求重新处理；如果 A5 要求 `.mnova` 重新处理，另立验收项并明确工具是否支持。

## 15. K. 把 `ibm-lab-nmr` 纳入 CI matrix

### K-01 最小改动 `[A4/A5]`

当前 `.github/workflows/ci.yml` 的 matrix：

```yaml
package: [dsh-lab-agent, ibm-lab-literature, ibm-lab-reagents, ibm-lab-plotting]
```

最小改动只加一项：

```yaml
package: [dsh-lab-agent, ibm-lab-literature, ibm-lab-reagents, ibm-lab-plotting, ibm-lab-nmr]
```

不需要新增 workflow，也不需要复制步骤：

- 现有 “Install package dependencies” 会执行 `npm ci --legacy-peer-deps`。
- 现有 “Link DSH host” 会把 DSH 的 `@deepseek-ai` 链接到包内，满足 `cordis`、`storage-domain`、`tools`、`typert-protocol` peer。
- 现有 “Install and link mother plugin” 对非母包生效，会链接 `dsh-lab-agent`，满足母包 peer。
- 现有 “Check client bundle” 执行 `check:client`，验证 `client/index.js` 与 `client/src` 一致。
- 现有 “Run tests” 执行 `npm test`；`test/package-structure.test.mjs` 已导入 `scripts/check-structure.mjs`，所以结构自检已在 `npm test` 内，不需要额外 `check:structure` 步骤。
- 不需要修改 release workflow；发布仍走已有 `nmr-v*-tokenworks` 通道。

验收方式：

1. 提 PR 后，GitHub Actions 出现 `ibm-lab-nmr / Node 24` job。
2. 该 job 的 `Check client bundle` 与 `Run tests` 绿。
3. 本地/CI 测试数一致（基线 117/117）；新增测试后以实际输出为准，但不得通过删除/跳过测试变绿。
4. 不改动其他包 matrix 结果；其他 job 仍绿。
5. 检查 CI 日志中 peer 链接成功，未把 `@deepseek-ai/dsh-typert-protocol` 解析到 rc.5。

可选项（非最小改动）：若希望日志中单独出现结构检查，可加一个 `if: matrix.package == 'ibm-lab-nmr'` 的 `npm.cmd run check:structure` 步骤；由于 `npm test` 已覆盖，不建议为此增加步骤。

## 16. 结果记录模板

| 条目 | 结果 | 证据 | 备注 |
| --- | --- | --- | --- |
| A-01 | PASS/FAIL/BLOCKED | listBundles JSON / 截图 | |
| A-02 | | | |
| A-03 | | | |
| A-04 | | | |
| B-01 | | | 当前载荷预期 BLOCKED |
| B-02 | | | 当前预期 PASS（partial） |
| B-03 | | | |
| B-04 | | | |
| B-05 | | | |
| C-01 | | | |
| C-02 | | | |
| C-03 | | | |
| C-04 | | | |
| C-05 | | | |
| C-06 | | | |
| D-01 | | | 当前可能 BLOCKED |
| D-02 | | | 当前可能 BLOCKED |
| D-03 | | | |
| D-04 | | | 失败路径 |
| E-01 | | | |
| E-02 | | | |
| E-03 | | | |
| E-04 | | 夹具 | |
| E-05 | | 夹具 | 不得推断 |
| E-06 | | | |
| E-07 | | | |
| E-08 | | 夹具/模拟 | |
| F-01 | | | |
| F-02 | | | |
| F-03 | | | |
| F-04 | | 可选/A5 | 当前不可复现 |
| G-01 | | | |
| G-02 | | | |
| G-03 | | | |
| G-04 | | | |
| G-05 | | | |
| G-06 | | | |
| G-07 | | 可选 | |
| G-08 | | | |
| H-01 | | | |
| H-02 | | | |
| H-03 | | | |
| H-04 | | | |
| H-05 | | | |
| H-06 | | | |
| H-07 | | 可选 | |
| H-08 | | 可选 | |
| I-01 | | | |
| I-02 | | | 当前可能 BLOCKED |
| I-03 | | 夹具 | |
| J-01 | | | 当前 BLOCKED |
| J-02 | | | |
| K-01 | | | CI 验收 |

## 17. 未执行声明

本文编写时只读取了 `main@88bc91d` 的源码与文档：

- 没有把 r3 安装到宿主；
- 没有修改 `H:\tokenUSTC-release` 或任何已发布包；
- 没有在真实课题页执行 UI 操作；
- D8 的真实样本复测是服务链路级别，不是本清单的 UI 实机验收。

`ready`、真实 Mnova 处理和真实模拟谱自动标峰三项，必须在能正常启动 `MestReNova.exe` 的 Windows 桌面环境、并由用户本人在场时执行；否则按 BLOCKED 记录，不用接口结果替代 UI 结论。
