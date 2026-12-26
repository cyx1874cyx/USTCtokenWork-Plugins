/**
 * iBM Lab 文献综述 — 方向调研进度与按章节分组。
 *
 * 进度只从持久化状态与子智能体心跳/工具活动派生，不用模型估计百分比。
 * 调度器在任务链模式下按章节（section 根节点）把多个方向调研工作包归入同一会话，
 * 这里提供纯函数分组键与进度投影，供调度、列表、概览与前端测试共用。
 */

export const DIRECTION_STALL_MS = 240_000;

const TERMINAL_RUN = new Set(["succeeded", "failed", "cancelled"]);
const RUNNING_WP = new Set(["running"]);

function nowIso() {
	return new Date().toISOString();
}

/** 章节根节点：沿 parentId 上溯，找不到章节时返回 null。 */
export function directionChapterRoot(raw, sectionId) {
	let id = sectionId ?? null;
	const seen = new Set();
	while (id && raw?.sections?.[id] && !seen.has(id)) {
		seen.add(id);
		const parent = raw.sections[id].parentId ?? null;
		if (!parent) return id;
		id = parent;
	}
	return id ?? null;
}

/** 按章节分组的方向工作包键：同一顶层章节下的多个检索工作包共享会话。 */
export function directionGroupKey(raw, wp) {
	if (!wp) return null;
	if (wp.unit) return `unit:${wp.id}`;
	for (const sectionId of wp.sectionIds ?? []) {
		const root = directionChapterRoot(raw, sectionId);
		if (root) return `chapter:${root}`;
	}
	return `wp:${wp.id}`;
}

function latestRunFor(raw, workPackageId) {
	return Object.values(raw?.workerRuns ?? {})
		.filter(run => run.workPackageId === workPackageId)
		.sort((a, b) => (b.attempt ?? 0) - (a.attempt ?? 0)
			|| String(b.createdAt).localeCompare(String(a.createdAt))
			|| String(b.id).localeCompare(String(a.id)))[0] ?? null;
}

function runningRunFor(raw, workPackageId) {
	return latestRunFor(raw, workPackageId)?.status === "running" ? latestRunFor(raw, workPackageId) : null;
}

/** 事务内写入工作包/运行进度并刷新心跳；不递增业务 revision，避免干扰乐观并发操作。 */
export function recordDirectionProgress(raw, reviewId, workPackageId, patch, { runId = null, at = nowIso(), touchSiblings = false } = {}) {
	const wp = raw?.workPackages?.[workPackageId];
	if (!wp || wp.reviewId !== reviewId || wp.deleted) return null;
	const review = raw.reviews?.[reviewId] ?? null;
	const run = runId ? raw.workerRuns?.[runId] : latestRunFor(raw, workPackageId);
	const activeRun = run && !TERMINAL_RUN.has(run.status) ? run : null;
	const previous = wp.progress && typeof wp.progress === "object" ? wp.progress : {};
	const next = { ...previous, ...patch, updatedAt: at };
	if (patch.search) {
		next.search = { ...(previous.search ?? {}), ...patch.search };
	}
	delete next.searchPatch;
	wp.progress = next;
	wp.lastProgressAt = at;
	const leaseMs = Number.isFinite(review?.config?.leaseMs) ? review.config.leaseMs : null;
	const targets = [];
	if (activeRun) targets.push(activeRun);
	if (touchSiblings && review) {
		const group = wp.directionGroup ?? null;
		for (const sibling of Object.values(raw.workerRuns ?? {})) {
			if (sibling.reviewId !== reviewId || sibling.status !== "running" || sibling.id === activeRun?.id) continue;
			const siblingWp = raw.workPackages?.[sibling.workPackageId];
			if (!group || !siblingWp || (siblingWp.directionGroup ?? directionGroupKey(raw, siblingWp)) !== group) continue;
			targets.push(sibling);
		}
	}
	for (const target of targets) {
		target.progress = { ...(target.progress ?? {}), ...next };
		target.lastProgressAt = at;
		target.heartbeatAt = at;
		if (!target.queued && (leaseMs || target.screeningOnly)) target.leaseUntil = new Date(Date.parse(at) + (leaseMs ?? 1800000)).toISOString();
		const targetWp = raw.workPackages?.[target.workPackageId];
		if (targetWp && target.id !== activeRun?.id) targetWp.lastProgressAt = at;
	}
	if (review) {
		review.lastProgressAt = at;
		review.heartbeatAt = at;
	}
	return next;
}

/** 工具活动 → 进度补丁；未识别的工具返回 null，不写盘。 */
export function directionToolProgress(tool, args = {}, result, error) {
	const name = String(tool ?? "");
	const message = error ? String(error.message ?? error) : "";
	if (error) {
		return { activity: `${name} 失败`, detail: message.slice(0, 200), lastTool: name, lastToolFailed: true };
	}
	const query = typeof args?.query === "string" ? args.query.trim() : "";
	switch (name) {
		case "search": {
			const added = Number(result?.added ?? 0);
			const fetched = Number(result?.fetched ?? result?.papers?.length ?? 0);
			const filtered = Number(result?.filteredYear ?? 0) + Number(result?.filteredOpenAccess ?? 0) + Number(result?.filteredRelevance ?? 0);
			const roundId = result?.roundId ?? null;
			return {
				stage: added > 0 ? "reading" : "searching",
				label: added > 0 ? `检索完成：新增 ${added} 篇，正在阅读筛选` : `检索完成：命中 ${fetched} 篇，无新增`,
				detail: [query ? `检索式：${query}` : "", fetched ? `返回 ${fetched} 篇` : "", filtered ? `过滤 ${filtered} 篇` : ""].filter(Boolean).join(" · "),
				query: query || null,
				search: { query: query || null, roundId, status: "succeeded", fetched, added, filtered }
			};
		}
		case "link_paper":
			return { stage: "filtering", label: "筛选文献并记录章节用途", lastTool: name };
		case "set_paper_selection":
			return { stage: "filtering", label: "更新文献筛选状态", lastTool: name };
		case "list_papers":
			return { stage: "reading", label: args?.view === "full" ? "阅读题录与摘要" : "核对文献池条目", lastTool: name };
		case "refresh_annotations":
			return { stage: "reading", label: "补齐摘要与中文标注", lastTool: name };
		case "get_context":
			return { stage: "starting", label: "读取章节目标与调研上下文", lastTool: name };
		case "save_direction_report":
			return { stage: "reporting", label: "保存方向调研报告草稿（检查点）", detail: "草稿已落盘，可继续检索或提交", lastTool: name };
		case "submit_direction_report":
			return { stage: "reporting", label: "已提交方向调研报告", detail: "等待提交工作包成果", lastTool: name };
		case "submit_work_package":
			return { stage: "submitted", label: "提交工作包成果", lastTool: name };
		case "list_direction_reports":
		case "get_direction_report":
			return { stage: "reporting", label: "核对方向调研报告", lastTool: name };
		default:
			return null;
	}
}

/** 读取某工作包的最新方向调研报告。 */
function latestReportFor(raw, reviewId, workPackageId) {
	return Object.values(raw?.directionReports ?? {})
		.filter(row => row.reviewId === reviewId && row.workPackageId === workPackageId)
		.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))
			|| (b.revision ?? 0) - (a.revision ?? 0)
			|| String(b.id).localeCompare(String(a.id)))[0] ?? null;
}

/** 方向进度投影：持久化进度 + 检索轮次/入池文献/报告状态派生。 */
export function buildDirectionProgress(raw, reviewId, wp, latestRun = null) {
	if (!wp) return null;
	const run = latestRun ?? latestRunFor(raw, wp.id);
	const persisted = wp.progress && typeof wp.progress === "object" ? wp.progress : {};
	const links = Object.values(raw?.searchLinks ?? {}).filter(link => link.reviewId === reviewId && link.workPackageId === wp.id);
	const rounds = links.flatMap(link => Array.isArray(link.rounds) ? link.rounds : []);
	const succeededRounds = rounds.filter(round => round.status === "succeeded").length;
	const failedRounds = rounds.filter(round => round.status === "failed").length;
	const runningRounds = rounds.filter(round => round.status === "running").length;
	const latestRound = rounds.length ? rounds[rounds.length - 1] : null;
	const linkedPaperIds = new Set();
	for (const link of Object.values(raw?.paperLinks ?? {})) {
		if (link.reviewId !== reviewId) continue;
		if ((link.workPackageIds ?? []).includes(wp.id)) linkedPaperIds.add(link.paperId);
	}
	const report = latestReportFor(raw, reviewId, wp.id);
	const reportPapers = Array.isArray(report?.paperIds) ? report.paperIds.length : 0;
	const lastProgressAt = wp.lastProgressAt ?? run?.lastProgressAt ?? persisted.updatedAt ?? wp.updatedAt ?? null;
	let stage = persisted.stage ?? "starting";
	let label = persisted.label ?? "";
	let detail = persisted.detail ?? "";
	if (report?.status === "submitted") {
		stage = "submitted";
		label = report.kind === "screening" ? "已提交筛选清单" : "已提交方向调研报告";
	} else if (wp.status === "succeeded") {
		stage = "submitted";
		label = label || "已完成";
	} else if (wp.status === "failed" || wp.status === "blocked") {
		stage = "failed";
		label = wp.error?.message || run?.error?.message || label || "执行失败";
	} else if (wp.status === "paused") {
		stage = "paused";
		label = "已暂停";
	} else if (wp.status === "cancelled") {
		stage = "cancelled";
		label = "已取消";
	} else if (["ready", "pending", "stale"].includes(wp.status)) {
		stage = "queued";
		label = label || "等待调度";
	} else if (wp.status === "running") {
		if (run?.queued) {
			stage = "queued";
			label = "等待本章前序工作包或模型空位";
		} else if (runningRounds > 0 && latestRound?.query) {
			stage = persisted.stage === "reading" ? persisted.stage : "searching";
			label = persisted.stage === "reading" ? label : `正在检索：${latestRound.query}`;
		} else if (!persisted.stage && !report) {
			stage = persisted.stage ?? "starting";
			label = label || "正在启动方向子智能体";
		}
	}
	if (!detail) {
		detail = [
			rounds.length ? `已检索 ${rounds.length} 轮` : "",
			linkedPaperIds.size ? `入池 ${linkedPaperIds.size} 篇` : "",
			report ? (report.kind === "screening" ? "筛选已提交" : report.status === "submitted" ? "报告已提交" : "报告草稿已保存") : ""
		].filter(Boolean).join(" · ");
	}
	const status = {
		total: rounds.length,
		succeeded: succeededRounds,
		failed: failedRounds,
		running: runningRounds,
		status: latestRound?.status ?? null,
		query: latestRound?.query ?? persisted.query ?? null,
		fetched: latestRound?.fetched ?? null,
		added: latestRound?.added ?? null
	};
	const createdAt = wp.createdAt ?? null;
	return {
		stage,
		label,
		activity: persisted.activity ?? "",
		detail,
		lastTool: persisted.lastTool ?? null,
		lastToolFailed: persisted.lastToolFailed === true,
		searches: status.total,
		search: status,
		papers: reportPapers || linkedPaperIds.size,
		linkedPapers: linkedPaperIds.size,
		reportStatus: report?.status ?? null,
		reportPaperCount: reportPapers,
		lastProgressAt,
		updatedAt: persisted.updatedAt ?? wp.updatedAt ?? null,
		startedAt: wp.startedAt ?? persisted.startedAt ?? run?.createdAt ?? null,
		sessionId: run?.sessionId ?? wp.directionSessionId ?? null,
		groupKey: wp.directionGroup ?? directionGroupKey(raw, wp),
		attempt: run?.attempt ?? null,
		error: wp.status === "failed" && wp.error ? { code: wp.error.code ?? null, message: wp.error.message ?? "" } : null,
		createdAt
	};
}

export function runningRunForWorkPackages(raw, reviewId, workPackageIds) {
	const ids = new Set(workPackageIds ?? []);
	return Object.values(raw?.workerRuns ?? {}).filter(run =>
		run.reviewId === reviewId && run.status === "running" && ids.has(run.workPackageId));
}

/** 查找当前会话正在处理的工作包：优先显式 workPackageId，其次运行记录会话，最后活动映射。 */
export function resolveDirectionActivityTarget(raw, { reviewId, workPackageId, callerSessionId, activeMap } = {}) {
	let wpId = workPackageId ?? null;
	let rid = reviewId ?? null;
	if (wpId && raw?.workPackages?.[wpId]) {
		const wp = raw.workPackages[wpId];
		rid = rid ?? wp.reviewId;
		return { reviewId: rid, workPackageId: wp.id, run: runningRunFor(raw, wp.id) };
	}
	if (callerSessionId && activeMap?.has(callerSessionId)) {
		const cached = activeMap.get(callerSessionId);
		if (cached && raw?.workPackages?.[cached]) {
			const wp = raw.workPackages[cached];
			const run = runningRunFor(raw, wp.id);
			if (run && (!rid || wp.reviewId === rid)) return { reviewId: wp.reviewId, workPackageId: wp.id, run };
		}
	}
	const candidates = Object.values(raw?.workerRuns ?? {}).filter(run =>
		run.status === "running" && callerSessionId && run.sessionId === callerSessionId && (!rid || run.reviewId === rid));
	if (candidates.length === 0) return null;
	const run = candidates.sort((a, b) => String(b.lastProgressAt ?? b.updatedAt).localeCompare(String(a.lastProgressAt ?? a.updatedAt)) || String(b.id).localeCompare(String(a.id)))[0];
	const wp = raw.workPackages?.[run.workPackageId];
	if (!wp || wp.deleted) return null;
	return { reviewId: run.reviewId, workPackageId: wp.id, run };
}

export const reviewDirectionProgressMethods = {
	/** 工具调用后的进度/心跳记录；main agent 或无运行中任务的会话直接忽略。 */
	async reviewNoteToolActivity({ projectId, callerSessionId, tool, args = {}, result, error } = {}) {
		if (!projectId || !callerSessionId) return { recorded: false };
		const raw = await this.reviewStore().snapshot(projectId);
		this._reviewActiveDirections ??= new Map();
		const target = resolveDirectionActivityTarget(raw, {
			reviewId: args?.reviewId ?? null,
			workPackageId: args?.workPackageId ?? null,
			callerSessionId,
			activeMap: this._reviewActiveDirections
		});
		if (!target?.run || target.run.queued || (target.run.screeningOnly && tool === "submit_work_package")) return { recorded: false };
		if (args?.workPackageId) this._reviewActiveDirections.set(callerSessionId, target.workPackageId);
		const patch = directionToolProgress(tool, args, result, error);
		if (!patch) return { recorded: false };
		const at = nowIso();
		await this.reviewStore().mutate(projectId, disk => {
			const run = disk.workerRuns?.[target.run.id];
			const wp = disk.workPackages?.[target.workPackageId];
			if (!run || run.status !== "running" || !wp || wp.deleted) return;
			recordDirectionProgress(disk, target.reviewId, wp.id, patch, { runId: run.id, at });
		});
		return { recorded: true, workPackageId: target.workPackageId };
	},

	/** 子智能体会话心跳：工具调用间隙也刷新 lastProgressAt，避免误判断流。 */
	async reviewNoteHeartbeat(projectId, reviewId, runIds, event = {}) {
		const ids = new Set(runIds ?? []);
		if (!projectId || !reviewId || ids.size === 0) return { recorded: false };
		const at = event.at ?? nowIso();
		const activity = typeof event.activity === "string" ? event.activity.trim().slice(0, 80) : "";
		const cacheKey = `${projectId}:${reviewId}:${[...ids].join(",")}`;
		this._reviewHeartbeatCache ??= new Map();
		const last = this._reviewHeartbeatCache.get(cacheKey);
		const signature = `${activity}:${event.eventType ?? ""}`;
		if (last && last.signature === signature && Date.parse(at) - Date.parse(last.at) < 2500) return { recorded: false };
		this._reviewHeartbeatCache.set(cacheKey, { signature, at });
		await this.reviewStore().mutate(projectId, disk => {
			let recorded = false;
			const activeWorkPackageId = event.sessionId && this._reviewActiveDirections?.has(event.sessionId)
				? this._reviewActiveDirections.get(event.sessionId)
				: null;
			for (const runId of ids) {
				const run = disk.workerRuns?.[runId];
				if (!run || run.status !== "running") continue;
				if (run.queued || (activeWorkPackageId && run.workPackageId !== activeWorkPackageId)) continue;
				const wp = disk.workPackages?.[run.workPackageId];
				if (!wp || wp.deleted) continue;
				const patch = activity ? { activity } : {};
				recordDirectionProgress(disk, reviewId, wp.id, patch, { runId, at, touchSiblings: false });
				recorded = true;
			}
			const review = disk.reviews?.[reviewId];
			if (recorded && review) { review.lastProgressAt = at; review.heartbeatAt = at; }
		});
		return { recorded: true };
	}
};
