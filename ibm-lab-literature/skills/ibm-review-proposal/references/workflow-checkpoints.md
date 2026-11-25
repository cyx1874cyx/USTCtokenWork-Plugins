# 流程字段核对表

只列「要读哪些字段、与什么比较、失败怎么办」。参数表以当前工具 schema 为准，这里不复述参数定义。

## 0. 任务与状态

| 步骤 | 工具 | 必须读取 | 通过条件 | 失败动作 |
| --- | --- | --- | --- | --- |
| 读取任务 | `lab_review_get` | `stage`、`revision`、`requirements`、`requirementsVersion`、`skeletonRef/skeletonSnapshot`、`proposalState` | `stage=proposal`；明确是否已有成稿 | 阶段不符则不要走本流程 |
| 读取概览 | `lab_review_overview` | `runStatus`、`proposalState`、`outlineVersion`、`workPackageStatusDistribution`、`submittedDirectionReportCount`、`partialDirectionReportCount` | 与下一步意图一致 | 已有 `completed` 成稿时先确认是否重做 |
| 新建任务 | `lab_review_create` | `reviewId` | 仅在无任务时创建 | 不要重复建任务 |

`expectedRevision` 只在工具支持时传，并且必须来自最近一次读取，不能凭记忆填写。

## 1. 需求与版式契约

| 检查 | 字段 | 通过条件 |
| --- | --- | --- |
| 需求写入 | `requirements.topic/purpose/timeRange/languages/languagePlan/targetLength/citationFormat/styleRegister/targetJournal/voice` | 与用户确认一致；未确认项不臆造 |
| 版式契约 | `requirements.proposalTemplate.headingScheme.style/maxLevel` | `style=decimal`；`maxLevel >= 骨架最大层级` |
| 版式来源 | `requirements.proposalTemplateRef.id/version` | 使用模板管理里的申请书模板时必须写；纯自定义为 `null` |
| 字数窗 | `proposalTemplate.perSection.wordBudget` | 与用户目标一致；不把本次运行的经验值当默认 |
| 版本 | `requirementsVersion`（写入后回读 `lab_review_get`） | 比写入前递增 |

`proposalTemplate` 是版式契约，`skeletonSnapshot` 是章节拓扑契约。两者分别写入、分别核验，不能互相替代。

## 2. 骨架读取与冻结

| 检查 | 字段 | 通过条件 |
| --- | --- | --- |
| 列表 | `skeletons[].id/version/name/docType/nodeCount` | 用户明确选定版本 |
| 节点 | `skeleton.nodes[].id/title/originalTitle/level/organizationNote/sourceRef` | 节点数 >0；`level` 只含 1–3 |
| 层级分布 | 自行统计 L1/L2/L3 数量与 `maxLevel=max(level)` | 记录到工作记录；`maxLevel` 用于 I-1 |
| 告警 | `skeleton.meta.warnings[]` | 逐条阅读；层级不确定的告警必须先解决或让用户确认 |
| 冻结回读 | `lab_review_get_skeleton`（不传 id）→ `frozen`、`skeleton.nodes` | `frozen=true`；节点数与层级与预览完全一致 |

冻结后如果用户改选骨架：重新冻结，并重新检查大纲映射；旧大纲可能不再满足 I-2，不能静默沿用。

## 3. 大纲与映射

先读 `lab_review_get_outline`，拿 `outlineVersion` 与现有 `sections`。

| 检查 | 字段 | 通过条件 |
| --- | --- | --- |
| 版本 | 返回的 `outlineVersion` | 比提交前递增；后续工作包必须引用该版本 |
| 节点数 | 活跃 `sections` 数量 | == 映射表行数 == 骨架节点数 |
| 树深度 | `parentId` 链深度 | 最大深度 == 骨架最大层级 |
| 落点 | 每个骨架节点对应 `sectionId` | 无遗漏；L3 不得并入 L2 |
| 内容 | `organizationNote` | 已改写为本课题的展开方式，不是范文原文 |

映射表建议直接用两列文本维护：`skeletonNodeId | originalTitle | level | sectionId | sectionTitle`。只要有一行 `sectionId` 为空，就不得进入工作包规划。

## 4. 工作包

| 检查 | 字段 | 通过条件 |
| --- | --- | --- |
| 创建返回 | `created[]` 的 `id/status/inputVersion` | 每包 `status=ready`、`inputVersion>=1` |
| 覆盖 | `list_work_packages[].sectionIds` 的并集 | 覆盖所有需要调研的 section |
| 依赖 | `dependencies` | 指向已存在包；无环 |
| 粒度 | `scope/questions/taskType`；报错中的 `keywordCount/keywords` | 未触发粒度守卫；触发时按列出的关键词删减/合并 scope 后再提交（必要时拆包），不原样重试 |
| 参数格式 | 工具参数原文；`sectionIds` | 严格 JSON，无 `.replace()` 等表达式/函数调用；`sectionIds` 逐字取自 `get_outline` 的 `sections[].id` |
| 版本 | `outlineVersion` | 与创建时提交的一致 |

## 5. 运行、超时与部分报告

`lab_review_start` 返回 `runStatus/phase/revision`。之后以 `lab_review_overview` 为准，不要用模型估计百分比。

| 字段 | 含义 | 检查 |
| --- | --- | --- |
| `runStatus` | 任务状态 | 终态前不要宣称完成 |
| `workPackageStatusDistribution` | 各状态包数 | 与 `workPackageCount` 对上 |
| `failedWorkPackages[]` | 失败/阻塞包及错误 | 逐包读 `error.code/message`；区分暂时错误与恒失败 |
| `consecutiveTimeouts` | 连续超时计数 | 接近预算时停止重试，转为人工兜底 |
| `submittedDirectionReportCount` | 已提交报告数 | 与工作包数比较，判断是否齐备 |
| `partialDirectionReportCount` | 部分报告数 | >0 时，相关 `summary` 不能当内容基线 |
| `supplementBudget` | 补检轮次/墙钟/失败包预算 | 预算耗尽后不再尝试系统恢复 |
| `pendingSupplementRequests` | 待恢复补检建议 | 仅在 `supplement_pending` 有意义 |
| `supplementGaps` | 定稿缺口 | 导出前必须向用户说明 |

超时处理顺序：

1. 再读一次 `overview`，确认不是展示延迟。
2. 有可自愈的失败包时，等待退避后由调度重派；不要手动高频重建工作包。
3. 报告不齐且预算允许补检：仅在 `supplement_pending` 用 `lab_review_resume(withSupplements=true)`。
4. 预算耗尽或 `completed` 后：不要反复重试；转「主智能体自行检索 → `lab_review_link_paper` 入池 → 重写对应 section」。
5. 部分报告：读 `lab_review_get_direction_report` 核对 `summary` 是否为占位文本；占位则补写或声明证据薄弱。

## 6. 综合

`lab_review_synthesize_proposal` 的前置条件：≥1 份已提交方向报告，且没有 `running/ready/pending` 的工作包。返回 `triggered=true`、`submittedReportCount`、`proposalState=synthesizing`。

综合后：

1. 轮询 `lab_review_get` 或 `lab_review_overview`，直到 `proposalState` 为 `completed`、`reports_ready`、`supplement_pending` 或出现 `proposalError`。
2. 读 `lab_review_get_proposal` 取 `proposal.sections`、`bibliographyPaperIds`、`additionalReadingPaperIds`、`proposalTemplate`。
3. 读 `lab_review_get_outline` 取活跃节点数。
4. 立即检查 I-3：`proposal.sections.length == 大纲活跃节点数`。
5. 执行 `structure-audit.md` 的四项复核。

`proposalState` 语义：`researching`（方向调研中）、`synthesizing`（综合中）、`supplement_pending`（等待决定补检）、`supplementing`（补检中）、`exporting`（导出中）、`completed`（完成）。`proposalError` 非空时先读错误码与消息，再决定重综合还是修输入。

## 7. 校验

`lab_review_validate_proposal` 返回：

| 字段 | 检查 |
| --- | --- |
| `ok` | `true` |
| `violations[]` | 空；非空时按 `rule`（I1/I2/I3/forbiddenLabel/placeholder/wordBudget/requiredElement）逐条修 |
| `stats.sectionCount` | == 大纲活跃节点数（I-3） |
| `stats.bibliographyCount` / `citedPaperCount` / `citationCoverage` | 覆盖率应为 1；否则书目里有未被引用的条目 |
| `stats.additionalReadingCount` | 默认 0 或很小；异常大先清理 |
| `stats.wordCounts[]` | 有模板时逐节在 `wordBudget` 内 |

`ok=true` 只证明文档符合契约。随后必须做 I-4 结构复核；复核不通过时不能导出。

## 8. 编辑与保存

`lab_review_save_proposal` 是部分字段编辑，不触发检索或重综合。`sections` 每章只认 `sectionId/title/contentNote/keyPaperIds`，未知字段显式报错。

保存后必须回读：

1. `lab_review_get_proposal` 取最新 `proposal`。
2. 对每个编辑过的节比较 `keyPaperIds` 与提交值。
3. 预期非空而实际为 `[]`：判定为非法/非 included 的 ID 被过滤；用 `lab_review_list_papers` 读取准确 `paperId` 与筛选状态后重提。
4. 检查 `bibliographyPaperIds` 是否等于章节引用并集；不等时工具通常会拒绝并列出差集，按差集修。

## 9. 导出

`lab_review_export_proposal` 返回 `directory`、`contractPath`、`exports[]`、`succeeded/failed`。

| 检查 | 通过条件 |
| --- | --- |
| `failed` | 为空；非空按格式逐项重试（只重导出，不重检索） |
| `exports[].status` | `succeeded` |
| `exports[].filePath/contentHash/bytes` | 存在且非空 |
| `contractPath` | 存在；`proposal-contract.json` 中的 `sections/bibliography/validation` 与当前申请书一致 |
| 版本 | 导出记录绑定的 `proposalId` 是当前版本，不是旧草案 |

导出后向用户报告：产物路径、格式、节数、书目数、缺口/延伸阅读情况，以及仍未解决的告警。