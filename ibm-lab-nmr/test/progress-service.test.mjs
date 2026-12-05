import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { NmrProgressRegistry } from "../lib/progress/registry.js";
import { LabNmrProgressService, handleNmrProgress } from "../lib/progress/service.js";

const now = Date.parse("2026-12-05T12:00:00.000Z");

function fakeService(rows = []) {
	const registry = new NmrProgressRegistry({ now: () => now, idFactory: (() => { let n = 0; return () => `op-${++n}`; })(), epoch: "e" });
	const calls = [];
	const service = Object.create(LabNmrProgressService.prototype);
	service.registry = registry;
	service.ctx = {
		get(name) {
			if (name === "ibmCore") return { getProject: (id) => (id === "proj-1" ? { id } : null) };
			if (name === "labNmrTasks") return {
				list: () => rows,
				cancelNmr: async (...args) => {
					calls.push(args);
					return { id: args[0], projectId: args[1], status: "draft" };
				}
			};
			return undefined;
		}
	};
	return { service, registry, calls };
}

function response() {
	const result = { status: 0, headers: null, body: "" };
	return {
		...result,
		headersSent: false,
		writeHead(status, headers) { this.status = status; this.headers = headers; this.headersSent = true; },
		end(body) { this.body = body; }
	};
}

function request(body, { method = "POST", url = "/api/lab-nmr-progress/cancel" } = {}) {
	const stream = Readable.from([Buffer.from(JSON.stringify(body))]);
	stream.method = method;
	stream.url = url;
	return stream;
}

test("快照合并任务阶段并保留未挂任务的独立操作", async () => {
	const rows = [{
		id: "task-1",
		projectId: "proj-1",
		title: "乙醇",
		status: "running",
		attempt: 1,
		updatedAt: new Date(now).toISOString()
	}, {
		id: "task-2",
		projectId: "proj-1",
		title: "模拟条目",
		status: "completed",
		updatedAt: new Date(now - 1000).toISOString(),
		simulationJob: { id: "job-2", status: "cancelled", attempt: 2, parameters: {} }
	}];
	const { service, registry } = fakeService(rows);
	registry.begin({ projectId: "proj-1", taskId: "task-1", kind: "process", title: "Mnova 一维处理" });
	registry.begin({ projectId: "proj-1", kind: "import", title: "独立导入" });
	const snapshot = await service.snapshot({ projectId: "proj-1", now });
	assert.equal(snapshot.schema, "ibm-lab-nmr/progress/v1");
	assert.equal(snapshot.tasks.length, 4);
	const task = snapshot.tasks.find((entry) => entry.id === "nmr-task:task-1");
	assert.equal(task.stage.label, "基线/相位校正与峰位识别");
	assert.equal(task.actions.cancel, true);
	const simulation = snapshot.tasks.find((entry) => entry.id === "nmr-simulation:task-2:job-2");
	assert.equal(simulation.state, "cancelled");
	assert.equal(snapshot.operations.length, 1);
	assert.equal(snapshot.operations[0].title, "独立导入");
	assert.equal(snapshot.revision, "e:2");
});

test("进度路由校验 projectId、方法和课题存在性", async () => {
	const { service } = fakeService([]);
	const missing = response();
	await handleNmrProgress(service, { method: "GET", url: "/api/lab-nmr-progress" }, missing);
	assert.equal(missing.status, 400);
	assert.match(missing.body, /缺少 projectId/);

	const wrong = response();
	await handleNmrProgress(service, { method: "POST", url: "/api/lab-nmr-progress?projectId=proj-1" }, wrong);
	assert.equal(wrong.status, 405);

	const unknown = response();
	await handleNmrProgress(service, { method: "GET", url: "/api/lab-nmr-progress?projectId=proj-2" }, unknown);
	assert.equal(unknown.status, 400);
	assert.match(unknown.body, /课题不存在/);

	const ok = response();
	await handleNmrProgress(service, { method: "GET", url: "/api/lab-nmr-progress?projectId=proj-1&after=0" }, ok);
	assert.equal(ok.status, 200);
	const payload = JSON.parse(ok.body);
	assert.equal(payload.ok, true);
	assert.equal(payload.projectId, "proj-1");
	assert.equal(payload.schema, "ibm-lab-nmr/progress/v1");
});

test("取消路由按 kind/jobId 只停止选中的进度条目", async () => {
	const { service, calls } = fakeService([]);
	const ok = response();
	await handleNmrProgress(service, request({
		projectId: "proj-1",
		taskId: "task-1",
		attempt: 2,
		kind: "nmr-simulation",
		jobId: "job-1"
	}), ok);
	assert.equal(ok.status, 200);
	assert.equal(JSON.parse(ok.body).ok, true);
	assert.deepEqual(calls[0], ["task-1", "proj-1", 2, { scope: "nmr-simulation", jobId: "job-1" }]);

	const missing = response();
	await handleNmrProgress(service, request({ projectId: "proj-1" }), missing);
	assert.equal(missing.status, 400);
	assert.match(missing.body, /taskId/);

	const unknownPath = response();
	await handleNmrProgress(service, request({ projectId: "proj-1", taskId: "task-1" }, { url: "/api/lab-nmr-progress/other" }), unknownPath);
	assert.equal(unknownPath.status, 404);
});

test("独立操作结束一段时间后从快照消失", async () => {
	const { service, registry } = fakeService([]);
	const operation = registry.begin({ projectId: "proj-1", kind: "preflight", title: "预检" });
	registry.succeed("proj-1", operation.id);
	const fresh = await service.snapshot({ projectId: "proj-1", now });
	assert.equal(fresh.tasks.length, 1);
	const old = await service.snapshot({ projectId: "proj-1", now: now + 11 * 60 * 1000 });
	assert.equal(old.tasks.length, 0);
});
