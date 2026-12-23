/**
 * iBM Lab 文献综述 — 领域契约（M00 冻结）。
 *
 * 所有综述实体共享稳定 ID、projectId、createdAt、updatedAt、revision；状态与关联
 * 只能经领域服务修改。本文件只定义形状、枚举、错误码与身份规则，不含业务逻辑。
 * 前端、领域服务、调度器与适配器均以此为准；变更契约须先改这里再改实现。
 */

import { randomUUID } from "node:crypto";
import { normalizeDoi } from "../literature/search-engine.js";
import { normalizedPaperTitle } from "../literature/material-kind.js";

export { normalizeDoi, normalizedPaperTitle };

/** 稳定 ID：前缀 + 时间 base36 + 随机段，标题变化不改变身份。 */
export function makeId(prefix) {
	return `${prefix}-${Date.now().toString(36)}${randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

export const REVIEW_RUN_STATUSES = Object.freeze(["draft", "queued", "running", "waiting_material", "paused", "failed", "completed", "cancelled"]);
/** 任务大阶段：proposal=申请书生成（第一阶段），fulltext=全文写作（第二阶段）。旧任务无 stage 视为 fulltext。 */
export const REVIEW_STAGES = Object.freeze(["proposal", "fulltext"]);
/** 申请阶段调度状态（review.proposalState）；仅 stage=proposal 时有意义。 */
export const PROPOSAL_STATES = Object.freeze([
	"researching", "reports_ready", "synthesizing", "supplement_pending", "supplementing", "generating", "exporting", "completed"
]);
export const DIRECTION_TASK_TYPES = Object.freeze(["direction", "comparison"]);
export const DIRECTION_REPORT_STATUSES = Object.freeze(["draft", "submitted"]);
export const PROPOSAL_DOC_STATUSES = Object.freeze(["draft", "generated"]);

/** 任务阶段读取：新任务默认 proposal；历史任务（无 stage 字段）兼容为 fulltext。 */
export function reviewStage(review) {
	return REVIEW_STAGES.includes(review?.stage) ? review.stage : "fulltext";
}
export const REVIEW_PHASES = Object.freeze(["clarification", "planning", "searching", "reading", "synthesizing", "writing", "integrating"]);
export const REVIEW_WORK_STATUSES = Object.freeze(["pending", "ready", "running", "paused", "waiting_material", "blocked", "succeeded", "failed", "cancelled", "stale"]);
export const REVIEW_MATERIAL_STATUSES = Object.freeze(["missing", "uploading", "matching", "ready", "parse_failed", "unavailable", "skipped"]);
export const REVIEW_GAP_STATUSES = Object.freeze(["open", "searching", "waiting_material", "resolved", "unresolved"]);
export const REVIEW_SELECTIONS = Object.freeze(["pending", "included", "excluded", "priority"]);
export const REVIEW_RELEVANCE = Object.freeze(["core", "related", "off"]);
export const REVIEW_EVIDENCE_RELATIONS = Object.freeze(["supports", "contradicts", "qualifies", "background"]);
export const REVIEW_SOURCE_LEVELS = Object.freeze(["abstract", "fulltext", "supplement"]);
export const REVIEW_CITATION_ROLES = Object.freeze(["anchor", "comparative", "cluster_support"]);
export const REVIEW_WRITING_MODES = Object.freeze(["section", "merged_into_parent"]);
export const REVIEW_WRITING_DEPTHS = Object.freeze(["concise", "standard", "comprehensive"]);
export const REVIEW_GAP_TYPES = Object.freeze(["unanswered", "condition_mismatch", "contradiction", "material_missing"]);
export const REVIEW_STEP_KINDS = Object.freeze(["search", "read", "synthesize", "write", "integrate"]);
export const REVIEW_AUTHOR_TYPES = Object.freeze(["agent", "human"]);
export const REVIEW_EXPORT_FORMATS = Object.freeze(["markdown", "docx", "ris", "bibtex"]);

/** 统一业务错误码；供应商原始错误仅作诊断信息附在 detail。 */
export const REVIEW_ERROR_CODES = Object.freeze([
	"NOT_FOUND", "REVISION_CONFLICT", "DEPENDENCY_UNAVAILABLE", "MATERIAL_MISSING",
	"RATE_LIMITED", "PARSE_FAILED", "STALE_INPUT", "CANCELLED", "INVALID_ARGUMENT",
	"FEATURE_UNAVAILABLE", "CYCLE_REJECTED", "TIMEOUT"
]);

export class ReviewError extends Error {
	constructor(code, message, detail) {
		super(message);
		this.name = "ReviewError";
		this.code = REVIEW_ERROR_CODES.includes(code) ? code : "INVALID_ARGUMENT";
		if (detail !== undefined) this.detail = detail;
	}
}

export const REVIEW_EVENT_TYPES = Object.freeze([
	"review.created", "review.restarted", "requirements.changed", "outline.changed", "work_package.ready",
	"worker.started", "worker.checkpointed", "worker.finished", "paper.linked",
	"material.ready", "material.failed", "evidence.updated", "gap.created",
	"section.revision_created", "review.paused", "review.resumed", "review.completed", "export.finished",
	"work_package.updated", "work_package.deleted", "search.round_undone", "search.task_deleted",
	"direction_report.submitted", "direction_report.deleted", "proposal.updated", "proposal.state_changed",
	"proposal.supplement_approved", "proposal.docx_attached", "worker.salvaged", "skeleton.changed",
	"review.stage_changed", "review.config_changed"
]);

/** 通用科研默认需求；不默认限定学科。用户当前课题与明确指令优先。 */
export function defaultRequirements(rawRequest = "") {
	return {
		topic: String(rawRequest ?? "").trim(),
		purpose: "",
		timeRange: { from: null, to: null },
		inclusion: [],
		exclusion: [],
		languages: ["zh", "en"],
		targetLength: { unit: "words", value: null },
		comparisonDimensions: [],
		citationFormat: "numeric",
		notes: "",
		styleRegister: "general",
		targetJournal: "",
		voice: "",
		// 语言计划：起草/定稿/投稿可分别指定（如中文定稿+英文投稿）；null 表示未设置。
		languagePlan: null,
		openAccessOnly: false,
		// 申请书版式契约（结构化格式需求，创建时即可设定）；null 表示使用默认版式。
		proposalTemplate: null,
		// 版式契约来源溯源：{id, version?} 指向模板管理的申请书模板版本行；null = 无模板或纯自定义。
		proposalTemplateRef: null,
		// 全文写作引用策略：允许经核验 included/priority 摘要级文献以 cluster_support 参与背景/趋势簇状引用。
		citationPolicy: { allowAbstractCluster: true, minCoverageWarning: 0.5 },
		// 全文写作深度预设：concise | standard | comprehensive。
		writingDepth: "standard"
	};
}

/** 校验并规范化 proposalTemplateRef：null/undefined → null；否则必须 {id: 非空字符串, version?: 数字版本串}。 */
export function normalizeProposalTemplateRef(value) {
	if (value === undefined || value === null) return null;
	if (typeof value !== "object" || Array.isArray(value) || typeof value.id !== "string" || !value.id.trim()) {
		throw new ReviewError("INVALID_ARGUMENT", "proposalTemplateRef 必须是 {id, version?} 或 null");
	}
	const unknown = Object.keys(value).filter(key => key !== "id" && key !== "version");
	if (unknown.length > 0) throw new ReviewError("INVALID_ARGUMENT", `proposalTemplateRef 含不支持的键：${unknown.join("、")}`, { unknown });
	const ref = { id: value.id.trim() };
	if (value.version !== undefined && value.version !== null) {
		if (typeof value.version !== "string" || !/^\d+$/.test(value.version)) {
			throw new ReviewError("INVALID_ARGUMENT", "proposalTemplateRef.version 必须是数字版本字符串（如 \"3\"）");
		}
		ref.version = value.version;
	}
	return ref;
}

/** 需求卡可写字段全集：update_requirements 的 patch 键必须落在此集合内。 */
export const REQUIREMENT_FIELDS = Object.freeze(Object.keys(defaultRequirements()));

/** 需求中影响后续计划、变更需标记下游 stale 的字段。 */
// 语域三字段（styleRegister/targetJournal/voice）只影响写作风格，不改变检索/纳入计划，不触发下游 stale。
export const REQUIREMENT_PLAN_FIELDS = Object.freeze([
	"topic", "timeRange", "inclusion", "exclusion", "languages", "comparisonDimensions",
	"languagePlan", "openAccessOnly"
]);

function stamp() { return new Date().toISOString(); }

function baseEntity(prefix, projectId, extra = {}) {
	const now = stamp();
	return { id: makeId(prefix), projectId, createdAt: now, updatedAt: now, revision: 1, ...extra };
}

export function createReviewTask(projectId, { title, rawRequest, requirements, sessionId, config, stage } = {}) {
	const taskStage = REVIEW_STAGES.includes(stage) ? stage : "proposal";
	return baseEntity("rv", projectId, {
		title: String(title ?? "").trim() || String(rawRequest ?? "").trim().slice(0, 60) || "未命名综述",
		rawRequest: String(rawRequest ?? ""),
		stage: taskStage,
		requirements: { ...defaultRequirements(rawRequest), ...(requirements ?? {}) },
		requirementsVersion: 1,
		outlineVersion: 0,
		runStatus: "draft",
		phase: "clarification",
		// 申请阶段调度状态与待汇总标记：主会话离线时也能持久化待办，恢复后继续。
		proposalState: taskStage === "proposal" ? "researching" : null,
		proposalPending: false,
		proposalRounds: 0,
		proposalError: null,
		proposalProgress: null,
		// 补检自动派发与三级预算：发现缺口且预算允许即自动建包；预算触顶带缺口定稿。
		proposalFrozen: false,
		proposalFrozenAt: null,
		supplementStartedAt: null,
		supplementGaps: [],
		consecutiveTimeouts: 0,
		lastNotifiedTransition: null,
		sessionId: sessionId ?? null,
		config: {
			maxParallelWorkers: 3, maxModelConcurrency: 4, maxSupplementRounds: 3, proposalGenTimeoutMs: 420000,
			supplementWallClockMs: 5400000, maxFailedSupplementPackages: 3, maxConsecutiveTimeouts: 2,
			pipelineVersion: "v2",
			modelRouting: { architect: null, worker: null },
			...(config ?? {})
		},
		completionSummary: null,
		// 综述骨架参考：只作大纲规划输入。ref 记录选择，snapshot 冻结节点内容，
		// 模板库后续改版不影响本任务已确认大纲；不接入版式校验/导出。
		skeletonRef: null,
		skeletonSnapshot: null,
		// 申请书定稿 → 全文写作转场：配置与继承映射摘要（review-store 持久化）。
		fulltextConfig: null,
		fulltextTransition: null,
		archived: false,
		requirementHistory: []
	});
}

export function createReviewSection(reviewId, projectId, fields = {}) {
	return baseEntity("sec", projectId, {
		reviewId,
		parentId: fields.parentId ?? null,
		order: fields.order ?? 0,
		title: String(fields.title ?? "").trim() || "未命名章节",
		goal: fields.goal ?? "",
		questions: Array.isArray(fields.questions) ? fields.questions : [],
		// 用户确认的「本章内容如何展开」；工作包与申请书综合读取它，不照搬原范文。
		organizationNote: String(fields.organizationNote ?? "").trim(),
		scope: fields.scope ?? "",
		comparisonDimensions: Array.isArray(fields.comparisonDimensions) ? fields.comparisonDimensions : [],
		targetLength: fields.targetLength ?? null,
		searchTopics: Array.isArray(fields.searchTopics) ? fields.searchTopics : [],
		// 写作粒度与深度规划：merged_into_parent 把细粒度子节并入父节段落展开，不输出独立碎小节。
		writingMode: REVIEW_WRITING_MODES.includes(fields.writingMode) ? fields.writingMode : "section",
		targetCitations: fields.targetCitations ?? null,
		figureQuota: fields.figureQuota ?? null,
		requiredTables: Array.isArray(fields.requiredTables) ? fields.requiredTables : [],
		// 模块绑定：精读文件夹 + 可续聊子智能体对话（parentSessionId 为主智能体会话）。
		folderId: fields.folderId ?? null,
		workerSessionId: fields.workerSessionId ?? null,
		parentSessionId: fields.parentSessionId ?? null,
		status: "pending",
		deleted: false
	});
}

export function createReviewWorkPackage(reviewId, projectId, fields = {}) {
	return baseEntity("wp", projectId, {
		reviewId,
		title: String(fields.title ?? "").trim(),
		sectionIds: Array.isArray(fields.sectionIds) ? fields.sectionIds : [],
		objective: fields.objective ?? "",
		questions: Array.isArray(fields.questions) ? fields.questions : [],
		scope: fields.scope ?? "",
		taskType: DIRECTION_TASK_TYPES.includes(fields.taskType) ? fields.taskType : "direction",
		dependencies: Array.isArray(fields.dependencies) ? fields.dependencies : [],
		priority: Number.isFinite(fields.priority) ? fields.priority : 0,
		inputVersion: fields.inputVersion ?? 1,
		status: "pending",
		checkpointRef: null,
		outputRequirements: fields.outputRequirements ?? "",
		deleted: false
	});
}

export function createReviewWorkerRun(workPackageId, projectId, fields = {}) {
	return baseEntity("run", projectId, {
		reviewId: fields.reviewId,
		workPackageId,
		attempt: fields.attempt ?? 1,
		sessionId: fields.sessionId ?? null,
		leaseOwner: fields.leaseOwner ?? null,
		leaseUntil: fields.leaseUntil ?? null,
		inputSnapshot: fields.inputSnapshot ?? null,
		inputVersion: fields.inputVersion ?? 1,
		outputs: fields.outputs ?? null,
		error: null,
		usage: fields.usage ?? null,
		lastProgressAt: fields.lastProgressAt ?? stamp(),
		status: "running"
	});
}

export function createReviewStep(workPackageId, projectId, fields = {}) {
	return baseEntity("step", projectId, {
		reviewId: fields.reviewId,
		workPackageId,
		kind: fields.kind ?? "search",
		dependencies: Array.isArray(fields.dependencies) ? fields.dependencies : [],
		idempotencyKey: fields.idempotencyKey ?? makeId("idem"),
		inputHash: fields.inputHash ?? null,
		status: "pending",
		attempt: fields.attempt ?? 0,
		outputRefs: fields.outputRefs ?? [],
		checkpoint: fields.checkpoint ?? null
	});
}

export function createReviewPaper(projectId, fields = {}) {
	const doi = fields.doi ? (normalizeDoi(fields.doi) || String(fields.doi).trim()) : undefined;
	return baseEntity("paper", projectId, {
		reviewId: fields.reviewId ?? null,
		doi,
		pmid: fields.pmid ?? undefined,
		arxivId: fields.arxivId ?? undefined,
		title: String(fields.title ?? "").trim(),
		type: fields.type ?? undefined,
		titleZh: fields.titleZh ?? undefined,
		summaryZh: fields.summaryZh ?? undefined,
		authors: Array.isArray(fields.authors) ? fields.authors : [],
		journal: fields.journal ?? undefined,
		year: fields.year ?? undefined,
		volume: fields.volume ?? undefined,
		issue: fields.issue ?? undefined,
		pages: fields.pages ?? undefined,
		abstract: fields.abstract ?? undefined,
		sourceUrl: fields.sourceUrl ?? (doi ? `https://doi.org/${doi}` : undefined),
		bundleId: fields.bundleId ?? null,
		candidateRefs: Array.isArray(fields.candidateRefs) ? fields.candidateRefs : [],
		sources: Array.isArray(fields.sources) ? fields.sources : [],
		identityKey: paperIdentityKey({ ...fields, doi })
	});
}

export function createReviewEvidence(projectId, fields = {}) {
	return baseEntity("ev", projectId, {
		reviewId: fields.reviewId,
		paperId: fields.paperId,
		readingResultId: fields.readingResultId ?? null,
		sectionId: fields.sectionId ?? null,
		questionId: fields.questionId ?? null,
		claim: String(fields.claim ?? "").trim(),
		sourceLocator: fields.sourceLocator ?? null,
		sourceExcerpt: fields.sourceExcerpt ?? "",
		conditions: fields.conditions ?? "",
		relation: REVIEW_EVIDENCE_RELATIONS.includes(fields.relation) ? fields.relation : "supports",
		sourceLevel: REVIEW_SOURCE_LEVELS.includes(fields.sourceLevel) ? fields.sourceLevel : "abstract",
		sourceVersion: fields.sourceVersion ?? null,
		visualCandidates: Array.isArray(fields.visualCandidates) ? fields.visualCandidates : [],
		deprecated: false
	});
}

export function createReviewGap(projectId, fields = {}) {
	return baseEntity("gap", projectId, {
		reviewId: fields.reviewId,
		sectionId: fields.sectionId ?? null,
		questionId: fields.questionId ?? null,
		description: String(fields.description ?? "").trim(),
		type: REVIEW_GAP_TYPES.includes(fields.type) ? fields.type : "unanswered",
		searchObjective: fields.searchObjective ?? "",
		priority: Number.isFinite(fields.priority) ? fields.priority : 0,
		status: "open",
		resolution: null,
		supplementRounds: 0,
		noGainRounds: 0
	});
}

/**
 * 正文版本元数据：正文文本以 git 跟踪的 md 文件为唯一来源，本行只记录提交哈希、
 * 引用锚点与输入版本。无候选/锁定/人工优先机制，版本历史交给 git。
 */
export function createReviewRevision(projectId, fields = {}) {
	return baseEntity("revr", projectId, {
		reviewId: fields.reviewId,
		sectionId: fields.sectionId ?? null,
		commitHash: fields.commitHash ?? null,
		message: fields.message ?? "",
		blocks: Array.isArray(fields.blocks) ? fields.blocks : [],
		citationRefs: Array.isArray(fields.citationRefs) ? fields.citationRefs : [],
		authorType: REVIEW_AUTHOR_TYPES.includes(fields.authorType) ? fields.authorType : "agent",
		inputVersions: fields.inputVersions ?? null,
		coverageLedger: fields.coverageLedger ?? null,
		figureSlots: Array.isArray(fields.figureSlots) ? fields.figureSlots : [],
		tableSpecs: Array.isArray(fields.tableSpecs) ? fields.tableSpecs : []
	});
}

export function createReviewExport(projectId, fields = {}) {
	return baseEntity("exp", projectId, {
		reviewId: fields.reviewId,
		kind: fields.kind === "proposal" ? "proposal" : "fulltext",
		revisionId: fields.revisionId ?? null,
		proposalId: fields.proposalId ?? null,
		format: REVIEW_EXPORT_FORMATS.includes(fields.format) ? fields.format : "markdown",
		filePath: fields.filePath ?? null,
		contentHash: fields.contentHash ?? null,
		status: fields.status ?? "pending",
		// engine=引擎序列化产物；user-attached=用户自定义版式 DOCX 挂载件。
		source: fields.source === "user-attached" ? "user-attached" : "engine",
		error: null
	});
}

/**
 * 方向调研报告（申请阶段子智能体产出）：一个工作包一份报告，提交即该方向完成。
 * 有效文献只引用池内 paperId；同一论文跨方向共享书目，用途按方向分别记录。
 */
export function createDirectionReport(projectId, fields = {}) {
	return baseEntity("dr", projectId, {
		reviewId: fields.reviewId,
		workPackageId: fields.workPackageId ?? null,
		sectionIds: Array.isArray(fields.sectionIds) ? fields.sectionIds : [],
		taskType: DIRECTION_TASK_TYPES.includes(fields.taskType) ? fields.taskType : "direction",
		questions: Array.isArray(fields.questions) ? fields.questions : [],
		scope: fields.scope ?? "",
		searchTasks: Array.isArray(fields.searchTasks) ? fields.searchTasks : [],
		paperIds: Array.isArray(fields.paperIds) ? fields.paperIds : [],
		themes: Array.isArray(fields.themes) ? fields.themes : [],
		summary: fields.summary ?? "",
		advances: fields.advances ?? "",
		keyPapers: Array.isArray(fields.keyPapers) ? fields.keyPapers : [],
		comparison: Array.isArray(fields.comparison) ? fields.comparison : [],
		sectionSuggestions: Array.isArray(fields.sectionSuggestions) ? fields.sectionSuggestions : [],
		supplementQuestions: Array.isArray(fields.supplementQuestions) ? fields.supplementQuestions : [],
		priorityFulltextPaperIds: Array.isArray(fields.priorityFulltextPaperIds) ? fields.priorityFulltextPaperIds : [],
		inputVersion: fields.inputVersion ?? 1,
		// 超时回收时由持久化检索/筛选成果自动转成的部分报告（诚实标注，不冒充完整调研）。
		partial: fields.partial === true,
		status: DIRECTION_REPORT_STATUSES.includes(fields.status) ? fields.status : "draft",
		submittedAt: fields.submittedAt ?? null,
		workerSessionId: fields.workerSessionId ?? null
	});
}

/**
 * 综述申请书（主智能体综合产出）：独立于全文整合版本，可反复编辑与重导出。
 * sections 为最终章节树的内容说明与关键引用；bibliographyPaperIds 为统一编号书目顺序。
 */
export function createReviewProposal(projectId, fields = {}) {
	return baseEntity("rp", projectId, {
		reviewId: fields.reviewId,
		title: fields.title ?? "",
		authors: Array.isArray(fields.authors) ? fields.authors : [],
		submissionDate: fields.submissionDate ?? "",
		language: fields.language ?? "zh",
		importance: fields.importance ?? "",
		significance: fields.significance ?? "",
		readership: fields.readership ?? "",
		existingReviews: fields.existingReviews ?? "",
		existingReviewPaperIds: Array.isArray(fields.existingReviewPaperIds) ? fields.existingReviewPaperIds : [],
		sections: Array.isArray(fields.sections) ? fields.sections : [],
		bibliographyPaperIds: Array.isArray(fields.bibliographyPaperIds) ? fields.bibliographyPaperIds : [],
		// I1：书目 ≡ ∪ sections[].keyPaperIds；其余有效文献进显式延伸阅读列表，绝不暗中追加。
		additionalReadingPaperIds: Array.isArray(fields.additionalReadingPaperIds) ? fields.additionalReadingPaperIds : [],
		proposalTemplate: fields.proposalTemplate ?? null,
		proposalTemplateRef: fields.proposalTemplateRef ?? null,
		attachedDocxExportId: fields.attachedDocxExportId ?? null,
		directionReportIds: Array.isArray(fields.directionReportIds) ? fields.directionReportIds : [],
		basedOn: fields.basedOn ?? null,
		status: PROPOSAL_DOC_STATUSES.includes(fields.status) ? fields.status : "draft",
		supplementRequests: Array.isArray(fields.supplementRequests) ? fields.supplementRequests : []
	});
}

/**
 * 论文身份键：优先规范化 DOI，再 PMID/arXiv；无稳定标识时用标题+年份。
 * 弱匹配（仅标题相似）不在此自动合并，由 pool 层产生合并建议。
 */
export function paperIdentityKey(paper = {}) {
	const rawDoi = String(paper.doi ?? "").trim();
	if (rawDoi) {
		// 无法规范化的 DOI 也按原值区分身份，不得回退标题键导致不同 DOI 误合并。
		const doi = normalizeDoi(rawDoi);
		return `doi:${(doi || rawDoi).toLowerCase()}`;
	}
	if (paper.pmid) return `pmid:${String(paper.pmid).trim()}`;
	if (paper.arxivId) return `arxiv:${String(paper.arxivId).trim().toLowerCase()}`;
	const title = normalizedPaperTitle(paper.title);
	const year = paper.year ? String(paper.year) : "";
	return `title:${title}:${year}`;
}

/** 两条记录是否指向同一论文身份（强标识相等）。 */
export function samePaperIdentity(a, b) {
	return paperIdentityKey(a) === paperIdentityKey(b);
}

/** 事件记录：先持久化业务状态，再追加可重放事件。 */
export function createReviewEvent(reviewId, sequence, type, { entityId, revision, payload, occurredAt } = {}) {
	return {
		id: makeId("evt"),
		reviewId,
		sequence,
		type,
		entityId: entityId ?? null,
		revision: revision ?? null,
		payload: payload ?? {},
		occurredAt: occurredAt ?? stamp()
	};
}