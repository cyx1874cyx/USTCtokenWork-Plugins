import { bindSearchTaskSession, deleteSearchTask, diagnoseSearch, enrichTaskAbstracts, getDatabaseKeysPublic, getSearchKeys, saveCloudAccessCode, saveDatabaseKey, testDatabases, importRisTask, publicSourcesTest, listSearchTasks, mutateSearchTaskStore, patchTaskCandidate, readSearchTaskStore, runSearchTaskWithFallback, saveScopusKey, scopusTest, taskRis, runWosSearch, saveWosKey, wosTest, upsertSearchTask } from "./search-tasks-core.js";

async function taskSource(remote, request, writing = false) {
	const { projectId, reviewId, taskId } = request;
	const core = remote.require("ibmCore");
	if (!reviewId) {
		const store = await readSearchTaskStore(core, projectId);
		return { core, task: store.tasks.find(row => row.id === taskId) };
	}
	const lab = remote.require("labLiteratureTasks");
	const snapshot = await lab.reviewStore().snapshot(projectId);
	if (!taskId || !Object.values(snapshot.searchLinks).some(link => link.reviewId === reviewId && link.searchTaskId === taskId))
		throw new Error("该检索记录不属于当前综述");
	const search = lab.reviewAdapters().search;
	const task = writing ? await search.ensurePrivateTask(projectId, taskId) : await search.readTask(projectId, taskId);
	return { core: search.core, task };
}

/** Methods mixed into LabRemoteService. Kept in a separate file so the large remote
 *  service does not need another 200-line insertion. */
export const searchTaskRemoteMethods = {
	async search_tasks_list(request) { return listSearchTasks(this.require("ibmCore"), request.projectId); },
	async search_tasks_diagnose(request) { return (await listSearchTasks(this.require("ibmCore"), request.projectId)).diagnostics; },
	async search_tasks_save(request) { return { task: await upsertSearchTask(this.require("ibmCore"), request.projectId, request.task) }; },
	async search_tasks_delete(request) { return deleteSearchTask(this.require("ibmCore"), request.projectId, request.taskId); },
	async search_tasks_bind_session(request) { return bindSearchTaskSession(this.require("ibmCore"), request.projectId, request); },
	async search_tasks_scopus_search(request) {
		return runSearchTaskWithFallback(this.require("ibmCore"), request.projectId, {
			...request,
			fetchImpl: this.ctx.get("labLiteratureTasks")?.executor?.fetchImpl,
			web: this.ctx.get("web")
		});
	},
	async search_tasks_scopus_test(request) { return scopusTest(this.require("ibmCore"), request.projectId); },
	async search_tasks_wos_test(request) { return wosTest(this.require("ibmCore"), request.projectId); },
	async search_tasks_wos_search(request) { return runWosSearch(this.require("ibmCore"), request.projectId, request); },
	async search_tasks_enrich_abstracts(request) { return enrichTaskAbstracts(this.require("ibmCore"), request.projectId, request); },
	async search_tasks_save_wos_key(request) { await saveWosKey(this.require("ibmCore"), request.projectId, request.apiKey); return { saved: true }; },
	async search_tasks_import_ris(request) { return importRisTask(this.require("ibmCore"), request.projectId, request); },
	async search_tasks_export_ris(request) {
		const { task } = await taskSource(this, request);
		if (!task) throw new Error("检索任务不存在");
		return { text: taskRis(task, request.candidateIds || []), fileName: `${task.title || "search"}.ris` };
	},
	async search_tasks_patch_candidate(request) { return patchTaskCandidate(this.require("ibmCore"), request.projectId, request); },
	async search_tasks_public_sources_test() { return publicSourcesTest(); },
	async search_tasks_get_keys(request) { return getSearchKeys(this.require("ibmCore"), request.projectId, { ctx: this.ctx }); },
	async search_tasks_database_keys(request) {
		const core = this.require("ibmCore");
		if (typeof request?.accessCode === "string") await saveCloudAccessCode(core, request.accessCode);
		return getDatabaseKeysPublic(core, request.projectId, { ctx: this.ctx, forceRefresh: Boolean(request?.forceRefresh || typeof request?.accessCode === "string") });
	},
	async search_tasks_save_database_key(request) { return saveDatabaseKey(this.require("ibmCore"), request.projectId, request.database, request.apiKey); },
	async search_tasks_test_databases(request) { return testDatabases(this.require("ibmCore"), request.projectId, { ctx: this.ctx, forceRefresh: Boolean(request?.forceRefresh) }); },
	async search_tasks_save_key(request) { await saveScopusKey(this.require("ibmCore"), request.projectId, request.apiKey); return { saved: true }; },
	async search_tasks_add_to_reading(request) {
		const lab = this.require("labLiteratureTasks");
		const { core, task } = await taskSource(this, request, true);
		if (!task) throw new Error("检索任务不存在");
		const folderId = String(request.folderId || "");
		const wanted = new Set(request.candidateIds || []);
		const results = [];
		const patches = [];
		for (const paper of (task.candidates || []).filter((row) => wanted.has(row.id))) {
			try {
				const intake = await lab.intakePaperMetadata(request.projectId, {
					sourceType: "publisher",
					sourceUrl: paper.sourceUrl, title: paper.title, authors: paper.authors, doi: paper.doi,
					journal: paper.journal, year: paper.year, volume: paper.volume, issue: paper.issue, pages: paper.pages,
					abstract: paper.abstract,
					titleZh: paper.titleZh,
					shortCitation: [paper.journal, paper.volume, paper.pages, paper.year ? `(${paper.year})` : ""].filter(Boolean).join(" "),
					summary: paper.summaryZh || paper.abstract
				}, "search-task");
				if (folderId) await lab.classifyReadingReport({ projectId: request.projectId, reportId: intake.report.id, folderId, reason: "检索筛选加入精读", source: "human" });
				patches.push({ id: paper.id, addedToReading: true, bundleId: intake.bundle?.id, reportId: intake.report?.id });
				results.push({ candidateId: paper.id, ok: true, bundleId: intake.bundle?.id, reportId: intake.report?.id });
			} catch (error) {
				results.push({ candidateId: paper.id, ok: false, error: error.message });
			}
		}
		await mutateSearchTaskStore(core, request.projectId, (store) => {
			const fresh = store.tasks.find((row) => row.id === request.taskId);
			if (!fresh) return;
			for (const patch of patches) {
				const candidate = (fresh.candidates || []).find((row) => row.id === patch.id);
				if (candidate) Object.assign(candidate, patch);
			}
		});
		return { results, succeeded: results.filter((row) => row.ok).length, failed: results.filter((row) => !row.ok).length };
	}
};
