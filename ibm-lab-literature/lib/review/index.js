/**
 * iBM Lab 文献综述 — 领域服务聚合（M00）。
 *
 * reviewMethods 混入 LabLiteratureTasksService（见 workflows.js）。基础助手在
 * 本文件；各业务子模块按批次实现并以独立文件归属，避免并行开发互相覆盖：
 *   tasks.js(M01) outline.js(M02) orchestrator.js(M03) pool.js(M04)
 *   materials.js(M05) evidence.js(M06) gaps.js(M07) revisions.js(M08)
 *   integrate.js/export.js(M09)
 *   proposal-reports.js/proposal-synthesis.js/proposal-document.js/proposal-export.js(U05-U09 申请书阶段)
 * 子智能体只经领域服务工具读写，不并发直接编辑共享 JSON。
 */

import { join } from "node:path";
import { ReviewStore } from "./store.js";
import { RealSearchAdapter, createTestAdapters } from "./adapters.js";
import { RealWorkerAdapter } from "./worker-adapter.js";
import { RealReadingAdapter } from "./reading-adapter.js";
import { ReviewError } from "./contracts.js";

import { reviewRestartMethods } from "./restart.js";
import { reviewTaskMethods } from "./tasks.js";
import { reviewOutlineMethods } from "./outline.js";
import { reviewOrchestratorMethods } from "./orchestrator.js";
import { reviewPoolMethods } from "./pool.js";
import { reviewMaterialMethods } from "./materials.js";
import { reviewEvidenceMethods } from "./evidence.js";
import { reviewGapMethods } from "./gaps.js";
import { reviewRevisionMethods } from "./revisions.js";
import { reviewIntegrateMethods } from "./integrate.js";
import { reviewExportMethods } from "./export.js";
import { reviewStyleMethods } from "./style.js";
import { reviewProposalReportMethods } from "./proposal-reports.js";
import { reviewProposalSynthesisMethods } from "./proposal-synthesis.js";
import { reviewProposalExportMethods } from "./proposal-export.js";
import { reviewProposalValidateMethods } from "./proposal-validate.js";
import { reviewSkeletonMethods } from "./skeleton.js";
import { reviewFulltextTransitionMethods } from "./fulltext-transition.js";
import { reviewMaterialBacklogMethods } from "./material-backlog.js";
import { reviewDirectionProgressMethods } from "./direction-progress.js";

export const reviewBaseMethods = {
	/** 懒加载每课题存储；测试可经 reviewUseTestAdapters 注入替身。 */
	reviewStore() {
		if (!this._reviewStore) this._reviewStore = new ReviewStore(this.ctx.ibmCore);
		return this._reviewStore;
	},

	/** 综述正文专用 git 仓库目录：<workspace>/review-article；git 是唯一版本来源。 */
	async reviewArticleDir(projectId) {
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		return join(workspace.path, "review-article");
	},

	reviewAdapters() {
		if (!this._reviewAdapters) {
			this._reviewAdapters = {
				search: new RealSearchAdapter(this.ctx.ibmCore, this),
				reading: new RealReadingAdapter(this.ctx, this),
				worker: new RealWorkerAdapter(this.ctx)
			};
		}
		return this._reviewAdapters;
	},

	reviewUseTestAdapters(script = {}) {
		this._reviewAdapters = createTestAdapters(script);
		return this._reviewAdapters;
	},

	requireReview(store, reviewId) {
		const review = store.reviews[reviewId];
		if (!review) throw new ReviewError("NOT_FOUND", `综述任务 '${reviewId}' 不存在`);
		return review;
	},

	emitReviewEvent(store, reviewId, type, detail = {}) {
		return this.reviewStore().appendEvent(store, reviewId, type, detail);
	},

	/** 任务活动展示行：以持久化业务状态为准，不用模型估计百分比。 */
	reviewActivityRows() {
		const rows = [];
		const store = this._reviewStore;
		if (!store) return rows;
		return rows;
	}
};

export const reviewMethods = {
	...reviewBaseMethods,
	...reviewTaskMethods,
	...reviewRestartMethods,
	...reviewOutlineMethods,
	...reviewOrchestratorMethods,
	...reviewPoolMethods,
	...reviewMaterialMethods,
	...reviewEvidenceMethods,
	...reviewGapMethods,
	...reviewRevisionMethods,
	...reviewIntegrateMethods,
	...reviewExportMethods,
	...reviewStyleMethods,
	...reviewProposalReportMethods,
	...reviewProposalSynthesisMethods,
	...reviewProposalExportMethods,
	...reviewProposalValidateMethods,
	...reviewSkeletonMethods,
	...reviewFulltextTransitionMethods,
	...reviewMaterialBacklogMethods,
	...reviewDirectionProgressMethods
};

export { ReviewStore } from "./store.js";
export * from "./contracts.js";
export { REVIEW_MODEL_ROLES, REVIEW_PIPELINE_VERSIONS, normalizeModelSelection, normalizeModelRouting, normalizePipelineVersion, resolveModelForRole, listAvailableModels } from "./model-routing.js";
export { RealSearchAdapter, createTestAdapters } from "./adapters.js";
export { RealWorkerAdapter } from "./worker-adapter.js";
export { RealReadingAdapter } from "./reading-adapter.js";
export { buildProposalDocument } from "./proposal-document.js";
export { buildSynthesisBrief, normalizeGeneratedProposal, supplementBudgetStatus, selectedPaperIdSet } from "./proposal-synthesis.js";
export { normalizeReportContent } from "./proposal-reports.js";
export { normalizeProposalContent } from "./proposal-export.js";
export { normalizeProposalTemplate, countWords, DEFAULT_FORBIDDEN_LABELS } from "dsh-lab-agent/proposal-template";
export { assertWorkPackageGranularity } from "./outline.js";
export { normalizeFulltextConfig, buildFulltextWorkPackageSpecs, planFulltextMapping, languagePlanLabel, FULLTEXT_TRANSITION_STEPS } from "./fulltext-transition.js";
export { verifyCitationIntegrity } from "./integrate.js";
export { buildMaterialBacklog } from "./material-backlog.js";
export { buildDirectionProgress, directionGroupKey, directionToolProgress, DIRECTION_STALL_MS } from "./direction-progress.js";
export { serializeProposalMarkdown, formatProposalBibliographyEntry, proposalLabels, PROPOSAL_LABELS } from "./export.js";
export {
	FIGURE_SLOT_KINDS, parseFigureSlotBody, serializeFigureSlotBlock, stripFigureSlotBlocks,
	extractFigureSlots, countMarkdownTables, renumberFiguresAndTables,
	buildFigureProductionList, renderFigureProductionMarkdown, renderCoverageLedgerMarkdown
} from "./figures.js";
export {
	extractInlinePaperIds, hasInlinePaperAnchors, hasInlineNumericCitations,
	formatCitationNumbers, rewriteBodyCitations, buildCoverageLedger,
	aggregateCoverageLedgers, extractBodyMetrics
} from "./citations.js";