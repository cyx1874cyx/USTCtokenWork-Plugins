# @ibm-lab/nmr 0.1.0（preview.4-r4）交付说明

- 产物：`nmr-0.1.0-preview.4-r4.tgz`（同批提供 `SHA256SUMS-nmr-0.1.0-preview.4-r4.txt`）
- 大小与 SHA-256：见同批校验文件与发布正文。本说明通过包内 `files` 的 `!docs/RELEASE-NOTES-*` 排除，不进入 tgz，避免写入自身哈希造成自引用。
- 包内容：`lib/`、`src/`、`client/index.js`、`vendor/mnova-mcp`、`cordis.patch.yml`、测试与 D1–D9 文档；发布说明本身不打包。
- 构建基线：`origin/main` @ `dfd9f5b`，叠加 r4 PR（合并后重新打包）。
- 本地校验：`npm run check` 通过（结构检查、客户端 bundle 一致性、**121/121** 测试）。`registerNmrTools` 注册测试在本机 `@deepseek-ai/dsh-tools@0.2.0-rc.2` 下通过。

## r3 已包含的变更

#47 真实样本修复（merge `d6884073ca9915f13be026f2b31cc6ad3049533a`）：

- 期刊溶剂大小写无关：Varian `procpar` / Mnova 的 `cdcl3` 输出 `CDCl₃`。
- 真实采集日期回填：`saveNmrDraft` 保存时读取厂商元数据，2026-08-03 不再被登记当天覆盖。
- 期刊频率使用标称值：`400.0892201` 输出 `400 MHz`，`13C 100.6` 输出 `101 MHz`；显式 `400.5` 保留。
- 任务提示明确 `journalData.integral` 使用氢原子数 `nH`，不是 Mnova 归一化面积。
- 新增 D8 真实样本复测记录。

#48 peer 调整（merge `88bc91d69142edf7724a4d0c43d260fbe008d95b`）：

- 母包 peer 下限放宽：`dsh-lab-agent >=0.10.0-preview.1 <0.11.0`。
- `@deepseek-ai/dsh-typert-protocol` 钉到 `>=0.1.5-rc.1 <0.3.0`，覆盖宿主的 `0.1.5-rc.1` / `0.2.0-rc.2`，排除不导出 `RemoteError` 的 `0.0.1-rc.5`。
- `lib/contracts.js`、根导出、`package-lock.json`、契约测试与 D1/D2/D9 文档同步。

## r4 变更（两处 P0）

1. **根入口默认导出改为可执行 `apply`。**
   - r3 的 `lib/index.js` 同时导出占位类 `LabNmrPlugin` 和命名 `apply`，并把占位类作为默认导出。DSH 按 `exports.default ?? exports` 选择默认类，Cordis 只会 `new` 一个不注册服务的实例，导致 `labNmrStore`、`labNmr`、`labNmrProgress`、`labNmrTasks`、`labNmrEnvironment`、`labCharacterization`、`ibmAnalysis` 均未注册，`lab-nmr-tools` 一直等待 `labNmrTasks`。
   - r4 将默认导出改为 `apply`；占位类仅保留为命名导出，供无宿主环境测试使用。
   - 测试新增 DSH `unwrapExports` 选择校验，以及按 Cordis `(ctx, config)` 形状注册 7 个服务的激活校验。

2. **`journalDataSchema` 改用属性级 `required: true`。**
   - r3 的 `lib/register-tools.js` 使用对象级 `required: ["peaks"]` / `["shiftPpm"]`；DSH tools DSL 只接受属性级 `required: true`，`dsh-tools@0.2.0-rc.2` 会报 `parameters.journalData.required must be true when present`，导致整个 `lab-nmr-tools` 入口注册失败。
   - r4 将 `peaks` 和 `shiftPpm` 改为属性级 `required: true`，并新增 `registerNmrTools` 在 `dsh-tools@0.2.0-rc.2` 下的注册测试与源级 DSL 守卫。

## 装配与实装复验

- 隔离 profile 使用 preview.3 母包 + r4 子插件，A-01/A-03 的复验在 r4 tgz 产出后执行；结果记录在本次发布回报，不在本说明中预写 PASS。
- 真实 Mnova 重处理/重标峰仍依赖可正常启动 Mnova 的桌面环境，r4 不改变该前提。

## 已知限制

- **本包不含模拟谱自动标峰。** 当前 pinned `mnova-mcp@0.3.1`（commit `e015c3424e7165dc9aa518d63d8195f643f4f169`）的 `bridge.qs` 不含 `IBM_SYNTHETIC_FID_BRIDGE_V1`，模拟谱自动标峰降级为 `partial`；`mnova-detect` 报 `synthetic-bridge-missing`。模拟谱设置仍可打开，但自动标峰/真实模拟闭环不可用；真实 FID / `.mnova` 的导入、处理、标峰、归档与期刊导出不受影响。
- `runner.probe_runtime` 缺失：深度探测走只读兼容层，仅产生 `probe-runtime-missing` 诊断警告；不影响处理、标峰、打开文件与期刊导出。
- 以上两项根因均在上游 pinned 的 `mnova-mcp`（`e015c342` / `0.3.1` 既无合成桥 marker，也无 `probe_runtime`）。包侧不伪造能力声明；修复属另一条时间线，需等上游提供带 marker 的 bridge 并更新 pin。
- 实测峰表需科研助手在 `complete/recomplete` 时传入 `journalData`；历史条目没有峰表时导出入口禁用，不生成或猜测数据。
- 13C 默认只列位移；多重度/J/积分需在导出对话框勾选“13C 细节”。
- 模拟谱峰表标记 `source=simulation`，不能作为实测数据引用，也不会覆盖已有实测峰表。
- D7 指引状态仅保存在本机 `localStorage`，不跨设备/账号同步。
- D6 追问在只有 `onOpenConversation` 时仅打开会话并复制问题，不能自动发送。
- **Mnova 重处理/重标峰待正常桌面实机验证**（环境前提未满足）：#47 的真实 DEGMA 导入、处理、标峰、峰表登记、期刊导出已全部跑通（D8）；未完成的是 Mnova 重处理/重标峰路径——本机 `mnova_prepare_structure_1d` 启动 `MestReNova.exe` 后 GUI 卡死/超时，需在能正常启动 Mnova 的桌面环境补测该路径。这不是主链路未完成。
- CI matrix 已包含 `ibm-lab-nmr`（PR-1 #56 加入；#57 合并后位于 `main`）。
- UI 实机验证（D3/D4/D5/D6/D7）仍待 A4/A5 组合验收。

## Codex 复审与合并状态

- #47：Codex 复审 `c5730d9`，无 findings；已合并为 `d688407`。
- #48：Codex 复审 `69f58c7`，无 findings；已合并为 `88bc91d`。
- #56、#57 已合并；r4 的两处 P0 修复、对应测试与本说明随同一 PR 提交。

## 旧包

`nmr-0.1.0-preview.4.tgz`、`nmr-0.1.0-preview.4-r2.tgz` 与 `nmr-0.1.0-preview.4-r3.tgz` 保持不动；r4 为新文件，不覆盖旧包。
