/**
 * iBM Lab 文献综述 — 申请书状态守恒校验（validate_proposal，只读）。
 *
 * 写入时强制之外再提供交付前校验清单，返回 I1–I3 与版式契约违例明细：
 *   I1  bibliographyPaperIds ≡ ∪ sections[].keyPaperIds（双向相等，导出绝不暗中追加）
 *   I2  每条书目文献至少被一章引用；每章引用必须在书目
 *   I3  sectionIds/keyPaperIds 只含 selection ∈ {included, priority} 的池内论文
 *   版式（有 proposalTemplate 时）：禁用语 forbiddenLabels、字数窗 wordBudget、
 *   必备要素 requiredElements；无模板也恒查占位语（「待补充/待填写」是诚实标记，不算违例）。
 * 只读快照，绝不改写存储；stats 供前端/主智能体核对引用覆盖率。
 */

import { ReviewError, reviewStage } from "./contracts.js";
import { countWords, DEFAULT_FORBIDDEN_LABELS } from "dsh-lab-agent/proposal-template";
import { stripFigureSlotBlocks } from "./figures.js";

const PLACEHOLDER_PATTERNS = ["TODO", "Lorem ipsum", "占位", "此处填写", "待填写正文", "placeholder"];

function requireProject(projectId) {
	if (!projectId || typeof projectId !== "string") throw new ReviewError("INVALID_ARGUMENT", "缺少课题编号 projectId");
	return projectId;
}

function requireId(value, label) {
	if (!value || typeof value !== "string") throw new ReviewError("INVALID_ARGUMENT", `缺少${label}`);
	return value;
}

function latestProposal(raw, reviewId) {
	return Object.values(raw.proposals ?? {}).filter(row => row.reviewId === reviewId)
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0] ?? null;
}

/** 池内论文的筛选状态：paperLinks 为准，缺关联视为 pending。 */
function selectionOf(raw, reviewId, paperId) {
	const link = Object.values(raw.paperLinks ?? {}).find(row => row.reviewId === reviewId && row.paperId === paperId);
	return link?.selection ?? "pending";
}

function inPool(raw, reviewId, paperId) {
	const paper = raw.papers?.[paperId];
	if (!paper) return false;
	if (paper.reviewId === reviewId) return true;
	return Object.values(raw.paperLinks ?? {}).some(link => link.reviewId === reviewId && link.paperId === paperId);
}

export const reviewProposalValidateMethods = {
	/** 校验申请书（只读）：proposalId 缺省取最新一份；返回违例清单与统计。 */
	async reviewValidateProposal({ projectId, reviewId, proposalId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		if (reviewStage(review) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "validate_proposal 仅用于申请书阶段");
		const proposal = proposalId ? raw.proposals?.[proposalId] : latestProposal(raw, reviewId);
		if (!proposal || proposal.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", "申请书不存在，请先生成或保存申请书");

		const violations = [];
		const sections = Array.isArray(proposal.sections) ? proposal.sections : [];
		const bibliography = [...new Set((proposal.bibliographyPaperIds ?? []).map(id => String(id ?? "").trim()).filter(Boolean))];
		const bibSet = new Set(bibliography);
		const citedSet = new Set();
		for (const section of sections) for (const id of section?.keyPaperIds ?? []) citedSet.add(String(id ?? "").trim());

		// I1：书目 ≡ 章节关键文献并集（双向差集逐条列出）。
		for (const id of bibliography) {
			if (!citedSet.has(id)) violations.push({ rule: "I1", paperId: id, message: `书目文献 '${id}' 未被任何章节引用（书目必须等于章节关键文献并集）` });
		}
		for (const id of citedSet) {
			if (!bibSet.has(id)) violations.push({ rule: "I1", paperId: id, message: `章节引用文献 '${id}' 不在书目中（请加入 bibliographyPaperIds 或从章节移除）` });
		}
		// I2：每条书目至少被一章引用（I1 已覆盖，此处显式给出引用覆盖违例语义）。
		for (const id of bibliography) {
			if (!citedSet.has(id)) violations.push({ rule: "I2", paperId: id, message: `书目文献 '${id}' 引用覆盖缺失：至少需要一章引用` });
		}
		// I3：章节关键文献只认池内 included/priority。
		for (const section of sections) {
			for (const id of section?.keyPaperIds ?? []) {
				const paperId = String(id ?? "").trim();
				if (!paperId) continue;
				if (!inPool(raw, reviewId, paperId)) {
					violations.push({ rule: "I3", sectionId: section.sectionId ?? null, paperId, message: `章节引用 '${paperId}' 不在本综述文献池内（绝不捏造文献）` });
					continue;
				}
				const selection = selectionOf(raw, reviewId, paperId);
				if (!["included", "priority"].includes(selection)) {
					violations.push({ rule: "I3", sectionId: section.sectionId ?? null, paperId, selection, message: `章节引用 '${paperId}' 的筛选状态为 ${selection}（必须为 included/priority；excluded/pending 不得引用）` });
				}
			}
		}
		// 版式契约：禁用语/占位语/字数窗/必备要素。
		const template = proposal.proposalTemplate ?? review.requirements?.proposalTemplate ?? null;
		const forbiddenLabels = template?.forbiddenLabels ?? [...DEFAULT_FORBIDDEN_LABELS];
		const wordBudget = template?.perSection?.wordBudget ?? null;
		const requiredElements = template?.perSection?.requiredElements ?? [];
		const wordCounts = [];
		for (const section of sections) {
			const sectionId = section.sectionId ?? null;
			const title = String(section.title ?? "");
			const contentNote = String(section.contentNote ?? "");
			const words = countWords(contentNote);
			wordCounts.push({ sectionId, title, words });
			const haystack = stripFigureSlotBlocks(`${title}\n${contentNote}`).toLowerCase();
			for (const label of forbiddenLabels) {
				if (label && haystack.includes(String(label).toLowerCase())) {
					violations.push({ rule: "forbiddenLabel", sectionId, message: `章节「${title || sectionId}」含禁用语「${label}」（模板 forbiddenLabels）` });
				}
			}
			for (const pattern of PLACEHOLDER_PATTERNS) {
				if (haystack.includes(pattern.toLowerCase())) {
					violations.push({ rule: "placeholder", sectionId, message: `章节「${title || sectionId}」含占位语「${pattern}」，请替换为实际内容` });
				}
			}
			if (wordBudget && (words < wordBudget[0] || words > wordBudget[1])) {
				violations.push({ rule: "wordBudget", sectionId, words, message: `章节「${title || sectionId}」内容说明 ${words} 字，超出模板字数窗 [${wordBudget[0]},${wordBudget[1]}]` });
			}
			for (const element of requiredElements) {
				if (element && !contentNote.toLowerCase().includes(String(element).toLowerCase())) {
					violations.push({ rule: "requiredElement", sectionId, message: `章节「${title || sectionId}」缺少模板必备要素「${element}」` });
				}
			}
		}
		const bibliographyCount = bibliography.length;
		const citedPaperCount = [...citedSet].filter(id => bibSet.has(id)).length;
		return {
			reviewId,
			proposalId: proposal.id,
			ok: violations.length === 0,
			violations,
			stats: {
				bibliographyCount,
				sectionCount: sections.length,
				citedPaperCount,
				citationCoverage: bibliographyCount > 0 ? citedPaperCount / bibliographyCount : 1,
				additionalReadingCount: (proposal.additionalReadingPaperIds ?? []).length,
				wordCounts
			}
		};
	}
};