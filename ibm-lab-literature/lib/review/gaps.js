/**
 * iBM Lab 文献综述 — 缺口分析与补检循环（M07，批次 C）。契约见 contracts.js。
 *
 * 缺口由智能体经 lab_review_record_gap 登记（未回答/条件不匹配/相反结果/材料缺失），
 * 必须关联明确检索目标 searchObjective：补检以问题覆盖为准，不以固定论文篇数代替。
 * 补检轮次回链 gapId（经 M04 reviewLinkSearch 的 searchLink/rounds），保留新增、
 * 重复命中与失败轮次；重复命中绝不计为有效新增。达到轮次/无增益上限自动结束，
 * 缺口保留 unresolved 并记录关闭原因，绝不自动伪装 resolved；解决/显式终止只能由
 * 用户或主智能体经 reviewResolveGap 给出理由。
 *
 * 事务规则：检索网络调用一律在 reviewStore().mutate 之外（reviewLinkSearch 自管事务）；
 * 事务内只做纯派生、状态落盘、expectRevision/bumpRevision 与 emitReviewEvent。
 * 冻结事件只有 gap.created：缺口后续状态变化只 bumpRevision + 存储广播，不发新事件。
 * 补检是网络检索不是模型调用，绝不 acquire 模型槽；全文下载一律人工（M05），
 * 本模块绝不触发下载、绝不改写 paper.material。material_missing 缺口复用 M05 登记
 * （按 reviewId+type+paperId 幂等），不重复创建。
 *
 * 并发：每课题每综述共享一个 in-flight Promise，并发调度 tick await 同一结果，
 * 保证完成判定看到补检终态；reviewLinkSearch 不回调 reviewSchedule，无递归。
 */

import {
	createReviewGap, ReviewError, REVIEW_GAP_TYPES, REVIEW_GAP_STATUSES
} from "./contracts.js";
import { expectRevision, bumpRevision } from "./store.js";

/** 默认补检策略：最多 3 轮、连续 2 轮无有效新增即终止。 */
export const DEFAULT_GAP_POLICY = Object.freeze({ maxRounds: 3, maxNoGainRounds: 2 });

/** 可复用/可补检的活跃状态；waiting_material 等 M05 人工上传，不参与补检。 */
const ACTIVE_GAP_STATUSES = new Set(["open", "searching", "waiting_material"]);
const SUPPLEMENTABLE_STATUSES = new Set(["open", "searching"]);
const RUNNABLE_STATUSES = new Set(["running", "waiting_material"]);

function now() {
	return new Date().toISOString();
}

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

function positiveInteger(value) {
	return Number.isInteger(value) && value > 0;
}

/** 策略合并（纯函数）：gap.policy > review.supplement > 默认；非法值不参与合并。 */
export function gapPolicyFor(gap, review) {
	const sources = [gap?.policy, review?.supplement];
	const pick = key => {
		for (const source of sources) if (positiveInteger(source?.[key])) return source[key];
		return DEFAULT_GAP_POLICY[key];
	};
	return { maxRounds: pick("maxRounds"), maxNoGainRounds: pick("maxNoGainRounds") };
}

/** 终止判定（纯函数）：轮次上限优先于无增益上限；未达上限返回 null。 */
export function gapTerminationReason(gap, policy) {
	if ((gap?.supplementRounds ?? 0) >= policy.maxRounds) return "max_rounds";
	if ((gap?.noGainRounds ?? 0) >= policy.maxNoGainRounds) return "no_gain";
	return null;
}

/** 有效新增（纯函数）：只认新建论文身份数 added，重复命中 duplicateCount 永不计入。 */
export function effectiveRoundGain(result) {
	return Number.isFinite(result?.added) ? result.added : 0;
}

/**
 * 去重匹配（纯函数）：同 reviewId+sectionId+questionId+type+description.trim() 的活跃缺口；
 * material_missing 按 reviewId+type+paperId 复用 M05 缺口（与 M05 去重键一致）。
 */
export function findExistingGap(raw, reviewId, fields) {
	const type = fields?.type ?? "unanswered";
	const description = String(fields?.description ?? "").trim();
	const rows = Object.values(raw?.gaps ?? {}).filter(gap => gap.reviewId === reviewId && ACTIVE_GAP_STATUSES.has(gap.status));
	if (type === "material_missing" && fields?.paperId) {
		return rows.find(gap => gap.type === "material_missing" && gap.paperId === fields.paperId) ?? null;
	}
	const sectionId = fields?.sectionId ?? null;
	const questionId = fields?.questionId ?? null;
	return rows.find(gap => gap.type === type
		&& (gap.sectionId ?? null) === sectionId
		&& (gap.questionId ?? null) === questionId
		&& gap.description === description) ?? null;
}

/**
 * 章节问题覆盖派生（纯函数，M07-01 辅助）：对照章节问题统计非弃用证据，
 * 无证据=未回答、含相反证据=相反结果待解释，二者都算未覆盖。缺口类型判断本身
 * 由智能体经 record_gap 登记，此函数供主智能体/界面参考，不自动登记缺口。
 */
export function questionCoverage(raw, reviewId, sectionId) {
	const section = raw?.sections?.[sectionId];
	if (!section || section.reviewId !== reviewId) return [];
	const evidence = Object.values(raw?.evidence ?? {}).filter(row => row.reviewId === reviewId && row.sectionId === sectionId && !row.deprecated);
	return (section.questions ?? []).map(question => {
		const questionId = typeof question === "string" ? question : (question?.id ?? null);
		const text = typeof question === "string" ? question : String(question?.text ?? "");
		const rows = evidence.filter(row => row.questionId === questionId);
		const contradictionCount = rows.filter(row => row.relation === "contradicts").length;
		return { questionId, text, evidenceCount: rows.length, contradictionCount, covered: rows.length > 0 && contradictionCount === 0 };
	});
}

/** 本综述全部问题标识：章节与工作包的 questions（{id,text} 或字符串）。 */
function reviewQuestionIds(raw, reviewId) {
	const ids = new Set();
	const collect = questions => {
		for (const question of questions ?? []) {
			if (typeof question === "string" && question) ids.add(question);
			else if (isPlainObject(question) && question.id) ids.add(String(question.id));
		}
	};
	for (const section of Object.values(raw.sections ?? {})) if (section.reviewId === reviewId) collect(section.questions);
	for (const wp of Object.values(raw.workPackages ?? {})) if (wp.reviewId === reviewId && !wp.deleted) collect(wp.questions);
	return ids;
}

/** 文献池成员：本综述论文或经 paperLinks 关联（与 M05/M06 判定一致）。 */
function paperInPool(raw, reviewId, paperId) {
	const paper = raw.papers?.[paperId];
	if (!paper) return false;
	return paper.reviewId === reviewId || Object.values(raw.paperLinks ?? {}).some(link => link.reviewId === reviewId && link.paperId === paperId);
}

/** policy 校验：只接受 {maxRounds?, maxNoGainRounds?} 正整数，非法不静默回退。 */
function validateGapPolicy(policy) {
	if (policy === undefined || policy === null) return null;
	if (!isPlainObject(policy)) throw new ReviewError("INVALID_ARGUMENT", "policy 必须是对象 {maxRounds?, maxNoGainRounds?}");
	const normalized = {};
	for (const key of ["maxRounds", "maxNoGainRounds"]) {
		if (policy[key] === undefined) continue;
		if (!positiveInteger(policy[key])) throw new ReviewError("INVALID_ARGUMENT", `policy.${key} 必须是正整数`);
		normalized[key] = policy[key];
	}
	return normalized;
}

function requireSection(raw, reviewId, sectionId) {
	const section = raw.sections?.[sectionId];
	if (!section || section.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `章节 '${sectionId}' 不存在`);
	return section;
}

function sortGaps(rows) {
	return rows.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)
		|| String(a.createdAt).localeCompare(String(b.createdAt))
		|| a.id.localeCompare(b.id));
}

export const reviewGapMethods = {
	/**
	 * 登记缺口（M07-01/02/05，子智能体工具 lab_review_record_gap）：
	 * 幂等去重（material_missing 复用 M05 缺口），新建发 gap.created；
	 * scopeNote 边界/范围调整事务外 best-effort 交主智能体协调，子智能体不覆盖全局约定。
	 */
	async reviewRecordGap({ projectId, reviewId, sectionId, questionId, description, type, searchObjective, priority, paperId, policy, scopeNote } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (typeof description !== "string" || !description.trim()) throw new ReviewError("INVALID_ARGUMENT", "缺口描述 description 不能为空");
		if (type !== undefined && type !== null && !REVIEW_GAP_TYPES.includes(type)) {
			throw new ReviewError("INVALID_ARGUMENT", "type 仅支持 unanswered/condition_mismatch/contradiction/material_missing");
		}
		if (priority !== undefined && priority !== null && !Number.isFinite(priority)) throw new ReviewError("INVALID_ARGUMENT", "priority 必须是有限数字");
		const normalizedPolicy = validateGapPolicy(policy);
		const trimmedDescription = description.trim();
		const objective = typeof searchObjective === "string" ? searchObjective.trim() : "";
		const preview = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(preview, reviewId);
		if (sectionId !== undefined && sectionId !== null) requireSection(preview, reviewId, sectionId);
		if (questionId !== undefined && questionId !== null && !reviewQuestionIds(preview, reviewId).has(String(questionId))) {
			throw new ReviewError("NOT_FOUND", `问题 '${questionId}' 不在本综述的章节/工作包问题中`);
		}
		if (paperId !== undefined && paperId !== null && !paperInPool(preview, reviewId, paperId)) {
			throw new ReviewError("NOT_FOUND", `论文 '${paperId}' 不在本综述文献池中`);
		}
		const result = await this.reviewStore().mutate(projectId, raw => {
			const diskReview = this.requireReview(raw, reviewId);
			const existing = findExistingGap(raw, reviewId, { sectionId, questionId, type, description: trimmedDescription, paperId });
			if (existing) {
				// 复用已有缺口：仅补填缺失的检索目标，不重复创建、不重复发事件。
				if (objective && !existing.searchObjective) {
					existing.searchObjective = objective;
					bumpRevision(existing);
					bumpRevision(diskReview);
				}
				return { reviewId, gapId: existing.id, created: false, gap: existing, revision: diskReview.revision };
			}
			const gap = createReviewGap(projectId, {
				reviewId, sectionId: sectionId ?? null, questionId: questionId ?? null,
				description: trimmedDescription, type, searchObjective: objective, priority
			});
			// M07 扩展字段：补检轮次记录/缺口级策略/边界说明（契约工厂不含，落盘前补齐）。
			gap.rounds = [];
			if (paperId !== undefined && paperId !== null) gap.paperId = paperId;
			if (normalizedPolicy) gap.policy = normalizedPolicy;
			if (typeof scopeNote === "string" && scopeNote.trim()) gap.scopeNote = scopeNote.trim();
			raw.gaps[gap.id] = gap;
			this.emitReviewEvent(raw, reviewId, "gap.created", {
				entityId: gap.id, revision: gap.revision,
				payload: {
					sectionId: gap.sectionId, questionId: gap.questionId, type: gap.type, status: gap.status,
					description: gap.description, searchObjective: gap.searchObjective, paperId: gap.paperId ?? null
				}
			});
			bumpRevision(diskReview);
			return { reviewId, gapId: gap.id, created: true, gap, revision: diskReview.revision };
		});
		// M07-05：边界/范围调整交主智能体协调（事务外 best-effort；lite 无 agents 时自身 no-op）。
		if (typeof scopeNote === "string" && scopeNote.trim() && review.sessionId) {
			this._reviewNotifyMain?.(review.sessionId, `文献综述缺口提示边界/范围调整（子智能体无权修改全局约定，请主智能体协调）：${scopeNote}`);
		}
		return result;
	},

	/** 缺口清单（只读）：按条件过滤，附检索关联与补检轮次；priority 降序 → createdAt/id 稳定。 */
	async reviewListGaps({ projectId, reviewId, sectionId, questionId, type, status, paperId } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (type !== undefined && type !== null && !REVIEW_GAP_TYPES.includes(type)) {
			throw new ReviewError("INVALID_ARGUMENT", "type 仅支持 unanswered/condition_mismatch/contradiction/material_missing");
		}
		if (status !== undefined && status !== null && !REVIEW_GAP_STATUSES.includes(status)) {
			throw new ReviewError("INVALID_ARGUMENT", "status 仅支持 open/searching/waiting_material/resolved/unresolved");
		}
		const raw = await this.reviewStore().snapshot(projectId);
		this.requireReview(raw, reviewId);
		if (sectionId !== undefined && sectionId !== null) requireSection(raw, reviewId, sectionId);
		let rows = Object.values(raw.gaps ?? {}).filter(gap => gap.reviewId === reviewId);
		if (sectionId !== undefined && sectionId !== null) rows = rows.filter(gap => gap.sectionId === sectionId);
		if (questionId !== undefined && questionId !== null) rows = rows.filter(gap => gap.questionId === questionId);
		if (type !== undefined && type !== null) rows = rows.filter(gap => gap.type === type);
		if (status !== undefined && status !== null) rows = rows.filter(gap => gap.status === status);
		if (paperId !== undefined && paperId !== null) rows = rows.filter(gap => gap.paperId === paperId);
		const links = Object.values(raw.searchLinks ?? {}).filter(link => link.reviewId === reviewId && link.gapId);
		const gaps = sortGaps(rows).map(gap => ({
			...gap,
			searchLinkIds: links.filter(link => link.gapId === gap.id).map(link => link.id),
			rounds: gap.rounds ?? []
		}));
		return { reviewId, gaps, total: gaps.length };
	},

	/**
	 * 解决/显式终止缺口（用户/主智能体决定）：resolved 必须给非空解决说明，
	 * unresolved 必须给非空原因；绝不自动 resolved。冻结事件无 gap.updated，
	 * 状态变化只 bumpRevision + 存储广播。
	 */
	async reviewResolveGap({ projectId, reviewId, gapId, expectedRevision, resolution, evidenceIds, paperIds, unresolved, reason } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		requireId(gapId, "缺口编号 gapId");
		if (unresolved !== undefined && unresolved !== null && typeof unresolved !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "unresolved 必须是布尔值");
		if (unresolved === true) {
			if (typeof reason !== "string" || !reason.trim()) throw new ReviewError("INVALID_ARGUMENT", "显式终止为未解决必须给出非空原因 reason");
		} else if (typeof resolution !== "string" || !resolution.trim()) {
			throw new ReviewError("INVALID_ARGUMENT", "解决缺口必须给出非空解决说明 resolution，不得以空理由伪装解决");
		}
		if (evidenceIds !== undefined && evidenceIds !== null && !Array.isArray(evidenceIds)) throw new ReviewError("INVALID_ARGUMENT", "evidenceIds 必须是数组");
		if (paperIds !== undefined && paperIds !== null && !Array.isArray(paperIds)) throw new ReviewError("INVALID_ARGUMENT", "paperIds 必须是数组");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const gap = raw.gaps?.[gapId];
			if (!gap || gap.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `缺口 '${gapId}' 不存在`);
			expectRevision(gap, expectedRevision, "缺口");
			for (const evidenceId of evidenceIds ?? []) {
				const row = raw.evidence?.[evidenceId];
				if (!row || row.reviewId !== reviewId) throw new ReviewError("NOT_FOUND", `证据 '${evidenceId}' 不存在`);
			}
			for (const id of paperIds ?? []) {
				if (!paperInPool(raw, reviewId, id)) throw new ReviewError("NOT_FOUND", `论文 '${id}' 不在本综述文献池中`);
			}
			const at = now();
			if (unresolved === true) {
				gap.status = "unresolved";
				gap.resolution = { reason, note: resolution ?? "", at };
			} else {
				gap.status = "resolved";
				gap.resolution = { note: resolution, evidenceIds: evidenceIds ?? [], paperIds: paperIds ?? [], at };
			}
			bumpRevision(gap);
			bumpRevision(review);
			return { reviewId, gapId: gap.id, status: gap.status, revision: gap.revision, gap };
		});
	},

	/**
	 * 补检策略（内部跨模块 API，非 remote/非工具）：写 review.supplement 扩展字段。
	 * usedRounds 预算消耗始终保留；显式 stopped=true 记用户停止原因、stopped=false 清除停止原因。
	 */
	async reviewSetSupplementPolicy({ projectId, reviewId, maxRounds, maxNoGainRounds, budgetRounds, stopped, expectedRevision } = {}) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		for (const [label, value] of [["maxRounds", maxRounds], ["maxNoGainRounds", maxNoGainRounds], ["budgetRounds", budgetRounds]]) {
			if (value !== undefined && value !== null && !positiveInteger(value)) throw new ReviewError("INVALID_ARGUMENT", `${label} 必须是正整数`);
		}
		if (stopped !== undefined && stopped !== null && typeof stopped !== "boolean") throw new ReviewError("INVALID_ARGUMENT", "stopped 必须是布尔值");
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			expectRevision(review, expectedRevision, "综述");
			const previous = isPlainObject(review.supplement) ? review.supplement : {};
			const supplement = {
				...previous,
				stopped: stopped ?? previous.stopped ?? false,
				usedRounds: Number.isFinite(previous.usedRounds) ? previous.usedRounds : 0,
				stopReason: previous.stopReason ?? null
			};
			if (maxRounds !== undefined && maxRounds !== null) supplement.maxRounds = maxRounds;
			if (maxNoGainRounds !== undefined && maxNoGainRounds !== null) supplement.maxNoGainRounds = maxNoGainRounds;
			if (budgetRounds !== undefined && budgetRounds !== null) supplement.budgetRounds = budgetRounds;
			if (stopped === true) supplement.stopReason = "user";
			if (stopped === false) supplement.stopReason = null;
			review.supplement = supplement;
			bumpRevision(review);
			return { reviewId, supplement, revision: review.revision };
		});
	},

	/**
	 * 补检循环（内部 API，由编排器钩子驱动，测试可直接调）：位置参数。
	 * 并发 tick 共享同一 in-flight Promise（await 同一结果而非跳过），保证完成判定
	 * 看到补检终态；finally 删除 key。网络检索在事务外，绝不 acquire 模型槽。
	 * 非 async：直接返回同一 run Promise，并发调用拿到同一对象（async 会各自包一层新 Promise）。
	 */
	reviewSupplementGaps(projectId, reviewId) {
		requireProject(projectId);
		requireId(reviewId, "综述任务编号 reviewId");
		if (!this._reviewSupplementInflight) this._reviewSupplementInflight = new Map();
		const key = `${projectId}:${reviewId}`;
		const inflight = this._reviewSupplementInflight.get(key);
		if (inflight) return inflight;
		const run = this._reviewSupplementLoop(projectId, reviewId).finally(() => { this._reviewSupplementInflight.delete(key); });
		this._reviewSupplementInflight.set(key, run);
		return run;
	},

	/** 补检主循环：快照门槛 → 合格缺口排序 → 逐缺口跑到终止；无合格缺口不写盘。 */
	async _reviewSupplementLoop(projectId, reviewId) {
		const summary = { reviewId, processed: 0, rounds: [], closed: [], added: 0 };
		const raw = await this.reviewStore().snapshot(projectId);
		const review = this.requireReview(raw, reviewId);
		if (!RUNNABLE_STATUSES.has(review.runStatus)) return summary;
		if (review.supplement?.stopped === true) return { ...summary, skipped: "user_stop" };
		const eligible = sortGaps(Object.values(raw.gaps ?? {}).filter(gap => gap.reviewId === reviewId
			&& SUPPLEMENTABLE_STATUSES.has(gap.status) && String(gap.searchObjective ?? "").trim()));
		if (eligible.length === 0) return summary;
		for (const gap of eligible) {
			const outcome = await this._reviewSupplementGap(projectId, reviewId, gap.id, summary);
			if (outcome === "stop") break;
		}
		return summary;
	},

	/** 单缺口轮次循环：每轮重新快照检查运行状态/用户停止/预算/终止上限，诚实可恢复。 */
	async _reviewSupplementGap(projectId, reviewId, gapId, summary) {
		let counted = false;
		const count = () => { if (!counted) { summary.processed += 1; counted = true; } };
		for (;;) {
			const raw = await this.reviewStore().snapshot(projectId);
			const review = this.requireReview(raw, reviewId);
			if (!RUNNABLE_STATUSES.has(review.runStatus)) { summary.stopped = review.runStatus; return "stop"; }
			if (review.supplement?.stopped === true) { summary.stopped = "user_stop"; return "stop"; }
			const gap = raw.gaps?.[gapId];
			// 并发下缺口可能已被解决/转等待材料：尊重最新决定，不覆盖。
			if (!gap || !SUPPLEMENTABLE_STATUSES.has(gap.status)) return "next";
			const budget = review.supplement?.budgetRounds;
			if (Number.isFinite(budget) && (review.supplement?.usedRounds ?? 0) >= budget) {
				await this.reviewStore().mutate(projectId, disk => {
					const diskReview = this.requireReview(disk, reviewId);
					diskReview.supplement = { ...(isPlainObject(diskReview.supplement) ? diskReview.supplement : {}), stopReason: "budget" };
					bumpRevision(diskReview);
				});
				// 预算耗尽：未补检缺口保持 open，不伪装关闭。
				summary.stopped = "budget";
				return "stop";
			}
			const policy = gapPolicyFor(gap, review);
			const preReason = gapTerminationReason(gap, policy);
			if (preReason) {
				count();
				await this._reviewCloseGap(projectId, reviewId, gapId, preReason, summary);
				return "next";
			}
			count();
			// 事务内落盘补检意图：open → searching，崩溃恢复据此继续。
			await this.reviewStore().mutate(projectId, disk => {
				const row = disk.gaps?.[gapId];
				if (!row || row.status !== "open") return;
				row.status = "searching";
				bumpRevision(row);
			});
			let result = null;
			let failure = null;
			try {
				// 网络检索在事务外；query 必须是明确检索目标，不以固定篇数代替问题覆盖。
				result = await this.reviewLinkSearch({
					projectId, reviewId,
					sectionIds: gap.sectionId ? [gap.sectionId] : [],
					query: gap.searchObjective,
					purpose: `缺口补检：${gap.description.slice(0, 60)}`,
					gapId: gap.id
				});
			} catch (error) {
				failure = error;
			}
			const closedReason = await this._reviewRecordSupplementRound(projectId, reviewId, gapId, { result, failure }, summary);
			if (closedReason) return "next";
		}
	},

	/** 事务内记录一轮结果：成功计新增/无增益，失败保留轮次不冒充成功；轮后终止检查。 */
	async _reviewRecordSupplementRound(projectId, reviewId, gapId, { result, failure }, summary) {
		return this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const gap = raw.gaps?.[gapId];
			if (!gap || gap.status !== "searching") return null;
			if (!Array.isArray(gap.rounds)) gap.rounds = [];
			const at = now();
			const policy = gapPolicyFor(gap, review);
			if (failure) {
				const code = failure.code ?? "DEPENDENCY_UNAVAILABLE";
				gap.rounds.push({ status: "failed", code, error: failure.message ?? String(failure), query: gap.searchObjective, at });
				// 失败轮计入轮次上限（预算保护），但不计无增益：失败≠无增益。
				gap.supplementRounds = (gap.supplementRounds ?? 0) + 1;
				summary.rounds.push({ gapId, roundId: null, status: "failed", added: 0, duplicateCount: 0, code });
			} else {
				const added = result.added ?? 0;
				const duplicateCount = result.duplicateCount ?? 0;
				const effectiveAdded = effectiveRoundGain(result);
				gap.rounds.push({
					roundId: result.roundId, searchLinkId: result.searchLinkId, query: gap.searchObjective,
					added, duplicateCount, effectiveAdded, status: "succeeded", at
				});
				gap.supplementRounds = (gap.supplementRounds ?? 0) + 1;
				gap.noGainRounds = added > 0 ? 0 : (gap.noGainRounds ?? 0) + 1;
				const previous = isPlainObject(review.supplement) ? review.supplement : {};
				review.supplement = { ...previous, stopped: previous.stopped ?? false, stopReason: previous.stopReason ?? null, usedRounds: (previous.usedRounds ?? 0) + 1 };
				summary.added += effectiveAdded;
				summary.rounds.push({ gapId, roundId: result.roundId, status: "succeeded", added, duplicateCount });
			}
			const reason = gapTerminationReason(gap, policy);
			if (reason) {
				gap.status = "unresolved";
				gap.resolution = { reason, at, rounds: gap.supplementRounds };
				summary.closed.push({ gapId, reason });
			}
			bumpRevision(gap);
			bumpRevision(review);
			return reason;
		});
	},

	/** 终止预检关闭：达上限缺口置 unresolved 并记录原因，绝不自动 resolved。 */
	async _reviewCloseGap(projectId, reviewId, gapId, reason, summary) {
		await this.reviewStore().mutate(projectId, raw => {
			const review = this.requireReview(raw, reviewId);
			const gap = raw.gaps?.[gapId];
			if (!gap || !SUPPLEMENTABLE_STATUSES.has(gap.status)) return;
			gap.status = "unresolved";
			gap.resolution = { reason, at: now(), rounds: gap.supplementRounds ?? 0 };
			bumpRevision(gap);
			bumpRevision(review);
			summary.closed.push({ gapId, reason });
		});
	}
};