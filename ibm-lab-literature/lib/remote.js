import { buildDescriptors } from "./remote-contract.js";
/**
 * @ibm-lab/literature — 文献领域 Remote 接口。
 *
 * 与母插件共享 wire namespace `lab`（Typert Gateway 按 endpoint 名解析到唯一
 * 提供方），但实现与生命周期完全留在子插件：母插件只保留运行时、主页前端和
 * 基础服务注册。文献插件缺席时，这些 endpoint 如实报 invocation-unavailable。
 *
 * 方法名沿用历史 `lab` facade 的 snake_case：tasks_*（检索/精读/阅读器/翻译/
 * 报告/PPT）、review_*（综述）、literature_*（数据库授权/下载）、search_tasks_*、
 * journal_cover*。客户端 descriptor 不需要改动。
 */

import { Remote, RemoteError, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { cleanJson } from "dsh-lab-agent/json-boundary";
import { normalizeDoi } from "./literature/search-engine.js";
import { resolveScopusKey } from "./search-tasks-core.js";
import { getJournalCover, syncJournalCovers } from "./journal-covers.js";
import { reviewRemoteMethods } from "./review-remote.js";
import { searchTaskRemoteMethods } from "./search-task-remote.js";

function markRemote(prototype, name) {
	const initializers = [];
	const context = {
		kind: "method",
		name,
		static: false,
		private: false,
		access: {
			has: (object) => name in object,
			get: (object) => object[name]
		},
		metadata: {},
		addInitializer(fn) {
			initializers.push(fn);
		}
	};
	Remote(name)(prototype, context);
	return initializers;
}

export class LabLiteratureRemoteService extends TypertRemoteService {
	static inject = ["labLiteratureTasks"];

	constructor(ctx, config = {}) {
		super(ctx, "labLiteratureRemote", { namespace: "lab" });
		this.config = config ?? {};
		for (const init of REMOTE_INITIALIZERS) init.call(this);
	}

	require(name) {
		const service = this.ctx.get(name);
		if (service === undefined) throw new RemoteError("feature-unavailable", `lab service '${name}' unavailable`, { service: name });
		return service;
	}

	/** 文献领域服务（本插件提供，remote 只做参数整理与 JSON 边界）。 */
	tasks() {
		return this.require("labLiteratureTasks");
	}

	async tasks_searches(request) {
		return cleanJson({ runs: this.tasks().listSearchRuns(request.projectId) });
	}
	async tasks_search_import_ris(request) { return cleanJson(await this.tasks().importSearchRis(request)); }
	async tasks_reading_folders(request) { return cleanJson({ folders: this.tasks().listReadingFolders(request.projectId) }); }
	async tasks_reading_pdf_upload(request) { return cleanJson(await this.tasks().uploadReadingPdf(request)); }
	async tasks_reading_pdf_upload_begin(request) { return cleanJson(await this.tasks().uploadReadingBegin(request)); }
	async tasks_reading_pdf_upload_chunk(request) { return cleanJson(await this.tasks().uploadReadingChunk(request)); }
	async tasks_reading_pdf_upload_finish(request) { return cleanJson(await this.tasks().uploadReadingFinish(request)); }
	async tasks_reading_pdf_upload_abort(request) { return cleanJson(await this.tasks().uploadReadingAbort(request)); }

	async tasks_annotations_list(request) { return cleanJson(await this.tasks().annotationsList(request)); }
	async tasks_annotations_create(request) { return cleanJson(await this.tasks().annotationsCreate(request)); }
	async tasks_annotations_ask(request) { return cleanJson(await this.tasks().annotationsAsk(request)); }
	async tasks_annotations_update(request) { return cleanJson(await this.tasks().annotationsUpdate(request)); }
	async tasks_annotations_retry(request) { return cleanJson(await this.tasks().annotationsRetry(request)); }
	async tasks_annotations_delete(request) { return cleanJson(await this.tasks().annotationsDelete(request)); }
	async tasks_annotations_delete_followup(request) { return cleanJson(await this.tasks().annotationsDeleteFollowup(request)); }
	async tasks_annotations_adopt(request) { return cleanJson(await this.tasks().annotationsAdopt(request)); }
	async tasks_annotations_dismiss(request) { return cleanJson(await this.tasks().annotationsDismiss(request)); }

	async tasks_journal_metrics(request) { return cleanJson(await this.tasks().journalMetrics(request)); }
	async journal_cover_get(request) {
		const core = this.require("ibmCore");
		const apiKey = await resolveScopusKey(core, request?.projectId);
		return getJournalCover(this.tasks(), request?.journal, request?.coverUrl, apiKey);
	}
	async journal_covers_sync(request) {
		const core = this.require("ibmCore");
		const apiKey = await resolveScopusKey(core, request?.projectId);
		return syncJournalCovers(this.tasks(), request?.journals, apiKey);
	}

	async tasks_reading_pdf_retry(request) { return cleanJson(await this.tasks().retryReadingPdf(request)); }
	async tasks_reading_si_upload(request) { return cleanJson(await this.tasks().uploadReadingSi(request)); }
	async tasks_reading_folder_save(request) { return cleanJson({ folder: await this.tasks().saveReadingFolder(request) }); }
	async tasks_reading_folder_delete(request) { return cleanJson(await this.tasks().deleteReadingFolder(request)); }
	async tasks_reading_classify(request) { return cleanJson({ report: await this.tasks().classifyReadingReport({ ...request, source: "human" }) }); }
	async tasks_reading_move(request) { return cleanJson(await this.tasks().moveReadingEntries(request)); }
	async tasks_search_delete(request) {
		return cleanJson({ result: await this.tasks().deleteSearchRun(request.runId, request.projectId) });
	}

	/**
	 * 构建「DOI → 本地原文文件」索引，供文献条目的 PDF/SI 按钮判断状态：
	 *   - 优先取已登记原文 bundle（pdfPath/siPath，走 /api/lab-artifacts?kind=pdf|si）；
	 *   - 全文下载队列中 completed 且有本地 PDF 的任务作为兜底（走 /api/lab-literature-download）。
	 */
	workspaceSnapshot(projectId) {
		const literatureTasks = this.tasks();
		const filesByDoi = this.buildPaperFileIndex(literatureTasks, projectId);
		const searches = literatureTasks.listSearchRuns(projectId).map((run) => {
			if (!(run.results ?? []).some((paper) => paper.doi)) return run;
			return { ...run, results: (run.results ?? []).map((paper) => {
				if (!paper.doi) return paper;
				const files = filesByDoi.get(normalizeDoi(paper.doi));
				return files ? { ...paper, localPdfUrl: files.pdfUrl || undefined, localSiUrl: files.siUrl || undefined, localSiIsPdf: files.siIsPdf || undefined } : paper;
			}) };
		});
		return {
			version: 1, searches,
			bundles: literatureTasks.listBundles(projectId),
			reports: literatureTasks.listReadingReports(projectId),
			presentations: literatureTasks.listPresentationRuns(projectId)
		};
	}

	async literature_workspace(request) {
		return cleanJson(this.workspaceSnapshot(request.projectId));
	}

	/** B1：项目级统一任务进度（tasks + revision + 可选增量事件）。 */
	async literature_task_progress(request) {
		return cleanJson(await this.tasks().literatureTaskProgress(request ?? {}));
	}

	/** B1：沿用 project watch 模式的长轮询；客户端也可只轮询 literature_task_progress。 */
	async literature_task_progress_watch(request) {
		return cleanJson(await this.tasks().literatureTaskProgressWatch(request ?? {}));
	}

	buildPaperFileIndex(tasks, projectId) {
		const filesByDoi = new Map();
		const entry = (doi) => {
			const key = normalizeDoi(doi);
			if (!key) return null;
			if (!filesByDoi.has(key)) filesByDoi.set(key, { pdfUrl: "", siUrl: "", siIsPdf: false });
			return filesByDoi.get(key);
		};
		for (const bundle of tasks.listBundles(projectId)) {
			if (!bundle.doi) continue;
			const target = entry(bundle.doi);
			if (!target) continue;
			if (bundle.pdfPath && /\.pdf$/i.test(bundle.pdfPath)) target.pdfUrl = `/api/lab-artifacts?kind=pdf&bundleId=${encodeURIComponent(bundle.id)}`;
			if (bundle.siPath) {
				target.siUrl = `/api/lab-artifacts?kind=si&bundleId=${encodeURIComponent(bundle.id)}`;
				target.siIsPdf = /\.pdf$/i.test(bundle.siPath);
			}
		}
		try {
			const downloads = this.require("labLiterature").listDownloads({ limit: 1000 }).jobs ?? [];
			for (const job of downloads) {
				if (job.state !== "completed" || !job.doi || !job.downloadUrl) continue;
				const target = entry(job.doi);
				if (target && !target.pdfUrl) target.pdfUrl = job.downloadUrl;
			}
		} catch {
			// 下载服务未注册/不可用时，仅以 bundle 登记为准
		}
		return filesByDoi;
	}

	async tasks_provenance(request) {
		return cleanJson({ provenance: this.require("ibmCore").listProvenance(request.projectId) });
	}

	// ── 手工/桌面捕获（文献原文与 SI 上传）─────────────────────────────────
	async manual_capture_create(request) {
		const created = await this.require("labCapture").createCaptureTask(request);
		// token 为一次性明文，只在创建响应中返回一次；wire 层不暴露 tokenSha256。
		const { tokenSha256: _tokenSha256, ...task } = created.task;
		return cleanJson({ task: { ...task, token: created.token } });
	}
	async manual_capture_get(request) {
		const capture = this.require("labCapture");
		await capture.sweepExpired();
		const task = capture.getTask(request.taskId) ?? null;
		return cleanJson({ task, view: task ? capture.describeTask(task) : null });
	}
	async manual_capture_cancel(request) {
		const task = await this.require("labCapture").cancelTask(request.taskId, request.reason);
		return cleanJson({ task });
	}
	async manual_capture_claim_agent(request) {
		const claimed = this.require("labCapture").claimAgentCaptureTask(request.taskId);
		const { tokenSha256: _tokenSha256, ...task } = claimed.task;
		return cleanJson({ task: { ...task, token: claimed.token } });
	}
	async manual_capture_desktop_status_update(request) {
		return cleanJson({ status: await this.require("labCapture").reportDesktopWebVpnStatus(request) });
	}
	async manual_capture_desktop_action_claim(request) {
		return cleanJson({ action: this.require("labCapture").claimDesktopWebVpnAction(request.projectId) ?? null });
	}
	async browser_operation_claim(request) {
		return cleanJson({ operation: this.require("labCapture").claimBrowserOperation(request.projectId) });
	}
	async browser_operation_complete(request) {
		return cleanJson({ operation: this.require("labCapture").completeBrowserOperation(request) });
	}
	async manual_capture_list(request) {
		await this.require("labCapture").sweepExpired();
		const rows = this.require("labCapture").listTaskViews(request.projectId);
		return cleanJson({
			tasks: rows.map(({ task, view }) => ({ ...task, view })),
			notice: this.require("labCapture").archiveConflictNotice(request.projectId)
		});
	}
	async manual_capture_recreate(request) {
		const rebuilt = await this.require("labCapture").recreateTask(request.taskId, request.reason);
		return cleanJson({ task: rebuilt.task, previousTaskId: rebuilt.previousTaskId });
	}
	// 跳转浏览器捕获：先确认 Native Messaging 桥已注册，再建任务并返回
	// 插件自有 loopback 的布防页地址（webServer 受 cookie 鉴权，外部浏览器不可达）。
	async manual_capture_browser(request) {
		const capture = this.require("labCapture");
		const { bridge } = capture.ensureCaptureBridge();
		if (!bridge.ready) return cleanJson({ ok: false, needsBridge: true, bridge });
		const created = await capture.createCaptureTask(request);
		const { tokenSha256: _tokenSha256, ...task } = created.task;
		return cleanJson({
			ok: true,
			task: { ...task, token: created.token },
			handoffUrl: capture.browserHandoffUrl(created.task.id, created.token)
		});
	}
	// 批量捕获：为每篇缺失正文的文献各建一个任务，队列暂存在本机 loopback 内存
	// 由首个 handoff 页凭一次性令牌拉取；单次上限 200 篇，超出时自动取前 200 篇可捕获文献
	// 并返回 deferredCount 提示剩余篇数，按篇数自动延长有效期（最长 4 小时）。
	async manual_capture_browser_batch(request) {
		const capture = this.require("labCapture");
		const { bridge } = capture.ensureCaptureBridge();
		if (!bridge.ready) return cleanJson({ ok: false, needsBridge: true, bridge });
		const tasks = this.tasks();
		const bundleIds = [...new Set((request?.bundleIds ?? []).map(String))];
		if (!bundleIds.length) throw new Error("请先选择要获取正文的文献");
		const limit = 200;
		const ttlMs = Math.min(4 * 60 * 60 * 1000, Math.max(20 * 60 * 1000, Math.min(bundleIds.length, limit) * 3 * 60 * 1000));
		const items = [];
		const skipped = [];
		let deferredCount = 0;
		for (const bundleId of bundleIds) {
			const bundle = tasks.getBundle(bundleId);
			if (!bundle || bundle.projectId !== request.projectId) { skipped.push({ bundleId, reason: "条目不存在或不属于当前课题" }); continue; }
			if (bundle.pdfPath) { skipped.push({ bundleId, title: bundle.title, reason: "已有正文" }); continue; }
			if (items.length >= limit) { deferredCount += 1; continue; }
			try {
				const created = await capture.createCaptureTask({ projectId: request.projectId, bundleId, kind: "pdf", ttlMs });
				items.push({
					bundleId,
					title: bundle.title || bundleId,
					taskId: created.task.id,
					kind: created.task.kind,
					expiresAt: created.task.expiresAt,
					publisherUrl: created.task.publisherUrl,
					uploadUrl: capture.uploadUrlForToken(created.token)
				});
			} catch (error) {
				skipped.push({ bundleId, title: bundle.title, reason: error?.message || String(error) });
			}
		}
		if (!items.length) return cleanJson({ ok: false, skipped, error: "所选文献都无法开始捕获（缺少出版社页面或已有正文）" });
		const publicItems = items.map(({ uploadUrl: _uploadUrl, ...item }) => item);
		return cleanJson({
			ok: true,
			batch: { projectId: request.projectId, items: publicItems, skipped, deferredCount, limit },
			handoffUrl: capture.browserBatchHandoffUrl(items)
		});
	}
	async manual_capture_bridge_status() {
		return cleanJson({ bridge: this.require("labCapture").captureBridgeStatus() });
	}
	async manual_capture_bridge_install() {
		return cleanJson({ bridge: this.require("labCapture").installCaptureBridge() });
	}

	async literature_sources() {
		return cleanJson({ sources: this.require("labLiterature").listSources() });
	}
	async literature_status(request) {
		return cleanJson(await this.require("labLiterature").statuses(request ?? {}));
	}
	async literature_configure(request) {
		return cleanJson({ source: await this.require("labLiterature").configure(request.sourceId, request.resourceUrl) });
	}
	async literature_connect(request) {
		return cleanJson(await this.require("labLiterature").connect(request.sourceId, request.resourceUrl, { mode: request.mode }));
	}
	async literature_verify(request) {
		return cleanJson(await this.require("labLiterature").verify(request.sourceId));
	}
	async literature_download_create(request) {
		return cleanJson({ job: await this.require("labLiterature").queueDownload(request) });
	}
	async literature_downloads(request) {
		return cleanJson(this.require("labLiterature").listDownloads(request ?? {}));
	}
	async literature_download_retry(request) {
		return cleanJson({ job: await this.require("labLiterature").retryDownload(request.id) });
	}
	async literature_download_cancel(request) {
		return cleanJson({ job: await this.require("labLiterature").cancelDownload(request.id, request.reason) });
	}

	async tasks_search_create(request) {
		return cleanJson({ run: await this.tasks().searchLiterature(request.fields) });
	}
	async tasks_bundle_create(request) {
		return cleanJson({ bundle: await this.tasks().preparePaper(request.fields) });
	}
	async tasks_report_create(request) {
		return cleanJson({ report: await this.tasks().createReadingReport(request.fields) });
	}
	async tasks_reading_bind_session(request) {
		return cleanJson({ report: await this.tasks().bindReadingSession(request) });
	}
	async tasks_reading_conversation(request) {
		return cleanJson(await this.tasks().readingConversation(request));
	}
	async tasks_report_delete(request) {
		return cleanJson({ result: await this.tasks().deleteReadingReport(request.reportId, request.projectId) });
	}
	async tasks_bundle_delete(request) {
		return cleanJson({ result: await this.tasks().deleteBundle({
			projectId: request.projectId,
			bundleId: request.bundleId,
			confirm: request.confirm === true
		}) });
	}
	async tasks_entry_naming(request) {
		const result = await this.tasks().setEntryNaming({
			projectId: request.projectId,
			bundleId: request.bundleId,
			naming: request.fields,
			mode: request.mode === "apply" ? "apply" : "freeze"
		});
		return cleanJson({
			bundle: result.bundle,
			moved: result.moved,
			missingNaming: result.missingNaming
		});
	}
	async tasks_report_complete(request) {
		return cleanJson({ report: await this.tasks().completeReadingReport(request.fields) });
	}
	async tasks_report_validate(request) {
		return cleanJson({ report: await this.tasks().validateReadingReport(request.fields) });
	}
	async tasks_report_review(request) {
		return cleanJson({ report: await this.tasks().reviewReadingReport(request.fields) });
	}
	async tasks_presentation_create(request) {
		return cleanJson({ run: await this.tasks().createPresentation(request.fields) });
	}
	async tasks_presentation_complete(request) {
		return cleanJson({ run: await this.tasks().completePresentation(request.fields) });
	}
	async tasks_presentation_validate(request) {
		return cleanJson({ run: await this.tasks().validatePresentation(request.fields) });
	}
	async tasks_presentation_review(request) {
		return cleanJson({ run: await this.tasks().reviewPresentation(request.fields) });
	}
	async tasks_review_details(request) {
		return cleanJson({ review: await this.tasks().machineReviewDetails(request) });
	}
	async tasks_search_ris(request) {
		return cleanJson({ ris: this.tasks().searchRunRis(request.runId) });
	}
	async tasks_reader_open(request) { return cleanJson(await this.tasks().readerOpen(request)); }
	async tasks_reader_materials(request) { return cleanJson(await this.tasks().readerMaterials(request)); }
	async tasks_reader_chunk(request) { return cleanJson(this.tasks().readerChunk(request)); }
	async tasks_reader_close(request) { return this.tasks().readerClose(request); }
	async tasks_reader_asset(request) { return this.tasks().readerAsset(request); }
	async tasks_reader_zip_pdf(request) { return this.tasks().readerZipPdf(request); }
	async tasks_translation_create(request) { return cleanJson(await this.tasks().translationCreate(request)); }
	async tasks_translation_finish(request) { return cleanJson(await this.tasks().translationFinish(request)); }
	async tasks_translation_bind(request) { return this.tasks().translationBind(request); }
	async tasks_translation_read(request) { return cleanJson(await this.tasks().translationRead(request)); }
	async tasks_translation_image(request) { return this.tasks().translationImage(request); }
	async tasks_translation_cancel(request) { return cleanJson(await this.tasks().translationCancel(request)); }
	async tasks_overview(request) {
		return cleanJson({ overview: await this.tasks().readingReportOverview(request.reportId) });
	}

	async review_templates_list() {
		return cleanJson({ templates: await this.require("labNoteTemplates").listReviewTemplates() });
	}
	async tasks_review_inputs(request) {
		const inputs = await this.tasks().readingReviewInputs({
			projectId: request.projectId,
			runId: request.runId,
			templateId: request.templateId,
			templateVersion: request.templateVersion
		});
		return cleanJson({
			runId: inputs.runId,
			title: inputs.title,
			resultCount: inputs.resultCount,
			templateId: inputs.template?.id,
			templateVersion: inputs.template?.version,
			archiveDir: inputs.archiveDir,
			risPath: inputs.risPath,
			instructions: inputs.instructions
		});
	}
	async tasks_review_register(request) {
		const result = await this.tasks().registerReview({
			projectId: request.projectId,
			runId: request.runId,
			markdown: request.markdown,
			reportPath: request.reportPath,
			docxPath: request.docxPath,
			templateId: request.templateId,
			templateVersion: request.templateVersion
		});
		return cleanJson({ run: result.run, markdownPath: result.markdownPath, docxPath: result.docxPath });
	}
	async tasks_review_presentation_register(request) {
		const result = await this.tasks().registerReviewPresentation({
			projectId: request.projectId,
			runId: request.runId,
			pptxPath: request.pptxPath,
			contractPath: request.contractPath,
			conformancePath: request.conformancePath,
			templateId: request.templateId,
			templateVersion: request.templateVersion
		});
		return cleanJson({ run: result.run, pptxPath: result.pptxPath });
	}
	async tasks_review_download(request) {
		return cleanJson({ file: await this.tasks().reviewFile(request.runId, request.variant === "ppt" ? "ppt" : "report") });
	}
	async tasks_report_download(request) {
		return cleanJson({ file: await this.tasks().readingReportDownload(request.reportId, request.format) });
	}
	async tasks_ppt_download(request) {
		return cleanJson({ file: await this.tasks().presentationDownload(request.reportId) });
	}
}

Object.assign(LabLiteratureRemoteService.prototype, searchTaskRemoteMethods);
Object.assign(LabLiteratureRemoteService.prototype, reviewRemoteMethods);

const REMOTE_INITIALIZERS = buildDescriptors().flatMap(({ method }) => {
	if (typeof LabLiteratureRemoteService.prototype[method] !== "function") {
		throw new Error("文献服务缺少接口实现：" + method);
	}
	return markRemote(LabLiteratureRemoteService.prototype, method);
});

export default LabLiteratureRemoteService;
