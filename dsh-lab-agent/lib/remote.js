/**
 * dsh-lab-agent: lab 服务聚合 Remote（Cordis host service, ctx.labRemote）。
 *
 * 把 9 个 lab 服务的能力经 Typert Gateway 暴露给浏览器 client（ctx.remote.lab.*）。
 * 采用 TypertRemoteService + Remote 标记（JS 手写装饰器等价调用），host 端
 * api-gateway 的 source-mode discovery 自动生成描述符（无需生成器）。
 *
 * 参数约定：每个 Remote 方法只接收单个 `request` 对象参数（wire 与 host 的
 * source-mode 参数名推断一致，避免解构参数导致 signature-invalid）。
 * 返回值统一为 { ok, value } / { ok:false, error }（gateway 自动包装）。
 */



import { Remote, RemoteError, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { join } from "node:path";
import { cleanJson } from "../src/json-boundary.js";

import { buildPlanDraftFields } from "../src/synthesis/plan-draft.js";
import { featureSnapshot } from "../src/contracts/features.js";
import {ReagentCatalog} from '../src/reagents/catalog.js';
import {PluginSettingsBackend} from './plugin-settings.js';
import {SubpluginInstaller} from './subplugin-installer.js';
import {MotherUpdater} from './mother-updater.js';


import {labAgentRoot} from '../src/paths.js';
import {readFile,stat} from 'node:fs/promises';
import {dirname,extname,isAbsolute} from 'node:path';
import {spawn} from 'node:child_process';
import {openInMnova} from '../electron-next/mnova-open.mjs';

async function openDirectoryInHost(dirPath) {
	if (typeof dirPath !== "string" || !isAbsolute(dirPath) || /["\r\n\0]/.test(dirPath)) {
		throw new Error("条目文件夹路径无效");
	}
	const info = await stat(dirPath);
	if (!info.isDirectory()) throw new Error("条目文件夹不存在");
	const cmd = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
	await new Promise((resolve, reject) => {
		const child = spawn(cmd, [dirPath], { detached: true, stdio: "ignore", windowsHide: false });
		let settled = false;
		const done = (err) => { if (!settled) { settled = true; err ? reject(err) : resolve(); } };
		child.once("error", done);
		child.once("spawn", () => { child.unref(); done(); });
	});
	return { opened: true, application: "folder" };
}

/** 手写 Remote 装饰器应用（等价 @Remote("name") 编译产物）。 */
function markRemote(prototype, name) {
	const initializers = [];
	const context = {
		kind: "method",
		name,
		static: false,
		private: false,
		access: {
			has: (obj) => name in obj,
			get: (obj) => obj[name]
		},
		metadata: {},
		addInitializer(fn) {
			initializers.push(fn);
		}
	};
	Remote(name)(prototype, context);
	return initializers;
}

export class LabRemoteService extends TypertRemoteService {
	static inject = ["ibmCore"];
	initializers;

	constructor(ctx, config = {}) {
		super(ctx, "lab");
		this.config = config ?? {};
		// 运行 @Remote 装饰器注册的 initializer（以实例为 this）
		for (const init of REMOTE_INITIALIZERS) init.call(this);
		this.motherUpdater = new MotherUpdater(ctx, this.config.motherUpdate ?? {});
		void this.motherUpdater.markActive();
	}

	require(name) {
		const service = this.ctx.get(name);
		if (service === undefined) throw new RemoteError("feature-unavailable", `lab service '${name}' unavailable`, { service: name });
		return service;
	}

 knowledge(){
  // RAG 归 @ibm-lab/knowledge 子插件；缺席时如实报不可用，不静默退回旧实现。
  const plugin=this.ctx.get('labKnowledge');
  if(plugin===undefined)throw new RemoteError('feature-unavailable','知识库插件未安装或未启用',{service:'labKnowledge'});
  return plugin.forCore(this.require('ibmCore'));
 }
 async knowledge_chat_state(request){return cleanJson(await this.knowledge().chatState(request));}
 async knowledge_chat_bind(request){return cleanJson(await this.knowledge().bindChat(request));}
 async knowledge_state(request){return cleanJson(await this.knowledge().available(request.projectId));}
 async knowledge_search(request){return cleanJson(await this.knowledge().search(request));}
 async knowledge_prepare(request){return cleanJson(await this.knowledge().prepare(request));}
 async knowledge_sync(request){return this.knowledge().sync(request);}
 async knowledge_upload(request){return this.knowledge().upload(request);}
 async knowledge_attach(request){
  this.require('ibmCore').requireProject(request.projectId);
  const selected=await this.require('ibmScientificDesktop').requireBroker().call('chooseKnowledgeIndex',{},300000);
  if(selected.cancelled)return {cancelled:true};return this.knowledge().attach(selected.path);
 }
 async knowledge_open_source(request){
  const source=await this.knowledge().source(request),broker=this.require('ibmScientificDesktop').requireBroker();
  if(extname(source.path).toLowerCase()==='.pdf'&&request.action!=='reveal'){
   const {fileId}=await broker.call('stage',{base64:(await readFile(source.path)).toString('base64')});
   try{return await broker.call('preview',{fileId,page:request.page});}finally{await broker.call('discard',{fileId});}
  }
  return broker.call('revealKnowledgeSource',{path:source.path});
 }

 /** 插件实例：存在时三个方法全部委托，保证只有一套实现与一份缓存。 */
 reagentService(){
  const plugin=this.ctx.get('labReagents');
  return plugin!==undefined&&typeof plugin.search==='function'?plugin:undefined;
 }
 reagentCatalog(){
  const plugin=this.reagentService();
  if(plugin!==undefined)return plugin.catalog();
  return this.reagents??=new ReagentCatalog(this.config.reagentsRoot||join(labAgentRoot(),'reagents'));
 }
 async reagents_search(request){
  const plugin=this.reagentService();
  if(plugin!==undefined)return plugin.search(request);
  return cleanJson(await this.reagentCatalog().search(request));
 }
 async reagents_choose_source(request){
  const plugin=this.reagentService();
  if(plugin!==undefined)return cleanJson(await plugin.chooseSource(request));
  if(!['chemical','biological','cells'].includes(request?.id))throw Error('未知清单类型');
  const selected=await this.require('ibmScientificDesktop').requireBroker().call('chooseReagentSource',{},300000);
  if(selected.cancelled)return {cancelled:true};
  return this.reagentCatalog().setSource(request.id,selected.path);
 }
 async reagents_open_source(request){
  const plugin=this.reagentService();
  if(plugin!==undefined)return plugin.openSource(request);
  const source=await this.reagentCatalog().source(request?.id);
  return this.require('ibmScientificDesktop').requireBroker().call('openReagentSource',{path:source.path});
 }

	// ── labVersions（版本登记） ──────────────────────────────────────────────
	async versions_list() {
		return { rows: this.require("labVersions").snapshot() };
	}
	async versions_resolve(request) {
		return cleanJson({ version: this.require("labVersions").resolveNatureSkill(request.skillName) ?? null });
	}

	// ── labGoals（精读目标） ────────────────────────────────────────────────
	async goals_list() {
		return { goals: await this.require("labGoals").list() };
	}
	async goals_resolve(request) {
		return cleanJson({ goal: await this.require("labGoals").resolve(request.id, request.version) ?? null });
	}
	async goals_create(request) {
		return cleanJson({ goal: await this.require("labGoals").create(request.id, request.fields) });
	}
	async goals_update(request) {
		return cleanJson({ goal: await this.require("labGoals").update(request.id, request.fields) });
	}
	async goals_copy(request) {
		return cleanJson({ goal: await this.require("labGoals").copy(request.id, request.newId, request.name) });
	}
	async goals_delete(request) {
		await this.require("labGoals").deleteProfile(request.id);
		return cleanJson({ ok: true });
	}
	async goals_requirements(request) {
		const goal = await this.require("labGoals").resolve(request.id, request.version);
		if (goal === undefined) throw new Error(`goal '${request.id}' not found`);
		return cleanJson({ requirements: this.require("labGoals").toPaperCardRequirements(goal) });
	}

	// ── labTemplates（PPT 模板） ─────────────────────────────────────────────
	async templates_list() {
		return cleanJson({ templates: await this.require("labTemplates").list() });
	}
	async templates_resolve(request) {
		return cleanJson({ template: await this.require("labTemplates").resolve(request.id, request.version) ?? null });
	}
	async templates_preview(request) {
		return cleanJson({ preview: await this.require("labTemplates").preview(request.id, request.version) });
	}
	async templates_validate(request) {
		return cleanJson({ validation: await this.require("labTemplates").validate(request.id, request.version) });
	}
	async templates_import(request) {
		return cleanJson(await this.require("labTemplates").importPptxUpload(request.id, request));
	}
	async templates_confirm(request) {
		return cleanJson(await this.require("labTemplates").confirmMapping(request.id, request.version, request.mapping));
	}
	async templates_update_meta(request) {
		return cleanJson({ template: await this.require("labTemplates").updateMeta(request.id, request.fields) });
	}
	async templates_archive(request) {
		await this.require("labTemplates").deleteProfile(request.id);
		return cleanJson({ ok: true });
	}
	async templates_delete(request) {
		await this.require("labTemplates").deleteProfile(request.id);
		return cleanJson({ ok: true });
	}

	// ── labNoteTemplates（阅读笔记模板） ─────────────────────────────────────
	async note_templates_list(request) {
		// kind 缺省返回全部（兼容旧客户端）；kind="review" 只返回文献综述模板。
		// defaultId：全局唯一的默认模板（本次改版），前端据此打「默认」标记。
		const service = this.require("labNoteTemplates");
		return {
			templates: await service.list(request?.kind),
			defaultId: service.configuredDefaultId() ?? null
		};
	}
	/** 设置/清除全局唯一的默认模板（id=null/"" 表示清除）。 */
	async note_templates_set_default(request) {
		return { defaultId: await this.require("labNoteTemplates").setDefault(request?.id ?? null) };
	}
	async note_templates_resolve(request) {
		return cleanJson({ template: await this.require("labNoteTemplates").resolve(request.id, request.version) ?? null });
	}
	async note_templates_create(request) {
		return cleanJson({ template: await this.require("labNoteTemplates").create(request.id, request.fields) });
	}
	/** 「从 .md 导入」预览：解析 Markdown → 结构化字段（不落库）。 */
	async note_templates_parse_markdown(request) {
		return cleanJson({ parsed: this.require("labNoteTemplates").parseMarkdown(request.markdown, { fileName: request.fileName }) });
	}
	/** 「综述骨架参考 → 从文件提取」：转换文本 → 骨架草稿（不落库）。 */
	async note_templates_parse_skeleton(request) {
		return cleanJson({
			draft: this.require("labNoteTemplates").parseSkeleton(request.markdown, {
				fileName: request.fileName, docType: request.docType, range: request.range, maxLevel: request.maxLevel
			})
		});
	}
	/** 「综述骨架参考」的提取要求：面板展示 + 上传后交给科研助手的固定指令。 */
	async note_templates_skeleton_brief() {
		return cleanJson({ brief: this.require("labNoteTemplates").skeletonBrief() });
	}
	/** 「从 .md 导入」落库：解析并创建 v1 模板。 */
	async note_templates_import_markdown(request) {
		return cleanJson({ template: (await this.require("labNoteTemplates").importMarkdown(request.id, { name: request.name, markdown: request.markdown, fileName: request.fileName, meta: request.meta })).template });
	}
	async note_templates_update(request) {
		return cleanJson({ template: await this.require("labNoteTemplates").update(request.id, request.fields) });
	}
	async note_templates_copy(request) {
		return cleanJson({ template: await this.require("labNoteTemplates").copy(request.id, request.newId, request.name) });
	}
	async note_templates_delete(request) {
		await this.require("labNoteTemplates").deleteProfile(request.id);
		return cleanJson({ ok: true });
	}
	async note_templates_requirements(request) {
		const template = await this.require("labNoteTemplates").resolve(request.id, request.version);
		if (template === undefined) throw new Error(`note template '${request.id}' not found`);
		return cleanJson({ requirements: this.require("labNoteTemplates").toNoteRequirements(template) });
	}
	async note_templates_prompt(request) {
		return cleanJson(await this.require("labNoteTemplates").prompt(request.id, request.version));
	}
	async templates_guide(request) {
		const guide = await this.require("labTemplates").guide(request.id, request.version);
		return cleanJson({ guide: guide ?? "内置默认模板：使用 nature-paper2ppt 的默认版式与生成流程；按 封面 → 背景 → 研究缺口 → 设计与结果 → 总结 的顺序组织页面，并保持每页一个核心结论。" });
	}

	// ── 课题/文献任务（labLiteratureTasks 由子插件提供，缺失时回落 ibmCore） ──
	async projects_list() {
		return cleanJson({ projects: this.require("ibmCore").listProjects() });
	}
	async projects_create(request) {
		const tasks = request.fields.goalProfileId || request.fields.templateId ? this.require("labLiteratureTasks") : this.require("ibmCore");
		return cleanJson({
			project: await tasks.createProject(request.fields),
			presetId: tasks.researchPreset
		});
	}
	async projects_choose_file(request) {
		if (!['open', 'save'].includes(request.action)) throw new Error('未知的工程文件操作');
		return this.require('ibmScientificDesktop').requireBroker().call('project-file-dialog', { action: request.action, name: request.name }, 300000);
	}
	async projects_open_file(request) {
		return cleanJson({ project: await this.require('ibmCore').projectFiles.open(request.path) });
	}
	async projects_draft_read(request) {
		this.require('ibmCore').requireProject(request.projectId);
		return this.require('ibmCore').projectFiles.readDraft(request.projectId, request.kind);
	}
	async projects_draft_write(request) {
		if (request.kind === 'proposal') throw new RemoteError('feature-unavailable', '项目申报功能已取消，已有草稿可继续读取。');
		this.require('ibmCore').requireProject(request.projectId);
		return this.require('ibmCore').projectFiles.writeDraft(request.projectId, request.kind, request.text);
	}
	async projects_delete(request) {
		return cleanJson(await this.require("ibmCore").deleteProject(request.projectId));
	}
	async projects_get(request) {
		return cleanJson({ project: this.require("ibmCore").getProject(request.id) ?? null });
	}
	async projects_ensure_workspace(request) {
		const core = this.require('ibmCore');
		return cleanJson({ path: (await core.ensureProjectWorkspace(request.projectId)).path, project: core.getProject(request.projectId) });
	}
	async projects_bind_workspace(request) {
		return cleanJson({ binding: await this.require("ibmCore").bindProjectWorkspace(request) });
	}
	async projects_bind_session(request) {
		return cleanJson({ binding: await this.require("ibmCore").bindProjectSession(request) });
	}
	async projects_binding(request) {
		return cleanJson({ binding: this.require("ibmCore").getProjectSession(request.projectId) ?? null });
	}
	async projects_by_session(request) {
		return cleanJson({ bound: this.require("ibmCore").getProjectBySession(request.sessionId) ?? null });
	}
	async projects_by_workspace(request) {
		return cleanJson({ bound: this.require("ibmCore").getProjectByWorkspace(request.workspaceId) ?? null });
	}
	async projects_by_cwd(request) {
		return cleanJson({ bound: this.require("ibmCore").getProjectByCwd(request.path) ?? null });
	}
	async projects_memory(request) {
		const tasks = this.require("ibmCore");
		return cleanJson({
			memory: tasks.getProjectMemory(request.projectId, request.version) ?? null,
			history: tasks.listProjectMemoryVersions(request.projectId)
		});
	}
	async projects_memory_update(request) {
		return cleanJson({ memory: await this.require("ibmCore").updateProjectMemory(request.fields) });
	}
	async projects_workspace(request) {
		const projectId = request.projectId;
		const tasks = this.require("ibmCore");
		const capabilities = featureSnapshot(this.ctx);
		const chemistry = capabilities.design ? this.ctx.get("labChemistry") : undefined;
		const nmr = capabilities.analysis ? this.ctx.get("labNmr") : undefined;
		const synthesis = capabilities.design ? this.ctx.get("labSynthesis") : undefined;
		const targets = synthesis?.listTargets().filter((row) => row.projectId === projectId) ?? [];
		const targetIds = new Set(targets.map((row) => row.id));
		const project = tasks.getProject(projectId);
		if (project === undefined) throw new Error(`project '${projectId}' not found`);
		const memory = tasks.getProjectMemory(projectId) ?? {
			id: `${projectId}@0`, projectId, version: "0",
			markdown: `# ${project.name}\n\n## 核心课题\n请补充研究问题、核心假设和预期目标。`,
			changeNote: "等待首次提交", contentSha256: "", createdAt: project.createdAt
		};
		return cleanJson({
			revision: tasks.projectUpdates?.revision(projectId),
			capabilities,
			project,
			presetId: tasks.researchPreset,
			memory,
			memoryHistory: tasks.listProjectMemoryVersions(projectId),
			...(request.coreOnly ? {} : { literature: this.ctx.get("labLiteratureRemote")?.workspaceSnapshot?.(projectId) ?? {} }),
			planning: {
				plans: chemistry?.listExperimentPlans().filter((row) => row.projectId === projectId) ?? [],
				targets,
				routes: synthesis?.listRoutes().filter((row) => row.projectId === projectId || targetIds.has(row.targetId)) ?? []
			},
			characterization: {
				nmr: nmr?.listDatasets().filter((row) => row.projectId === projectId) ?? []
			}
		});
	}
	async projects_watch(request) {
		const core = this.require('ibmCore');
		core.requireProject(request.projectId);
		return core.projectUpdates.watch(request.projectId, request.revision, request.waitMs);
	}
	async capabilities() { return featureSnapshot(this.ctx); }
	async desktop_status() { return this.ctx.get("ibmScientificDesktop")?.status() ?? { available: false }; }
	async runtime_environment() { return cleanJson(await this.require("ibmRuntime").environment()); }
	async desktop_browser(request) { return await this.require("ibmScientificDesktop").browserAction(request); }
	async desktop_pet(request) { return await this.require("ibmScientificDesktop").requireBroker().call("pet-settings",request); }
	async desktop_artifact(request) { return await this.require("ibmScientificDesktop").artifactAction(request); }
	// ── labChemistry（化学性质/实验计划） ───────────────────────────────────
	async chem_entities(request) {
		return cleanJson({ entities: request.id === undefined ? this.require("labChemistry").listEntities() : this.require("labChemistry").getEntity(request.id) ?? null });
	}
	async chem_entity_create(request) {
		return cleanJson({ entity: await this.require("labChemistry").createEntity(request.fields) });
	}
	async chem_properties(request) {
		return cleanJson({ properties: this.require("labChemistry").queryProperty(request.entityId, request.property) });
	}
	async chem_formula(request) {
		return cleanJson({ result: this.require("labChemistry").computeFromFormula(request.formula) });
	}
	async chem_metrics(request) {
		return cleanJson({ metrics: this.require("labChemistry").computePolymerMetrics(request.input) });
	}
	async chem_plans(request) {
		return cleanJson({ plans: request.id === undefined ? this.require("labChemistry").listExperimentPlans() : this.require("labChemistry").getExperimentPlan(request.id) ?? null });
	}
	async chem_plan_create(request) {
		return cleanJson({ plan: await this.require("labChemistry").createExperimentPlan(request.fields) });
	}
	async chem_plan_validate(request) {
		return cleanJson({ validation: this.require("labChemistry").validatePlan(request.id) });
	}
	async chem_plan_status(request) {
		return cleanJson({ plan: await this.require("labChemistry").updatePlanStatus(request.id, request.status) });
	}

	// ── labNmr（NMR 工作流）：任务归属插件优先，数据/旧记录回落母包壳 ──────
	/** 按行归属选服务：核磁/绘图插件持有该任务就用插件，否则用母包兼容壳。 */
	taskService(taskId){
		for(const name of ['labNmrTasks','labPlotTasks']){
			const plugin=this.ctx.get(name);
			if(plugin!==undefined&&typeof plugin.has==='function'&&plugin.has(taskId))return plugin;
		}
		return this.require('labCharacterization');
	}
	nmrTaskService(taskId){return this.taskService(taskId);}
	nmrPlugin(){const plugin=this.ctx.get('labNmrTasks');return plugin!==undefined&&typeof plugin.saveNmrDraft==='function'?plugin:undefined;}
	plotPlugin(){const plugin=this.ctx.get('labPlotTasks');return plugin!==undefined&&typeof plugin.create==='function'?plugin:undefined;}
 async characterization_nmr_simulation_start(request){return cleanJson(await this.nmrTaskService(request.taskId).startSimulation(request.projectId,request.taskId,request.parameters));}
 async characterization_nmr_simulation_dispatch_failed(request){return cleanJson(await this.nmrTaskService(request.taskId).simulationDispatchFailed(request.projectId,request.taskId,request.jobId,request.error));}
 async characterization_nmr_simulations(request){const plugin=this.nmrPlugin();return cleanJson(await (plugin??this.require('labCharacterization')).listNmrSimulations(request.projectId));}
 async characterization_nmr_save(request){
  // 新草稿一律写插件域；母包壳只服务历史行。
  const plugin=this.nmrPlugin();
  return cleanJson(await (plugin??this.require('labCharacterization')).saveNmrDraft(request));
 }
 async characterization_nmr_start(request){return cleanJson(await this.nmrTaskService(request.taskId).startNmr(request.taskId,request.projectId));}
 async characterization_bind_session(request){return cleanJson({task:await this.nmrTaskService(request.taskId).bindSession(request.taskId,request.projectId,request.attempt,request.sessionId)});}
 async characterization_nmr_cancel(request){return cleanJson({task:await this.nmrTaskService(request.taskId).cancelNmr(request.taskId,request.projectId,request.attempt)});}
 async characterization_nmr_structure(request){return cleanJson(await this.nmrTaskService(request.taskId).nmrStructureSource(request.taskId,request.projectId));}
 async characterization_nmr_open(request){
  const path=await this.nmrTaskService(request.taskId).nmrOpenPath(request.taskId,request.projectId,request.slot);
  return cleanJson(await openInMnova(path));
 }
 async characterization_nmr_open_folder(request){
  const path=await this.nmrTaskService(request.taskId).nmrFolderPath(request.taskId,request.projectId);
  return cleanJson(await openDirectoryInHost(path));
 }
 async characterization_list(request) {
  const mother=this.require('labCharacterization').list(request.projectId);
  const plugins=[this.nmrPlugin(),this.plotPlugin()].filter(Boolean);
  if(!plugins.length)return cleanJson({tasks:mother});
  const known=new Set(mother.map(row=>row.id));
  const extra=plugins.flatMap(plugin=>plugin.list(request.projectId)).filter(row=>!known.has(row.id));
  return cleanJson({tasks:[...extra,...mother]});
 }
 pluginsService(){this.pluginSettings ??= new PluginSettingsBackend();return this.pluginSettings;}
 subpluginsService(){this.subpluginInstaller ??= new SubpluginInstaller(this.ctx);return this.subpluginInstaller;}
 async plugins_list(){return cleanJson(await this.pluginsService().list());}
 async plugins_set_enabled(request){return cleanJson(await this.pluginsService().setEnabled(request));}
 async plugins_set_order(request){return cleanJson(await this.pluginsService().setOrder(request));}
 async plugins_catalog(){return cleanJson(await this.subpluginsService().catalog());}
 async plugins_install(request){return cleanJson(await this.subpluginsService().install(request));}
 async plugins_install_status(request){return cleanJson(await this.subpluginsService().status(request));}
 motherUpdaterService(){this.motherUpdater ??= new MotherUpdater(this.ctx, this.config.motherUpdate ?? {});return this.motherUpdater;}
 async mother_update_check(){return cleanJson(await this.motherUpdaterService().check());}
 async mother_update_apply(request){return cleanJson(await this.motherUpdaterService().apply(request));}
 async mother_update_status(){return cleanJson(await this.motherUpdaterService().status());}
 async characterization_submit(request) {
  if(request.kind==='plot'){
   const plot=this.plotPlugin();
   if(plot!==undefined)return cleanJson(await plot.create({...request,id:request.taskId||request.id}));
  }
  const service=this.taskService(request.taskId);
  if(service!==this.require('labCharacterization'))return cleanJson(await service.submit({id:request.taskId,projectId:request.projectId}));
  return cleanJson(await service.submit(request));
 }
 async characterization_retry(request) {return cleanJson(await this.nmrTaskService(request.taskId).retry(request.taskId,request.projectId));}
 async characterization_remove(request) {
  if(request.kind==='plot'){
   const legacy=this.ctx.get('labCharacterization');
   if(legacy?.table?.get(request.taskId)?.kind==='plot')return cleanJson({removed:await legacy.remove(request.taskId,request.projectId,'plot',request.deleteFiles,request.mode)});
   const plot=this.ctx.get('labPlotRecords');
   if(plot&&await plot.get(request.taskId))return cleanJson({removed:await plot.remove(request.taskId,request.projectId)});
   throw Error('绘图条目不存在或已删除');
  }
  return cleanJson({removed:await this.nmrTaskService(request.taskId).remove(request.taskId,request.projectId,request.kind,request.deleteFiles,request.mode)});
 }
 async characterization_dispatch_failed(request) {
  const service=this.nmrTaskService(request.taskId);
  const task=service===this.require('labCharacterization')
   ? await service.update(request.taskId,request.projectId,{attempt:request.attempt,status:"failed",error:request.error})
   : await service.update(request.taskId,request.projectId,request.attempt,"failed",request.error);
  return cleanJson({task});
 }

	async nmr_list() {
		return { datasets: this.require("labNmr").listDatasets() };
	}
	async nmr_get(request) {
		return cleanJson({ dataset: this.require("labNmr").getDataset(request.id) });
	}
	async nmr_create(request) {
		return cleanJson({ dataset: await this.require("labNmr").createDataset(request.fields) });
	}
	async nmr_integrals(request) {
		return cleanJson({ dataset: await this.require("labNmr").setDraftIntegrals(request.id, request.integrals) });
	}
	async nmr_approve(request) {
		return { dataset: await this.require("labNmr").approveIntegrals(request.id, { note: request.note }) };
	}
	async nmr_written_back(request) {
		return { dataset: await this.require("labNmr").markWrittenBack(request.id, { note: request.note }) };
	}
	async nmr_verify(request) {
		return { dataset: await this.require("labNmr").visualVerify(request.id, { note: request.note }) };
	}
	async nmr_reopen(request) {
		return { dataset: await this.require("labNmr").reopenReview(request.id, { note: request.note }) };
	}
	async nmr_calculate(request) {
		return cleanJson({ result: await this.require("labNmr").calculate(request.id, request.kind, request.params) });
	}

	// ── labSynthesis（合成路线 + CAS 边界） ─────────────────────────────────
	async synth_targets(request) {
		return cleanJson({ targets: request.id === undefined ? this.require("labSynthesis").listTargets() : this.require("labSynthesis").getTarget(request.id) ?? null });
	}
	async synth_target_create(request) {
		return cleanJson({ target: await this.require("labSynthesis").createTarget(request.fields) });
	}
	async synth_routes(request) {
		return cleanJson({ routes: request.id === undefined ? this.require("labSynthesis").listRoutes() : this.require("labSynthesis").getRoute(request.id) ?? null });
	}
	async synth_route_create(request) {
		return cleanJson({ route: await this.require("labSynthesis").createRoute(request.fields) });
	}
	async synth_route_delete(request) {
		return cleanJson({ result: await this.require("labSynthesis").deleteRoute(request.id) });
	}
	async synth_route_step(request) {
		return cleanJson({ route: await this.require("labSynthesis").addRouteStep(request.id, request.step) });
	}
	async synth_route_status(request) {
		return cleanJson({ route: await this.require("labSynthesis").updateRouteStatus(request.id, request.status) });
	}
	async synth_evidence(request) {
		return { evidence: await this.require("labSynthesis").collectEvidence(request.id, { query: request.query, want: request.want, deps: request.deps }) };
	}
	async cas_policy() {
		return { policy: this.require("labSynthesis").casPolicy() };
	}
	async cas_prepare_query(request) {
		return cleanJson({ query: this.require("labSynthesis").casPrepareQuery(request) });
	}
	async cas_login_entry() {
		return { entry: this.require("labSynthesis").casLoginEntry() };
	}

	// ── labSynthesis 0.3.0 合成路线工作台（SYN-004 / FR / ANA / PLAN） ────

	/** 路线工作台数据：hydrate 后的 route + 其全部字段级 Evidence。 */
	async synth_route_detail(request) {
		const synthesis = this.require("labSynthesis");
		const route = synthesis.getRoute(request.id);
		return cleanJson({ route, evidence: synthesis.listRouteEvidence(request.id), capability: synthesis.extractionCapability() });
	}

	/** FR-04 / §6.4：复制为带 parentRouteId 的新 draft 版本（含证据复制）。 */
	async synth_route_revision(request) {
		return cleanJson({ route: await this.require("labSynthesis").createRouteRevision(request.id, { name: request.name, changeNotes: request.changeNotes, origin: request.origin }) });
	}

	// ── labExperimentPlanTemplates（实验计划模板） ─────────────────────────
	async experiment_plan_templates_list() { return cleanJson({ templates: await this.require("labExperimentPlanTemplates").list() }); }
	async experiment_plan_templates_resolve(request) { return cleanJson({ template: await this.require("labExperimentPlanTemplates").resolve(request.id, request.version) ?? null }); }
	async experiment_plan_templates_create(request) { return cleanJson({ template: await this.require("labExperimentPlanTemplates").create(request.id, request.fields) }); }
	async experiment_plan_templates_update(request) { return cleanJson({ template: await this.require("labExperimentPlanTemplates").update(request.id, request.fields) }); }
	async experiment_plan_templates_copy(request) { return cleanJson({ template: await this.require("labExperimentPlanTemplates").copy(request.id, request.newId, request.name) }); }
	async experiment_plan_templates_archive(request) { return cleanJson({ archived: await this.require("labExperimentPlanTemplates").archive(request.id) }); }
	async experiment_plan_templates_delete(request) { return cleanJson({ deleted: await this.require("labExperimentPlanTemplates").remove(request.id) }); }

	// ── labPlotRecords（绘图登记，0.4.0） ────────────────────────────────────
	async plot_origin_connection(request){return cleanJson(await this.require('labPlotRecords').plotConnection(request));}
	async plot_layout_create(request){return cleanJson(await this.require('labPlotRecords').plotLayoutCreate(request));}
	async plot_layout_save(request){return cleanJson(await this.require('labPlotRecords').plotLayoutSave(request));}
	async plot_layout_restore(request){return cleanJson(await this.require('labPlotRecords').plotLayoutRestore(request));}
	async plot_image_save(request){return cleanJson(await this.require('labPlotRecords').plotImageSave(request));}
	async plot_workspace_open(request){
		const plots=this.require('labPlotRecords');
		if(request.application!=='folder')return cleanJson(await plots.plotOpen(request));
		const {projectId,id}=request;
		let directory=await plots.plotFolderPath(projectId,id);
		if(!directory){
			const legacy=this.require('labCharacterization');
			const row=await plots.get(id)??legacy.get(id,projectId);
			const path=row.artifacts?.origin?.path||row.artifactPath;
			if(row.projectId!==projectId||!path||!['.opj','.opju'].includes(extname(path).toLowerCase()))throw Error('没有可打开的绘图归档目录');
			directory=dirname(await legacy.filePath(projectId,path));
		}
		return cleanJson(await openDirectoryInHost(directory));
	}
	async plot_studio(request){return this.require("labPlotStudio").execute(request);}
	async plot_workspace_upload(request){return cleanJson(await this.require('labPlotRecords').plotUpload(request));}
	async plot_workspace_select(request){return cleanJson(await this.require('labPlotRecords').plotSelect(request));}
	async plot_workspace_recommend(request){return cleanJson(await this.require('labPlotRecords').plotRecommend(request));}
	async plot_workspace_compose(request){return cleanJson(await this.require('labPlotRecords').plotCompose(request));}
	async plot_workspace_refine(request){return cleanJson(await this.require('labPlotRecords').plotRefine(request));}
	async plot_workspace_edit(request){return cleanJson(await this.require('labPlotRecords').plotEdit(request));}
	async plot_workspace_render(request){return cleanJson(await this.require('labPlotRecords').plotRender(request));}
	async plot_workspace_preview(request){return cleanJson(await this.require('labPlotRecords').plotPreview(request));}
	async plot_workspace_auto_layout(request){return cleanJson(await this.require('labPlotRecords').plotAutoLayout(request));}
	async plot_workspace_discard(request){return cleanJson(await this.require('labPlotRecords').plotDiscard(request));}
	async plot_workspace_restore(request){return cleanJson(await this.require('labPlotRecords').plotRestore(request));}
	async plot_records_list(request) { return cleanJson({ records: await this.require("labPlotRecords").list(request.projectId) }); }
	async plot_records_bind_session(request) { return cleanJson({record:await this.require('labPlotRecords').bindConversation(request)}); }
	async plot_records_create(request) { return cleanJson({ record: await this.require("labPlotRecords").create(request) }); }
	async plot_records_update(request) {
  const service=this.require('labPlotRecords'),row=await service.get(request.id);
  if(row?.workflow&&Object.keys(request.patch||{}).some(key=>!['topic','date','notes'].includes(key)))throw Error('绘图配置请通过画布编辑后保存');
  return cleanJson({record:await service.update(request.id,request.patch)});
 }
	async plot_records_remove(request) {
		const plot = this.require("labPlotRecords");
		const existing = await plot.get(request.id);
		const projectId = request.projectId ?? existing?.projectId;
		const legacy = this.ctx.get("labCharacterization");
		if (legacy?.table?.get(request.id)?.kind === "plot") {
			return cleanJson({ removed: await legacy.remove(request.id, projectId, "plot") });
		}
		return cleanJson({ removed: await plot.remove(request.id, request.projectId) });
	}
	async plot_origin_diagnostics(request) { return cleanJson(await this.require("labPlotRecords").plotOriginDiagnostics(request)); }
	async plot_origin_install_bridge(request) { return cleanJson(await this.require("labPlotRecords").plotInstallOriginBridge(request)); }
	async plot_workspace_progress(request) { return cleanJson(await this.require("labPlotRecords").plotProgress(request)); }

	/**
	 * rc.4 review（§5.2）：路线锁定已从通用 Remote/Agent 网关移出——不再提供
	 * synth_route_lock 方法。浏览器 UI 的「锁定版本」走专用 loopback
	 * user-action 端点（POST /api/lab-user-action/lock-route，同源校验 +
	 * 显式 POST + 内部调 labSynthesis.lockRoute(by:"user")）；Agent 工具注册表
	 * 从不暴露锁定。服务端 lockRoute 要求显式 actor，by 缺省/伪造一律拒绝。
	 */

	/** FR-12：更新步骤（仅 draft 版本可编辑；按 stepId 或步骤序号定位）。 */
	async synth_route_update_step(request) {
		return cleanJson({ route: await this.require("labSynthesis").updateRouteStep(request.id, request.stepKey, request.patch) });
	}

	/** 0.3.2：对步骤缺 SMILES 的化合物按名称 PubChem 解析并回写（仅 draft）。 */
	async synth_step_resolve_smiles(request) {
		return cleanJson({ result: await this.require("labSynthesis").resolveStepStructures(request.routeId, request.stepId) });
	}

	/** 0.4.0：Ketcher 人工补绘/修正或双源核验登记 SMILES 回写；verification 可选
	 *  （双源一致/单源登记时传入），casNumber/inchiKey 一并持久化（WP3）。 */
	async synth_step_set_structure(request) {
		return cleanJson({ route: await this.require("labSynthesis").setStepStructure(request.routeId, request.stepId, request.name, request.smiles, request.verification, { casNumber: request.casNumber, inchiKey: request.inchiKey }) });
	}
	/** 0.4.0：名称/CAS 双源结构确认；冲突只返回候选，不写入。 */
	async synth_compound_resolve_first(request) {
		return cleanJson({ result: await this.require("labSynthesis").resolveCompoundFirst(request.identifier) });
	}
	async synth_compound_resolve_dual(request) {
		return cleanJson({ result: await this.require("labSynthesis").resolveCompoundDual(request.identifier) });
	}

	/** 0.4.0：某步骤全部缺 SMILES 化合物的双源核验（只查不写，四态候选）。 */
	async synth_step_resolve_dual(request) {
		return cleanJson({ result: await this.require("labSynthesis").resolveStepCompoundsDual(request.routeId, request.stepId) });
	}

	/** Step 人工确认/驳回（写入 step.review）。 */
	async synth_step_review(request) {
		const status = request.status;
		if (!["pending", "confirmed", "edited", "rejected"].includes(status)) throw new Error(`invalid step review status '${status}'`);
		return cleanJson({ route: await this.require("labSynthesis").updateRouteStep(request.id, request.stepKey, { review: { status, reviewedAt: new Date().toISOString() } }) });
	}

	/** FR-20/24：步骤/路线 Evidence 列表。 */
	async synth_evidence_list(request) {
		const synthesis = this.require("labSynthesis");
		const evidence = request.stepId === undefined
			? synthesis.listRouteEvidence(request.routeId)
			: synthesis.listStepEvidence(request.routeId, request.stepId);
		return cleanJson({ evidence });
	}

	/** FR-20：登记字段级证据。 */
	async synth_evidence_add(request) {
		return cleanJson({ evidence: await this.require("labSynthesis").addStepEvidence(request.fields) });
	}

	/** FR-24：Evidence 审核（0.4.0：status=corrected 时需带 correction 人工修正值）。 */
	async synth_evidence_review(request) {
		return cleanJson({ evidence: await this.require("labSynthesis").reviewEvidence(request.id, request.status, { correction: request.correction }) });
	}

	/** 0.4.0 WP4：人工完成一轮事实核验后提交审核批次。 */
	async synth_review_batch_create(request) {
		return cleanJson({ batch: await this.require("labSynthesis").createReviewBatch(request.fields ?? request) });
	}

	/** 0.4.0 WP4：读取单个审核批次（或列出某路线全部批次）。 */
	async synth_review_batch_get(request) {
		if (request.id !== undefined) return cleanJson({ batch: await this.require("labSynthesis").getReviewBatch(request.id) });
		return cleanJson({ batches: await this.require("labSynthesis").listReviewBatches(request.routeId) });
	}

	/** 0.4.0 WP4：完成/关闭审核批次。 */
	async synth_review_batch_complete(request) {
		return cleanJson({ batch: await this.require("labSynthesis").completeReviewBatch(request.id, { by: request.by ?? "user" }) });
	}

	/** 0.4.0 WP4：Agent 只处理批次内不确定项，不得覆盖人工确认/修正项；回写进入下一轮。 */
	async synth_review_uncertain_apply(request) {
		return cleanJson(await this.require("labSynthesis").applyUncertainBatch(request.id, { by: request.by ?? "agent", updates: request.updates }));
	}

	/** ANA-001：Step 可行性（规则层）。 */
	async synth_step_assess(request) {
		return cleanJson({ result: this.require("labSynthesis").assessStep(request.routeId, request.stepId) });
	}

	/** ANA-002：Route 可行性/瓶颈。 */
	async synth_route_assess(request) {
		return cleanJson({ assessment: this.require("labSynthesis").assessRoute(request.routeId) });
	}

	/** FR-30/§10：Step 其他方法检索（0.3.0 未配置 Provider → 明确空状态）。 */
	async synth_step_alternatives(request) {
		return cleanJson({ result: this.require("labSynthesis").searchStepAlternatives(request) });
	}

	/** EXT-001：多模态提取能力声明 + Job 列表/状态机（Provider 未配置）。 */
	async synth_extraction_capability() {
		return cleanJson({ capability: this.require("labSynthesis").extractionCapability() });
	}
	async synth_extraction_jobs(request) {
		return cleanJson({ jobs: this.require("labSynthesis").listExtractionJobs(request.projectId) });
	}
	async synth_extraction_job_create(request) {
		return cleanJson({ job: await this.require("labSynthesis").createExtractionJob(request) });
	}
	async synth_extraction_job_update(request) {
		return cleanJson({ job: await this.require("labSynthesis").updateExtractionJob(request.id, request.status, request.patch) });
	}

	/**
	 * PLAN-001 / §7.2：Route → ExperimentPlan 桥接。
	 * 由 labSynthesis 提供已确认路线数据与证据，labChemistry 创建 draft 计划
	 * （requiresReview=true）；UI 不自行拼装 Plan。
	 */
	async synth_plan_from_route(request) {
		const synthesis = this.require("labSynthesis");
		const chemistry = this.require("labChemistry");
		const route = synthesis.getRoute(request.routeId);
		const target = synthesis.getTarget(route.targetId) ?? null;
		const evidence = synthesis.listRouteEvidence(request.routeId);
		const fields = buildPlanDraftFields(route, target, {
			evidence,
			scale: request.scale,
			extraSafety: request.extraSafety
		});
		let planId = `plan-${route.id}`;
		let probe = 1;
		while (chemistry.getExperimentPlan(planId) !== undefined && probe < 1000) {
			probe += 1;
			planId = `plan-${route.id}-${probe}`;
		}
		// 0.4.0：生成时快照当前激活的实验计划模板（版本不可变），供产物复现追溯。
		let templateSnapshot;
		try {
			const template = await this.require("labExperimentPlanTemplates").resolve("experiment-plan-default");
			if (template) {
				templateSnapshot = { id: template.id, version: template.version, name: template.name, sections: template.sections };
			}
		} catch {
			templateSnapshot = undefined; // 模板服务不可用不阻断计划生成
		}
		const plan = await chemistry.createExperimentPlan({ id: planId, routeId: route.id, ...fields, ...(templateSnapshot ? { templateSnapshot } : {}) });
		return cleanJson({ plan });
	}

	// ── labConvert（markitdown 文档转换） ─────────────────────────────────
	async convert_upload(request) {
		return { result: await this.require("labConvert").convertUpload(request) };
	}
	/**
	 * 当前课题会话上传普通科研文件。浏览器只提交 projectId/文件内容；保存目录
	 * 必须在 host 端由已登记课题的 workspacePath 构造，防止客户端指定任意路径。
	 */
	async project_file_upload(request) {
		const tasks = this.require("ibmCore");
		if (!tasks.getProject(request.projectId)) throw new Error(`project '${request.projectId}' not found`);
		const workspace = await tasks.ensureProjectWorkspace(request.projectId);
		const file = await this.require("labConvert").ingestUpload({
			name: request.name,
			base64: request.base64,
			uploadDir: join(workspace.path, "uploads"),
			outputDir: join(workspace.path, "converted")
		});
		return cleanJson({ file });
	}
	async convert_available() {
		return { available: await this.require("labConvert").markitdownAvailable() };
	}
	async convert_runs() {
		return { runs: this.require("labConvert").listRuns() };
	}

	// ── labPython（环境） ───────────────────────────────────────────────────
	async python_preflight() {
		return { preflight: await this.require("labPython").preflight() };
	}

}

/** @Remote 装饰器 initializers（类声明后填充，构造函数里执行）。 */

const REMOTE_INITIALIZERS = [
	...['knowledge_chat_state','knowledge_chat_bind'].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...['knowledge_state','knowledge_search','knowledge_prepare','knowledge_sync','knowledge_upload','knowledge_attach','knowledge_open_source'].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...['reagents_search','reagents_choose_source','reagents_open_source'].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...markRemote(LabRemoteService.prototype, 'projects_watch'),
	...['plugins_list','plugins_set_enabled','plugins_set_order','plugins_catalog','plugins_install','plugins_install_status'].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...['mother_update_check','mother_update_apply','mother_update_status'].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...['projects_choose_file', 'projects_open_file', 'projects_draft_read', 'projects_draft_write'].flatMap(name => markRemote(LabRemoteService.prototype, name)),
	...markRemote(LabRemoteService.prototype, "capabilities"),
	...markRemote(LabRemoteService.prototype, "desktop_status"),
	...markRemote(LabRemoteService.prototype, "desktop_browser"),
	...markRemote(LabRemoteService.prototype, "desktop_pet"),
	...markRemote(LabRemoteService.prototype, "desktop_artifact"),
 ...["synth_compound_resolve_first","characterization_nmr_simulation_dispatch_failed","characterization_nmr_simulation_start","characterization_nmr_simulations","characterization_nmr_save","characterization_nmr_start","characterization_bind_session","characterization_nmr_cancel","characterization_nmr_structure","characterization_nmr_open","characterization_nmr_open_folder","characterization_list","characterization_submit","characterization_retry","characterization_remove","characterization_dispatch_failed"].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...markRemote(LabRemoteService.prototype, "versions_list"),
	...markRemote(LabRemoteService.prototype, "versions_resolve"),
	...markRemote(LabRemoteService.prototype, "goals_list"),
	...markRemote(LabRemoteService.prototype, "goals_resolve"),
	...markRemote(LabRemoteService.prototype, "goals_create"),
	...markRemote(LabRemoteService.prototype, "goals_update"),
	...markRemote(LabRemoteService.prototype, "goals_copy"),
	...markRemote(LabRemoteService.prototype, "goals_delete"),
	...markRemote(LabRemoteService.prototype, "goals_requirements"),
	...markRemote(LabRemoteService.prototype, "templates_list"),
	...markRemote(LabRemoteService.prototype, "templates_resolve"),
	...markRemote(LabRemoteService.prototype, "templates_preview"),
	...markRemote(LabRemoteService.prototype, "templates_validate"),
	...markRemote(LabRemoteService.prototype, "templates_import"),
	...markRemote(LabRemoteService.prototype, "templates_confirm"),
	...markRemote(LabRemoteService.prototype, "templates_update_meta"),
	...markRemote(LabRemoteService.prototype, "templates_archive"),
	...markRemote(LabRemoteService.prototype, "templates_guide"),
	...markRemote(LabRemoteService.prototype, "templates_delete"),
	...markRemote(LabRemoteService.prototype, "note_templates_list"),
	...markRemote(LabRemoteService.prototype, "note_templates_set_default"),
	...markRemote(LabRemoteService.prototype, "note_templates_resolve"),
	...markRemote(LabRemoteService.prototype, "note_templates_create"),
	...markRemote(LabRemoteService.prototype, "note_templates_parse_markdown"),
	...markRemote(LabRemoteService.prototype, "note_templates_parse_skeleton"),
	...markRemote(LabRemoteService.prototype, "note_templates_skeleton_brief"),
	...markRemote(LabRemoteService.prototype, "note_templates_import_markdown"),
	...markRemote(LabRemoteService.prototype, "note_templates_update"),
	...markRemote(LabRemoteService.prototype, "note_templates_copy"),
	...markRemote(LabRemoteService.prototype, "note_templates_delete"),
	...markRemote(LabRemoteService.prototype, "note_templates_requirements"),
	...markRemote(LabRemoteService.prototype, "note_templates_prompt"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_list"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_resolve"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_create"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_update"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_copy"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_archive"),
	...markRemote(LabRemoteService.prototype, "experiment_plan_templates_delete"),
	...markRemote(LabRemoteService.prototype, "plot_records_list"),
	...markRemote(LabRemoteService.prototype, "plot_records_bind_session"),
	...markRemote(LabRemoteService.prototype, "plot_origin_connection"),
	...markRemote(LabRemoteService.prototype, "plot_origin_diagnostics"),
	...markRemote(LabRemoteService.prototype, "plot_origin_install_bridge"),
	...markRemote(LabRemoteService.prototype, "plot_image_save"),
 ...["plot_layout_create","plot_layout_save","plot_layout_restore"].flatMap(name=>markRemote(LabRemoteService.prototype,name)),
	...markRemote(LabRemoteService.prototype, "plot_workspace_open"),
	...markRemote(LabRemoteService.prototype, "plot_studio"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_upload"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_select"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_recommend"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_compose"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_render"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_preview"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_auto_layout"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_edit"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_refine"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_discard"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_restore"),
	...markRemote(LabRemoteService.prototype, "plot_workspace_progress"),
	...markRemote(LabRemoteService.prototype, "plot_records_create"),
	...markRemote(LabRemoteService.prototype, "plot_records_update"),
	...markRemote(LabRemoteService.prototype, "plot_records_remove"),
	...markRemote(LabRemoteService.prototype, "projects_list"),
	...markRemote(LabRemoteService.prototype, "projects_create"),
	...markRemote(LabRemoteService.prototype, "projects_delete"),
	...markRemote(LabRemoteService.prototype, "projects_get"),
	...markRemote(LabRemoteService.prototype, "projects_ensure_workspace"),
	...markRemote(LabRemoteService.prototype, "projects_bind_workspace"),
	...markRemote(LabRemoteService.prototype, "projects_bind_session"),
	...markRemote(LabRemoteService.prototype, "projects_binding"),
	...markRemote(LabRemoteService.prototype, "projects_by_session"),
	...markRemote(LabRemoteService.prototype, "projects_by_workspace"),
	...markRemote(LabRemoteService.prototype, "projects_by_cwd"),
	...markRemote(LabRemoteService.prototype, "projects_memory"),
	...markRemote(LabRemoteService.prototype, "projects_memory_update"),
	...markRemote(LabRemoteService.prototype, "projects_workspace"),
	...markRemote(LabRemoteService.prototype, "chem_entities"),
	...markRemote(LabRemoteService.prototype, "chem_entity_create"),
	...markRemote(LabRemoteService.prototype, "chem_properties"),
	...markRemote(LabRemoteService.prototype, "chem_formula"),
	...markRemote(LabRemoteService.prototype, "chem_metrics"),
	...markRemote(LabRemoteService.prototype, "chem_plans"),
	...markRemote(LabRemoteService.prototype, "chem_plan_create"),
	...markRemote(LabRemoteService.prototype, "chem_plan_validate"),
	...markRemote(LabRemoteService.prototype, "chem_plan_status"),
	...markRemote(LabRemoteService.prototype, "nmr_list"),
	...markRemote(LabRemoteService.prototype, "nmr_get"),
	...markRemote(LabRemoteService.prototype, "nmr_create"),
	...markRemote(LabRemoteService.prototype, "nmr_integrals"),
	...markRemote(LabRemoteService.prototype, "nmr_approve"),
	...markRemote(LabRemoteService.prototype, "nmr_written_back"),
	...markRemote(LabRemoteService.prototype, "nmr_verify"),
	...markRemote(LabRemoteService.prototype, "nmr_reopen"),
	...markRemote(LabRemoteService.prototype, "nmr_calculate"),
	...markRemote(LabRemoteService.prototype, "synth_targets"),
	...markRemote(LabRemoteService.prototype, "synth_target_create"),
	...markRemote(LabRemoteService.prototype, "synth_routes"),
	...markRemote(LabRemoteService.prototype, "synth_route_create"),
	...markRemote(LabRemoteService.prototype, "synth_route_delete"),
	...markRemote(LabRemoteService.prototype, "synth_route_step"),
	...markRemote(LabRemoteService.prototype, "synth_route_status"),
	...markRemote(LabRemoteService.prototype, "synth_evidence"),
	...markRemote(LabRemoteService.prototype, "synth_route_detail"),
	...markRemote(LabRemoteService.prototype, "synth_route_revision"),
	// rc.4 review（§5.2）：synth_route_lock 已移出 Remote 网关（专用 user-action 端点）。
	...markRemote(LabRemoteService.prototype, "synth_route_update_step"),
	...markRemote(LabRemoteService.prototype, "synth_step_resolve_smiles"),
	...markRemote(LabRemoteService.prototype, "synth_step_resolve_dual"),
	...markRemote(LabRemoteService.prototype, "synth_step_set_structure"),
	...markRemote(LabRemoteService.prototype, "synth_compound_resolve_dual"),
	...markRemote(LabRemoteService.prototype, "synth_step_review"),
	...markRemote(LabRemoteService.prototype, "synth_evidence_list"),
	...markRemote(LabRemoteService.prototype, "synth_evidence_add"),
	...markRemote(LabRemoteService.prototype, "synth_evidence_review"),
	...markRemote(LabRemoteService.prototype, "synth_review_batch_create"),
	...markRemote(LabRemoteService.prototype, "synth_review_batch_get"),
	...markRemote(LabRemoteService.prototype, "synth_review_batch_complete"),
	...markRemote(LabRemoteService.prototype, "synth_review_uncertain_apply"),
	...markRemote(LabRemoteService.prototype, "synth_step_assess"),
	...markRemote(LabRemoteService.prototype, "synth_route_assess"),
	...markRemote(LabRemoteService.prototype, "synth_step_alternatives"),
	...markRemote(LabRemoteService.prototype, "synth_extraction_capability"),
	...markRemote(LabRemoteService.prototype, "synth_extraction_jobs"),
	...markRemote(LabRemoteService.prototype, "synth_extraction_job_create"),
	...markRemote(LabRemoteService.prototype, "synth_extraction_job_update"),
	...markRemote(LabRemoteService.prototype, "synth_plan_from_route"),
	...markRemote(LabRemoteService.prototype, "cas_policy"),
	...markRemote(LabRemoteService.prototype, "cas_prepare_query"),
	...markRemote(LabRemoteService.prototype, "cas_login_entry"),
	...markRemote(LabRemoteService.prototype, "convert_upload"),
	...markRemote(LabRemoteService.prototype, "project_file_upload"),
	...markRemote(LabRemoteService.prototype, "convert_available"),
	...markRemote(LabRemoteService.prototype, "convert_runs"),
	...markRemote(LabRemoteService.prototype, "python_preflight"),
	...markRemote(LabRemoteService.prototype, "runtime_environment"),
];

export default LabRemoteService;
