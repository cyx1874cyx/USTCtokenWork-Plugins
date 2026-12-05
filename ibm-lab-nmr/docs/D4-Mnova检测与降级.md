# D4 Mnova 桌面环境检测与降级

对应阶段：`@ibm-lab/nmr@0.1.0`。
分支：`feat/nmr-d4-mnova-detect`，基于 `feat/nmr-d3-frontend`。

## 1. 检测链路

- 服务：`labNmrEnvironment`（`lib/mnova-status.js`）注册
  `GET /api/lab-nmr-mnova-status`，不写工程文件、不启动 Mnova。
- 探测：`lib/mnova-probe.js` 解耦 Cordis，可单测/本机实测：
  - 浅检测：确认 `MestReNova.exe` 常见路径 / `MNOVA_EXE`，并探测可导入
    `mnova_mcp` 的 Python；结果缓存 60 秒，「重新检测」带 `force=1` 绕过缓存。
  - 深度检测（`?deep=1`）：额外执行 `runner.probe_runtime` 检查与一次只读
    `mnova_status`，返回 Mnova 版本、Python 版本与 bridge 路径；深度检测同样绕过缓存。
- 纯映射：`lib/mnova-detect.js` 生成 `level / degraded / capabilities / issues /
  guidance`；`client/src/mnova-state.js` 把状态映射成面板文案与禁用规则。

状态分级：

| level | 条件 | 面板行为 |
| --- | --- | --- |
| `ready` | Mnova + Python 桥 + 合成桥都可用 | 全部动作可用 |
| `partial` | Mnova + Python 桥可用，但缺合成桥标记 | 可打开/处理/标峰；模拟谱自动标峰受限 |
| `degraded` | 缺 Mnova 或 Python 桥 | 只读/预览模式；禁用 Mnova 动作 |
| `unknown` | 检测接口失败/超时 | 不禁用已有操作，提示手动重试 |

## 2. 降级体验

`NmrPanel` 顶部新增状态条（`data-ibm-nmr-mnova-status`）：

- 自动检测；显示状态、Mnova 路径/版本、Python 包版本。
- 「测试桥接」执行深度检测；「重新检测」刷新浅检测。
- 「定位与已知限制」展开安装指引、错误与已知限制。
- 无 Mnova 时仍可：查看已有条目、结构预览、报告预览、模拟谱记录，打开模拟设置；
  禁用：开始分析、打开原始/标峰 `.mnova`、模拟谱生成与自动标峰。
- 检测接口不可用时 fail-open：不提前禁用按钮，点击失败后由后端错误提示处理。

## 3. 依赖观察清单

| 组件 | 当前固定 | 观察 | 影响 |
| --- | --- | --- | --- |
| `mnova-mcp` | 0.3.1（commit `e015c34`） | `runner` 未导出 `probe_runtime` | 深度检测显示 `probeRuntime=false`；`scripts/runtime/mnova_job.py` 使用 `status + resolve_dataset` 只读兼容层。上游补齐后更新 pin 并删除兼容分支。 |
| `bridge.qs` | 同上 | 不含 `IBM_SYNTHETIC_FID_BRIDGE_V1` | 状态为 `partial`；模拟谱可生成，但自动进 Mnova 标峰会被脚本拒绝。需上游发布带标记的桥接后复测。 |
| Python | >=3.11,<3.13 | 需安装 `mnova-mcp` + `numpy/scipy/matplotlib/nmrglue` | 缺包时状态为 `degraded`，面板给出定位指引。 |

检测结果中的 `issues` 会直接展示这两个上游限制，避免用户把“桥接可用”误认为“模拟谱自动标峰可用”。

## 4. 测试

```bash
npm run check
```

- `test/mnova-detect.test.mjs`：安装路径候选、bridge 标记、ready/partial/degraded、
  非 Windows 平台、已知限制。
- `test/mnova-ui-state.test.mjs`：面板文案、能力禁用、检测失败 fail-open。
- `test/client-contract.test.mjs`：bundle 包含状态条与注册信息。

本轮结果：`npm run check` 通过，`node --test` **51/51**；client bundle 约 217 KB。

## 5. 本机实测（2026-12-05）

环境：Windows，Mnova `15.0.0.34764`，测试 venv 已安装 `mnova-mcp 0.3.1`。

```bash
IBM_LAB_AGENT_BUNDLED_PYTHON=<venv>/Scripts/python.exe \
MNOVA_EXE="C:/Program Files/Mestrelab Research S.L/MestReNova/MestReNova.exe" \
node --input-type=module -e "import {probeMnovaEnvironment} from './lib/mnova-probe.js'; console.log(JSON.stringify(await probeMnovaEnvironment({deep:true}),null,2))"
```

结果：

- `mnova.installed=true`，路径识别成功，`version=15.0.0.34764`。
- `bridge.available=true`，Python 为 venv，`packageVersion=0.3.1`。
- `probeRuntime=false`、`syntheticBridge=false` → `level=partial`。
- `capabilities.openMnova/runMnova=true`，`simulationLabel=false`。
- 未设置可用 Python 时，同一探测返回 `level=degraded`，但保留
  `viewExisting/viewSimulationArtifacts/simulateSettings=true`。

未完成：真实课题页面板的浏览器/桌面截图仍依赖宿主组合挂载（A5）；当前无法在
不修改宿主 profile 的情况下加载本包子插件。

## 6. 后续

- A5 组合挂载后验证状态条在真实面板中的布局、按钮禁用与「测试桥接」交互。
- 上游修复 `probe_runtime` / 合成桥后更新 pin、复测并简化兼容层。
- 若需要“完全无 Mnova 也能生成模拟谱”，需另立需求把模拟谱生成与 Mnova 标峰拆成两步。
