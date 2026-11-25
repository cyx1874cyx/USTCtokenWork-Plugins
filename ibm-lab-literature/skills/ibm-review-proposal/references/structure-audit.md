# 结构复核（I-2 / I-3 / I-4）

## 为什么需要独立复核

`lab_review_validate_proposal` 的输入是「申请书文档」与「需求契约」：

- I1：`bibliographyPaperIds` ≡ `sections[].keyPaperIds` 的并集；
- I2：每条书目至少被一章引用；
- I3：章节引用只认池内 `included/priority` 论文；
- 版式：禁用语、字数窗、必备要素、占位语。

它**不读取** `skeletonSnapshot`。因此当契约本身写错（例如 `maxLevel=2`），综合阶段按契约折叠成两级，文档与契约 100% 一致，`ok=true`、`violations=[]`，但相对骨架已经丢失二三级节点。这不是校验器 bug，是校验范围边界；交付前必须补一次「契约 vs 骨架」的人工/机械比对。

## 一、冻结后先算骨架基线

在 `lab_review_set_skeleton` 回读成功后，记录：

```text
skeleton id/version:
nodeCount:
L1:
L2:
L3:
maxLevel:
warnings:
```

判定：

- `maxLevel = max(node.level)`；`L1+L2+L3 == nodeCount`。
- 若层级序列出现 `1 → 3` 跳级，先看 `meta.warnings`；不能确认父子关系时让用户确认，不要自行压平。
- `L3 > 0` 时，`headingScheme.maxLevel` 必须是 3；`L2 > 0` 时至少为 2。

## 二、大纲映射表

提交大纲前完成下表；提交后逐行回填 `sectionId` 并复核。

| skeletonNodeId | originalTitle | level | sectionId | sectionTitle | depth | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
|  |  | 1 |  |  | 1 |  |
|  |  | 2 |  |  | 2 |  |
|  |  | 3 |  |  | 3 |  |

通过条件：

1. 行数 == 骨架节点数。
2. 每行 `sectionId` 非空，且该 section 在最新 `get_outline` 中存在。
3. `depth == level`（或用户书面同意的显式偏差，记录在备注）。
4. 没有任何 L3 的 `sectionId` 指向其父级 L2 的 ID（即“并入上级”）。
5. 新增的本课题章节可以存在，但不能挤掉骨架节点；若确需新增，单独列出并说明理由。

若用户明确要求删除某个骨架节点：不要静默删。先让用户确认，并把“删除哪个节点、为什么”写进任务需求或该章 `organizationNote`，复核时按“用户批准偏差”处理。

## 三、综合后的四项复核

### 1. 层级分布

从 `proposal.sections` 提取每节的 depth（`sectionId` 对应大纲的 `parentId` 链，或使用导出契约里的 `depth`）：

- `count(depth=3)` 应等于骨架 L3 数（减去已批准删除）；
- `maxDepth` 应等于骨架 `maxLevel`；
- 若 `maxDepth` 变小，先查 `requirements.proposalTemplate.headingScheme.maxLevel`。

### 2. 节点落点

用第二节的映射表核对最终 `proposal.sections`：

- 每个骨架节点仍有对应 section；
- 标题可以润色，但语义与层级不退化；
- 综合阶段新增的章节不改变骨架节点的落点。

### 3. 节数守恒

```text
validate.stats.sectionCount
  == get_outline.sections（活跃节点）.length
  == get_proposal.proposal.sections.length
```

三者任一不等即为折叠或漏综合。注意：`validate.stats.sectionCount` 只统计申请书章节；如果大纲有节点没有对应 section，它不会报错。

### 4. 引用与密度

- 每节 `keyPaperIds.length` 与预期比较；预期 >0 而实际 =0，按 I-5 查非法 ID。
- 骨架中承担“分类导引”的节点可以少引，但不能全章 0 引且无说明。
- 低于默认密度（≥3）时，理由必须能被用户看到。

## 四、I-5：非法 ID 的静默过滤

`lab_review_save_proposal` 在写入时执行 I3：章节 `keyPaperIds` 只保留池内 `included/priority` 论文。拼错一个字符、或论文仍为 `pending/excluded`，都会被过滤，且不会让整次保存失败。

因此每次保存后：

1. 回读 `lab_review_get_proposal`；
2. 对每个编辑节比较提交前意图与回读的 `keyPaperIds`；
3. 数量减少或为 0 时，用 `lab_review_list_papers` 查准确 `id`、`selection`、`sectionIds`；
4. 修正 ID 或先调整筛选状态，再重提；
5. 重跑 `validate`，确认 `citationCoverage` 恢复。

不要用“该节本来就没有文献”解释回读为空；先证明池里确实没有可用文献。

## 五、复核输出格式

每次交付前给用户一段简短复核结果：

```text
骨架：<name>@<version>，节点 <n>（L1/L2/L3=a/b/c），maxLevel=<m>
契约：headingScheme.maxLevel=<m'>
大纲：<n> 节，深度 <d>，映射覆盖 <n>/<n>
成稿：<n> 节，深度 <d>，L3 <c>
校验：ok=<bool>，violations=<k>，citationCoverage=<x>
偏差：<无 / 列出用户批准的删减或合并及理由>
```

只要「骨架 vs 成稿」的节点数或 L3 数不一致，且没有用户批准的偏差记录，就不能宣称结构正确。