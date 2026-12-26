/**
 * iBM Lab 文献综述 — 模型工具（M00 冻结工具面）。
 *
 * 主智能体与章节子智能体都经这些工具读写同一领域服务 labLiteratureTasks，
 * 不直接编辑共享存储。工具名 lab_review_*；execute 解析课题后调用 camelCase 服务方法。
 * 子智能体可用工具集见 worker-adapter.js REVIEW_WORKER_TOOLS。
 */

import { defineTool } from "@deepseek-ai/dsh-tools";
import { resolveToolProjectId } from "dsh-lab-agent/project-context";

function lossless(value) { return JSON.parse(JSON.stringify(value)); }

function reviewService(ctx) {
	const service = ctx.get("labLiteratureTasks");
	if (!service) throw new Error("文献综述插件未安装或未启用");
	return service;
}

const RENDER = { schema: { type: "object", additionalProperties: true }, render: (_args, value) => [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] };

/** [工具后缀, 服务方法, 描述, 参数]。projectId 统一注入。 */
const TOOL_SPECS = [
	["rename", "reviewRename", "根据科研助手对话中明确的主题更新综述标题。", { reviewId: { type: "string", required: true }, title: { type: "string", required: true }, expectedRevision: { type: "number" } }],
	["get_outline", "reviewGetOutline", "读取已提交的大纲、章节 ID 和大纲版本，在对话中规划或修改时先读取。章节含 organizationNote（用户确认的“本章如何展开”）。", { reviewId: { type: "string", required: true } }],
	["list_skeletons", "reviewListSkeletons", "列出模板管理中已保存的「综述骨架参考」版本（id/version/名称/文档类型/节点数）。只在用户要按范文组织大纲时使用；骨架是规划输入，不限制申请书或全文版式。", { projectId: { type: "string" } }],
	["get_skeleton", "reviewGetSkeleton", "读取综述骨架内容：id/version 读取模板库版本（预览，不改任务）；不传 id 时读取本任务已冻结的骨架快照。返回节点原标题、层级、organizationNote（组织简述）与转换文本段落定位。", { reviewId: { type: "string" }, id: { type: "string" }, version: { type: "string" } }],
	["set_skeleton", "reviewSetSkeleton", "为综述任务选择/清除综述骨架参考并冻结版本快照（清除传 clear=true）。只记录规划输入，不改大纲、不启动检索；之后仍由用户确认 organizationNote 写入。", { reviewId: { type: "string", required: true }, id: { type: "string" }, version: { type: "string" }, clear: { type: "boolean", description: "true = 清除当前骨架参考" }, expectedRevision: { type: "number" } }],
	["list_work_packages", "reviewListWorkPackages", "读取已分派的研究工作包，避免重复分派，在科研助手中解释实际进度。每包附最新 runId/runStatus/leaseUntil/sessionId，可直接用于 submit_work_package（无需从取消回执挖 runId）。", { reviewId: { type: "string", required: true } }],
	["set_paper_selection", "reviewSetPaperSelection", "按标题和摘要筛选文献；仅 included/priority 会进入用户待获取清单与申请书章节引用（I3）。设为 excluded 会同时解除该论文的全部章节用途。支持批量：paperIds 一次提交多篇（同一 selection/理由）；单篇用 paperId。保存具体理由，筛选由你在对话中完成。", { reviewId: { type: "string", required: true }, paperId: { type: "string", description: "单篇论文编号；批量改用 paperIds" }, paperIds: { type: "array", description: "批量论文编号数组（与 paperId 二选一）" }, selection: { type: "string", required: true, description: "pending/included/excluded/priority" }, selectionReason: { type: "string" }, expectedRevision: { type: "number", description: "仅单篇 paperId 时可用；校验论文自身 revision" } }],
	["get_download_list", "reviewGetDownloadList", "读取智能体筛选后待用户获取的论文，向用户说明所需全文与补充材料。下载由人工完成。", { reviewId: { type: "string", required: true } }],
	["material_backlog", "reviewMaterialBacklog", "汇总项目内全文综述仍缺正文/补充材料的论文与等待全文的章节工作包（含 bundleId、来源链接、材料状态、所属综述与等待工作包）。用于向用户说明批量补全入口；reviewId 省略时跨全部全文综述。", { reviewId: { type: "string", description: "限定单个综述；省略为项目级汇总" } }],
	["batch_skip_materials", "reviewBatchSkipMaterials", "批量摘要降级：把用户确认暂不可得的论文标记 skipped（skip=true，不再重复索要）或 unavailable（skip=false），登记 material_missing 缺口，并把受影响且仍在 waiting_material 的章节工作包复位 ready 继续写作。仅在全文写作阶段可用；后续获得全文仍可上传覆盖。", { reviewId: { type: "string", required: true }, paperIds: { type: "array", required: true, description: "论文编号数组" }, reason: { type: "string", description: "降级原因，默认“全文暂不可得，采用摘要级证据继续写作”" }, skip: { type: "boolean", description: "true=用户明确跳过；false=暂不可得但保留" } }],
	["list_revisions", "reviewListRevisions", "读取章节正文版本元数据（提交哈希、引用锚点、输入版本），在科研助手中讨论某一部分正文；正文文本经 read_section_body 读取。", { reviewId: { type: "string", required: true }, sectionId: { type: "string" }, authorType: { type: "string" } }],
	["read_section_body", "reviewReadSectionBody", "读取章节当前正文 Markdown（git 跟踪文件为唯一正文来源）；sectionId 省略时读取整合全文。", { reviewId: { type: "string", required: true }, sectionId: { type: "string" } }],
	["create", "reviewCreate", "新建文献综述任务：保存用户主题与原始需求，绑定独立综述会话。返回 reviewId。stage 缺省 proposal（先生成综述申请书，无需全文 PDF）；fulltext 为全文写作阶段（第二阶段/旧任务）。", { title: { type: "string" }, rawRequest: { type: "string", required: true, description: "用户研究主题与需求原文" }, sessionId: { type: "string" }, stage: { type: "string", description: "proposal（默认，申请书）或 fulltext（全文）" } }],
	["get", "reviewGet", "读取综述任务详情、需求、阶段与运行状态。", { reviewId: { type: "string", required: true } }],
	["overview", "reviewOverview", "读取综述可验证统计：去重论文数、已备全文数、完成章节数、未解决问题数；申请阶段附 proposalState/proposalFrozen/supplementBudget（轮次/墙钟/失败包/连续超时预算）、pendingSupplementRequests（自动派发失败待恢复的补检建议）、supplementGaps（定稿缺口）。", { reviewId: { type: "string", required: true } }],
	["update_requirements", "reviewUpdateRequirements", "更新需求卡片，保存 revision 与变更记录。patch 允许字段：topic/purpose/timeRange{from,to}/inclusion/exclusion/languages/targetLength/comparisonDimensions/citationFormat/notes/styleRegister(general|journal|thesis)/targetJournal/voice/languagePlan{draft,final,submission}/openAccessOnly/proposalTemplate/proposalTemplateRef。语言组合（如中文定稿+英文投稿）用 languagePlan，例如 {draft:\"中文\",final:\"中文\",submission:\"English\"}。版式需求放结构化字段 proposalTemplate：{headingScheme:{style:\"decimal\",maxLevel:1|2|3},perSection:{wordBudget:[min,max],requiredElements:[...]},citation:{style:\"superscript\"|\"inline\"},referenceStyle:\"vancouver\"|\"numeric-with-doi\",forbiddenLabels:[...]}，null 表示无模板；不要用 notes 描述版式。版式来自模板管理的申请书模板时同时写 proposalTemplateRef:{id,version?} 溯源（null=无模板/纯自定义）。未知字段会被拒绝。", { reviewId: { type: "string", required: true }, patch: { type: "object", additionalProperties: true, required: true }, expectedRevision: { type: "number", description: "综述任务 revision" }, note: { type: "string" } }],
	["update_outline", "reviewUpdateOutline", "编辑章节树：新增/删除/移动/拆分/合并章节。章节字段名：title/goal/questions/organizationNote/scope/comparisonDimensions/targetLength/searchTopics/parentId/order（不是 objective/boundaries）。organizationNote 记录用户确认的“本章内容如何展开”，供工作包与申请书综合使用。全文阶段内容字段变化会清除该章文献选用关联并重置模块绑定，需重新检索建夹；申请阶段内容迭代保留文献关联与方向报告（合并把来源章文献关联转移到目标章），不强制重检索。expectedRevision 校验综述任务 revision；expectedOutlineVersion 校验大纲版本（独立）。", { reviewId: { type: "string", required: true }, operations: { type: "array", required: true, description: "操作对象数组：{op:add|update|delete|restore|move|split|merge, sectionId, patch|fields|...}；update 的 patch 键必须是章节字段名" }, expectedRevision: { type: "number", description: "综述任务 revision（非 outlineVersion）" }, expectedOutlineVersion: { type: "number", description: "大纲版本（get_outline 返回）" } }],
	["set_section_folder", "reviewSetSectionFolder", "为章节创建或复用精读文件夹并绑定：folderName 新建/复用同名文件夹，folderId 绑定已有文件夹。文件夹由智能体按模块创建，人工在检索面板筛选文献入夹；前端据此打开模块精读列表。", { reviewId: { type: "string", required: true }, sectionId: { type: "string", required: true }, folderName: { type: "string" }, folderId: { type: "string" } }],
	["plan_work_packages", "reviewPlanWorkPackages", "按大纲生成研究工作包，关联一个或多个章节，定义输出要求与依赖。每个工作包允许字段：id/title/objective/questions/scope/sectionIds/dependencies/priority/outputRequirements/taskType（依赖字段名是 dependencies，不是 dependsOn）。taskType=direction（方向调研，默认）或 comparison（同类综述对比）；申请阶段每个工作包产出一份方向调研报告。粒度守卫：scope 关键词>12（按空格/逗号切分并去重计数，复合术语用连字符）、覆盖研究手段族>3 或问题>6 会被拒绝，命中时报错会列出已计入的关键词，按列表删减或合并后再提交，不要原样重试；仍不聚焦则拆分为聚焦单一问题/手段的小包（防单包超时）。参数必须是严格 JSON 文本：sectionIds 逐字复制 lab_review_get_outline 返回的章节 id，不要凭记忆改写，也不要在参数里使用 .replace() 等表达式或函数调用。修改已有工作包用 update_work_package，删除用 delete_work_package。", { reviewId: { type: "string", required: true }, outlineVersion: { type: "number" }, workPackages: { type: "array", description: "工作包定义数组；sectionIds 必填且至少一个章节" } }],
	["update_work_package", "reviewUpdateWorkPackage", "修改已有工作包：title/objective/questions/scope/sectionIds/dependencies/priority/outputRequirements/taskType。结构字段（sectionIds/questions/scope/taskType）变化会置 stale 并递增 inputVersion。expectedRevision 校验工作包自身 revision。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string", required: true }, patch: { type: "object", additionalProperties: true, required: true }, expectedRevision: { type: "number", description: "工作包 revision（list_work_packages 返回）" } }],
	["delete_work_package", "reviewDeleteWorkPackage", "删除工作包（软删除）：运行中的子智能体一并取消；章节、论文与证据不受影响。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string", required: true }, expectedRevision: { type: "number" } }],
	["start", "reviewStart", "启动综述并行执行。", { reviewId: { type: "string", required: true } }],
	["start_fulltext", "reviewStartFulltext", "申请书定稿后进入全文写作（一次性转场）：保存目标字数/语言计划/目标期刊/引用格式，继承文献池与已提交方向报告映射到章节，按大纲初始化全文写作工作包并启动调度。仅 proposal 阶段且 proposalState=completed、申请书已生成时可用；重复调用会被拒绝。", { reviewId: { type: "string", required: true }, config: { type: "object", additionalProperties: true, description: "targetWordCount(500–500000 整数)/languagePlan{draft,final,submission}/targetJournal/citationFormat；缺省沿用需求卡" }, expectedRevision: { type: "number", description: "综述任务 revision" } }],
	["pause", "reviewPause", "暂停综述：不启动新工作，运行中工作包置 paused，运行中步骤在安全点保存。", { reviewId: { type: "string", required: true } }],
	["resume", "reviewResume", "继续综述：回收暂停期间的运行，调度就绪步骤。申请书补检：正常缺口由综合流水线自动派包；仅当自动派发失败、状态回退 supplement_pending 时，本工具作为人工恢复入口——withSupplements=true 重试建包（受轮次/墙钟/失败包预算约束）；withSupplements=false 或缺省则带缺口直接定稿导出。其他状态下 withSupplements 会被拒绝。", { reviewId: { type: "string", required: true }, withSupplements: { type: "boolean", description: "仅自动派发回退 supplement_pending 时可用：true 重试补检，false/缺省带缺口定稿" } }],
	["cancel", "reviewCancel", "取消综述运行。", { reviewId: { type: "string", required: true } }],
	["get_context", "reviewGetSectionContext", "子智能体读取当前工作包上下文：需求、章节问题（含目标篇幅/比较维度/计划对比表/配图配额/并入父节的细节点）、全量紧凑文献清单（不含全文摘录，精讲请用 read_paper_excerpts）、相关证据、缺口、正文版本与输入版本。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string" }, sectionId: { type: "string" }, inputVersion: { type: "number" } }],
	["read_paper_excerpts", "reviewReadPaperExcerpts", "按需读取指定论文的全文/SI/摘要摘录（只读），供写作子智能体深入剖析 anchor 论文；避免在 get_context 一次性倾倒 200+ 篇全文。", { reviewId: { type: "string", required: true }, paperIds: { type: "array", required: true, description: "论文编号数组" }, maxCharsPerPaper: { type: "number", description: "每篇摘录字符上限（500–30000，默认 12000）" } }],
	["search", "reviewSearch", "子智能体执行检索：同一工作包/缺口/目的自动复用既有检索任务（不重复建任务）。检索式必须用英文学术术语（含中文的检索式派发前即被拒绝；中文关键词先翻译）。query 缺省时按章节 searchTopics 构造检索式（searchTopics 也须英文）。结果经年份/OA 硬过滤后立即进入共享文献池并返回候选，不等待模型标注、不调用子智能体；子智能体需自行阅读题录与摘要筛选。中断重试请带同一 idempotencyKey：返回已记录结果，不重复检索。失败错误附 searchTaskId/roundId。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string" }, sectionIds: { type: "array" }, query: { type: "string", description: "英文检索式；省略时按章节 searchTopics 构造（章节须已设置英文 searchTopics）" }, purpose: { type: "string" }, gapId: { type: "string" }, taskId: { type: "string", description: "显式指定检索任务；省略时自动复用/新建" }, limit: { type: "number", description: "每页条数（默认 50，最大 50；优先用 50 减少翻页轮次）" }, page: { type: "number" }, source: { type: "string", description: "wos 或 scopus；省略时按 WoS → Scopus → 开放库 → 网页搜索降级，网页结果需核对" }, idempotencyKey: { type: "string", description: "幂等键：同一键重试返回已记录轮次结果" } }],
	["link_paper", "reviewLinkPaper", "把论文纳入共享文献池并关联章节，记录筛选原因与材料需求；支持关联已有检索候选或精读条目。I3 守恒：selection=excluded（或论文当前已是 excluded）时显式传 sectionIds 会被拒绝；excluded 论文不建立章节关联并清除既有章节用途。引用文献请先设 included/priority。", { reviewId: { type: "string", required: true }, paper: { type: "object", additionalProperties: true }, paperId: { type: "string" }, sectionIds: { type: "array" }, selection: { type: "string" }, selectionReason: { type: "string" }, materialRequirement: { type: "object", additionalProperties: true, description: "例如 {fulltext:true,si:false}" }, bundleId: { type: "string" } }],
	["list_papers", "reviewListPapers", "读取共享文献池。默认 compact 精简视图（id/标题/中文标题/期刊/年份/DOI/筛选/优先/相关度/材料状态/章节），适合浏览与批量筛选；view=full 才含摘要/命中轮次/合并建议。支持 limit/offset 分页与 sort=created|priority|year；可按 sectionId 或 workPackageId 过滤。筛选子智能体会话内调用时自动限定当前工作包候选，不要读取其他工作包条目。", { reviewId: { type: "string", required: true }, sectionId: { type: "string" }, workPackageId: { type: "string", description: "只列出该工作包检索关联的候选" }, view: { type: "string", description: "compact（默认）或 full" }, limit: { type: "number" }, offset: { type: "number" }, sort: { type: "string", description: "created/priority/year" } }],
	["undo_search_round", "reviewUndoSearchRound", "撤销一轮检索：剥离该轮引用；仅删除无剩余引用、无精读条目、来源纯检索且 pending/excluded 的论文，人工纳入/已读全文保留。幂等。", { reviewId: { type: "string", required: true }, roundId: { type: "string", required: true }, searchLinkId: { type: "string" } }],
	["delete_search_task", "reviewDeleteSearchTask", "删除综述关联的检索任务：撤销其全部轮次（同一保护规则）并删除检索任务本体。", { reviewId: { type: "string", required: true }, taskId: { type: "string", required: true } }],
	["export_paper_list", "reviewExportPaperList", "导出筛选结果 DOI 清单（默认 included+priority）：返回逐行 DOI 文本与缺 DOI 论文清单，供用户批量下载/核对。", { reviewId: { type: "string", required: true }, selections: { type: "array", description: "筛选状态数组，默认 [included,priority]" }, sectionId: { type: "string" } }],
	["save_evidence", "reviewSaveEvidence", "子智能体提交章节定向证据：claim、原文片段、位置、条件、关系、来源级别，关联 questionId。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string" }, inputVersion: { type: "number" }, evidence: { type: "array", required: true } }],
	["record_gap", "reviewRecordGap", "登记证据缺口：区分未回答/条件不匹配/相反结果/材料缺失，关联明确检索目标。", { reviewId: { type: "string", required: true }, sectionId: { type: "string" }, questionId: { type: "string" }, description: { type: "string", required: true }, type: { type: "string" }, searchObjective: { type: "string" } }],
	["submit_work_package", "reviewSubmitWorkPackage", "工作包提交。面板检索阶段只需 outputRefs.screening 数组（paperId、selection、reason）及 gap，直接提交，不写报告。旧版独立申请阶段：须先 save_direction_report+submit_direction_report 提交方向报告，再 status=succeeded；绝不设 waiting_material（无需全文 PDF）。全文阶段：缺全文时 status=waiting_material 保存检查点，阅读写作完成后 status=succeeded。晚到结果校验输入版本。", { reviewId: { type: "string", required: true }, runId: { type: "string", required: true }, inputVersion: { type: "number" }, outputRefs: { type: "object", additionalProperties: true }, summary: { type: "string" }, status: { type: "string" } }],
	["save_section_revision", "reviewSaveSectionRevision", "保存章节正文：content 为章节 Markdown 原文（推荐使用 [@paperId] 稳定引用锚点与 ```figure-slot 图占位块），写入 git 跟踪文件并提交一次。citationRefs 支持 role=anchor|comparative|cluster_support（anchor/comparative 要求全文精读；经核验 included/priority 摘要级文献允许 cluster_support 簇状引用）。condensationNotes 记录未引用池内文献的浓缩依据，系统自动派生 coverageLedger。", { reviewId: { type: "string", required: true }, sectionId: { type: "string", required: true }, content: { type: "string", required: true, description: "章节正文 Markdown 原文" }, blocks: { type: "array" }, citationRefs: { type: "array" }, condensationNotes: { type: "array", description: "未引用池内文献浓缩说明：[{paperId,category,reason,representativePaperId?}]" }, figureSlots: { type: "array" }, tableSpecs: { type: "array" }, authorType: { type: "string" }, message: { type: "string" } }],
	["evaluate_style", "reviewEvaluateStyle", "只读评估章节正文写作风格：按共享 rubric（综合/主题句/叙事/voice/模板/引用/展开深度/定量对比）打分并给修改建议，不写 git。先评估再决定是否修订。", { reviewId: { type: "string", required: true }, sectionId: { type: "string", required: true } }],
	["revise_section_style", "reviewReviseSectionStyle", "按共享写作风格指南修订章节 prose（叙事/主题句/语态/过渡/综合）；引用集合不变守卫（支持 [@paperId] 与 [n]），改变即拒绝保存。语域由需求 styleRegister/targetJournal/voice 决定，保存即生效。", { reviewId: { type: "string", required: true }, sectionId: { type: "string", required: true }, instruction: { type: "string", description: "用户额外风格要求" }, expectedRevision: { type: "number" } }],
	["integrate", "reviewIntegrate", "主智能体两阶段整合全文：Stage A 确定性树形排章、[@paperId]→全局 [n] 重编号、Figure/Table 全局编号、汇总文献覆盖账本与插图筹备清单；Stage B（mode=editorial，默认）执行 LLM 跨章去重/术语统一/碎节合并与无截断引言摘要结论生成。传 mode=deterministic 可仅跑 Stage A 快速组装。", { reviewId: { type: "string", required: true }, mode: { type: "string", description: "editorial（默认）或 deterministic" }, expectedRevision: { type: "number" } }],
	["export", "reviewExport", "导出选定固定版本：Markdown/DOCX/RIS/BibTeX，绑定 revisionId 与哈希。", { reviewId: { type: "string", required: true }, revisionId: { type: "string" }, formats: { type: "array" } }],
	["refresh_annotations", "reviewRefreshAnnotations", "为池内论文批量补齐中文标题、摘要简述与相关度标注（仅模型标注，不补网络摘要；按需人工或主智能体调用，不用于检索主链）。paperIds 省略时取本综述缺中文标注论文。", { reviewId: { type: "string", required: true }, paperIds: { type: "array" }, batchSize: { type: "number" } }],
	["save_direction_report", "reviewSaveDirectionReport", "申请阶段子智能体保存方向调研报告（草稿，按工作包 upsert）：检索式 searchTasks、有效文献 paperIds（只认池内真实论文）、主题分类、综合总结 summary、进展 advances、关键文献用途 keyPapers[{paperId,purpose}]、同类综述比较 comparison（taskType=comparison）、章节建议 sectionSuggestions、需补检问题 supplementQuestions。兼容别名 queries→searchTasks、includedPaperIds→paperIds。保存后须 submit_direction_report 提交才算该方向完成。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string", required: true }, report: { type: "object", additionalProperties: true, required: true }, inputVersion: { type: "number" }, expectedRevision: { type: "number" } }],
	["submit_direction_report", "reviewSubmitDirectionReport", "申请阶段子智能体提交方向调研报告（须已有综合总结 summary）：提交即该方向完成，触发主智能体跨方向汇总。reportId 或 workPackageId 定位最新一份。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string" }, reportId: { type: "string" }, inputVersion: { type: "number" } }],
	["list_direction_reports", "reviewListDirectionReports", "读取方向调研报告列表（可按 workPackageId/status/taskType 过滤），返回 reports 与已提交数。", { reviewId: { type: "string", required: true }, workPackageId: { type: "string" }, status: { type: "string", description: "draft/submitted" }, taskType: { type: "string", description: "direction/comparison" } }],
	["get_direction_report", "reviewGetDirectionReport", "读取单份方向调研报告：reportId 或 workPackageId 定位最新一份。", { reviewId: { type: "string", required: true }, reportId: { type: "string" }, workPackageId: { type: "string" } }],
	["delete_direction_report", "reviewDeleteDirectionReport", "删除/撤回方向调研报告（reportId 或 workPackageId 定位最新一份）：用于回退恒失败的综合输入。删除已提交报告使该方向回到未完成；申请书已生成则回草案并待汇总。expectedRevision 校验综述任务 revision。", { reviewId: { type: "string", required: true }, reportId: { type: "string" }, workPackageId: { type: "string" }, expectedRevision: { type: "number" } }],
	["get_proposal", "reviewGetProposal", "读取综述申请书（proposalId 或最新一份）与阶段状态：返回 proposal、proposalState、方向报告数。", { reviewId: { type: "string", required: true }, proposalId: { type: "string" } }],
	["save_proposal", "reviewSaveProposal", "编辑申请书元数据与内容（标题/作者 authors/语言 language(zh|en)/投稿日期/四个论证 importance/significance/readership/existingReviews/详细大纲 sections/书目 bibliographyPaperIds/定向补检 supplementRequests/版式契约 proposalTemplate/版式来源 proposalTemplateRef({id,version?} 或 null，指向模板管理的申请书模板)/延伸阅读 additionalReadingPaperIds）。支持部分字段编辑：只传要改的字段，幂等替换不暗中追加。状态守恒（写入时强制）：I1 书目必须等于章节关键文献并集——显式书目与并集不符会拒绝并列差集，只改章节时书目自动派生；I3 章节 keyPaperIds 只认池内 included/priority（其余过滤）。未被正文引用的有效文献放 additionalReadingPaperIds（导出为显式延伸阅读，编号接续主书目）。编辑绝不触发重检索；无申请书时按内容创建草案。sections 每章仅允许 sectionId/title/contentNote/keyPaperIds，未知字段显式报错。expectedRevision 校验综述任务 revision。", { reviewId: { type: "string", required: true }, proposalId: { type: "string" }, proposal: { type: "object", additionalProperties: true, required: true }, expectedRevision: { type: "number" } }],
	["synthesize_proposal", "reviewSynthesizeProposal", "主智能体触发/重新综合申请书：要求至少一份已提交方向报告且无仍在调研的工作包。跨方向综合生成选题论证、详细大纲与统一书目（书目=章节关键文献并集，其余有效文献进延伸阅读）。发现缺口且预算允许时自动派出定向补检，报告齐备后自动再综合；预算触顶才带缺口定稿（缺口写入完成摘要）。自动派发异常回退 supplement_pending 时可用 lab_review_resume 恢复（withSupplements=true 重试 / false 带缺口定稿）。语言/作者编辑请用 save_proposal（不重检索）。", { reviewId: { type: "string", required: true } }],
	["export_proposal", "reviewExportProposal", "导出综述申请书（缺省 DOCX+Markdown，也支持 RIS/BibTeX）：绑定 proposalId 与哈希，产物在 review-exports/<reviewId>/<proposalId>/。导出绝不暗中追加方向报告文献（书目=章节引用并集；延伸阅读为显式列表）；有 proposalTemplate 时按契约渲染（十进制标题/字数窗/引文上标/参考文献样式），并随导出写 proposal-contract.json（模板+编号书目+校验结果）。重试只重导出，不重检索。", { reviewId: { type: "string", required: true }, proposalId: { type: "string" }, formats: { type: "array" }, expectedRevision: { type: "number" } }],
	["validate_proposal", "reviewValidateProposal", "交付前校验申请书（只读）：返回 I1（书目≡章节关键文献并集）/I2（引用覆盖）/I3（章节引用只认 included/priority）与版式契约（禁用语/字数窗/必备要素/占位语）违例清单 violations 及统计 stats（引用覆盖率/字数）。提交或导出前先校验，ok=false 时按违例修正。proposalId 缺省取最新一份。", { reviewId: { type: "string", required: true }, proposalId: { type: "string" } }],
	["attach_proposal_docx", "reviewAttachProposalDocx", "挂载用户自定义版式 DOCX：用户按自己的模板改好申请书后上传（dataBase64，≤20MB，校验 ZIP 魔数），作为 source=user-attached 的导出记录挂到申请书（attachedDocxExportId），可经下载接口取回。不改动申请书内容字段。proposalId 缺省取最新一份。", { reviewId: { type: "string", required: true }, proposalId: { type: "string" }, fileName: { type: "string" }, dataBase64: { type: "string", required: true, description: "DOCX 文件内容的 base64 编码" }, expectedRevision: { type: "number", description: "综述任务 revision" } }]
];

export function registerReviewTools(ctx) {
	for (const [suffix, method, description, parameters] of TOOL_SPECS) {
		ctx.tools.register(defineTool({
			name: `lab_review_${suffix}`,
			description,
			parameters: { projectId: { type: "string", description: "课题编号；省略时按会话绑定解析" }, ...parameters },
			output: RENDER,
			async execute(args, exec) {
				// 未知字段一律拒绝（不静默丢弃）：模型拼错字段名时立即报错并列出允许键。
				const allowed = new Set(["projectId", ...Object.keys(parameters)]);
				const unknown = Object.keys(args ?? {}).filter(key => !allowed.has(key));
				if (unknown.length > 0) {
					throw new Error(`lab_review_${suffix} 含不支持的参数：${unknown.join("、")}（允许：${[...allowed].join("、")}）`);
				}
				const resolved = args.projectId ? { projectId: args.projectId } : resolveToolProjectId(ctx, args, exec);
				if (resolved.error) throw new Error(resolved.error);
				const callerSessionId = exec?.agent?.session?.id ?? undefined;
				const callArgs = suffix === "list_papers" && args.view === undefined ? { ...args, view: "compact" } : args;
				const service = reviewService(ctx);
				const invoke = payload => service[method]({ ...payload, projectId: resolved.projectId, callerSessionId });
				const track = async (outcome, failure) => {
					try {
						await service.reviewNoteToolActivity?.({
							projectId: resolved.projectId, callerSessionId, tool: suffix,
							args: callArgs, result: failure ? undefined : outcome,
							error: failure ? { code: failure?.code, message: failure?.message ?? String(failure) } : undefined
						});
					} catch { /* 进度记录失败不影响工具结果 */ }
				};
				let value;
				try {
					value = await invoke(callArgs);
				} catch (error) {
					// REVISION_CONFLICT 自动刷新重试一次：去掉过期 expectedRevision 重读落盘，
					// 避免模型拿错对象 revision 反复无效重试；仍失败则原样抛出（含对象指明信息）。
					if (error?.code === "REVISION_CONFLICT" && callArgs.expectedRevision !== undefined && callArgs.expectedRevision !== null) {
						const refreshed = { ...callArgs };
						delete refreshed.expectedRevision;
						try { value = await invoke(refreshed); }
						catch (retryError) { await track(undefined, retryError); throw retryError; }
					} else {
						await track(undefined, error);
						throw error;
					}
				}
				await track(value);
				value = lossless(value);
				// DSH 工具输出必须对象根：数组/空值包信封，否则回传校验失败而写入已落盘，诱发重试重复。
				return value !== null && typeof value === "object" && !Array.isArray(value) ? value : { result: value };
			}
		}));
	}
}
