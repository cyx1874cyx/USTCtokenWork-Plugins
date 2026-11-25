---
name: ibm-review-proposal
description: Phase-1 review-proposal workflow for iBM Lab (requirements → skeleton freeze → outline mapping → work packages → direction reports → synthesis → validation → export) via lab_review_* tools, with hard invariants and read-back checkpoints for hierarchy folding and citation loss. Use when the user asks to 写/完善综述申请书、按范文骨架组织大纲、检查大纲与骨架一致性、修复申请书结构折叠或章节引用丢失, or when a lab_review_* review is in the proposal stage.
---

# 综述申请书流程：契约与检查点

本 Skill 不是操作教程，而是**约束集 + 检查点**。流程顺序通常不会错；真正会出错的是几处需要主动判断的地方：骨架层级被契约降级、骨架节点没有落点、综合阶段把大纲折叠、校验通过但结构错误、非法文献 ID 被静默剔除。每个检查点都写成「读 X 字段，与 Y 比较」。

## 何时使用 / 何时不用

使用：
- 从零生成综述申请书（Phase 1），或继续推进已有申请书任务；
- 用户要求“按这份范文的章节组织写”，需要冻结并使用骨架；
- 综合后怀疑结构被折叠、章节引用丢失，需要定位与修复。

不用：
- 全文写作（Phase 2）：本 Skill 只覆盖到申请书导出；
- 只提取/检查范文骨架：先走「模板管理 → 综述骨架参考」的上传提取流程；
- 修改版式模板：版式由 `proposalTemplate` 与模板管理负责，不与骨架混用。

## 五条硬不变量

| 编号 | 规则 | 检查点（可机器核验） | 违反时 |
| --- | --- | --- | --- |
| I-1 | 契约层级不得低于骨架层级 | 冻结后统计 `max(node.level)`；`requirements.proposalTemplate.headingScheme.maxLevel` 必须 `>=` 该值 | 先用 `lab_review_update_requirements` 修正 `maxLevel`，再重做大纲与综合 |
| I-2 | 骨架每个节点都要有落点 | 建映射表 `skeletonNode → sectionId`；映射行数 == 骨架节点数；每个 L3 节点对应 depth=3 的 section | 不得综合；先补/改大纲 |
| I-3 | 综合后节数 == 大纲节点数 | `validate.stats.sectionCount` == `get_outline` 活跃节点数 == `proposal.sections.length` | 判定为折叠；修契约或大纲后重新综合 |
| I-4 | 校验通过 ≠ 结构正确 | 校验器只比对「文档 vs 契约」，必须再比对「契约 vs 骨架」（见“结构复核”） | 不得因 `ok=true` 直接导出 |
| I-5 | 提交后必须回读 | `lab_review_save_proposal` 后读回每节 `keyPaperIds.length`；预期 >0 而实际 =0，即非法 ID 被静默剔除 | 从 `lab_review_list_papers` 取准确 ID 后重提 |

注意：本 Skill 用带连字符的 `I-1…I-5` 表示工作流不变量；校验器 `violations[].rule` 与保存期状态守恒用的是无连字符的 `I1/I2/I3`，含义不同，不要混读。

## 流程与检查点

逐步的字段级核对表见 [references/workflow-checkpoints.md](references/workflow-checkpoints.md)。主流程与不可跳过的回读：

1. `lab_review_get`：确认 `stage=proposal`、当前 `revision`、是否已有冻结骨架/已有申请书。不要在已有成稿上无理由重跑。
2. `ask_user_question`：只问会改变结果的问题（主题/目的、时间范围、纳入排除、语言方案、目标字数、引用格式、语域/目标期刊）。已有字段不重复问；合并成一次提问。
3. `lab_review_update_requirements` + `lab_review_rename`：写入需求与标题。**先算骨架层级，再写 `headingScheme.maxLevel`**。回读 `lab_review_get` 核对 `maxLevel`、`proposalTemplate`、`proposalTemplateRef`、`requirementsVersion`。
4. `lab_review_list_skeletons` → `lab_review_get_skeleton`：读取节点 `level/title/originalTitle/organizationNote/sourceRef`，计算 L1/L2/L3 分布与 `maxLevel`；同时读 `warnings`。没有可用骨架时，让用户上传范文提取，不手工编造骨架。
5. `lab_review_set_skeleton`：冻结所选 `id@version`。用 `lab_review_get_skeleton`（不传 id）回读，确认 `frozen=true`、节点数与层级与预览一致。冻结后模板改版不影响本任务。
6. `lab_review_update_outline`：按骨架拓扑建章节，先写映射表再提交。每个骨架节点一个 section；`organizationNote` 重写为本课题的展开方式，不照抄范文。回读 `outlineVersion`、活跃 section 数、树深度、映射覆盖率。
7. `lab_review_plan_work_packages`：每个 section 至少被一个包覆盖；依赖无环；`sectionIds` 逐字取自 `lab_review_get_outline` 返回的 `sections[].id`；工具参数必须是严格 JSON（禁止 `.replace()` 等表达式或函数调用）。粒度守卫触发时按报错列出的关键词删减/合并 scope 后重提，不要原样重试；仍不聚焦则拆包。回读 `list_work_packages` 核对覆盖与状态。
8. `lab_review_start`：启动后轮询 `lab_review_overview` 与 `list_direction_reports`。只认持久化字段，不用模型估计进度。超时/部分报告的处理见 judgment-defaults。
9. `lab_review_synthesize_proposal`：要求 ≥1 份已提交报告且无进行中工作包。综合后立即核对 I-3，再做结构复核。
10. `lab_review_validate_proposal`：读 `ok/violations/stats`；`violations` 为空不等于结构正确，必须执行 I-4 的结构复核。
11. `lab_review_save_proposal`（需要编辑时）：只允许 `sectionId/title/contentNote/keyPaperIds` 等受支持字段。保存后执行 I-5 回读。
12. `lab_review_export_proposal`：导出后核对 `succeeded/failed`、`exports[].filePath/contentHash`、`contractPath` 存在；导出不重检索。

## 结构复核（I-4）

校验器的盲区：它比对的是「申请书文档 vs 需求契约」。如果契约本身写错（例如 `maxLevel=2`），文档可以 100% 合规、`ok=true`、0 违例，但相对骨架已经丢层。

校验通过后按顺序做四项比对：

1. **层级分布**：骨架的 L1/L2/L3 数量 vs 最终 `proposal.sections` 的 depth 分布。L3 数量必须一致（用户书面同意删减的除外）。
2. **节点落点**：逐行核对映射表，每个骨架节点都有对应 section；L3 不得被并入 L2。
3. **节数守恒**：`stats.sectionCount` == 大纲活跃节点数；不等就是折叠。
4. **引用与密度**：每节 `keyPaperIds.length` 与预期比较；0 而预期非 0 时按 I-5 查非法 ID。

任何一项失败：按「契约 → 大纲 → 申请书」的顺序修，修完重跑受影响的后续检查点，而不是只重跑 validate。

## 判断类默认取向

- **每节文献密度**：默认 ≥3；低于 3 必须写明原因（例如命中仅 5 条、其中 2 条为会议摘要），不得静默留 1 篇。
- **`additionalReadingPaperIds`**：默认空或极小；每条都要能说明“为什么不进正文”。出现数百条视为垃圾桶信号，先清理再导出。
- **会议级证据**：是否收录由用户决定；一旦收录，正文必须标注证据等级，且不得用于支撑定量性能结论。
- **补检预算**：`withSupplements` 仅在 `supplement_pending` 可用；一旦 `completed` 就没有解除路径。预算耗尽后不要反复重试系统恢复，改走「主智能体自行检索 + `lab_review_link_paper` 入池 + 重写对应 section」。
- **部分报告**：超时抢救产生的 `summary` 可能是占位文本，不能当作内容基线；要么由主智能体补写，要么在成稿中显式声明该章证据薄弱。
- **事实与观察分开**：不要把本次运行的字数窗、层级比例、节点数写成通用规则；区分「本次取舍」与「普遍规律」。

## 自我纠正协议

1. **在固定检查点检测**：冻结后、写大纲后、综合后、validate 后、save 后。检查点之外不凭感觉改结构。
2. **先陈述违反项与证据**：指出违反 I-1…I-5 中的哪一条，并给出字段值（例如 `maxLevel=2 < skeletonMax=3`、`sectionCount=7 < outline=15`）。
3. **按层级修复**：契约错误改契约；大纲错误改大纲；申请书错误改申请书。不要在错误契约上反复重综合碰运气。
4. **修完重跑下游检查**：改了契约要重综合；改了大纲要重规划工作包；改了章节引用要重新 validate 并回读。
5. **向用户说明偏差**：改了什么、为什么、还剩什么风险。禁止只用 `ok=true` 宣称完成。

## 失败模式速查

| 症状 | 根因 | 修法 |
| --- | --- | --- |
| 综合后只剩两级、`sectionCount` 变少 | `maxLevel` 低于骨架层级 | 提升 `maxLevel`，重新综合，核对 I-3 |
| 骨架 L3 在成稿中消失 | 只读了 `organizationNote`，没把拓扑当契约 | 建映射表，按 I-2 补 section |
| `ok=true` 但结构仍错 | 校验器只比文档 vs 契约 | 执行 I-4 四项比对 |
| 某节 `keyPaperIds` 回读为 `[]` | 非法 ID 被保存期状态守恒（`I3`）静默过滤 | 从 `list_papers` 取准确 ID 重提 |
| `additionalReadingPaperIds` 数百条 | 综合把无归属文献倒入延伸阅读 | 清零后逐条解释，或删除无关项 |
| 部分报告直接进成稿 | 占位 `summary` 被当成内容 | 主智能体补写或声明证据薄弱 |

完整案例（症状 → 原因 → 修法 → 检测字段）见 [references/failure-modes.md](references/failure-modes.md)。

## 验收回放

- **场景 A**：骨架 19 节点（L1/L2/L3 = 5/6/8），需求里 `headingScheme.maxLevel=2`。期望在 `set_skeleton` 之后、`update_outline` 之前就报出“maxLevel 低于骨架层级”，给出应为 3 的理由；综合后核出 `sectionCount < 大纲节点数` 并阻止导出。
- **场景 B**：某节 `keyPaperIds` 提交后回读为 `[]`。期望识别为“ID 非法被静默丢弃”，而不是“该节本就无文献”，并从文献池取准确 ID 修复。

## 资源

- [references/workflow-checkpoints.md](references/workflow-checkpoints.md)：逐工具字段核对表、状态机、等待与超时、补检路径、导出核对。
- [references/structure-audit.md](references/structure-audit.md)：映射表模板、层级统计方法、I-4 审计算法、validator 盲区说明。
- [references/judgment-defaults.md](references/judgment-defaults.md)：文献密度、延伸阅读、会议证据、补检预算、部分报告、事实/观察分离。
- [references/failure-modes.md](references/failure-modes.md)：真实故障目录与验收回放。