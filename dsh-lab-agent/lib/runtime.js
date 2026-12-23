import { Service } from "@deepseek-ai/cordis";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RemoteError } from "@deepseek-ai/dsh-typert-protocol";
import { SkillExecutor } from "../src/skill-executor.js";
import { venvPythonPath, bundledPythonFromEnv, officePythonFromEnv, resolvePythonExecutable } from "../src/python-env.js";
import { ProcessSupervisor } from "../src/runtime/process-supervisor.js";
import { nativeMcpConfig } from "../src/runtime/native-applications.js";
import { convertWithMarkitdown, probeMarkitdown } from "../src/markitdown.js";
import { runPptxBuilder } from "../src/pptx-builder.js";
import { runtimeEnvironment } from "./runtime-tool.js";
import { renderDeckJob } from "../src/deck-render-job.js";
import { applicationSpec, describeApplications } from "./applications/registry.js";
import {runMnovaJob} from '../src/runtime/mnova-job.js';
import {runSyntheticFid} from '../src/runtime/nmr-synthetic-fid.js';
import {runPlotJob} from '../src/runtime/plot-job.js';
import {createPlotSession} from '../src/runtime/plot-session.js';

/** 随包携带的 nature-skills；宿主没有预装 vendor 树时缺省使用。 */
const PACKAGE_SKILLS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "vendor", "nature-skills", "skills");

/** Scientific execution ownership; desktop capabilities are explicit providers. */
export class IbmRuntimeService extends Service {
 static inject = ["ibmCore", "labPython"];
 constructor(ctx, config = {}) { super(ctx, "ibmRuntime"); this.config = config; }
 async [Service.init]() {
  this.active = true;
  this.pending = new Set();
  this.resources = new Set();
  this.controller = new AbortController();
  await this.ensurePythonEnv();
  const resolved = await resolvePythonExecutable({ venvPython: this.python(), bundledPython: bundledPythonFromEnv(), officePython: officePythonFromEnv() });
  this.processes = new ProcessSupervisor(resolved.command);
  this.ctx.effect(() => async () => { this.active = false; this.controller.abort(new Error("Scientific runtime stopped")); await Promise.allSettled([...this.resources].map(close => close())); this.resources.clear(); await this.processes.dispose(); await Promise.allSettled([...this.pending]); }, "ibm-runtime.invalidate");
 }
 /** Create the managed venv from the packaged lock on first run; failures stay non-fatal. */
 async ensurePythonEnv() {
  if (process.env.IBM_LAB_PYTHON_AUTO_BOOTSTRAP === "0") return;
  try {
   const state = await this.ctx.labPython.ensure();
   this.pythonInventory = state.inventory;
   if (state.bootstrapped) console.log(`[iBM Lab] python venv ready: ${state.python}`);
  } catch (error) {
   this.pythonSetupError = error.message;
   console.warn(`[iBM Lab] python venv bootstrap failed: ${error?.message ?? error}`);
  }
 }
 assertActive() { if (!this.active) throw new RemoteError("feature-unavailable", "Scientific runtime is stopped", { service: "ibmRuntime" }); }
 ownResource(close) { this.assertActive(); this.resources.add(close); return () => this.resources.delete(close); }
 track(work) {
  this.assertActive();
  const result = work();
  if (!result || typeof result.then !== "function") return result;
  this.pending.add(result);
  return result.finally(() => this.pending.delete(result));
 }
 python(config = {}) { return (config.venvDir ?? this.config.venvDir) ? venvPythonPath(config.venvDir ?? this.config.venvDir) : undefined; }
 createExecutor(config = {}) {
  this.assertActive();
  const executor = new SkillExecutor({ skillsRoot: config.skillsRoot ?? this.config.skillsRoot ?? PACKAGE_SKILLS_ROOT, venvPython: this.python(config), spawnImpl: this.processes.spawn, signal: this.controller.signal });
  const runtime = this;
  return new Proxy(executor, { get(target, key) {
   const value = target[key];
   return typeof value === "function" ? (...args) => runtime.track(() => value.apply(target, args)) : value;
  } });
 }
 async skillSnapshot(name) { this.assertActive(); return await this.ctx.get("labVersions")?.resolveNatureSkill(name); }
 async mnova(projectId,tool,args,options={}){
  if(!['mnova_status','mnova_probe_runtime','mnova_process_1d','mnova_prepare_structure_1d','mnova_apply_assignments_1d'].includes(tool))throw Error('不支持的 Mnova 操作');
  const workspace=await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
  const config=this.mcpConfig('mnova',{projectId});config.cwd=workspace.path;
  return this.track(()=>runMnovaJob(config,tool,args,{spawnImpl:this.processes.spawn,signal:options.signal?AbortSignal.any([options.signal,this.controller.signal]):this.controller.signal}));
 }
 async syntheticNmrFid(modelPath,outputDir,options={}){
  return this.track(()=>runSyntheticFid(this.processes.python,modelPath,outputDir,{spawnImpl:this.processes.spawn,signal:options.signal?AbortSignal.any([options.signal,this.controller.signal]):this.controller.signal}));
 }
 async environment(options) {
  // officeToPdf may be provided outside this plugin's realm; the root lookup
  // keeps the reported status identical to what the registration flow sees.
  let officeToPdf;
  try { officeToPdf = this.ctx.get("officeToPdf"); } catch {}
  if (!officeToPdf) { try { officeToPdf = this.ctx.root?.get?.("officeToPdf"); } catch {} }
  return await this.track(() => runtimeEnvironment({ ...options, officeToPdf, venvPython: this.python(), setupError: this.pythonSetupError, inventory: this.pythonInventory }));
 }
 setPlotScriptDir(dir){
  const next=typeof dir==='string'&&dir.trim()?dir.trim():null;
  if(next===this.plotScriptDir)return;
  this.plotScriptDir=next;
  if(this.plotSession&&!this.plotSession.closed){const prev=this.plotSession;this.plotSession=null;void prev.close().catch(()=>{});}
 }
 async plot(projectId,action,args,options={}){
  if(!['inspect','prepare','render','status','image','layout','install-bridge'].includes(action))throw Error('不支持的绘图操作');
  if(action==='render'&&args.tier!=='preview'&&!args.layoutMode&&process.env.IBM_PLOT_FIXED_PAGE_MARGIN==='true')args={...args,layoutMode:'fixed'};
  const workspace=await this.ctx.ibmCore.ensureProjectWorkspace(projectId);
  const config=this.mcpConfig('origin',{projectId});config.cwd=workspace.path;
  const scriptDir=options.scriptDir??this.plotScriptDir;
  if(action==='render'&&!args.referenceSpec){
   if(!this.plotSession||this.plotSession.closed||this.plotSessionScriptDir!==scriptDir){
    if(this.plotSession&&!this.plotSession.closed){const prev=this.plotSession;void prev.close().catch(()=>{});}
    const session=createPlotSession(config,this.processes.spawn,{scriptDir});this.plotSession=session;this.plotSessionScriptDir=scriptDir;this.ownResource(()=>session.close());
   }
   return this.track(()=>this.plotSession.run(args,{signal:options.signal?AbortSignal.any([options.signal,this.controller.signal]):this.controller.signal}));
  }
  return this.track(()=>runPlotJob(config,action,args,{spawnImpl:this.processes.spawn,scriptDir,onProgress:options.onProgress,timeoutMs:action==='status'?8000:action==='install-bridge'?30000:undefined,signal:options.signal?AbortSignal.any([options.signal,this.controller.signal]):this.controller.signal}));
 }
 async renderDeck(args,options={}) { return await this.track(()=>renderDeckJob(args,{spawnImpl:this.processes.spawn,signal:options.signal?AbortSignal.any([options.signal,this.controller.signal]):this.controller.signal})); }
 applications(options) { this.assertActive(); return describeApplications(options); }
 applicationSpec(appKey) { this.assertActive(); return applicationSpec(appKey); }
 mcpConfig(appKey, options = {}) {
  this.assertActive();
  const project = options.projectId ? this.ctx.ibmCore.requireProject(options.projectId) : undefined;
  const venv = this.python();
  const python = venv && existsSync(venv) ? venv : bundledPythonFromEnv() ?? officePythonFromEnv() ?? venv;
  return nativeMcpConfig(appKey, { python, toolProfile: options.toolProfile, workspaceRoot: project?.workspacePath ?? this.ctx.ibmCore.projectsRoot });
 }
 async convert(path, options = {}) { return await this.track(() => convertWithMarkitdown(path, { ...options, venvPython: options.venvPython ?? this.python(), spawnImpl: this.processes.spawn })); }
 async probeConversion(options = {}) { return await this.track(() => probeMarkitdown({ ...options, venvPython: options.venvPython ?? this.python(), spawnImpl: this.processes.spawn })); }
 async buildPptx(args, options = {}) { return await this.track(() => runPptxBuilder(args, { ...options, venvPython: options.venvPython ?? this.python(), spawnImpl: this.processes.spawn })); }
}
export default IbmRuntimeService;
