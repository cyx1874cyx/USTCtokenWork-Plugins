/**
 * iBM Lab 文献综述 — 前端数据访问层（M10，批次 A）。
 *
 * 所有数据经 LitPanel 传入的 remote 调用器 call('review_*', { request })；
 * 不直接读存储文件、不伪造数据。返回形状以 plugins/literature/lib/review/
 * tasks.js / outline.js 的实际契约为准，并兼容常见的包裹形状。
 * 默认需求值与 contracts.js defaultRequirements 保持一致（前端无法导入
 * 后端 Node 模块，此处按冻结契约镜像）。
 */

/** 运行状态中文映射（contracts.js REVIEW_RUN_STATUSES）。 */
export const RUN_STATUS_LABELS = Object.freeze({
	draft: "草稿", queued: "排队中", running: "执行中", waiting_material: "等待全文",
	paused: "已暂停", failed: "失败", completed: "已完成", cancelled: "已取消"
});

/** 阶段中文映射（contracts.js REVIEW_PHASES）。 */
export const PHASE_LABELS = Object.freeze({
	clarification: "需求澄清", planning: "大纲规划", searching: "文献检索",
	reading: "精读", synthesizing: "证据综合", writing: "章节写作", integrating: "全文整合"
});

/** 工作包状态中文映射（contracts.js REVIEW_WORK_STATUSES）。 */
export const WORK_STATUS_LABELS = Object.freeze({
	pending: "待启动", ready: "就绪", running: "执行中", waiting_material: "等待全文",
	blocked: "受阻", succeeded: "已完成", failed: "失败", cancelled: "已取消", stale: "待更新"
});

/** 需求字段中文标签（历史变更记录展示用）。 */
export const REQUIREMENT_FIELD_LABELS = Object.freeze({
	topic: "主题", purpose: "用途", timeRange: "时间范围", inclusion: "纳入范围",
	exclusion: "排除范围", languages: "语言", targetLength: "目标篇幅",
	comparisonDimensions: "比较维度", citationFormat: "引用格式", notes: "备注",
	styleRegister: "写作语域", targetJournal: "目标期刊", voice: "语气风格",
	languagePlan: "语言计划", openAccessOnly: "仅开放获取", proposalTemplate: "版式模板"
});

export const LANGUAGE_OPTIONS = Object.freeze([
	{ value: "zh", label: "中文" }, { value: "en", label: "英文" },
	{ value: "ja", label: "日文" }, { value: "de", label: "德文" },
	{ value: "fr", label: "法文" }, { value: "es", label: "西班牙文" },
	{ value: "ru", label: "俄文" }, { value: "pt", label: "葡萄牙文" },
	{ value: "it", label: "意大利文" }, { value: "ko", label: "韩文" }
]);

export const CITATION_FORMAT_OPTIONS = Object.freeze([
	{ value: "numeric", label: "数字编号（[1]）" },
	{ value: "author-year", label: "作者-年份" },
	{ value: "apa", label: "APA" },
	{ value: "gb-t-7714", label: "GB/T 7714" },
	{ value: "mla", label: "MLA" },
	{ value: "chicago", label: "Chicago" }
]);

export const LENGTH_UNIT_OPTIONS = Object.freeze([
	{ value: "words", label: "词数" },
	{ value: "characters", label: "字符数" },
	{ value: "pages", label: "页数" }
]);

/* ── M04—M09 枚举中文映射（镜像 contracts.js 冻结枚举） ───────────── */

/** 材料状态（contracts.js MATERIAL_STATUSES）。 */
export const MATERIAL_STATUS_LABELS = Object.freeze({
	missing: "缺失", uploading: "上传中", matching: "匹配中", ready: "就绪",
	parse_failed: "解析失败", unavailable: "不可用", skipped: "已跳过"
});

/** 文献选用状态（contracts.js SELECTIONS）。 */
export const SELECTION_LABELS = Object.freeze({
	pending: "待定", included: "纳入", excluded: "排除", priority: "优先"
});

/** 证据关系（contracts.js EVIDENCE_RELATIONS）。 */
export const EVIDENCE_RELATION_LABELS = Object.freeze({
	supports: "支持", contradicts: "相反", qualifies: "限定", background: "背景"
});

/** 证据来源层级（contracts.js SOURCE_LEVELS）。 */
export const SOURCE_LEVEL_LABELS = Object.freeze({
	abstract: "摘要", fulltext: "全文", supplement: "补充材料"
});

/** 缺口状态（contracts.js GAP_STATUSES）。 */
export const GAP_STATUS_LABELS = Object.freeze({
	open: "待补检", searching: "补检中", waiting_material: "等待全文",
	resolved: "已解决", unresolved: "未解决"
});

/** 缺口类型（contracts.js GAP_TYPES）。 */
export const GAP_TYPE_LABELS = Object.freeze({
	unanswered: "未回答", condition_mismatch: "条件不符",
	contradiction: "相互矛盾", material_missing: "材料缺失"
});

/** 导出格式（contracts.js EXPORT_FORMATS）。 */
export const EXPORT_FORMAT_LABELS = Object.freeze({
	markdown: "Markdown", docx: "Word（docx）", ris: "RIS", bibtex: "BibTeX"
});

/** 导出记录状态（export.js REVIEW_EXPORT_STATUSES）。 */
export const EXPORT_STATUS_LABELS = Object.freeze({ pending: "生成中", succeeded: "成功", failed: "失败" });

/* ── 申请阶段（proposal）枚举中文映射（镜像 contracts.js 冻结枚举） ───────── */

/** 任务阶段（contracts.js REVIEW_STAGES）；新任务默认 proposal，历史任务兼容 fulltext。 */
export const STAGE_LABELS = Object.freeze({ proposal: "综述申请书", fulltext: "全文写作" });

/** 申请阶段调度状态（contracts.js PROPOSAL_STATES，review.proposalState）。 */
export const PROPOSAL_STATE_LABELS = Object.freeze({
	researching: "方向调研中", reports_ready: "报告就绪", synthesizing: "跨方向综合",
	supplement_pending: "补检待恢复",
	supplementing: "定向补检", generating: "生成申请书", exporting: "导出申请书", completed: "申请书完成"
});

/** 方向工作包类型（contracts.js DIRECTION_TASK_TYPES）。 */
export const DIRECTION_TASK_TYPE_LABELS = Object.freeze({ direction: "方向调研", comparison: "同类综述对比" });

/** 方向报告状态（contracts.js DIRECTION_REPORT_STATUSES）。 */
export const DIRECTION_REPORT_STATUS_LABELS = Object.freeze({ draft: "草稿", submitted: "已提交" });

/** 申请书文档状态（contracts.js PROPOSAL_DOC_STATUSES）。 */
export const PROPOSAL_DOC_STATUS_LABELS = Object.freeze({ draft: "草稿", generated: "已生成" });

/** 事件类型中文映射（contracts.js EVENT_TYPES）。 */
export const EVENT_TYPE_LABELS = Object.freeze({
	"review.created": "任务创建", "requirements.changed": "需求变更", "outline.changed": "大纲变更",
	"work_package.ready": "工作包就绪", "worker.started": "子智能体启动", "worker.checkpointed": "子智能体检查点",
	"worker.finished": "子智能体完成", "paper.linked": "文献关联", "material.ready": "材料就绪",
	"material.failed": "材料失败", "evidence.updated": "证据更新", "gap.created": "缺口登记",
	"section.revision_created": "正文版本创建", "review.paused": "任务暂停", "review.completed": "任务完成",
	"export.finished": "导出完成", "review.resumed": "任务继续", "work_package.updated": "工作包更新",
	"work_package.deleted": "工作包删除", "search.round_undone": "撤销检索轮次", "search.task_deleted": "删除检索任务",
	"direction_report.submitted": "方向报告提交", "direction_report.deleted": "方向报告撤回",
	"proposal.updated": "申请书更新", "proposal.state_changed": "申请书阶段变更",
	"proposal.supplement_approved": "补检批准", "proposal.docx_attached": "自定义 DOCX 挂载",
	"review.restarted": "重新开始", "review.stage_changed": "进入全文写作", "worker.salvaged": "超时成果抢救"
});

export const EXPORT_FORMATS = Object.freeze(["markdown", "docx", "ris", "bibtex"]);
export const EVIDENCE_RELATIONS = Object.freeze(["supports", "contradicts", "qualifies", "background"]);
export const SOURCE_LEVELS = Object.freeze(["abstract", "fulltext", "supplement"]);
export const GAP_TYPES = Object.freeze(["unanswered", "condition_mismatch", "contradiction", "material_missing"]);
export const SELECTIONS = Object.freeze(["pending", "included", "excluded", "priority"]);

/** 导出格式 → MIME（base64 下载用）。 */
export const EXPORT_MIME = Object.freeze({
	markdown: "text/markdown;charset=utf-8",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	ris: "application/x-research-info-systems;charset=utf-8",
	bibtex: "application/x-bibtex;charset=utf-8"
});

/**
 * 客户端镜像 gaps.js questionCoverage（纯函数，非 remote）：
 * 按章节问题统计非废弃证据覆盖；covered = 有证据且无相反证据。
 * questions 形状 {id,text}；evidence 为 review_list_evidence 返回行。
 */
export function computeQuestionCoverage(questions, evidence, sectionId) {
	const rows = (Array.isArray(evidence) ? evidence : [])
		.filter((row) => !row.deprecated && (sectionId == null || row.sectionId === sectionId));
	return (Array.isArray(questions) ? questions : []).map((question) => {
		const questionId = typeof question === "string" ? question : (question?.id ?? null);
		const text = typeof question === "string" ? question : String(question?.text ?? "");
		const matched = rows.filter((row) => row.questionId === questionId);
		const contradictionCount = matched.filter((row) => row.relation === "contradicts").length;
		return { questionId, text, evidenceCount: matched.length, contradictionCount, covered: matched.length > 0 && contradictionCount === 0 };
	});
}

/**
 * base64 → 浏览器下载（导出产物契约返回 base64，无下载 URL）。
 * 自包含实现，镜像宿主 lib.js downloadBlob/downloadBase64，不修改宿主 SDK。
 */
export function downloadBase64File(fileName, mime, base64) {
	const binary = atob(String(base64 ?? ""));
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
	const blob = new Blob([bytes], { type: mime || "application/octet-stream" });
	downloadBlob(fileName, blob);
}

export function downloadBlob(fileName, blob) {
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = fileName || "export.bin";
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** 与 contracts.js defaultRequirements 一致；不默认限定学科。 */
export const DEFAULT_REQUIREMENTS = Object.freeze({
	topic: "", purpose: "", timeRange: { from: null, to: null },
	inclusion: [], exclusion: [], languages: ["zh", "en"],
	targetLength: { unit: "words", value: null },
	comparisonDimensions: [], citationFormat: "numeric", notes: "",
	styleRegister: "general", targetJournal: "", voice: ""
});

/** 未提供项按默认值展示（仅展示层合并，不写回后端）。 */
export function withRequirementDefaults(requirements) {
	const source = requirements && typeof requirements === "object" ? requirements : {};
	return {
		...DEFAULT_REQUIREMENTS,
		...source,
		timeRange: { ...DEFAULT_REQUIREMENTS.timeRange, ...(source.timeRange ?? {}) },
		targetLength: { ...DEFAULT_REQUIREMENTS.targetLength, ...(source.targetLength ?? {}) },
		inclusion: Array.isArray(source.inclusion) ? source.inclusion : [],
		exclusion: Array.isArray(source.exclusion) ? source.exclusion : [],
		languages: Array.isArray(source.languages) ? source.languages : [...DEFAULT_REQUIREMENTS.languages],
		comparisonDimensions: Array.isArray(source.comparisonDimensions) ? source.comparisonDimensions : []
	};
}

const KNOWN_CODES = [
	"NOT_FOUND", "REVISION_CONFLICT", "DEPENDENCY_UNAVAILABLE", "MATERIAL_MISSING",
	"RATE_LIMITED", "PARSE_FAILED", "STALE_INPUT", "CANCELLED", "INVALID_ARGUMENT",
	"FEATURE_UNAVAILABLE", "CYCLE_REJECTED", "TIMEOUT"
];

/** 从错误对象/消息中提取稳定业务错误码；后端未就绪时识别为 NOT_IMPLEMENTED。 */
export function reviewErrorCode(error) {
	const direct = error?.code ?? error?.data?.code ?? error?.detail?.code;
	if (typeof direct === "string" && KNOWN_CODES.includes(direct)) return direct;
	const message = String(error?.message ?? error ?? "");
	for (const code of KNOWN_CODES) if (message.includes(code)) return code;
	if (/feature[-_ ]unavailable/i.test(message)) return "FEATURE_UNAVAILABLE";
	if (/is not a function|not implemented|unknown method|未知方法|方法不存在/i.test(message)) return "NOT_IMPLEMENTED";
	return "UNKNOWN";
}

/** 面向用户的中文错误说明；保留后端原始诊断信息。 */
export function reviewErrorMessage(error) {
	const code = reviewErrorCode(error);
	const message = String(error?.message ?? error ?? "未知错误");
	if (message.includes("review_restart") && (/HTTP 404/i.test(message) || code === "NOT_IMPLEMENTED")) {
		return "当前后台尚未加载综述重启接口。请完整退出并重新打开词元工坊，返回此节点后再提交。";
	}
	if (code === "NOT_IMPLEMENTED" || code === "FEATURE_UNAVAILABLE") {
		return `综述服务暂不可用（后端方法尚未就绪或插件未启用）：${message}`;
	}
	if (code === "REVISION_CONFLICT") return `内容已被其他会话修改：${message}`;
	if (code === "CYCLE_REJECTED") return `依赖存在循环，已拒绝保存：${message}`;
	if (code === "STALE_INPUT") return `输入版本已过期：${message}`;
	return message;
}

export function isRevisionConflict(error) { return reviewErrorCode(error) === "REVISION_CONFLICT"; }

function asArray(value) {
	if (Array.isArray(value)) return value;
	if (value && typeof value === "object") {
		for (const key of ["reviews", "tasks", "items", "workPackages", "packages", "sections", "history", "requirementHistory", "entries", "events", "papers", "evidence", "gaps", "revisions", "exports"]) {
			if (Array.isArray(value[key])) return value[key];
		}
	}
	return [];
}

/** 章节树拍平（后端返回带 children 的树）。 */
export function flattenSections(sections) {
	const rows = [];
	const walk = (nodes) => {
		for (const node of Array.isArray(nodes) ? nodes : []) {
			const { children, ...rest } = node;
			rows.push(rest);
			if (Array.isArray(children) && children.length) walk(children);
		}
	};
	walk(sections);
	return rows;
}

/** 生成稳定问题 ID（前端新建问题时使用；后端按原值保存）。 */
export function makeQuestionId() {
	return `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createReviewApi(call, projectId) {
	const invoke = (method, request = {}) => call(method, { request: { projectId, ...request } });
	return {
		invoke, call,
		async list(includeArchived = false) {
			return asArray(await invoke("review_list", { includeArchived }));
		},
		async create({ title, rawRequest, requestId, config, requirements }) {
			const result = await invoke("review_create", { title, rawRequest, requestId, config, requirements });
			return {
				reviewId: result?.reviewId ?? result?.review?.id ?? result?.task?.id ?? result?.id,
				revision: result?.revision, sessionId: result?.sessionId ?? null,
				task: result?.task ?? result?.review ?? null
			};
		},
		async get(reviewId) {
			const result = await invoke("review_get", { reviewId });
			return result?.review ?? result?.task ?? result;
		},
		rename(reviewId, title, expectedRevision) {
			return invoke("review_rename", { reviewId, title, expectedRevision });
		},
		archive(reviewId, archived, expectedRevision) {
			return invoke("review_archive", { reviewId, archived, expectedRevision });
		},
		delete(reviewId, expectedRevision) {
			return invoke("review_delete", { reviewId, expectedRevision });
		},
		bindSession(reviewId, sessionId) {
			return invoke("review_bind_session", { reviewId, sessionId });
		},
		updateRequirements(reviewId, patch, expectedRevision, note) {
			return invoke("review_update_requirements", { reviewId, patch, expectedRevision, note });
		},
		async requirementsHistory(reviewId) {
			const result = await invoke("review_requirements_history", { reviewId });
			return {
				requirements: result?.requirements ?? null,
				requirementsVersion: result?.requirementsVersion ?? null,
				history: asArray(result?.requirementHistory ?? result?.history ?? result)
			};
		},
		async getOutline(reviewId) {
			const result = await invoke("review_get_outline", { reviewId });
			const sections = result?.sections ?? result?.outline?.sections ?? [];
			return {
				outlineVersion: result?.outlineVersion ?? result?.outline?.outlineVersion ?? 0,
				sections: Array.isArray(sections) ? sections : [],
				workPackages: asArray(result?.workPackages),
				deletedSections: asArray(result?.deletedSections)
			};
		},
		updateOutline(reviewId, operations, expectedRevision) {
			return invoke("review_update_outline", { reviewId, operations, expectedRevision });
		},
		async planWorkPackages(reviewId, outlineVersion, workPackages) {
			return asArray(await invoke("review_plan_work_packages", { reviewId, outlineVersion, workPackages }));
		},
		async listWorkPackages(reviewId) {
			return asArray(await invoke("review_list_work_packages", { reviewId }));
		},
		updateWorkPackage(reviewId, workPackageId, patch, expectedRevision) {
			return invoke("review_update_work_package", { reviewId, workPackageId, patch, expectedRevision });
		},

		/* ── M03 执行编排（orchestrator.js） ── */
		start(reviewId, requestId, expectedRevision) { return invoke("review_start", { reviewId, requestId, expectedRevision }); },
		pause(reviewId) { return invoke("review_pause", { reviewId }); },
		// 仅在补检自动派发失败回退 supplement_pending 时使用：true 重试建包，false 带缺口定稿。
		resume(reviewId, { withSupplements, readerConcurrency } = {}) { return invoke("review_resume", { reviewId, withSupplements, readerConcurrency }); },
		cancel(reviewId) { return invoke("review_cancel", { reviewId }); },
		retryStep(reviewId, { stepId, workPackageId, force, failedReaders } = {}) { return invoke("review_retry_step", { reviewId, stepId, workPackageId, force, failedReaders }); },
		async events(reviewId, afterSequence = 0) {
			const result = await invoke("review_events", { reviewId, afterSequence });
			return { events: asArray(result?.events), latestSequence: result?.latestSequence ?? 0 };
		},
		overview(reviewId) { return invoke("review_overview", { reviewId }); },
		getSectionContext(reviewId, { workPackageId, sectionId, inputVersion } = {}) {
			return invoke("review_get_section_context", { reviewId, workPackageId, sectionId, inputVersion });
		},

		/* ── M04 共享文献池（pool.js） ── */
		async listPapers(reviewId, sectionId) {
			const result = await invoke("review_list_papers", { reviewId, sectionId });
			// 池列表行以 id 为主键（pool.js），待下载清单以 paperId 为主键（materials.js）；
			// 在边界统一补齐 paperId 别名，前端各面板（文献池/正文引用/证据来源）按 paperId 一致消费。
			const papers = asArray(result?.papers).map((paper) => ({ ...paper, paperId: paper.paperId ?? paper.id }));
			return { papers, total: result?.total ?? 0 };
		},
		setPaperSelection(reviewId, paperId, selection, selectionReason, expectedRevision) {
			return invoke("review_set_paper_selection", { reviewId, paperId, selection, selectionReason, expectedRevision });
		},
		linkPaper(reviewId, payload) { return invoke("review_link_paper", { reviewId, ...payload }); },
		listReviewSearchTasks(reviewId) {
			return invoke("review_grouping", { reviewId, includeSearchTasks: true });
		},

		/* ── M05 人工材料（materials.js，绝不自动下载） ── */
		async getDownloadList(reviewId, includeUnavailable = false) {
			const result = await invoke("review_get_download_list", { reviewId, includeUnavailable });
			return {
				items: asArray(result?.items), scope: result?.scope, total: result?.total ?? 0,
				runStatus: result?.runStatus ?? null, includeUnavailable: Boolean(result?.includeUnavailable),
				waitingWorkPackageIds: asArray(result?.waitingWorkPackageIds)
			};
		},
		addPendingToReading(reviewId, folderName, paperIds) {
			return invoke("review_add_pending_to_reading", {
				reviewId,
				...(folderName ? { folderName } : {}),
				...(Array.isArray(paperIds) && paperIds.length ? { paperIds } : {})
			});
		},
		uploadMaterial(reviewId, payload) { return invoke("review_upload_material", { reviewId, ...payload }); },
		attachMaterial(reviewId, paperId, bundleId, expectedRevision) {
			return invoke("review_attach_material", { reviewId, paperId, bundleId, expectedRevision });
		},
		markMaterialUnavailable(reviewId, paperId, reason, skip, expectedRevision) {
			return invoke("review_mark_material_unavailable", { reviewId, paperId, reason, skip, expectedRevision });
		},
		retryMaterialParse(reviewId, paperId, expectedRevision) {
			return invoke("review_retry_material_parse", { reviewId, paperId, expectedRevision });
		},
		/** 项目级缺失全文清单（B4）：跨综述汇总仍缺正文/补充材料的论文与等待章节。 */
		materialBacklog(reviewId) {
			return invoke("review_material_backlog", reviewId ? { reviewId } : {});
		},
		/** 摘要降级（批量）：标记 skipped/unavailable、登记缺口并唤醒等待章节。 */
		batchSkipMaterials(reviewId, paperIds, { reason, skip = true } = {}) {
			return invoke("review_batch_skip_materials", { reviewId, paperIds, reason, skip });
		},
		/** 浏览器批量捕获（复用宿主 manual_capture_browser_batch），返回 handoffUrl/batch/skipped。 */
		batchBrowserCapture(bundleIds) {
			return call("manual_capture_browser_batch", { request: { projectId, bundleIds } });
		},
		/** 查询当前课题的浏览器捕获任务列表（用于批量补全进度轮询）。 */
		listCaptureTasks() {
			return call("manual_capture_list", { request: { projectId } });
		},

		/* ── M06 证据（evidence.js） ── */
		async listEvidence(reviewId, filters = {}) {
			const result = await invoke("review_list_evidence", { reviewId, ...filters });
			return { evidence: asArray(result?.evidence), total: result?.total ?? 0 };
		},
		saveEvidence(reviewId, workPackageId, inputVersion, evidence) {
			return invoke("review_save_evidence", { reviewId, workPackageId, inputVersion, evidence });
		},
		updateEvidence(reviewId, evidenceId, patch, expectedRevision) {
			return invoke("review_update_evidence", { reviewId, evidenceId, expectedRevision, ...patch });
		},

		/* ── M07 缺口（gaps.js） ── */
		async listGaps(reviewId, filters = {}) {
			const result = await invoke("review_list_gaps", { reviewId, ...filters });
			return { gaps: asArray(result?.gaps), total: result?.total ?? 0 };
		},
		recordGap(reviewId, payload) { return invoke("review_record_gap", { reviewId, ...payload }); },
		resolveGap(reviewId, gapId, payload, expectedRevision) {
			return invoke("review_resolve_gap", { reviewId, gapId, expectedRevision, ...payload });
		},

		/* ── 正文版本（revisions.js，git 跟踪 md 为唯一正文来源） ── */
		saveSectionRevision(reviewId, payload) { return invoke("review_save_section_revision", { reviewId, ...payload }); },
		async readSectionBody(reviewId, sectionId) {
			const result = await invoke("review_read_section_body", { reviewId, sectionId });
			return result?.content ?? "";
		},
		async listRevisions(reviewId, filters = {}) {
			const result = await invoke("review_list_revisions", { reviewId, ...filters });
			return { revisions: asArray(result?.revisions), total: result?.total ?? 0 };
		},
		async getRevision(reviewId, revisionId) {
			const result = await invoke("review_get_revision", { reviewId, revisionId });
			return result?.revision ?? result;
		},
		rejectSection(reviewId, { sectionId, feedback, expectedRevision } = {}) {
			return invoke("review_reject_section", { reviewId, sectionId, feedback, expectedRevision });
		},
		evaluateStyle(reviewId, sectionId) { return invoke("review_evaluate_style", { reviewId, sectionId }); },
		reviseSectionStyle(reviewId, payload) { return invoke("review_revise_section_style", { reviewId, ...payload }); },

		/* ── M09 整合与导出（integrate.js / export.js） ── */
		integrate(reviewId, expectedRevision, sourceRevisionId, mode) {
			return invoke("review_integrate", {
				reviewId,
				expectedRevision,
				...(sourceRevisionId ? { mode: "targeted", sourceRevisionId } : mode ? { mode } : {})
			});
		},
		listModels() {
			return invoke("review_list_models", {});
		},
		updateConfig(reviewId, { pipelineVersion, modelRouting } = {}, expectedRevision) {
			return invoke("review_update_config", { reviewId, pipelineVersion, modelRouting, expectedRevision });
		},
		exportReview(reviewId, { revisionId, formats, journalTemplate, expectedRevision } = {}) {
			return invoke("review_export", { reviewId, revisionId, formats, journalTemplate, expectedRevision });
		},
		async listExports(reviewId, filters = {}) {
			const result = await invoke("review_list_exports", { reviewId, ...filters });
			return { exports: asArray(result?.exports), total: result?.total ?? 0 };
		},
		downloadExport(reviewId, exportId) { return invoke("review_download_export", { reviewId, exportId }); },

		/* ── 申请阶段（proposal）：方向报告 + 申请书 ── */
		getProposal(reviewId, proposalId) {
			return invoke("review_get_proposal", { reviewId, proposalId });
		},
		saveProposal(reviewId, proposal, { proposalId, expectedRevision } = {}) {
			return invoke("review_save_proposal", { reviewId, proposalId, proposal, expectedRevision });
		},
		// 申请书版式模板来自宿主模板管理（documents 域），不带 projectId。
		async listProposalTemplates() {
			const result = await call("note_templates_list", { request: { kind: "proposal" } });
			return { templates: asArray(result?.templates), defaultId: result?.defaultId ?? null };
		},
		/** 综述骨架参考：模板管理中的已保存版本（只读）。 */
		async listSkeletons() {
			const result = await invoke("review_list_skeletons", {});
			return { skeletons: asArray(result?.skeletons) };
		},
		getSkeleton(reviewId, { id, version } = {}) {
			return invoke("review_get_skeleton", { reviewId, ...(id ? { id } : {}), ...(version ? { version } : {}) });
		},
		setSkeleton(reviewId, { id, version, expectedRevision } = {}) {
			return invoke("review_set_skeleton", { reviewId, id: id ?? null, ...(version ? { version } : {}), expectedRevision });
		},
		async resolveNoteTemplate(id, version) {
			const result = await call("note_templates_resolve", { request: { id, ...(version ? { version } : {}) } });
			return result?.template ?? null;
		},
		synthesizeProposal(reviewId) { return invoke("review_synthesize_proposal", { reviewId }); },
		exportProposal(reviewId, { proposalId, formats, expectedRevision } = {}) {
			return invoke("review_export_proposal", { reviewId, proposalId, formats, expectedRevision });
		},
		validateProposal(reviewId, proposalId) { return invoke("review_validate_proposal", { reviewId, proposalId }); },
		attachProposalDocx(reviewId, { proposalId, fileName, dataBase64, expectedRevision } = {}) {
			return invoke("review_attach_proposal_docx", { reviewId, proposalId, fileName, dataBase64, expectedRevision });
		},
		async listDirectionReports(reviewId, filters = {}) {
			const result = await invoke("review_list_direction_reports", { reviewId, ...filters });
			return { reports: asArray(result?.reports), total: result?.total ?? 0, submittedCount: result?.submittedCount ?? 0 };
		},
		async getDirectionReport(reviewId, { reportId, workPackageId } = {}) {
			const result = await invoke("review_get_direction_report", { reviewId, reportId, workPackageId });
			return result?.report ?? null;
		},
		saveDirectionReport(reviewId, workPackageId, report, { inputVersion, expectedRevision } = {}) {
			return invoke("review_save_direction_report", { reviewId, workPackageId, report, inputVersion, expectedRevision });
		},
		submitDirectionReport(reviewId, { workPackageId, reportId, inputVersion } = {}) {
			return invoke("review_submit_direction_report", { reviewId, workPackageId, reportId, inputVersion });
		},
		refreshAnnotations(reviewId, { paperIds, batchSize } = {}) {
			return invoke("review_refresh_annotations", { reviewId, paperIds, batchSize });
		},
		async checkRestart() {
			try { await invoke("review_restart", { checkOnly: true }); }
			catch (error) {
				// Older implementations require a confirmation and reject this non-mutating probe.
				if (!String(error?.message ?? error).includes("请在面板确认重启范围")) throw error;
			}
		},
		restart(reviewId, node, expectedRevision, options = {}) {
			return invoke("review_restart", { ...options, reviewId, node, expectedRevision, panelConfirmed: true });
		},
		startFulltext(reviewId, config, expectedRevision) {
			return invoke("review_start_fulltext", { reviewId, config, expectedRevision, panelConfirmed: true });
		}
	};
}