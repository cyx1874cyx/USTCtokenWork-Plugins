/**
 * @ibm-lab/nmr Mnova 环境状态服务（D4）。
 *
 * 客户端面板通过 GET /api/lab-nmr-mnova-status 自动读取本机状态；
 * ?deep=1 会额外执行一次只读 mnova_status 并检查 runner.probe_runtime。
 *
 * 不写工程文件、不启动 Mnova 分析；浅检测缓存 60 秒，避免每次进面板都探测
 * 多个 Python。
 */

import { Service } from "@deepseek-ai/cordis";
import { MNOVA_STATUS_PATH } from "./mnova-detect.js";
import { probeMnovaEnvironment } from "./mnova-probe.js";

const CACHE_MS = 60_000;

export class LabNmrEnvironmentService extends Service {
	static inject = ["webServer"];

	constructor(ctx, config = {}) {
		super(ctx, "labNmrEnvironment");
		this.config = config ?? {};
		this.cache = null;
		this.pending = null;
	}

	async [Service.init]() {
		const webServer = this.ctx.get("webServer");
		if (!webServer) return;
		this.ctx.effect(() => webServer.register({
			kind: "prefix",
			path: MNOVA_STATUS_PATH,
			handler: (req, res) => void this.handle(req, res)
		}), "lab-nmr.mnova-status");
	}

	runtime() {
		return this.ctx.get?.("ibmRuntime") ?? this.ctx.ibmRuntime;
	}

	async detect({ deep = false, force = false } = {}) {
		if (!deep && !force && this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.report;
		if (!deep && this.pending) return this.pending;
		const work = probeMnovaEnvironment({ runtime: this.runtime(), deep });
		if (!deep) this.pending = work;
		try {
			const report = await work;
			if (!deep) this.cache = { at: Date.now(), report };
			return report;
		} finally {
			if (this.pending === work) this.pending = null;
		}
	}

	async handle(req, res) {
		const url = new URL(req.url ?? MNOVA_STATUS_PATH, "http://localhost");
		const deep = url.searchParams.get("deep") === "1";
		const force = url.searchParams.get("force") === "1";
		let report;
		try {
			report = await this.detect({ deep, force: force || deep });
		} catch (error) {
			report = { ok: false, schema: "ibm-lab-nmr/mnova-status/v1", error: error.message, checkedAt: new Date().toISOString() };
		}
		const docsUrl = this.config.docsUrl || process.env.IBM_NMR_DOCS_URL || "";
		if (docsUrl && /^https?:\/\//i.test(docsUrl)) {
			report = { ...report, docsUrl };
		}
		if (!res.headersSent) {
			res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
		}
		res.end(JSON.stringify(report));
	}
}

export default LabNmrEnvironmentService;
