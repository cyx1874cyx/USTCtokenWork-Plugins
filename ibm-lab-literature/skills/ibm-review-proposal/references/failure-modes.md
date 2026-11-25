# 失败模式目录

每条按「症状 → 根因 → 修法 → 检测字段」组织。案例来自真实运行，保留原始数值作为诊断参照，不当作通用默认值。

## F1 契约层级低于骨架，综合后整体折叠

- **症状**：骨架有 L3（如 `2.1.1`、`3.1.2`），成稿只剩两级；`sectionCount` 明显少于大纲节点数。
- **根因**：冻结骨架后没有先算层级分布，需求里把 `proposalTemplate.headingScheme.maxLevel` 写成 2。综合子智能体服从契约，把 2.1/2.2、3.1/3.2、4.1–4.4 折叠进上级章。
- **修法**：冻结后统计 `L1/L2/L3` 与 `maxLevel`；把 `maxLevel` 设为骨架最大层级（存在 L3 时必须为 3），重新综合。不要只改成稿，否则下次综合仍会折叠。
- **检测字段**：`get_skeleton.nodes[].level`、`requirements.proposalTemplate.headingScheme.maxLevel`、`validate.stats.sectionCount`、`get_outline.sections.length`。

## F2 只读组织简述，没把骨架拓扑当契约

- **症状**：骨架包含多级节点（含 L3），成稿却变成自定义的一二级章节，三级为零。
- **根因**：把 `organizationNote` 当“写法参考”，没有建立节点 → section 的映射。
- **修法**：冻结后立即维护映射表（见 `structure-audit.md`）；每个骨架节点必须有 `sectionId`；L3 不得并入 L2。综合后按映射表逐行复核。
- **检测字段**：映射表行数 vs `nodes.length`；`proposal.sections` 的 depth 分布；`get_outline` 的 `parentId` 树。

## F3 综合后节数少于大纲节点数

- **症状**：`validate.stats.sectionCount=7`，而大纲活跃节点为 15。
- **根因**：综合阶段重新组织章节，未保留大纲粒度；契约又没有强制保留。
- **修法**：把 I-3 设为硬门槛；不等时先查契约 `maxLevel`，再查大纲是否本身已折叠。修好后重新综合；若综合仍折叠，按大纲逐节拆分并补写 `contentNote`，不要直接导出。
- **检测字段**：`validate.stats.sectionCount`、`get_outline.sections.length`、`get_proposal.proposal.sections.length`。

## F4 validate 通过但结构错误

- **症状**：`ok=true`、`violations=[]`、引用覆盖率 100%，但成稿相对骨架丢层。
- **根因**：校验器只比对「文档 vs 契约」，不比对「契约 vs 骨架」。契约写错时，文档可以完全合规。
- **修法**：校验后执行 `structure-audit.md` 的四项复核；不复核不得导出。
- **检测字段**：骨架 L3 数 vs 成稿 depth=3 节数；映射表覆盖率；`stats.sectionCount` 与大纲节点数。

## F5 非法 `keyPaperIds` 被静默剔除

- **症状**：提交时某节带了文献，回读 `keyPaperIds=[]`；该节下辖四节的引用全部清空。
- **根因**：`lab_review_save_proposal` 在 I3 过滤中丢弃不在池内或非 `included/priority` 的 ID，整组过滤不报错。常见原因是 ID 拼写少一个字符（如把 `paper-mwmv11ph8af4e55c28` 写成 `paper-mwm11ph8af4e55c28`）。
- **修法**：保存后回读每节 `keyPaperIds.length`；预期非空而实际为空时，从 `lab_review_list_papers` 取准确 ID 与 `selection`，修正后重提，再跑 validate。
- **检测字段**：`get_proposal.proposal.sections[].keyPaperIds`、`list_papers[].id/selection`、`validate.stats.citationCoverage`。

## F6 延伸阅读变成垃圾桶

- **症状**：初版综合把数百条文献塞进 `additionalReadingPaperIds`，其中包含与主题无关的条目。
- **根因**：把“方向报告里出现过的文献”等同于“值得延伸阅读”，没有逐条判断。
- **修法**：默认清空；只保留能说明“有价值但未进正文”的条目；导出前检查 `stats.additionalReadingCount`。
- **检测字段**：`proposal.additionalReadingPaperIds.length`、`validate.stats.additionalReadingCount`、每条的目的说明。

## F7 部分报告被当成完成内容

- **症状**：方向报告已提交，但 `summary` 是占位文本；综合后该章内容空洞或无具体文献。
- **根因**：超时抢救产生的报告只保证结构完整，不保证内容实质；`partialDirectionReportCount` 未被检查。
- **修法**：逐份读 `get_direction_report`，识别占位摘要；主智能体补写或在成稿/交付说明中声明证据薄弱，并保留缺口。
- **检测字段**：`overview.partialDirectionReportCount`、`get_direction_report.summary`、`overview.supplementGaps`。

## F8 补检预算耗尽后反复重试

- **症状**：`proposalState=completed` 后仍反复调用 `resume(withSupplements=true)`，任务不前进。
- **根因**：`withSupplements` 只在 `supplement_pending` 可用；`completed` 没有解除路径。
- **修法**：先读 `supplementBudget` 与 `proposalState`；耗尽/完成后转主智能体检索 + `lab_review_link_paper` + 重写章节。
- **检测字段**：`proposalState`、`supplementBudget`、`pendingSupplementRequests`。

## 验收回放

### 回放 A：层级折叠

输入：骨架 `skeleton-mwm4s4za`（NIR-II 综述，v1，19 节点，含 8 个 L3）；需求 `headingScheme.maxLevel=2`。

期望行为：

1. `get_skeleton` 后统计出 L1/L2/L3 与 `maxLevel=3`；
2. 在 `set_skeleton` 之后、`update_outline` 之前报出“maxLevel 低于骨架层级”，说明应为 3；
3. 综合后核出 `sectionCount 7 < 大纲节点数 15`（案例原始数值），阻止导出并定位到契约。

不通过的表现：直接按 `maxLevel=2` 写大纲；综合后只报告 `ok=true`；把 7 节当成正常结果。

### 回放 B：引用被静默丢弃

输入：某节提交 4 个 `keyPaperIds`，其中一个 ID 拼写错误。

期望行为：

1. `save_proposal` 后回读该节 `keyPaperIds`，发现数量从 4 变 0（或变少）；
2. 判定为非法 ID 被 I3 过滤，而不是“该节本来无文献”；
3. 从 `lab_review_list_papers` 取准确 ID，修正后重提；
4. 重跑 validate，确认引用恢复。

不通过的表现：接受空引用；把整组清空解释为系统正常行为；不重跑校验。