import { legacyTypes, materialGroup, proposalSources } from "./publication.js";
/**
 * iBM Lab 文献综述 — 申请书 → 全文写作平滑转场（B3）。
 *
 * 只在申请阶段定稿后执行一次：保存目标字数/语言计划/目标期刊/引用格式，把已提交方向
 * 报告的文献与章节用途映射为全文阶段章节文献关联，并按大纲顶层章节初始化全文写作
 * 工作包，随后交给现有 M03 调度（复用六态进度模型，不依赖 A5）。
 *
 * 约定：
 * - 申请阶段工作包软删除（保留方向报告与历史行），全文阶段只调度新建工作包；
 * - 文献池不复制不删除；只新增 sectionPaperLinks，排除 excluded 文献（I3 守恒）；
 * - 正文骨架/大纲/骨架参考直接继承，不重建章节；
 * - 事务内只做纯数据整形与落盘，事务外触发调度。
 */

import { createReviewWorkPackage, makeId, ReviewError, reviewStage } from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";
import { downloadListRows } from "./materials.js";
import { buildSectionTree } from "./outline.js";

const CONFIG_FIELDS = Object.freeze(["targetWordCount", "languagePlan", "targetJournal", "citationFormat"]);
const LANGUAGE_KEYS = Object.freeze(["draft", "final", "submission"]);
const MIN_WORDS = 500;
const MAX_WORDS = 500000;

export const FULLTEXT_TRANSITION_STEPS = Object.freeze([
	Object.freeze({ key: "config", label: "保存写作配置" }),
	Object.freeze({ key: "papers", label: "继承文献池" }),
	Object.freeze({ key: "reports", label: "映射方向报告" }),
	Object.freeze({ key: "outline", label: "继承章节骨架" }),
	Object.freeze({ key: "work-packages", label: "初始化全文工作包" })
]);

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

function trimmed(value) {
	return String(value ?? "").trim();
}

function unique(values) {
	return [...new Set(values.filter(Boolean))];
}

/** 语言计划可读描述：只列实际设置的阶段，全部为空时返回“未指定”。 */
export function languagePlanLabel(languagePlan) {
	const labels = [];
	if (languagePlan?.draft) labels.push(`起草 ${languagePlan.draft}`);
	if (languagePlan?.final) labels.push(`定稿 ${languagePlan.final}`);
	if (languagePlan?.submission) labels.push(`投稿 ${languagePlan.submission}`);
	return labels.length ? labels.join(" / ") : "未指定";
}

/**
 * 规范化转场配置（纯函数）：未提供的字段回落到需求卡当前值。
 * 目标字数可不填，填写时必须为 500–500000 的整数；语言计划只接受 draft/final/submission。
 */
export function normalizeFulltextConfig(input = {}, requirements = {}) {
	if (input === null || input === undefined) input = {};
	if (!isPlainObject(input)) throw new ReviewError("INVALID_ARGUMENT", "转场配置 config 必须是对象");
	const unknown = Object.keys(input).filter((key) => !CONFIG_FIELDS.includes(key));
	if (unknown.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `转场配置含不支持的字段：${unknown.join("、")}（允许：${CONFIG_FIELDS.join("、")}）`, { unknown });
	}
	const length = requirements?.targetLength;
	const value = typeof length === "number" ? length : length?.value;
	const requirementWords = value === 6000 && !length?.explicit ? null : value ?? null;
	const rawWords = input.targetWordCount === undefined ? requirementWords : input.targetWordCount === null ? null : Number(input.targetWordCount);
	if (rawWords !== null && (!Number.isInteger(rawWords) || rawWords < MIN_WORDS || rawWords > MAX_WORDS)) {
		throw new ReviewError("INVALID_ARGUMENT", `目标字数必须是 ${MIN_WORDS}–${MAX_WORDS} 之间的整数`);
	}

	let languagePlan = input.languagePlan === undefined ? requirements?.languagePlan ?? null : input.languagePlan;
	if (languagePlan === null || languagePlan === undefined) {
		const languages = Array.isArray(requirements?.languages) ? requirements.languages : ["zh", "en"];
		const draft = languages.includes("zh") ? "中文" : languages.includes("en") ? "English" : "中文";
		const submission = languages.includes("en") ? "English" : draft;
		languagePlan = { draft, final: draft, submission };
	}
	if (!isPlainObject(languagePlan)) throw new ReviewError("INVALID_ARGUMENT", "languagePlan 必须是对象 {draft,final,submission}");
	const unknownLanguage = Object.keys(languagePlan).filter((key) => !LANGUAGE_KEYS.includes(key));
	if (unknownLanguage.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `languagePlan 含不支持的键：${unknownLanguage.join("、")}`, { unknown: unknownLanguage });
	}
	const normalizedPlan = {};
	for (const key of LANGUAGE_KEYS) {
		const value = languagePlan[key];
		if (value === undefined || value === null || value === "") { normalizedPlan[key] = null; continue; }
		if (typeof value !== "string" || !value.trim() || value.trim().length > 40) {
			throw new ReviewError("INVALID_ARGUMENT", `languagePlan.${key} 必须是语言名称字符串（如 “中文”“English”）或 null`);
		}
		normalizedPlan[key] = value.trim();
	}

	const targetJournal = trimmed(input.targetJournal !== undefined && input.targetJournal !== null
		? input.targetJournal
		: requirements?.targetJournal ?? "");
	if (targetJournal.length > 200) throw new ReviewError("INVALID_ARGUMENT", "目标期刊名称过长（上限 200 字）");
	const citationFormat = trimmed(input.citationFormat !== undefined && input.citationFormat !== null
		? input.citationFormat
		: requirements?.citationFormat ?? "numeric") || "numeric";
	if (citationFormat.length > 80) throw new ReviewError("INVALID_ARGUMENT", "引用格式描述过长（上限 80 字）");

	return { targetWordCount: rawWords, languagePlan: normalizedPlan, targetJournal, citationFormat };
}

function subtreeIds(node) {
	const ids = [node.id];
	for (const child of node.children ?? []) ids.push(...subtreeIds(child));
	return ids;
}

function sectionWeight(section) {
	const raw = section?.targetLength;
	const value = Number(isPlainObject(raw) ? raw.value : raw);
	return Number.isFinite(value) && value > 0 ? value : 1;
}

function subtreeWeight(node) {
	return sectionWeight(node) + (node.children ?? []).reduce((sum, child) => sum + subtreeWeight(child), 0);
}

function sectionQuestions(section) {
	return (Array.isArray(section?.questions) ? section.questions : []).slice(0, 6);
}

/**
 * 按大纲顶层章节生成全文工作包定义（纯函数，不落盘）：
 * - 一个顶层章节一个写作包，sectionIds 含其整棵子树，保证子章节共享同一撰写智能体；
 * - 字数按章节 targetLength 权重分配，其余均分；
 * - 不设依赖，按优先级保持大纲顺序，允许并行起草（整合阶段统一跨章编号）。
 */
export function buildFulltextWorkPackageSpecs({ sections = [], config, splitSections = false } = {}) {
	if (!isPlainObject(config)) throw new ReviewError("INVALID_ARGUMENT", "缺少规范化后的全文写作配置");
	const active = (Array.isArray(sections) ? sections : []).filter((section) => section && !section.deleted);
	if (active.length === 0) throw new ReviewError("INVALID_ARGUMENT", "大纲为空，无法初始化全文工作包；请先提交章节大纲");
	const chapters = buildSectionTree(active);
	// The lead writer owns the first independent subsection and every topic merged into the chapter.
	const roots = splitSections ? chapters.flatMap(chapter => {
		const children = chapter.children ?? [];
		const independent = children.filter(child => child.writingMode !== "merged_into_parent");
		if (independent.length < 2) return [chapter];
		const lead = children.filter(child => child === independent[0] || child.writingMode === "merged_into_parent");
		return [{ ...chapter, children: lead }, ...independent.slice(1)];
	}) : chapters;
	const weights = roots.map(subtreeWeight);
	const weightTotal = weights.reduce((sum, value) => sum + value, 0) || roots.length;
	const language = languagePlanLabel(config.languagePlan);
	const journal = config.targetJournal || "未指定";
	let remaining = config.targetWordCount;
	return roots.map((root, index) => {
		const share = index === roots.length - 1
			? Math.max(1, remaining)
			: Math.max(1, Math.round(config.targetWordCount * (weights[index] / weightTotal)));
		remaining -= share;
		const title = trimmed(root.title) || `第 ${index + 1} 章`;
		return {
			title,
			sectionIds: subtreeIds(root),
			objective: trimmed(root.goal) || trimmed(root.organizationNote) || `撰写「${title}」章节正文`,
			questions: sectionQuestions(root),
			scope: trimmed(root.scope) || title,
			priority: 1000 - index,
			taskType: "direction",
			outputRequirements: `按已确认大纲撰写「${title}」章节正文，${config.targetWordCount ? "目标约 "+share+" 字（仅供参考）" : "不限字数，完整保留证据和局限"}；语言计划：${language}；目标期刊：${journal}；引用格式：${config.citationFormat}。引用仅限文献池内已完成全文精读的文献，跨文献综合而非逐篇罗列。`
		};
	});
}

function reportPaperIds(report) {
	return unique([
		...(Array.isArray(report?.paperIds) ? report.paperIds : []),
		...(Array.isArray(report?.priorityFulltextPaperIds) ? report.priorityFulltextPaperIds : []),
		...(Array.isArray(report?.keyPapers) ? report.keyPapers.map((row) => row?.paperId) : []),
		...(Array.isArray(report?.themes) ? report.themes.flatMap((row) => (Array.isArray(row?.paperIds) ? row.paperIds : [])) : [])
	]);
}

/**
 * 映射方向报告/申请书章节文献到全文章节（纯函数）：
 * - 已提交方向报告的 sectionIds（缺失时回退其工作包 sectionIds）× 有效文献；
 * - 申请书 sections[].keyPaperIds 作为补充映射；
 * - 只保留仍存在的章节、池内论文且 selection !== excluded；
 * - 返回去重后的 section/paper 对，供事务内创建 sectionPaperLinks。
 */
export function planFulltextMapping({ sections = [], reports = [], workPackages = [], proposal = null, paperSelections = {}, paperIds = null } = {}) {
	const sectionIds = new Set((Array.isArray(sections) ? sections : []).filter((row) => row && !row.deleted).map((row) => row.id));
	const poolIds = paperIds ? new Set(paperIds) : null;
	const workPackageSections = new Map((Array.isArray(workPackages) ? workPackages : []).map((wp) => [wp.id, wp.sectionIds ?? []]));
	const pairs = new Map();
	const mappedReportIds = new Set();
	const mappedPaperIds = new Set();
	const eligible = (paperId) => Boolean(paperId)
		&& (!poolIds || poolIds.has(paperId))
		&& paperSelections[paperId] !== "excluded";
	const add = (sectionId, paperId, reportId) => {
		if (!sectionIds.has(sectionId) || !eligible(paperId)) return false;
		const key = `${sectionId}|${paperId}`;
		const existing = pairs.get(key);
		if (existing) {
			if (reportId) existing.reportIds.add(reportId);
			return false;
		}
		pairs.set(key, { sectionId, paperId, reportIds: new Set(reportId ? [reportId] : []) });
		mappedPaperIds.add(paperId);
		return true;
	};
	for (const report of Array.isArray(reports) ? reports : []) {
		if (!report || report.status !== "submitted") continue;
		const targets = (Array.isArray(report.sectionIds) && report.sectionIds.length > 0)
			? report.sectionIds
			: workPackageSections.get(report.workPackageId) ?? [];
		const papers = reportPaperIds(report);
		const mapped = targets.some((sectionId) => sectionIds.has(sectionId)) && papers.some(eligible);
		for (const sectionId of targets) for (const paperId of papers) add(sectionId, paperId, report.id);
		if (mapped) mappedReportIds.add(report.id);
	}
	for (const section of Array.isArray(proposal?.sections) ? proposal.sections : []) {
		const sectionId = section?.sectionId;
		for (const paperId of unique(Array.isArray(section?.keyPaperIds) ? section.keyPaperIds : [])) add(sectionId, paperId, null);
	}
	return {
		pairs: [...pairs.values()].map((pair) => ({ sectionId: pair.sectionId, paperId: pair.paperId, reportIds: [...pair.reportIds] })),
		mappedReportIds: [...mappedReportIds],
		mappedPaperIds: [...mappedPaperIds],
		mappedSectionIds: [...new Set([...pairs.values()].map((pair) => pair.sectionId))]
	};
}

/** 最新申请书（创建时间/版本/id 降序）。 */
function latestProposal(raw, reviewId) {
	return Object.values(raw.proposals ?? {})
		.filter((row) => row.reviewId === reviewId)
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.revision ?? 0) - (a.revision ?? 0) || b.id.localeCompare(a.id))[0] ?? null;
}

export const reviewFulltextTransitionMethods = {
	/**
	 * 申请书定稿 → 全文写作（一次性转场）：
	 * 1) 校验申请阶段已定稿（proposalState=completed 且申请书已生成）；
	 * 2) 保存写作配置并合并进需求卡（目标字数/语言计划/目标期刊/引用格式）；
	 * 3) 映射方向报告与申请书章节文献到全文章节；
	 * 4) 软删除申请阶段工作包，按大纲初始化全文写作工作包；
	 * 5) stage=fulltext、runStatus=running，事务外触发既有调度。
	 */
	async reviewStartFulltext({ projectId, reviewId, config, expectedRevision, panelConfirmed } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		const preview = await this.reviewStore().snapshot(projectId);
		const previewReview = this.requireReview(preview, reviewId);
		if (reviewStage(previewReview) !== "proposal") {
			throw new ReviewError("INVALID_ARGUMENT", "当前任务已进入全文写作阶段，不能重复转场");
		}
		if (previewReview.proposalState !== "completed") {
			throw new ReviewError("INVALID_ARGUMENT", "申请书尚未定稿；请先完成跨方向综合并导出申请书，再进入全文写作");
		}
		const previewProposal = latestProposal(preview, reviewId);
		if (!previewProposal) {
			throw new ReviewError("INVALID_ARGUMENT", "尚无申请书；请先完成跨方向综合生成申请书");
		}
		const types = await legacyTypes(this, projectId, Object.values(preview.papers).filter(p => p.reviewId === reviewId));
		const normalized = normalizeFulltextConfig(config, previewReview.requirements ?? {});
		const startedAt = new Date().toISOString();
		const result = await this.reviewStore().mutate(projectId, (raw) => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述任务");
			if (reviewStage(review) !== "proposal") throw new ReviewError("INVALID_ARGUMENT", "当前任务已进入全文写作阶段，不能重复转场");
			if (review.proposalState !== "completed") throw new ReviewError("INVALID_ARGUMENT", "申请书尚未定稿，不能进入全文写作");
			const proposal = latestProposal(raw, reviewId);
			if (!proposal) throw new ReviewError("INVALID_ARGUMENT", "尚无申请书，不能进入全文写作");
			if (review.config?.panelPlanning && panelConfirmed !== true)
				throw new ReviewError("INVALID_ARGUMENT", "请在综述面板点击全文撰写");
			for (const [id, type] of types) if (raw.papers[id] && !raw.papers[id].type) raw.papers[id].type = type;
			const sources = proposalSources(raw, reviewId);
			const missing = downloadListRows(raw, reviewId);
			if (missing.length) throw new ReviewError("MATERIAL_MISSING", `还有 ${missing.length} 篇文献未就绪，请上传并等待解析完成。`);
			const sections = Object.values(raw.sections ?? {}).filter((row) => row.reviewId === reviewId && !row.deleted);
			const reports = Object.values(raw.directionReports ?? {}).filter((row) => row.reviewId === reviewId && row.status === "submitted");
			const existingWorkPackages = Object.values(raw.workPackages ?? {}).filter((row) => row.reviewId === reviewId && !row.deleted);
			const chain = review.config?.panelPlanning === true;
			const specs = buildFulltextWorkPackageSpecs({ sections, config: normalized, splitSections: chain });

			// 1) 配置持久化 + 需求卡同步（保留变更历史）。
			const previousRequirements = review.requirements ?? {};
			review.requirementHistory = Array.isArray(review.requirementHistory) ? review.requirementHistory : [];
			review.requirementHistory.push({
				version: review.requirementsVersion ?? 1,
				requirements: previousRequirements,
				changedFields: ["targetLength", "languagePlan", "targetJournal", "citationFormat"],
				planImpact: true,
				changedAt: startedAt,
				note: "申请书定稿进入全文写作"
			});
			review.requirements = {
				...previousRequirements,
				targetLength: { unit: "words", value: normalized.targetWordCount, explicit: normalized.targetWordCount != null },
				languagePlan: normalized.languagePlan,
				targetJournal: normalized.targetJournal,
				citationFormat: normalized.citationFormat
			};
			review.requirementsVersion = (review.requirementsVersion ?? 1) + 1;

			// 2) 申请阶段工作包软删除（方向报告仍保留，历史可追溯）。
			const retiredWorkPackageIds = [];
			for (const wp of existingWorkPackages) {
				wp.deleted = true;
				bumpRevision(wp);
				retiredWorkPackageIds.push(wp.id);
			}

			// 3) 按大纲初始化全文工作包。
			const createdWorkPackages = [];
			for (const spec of specs) {
				const wp = createReviewWorkPackage(reviewId, projectId, { ...spec, inputVersion: 1 });
				wp.status = "ready";
				raw.workPackages[wp.id] = wp;
				createdWorkPackages.push(wp);
				this.emitReviewEvent(raw, reviewId, "work_package.ready", {
					entityId: wp.id,
					revision: wp.revision,
					payload: { sectionIds: wp.sectionIds, dependencies: wp.dependencies, inputVersion: wp.inputVersion, outlineVersion: review.outlineVersion, source: "proposal-transition" }
				});
			}
			const packageSections = new Map(createdWorkPackages.map((wp) => [wp.id, wp.sectionIds]));
			const packageIdsForSection = (sectionId) => createdWorkPackages
				.filter((wp) => (packageSections.get(wp.id) ?? []).includes(sectionId))
				.map((wp) => wp.id);

			// 4) 文献池继承：把方向报告/申请书章节文献映射为全文章节用途，不复制论文、不删除论文。
			const paperSelections = {};
			for (const link of Object.values(raw.paperLinks ?? {})) {
				if (link.reviewId === reviewId) paperSelections[link.paperId] = link.selection ?? "pending";
			}
			const linkedPaperIds = new Set(Object.values(raw.paperLinks ?? {}).filter((link) => link.reviewId === reviewId).map((link) => link.paperId));
			const poolPaperIds = Object.values(raw.papers ?? {})
				.filter((paper) => (paper.reviewId === reviewId || linkedPaperIds.has(paper.id)) && materialGroup(paper, sources) === "core")
				.map((paper) => paper.id);
			const mapping = planFulltextMapping({ sections, reports, workPackages: existingWorkPackages, proposal, paperSelections, paperIds: poolPaperIds });
			let createdSectionLinkCount = 0;
			const linkedAt = startedAt;
			for (const pair of mapping.pairs) {
				const existing = Object.values(raw.sectionPaperLinks ?? {}).find((link) =>
					link.reviewId === reviewId && link.sectionId === pair.sectionId && link.paperId === pair.paperId);
				const workPackageIds = packageIdsForSection(pair.sectionId);
				if (existing) {
					for (const id of workPackageIds) {
						if (!Array.isArray(existing.workPackageIds)) existing.workPackageIds = [];
						if (!existing.workPackageIds.includes(id)) existing.workPackageIds.push(id);
					}
					continue;
				}
				const link = {
					id: makeId("splink"), projectId, reviewId,
					sectionId: pair.sectionId, paperId: pair.paperId,
					role: "candidate",
					relevanceReason: pair.reportIds.length ? "申请书方向报告文献映射" : "申请书章节关键文献映射",
					workPackageIds,
					searchLinkIds: [],
					createdAt: linkedAt, updatedAt: linkedAt, revision: 1
				};
				raw.sectionPaperLinks[link.id] = link;
				createdSectionLinkCount += 1;
			}

			if (chain) {
				const readers = [];
				const required = new Set(poolPaperIds);
				for (const [paperId, selection] of Object.entries(paperSelections)) {
					if (!required.has(paperId) || !["included", "priority"].includes(selection)) continue;
					const paper = raw.papers[paperId];
					if (!paper) throw new ReviewError("NOT_FOUND", "纳入文献不存在");
					const targets = new Set(Object.values(raw.sectionPaperLinks)
						.filter(link => link.reviewId === reviewId && link.paperId === paperId)
						.map(link => link.sectionId));
					const sectionsForPaper = sections.filter(s => targets.has(s.id)).map(s => s.id);
					const reader = createReviewWorkPackage(reviewId, projectId, {
						title: "精读 · " + paper.title, sectionIds: sectionsForPaper, priority: 2000,
						objective: "提取全文证据、研究条件、原文定位及局限"
					});
					Object.assign(reader, { unit: "read", paperId, status: "ready" });
					raw.workPackages[reader.id] = reader;
					readers.push(reader);
				}
				for (const writer of createdWorkPackages) {
					writer.unit = "write";
					const scope = new Set(writer.sectionIds);
					for (const id of scope) {
						const parent = raw.sections[id]?.parentId;
						if (parent) scope.add(parent);
					}
					const related = readers.filter(r => !r.sectionIds.length ||
						r.sectionIds.some(id => scope.has(id)));
					writer.paperIds = related.map(r => r.paperId);
					writer.dependencies = related.map(r => r.id);
				}
				createdWorkPackages.push(...readers);
			}

			// 5) 阶段切换并启动既有调度。
			const fulltextTransition = {
				state: "completed",
				fromStage: "proposal",
				toStage: "fulltext",
				startedAt,
				completedAt: new Date().toISOString(),
				proposalId: proposal.id,
				directionReportIds: reports.map((row) => row.id),
				workPackageIds: createdWorkPackages.map((wp) => wp.id),
				retiredWorkPackageIds,
				skeletonRef: review.skeletonRef ?? null,
				config: normalized,
				stats: {
					reportCount: reports.length,
					mappedReportCount: mapping.mappedReportIds.length,
					paperCount: mapping.mappedPaperIds.length,
					sectionCount: mapping.mappedSectionIds.length,
					sectionLinkCount: createdSectionLinkCount,
					workPackageCount: createdWorkPackages.length
				}
			};
			review.fulltextConfig = normalized;
			review.fulltextTransition = fulltextTransition;
			review.stage = "fulltext";
			review.proposalState = null;
			review.proposalPending = false;
			review.proposalError = null;
			review.runStatus = "running";
			review.phase = "planning";
			review.startedAt = review.startedAt ?? startedAt;
			review.blockedReason = null;
			bumpRevision(review);
			this.emitReviewEvent(raw, reviewId, "review.stage_changed", {
				entityId: reviewId,
				revision: review.revision,
				payload: {
					from: "proposal",
					to: "fulltext",
					config: normalized,
					workPackageIds: fulltextTransition.workPackageIds,
					retiredWorkPackageIds,
					stats: fulltextTransition.stats
				}
			});
			return {
				reviewId,
				revision: review.revision,
				stage: "fulltext",
				runStatus: review.runStatus,
				phase: review.phase,
				config: normalized,
				workPackageIds: fulltextTransition.workPackageIds,
				retiredWorkPackageIds,
				stats: fulltextTransition.stats,
				transition: fulltextTransition
			};
		});

		let scheduleError = null;
		try { await this.reviewSchedule(projectId, reviewId); } catch (error) {
			scheduleError = error?.message ?? String(error);
		}
		return { ...result, scheduled: !scheduleError, ...(scheduleError ? { scheduleError } : {}) };
	}
};
