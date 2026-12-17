/**
 * iBM Lab 文献综述 — 章节并发撰写进度投影（B5，纯函数，可单测）。
 *
 * 把大纲、工作包、正文版本、文献池与待获取清单投影为五阶段章节状态：
 * 检索补全 → 精读与证据提取 → 起草 → 审校 → 已提交。
 * 每章附已读文献数、正文字数、引用数与子智能体会话/重试信息；
 * 汇总并发子智能体数、疑似超时包与全局阶段进度，供大纲栏和全局进度条共用。
 */
import { orderedCitedPaperIds, countBodyWords, hasFulltext, sectionSubtreeIds, workPackageForSection } from "./review-workbench-display.js";

export const CHAPTER_STAGES = Object.freeze([
	{ key: "search", label: "检索补全", percent: 10 },
	{ key: "reading", label: "精读与证据提取", percent: 35 },
	{ key: "drafting", label: "起草", percent: 65 },
	{ key: "review", label: "审校", percent: 85 },
	{ key: "submitted", label: "已提交", percent: 100 }
]);

/** 运行中的工作包超过该时长没有进展即提示疑似超时；超时后系统从检查点抢救成果。 */
export const CHAPTER_STALL_AFTER_MS = 5 * 60 * 1000;

function stageOf(index, extra = {}) {
	const spec = CHAPTER_STAGES[index] ?? CHAPTER_STAGES[0];
	return { key: spec.key, label: spec.label, index: CHAPTER_STAGES.indexOf(spec), percent: spec.percent, ...extra };
}

function paperIdsOf(row) {
	return (Array.isArray(row?.sectionIds) ? row.sectionIds : []).filter(Boolean);
}

function waitingCountFor(download, idSet) {
	return (download?.items ?? []).filter((item) =>
		(item.sections ?? []).some((section) => idSet.has(section.id)) ||
		(item.sectionIds ?? []).some((id) => idSet.has(id))
	).length;
}

function deriveStage({ revision, workPackage, readCount, waitingCount }) {
	if (revision) {
		return stageOf(4, revision.stale ? { stale: true, tone: "warn" } : { tone: "ok" });
	}
	if (workPackage?.status === "succeeded") return stageOf(3, { tone: "run" });
	if (workPackage?.status === "running") {
		return readCount > 0 && waitingCount === 0
			? stageOf(2, { tone: "warn" })
			: stageOf(1, { tone: "warn" });
	}
	if (workPackage?.status === "waiting_material") return stageOf(1, { tone: "warn" });
	if (workPackage?.status === "failed" || workPackage?.status === "blocked") {
		return stageOf(readCount > 0 ? 2 : 0, { tone: "danger", failed: true });
	}
	return stageOf(0, { tone: "muted" });
}

/**
 * @param {object} input
 * @param {Array} input.chapters 顶层章节树（含 children）
 * @param {Array} input.workPackages 工作包
 * @param {Map|Array} input.revisions 章节正文版本（Map<sectionId, revision> 或数组）
 * @param {object} input.bodies sectionId → 正文 Markdown
 * @param {Array} input.papers 论文池
 * @param {object} input.download 待获取清单
 * @param {number} [input.now]
 * @param {number} [input.stallAfterMs]
 */
export function buildChapterProgress({ chapters = [], workPackages = [], revisions = new Map(), bodies = {}, papers = [], download = null, now = Date.now(), stallAfterMs = CHAPTER_STALL_AFTER_MS } = {}) {
	const revisionOf = typeof revisions?.get === "function"
		? (id) => revisions.get(id) ?? null
		: (id) => (revisions ?? []).find((row) => row?.sectionId === id) ?? null;
	const rows = (chapters ?? []).map((chapter, index) => {
		const ids = sectionSubtreeIds(chapter);
		const idSet = new Set(ids);
		const sectionPapers = (papers ?? []).filter((paper) => paperIdsOf(paper).some((id) => idSet.has(id)));
		const readPapers = sectionPapers.filter(hasFulltext);
		const revision = revisionOf(chapter.id);
		const workPackage = workPackageForSection(workPackages, chapter.id);
		const body = bodies?.[chapter.id] ?? "";
		const waitingCount = waitingCountFor(download, idSet);
		const stage = deriveStage({ revision, workPackage, readCount: readPapers.length, waitingCount });
		const lastProgressAt = workPackage?.lastProgressAt ?? workPackage?.updatedAt ?? null;
		const age = lastProgressAt ? now - Date.parse(lastProgressAt) : null;
		const stalled = workPackage?.status === "running" && workPackage.progress?.stage !== "queued" && age !== null && Number.isFinite(age) && age > stallAfterMs;
		// 仅 failed 有对应的失败 worker run 可重试；blocked 多为依赖未就绪，重试入口会拒绝。
		const retryable = workPackage?.status === "failed";
		return {
			id: chapter.id,
			number: index + 1,
			title: chapter.title ?? "",
			sectionIds: ids,
			workPackage,
			revision,
			stage,
			stalled,
			retryable,
			lastProgressAt,
			sessionId: chapter.workerSessionId ?? null,
			readCount: readPapers.length,
			paperCount: sectionPapers.length,
			waitingCount,
			wordCount: countBodyWords(body),
			citationCount: orderedCitedPaperIds(revision).length,
			readPaperIds: readPapers.map((paper) => paper.paperId ?? paper.id).filter(Boolean)
		};
	});
	const runningPackages = (workPackages ?? []).filter((wp) => wp.status === "running" && !wp.deleted);
	const stalledPackages = runningPackages.filter((wp) => {
		const age = now - Date.parse(wp.lastProgressAt ?? wp.updatedAt ?? 0);
		return Number.isFinite(age) && age > stallAfterMs;
	});
	const stageCounts = Object.fromEntries(CHAPTER_STAGES.map((stage) => [stage.key, 0]));
	for (const row of rows) stageCounts[row.stage.key] += 1;
	const readPaperIds = new Set(rows.flatMap((row) => row.readPaperIds));
	const percent = rows.length === 0
		? 0
		: Math.round(rows.reduce((sum, row) => sum + row.stage.percent, 0) / rows.length);
	return {
		rows,
		summary: {
			chapterCount: rows.length,
			percent,
			submittedCount: stageCounts.submitted,
			stageCounts,
			concurrency: runningPackages.length,
			stalledWorkPackageCount: stalledPackages.length,
			retryableCount: rows.filter((row) => row.retryable).length,
			readPaperCount: readPaperIds.size,
			wordCount: rows.reduce((sum, row) => sum + row.wordCount, 0),
			citationCount: rows.reduce((sum, row) => sum + row.citationCount, 0)
		}
	};
}
