/**
 * iBM Lab 文献综述 — 申请书读取/编辑/导出（U08）。契约见 contracts.js。
 *
 * 申请书独立于全文整合版本：reviewGetProposal 读取、reviewSaveProposal 编辑元数据与内容
 * （标题/作者/语言/投稿日期/四个论证/详细大纲/书目），编辑绝不触发检索/精读/子智能体；
 * reviewExportProposal 以 buildProposalDocument 构建九段式表单文档，复用 export.js 的
 * 序列化与写盘 seam（_reviewRenderExport/_reviewWriteExportFile），产物路径
 * <workspace>/review-exports/<reviewId>/<proposalId>/<exportId>.<ext>，导出记录 kind="proposal"
 * 且绑定 proposalId。失败隔离：单格式失败只标记该记录 failed；重试只重新序列化同一申请书，
 * 绝不重新检索。语言/作者/排版修改只影响渲染，不重检索（语言存于 proposal.language）。
 *
 * 事务规则：校验/派生/文件 I/O 一律在事务外；事务内只落盘、expectRevision/bumpRevision 与
 * emitReviewEvent。get/list 只读。冻结事件 proposal.updated、export.finished。
 */

import { Buffer } from "node:buffer";
import { join } from "node:path";
import { createReviewProposal, createReviewExport, ReviewError, reviewStage, normalizeProposalTemplateRef } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { normalizeExportFormats } from "./export.js";
import { buildProposalDocument } from "./proposal-document.js";
import { normalizeProposalTemplate } from "dsh-lab-agent/proposal-template";
import { selectedPaperIdSet } from "./proposal-synthesis.js";
import { atomicWrite } from "../tasks/shared.js";

const EXPORT_DIRECTORY = "review-exports";

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringArray(value) {
	return (Array.isArray(value) ? value : []).map(item => String(item ?? "").trim()).filter(Boolean);
}

function inPool(raw, reviewId, paperId) {
	const paper = raw.papers?.[paperId];
	if (!paper) return false;
	if (paper.reviewId === reviewId) return true;
	return Object.values(raw.paperLinks ?? {}).some(link => link.reviewId === reviewId && link.paperId === paperId);
}

function sortProposals(rows) {
	return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id));
}

function latestProposal(raw, reviewId) {
	return sortProposals(Object.values(raw.proposals ?? {}).filter(row => row.reviewId === reviewId))[0] ?? null;
}

/** 申请书可编辑字段（内容/元数据）；status/directionReportIds/basedOn 由综合流水线管理。 */
const PROPOSAL_EDITABLE_FIELDS = [
	"title", "authors", "submissionDate", "language", "importance", "significance",
	"readership", "existingReviews", "existingReviewPaperIds", "sections", "bibliographyPaperIds",
	"supplementRequests", "proposalTemplate", "proposalTemplateRef", "additionalReadingPaperIds"
];

/** 申请书章节允许键（D10：未知键显式报错，不再静默丢弃）。 */
const PROPOSAL_SECTION_FIELDS = ["sectionId", "title", "contentNote", "keyPaperIds"];

/** 规范化申请书编辑内容（纯函数）：类型校验 + 文献池成员过滤 + I3 筛选过滤；未知字段拒绝。 */
export function normalizeProposalContent(raw, reviewId, input) {
	if (!isPlainObject(input)) throw new ReviewError("INVALID_ARGUMENT", "申请书内容 proposal 必须是对象");
	const unknown = Object.keys(input).filter(key => !PROPOSAL_EDITABLE_FIELDS.includes(key));
	if (unknown.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `申请书含不支持的编辑字段：${unknown.join("、")}（允许：${PROPOSAL_EDITABLE_FIELDS.join("、")}）`, { unknown });
	}
	const selectedIds = selectedPaperIdSet(raw, reviewId);
	const patch = {};
	if (input.title !== undefined) patch.title = String(input.title ?? "").trim();
	if (input.submissionDate !== undefined) patch.submissionDate = String(input.submissionDate ?? "").trim();
	if (input.language !== undefined) {
		if (!["zh", "en"].includes(input.language)) throw new ReviewError("INVALID_ARGUMENT", "language 仅支持 zh/en");
		patch.language = input.language;
	}
	for (const field of ["importance", "significance", "readership", "existingReviews"]) {
		if (input[field] !== undefined) patch[field] = String(input[field] ?? "").trim();
	}
	if (input.authors !== undefined) {
		patch.authors = (Array.isArray(input.authors) ? input.authors : [])
			.map(item => isPlainObject(item)
				? { name: String(item.name ?? "").trim(), affiliation: String(item.affiliation ?? "").trim(), email: String(item.email ?? "").trim(), orcid: String(item.orcid ?? "").trim(), homepage: String(item.homepage ?? "").trim() }
				: { name: String(item ?? "").trim(), affiliation: "", email: "", orcid: "", homepage: "" })
			.filter(item => item.name || item.affiliation || item.email || item.orcid || item.homepage);
	}
	if (input.existingReviewPaperIds !== undefined) patch.existingReviewPaperIds = [...new Set(stringArray(input.existingReviewPaperIds))].filter(id => inPool(raw, reviewId, id));
	if (input.bibliographyPaperIds !== undefined) patch.bibliographyPaperIds = [...new Set(stringArray(input.bibliographyPaperIds))].filter(id => inPool(raw, reviewId, id));
	if (input.sections !== undefined) {
		patch.sections = (Array.isArray(input.sections) ? input.sections : [])
			.filter(isPlainObject)
			.map(section => {
				const unknownKeys = Object.keys(section).filter(key => !PROPOSAL_SECTION_FIELDS.includes(key));
				if (unknownKeys.length > 0) {
					throw new ReviewError("INVALID_ARGUMENT", `申请书章节含不支持的字段：${unknownKeys.join("、")}（允许：${PROPOSAL_SECTION_FIELDS.join("、")}）`, { unknown: unknownKeys });
				}
				return {
					sectionId: section.sectionId ?? null,
					title: String(section.title ?? "").trim(),
					contentNote: String(section.contentNote ?? "").trim(),
					// I3：章节关键文献只认池内 included/priority（excluded/pending 一律过滤）。
					keyPaperIds: [...new Set(stringArray(section.keyPaperIds))].filter(id => inPool(raw, reviewId, id) && selectedIds.has(id))
				};
			});
	}
	if (input.proposalTemplate !== undefined) patch.proposalTemplate = normalizeProposalTemplate(input.proposalTemplate);
	if (input.proposalTemplateRef !== undefined) patch.proposalTemplateRef = normalizeProposalTemplateRef(input.proposalTemplateRef);
	if (input.additionalReadingPaperIds !== undefined) patch.additionalReadingPaperIds = [...new Set(stringArray(input.additionalReadingPaperIds))].filter(id => inPool(raw, reviewId, id));
	if (input.supplementRequests !== undefined) {
		patch.supplementRequests = (Array.isArray(input.supplementRequests) ? input.supplementRequests : [])
			.map(item => isPlainObject(item)
				? { query: String(item.query ?? "").trim(), reason: String(item.reason ?? "").trim(), sectionId: item.sectionId ?? null }
				: { query: String(item ?? "").trim(), reason: "", sectionId: null })
			.filter(item => item.query);
	}
	return patch;
}

export const reviewProposalExportMethods = {
	/** 读取申请书（只读）：proposalId 或最新一份；附方向报告数与文献池规模供工作台展示。 */
	async reviewGetProposal({ projectId, reviewId, proposalId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const proposal = proposalId ? raw.proposals?.[proposalId] : latestProposal(raw, reviewId);
		if (proposalId && (!proposal || proposal.reviewId !== reviewId)) throw new ReviewError("NOT_FOUND", `申请书 '${proposalId}' 不存在`);
		const reports = Object.values(raw.directionReports ?? {}).filter(row => row.reviewId === reviewId);
		return {
			reviewId, stage: reviewStage(review), proposalState: review.proposalState ?? null,
			proposal: proposal ?? null,
			directionReportCount: reports.length,
			submittedDirectionReportCount: reports.filter(row => row.status === "submitted").length
		};
	},

	/**
	 * 编辑申请书（主智能体工具 lab_review_save_proposal / 用户工作台）：只改元数据与内容，
	 * 绝不触发检索/精读/子智能体。无申请书时按编辑内容创建草案。编辑已生成申请书 → 回到
	 * 草案（提示需重导出，但不重检索）。语言存于 proposal.language，与检索语言解耦。
	 */
	async reviewSaveProposal({ projectId, reviewId, proposalId, proposal, expectedRevision, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		if (reviewStage(review) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "申请书编辑仅用于申请书阶段。");
		const patch = normalizeProposalContent(raw, reviewId, proposal ?? {});
		return this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			expectRevision(diskReview, expectedRevision, "综述任务");
			let row = proposalId ? disk.proposals?.[proposalId] : latestProposal(disk, reviewId);
			if (proposalId && (!row || row.reviewId !== reviewId)) throw new ReviewError("NOT_FOUND", `申请书 '${proposalId}' 不存在`);
			// I1 写入强制：书目 ≡ ∪章节关键文献。显式书目与并集不符 → 拒绝并列差集；
			// 只改章节未给书目 → 自动派生书目（部分字段编辑幂等替换，不暗中追加）。
			const effectiveSections = patch.sections !== undefined ? patch.sections : (row?.sections ?? []);
			const union = [...new Set(effectiveSections.flatMap(section => section?.keyPaperIds ?? []))];
			if (patch.bibliographyPaperIds !== undefined) {
				const unionSet = new Set(union);
				const bibSet = new Set(patch.bibliographyPaperIds);
				const missing = union.filter(id => !bibSet.has(id));
				const extra = patch.bibliographyPaperIds.filter(id => !unionSet.has(id));
				if (missing.length > 0 || extra.length > 0) {
					throw new ReviewError("INVALID_ARGUMENT", `书目必须等于章节关键文献并集（I1）：${missing.length > 0 ? `章节引用但书目缺失 ${missing.join("、")}；` : ""}${extra.length > 0 ? `书目含未被章节引用 ${extra.join("、")}；` : ""}请改章节关键文献或移除多余书目条目（未被引用的有效文献请放 additionalReadingPaperIds 延伸阅读）。`, { missing, extra });
				}
			} else if (patch.sections !== undefined) {
				patch.bibliographyPaperIds = union;
			}
			if (row) {
				Object.assign(row, patch);
				if (row.status === "generated") row.status = "draft";
				bumpRevision(row);
			} else {
				row = createReviewProposal(projectId, { reviewId, status: "draft", ...patch });
				disk.proposals[row.id] = row;
			}
			bumpRevision(diskReview);
			this.emitReviewEvent(disk, reviewId, "proposal.updated", {
				entityId: row.id, revision: row.revision,
				payload: { proposalId: row.id, status: row.status, fields: Object.keys(patch), by: callerSessionId ?? "user" }
			});
			return { reviewId, proposalId: row.id, status: row.status, revision: diskReview.revision, proposal: row };
		});
	},

	/**
	 * 导出申请书（主智能体工具 lab_review_export_proposal / 工作台导出）：缺省 docx+markdown，
	 * 也支持 ris/bibtex（书目共用）。一次 snapshot 绑定申请书，buildProposalDocument 构建表单
	 * 文档；每格式 pending → 事务外序列化/原子写/哈希 → finalize + export.finished；失败隔离，
	 * 重试只重新序列化同一申请书，绝不重新检索/精读/子智能体。
	 */
	async reviewExportProposal({ projectId, reviewId, proposalId, formats, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		const proposal = proposalId ? raw.proposals?.[proposalId] : latestProposal(raw, reviewId);
		if (!proposal || proposal.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "尚无申请书，请先生成或编辑申请书（lab_review_synthesize_proposal / lab_review_save_proposal）");
		const requestedFormats = (formats === undefined || formats === null) ? ["docx", "markdown"] : normalizeExportFormats(formats);
		// I1：导出只用申请书自身书目与显式延伸阅读，绝不追加方向报告文献。
		const document = buildProposalDocument({ review, proposal, papers: raw.papers ?? {}, sections: raw.sections ?? {} });
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const directory = join(workspace.path, EXPORT_DIRECTORY, reviewId, proposal.id);

		const records = await this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			expectRevision(diskReview, expectedRevision, "综述任务");
			if (diskReview.restartVersion !== review.restartVersion) throw new ReviewError("STALE_INPUT", "综述已重新开始");
			const created = requestedFormats.map(format => {
				const record = createReviewExport(projectId, { reviewId, kind: "proposal", proposalId: proposal.id, revisionId: null, format, status: "pending" });
				disk.exports[record.id] = record;
				return record;
			});
			bumpRevision(diskReview);
			return created;
		});

		const results = [];
		for (const record of records) {
			try {
				const data = await this._reviewRenderExport(record.format, document);
				const written = await this._reviewWriteExportFile({ directory, exportId: record.id, format: record.format, data });
				const finalized = await this.reviewStore().mutate(projectId, disk => {
					const diskReview = this.requireReview(disk, reviewId);
					const row = disk.exports[record.id];
					row.status = "succeeded";
					row.filePath = written.filePath;
					row.contentHash = written.contentHash;
					row.error = null;
					bumpRevision(row);
					bumpRevision(diskReview);
					this.emitReviewEvent(disk, reviewId, "export.finished", {
						entityId: row.id, revision: row.revision,
						payload: { exportId: row.id, format: row.format, kind: "proposal", proposalId: proposal.id, status: "succeeded", contentHash: written.contentHash }
					});
					return { exportId: row.id, format: row.format, proposalId: proposal.id, status: row.status, filePath: row.filePath, contentHash: row.contentHash, bytes: written.bytes, error: null, revision: diskReview.revision };
				});
				results.push(finalized);
			} catch (error) {
				const code = error?.code && typeof error.code === "string" ? error.code : "DEPENDENCY_UNAVAILABLE";
				const message = error?.message ?? String(error);
				const finalized = await this.reviewStore().mutate(projectId, disk => {
					const diskReview = this.requireReview(disk, reviewId);
					const row = disk.exports[record.id];
					row.status = "failed";
					row.error = { code, message };
					bumpRevision(row);
					bumpRevision(diskReview);
					this.emitReviewEvent(disk, reviewId, "export.finished", {
						entityId: row.id, revision: row.revision,
						payload: { exportId: row.id, format: row.format, kind: "proposal", proposalId: proposal.id, status: "failed", contentHash: null }
					});
					return { exportId: row.id, format: row.format, proposalId: proposal.id, status: row.status, filePath: null, contentHash: null, bytes: null, error: row.error, revision: diskReview.revision };
				});
				results.push(finalized);
			}
		}
		// 版式契约随导出落盘（proposal-contract.json）：模板 + 编号书目 + 延伸阅读 + 校验结果，
		// 供用户/脚本核对版式可编程性；写入失败不阻断导出（best-effort）。
		let contractPath = null;
		try {
			const validation = reviewStage(review) === "proposal" && typeof this.reviewValidateProposal === "function"
				? await this.reviewValidateProposal({ projectId, reviewId, proposalId: proposal.id })
				: null;
			const contract = {
				kind: "proposal-contract",
				reviewId,
				proposalId: proposal.id,
				generatedAt: new Date().toISOString(),
				template: document.template,
				sections: document.sections.map(section => ({ sectionId: section.sectionId, title: section.title, numberPath: section.numberPath, depth: section.depth, citations: section.citations })),
				bibliography: document.bibliography.map(entry => ({ number: entry.number, paperId: entry.paperId, title: entry.title, doi: entry.doi })),
				additionalReading: document.additionalReading.map(entry => ({ number: entry.number, paperId: entry.paperId, title: entry.title, doi: entry.doi })),
				validation: validation ? { ok: validation.ok, violations: validation.violations, stats: validation.stats } : null
			};
			contractPath = join(directory, "proposal-contract.json");
			await atomicWrite(contractPath, Buffer.from(JSON.stringify(contract, null, 2), "utf8"));
		} catch (error) {
			contractPath = null;
			this.ctx?.logger?.warn?.(`申请书契约文件写入失败 ${proposal.id}: ${error?.message ?? error}`);
		}
		return {
			reviewId, proposalId: proposal.id, directory, contractPath,
			exports: results,
			succeeded: results.filter(row => row.status === "succeeded").map(row => row.format),
			failed: results.filter(row => row.status === "failed").map(row => row.format),
			revision: results.at(-1)?.revision ?? review.revision
		};
	},

	/**
	 * 挂载用户自定义 DOCX（lab_review_attach_proposal_docx / 工作台）：用户按自己的版式
	 * 模板改好申请书后上传，作为 source=user-attached 的导出记录挂到申请书，可经
	 * reviewDownloadExport 下载。校验 base64 非空、≤20MB、ZIP 魔数（PK\x03\x04）；
	 * 绝不改动申请书内容字段，只记录 attachedDocxExportId。
	 */
	async reviewAttachProposalDocx({ projectId, reviewId, proposalId, fileName, dataBase64, expectedRevision, callerSessionId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof dataBase64 !== "string" || !dataBase64.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺少文件内容 dataBase64（DOCX 文件的 base64 编码）");
		const data = Buffer.from(dataBase64, "base64");
		if (data.length === 0) throw new ReviewError("INVALID_ARGUMENT", "文件内容为空或 base64 无效");
		if (data.length > 20 * 1024 * 1024) throw new ReviewError("INVALID_ARGUMENT", "DOCX 文件超过 20MB 上限");
		if (data.subarray(0, 4).toString("hex") !== "504b0304") throw new ReviewError("INVALID_ARGUMENT", "文件不是有效的 DOCX（ZIP 魔数不符，请上传 .docx 而非 .doc 或改扩展名的文件）");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		if (reviewStage(review) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "自定义 DOCX 挂载仅用于申请书阶段");
		const proposal = proposalId ? raw.proposals?.[proposalId] : latestProposal(raw, reviewId);
		if (!proposal || proposal.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "尚无申请书，请先生成或编辑申请书");
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const directory = join(workspace.path, EXPORT_DIRECTORY, reviewId, proposal.id);
		const record = await this.reviewStore().mutate(projectId, disk => {
			const diskReview = this.requireReview(disk, reviewId);
			expectRevision(diskReview, expectedRevision, "综述任务");
			const row = createReviewExport(projectId, { reviewId, kind: "proposal", proposalId: proposal.id, revisionId: null, format: "docx", status: "pending", source: "user-attached" });
			disk.exports[row.id] = row;
			bumpRevision(diskReview);
			return row;
		});
		try {
			const written = await this._reviewWriteExportFile({ directory, exportId: record.id, format: "docx", data });
			return await this.reviewStore().mutate(projectId, disk => {
				const diskReview = this.requireReview(disk, reviewId);
				const row = disk.exports[record.id];
				row.status = "succeeded";
				row.filePath = written.filePath;
				row.contentHash = written.contentHash;
				row.error = null;
				bumpRevision(row);
				const proposalRow = disk.proposals?.[proposal.id];
				if (proposalRow) { proposalRow.attachedDocxExportId = row.id; bumpRevision(proposalRow); }
				bumpRevision(diskReview);
				this.emitReviewEvent(disk, reviewId, "proposal.docx_attached", {
					entityId: row.id, revision: row.revision,
					payload: { proposalId: proposal.id, exportId: row.id, fileName: typeof fileName === "string" ? fileName : null, bytes: written.bytes, by: callerSessionId ?? "user" }
				});
				return { reviewId, proposalId: proposal.id, exportId: row.id, status: "succeeded", filePath: written.filePath, contentHash: written.contentHash, bytes: written.bytes, revision: diskReview.revision };
			});
		} catch (error) {
			await this.reviewStore().mutate(projectId, disk => {
				const row = disk.exports[record.id];
				if (row && row.status === "pending") {
					row.status = "failed";
					row.error = { code: error?.code && typeof error.code === "string" ? error.code : "DEPENDENCY_UNAVAILABLE", message: error?.message ?? String(error) };
					bumpRevision(row);
				}
			}).catch(() => { /* 失败标记 best-effort，原始错误照常抛出 */ });
			throw error;
		}
	}
};