/**
 * 核磁统一进度服务（D5）。
 *
 * 提供两类能力：
 *   1. 任务/模拟任务投影：GET /api/lab-nmr-progress；
 *   2. 内部操作账本：任务服务在导入、预检、Mnova 处理、标峰和模拟时写入阶段。
 *
 * 不持久化进度；断进程后客户端重新拉取任务行即可恢复事实状态。
 */

import { Service } from "@deepseek-ai/cordis";
import { NMR_PROGRESS_PATH, NMR_PROGRESS_SCHEMA, simulationEntry, sortProgress, taskEntry } from "./model.js";
import { NmrProgressRegistry } from "./registry.js";

function writeJson(res, status, value) {
	if (!res.headersSent) {
		res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
	}
	res.end(JSON.stringify(value));
}

function readBody(req, limit = 64 * 1024) {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks = [];
		req.on("data", (chunk) => {
			size += chunk.length;
			if (size > limit) {
				reject(new Error("请求体过大"));
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => {
			try {
				resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
			} catch {
				reject(new Error("请求体不是有效 JSON"));
			}
		});
		req.on("error", reject);
	});
}

/** 路由处理单独导出，便于在不启动 Cordis 的情况下测试。 */
export async function handleNmrProgress(service, req, res) {
	const url = new URL(req.url ?? NMR_PROGRESS_PATH, "http://localhost");
	const pathname = url.pathname.replace(/\/+$/, "");
	if (req.method === "POST") {
		if (pathname === NMR_PROGRESS_PATH) {
			writeJson(res, 405, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: "进度查询仅支持 GET" });
			return;
		}
		if (!pathname.endsWith("/cancel")) {
			writeJson(res, 404, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: "未知进度操作" });
			return;
		}
		let body;
		try {
			body = await readBody(req);
		} catch (error) {
			writeJson(res, 400, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: error.message });
			return;
		}
		if (!body.projectId || !body.taskId) {
			writeJson(res, 400, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: "缺少 projectId 或 taskId" });
			return;
		}
		try {
			const task = await service.cancelNmrTask(body);
			writeJson(res, 200, { ok: true, schema: NMR_PROGRESS_SCHEMA, task });
		} catch (error) {
			writeJson(res, 400, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: error?.message || "取消失败" });
		}
		return;
	}
	if (req.method && req.method !== "GET") {
		writeJson(res, 405, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: "仅支持 GET/POST" });
		return;
	}
	const projectId = url.searchParams.get("projectId") || "";
	if (!projectId) {
		writeJson(res, 400, { ok: false, schema: NMR_PROGRESS_SCHEMA, error: "缺少 projectId" });
		return;
	}
	const afterSequence = Number(url.searchParams.get("after") || 0);
	try {
		writeJson(res, 200, {
			ok: true,
			...await service.snapshot({ projectId, afterSequence: Number.isFinite(afterSequence) ? afterSequence : 0 })
		});
	} catch (error) {
		const missing = /课题不存在/.test(String(error?.message));
		writeJson(res, missing ? 400 : 500, {
			ok: false,
			schema: NMR_PROGRESS_SCHEMA,
			error: error?.message || "进度读取失败"
		});
	}
}

export class LabNmrProgressService extends Service {
	static inject = ["webServer"];

	constructor(ctx, config = {}) {
		super(ctx, "labNmrProgress");
		this.config = config ?? {};
		this.registry = new NmrProgressRegistry();
	}

	async [Service.init]() {
		const webServer = this.ctx.get("webServer");
		if (!webServer) return;
		this.ctx.effect(() => webServer.register({
			kind: "prefix",
			path: NMR_PROGRESS_PATH,
			handler: (req, res) => void handleNmrProgress(this, req, res)
		}), "lab-nmr.progress");
	}

	tasksService() {
		const service = this.ctx.get?.("labNmrTasks") ?? this.ctx.labNmrTasks;
		if (!service) throw new Error("核磁任务服务未加载");
		return service;
	}

	hasProject(projectId) {
		const core = this.ctx.get?.("ibmCore") ?? this.ctx.ibmCore;
		if (core?.getProject) return Boolean(core.getProject(projectId));
		return true;
	}

	/** 任务行 + 模拟任务行 + 未挂到任务的操作。 */
	async snapshot({ projectId, afterSequence, now = Date.now() } = {}) {
		if (!projectId) throw new Error("缺少 projectId");
		if (!this.hasProject(projectId)) throw new Error("课题不存在");
		const rows = this.tasksService().list(projectId);
		const rowIds = new Set(rows.map((row) => row.id));
		const operations = this.registry.list(projectId, { now });
		const tasks = [];
		for (const row of rows) {
			const taskOperation = this.registry.activeFor(projectId, row.id, ["import", "preflight", "process", "prepare", "annotate"], { activeOnly: true });
			const task = taskEntry(row, taskOperation, now);
			if (task?.visible) tasks.push(task);
			const simulationOperation = this.registry.activeFor(projectId, row.id, ["simulation"]);
			const simulation = simulationEntry(row, simulationOperation, now);
			if (simulation?.visible) tasks.push(simulation);
		}
		const standalone = operations.filter((entry) => !entry.refs?.taskId || !rowIds.has(entry.refs.taskId));
		const events = afterSequence === undefined ? undefined : this.registry.eventsAfter(projectId, afterSequence);
		return {
			schema: NMR_PROGRESS_SCHEMA,
			projectId,
			revision: this.registry.revision(projectId),
			generatedAt: new Date(now).toISOString(),
			tasks: sortProgress([...tasks, ...standalone]),
			operations: standalone,
			...(events ? { events: events.events, latestSequence: events.latestSequence } : {})
		};
	}

	async cancelNmrTask({ projectId, taskId, attempt, kind, jobId } = {}) {
		if (!this.hasProject(projectId)) throw new Error("课题不存在");
		return this.tasksService().cancelNmr(taskId, projectId, attempt, { scope: kind, jobId });
	}

	begin(input) {
		return this.registry.begin(input);
	}

	advance(projectId, id, stageKey, options) {
		return this.registry.advance(projectId, id, stageKey, options);
	}

	succeed(projectId, id, options) {
		return this.registry.succeed(projectId, id, options);
	}

	fail(projectId, id, error, options) {
		return this.registry.fail(projectId, id, error, options);
	}

	cancel(projectId, id, reason) {
		return this.registry.cancel(projectId, id, reason);
	}

	cancelTask(projectId, options) {
		return this.registry.cancelTask(projectId, options);
	}

	signalFor(projectId, id) {
		return this.registry.signalFor(projectId, id);
	}

	associateSession(projectId, sessionId, taskId) {
		return this.registry.associateSession(projectId, sessionId, taskId);
	}

	taskForSession(projectId, sessionId) {
		return this.registry.taskForSession(projectId, sessionId);
	}
}

export default LabNmrProgressService;
