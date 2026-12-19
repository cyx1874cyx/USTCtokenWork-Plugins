---
name: ibm-review-writing
description: Phase-2 fulltext review writing and editorial integration workflow for iBM Lab (writing-unit granularity → literature stratification & coverage ledger → prose-first drafting with [@paperId] anchors, summary tables, and figure-slot placeholders → two-stage editorial integration → export with companion reports) via lab_review_* tools. Use when writing, revising, or integrating a fulltext literature review.
---

# 全文综述写作与统稿：契约与检查点（Phase 2）

本 Skill 约束第二阶段（`stage=fulltext`）的分章深度撰稿、文献高覆盖消化、图表占位规划与两阶段统稿，避免“只引用少量文献”“分点过细像 proposal”“缺少图片占位”“跨章编号错位”。

## 五条硬不变量

| 编号 | 规则 | 检查点 | 违反时 |
| --- | --- | --- | --- |
| W-1 | 写作粒度不碎片化 | 检查大纲 L3 节；不足以撑起 ≥350 词的细节点标为 `writingMode: "merged_into_parent"` | 先用 `lab_review_update_outline` 调整 `writingMode`，再启动写作 |
| W-2 | 文献覆盖有账本 | 每章保存后回读 `revision.coverageLedger`；确认 `unaccountedPaperIds` 为空 | 补引或补充 `condensationNotes` 说明浓缩依据（`duplicate_route`/`superseded`/`off_focus`/`insufficient_data`） |
| W-3 | 深度与反 Proposal 腔 | 检查 `buildSuggestions` 无 `section_too_fragmented`、`section_under_length`；核心节含对比汇总表 | 合并碎节、补充机理/条件/定量对比与簇状引用 |
| W-4 | 图表占位规范 | 实质章节包含至少 1 个 ` ```figure-slot ` 块（`adapted_original` 或 `original_schematic`），且正文有 `Figure {id}` 呼应 | 补全图占位块与 `sourcePaperId`/`sourceFigure` 或构图要素 |
| W-5 | 统稿回读校验 | `lab_review_integrate` 后检查 `citationIntegrity.passed === true`、章节顺序按树形前序、无残余未解析 `[@...]` | 修正对应章节锚点或缺失引用后重新统稿 |

## 引用分级与锚点约定

- **正文锚点**：统一使用 `[@paperId]` 或簇状引用 `[@p1; @p2; @p3]`，不要手工写跨章数字 `[1][2]`；统稿阶段由系统确定性替换为全局连续编号 `[1]`、`[1,2]`、`[12-15]`。
- **角色分级**：
  - `anchor`（代表性精讲）与 `comparative`（定量/方法对比表）：**必须**完成全文精读或当前版本全文级证据提取；
  - `cluster_support`（背景/趋势簇状引用）：允许使用已核验且处于 `included/priority` 的摘要级文献（元数据诚实保留 `sourceLevel: "abstract"`），**严禁**用于支撑具体定量性能结论。

## 标准写作流程

1. **确认大纲与写作单元（W-1）**：调用 `lab_review_get_outline` 检查树深度与过细子节，必要时将细节点标记 `writingMode: "merged_into_parent"`，并为章节补齐 `targetLength`、`comparisonDimensions`、`requiredTables` 与 `figureQuota`。
2. **读取上下文与按需精读**：先用 `lab_review_get_context` 获取全量紧凑文献总览、证据卡与继承的 `directionReports` / `proposal.sections[].contentNote`；仅对 `anchor` 论文调用 `lab_review_read_paper_excerpts` 按需拉取原文与 SI 片段。
3. **分章深度撰稿**：
   - Prose-first：以连贯学术段落为主，避免问答式列表；禁止在每个小节套用“重要性→概览→未来展望”模板。
   - 高密度承载：组合使用精讲段落、Markdown 对比汇总表与簇状归类引用。
   - 图占位：在正文对应位置插入 ` ```figure-slot ` 围栏块（`adapted_original` 列出 `panels[].sourcePaperId` 与 `sourceFigure`；`original_schematic` 列出 `elements` 与 `designNotes`）。
4. **保存与账本核对（W-2 / W-3 / W-4）**：调用 `lab_review_save_section_revision` 提交正文、`citationRefs` 与 `condensationNotes`；回读 `coverageLedger` 与 `figureSlots`。
5. **两阶段统稿与导出（W-5）**：调用 `lab_review_integrate`（默认 `mode="editorial"`：Stage A 确定性组装 + Stage B 跨章去重/术语统一/碎节合并与无截断前言摘要结论；也可传 `mode="deterministic"` 快速组装）。随后调用 `lab_review_export`，同目录将独立产出 `coverage-ledger.md` 与 `figure-production-list.md` 伴随报告。
