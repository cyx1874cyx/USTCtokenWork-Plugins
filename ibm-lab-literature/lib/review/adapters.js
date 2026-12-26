/**
 * iBM Lab 文献综述 — 适配器契约与测试替身（M00）。
 *
 * 三个适配器统一现有能力，供编排器与领域服务调用；真实实现与测试替身可互换。
 * 适配器不复制现有业务逻辑，只包装 lib/search-tasks-core.js 与 labLiteratureTasks 服务。
 *
 * SearchAdapter：检索任务创建/关联、执行检索、读取候选、RIS 导入、候选转精读。
 * ReadingAdapter：材料状态、通用精读复用、章节定向证据提取。
 * WorkerAdapter：子智能体运行（启动/取消/成果回传），成果经领域服务工具提交。
 */

import {
	readSearchTaskStore, reviewSearchCore, readLegacySearches, mutateSearchTaskStore, upsertSearchTask, importRisTask,
	runScopusSearch, runWosSearch, runSearchTaskWithFallback, taskRis, enrichTaskAbstracts, patchTaskCandidate, deleteSearchTask
} from "../search-tasks-core.js";
import { ReviewError, paperIdentityKey } from "./contracts.js";

/** 把供应商原始错误映射为稳定业务错误码；原始信息保留在 detail。 */
export function classifySearchError(error) {
	const message = String(error?.message ?? error);
	let code = "DEPENDENCY_UNAVAILABLE";
	if (error?.code === "missing-key" || /api\s*key|鉴权|unauthorized|401|403/i.test(message)) code = "FEATURE_UNAVAILABLE";
	else if (/rate|限流|429|too many/i.test(message)) code = "RATE_LIMITED";
	else if (/timeout|超时|network|ECONN|fetch failed/i.test(message)) code = "DEPENDENCY_UNAVAILABLE";
	return new ReviewError(code, `检索失败：${message}`, { original: message });
}

export class RealSearchAdapter {
	constructor(core, lab) {
		this.projectCore = core;
		this.core = reviewSearchCore(core);
		this.lab = lab;
	}

	async listTasks(projectId, taskIds) {
		const store = await readSearchTaskStore(this.core, projectId);
		if (!taskIds) return store;
		const missing = new Set(taskIds);
		const tasks = store.tasks.filter(row => missing.delete(row.id));
		if (missing.size) tasks.push(...await readLegacySearches(this.projectCore, projectId, missing));
		return { tasks };
	}

	async readTask(projectId, taskId) {
		return (await this.listTasks(projectId, [taskId])).tasks[0] ?? null;
	}

	// Copy-on-write keeps older review links usable without updating the original
	// search record. Recheck under the store lock in case another worker copied it.
	async ensurePrivateTask(projectId, taskId) {
		if (!taskId) return null;
		const store = await readSearchTaskStore(this.core, projectId);
		const existing = store.tasks.find(row => row.id === taskId);
		if (existing) return existing;
		const [legacy] = await readLegacySearches(this.projectCore, projectId, new Set([taskId]));
		if (!legacy) return null;
		return mutateSearchTaskStore(this.core, projectId, disk => {
			const current = disk.tasks.find(row => row.id === taskId);
			if (current) return current;
			disk.tasks.unshift(legacy);
			return legacy;
		});
	}

	async createOrLinkTask(projectId, { taskId, title, requirement } = {}) {
		if (taskId) {
			const existing = await this.ensurePrivateTask(projectId, taskId);
			if (existing) return existing;
		}
		const task = await upsertSearchTask(this.core, projectId, {
			id: taskId, title: title || "综述检索", requirement: requirement || "",
			rounds: [], candidates: [], messages: [], status: "ready"
		});
		return task;
	}

	/** 执行一轮检索；显式 source 走单库，缺省按 WoS → Scopus → 开放库 → 网页搜索降级。 */
	async search(projectId, { taskId, query, source, limit = 50, page, timeRange } = {}) {
		const task = await this.createOrLinkTask(projectId, { taskId });
		const request = { taskId: task.id, query, limit: Math.min(limit, 50), page: page ?? 1, screening: true, ...(timeRange ? { timeRange } : {}) };
		try {
			const result = source === "scopus"
				? await runScopusSearch(this.core, projectId, request)
				: source === "wos"
					? await runWosSearch(this.core, projectId, request)
					: await runSearchTaskWithFallback(this.core, projectId, {
						...request,
						fetchImpl: this.lab?.executor?.fetchImpl,
						web: this.lab?.ctx?.get?.("web")
					});
			const fresh = result.task ?? await this.readTask(projectId, task.id);
			const round = result.round ?? (fresh?.rounds ?? []).at(-1);
			const papers = (fresh?.candidates ?? []).filter(row => (round?.candidateIds ?? []).includes(row.id));
			return { searchTaskId: task.id, roundId: round?.id, papers, total: result.total, fetched: result.fetched, added: result.added, round };
		} catch (error) {
			throw classifySearchError(error);
		}
	}

	async importRis(projectId, { text, title, taskId } = {}) {
		await this.ensurePrivateTask(projectId, taskId);
		return importRisTask(this.core, projectId, { text, title, taskId });
	}

	async deleteTask(projectId, taskId) {
		return deleteSearchTask(this.core, projectId, taskId);
	}

	exportRis(task, candidateIds = []) {
		return taskRis(task, candidateIds);
	}

	/** 开放库补齐摘要（OpenAlex → Europe PMC → Semantic Scholar → Crossref），与检索面板同一实现。 */
	async enrichAbstracts(projectId, taskId) {
		await this.ensurePrivateTask(projectId, taskId);
		return enrichTaskAbstracts(this.core, projectId, { taskId });
	}

	/** 候选标注写回检索任务：中文标题/摘要简述/匹配理由/优先阅读建议。 */
	async updateCandidate(projectId, taskId, candidateId, patch) {
		await this.ensurePrivateTask(projectId, taskId);
		return patchTaskCandidate(this.core, projectId, { taskId, candidateId, patch });
	}

	/** 候选转精读条目，复用现有 intakePaperMetadata，返回 bundleId/reportId。 */
	async addToReading(projectId, paper) {
		const intake = await this.lab.intakePaperMetadata(projectId, {
			sourceType: "publisher",
			sourceUrl: paper.sourceUrl, title: paper.title, authors: paper.authors, doi: paper.doi,
			journal: paper.journal, year: paper.year, volume: paper.volume, issue: paper.issue, pages: paper.pages,
			abstract: paper.abstract, titleZh: paper.titleZh,
			shortCitation: [paper.journal, paper.volume, paper.pages, paper.year ? `(${paper.year})` : ""].filter(Boolean).join(" "),
			summary: paper.summaryZh || paper.abstract
		}, "review");
		return { bundleId: intake.bundle?.id, reportId: intake.report?.id };
	}
}

/** 确定性检索替身：按预设脚本返回候选，记录调用供断言。 */
export class TestSearchAdapter {
	constructor(script = {}) {
		this.script = script;
		this.calls = [];
		this.tasks = new Map();
	}
	async listTasks(projectId) { return { tasks: [...this.tasks.values()].filter(t => t.projectId === projectId) }; }
	async readTask(projectId, taskId) { return this.tasks.get(taskId) ?? null; }
	async createOrLinkTask(projectId, { taskId, title } = {}) {
		const id = taskId || `search-test-${this.tasks.size + 1}`;
		if (!this.tasks.has(id)) this.tasks.set(id, { id, projectId, title: title || "测试检索", rounds: [], candidates: [] });
		return this.tasks.get(id);
	}
	async search(projectId, request = {}) {
		this.calls.push({ kind: "search", projectId, ...request });
		const key = request.query || request.taskId || "default";
		const papers = this.script[key] ?? this.script.default ?? [];
		const task = await this.createOrLinkTask(projectId, { taskId: request.taskId });
		const roundId = `round-test-${task.rounds.length + 1}`;
		const refs = papers.map(p => ({ ...p, id: p.id || paperIdentityKey(p) }));
		task.rounds.push({ id: roundId, candidateIds: refs.map(p => p.id), status: "succeeded" });
		task.candidates.push(...refs);
		return { searchTaskId: task.id, roundId, papers: refs, total: refs.length, fetched: refs.length, added: refs.length };
	}
	async importRis(projectId, request = {}) { this.calls.push({ kind: "importRis", projectId, ...request }); return { imported: 0, added: 0 }; }
	async deleteTask(projectId, taskId) { this.calls.push({ kind: "deleteTask", projectId, taskId }); this.tasks.delete(taskId); return { deleted: taskId }; }
	exportRis() { return ""; }
	async enrichAbstracts(projectId, taskId) { this.calls.push({ kind: "enrichAbstracts", projectId, taskId }); return { checked: 0, filled: 0, missing: 0 }; }
	async updateCandidate(projectId, taskId, candidateId, patch) {
		this.calls.push({ kind: "updateCandidate", projectId, taskId, candidateId, patch });
		const task = this.tasks.get(taskId);
		const candidate = (task?.candidates ?? []).find(row => row.id === candidateId);
		if (candidate) Object.assign(candidate, patch);
		return { candidate };
	}
	async addToReading(projectId, paper) { this.calls.push({ kind: "addToReading", projectId, paper }); return { bundleId: `bundle-${paperIdentityKey(paper)}`, reportId: `report-${paperIdentityKey(paper)}` }; }
}

/** 确定性精读替身：材料状态与证据按预设返回。 */
export class TestReadingAdapter {
	constructor(script = {}) {
		this.script = script;
		this.calls = [];
		this.generalRuns = new Map();
	}
	async getMaterial(projectId, paperId) {
		this.calls.push({ kind: "getMaterial", projectId, paperId });
		return this.script.materials?.[paperId] ?? { status: "missing", sourceLevel: "abstract" };
	}
	async ensureGeneralReading(projectId, { paperId, materialHash, requirementsVersion }) {
		const key = `${paperId}:${materialHash}:${requirementsVersion}`;
		this.calls.push({ kind: "ensureGeneralReading", projectId, paperId, key });
		if (this.generalRuns.has(key)) return { readingResultId: this.generalRuns.get(key), reused: true };
		const id = `reading-${this.generalRuns.size + 1}`;
		this.generalRuns.set(key, id);
		return { readingResultId: id, reused: false };
	}
	async extractEvidence(projectId, { paperId, sectionId, questions, sourceLevel }) {
		this.calls.push({ kind: "extractEvidence", projectId, paperId, sectionId, questions });
		const rows = this.script.evidence?.[`${paperId}:${sectionId}`] ?? [];
		return rows.map(row => ({ ...row, paperId, sectionId, sourceLevel: sourceLevel ?? row.sourceLevel ?? "fulltext" }));
	}
	async isReadingReportReady(projectId, bundleId) {
		this.calls.push({ kind: "isReadingReportReady", projectId, bundleId });
		return this.script.reportReady?.[bundleId] ?? false;
	}
}

function waitDelay(ms, signal) {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) { reject(new ReviewError("CANCELLED", "已取消")); return; }
		const timer = setTimeout(() => { signal?.removeEventListener?.("abort", onAbort); resolve(); }, ms);
		const onAbort = () => { clearTimeout(timer); reject(new ReviewError("CANCELLED", "已取消")); };
		signal?.addEventListener?.("abort", onAbort, { once: true });
	});
}

/** 确定性子智能体替身：按工作包脚本提交成果，可模拟等待/失败/晚到。 */
export class TestWorkerAdapter {
	constructor(script = {}) {
		this.script = script;
		this.calls = [];
		this.runs = new Map();
	}
	async start({ run, workPackage, context, submit, signal }) {
		this.calls.push({ kind: "start", runId: run.id, workPackageId: workPackage.id, context });
		this.runs.set(run.id, { status: "running", workPackageId: workPackage.id });
		const behavior = this.script[workPackage.id] ?? this.script.default ?? { kind: "submit" };
		const execute = async () => {
			if (behavior.kind === "wait_material") { this.runs.get(run.id).status = "waiting_material"; return { status: "waiting_material" }; }
			if (behavior.kind === "fail") { this.runs.get(run.id).status = "failed"; throw new ReviewError(behavior.code || "DEPENDENCY_UNAVAILABLE", behavior.message || "测试失败"); }
			if (behavior.delayMs) await waitDelay(behavior.delayMs, signal);
			if (signal?.aborted) throw new ReviewError("CANCELLED", "已取消");
			const outputs = behavior.outputs ?? { evidence: [], gaps: [], summary: "测试成果" };
			if (submit) await submit(outputs);
			this.runs.get(run.id).status = "succeeded";
			return { status: "succeeded", outputs };
		};
		const done = execute();
		this.runs.get(run.id).done = done;
		return { sessionId: `session-test-${run.id}`, done };
	}
	async startGroup({ runs = [], workPackages = [], context, submitFor, signal }) {
		this.calls.push({ kind: "startGroup", runIds: runs.map(run => run.id), workPackageIds: workPackages.map(wp => wp.id), context });
		const sessionId = `session-test-group-${runs[0]?.id ?? "none"}`;
		for (const run of runs) this.runs.set(run.id, { status: "running", workPackageId: run.workPackageId });
		const execute = async () => {
			for (let index = 0; index < runs.length; index += 1) {
				const run = runs[index];
				const workPackage = workPackages[index] ?? workPackages.find(wp => wp.id === run.workPackageId);
				const behavior = this.script[workPackage?.id] ?? this.script.default ?? { kind: "submit" };
				if (behavior.kind === "wait_material") { this.runs.get(run.id).status = "waiting_material"; continue; }
				if (behavior.kind === "fail") { this.runs.get(run.id).status = "failed"; continue; }
				if (behavior.delayMs) await waitDelay(behavior.delayMs, signal);
				if (signal?.aborted) throw new ReviewError("CANCELLED", "已取消");
				const outputs = behavior.outputs ?? { summary: "测试成果" };
				if (submitFor) await submitFor(run.id, outputs);
				this.runs.get(run.id).status = "succeeded";
			}
			return { status: "succeeded" };
		};
		const done = execute();
		for (const run of runs) this.runs.get(run.id).done = done;
		return { sessionId, done };
	}
	async cancel(runId) {
		this.calls.push({ kind: "cancel", runId });
		const run = this.runs.get(runId);
		if (run) run.status = "cancelled";
	}
}

export function createTestAdapters(script = {}) {
	return {
		search: new TestSearchAdapter(script.search),
		reading: new TestReadingAdapter(script.reading),
		worker: new TestWorkerAdapter(script.worker)
	};
}