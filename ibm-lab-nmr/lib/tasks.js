/**
 * @ibm-lab/nmr 任务服务（labNmrTasks）。
 *
 * 从母包 labCharacterization 的 nmr 分支迁入并自包含：
 *   - 任务域 `lab_nmr.tasks`（与旧 `nmr_datasets` 共享同一 domain）
 *   - 草稿登记、FID/ZIP 物化、结构校验、元数据推断
 *   - 任务状态机、产物归档与版本历史、删除策略
 *   - 模拟谱编排（合成 FID → Mnova 标峰 → 登记）
 *
 * 母包 remote 已优先按 `labNmrTasks` 分发；本服务同时提供母包兼容壳
 * （characterization-compat）所需的同名方法。
 */

import { Service } from "@deepseek-ai/cordis";
import { cp, mkdir, readFile, readdir, realpath, stat, writeFile, unlink, rmdir, lstat } from "node:fs/promises";
import { resolve, relative, isAbsolute, basename, extname, join, dirname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { RemoteError } from "@deepseek-ai/dsh-typert-protocol";
import { simulationParameters } from "../src/nmr/simulation.js";
import { syntheticAssignmentPlan } from "../src/nmr/synthetic-assignment.js";
import { taskSchema, taskPrompt } from "../src/task-schema.js";
import { saveNmrDraft, nmrStructureSource, nmrOpenPath, nmrFolderPath, NMR_DATA_EXTENSIONS, assertNmrAnalysisStructure, isNmrStructureImage, nmrStructureImageError } from "./nmr-intake.js";
import { createNmrSimulation, listNmrSimulations, registerSimulationMnova, simulationStructure, inspectNmrStructure } from "./nmr-simulation.js";
import { journalDataFromSimulation, normalizeJournalData } from "./journal.js";
import { runMnova, runSyntheticNmrFid } from "./mnova-runtime.js";
import { combineSignals } from "./abort.js";
import { nmrCancelPlan, SIMULATION_PROGRESS_KINDS, TASK_PROGRESS_KINDS } from "./progress/cancel.js";
import { stagePlan } from "./progress/model.js";
import { canTransitionSimulation } from "./progress/simulation-state.js";

const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");
const nowIso = () => new Date().toISOString();

/** 工具名 → 进度操作：阶段必须对应真实调用，不伪造 Mnova 内部子步骤。 */
const MNOVA_OPERATIONS = Object.freeze({
	mnova_process_1d: { kind: "process", title: "Mnova 一维处理" },
	mnova_prepare_structure_1d: { kind: "prepare", title: "结构与谱图准备" },
	mnova_apply_assignments_1d: { kind: "annotate", title: "积分与标峰写入" }
});

export async function mnovaWithStartupRetry(ctx, projectId, tool, args, options = {}) {
	try {
		return await runMnova(ctx, projectId, tool, args, options);
	} catch (error) {
		if (options.signal?.aborted) throw error;
		if (!/Mnova (?:在 5 秒内未完成只读启动探针|只读启动探针超时)/.test(String(error?.message || ""))) throw error;
		return runMnova(ctx, projectId, tool, args, options);
	}
}

export class LabNmrTasksService extends Service {
	static inject = ["labNmrStore", "ibmCore", "labNmr"];

	constructor(ctx, config = {}) {
		super(ctx, "labNmrTasks");
		this.config = config ?? {};
		this.locks = new Map();
		this.table = undefined;
	}

	async [Service.init]() {
		this.table = this.ctx.labNmrStore.requireTasks();
	}

	requireTable() {
		if (!this.table) throw new Error("labNmrTasks is not started yet");
		return this.table;
	}

	/** 进度是旁路能力：任何进度错误都不能影响核磁业务本身。 */
	progressService() {
		return this.ctx.get?.("labNmrProgress") ?? this.ctx.labNmrProgress;
	}

	trackBegin(input) {
		try {
			return this.progressService()?.begin(input);
		} catch {
			return undefined;
		}
	}

	trackAdvance(operation, stageKey) {
		if (!operation) return;
		try {
			this.progressService()?.advance(operation.projectId, operation.id, stageKey);
		} catch { /* 旁路进度不阻断业务 */ }
	}

	trackSucceed(operation) {
		if (!operation) return;
		try {
			this.progressService()?.succeed(operation.projectId, operation.id);
		} catch { /* ignore */ }
	}

	trackFail(operation, error) {
		if (!operation) return;
		try {
			this.progressService()?.fail(operation.projectId, operation.id, error?.message || error);
		} catch { /* ignore */ }
	}

	has(id) {
		return this.requireTable().get(id) !== undefined;
	}

	async serial(id, work) {
		const prior = this.locks.get(id) || Promise.resolve();
		const next = prior.catch(() => {}).then(work);
		this.locks.set(id, next);
		try {
			return await next;
		} finally {
			if (this.locks.get(id) === next) this.locks.delete(id);
		}
	}

	get(id, projectId) {
		const row = this.requireTable().get(id);
		if (!row || (projectId && row.projectId !== projectId)) throw new Error("任务不存在或不属于当前课题");
		return row;
	}

	list(projectId) {
		return [...this.requireTable().keys()]
			.map((id) => this.requireTable().get(id))
			.filter((row) => row.projectId === projectId)
			.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	}

	allTasks() {
		return [...this.requireTable().keys()].map((key) => this.requireTable().get(key));
	}

	// ── 草稿与提交 ────────────────────────────────────────────────────────
	saveNmrDraft(fields) {
		return saveNmrDraft(this, fields);
	}

	async submit(fields, { draftAttempt } = {}) {
		const id = fields.id || `nmr-${randomUUID()}`;
		return this.serial(id, async () => {
			const existing = this.requireTable().get(id);
			// 母包 remote 的插件分支只传 { id, projectId }；按重排队处理，不重建草稿。
			if (!fields.inputPath && existing) {
				if (existing.projectId !== fields.projectId) throw new Error("任务不存在或不属于当前课题");
				if (existing.status === "draft") throw new Error("请先启动核磁分析");
				if (!["failed", "queued", "running"].includes(existing.status)) throw new Error("当前状态不可重新提交");
				const next = taskSchema.parse({
					...existing,
					status: "queued",
					attempt: existing.status === "failed" ? existing.attempt + 1 : existing.attempt,
					error: undefined,
					sessionId: undefined,
					updatedAt: nowIso()
				});
				await this.requireTable().put(id, next);
				return { task: next, prompt: taskPrompt(next) };
			}

			if (draftAttempt !== undefined) {
				const current = this.get(id, fields.projectId);
				if (current.status !== "draft" || current.attempt !== draftAttempt) throw new Error("该条目状态已改变，请刷新后重试");
			}
			const prepared = { ...fields, id, kind: "nmr" };
			const importProgress = fields.importExternal || !existing
				? this.trackBegin({
					projectId: fields.projectId,
					taskId: id,
					kind: "import",
					title: fields.title || "导入核磁输入",
					stages: fields.importExternal ? stagePlan("import") : stagePlan("import").slice(1),
					attempt: existing?.attempt
				})
				: undefined;
			try {
				if (!prepared.inputPath) throw new Error("核磁任务缺少输入数据");
				if (fields.importExternal) {
					prepared.inputPath = await this.importExternalPath(fields.projectId, id, fields.inputPath, "fid");
					if (fields.structurePath) prepared.structurePath = await this.importExternalPath(fields.projectId, id, fields.structurePath, "structure");
					this.trackAdvance(importProgress, "copy");
				}
				prepared.inputPath = await this.filePath(prepared.projectId, prepared.inputPath, true);
				if (!prepared.structurePath) throw new Error("核磁任务必须同时提供目标结构文件或结构图片");
				prepared.structurePath = await this.filePath(prepared.projectId, prepared.structurePath);
				prepared.structureSha256 = hash(await readFile(prepared.structurePath));
				if (isNmrStructureImage(prepared.structurePath)) {
					prepared.structureImagePath = prepared.structurePath;
					prepared.structureImageSha256 = prepared.structureSha256;
				} else {
					assertNmrAnalysisStructure(prepared.structurePath);
				}
				prepared.inputPath = await this.materializeNmrInput(prepared.projectId, id, prepared.inputPath);
				this.trackAdvance(importProgress, "materialize");
				const inferred = await this.inferNmrMetadata(prepared.inputPath, prepared.structurePath);
				prepared.title ||= inferred.name || basename(prepared.structurePath, extname(prepared.structurePath));
				prepared.nucleus ||= inferred.nucleus || "1H";
				prepared.deuteratedSolvent ||= inferred.deuteratedSolvent;
				prepared.date ||= inferred.date;
				prepared.instructions ||= `根据 ${basename(prepared.structurePath)} 对 ${basename(prepared.inputPath)} 完成 Mnova 自动处理、峰归属和归档。`;
				if (!prepared.compound && inferred.name) prepared.compound = { name: inferred.name };

				const previous = this.requireTable().get(id);
				const row = taskSchema.parse({
					...prepared,
					date: prepared.date || new Date().toISOString().slice(0, 10),
					status: "queued",
					artifacts: {},
					artifactHistory: [],
					attempt: previous?.attempt || 1,
					sessionId: undefined,
					error: undefined,
					createdAt: previous?.createdAt || nowIso(),
					updatedAt: nowIso()
				});
				await this.requireTable().put(id, row);
				this.trackAdvance(importProgress, "metadata");
				this.trackSucceed(importProgress);
				return { task: row, prompt: taskPrompt(row) };
			} catch (error) {
				this.trackFail(importProgress, error);
				throw error;
			}
		});
	}

	async startNmr(id, projectId) {
		const row = this.get(id, projectId);
		if (row.kind !== "nmr") throw new Error("该任务不是核磁任务");
		if (row.status === "failed") return this.retry(id, projectId);
		if (row.status !== "draft") throw new Error("仅待补全的核磁条目可启动分析");
		if (!row.inputPath || !row.structurePath) throw new Error("请同时提供核磁数据和目标结构");
		return this.submit({ ...row }, { draftAttempt: row.attempt });
	}

	async bindSession(id, projectId, attempt, sessionId) {
		return this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (row.attempt !== attempt) throw new Error("过期的任务尝试");
			if (!["queued", "running"].includes(row.status)) throw new Error("任务未在分析中");
			if (!sessionId || !(this.ctx.ibmCore.getProjectSession(projectId)?.sessionIds || []).includes(sessionId)) {
				throw new Error("分析会话不属于当前课题");
			}
			if (row.sessionId && row.sessionId !== sessionId) throw new Error("任务已绑定其他分析会话");
			if (this.list(projectId).some((other) => other.id !== id && other.sessionId === sessionId)) {
				throw new Error("每个分析任务必须使用独立对话");
			}
			const next = taskSchema.parse({ ...row, sessionId, conversationSessionId: sessionId, updatedAt: nowIso() });
			await this.requireTable().put(id, next);
			return next;
		});
	}

	async cancelNmr(id, projectId, attempt, options = {}) {
		return this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (row.attempt !== attempt) throw new Error("过期的任务尝试");
			if (row.kind !== "nmr") throw new Error("该任务不是核磁任务");
			const plan = nmrCancelPlan(row, nowIso(), options);
			if (plan.invalid) throw new Error("无效的取消范围");
			if (plan.stale) throw new Error("模拟任务已过期或不属于当前尝试");
			if (!plan.active) return row;
			const progress = this.progressService();
			if (plan.taskActive) {
				progress?.cancelTask(projectId, {
					taskId: id,
					kinds: TASK_PROGRESS_KINDS,
					reason: "用户已停止核磁分析"
				});
				const agent = row.sessionId ? this.ctx.get("agents")?.get(row.sessionId) : undefined;
				agent?.cancel({ kind: "user" });
			}
			if (plan.simulationActive) {
				progress?.cancelTask(projectId, { taskId: id, kinds: SIMULATION_PROGRESS_KINDS, reason: "用户已停止模拟谱" });
			}
			const next = taskSchema.parse({ ...row, ...plan.patch });
			await this.requireTable().put(id, next);
			return next;
		});
	}

	async update(id, projectId, patchOrAttempt, status, error) {
		const patch = typeof patchOrAttempt === "object" && patchOrAttempt !== null
			? patchOrAttempt
			: { attempt: patchOrAttempt, status, error };
		return this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (patch.attempt !== undefined && patch.attempt !== row.attempt) throw new Error("过期的任务尝试");
			if (row.sessionId && patch.sessionId && row.sessionId !== patch.sessionId) throw new Error("任务不属于当前分析会话");
			if (row.status === "completed") return row;
			if (row.status === "draft") throw new Error("请先启动核磁分析");
			if (row.status === "failed" && patch.status !== "failed") throw new Error("失败任务须先重试");
			if (!["running", "failed"].includes(patch.status)) throw new Error("无效任务状态");
			const next = taskSchema.parse({
				...row,
				status: patch.status,
				sessionId: patch.sessionId || row.sessionId,
				conversationSessionId: patch.sessionId || row.sessionId || row.conversationSessionId,
				error: patch.status === "failed" ? String(patch.error || "任务执行失败") : undefined,
				updatedAt: nowIso()
			});
			await this.requireTable().put(id, next);
			return next;
		});
	}

	async retry(id, projectId) {
		return this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (row.status !== "failed") throw new Error("仅失败任务可重试");
			await this.filePath(row.projectId, row.inputPath, true);
			if (!row.structurePath) throw new Error("旧核磁任务缺少结构文件，请重新提交 FID + MOL");
			await this.filePath(row.projectId, row.structurePath);
			const next = taskSchema.parse({
				...row,
				status: "queued",
				attempt: row.attempt + 1,
				error: undefined,
				conversationSessionId: row.sessionId || row.conversationSessionId,
				sessionId: undefined,
				updatedAt: nowIso()
			});
			await this.requireTable().put(id, next);
			return { task: next, prompt: taskPrompt(next) };
		});
	}

	// ── 输入路径与物化 ────────────────────────────────────────────────────
	async filePath(projectId, path, directory = false) {
		if (!this.ctx.ibmCore.getProject(projectId)) throw new Error("课题不存在");
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const root = await realpath(workspace.path);
		const target = await realpath(resolve(root, path));
		const rel = relative(root, target);
		if (!rel || rel.startsWith("..") || isAbsolute(rel)) throw new Error("文件必须位于当前课题工作目录");
		const info = await stat(target);
		if (!info.isFile() && !(directory && info.isDirectory())) throw new Error("输入不是可读取的文件");
		return target;
	}

	pathInside(root, target) {
		const rel = relative(root, target);
		return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
	}

	async importExternalPath(projectId, taskId, sourcePath, label) {
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const workspaceRoot = await realpath(workspace.path);
		const source = await realpath(resolve(sourcePath));
		if (this.pathInside(workspaceRoot, source)) return source;
		const configured = Array.isArray(this.config.allowedImportRoots) ? this.config.allowedImportRoots : [];
		const candidates = [
			process.env.IBM_LAB_MNOVA_WORKSPACE,
			process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "iBM-Lab-Agent") : undefined,
			process.env.USERPROFILE ? join(process.env.USERPROFILE, ".codex", "attachments") : undefined,
			...configured
		].filter(Boolean);
		let allowed = false;
		for (const candidate of candidates) {
			try { if (this.pathInside(await realpath(candidate), source)) { allowed = true; break; } }
			catch { /* optional root is absent */ }
		}
		if (!allowed) throw new Error("外部输入必须来自 iBM Lab Agent/Codex 附件目录；请先作为会话附件上传");
		const info = await stat(source);
		const fingerprint = createHash("sha256").update(`${source}\0${info.size}\0${info.mtimeMs}`).digest("hex").slice(0, 12);
		const destination = join(workspaceRoot, "imports", taskId, `${label}-${fingerprint}-${basename(source)}`);
		try { await stat(destination); return destination; } catch { /* first import */ }
		await mkdir(dirname(destination), { recursive: true });
		await cp(source, destination, { recursive: info.isDirectory(), errorOnExist: true, force: false });
		return destination;
	}

	procparValue(text, key) {
		const lines = String(text).split(/\r?\n/);
		const index = lines.findIndex((line) => line.startsWith(`${key} `));
		if (index < 0 || index + 1 >= lines.length) return undefined;
		const valueLine = lines[index + 1].trim().replace(/^\d+\s+/, "");
		const quoted = valueLine.match(/^"([\s\S]*?)"/);
		return quoted ? quoted[1] : valueLine.split(/\s+/)[0];
	}

	normalizeRunDate(value) {
		if (!value) return undefined;
		const compact = String(value).match(/(20\d{2})[-/]?(\d{2})[-/]?(\d{2})/);
		if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
		const timestamp = Number(value);
		if (Number.isFinite(timestamp) && timestamp > 1e8) return new Date(timestamp * 1000).toISOString().slice(0, 10);
		return undefined;
	}

	async inferNmrMetadata(datasetRoot, structurePath) {
		let nucleus, deuteratedSolvent, date;
		try {
			const procpar = await readFile(join(datasetRoot, "procpar"), "utf8");
			nucleus = this.procparValue(procpar, "tn");
			deuteratedSolvent = this.procparValue(procpar, "solvent");
			date = this.normalizeRunDate(this.procparValue(procpar, "time_run"));
		} catch {
			try {
				const acqus = await readFile(join(datasetRoot, "acqus"), "utf8");
				const value = (key) => acqus.match(new RegExp(`^##\\$${key}=\\s*(?:<([^>]+)>|([^\\r\\n]+))`, "m"))?.slice(1).find(Boolean)?.trim();
				nucleus = value("NUC1");
				deuteratedSolvent = value("SOLVENT");
				date = this.normalizeRunDate(value("DATE"));
			} catch { /* metadata stays optional */ }
		}
		let name;
		if (!isNmrStructureImage(structurePath)) {
			try {
				const firstLine = (await readFile(structurePath, "utf8")).split(/\r?\n/, 1)[0]?.trim();
				if (firstLine) name = firstLine;
			} catch { /* binary structure formats need Mnova */ }
		}
		return { name, nucleus, deuteratedSolvent, date };
	}

	async findNmrDatasetRoot(root, depth = 0) {
		const names = new Set(await readdir(root));
		if (names.has("fid") && (names.has("procpar") || names.has("acqus")) || names.has("ser") && names.has("acqus")) return root;
		if (depth >= 5) return undefined;
		for (const entry of await readdir(root, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			const found = await this.findNmrDatasetRoot(join(root, entry.name), depth + 1);
			if (found) return found;
		}
		return undefined;
	}

	async materializeNmrInput(projectId, taskId, inputPath) {
		const info = await stat(inputPath);
		if (info.isDirectory()) {
			const root = await this.findNmrDatasetRoot(inputPath);
			if (!root) throw new Error("FID 目录缺少 fid+procpar（Varian/Agilent）或 fid/ser+acqus（Bruker）");
			return root;
		}
		if (NMR_DATA_EXTENSIONS.has(extname(inputPath).toLowerCase()) && extname(inputPath).toLowerCase() !== ".zip") {
			if (!info.size) throw new Error("核磁数据文件为空");
			return inputPath;
		}
		if (extname(inputPath).toLowerCase() !== ".zip") throw new Error("核磁原始数据必须是 FID 目录或包含 FID 目录的 ZIP 文件");
		const zipBuffer = await readFile(inputPath);
		const JSZip = (await import("jszip")).default;
		const zip = await JSZip.loadAsync(zipBuffer);
		const entries = Object.values(zip.files);
		if (!entries.length || entries.length > 5000) throw new Error("FID ZIP 为空或文件数量过多");
		const digest = createHash("sha256").update(zipBuffer).digest("hex").slice(0, 12);
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
		const outputRoot = join(workspace.path, "nmr-inputs", `${taskId}-${digest}`);
		await mkdir(outputRoot, { recursive: true });
		let total = 0;
		for (const entry of entries) {
			const normalized = entry.name.replaceAll("\\", "/");
			const parts = normalized.split("/").filter(Boolean);
			if (!parts.length || normalized.startsWith("/") || parts.some((part) => part === ".." || part.includes(":"))) throw new Error("FID ZIP 含有不安全路径");
			const target = join(outputRoot, ...parts);
			const rel = relative(outputRoot, target);
			if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("FID ZIP 含有越界路径");
			if (entry.dir) { await mkdir(target, { recursive: true }); continue; }
			const buffer = await entry.async("nodebuffer");
			total += buffer.length;
			if (buffer.length > 256 * 1024 * 1024 || total > 512 * 1024 * 1024) throw new Error("解压后的 FID 数据超过 512 MB");
			await mkdir(resolve(target, ".."), { recursive: true });
			try { await writeFile(target, buffer, { flag: "wx" }); }
			catch (error) { if (error?.code !== "EEXIST") throw error; }
		}
		const root = await this.findNmrDatasetRoot(outputRoot);
		if (!root) throw new Error("ZIP 中未找到可识别的 FID 目录（需要 fid+procpar 或 fid/ser+acqus）");
		return root;
	}

	// ── 结构 / 打开 ──────────────────────────────────────────────────────
	nmrStructureSource(id, projectId) {
		return nmrStructureSource(this, id, projectId);
	}

	nmrOpenPath(id, projectId, slot) {
		return nmrOpenPath(this, id, projectId, slot);
	}

	nmrFolderPath(id, projectId) {
		return nmrFolderPath(this, id, projectId);
	}

	async recognizeStructure(id, projectId, input = {}, options = {}) {
		return this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (row.kind !== "nmr") throw new Error("该任务不是核磁任务");
			if (row.status === "completed") throw new Error("已完成任务不可替换结构");
			if (row.sessionId && options.sessionId && row.sessionId !== options.sessionId) throw new Error("任务不属于当前分析会话");
			const structureIsImage = isNmrStructureImage(row.structurePath);
			const imagePath = structureIsImage ? row.structurePath : row.structureImagePath;
			if (!imagePath) throw new Error("当前任务没有结构图片，无需图片识别");
			const checkedImage = await this.filePath(projectId, imagePath);
			const imageHash = hash(await readFile(checkedImage));
			const recordedImageHash = structureIsImage ? row.structureSha256 : row.structureImageSha256;
			if (recordedImageHash && imageHash !== recordedImageHash) throw new Error("结构图片已改变，请重新登记");
			const smiles = String(input.smiles ?? "").trim();
			if (!smiles || smiles.length > 100000 || /[\r\n\x00]/.test(smiles)) throw new Error("SMILES 格式不正确");
			const name = typeof input.name === "string" ? input.name.trim() : "";
			if (name.length > 300 || /[\r\n\x00]/.test(name)) throw new Error("化合物名称格式不正确");
			let parsed;
			try {
				parsed = await inspectNmrStructure({ source: smiles, format: "smiles" });
			} catch (error) {
				throw new Error(`结构识别结果无效：${error.message}`);
			}
			const canonical = String(parsed.smiles || "").trim();
			if (!canonical) throw new Error("结构识别结果无效：无法生成规范 SMILES");
			const structureChanged = String(row.compound?.smiles || "").trim() !== canonical;
			const initialQueuedRecognition = structureIsImage && !String(row.compound?.smiles || "").trim() && row.simulationJob?.status === "queued";
			if (structureChanged && ["queued", "running"].includes(row.simulationJob?.status) && !initialQueuedRecognition) {
				throw new Error("模拟任务正在运行，暂不可替换结构");
			}
			const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
			const directory = join(workspace.path, "nmr-inputs", id);
			await mkdir(directory, { recursive: true });
			await this.filePath(projectId, directory, true);
			const structurePath = join(directory, `target-${hash(Buffer.from(canonical)).slice(0, 12)}.smi`);
			const bytes = Buffer.from(canonical + "\n", "utf8");
			await writeFile(structurePath, bytes);
			const compound = {
				...(row.compound || {}),
				name: name || row.compound?.name || row.title,
				smiles: canonical,
				formula: parsed.formula
			};
			const next = taskSchema.parse({
				...row,
				structurePath,
				structureSha256: hash(bytes),
				structureImagePath: checkedImage,
				structureImageSha256: imageHash,
				compound,
				...(structureChanged ? {
					simulationArtifact: undefined,
					simulationId: undefined,
					...(initialQueuedRecognition ? {} : { simulationJob: undefined }),
					...(row.journalData?.source === "simulation" ? { journalData: undefined } : {})
				} : {}),
				updatedAt: nowIso()
			});
			await this.requireTable().put(id, next);
			return { task: next, formula: parsed.formula };
		});
	}

	/** 桌面 Mnova 桥：工具层直接调用，执行逻辑在 mnova-runtime。 */
	mnova(projectId, tool, args, options = {}) {
		const progress = this.progressService();
		const taskId = options.taskId || (options.sessionId ? progress?.taskForSession(projectId, options.sessionId) : undefined);
		const spec = MNOVA_OPERATIONS[tool];
		let operation;
		const task = taskId ? this.requireTable().get(taskId) : undefined;
		if (tool === "mnova_prepare_structure_1d") {
			const requestedStructure = args?.structure_path ?? args?.structurePath;
			if (isNmrStructureImage(requestedStructure)) throw new Error(nmrStructureImageError(requestedStructure));
			if (task && isNmrStructureImage(task.structurePath)) throw new Error(nmrStructureImageError(task.structurePath));
		}
		if (task && spec) {
			operation = this.trackBegin({
				projectId,
				taskId,
				kind: spec.kind,
				title: spec.title,
				stages: stagePlan(spec.kind),
				attempt: task?.attempt
			});
		}
		const signal = combineSignals(options.signal, operation ? progress?.signalFor(projectId, operation.id) : undefined);
		return runMnova(this.ctx, projectId, tool, args, { ...options, signal }).then(
			(result) => {
				if (signal?.aborted) this.trackCancel(operation, signal.reason?.message || "用户已取消");
				else this.trackSucceed(operation);
				return result;
			},
			(error) => {
				if (signal?.aborted) this.trackCancel(operation, error?.message || "用户已取消");
				else this.trackFail(operation, error);
				throw error;
			}
		);
	}

	trackCancel(operation, reason) {
		if (!operation) return;
		try {
			this.progressService()?.cancel(operation.projectId, operation.id, reason);
		} catch { /* ignore */ }
	}

	// ── 模拟谱 ────────────────────────────────────────────────────────────
	simulationStructure(projectId, taskId, jobId) {
		const row = this.get(taskId, projectId);
		if (!row.simulationJob || row.simulationJob.id !== jobId || !["queued", "failed", "cancelled"].includes(row.simulationJob.status)) {
			throw new Error("模拟任务不存在或状态不允许读取");
		}
		return simulationStructure(this, { projectId, taskId, parameters: row.simulationJob.parameters }).then(({ result }) => result);
	}

	async startSimulation(projectId, taskId, parameters) {
		return this.serial(taskId, async () => {
			const row = this.get(taskId, projectId);
			if (row.kind !== "nmr" || !row.structurePath) throw new Error("请先提供分子结构");
			const needsRecognition = isNmrStructureImage(row.structurePath) && !row.compound?.smiles?.trim();
			if (["queued", "running"].includes(row.simulationJob?.status)) throw new Error("该条目的模拟任务正在运行");
			const old = row.simulationJob;
			const retried = old?.status === "failed" || old?.status === "cancelled";
			const history = retried
				? [...(old.history || []), { attempt: old.attempt || 1, error: old.error || (old.status === "cancelled" ? "已取消" : "任务失败"), retriedAt: nowIso() }]
				: old?.history;
			const job = {
				id: randomUUID(),
				status: "queued",
				attempt: retried ? (old.attempt || 1) + 1 : 1,
				parameters: simulationParameters(parameters),
				history
			};
			await this.requireTable().put(taskId, taskSchema.parse({
				...row,
				simulationJob: job,
				...(row.journalData?.source === "simulation" ? { journalData: undefined } : {}),
				updatedAt: nowIso()
			}));
			const recognitionPrompt = needsRecognition
				? `当前结构仍是图片（${row.structurePath}），请先使用 read_image 读取并识别其中的单一化学结构，再调用 lab_nmr_recognize_structure（projectId=${projectId}，taskId=${taskId}，smiles="..."）保存 SMILES；得到可解析的 structurePath 后再继续。图片模糊、截断或无法可靠识别时停止并如实报告，禁止猜测。`
				: "";
			return {
				job,
				prompt: `${recognitionPrompt}请执行核磁模拟任务。先调用 lab_nmr_simulation_structure（projectId=${projectId}，taskId=${taskId}，jobId=${job.id}），读取结构和可区分的原子环境。使用 nmr-analyze-simulate 技能，基于分子结构、化学位移规律、可核实的文献或用户明确提供的峰数据建立峰模型；尽可能覆盖所有符合设置的原子环境，对缺少精确数据的位点给出合理近似，并在 evidence 中说明是估计及其不确定性。不要调用旧自动预测器，不要将估计当作实测或伪造来源。每个可建模环境提供 environmentId、ppm、multiplicity（s/d/t/q/dd/quintet/sextet/septet）、jHz 和 evidence；dd 需额外提供 extraJHz，s 的 jHz 为 0。随后调用 lab_nmr_simulation_run，传入同一 projectId、taskId、jobId 和 peakModel（包含 provenance 与 peaks）。工具负责运行技能脚本生成合成 FID、在 Mnova 标峰并登记。若结构与现有实测谱相同，未经用户明确要求不得用实测峰冒充结构预测。结果标明模拟与峰模型依据；失败时如实报告。`
			};
		});
	}

	async updateSimulation(projectId, taskId, jobId, status, error, assignmentSummary, journalData) {
		return this.serial(taskId, async () => {
			const row = this.get(taskId, projectId);
			const job = row.simulationJob;
			if (!job || job.id !== jobId) throw new Error("模拟任务已过期");
			if (status === "cancelled" && job.status === "cancelled") return row;
			if (!["running", "failed", "cancelled", "completed"].includes(status)) throw new Error("无效模拟任务状态");
			if (!canTransitionSimulation(job.status, status)) throw new Error("模拟任务状态不允许此操作");
			const attempt = (job.attempt || 1) + (status === "running" && job.status === "failed" ? 1 : 0);
			const history = status === "running" && job.status === "failed"
				? [...(job.history || []), { attempt: job.attempt || 1, error: job.error || "任务失败", retriedAt: nowIso() }]
				: job.history;
			const next = taskSchema.parse({
				...row,
				simulationJob: {
					...job,
					status,
					attempt,
					history,
					error: status === "failed" && error ? String(error).slice(0, 1000) : undefined,
					...(assignmentSummary ? { assignmentSummary } : status === "running" || status === "cancelled" ? { assignmentSummary: undefined } : {})
				},
				...(journalData ? { journalData } : {}),
				updatedAt: nowIso()
			});
			await this.requireTable().put(taskId, next);
			return next;
		});
	}

	async simulationDispatchFailed(projectId, taskId, jobId, error) {
		return this.serial(taskId, async () => {
			const row = this.get(taskId, projectId);
			const job = row.simulationJob;
			if (!job || job.id !== jobId || job.status !== "queued") return row;
			const next = taskSchema.parse({
				...row,
				simulationJob: { ...job, status: "failed", error: String(error || "任务派发失败").slice(0, 1000) },
				updatedAt: nowIso()
			});
			await this.requireTable().put(taskId, next);
			return next;
		});
	}

	listNmrSimulations(projectId) {
		return listNmrSimulations(this, projectId);
	}

	async simulateNmr(input, options = {}) {
		options.onStage?.("structure");
		const result = await createNmrSimulation(this, input);
		if (!input.taskId) return result;
		options.signal?.throwIfAborted();
		const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(input.projectId);
		const directory = join(workspace.path, "nmr-simulations", result.id);
		const p = result.parameters;
		const model = {
			experiment: {
				title: "SIMULATED NMR - " + result.formula,
				nucleus: p.nucleus,
				solvent: p.solvent,
				obs_mhz: p.frequencyMHz,
				carrier_ppm: (result.spectrum.high + result.spectrum.low) / 2,
				spectral_width_hz: (result.spectrum.high - result.spectrum.low) * p.frequencyMHz,
				complex_points: 16384,
				scale: 10000,
				noise_std: 0,
				seed: 20261102,
				nt: p.scans,
				d1_s: 1
			},
			peaks: result.peaks.flatMap((peak) => peak.multiplicity === "dd"
				? peak.offsetsHz.map((offset, i) => ({ label: peak.label + "-" + (i + 1), ppm: peak.ppm + offset / p.frequencyMHz, area: peak.area / peak.offsetsHz.length, linewidth_hz: p.linewidthHz, multiplicity: "s", evidence: peak.evidence }))
				: [{ label: peak.label, ppm: peak.ppm, area: peak.area, linewidth_hz: p.linewidthHz, multiplicity: peak.multiplicity, j_hz: peak.jHz, evidence: peak.evidence }])
		};
		const modelPath = join(directory, "synthetic-fid-model.json");
		await writeFile(modelPath, JSON.stringify(model, null, 2));
		options.onStage?.("synthetic-fid");
		const fid = await runSyntheticNmrFid(this.ctx, modelPath, join(directory, "synthetic-fid"), { signal: options.signal });
		options.signal?.throwIfAborted();
		options.onStage?.("prepare");
		const prepared = await mnovaWithStartupRetry(this.ctx, input.projectId, "mnova_prepare_structure_1d", {
			input_path: fid.fidPath,
			structure_path: join(directory, "synthetic-structure.mol"),
			run_verification: false
		}, { signal: options.signal });
		if (!prepared?.artifacts?.mnova) throw new Error("Mnova 未生成模拟谱和结构文档");
		const plan = syntheticAssignmentPlan(result, prepared);
		const planPath = join(directory, "synthetic-assignment-plan.json");
		plan.source_analysis_path = prepared.artifacts.analysis_json;
		await writeFile(planPath, JSON.stringify(plan, null, 2));
		if (plan.unmatchedEnvironments.length) {
			throw new Error("Mnova 未能唯一对应全部模拟峰与氢位点；已保留合成 FID 和准备文件供检查，未登记标峰文件");
		}
		options.signal?.throwIfAborted();
		options.onStage?.("annotate");
		const output = await mnovaWithStartupRetry(this.ctx, input.projectId, "mnova_apply_assignments_1d", {
			prepared_mnova_path: prepared.artifacts.mnova,
			assignment_plan_path: planPath,
			run_verification: false
		}, { signal: options.signal });
		const labeled = plan.assignments;
		if (!output?.artifacts?.mnova
			|| output.applied_assignment_count !== plan.assignments.length
			|| !Array.isArray(output.display_labels?.spectrum)
			|| output.display_labels.spectrum.length !== new Set(labeled.map((a) => a.multiplet_uuid)).size
			|| output.display_labels.spectrum.some((label) => label.status === "not_drawn")) {
			throw new Error("Mnova 未完成模拟谱标峰，请检查标峰结果");
		}
		for (const assignment of labeled) {
			const atom = output.display_labels.molecule?.find((item) => item.atom_index === assignment.atom_index);
			const peak = output.display_labels.spectrum.find((item) => item.multiplet_uuid === assignment.multiplet_uuid);
			if (!atom?.label?.split(",").includes(assignment.label) || !peak?.label?.split(",").includes(assignment.label)) {
				throw new Error("Mnova 结构与模拟峰标签不一致，未登记文件");
			}
			const proton = assignment.h_index == null ? null : String.fromCharCode(96 + Number(assignment.h_index));
			const linked = output.assignments?.some((item) => item.atom?.index === assignment.atom_index
				&& (proton === null || item.atom?.h === proton)
				&& item.shift?.some((shift) => shift.idTypes?.some((id) => id.type === "Multiplet" && id.uuid === assignment.multiplet_uuid)));
			if (!linked) throw new Error("Mnova 未保存模拟峰与结构的交互归属，未登记文件");
		}
		if (plan.unresolved.length || plan.unmatchedEnvironments.length) {
			result.warnings.push(`${plan.unresolved.length} 个模拟峰及 ${plan.unmatchedEnvironments.length} 个位点未能唯一匹配，未强行标注。`);
		}
		result.assignmentSummary = {
			assigned: labeled.length,
			unresolved: plan.unresolved.length,
			unmatched: plan.unmatchedEnvironments.length + result.unresolved.length
		};
		result.syntheticFidArchive = join(directory, "synthetic-fid", "synthetic_1d_varian_fid.zip");
		options.onStage?.("register");
		options.signal?.throwIfAborted();
		const syntheticDocument = join(workspace.path, "nmr-simulations", result.id, "synthetic.mnova");
		await cp(output.artifacts.mnova, syntheticDocument, { force: true });
		options.signal?.throwIfAborted();
		result.mnovaArtifact = await this.registerSimulationMnova(input.projectId, input.taskId, result, syntheticDocument, {
			jobId: input.jobId,
			signal: options.signal
		});
		return result;
	}

	async runSimulation(projectId, taskId, jobId, peakModel) {
		if (!peakModel?.peaks?.length) throw new Error("请先根据结构构建带依据的峰模型，旧自动预测器已停用");
		const task = await this.updateSimulation(projectId, taskId, jobId, "running");
		const progress = this.progressService();
		const operation = this.trackBegin({
			projectId,
			taskId,
			kind: "simulation",
			title: `结构式模拟谱 · ${task.compound?.name || task.title || taskId}`,
			stages: stagePlan("simulation"),
			attempt: task.simulationJob?.attempt
		});
		const signal = operation ? progress?.signalFor(projectId, operation.id) : undefined;
		try {
			const result = await this.simulateNmr(
				{ projectId, taskId, jobId, parameters: task.simulationJob.parameters, peakModel },
				{ signal, onStage: (stageKey) => this.trackAdvance(operation, stageKey) }
			);
			if (signal?.aborted) throw signal.reason || new Error("模拟谱已取消");
			let journalData;
			// 期刊导出是旁路能力：峰表归一化失败不能把已完成的模拟谱判为失败。
			try {
				journalData = task.journalData && task.journalData.source !== "simulation"
					? undefined
					: journalDataFromSimulation(result);
			} catch {
				journalData = undefined;
			}
			await this.updateSimulation(projectId, taskId, jobId, "completed", undefined, result.assignmentSummary, journalData);
			this.trackSucceed(operation);
			return result;
		} catch (error) {
			if (signal?.aborted && !/取消|终止|中止/.test(String(error?.message || ""))) {
				error = signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason || error.message));
			}
			const cancelled = signal?.aborted || /取消|终止|中止/.test(String(error?.message || ""));
			if (cancelled) {
				await this.updateSimulation(projectId, taskId, jobId, "cancelled", error.message);
				this.trackCancel(operation, error.message);
			} else {
				await this.updateSimulation(projectId, taskId, jobId, "failed", error.message);
				this.trackFail(operation, error);
			}
			throw error;
		}
	}

	registerSimulationMnova(projectId, taskId, result, path) {
		return registerSimulationMnova(this, projectId, taskId, result, path);
	}

	// ── 完成与产物 ────────────────────────────────────────────────────────
	async complete(id, projectId, fields) {
		return this.serial(id, async () => {
			let row = this.get(id, projectId);
			if (fields.attempt !== row.attempt) throw new Error("过期的任务尝试");
			if (row.status === "completed") return row;
			if (row.status === "draft") throw new Error("请先启动核磁分析");
			if (row.status === "failed") throw new Error("失败任务须先重试");
			if (!fields.assessment && !row.assessment) throw new Error("核磁完成登记必须包含 assessment：verdict、confidence 和 summary");
			if (fields.compound || fields.nucleus || fields.deuteratedSolvent || fields.date || fields.assessment) {
				row = taskSchema.parse({
					...row,
					compound: fields.compound ? { ...(row.compound || {}), ...fields.compound, name: fields.compound.name || row.compound?.name || row.title } : row.compound,
					nucleus: fields.nucleus || row.nucleus,
					deuteratedSolvent: fields.deuteratedSolvent || row.deuteratedSolvent,
					date: fields.date || row.date,
					assessment: fields.assessment || row.assessment
				});
			}
			if (fields.journalData) {
				row = taskSchema.parse({
					...row,
					journalData: normalizeJournalData(fields.journalData, {
						nucleus: fields.nucleus || row.nucleus,
						solvent: fields.deuteratedSolvent || row.deuteratedSolvent,
						source: "measured"
					})
				});
			}
			let reportPath = fields.reportPath;
			if (reportPath && extname(reportPath).toLowerCase() === ".md") {
				const markdownPath = await this.archiveArtifactInput(row.projectId, row.id, reportPath, "report-source");
				const markdown = await readFile(markdownPath, "utf8");
				const generatedPath = join(dirname(markdownPath), `${basename(markdownPath, extname(markdownPath))}.docx`);
				const documents = this.ctx.get("ibmDocuments");
				if (!documents) throw new RemoteError("feature-unavailable", "Document export is stopped", { service: "ibmDocuments" });
				await writeFile(generatedPath, await documents.markdownToDocx(markdown, { title: row.title }));
				reportPath = generatedPath;
			}
			const slots = { spectrum: [fields.spectrumPath, [".mnova"]], report: [reportPath, [".docx"]] };
			const artifacts = {};
			for (const [slot, [raw, extensions]] of Object.entries(slots)) {
				if (!raw) throw new Error(`缺少 ${slot} 文件`);
				const path = await this.archiveArtifactInput(row.projectId, row.id, raw, slot);
				if (!extensions.includes(extname(path).toLowerCase())) throw new Error(`${slot} 文件格式不正确`);
				const info = await stat(path);
				if (info.size === 0 || info.size > 256 * 1024 * 1024) throw new Error("产物为空或超过 256 MB");
				const buffer = await readFile(path);
				if (slot === "report") {
					const JSZip = (await import("jszip")).default;
					const zip = await JSZip.loadAsync(buffer);
					if (!zip.file("word/document.xml")) throw new Error("报告不是有效 Word 文档");
				}
				artifacts[slot] = { path, fileName: basename(path), byteLength: buffer.length, sha256: hash(buffer) };
			}
			let dataset = this.ctx.labNmr.listDatasets().find((x) => x.id === id);
			if (dataset && dataset.projectId !== row.projectId) throw new Error("核磁记录课题不匹配");
			if (!dataset) {
				dataset = await this.ctx.labNmr.createDataset({
					id,
					projectId: row.projectId,
					name: row.title,
					fidPath: row.inputPath,
					structurePath: row.structurePath,
					compound: row.compound,
					nucleus: row.nucleus,
					deuteratedSolvent: row.deuteratedSolvent,
					date: row.date
				});
			}
			await this.ctx.labNmr.persist({ ...dataset, taskId: id, date: row.date, spectrumPath: artifacts.spectrum.path, reportPath: artifacts.report.path, assessment: row.assessment });
			const next = taskSchema.parse({ ...row, status: "completed", artifacts, error: undefined, updatedAt: nowIso() });
			await this.requireTable().put(id, next);
			return next;
		});
	}

	async archiveArtifactInput(projectId, taskId, raw, label) {
		try {
			return await this.filePath(projectId, raw);
		} catch (error) {
			if (!String(error?.message).includes("当前课题工作目录")) throw error;
			const imported = await this.importExternalPath(projectId, taskId, raw, `artifact-${label}`);
			return this.filePath(projectId, imported);
		}
	}

	async recomplete(id, projectId, fields) {
		let prior;
		await this.serial(id, async () => {
			const row = this.get(id, projectId);
			if (row.status !== "completed") throw new Error("仅已完成任务可重新登记；未完成任务请调用 complete");
			if (fields.attempt !== row.attempt) throw new Error("过期的任务尝试");
			prior = row;
			const archivedAt = nowIso();
			const revision = (row.artifactHistory?.length || 0) + 1;
			const workspace = await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
			const historyRoot = join(workspace.path, "characterization-history", id, `revision-${revision}`);
			await mkdir(historyRoot, { recursive: true });
			const historicArtifacts = {};
			for (const [slot, artifact] of Object.entries(row.artifacts || {})) {
				const source = await this.filePath(projectId, artifact.path);
				const target = join(historyRoot, `${slot}-${artifact.fileName}`);
				await cp(source, target, { force: false, errorOnExist: true });
				historicArtifacts[slot] = { ...artifact, path: target };
			}
			const history = [...(row.artifactHistory || []), { revision, archivedAt, artifacts: historicArtifacts, assessment: row.assessment }];
			const reopen = taskSchema.parse({ ...row, status: "running", artifactHistory: history, updatedAt: archivedAt });
			await this.requireTable().put(id, reopen);
		});
		try {
			return await this.complete(id, projectId, fields);
		} catch (error) {
			await this.serial(id, async () => this.requireTable().put(id, prior));
			throw error;
		}
	}

	async findSpectrumPreview(projectId, row) {
		const dirs = [];
		const resolvedFiles = [];
		for (const rawPath of [row.artifacts?.spectrum?.path || row.spectrumPath, row.artifacts?.report?.path || row.reportPath]) {
			if (!rawPath) continue;
			try {
				const resolved = await this.filePath(projectId, rawPath);
				resolvedFiles.push(resolved);
				const dir = dirname(resolved);
				if (!dirs.includes(dir)) dirs.push(dir);
			} catch { /* ignore */ }
		}
		const preferred = ["assigned.png", "spectrum.png", "assigned.svg", "spectrum.svg", "assigned.pdf", "spectrum.pdf", "prepared.pdf"];
		const mimeMap = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".pdf": "application/pdf" };
		const pickName = (entries) => {
			const lowerMap = new Map(entries.map((name) => [name.toLowerCase(), name]));
			const exact = preferred.find((name) => lowerMap.has(name));
			if (exact) return lowerMap.get(exact);
			return entries.find((name) => /\.(png|jpe?g|svg)$/i.test(name) && /assign|spectr|nmr|preview/i.test(name))
				|| entries.find((name) => /\.pdf$/i.test(name) && /assign|spectr|prepared/i.test(name));
		};
		const readPreview = async (dir, match) => {
			if (!match) return undefined;
			let full;
			try {
				full = await this.filePath(projectId, join(dir, match));
			} catch {
				return undefined;
			}
			const info = await stat(full).catch(() => null);
			if (!info?.isFile() || !info.size || info.size > 64 * 1024 * 1024) return undefined;
			const buffer = await readFile(full);
			return {
				buffer,
				fileName: match,
				byteLength: buffer.length,
				sha256: hash(buffer),
				mime: mimeMap[extname(match).toLowerCase()] || "application/octet-stream"
			};
		};
		for (const dir of dirs) {
			let entries;
			try { entries = await readdir(dir); } catch { continue; }
			const found = await readPreview(dir, pickName(entries));
			if (found) return found;
		}
		const taskId = String(row.id || "").toLowerCase();
		const taskRoots = [];
		if (taskId) {
			for (const file of resolvedFiles) {
				let current = dirname(file);
				for (let depth = 0; depth < 5; depth++) {
					if (basename(current).toLowerCase() === taskId) {
						if (!taskRoots.includes(current)) taskRoots.push(current);
						break;
					}
					const parent = dirname(current);
					if (parent === current) break;
					current = parent;
				}
			}
		}
		const fallbackMaps = new Map();
		const seen = new Set();
		const queue = taskRoots.map((dir) => ({ dir, depth: 0 }));
		while (queue.length) {
			const { dir, depth } = queue.shift();
			const key = process.platform === "win32" ? dir.toLowerCase() : dir;
			if (seen.has(key)) continue;
			seen.add(key);
			if (!dirs.includes(dir)) {
				try {
					const entries = await readdir(dir);
					fallbackMaps.set(dir, new Map(entries.map((name) => [name.toLowerCase(), name])));
				} catch { /* ignore */ }
			}
			if (depth >= 3) continue;
			let entries;
			try { entries = await readdir(dir, { withFileTypes: true }); } catch { continue; }
			for (const entry of entries) {
				if (entry.isDirectory() && !entry.name.startsWith(".")) queue.push({ dir: join(dir, entry.name), depth: depth + 1 });
			}
		}
		for (const name of preferred) {
			for (const [dir, lowerMap] of fallbackMaps) {
				const match = lowerMap.get(name);
				if (!match) continue;
				const found = await readPreview(dir, match);
				if (found) return found;
			}
		}
		for (const [dir, lowerMap] of fallbackMaps) {
			const found = await readPreview(dir, pickName([...lowerMap.values()]));
			if (found) return found;
		}
		throw new Error("未找到标峰谱图预览文件");
	}

	async artifactFile(id, projectId, slot) {
		let row = this.requireTable().get(id);
		if (!row) {
			const legacy = this.ctx.labNmr.listDatasets().find((entry) => entry.id === id);
			if (!legacy || legacy.projectId !== projectId) throw new Error("记录不存在或不属于当前课题");
			if (slot === "spectrum-preview") return await this.findSpectrumPreview(projectId, legacy);
			const raw = slot === "spectrum" ? legacy.spectrumPath : slot === "report" ? legacy.reportPath : undefined;
			if (!raw) throw new Error("文件尚未就绪");
			const path = await this.filePath(projectId, raw);
			const extensions = slot === "spectrum" ? [".mnova"] : [".docx"];
			if (!extensions.includes(extname(path).toLowerCase())) throw new Error("文件格式不正确");
			const info = await stat(path);
			if (!info.size || info.size > 256 * 1024 * 1024) throw new Error("产物为空或超过 256 MB");
			const buffer = await readFile(path);
			return { buffer, fileName: basename(path), byteLength: buffer.length, sha256: hash(buffer), mime: slot === "report" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/octet-stream" };
		}
		row = this.get(id, projectId);
		if (slot === "spectrum-preview") return await this.findSpectrumPreview(row.projectId, row);
		if (!["spectrum", "report"].includes(slot)) throw new Error("无效的产物类型");
		const artifact = row.artifacts[slot];
		if (!artifact) throw new Error("文件尚未就绪");
		const path = await this.filePath(row.projectId, artifact.path);
		if ((await stat(path)).size > 256 * 1024 * 1024) throw new Error("产物超过 256 MB");
		const buffer = await readFile(path);
		const sha256 = hash(buffer);
		if (sha256 !== artifact.sha256) throw new Error("产物已改变，请重新登记后打开");
		return { ...artifact, buffer, sha256, mime: slot === "report" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/octet-stream" };
	}

	// ── 删除 ──────────────────────────────────────────────────────────────
	async remove(id, projectId, requestedKind, deleteFiles = [], mode = "record") {
		return this.serial(id, async () => {
			if (!["record", "outputs", "all"].includes(mode)) throw new Error("无效的删除操作");
			if (!Array.isArray(deleteFiles) || deleteFiles.some((slot) => !["simulation", "spectrum", "report"].includes(slot))) throw new Error("无效的删除选项");
			const task = this.requireTable().get(id);
			if (task && task.projectId !== projectId) throw new Error("任务不存在或不属于当前课题");
			const kind = task?.kind || requestedKind || "nmr";
			if (kind !== "nmr") throw new Error("本服务只支持核磁条目");
			const linked = this.ctx.labNmr.listDatasets().find((row) => row.id === id);
			if (linked && linked.projectId !== projectId) throw new Error("核磁记录不属于当前课题");
			if (!task && !linked) throw new Error("登记条目不存在或不属于当前课题");
			if (mode === "outputs" && !deleteFiles.length) throw new Error("请至少选择一种产出文件");
			if (mode === "all") {
				deleteFiles = ["simulation", "spectrum", "report"].filter((slot) => slot === "simulation"
					? task?.simulationArtifact
					: task?.artifacts?.[slot] || (task?.artifactHistory || []).some((h) => h.artifacts?.[slot]));
			}
			if (task && (["queued", "running"].includes(task.status) || ["queued", "running"].includes(task.simulationJob?.status))) {
				throw new Error("任务正在运行，请等待结束或先停止分析");
			}

			const candidates = [];
			if (deleteFiles.includes("simulation") && task?.simulationArtifact) candidates.push({ slot: "simulation", artifact: task.simulationArtifact });
			for (const slot of ["spectrum", "report"]) {
				if (!deleteFiles.includes(slot)) continue;
				if (task?.artifacts?.[slot]) candidates.push({ slot, artifact: task.artifacts[slot] });
				for (const history of task?.artifactHistory || []) if (history.artifacts?.[slot]) candidates.push({ slot, artifact: history.artifacts[slot] });
			}
			for (const slot of deleteFiles) if (!candidates.some((candidate) => candidate.slot === slot)) throw new Error("所选文件没有可校验的登记记录：" + slot);
			const workspace = deleteFiles.length || mode === "all" ? await this.ctx.ibmCore.ensureProjectWorkspace(projectId) : null;
			const key = (path) => process.platform === "win32" ? path.toLowerCase() : path;
			const protectedPaths = new Set();
			const isShared = (path) => [...protectedPaths].some((ref) => {
				const target = key(path), sep = process.platform === "win32" ? "\\" : "/";
				return ref === target || ref.startsWith(target + sep) || target.startsWith(ref + sep);
			});
			const protect = async (path) => {
				if (!path) return;
				try { protectedPaths.add(key(await realpath(resolve(workspace.path, path)))); }
				catch (error) { if (error.code !== "ENOENT") throw error; }
			};
			if (workspace) {
				if (mode !== "all") for (const path of [task?.inputPath, task?.rawInputPath, task?.structurePath, linked?.fidPath, linked?.structurePath]) await protect(path);
				if (!deleteFiles.includes("simulation")) await protect(task?.simulationArtifact?.path);
				for (const slot of ["spectrum", "report"]) {
					if (deleteFiles.includes(slot)) continue;
					await protect(task?.artifacts?.[slot]?.path);
					await protect(linked?.[slot === "spectrum" ? "spectrumPath" : "reportPath"]);
					for (const history of task?.artifactHistory || []) await protect(history.artifacts?.[slot]?.path);
				}
				for (const other of this.list(projectId).filter((row) => row.id !== id)) {
					for (const path of [other.inputPath, other.rawInputPath, other.structurePath, other.simulationArtifact?.path, ...Object.values(other.artifacts || {}).map((a) => a.path), ...(other.artifactHistory || []).flatMap((h) => Object.values(h.artifacts || {}).map((a) => a.path))]) await protect(path);
				}
				for (const other of this.ctx.labNmr.listDatasets().filter((row) => row.projectId === projectId && row.id !== id)) {
					for (const path of [other.fidPath, other.structurePath, other.spectrumPath, other.reportPath]) await protect(path);
				}
			}
			const files = [], seen = new Set(), missing = [];
			for (const { slot, artifact } of candidates) {
				let path;
				try { path = await this.filePath(projectId, artifact.path); }
				catch (error) { if (error.code === "ENOENT") { missing.push({ slot, fileName: artifact.fileName }); continue; } throw error; }
				if (isShared(path)) throw new Error(`文件被输入或其他条目使用，不能删除：${artifact.fileName}`);
				if (hash(await readFile(path)) !== artifact.sha256) throw new Error(`文件内容已改变，不能删除：${artifact.fileName}`);
				if (!seen.has(key(path))) { seen.add(key(path)); files.push({ slot, path, fileName: artifact.fileName }); }
			}
			const dirs = [];
			if (mode === "all") {
				const root = await realpath(workspace.path);
				const inside = (path) => { const rel = relative(root, path); return !!rel && !rel.startsWith("..") && !isAbsolute(rel); };
				const collect = async (raw, slot) => {
					if (!raw) return;
					const absolute = resolve(root, raw);
					let info;
					try { info = await lstat(absolute); } catch (error) { if (error.code === "ENOENT") return; throw error; }
					if (info.isSymbolicLink()) throw new Error("原始文件包含符号链接，无法安全删除：" + basename(absolute));
					const path = await realpath(absolute);
					if (!inside(path)) throw new Error("删除路径必须位于当前课题内");
					if (isShared(path)) throw new Error("文件或目录被其他条目引用，不能删除：" + basename(path));
					if (info.isDirectory()) {
						for (const child of await readdir(path)) await collect(join(path, child), slot);
						dirs.push(path);
					} else if (info.isFile() && !seen.has(key(path))) {
						seen.add(key(path));
						files.push({ slot, path, fileName: basename(path) });
					}
				};
				for (const raw of [task?.inputPath, task?.rawInputPath, task?.structurePath, linked?.fidPath, linked?.structurePath]) await collect(raw, "input");
				if (!task) for (const raw of [linked?.spectrumPath, linked?.reportPath]) await collect(raw, "output");
				const simulationRoot = join(root, "nmr-simulations");
				let entries = [];
				try { entries = await readdir(simulationRoot); } catch (error) { if (error.code !== "ENOENT") throw error; }
				for (const entry of entries.filter((name) => /^synthetic-[a-f0-9-]{36}$/.test(name))) {
					const folder = join(simulationRoot, entry);
					let model;
					try {
						const modelPath = await this.filePath(projectId, join(folder, "synthetic-model.json"));
						model = JSON.parse(await readFile(modelPath, "utf8"));
					} catch (error) { if (error.code === "ENOENT") continue; throw error; }
					if (model.projectId === projectId && model.taskId === id && model.synthetic === true) await collect(folder, "simulation");
				}
			}
			const deleted = [];
			try {
				for (const file of files) { await unlink(file.path); deleted.push(file.fileName); }
				for (const dir of [...new Set(dirs)]) await rmdir(dir);
			} catch (error) {
				throw new Error(`删除文件失败，条目仍保留；已删除：${deleted.join("、") || "无"}。${error.message}`);
			}

			if (mode === "outputs") {
				if (task) {
					const artifacts = { ...task.artifacts };
					const history = (task.artifactHistory || []).map((item) => {
						const entries = { ...item.artifacts };
						for (const slot of deleteFiles) delete entries[slot];
						return { ...item, artifacts: entries };
					});
					for (const slot of deleteFiles) delete artifacts[slot];
					const next = taskSchema.parse({
						...task,
						artifacts,
						artifactHistory: history,
						...(deleteFiles.includes("simulation") ? { simulationArtifact: undefined, simulationId: undefined, simulationJob: undefined, ...(task.journalData?.source === "simulation" ? { journalData: undefined } : {}) } : {}),
						updatedAt: nowIso()
					});
					await this.requireTable().put(id, next);
				}
				if (linked) {
					await this.ctx.labNmr.persist({
						...linked,
						...(deleteFiles.includes("spectrum") ? { spectrumPath: undefined } : {}),
						...(deleteFiles.includes("report") ? { reportPath: undefined } : {})
					});
				}
				return { id, kind, entryPreserved: true, deletedFiles: files.map(({ slot, fileName }) => ({ slot, fileName })), missingFiles: missing };
			}

			if (task) await this.requireTable().delete(id);
			try {
				if (linked) await this.ctx.labNmr.removeDataset(id, projectId);
			} catch (error) {
				if (task) await this.requireTable().put(id, task);
				throw error;
			}
			return deleteFiles.length || mode === "all"
				? { id, kind, filesPreserved: files.length === 0, deletedFiles: files.map(({ slot, fileName }) => ({ slot, fileName })), missingFiles: missing }
				: { id, kind, filesPreserved: true };
		});
	}
}

export default LabNmrTasksService;
