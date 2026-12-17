import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { LabNmrTasksService } from "../lib/tasks.js";
import { registerNmrTools } from "../lib/register-tools.js";
import { taskPrompt, taskSchema } from "../src/task-schema.js";

const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");
let root;
let imagePath;
let imageBuffer;

before(async () => {
	root = await mkdtemp(join(tmpdir(), "nmr-recognition-"));
	imagePath = join(root, "structure.png");
	imageBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	await writeFile(imagePath, imageBuffer);
});

after(async () => {
	await rm(root, { recursive: true, force: true });
});

function imageRow(overrides = {}) {
	return {
		id: "task-1",
		projectId: "proj-1",
		kind: "nmr",
		title: "图片结构",
		date: "2026-12-17",
		inputPath: "fid",
		structurePath: imagePath,
		structureSha256: hash(imageBuffer),
		compound: { name: "图片结构" },
		instructions: "分析",
		status: "queued",
		attempt: 1,
		createdAt: "2026-12-17T00:00:00.000Z",
		updatedAt: "2026-12-17T00:00:00.000Z",
		...overrides
	};
}

function fakeService(row) {
	let current = taskSchema.parse(row);
	return {
		current: () => current,
		ctx: {
			ibmCore: {
				getProject: (id) => (id === "proj-1" ? { id } : null),
				ensureProjectWorkspace: async () => ({ path: root })
			}
		},
		serial: async (_id, fn) => fn(),
		get: (id, projectId) => {
			if (!current || current.id !== id || current.projectId !== projectId) throw new Error("任务不存在或不属于当前课题");
			return current;
		},
		requireTable: () => ({
			get: (id) => (current.id === id ? current : undefined),
			put: async (_id, next) => { current = next; }
		}),
		filePath: async (_projectId, path, directory = false) => {
			const target = isAbsolute(path) ? path : join(root, path);
			const info = await stat(target);
			if (!info.isFile() && !(directory && info.isDirectory())) throw new Error("输入不是可读取的文件");
			return target;
		},
		progressService: () => undefined,
		trackBegin: () => undefined,
		trackAdvance: () => {},
		trackSucceed: () => {},
		trackFail: () => {}
	};
}

test("图片结构任务的提示词要求先识图再分析，普通结构不包含识图指令", () => {
	const base = imageRow({ structurePath: "/workspace/structure.png" });
	const imagePrompt = taskPrompt(base);
	assert.match(imagePrompt, /read_image/);
	assert.match(imagePrompt, /lab_nmr_recognize_structure/);
	assert.match(imagePrompt, /禁止把图片路径直接传给 Mnova/);
	assert.match(imagePrompt, /不要猜测/);
	const molPrompt = taskPrompt({ ...base, structurePath: "ethanol.mol" });
	assert.doesNotMatch(molPrompt, /lab_nmr_recognize_structure/);
});

test("提交图片结构任务时不再阻止，并记录原图路径与哈希", async () => {
	const service = fakeService(imageRow());
	await mkdir(join(root, "fid"), { recursive: true });
	service.materializeNmrInput = async (_projectId, _id, path) => path;
	service.inferNmrMetadata = async () => ({});
	const result = await LabNmrTasksService.prototype.submit.call(service, {
		id: "task-new",
		projectId: "proj-1",
		kind: "nmr",
		inputPath: "fid",
		structurePath: "structure.png",
		title: "图片任务"
	});
	assert.equal(result.task.status, "queued");
	assert.equal(result.task.structurePath, imagePath);
	assert.equal(result.task.structureImagePath, imagePath);
	assert.equal(result.task.structureImageSha256, hash(imageBuffer));
	assert.match(result.prompt, /read_image/);
	assert.match(result.prompt, /lab_nmr_recognize_structure/);
});

test("识别结果保存为机器可读 .smi 并保留原图，可重复识别修正", async () => {
	const service = fakeService(imageRow());
	const result = await LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CCO", name: "乙醇" });
	assert.equal(result.formula, "C2H6O");
	const task = service.current();
	assert.match(task.structurePath, /nmr-inputs[\\/]task-1[\\/]target-[a-f0-9]{12}\.smi$/);
	assert.equal(task.structureImagePath, imagePath);
	assert.equal(task.structureImageSha256, hash(imageBuffer));
	assert.equal(task.compound.name, "乙醇");
	assert.equal(task.compound.formula, "C2H6O");
	assert.equal(task.compound.smiles, (await readFile(task.structurePath, "utf8")).trim());
	assert.equal(task.structureSha256, hash(await readFile(task.structurePath)));

	const second = await LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CC(=O)O" });
	assert.equal(second.formula, "C2H4O2");
	const updated = service.current();
	assert.notEqual(updated.structurePath, task.structurePath);
	assert.equal(updated.structureImagePath, imagePath);
	assert.equal(updated.compound.name, "乙醇");
	assert.equal(updated.compound.formula, "C2H4O2");
});

function simulationRow(overrides = {}) {
	return imageRow({
		compound: { name: "乙醇", smiles: "CCO", formula: "C2H6O" },
		structureImagePath: imagePath,
		structureImageSha256: hash(imageBuffer),
		simulationArtifact: { path: join(root, "synthetic.mnova"), fileName: "synthetic.mnova", sha256: "a".repeat(64), byteLength: 12 },
		simulationId: "synthetic-abc",
		simulationJob: { id: "job-1", status: "completed", attempt: 1, parameters: { nucleus: "1H" }, assignmentSummary: { assigned: 1, unresolved: 0, unmatched: 0 } },
		journalData: { nucleus: "1H", solvent: "CDCl3", frequencyMHz: 400, peaks: [{ shiftPpm: 3.5, multiplicity: "s", integral: 3 }], source: "simulation", updatedAt: "2026-12-17T00:00:00.000Z" },
		...overrides
	});
}

async function smiSimulationRow(overrides = {}) {
	const smiPath = join(root, `target-${Date.now()}-${Math.random().toString(16).slice(2)}.smi`);
	await writeFile(smiPath, "CCO\n");
	return simulationRow({
		structurePath: smiPath,
		structureSha256: hash(await readFile(smiPath)),
		...overrides
	});
}

test("排队中的模拟允许首次识图并保留模拟任务", async () => {
	const service = fakeService(simulationRow({
		structurePath: imagePath,
		structureSha256: hash(imageBuffer),
		compound: { name: "图片结构" },
		simulationJob: { id: "job-1", status: "queued", attempt: 1, parameters: { nucleus: "1H" } },
		simulationArtifact: undefined,
		simulationId: undefined,
		journalData: undefined
	}));
	const result = await LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CCO" });
	assert.equal(result.formula, "C2H6O");
	const task = service.current();
	assert.equal(task.simulationJob.id, "job-1");
	assert.equal(task.simulationJob.status, "queued");
	assert.match(task.structurePath, /target-[a-f0-9]{12}\.smi$/);
	assert.equal(task.compound.smiles, "CCO");
});

test("排队中的模拟仍拒绝替换已解析结构", async () => {
	const service = fakeService(await smiSimulationRow({
		simulationJob: { id: "job-2", status: "queued", attempt: 1, parameters: { nucleus: "1H" } },
		simulationArtifact: undefined,
		simulationId: undefined,
		journalData: undefined
	}));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CC(=O)O" }),
		/模拟任务正在运行/
	);
	assert.equal(service.current().compound.smiles, "CCO");
});

test("模拟任务运行时拒绝替换已识别的结构", async () => {
	const service = fakeService(simulationRow({
		structurePath: imagePath,
		structureSha256: hash(imageBuffer),
		simulationJob: { id: "job-1", status: "running", attempt: 1, parameters: { nucleus: "1H" } }
	}));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CC(=O)O" }),
		/模拟任务正在运行/
	);
	assert.equal(service.current().structurePath, imagePath);
	assert.equal(service.current().compound.smiles, "CCO");
});

test("识别修正结构后清除旧模拟产物和模拟峰表", async () => {
	const service = fakeService(await smiSimulationRow());
	const result = await LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CC(=O)O", name: "乙酸" });
	assert.equal(result.formula, "C2H4O2");
	const task = service.current();
	assert.equal(task.compound.smiles, "CC(=O)O");
	assert.equal(task.simulationArtifact, undefined);
	assert.equal(task.simulationId, undefined);
	assert.equal(task.simulationJob, undefined);
	assert.equal(task.journalData, undefined);
});

test("识别结果未改变结构时保留模拟结果", async () => {
	const service = fakeService(await smiSimulationRow());
	await LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CCO" });
	const task = service.current();
	assert.equal(task.compound.smiles, "CCO");
	assert.equal(task.simulationId, "synthetic-abc");
	assert.equal(task.simulationJob.status, "completed");
	assert.equal(task.simulationArtifact.fileName, "synthetic.mnova");
	assert.equal(task.journalData.source, "simulation");
});

test("识别结果校验非法 SMILES、图片变更、会话归属与任务状态", async () => {
	const service = fakeService(imageRow());
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "not-a-structure" }),
		/结构识别结果无效/
	);
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(service, "task-1", "proj-1", { smiles: "CCO.CC" }),
		/结构识别结果无效/
	);
	assert.equal(service.current().structurePath, imagePath);

	const changed = fakeService(imageRow({ structureSha256: "0".repeat(64) }));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(changed, "task-1", "proj-1", { smiles: "CCO" }),
		/结构图片已改变/
	);

	const molPath = join(root, "ethanol.mol");
	await writeFile(molPath, "Ethanol\n  test\n");
	const plain = fakeService(imageRow({ structurePath: molPath, structureSha256: hash(readFileSync(molPath)) }));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(plain, "task-1", "proj-1", { smiles: "CCO" }),
		/没有结构图片/
	);

	const completed = fakeService(imageRow({ status: "completed" }));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(completed, "task-1", "proj-1", { smiles: "CCO" }),
		/已完成任务不可替换结构/
	);

	const bound = fakeService(imageRow({ sessionId: "session-a" }));
	await assert.rejects(
		LabNmrTasksService.prototype.recognizeStructure.call(bound, "task-1", "proj-1", { smiles: "CCO" }, { sessionId: "session-b" }),
		/任务不属于当前分析会话/
	);
	const ok = await LabNmrTasksService.prototype.recognizeStructure.call(bound, "task-1", "proj-1", { smiles: "CCO" }, { sessionId: "session-a" });
	assert.equal(ok.formula, "C2H6O");
});

test("结构仍为图片时 Mnova 与预检拒绝执行，并提示先识图", async () => {
	const service = fakeService(imageRow());
	assert.throws(
		() => LabNmrTasksService.prototype.mnova.call(service, "proj-1", "mnova_prepare_structure_1d", { input_path: "fid", structure_path: imagePath }, { taskId: "task-1" }),
		/read_image.*lab_nmr_recognize_structure/
	);
	assert.throws(
		() => LabNmrTasksService.prototype.mnova.call(service, "proj-1", "mnova_prepare_structure_1d", { input_path: "fid", structure_path: imagePath }, {}),
		/read_image.*lab_nmr_recognize_structure/
	);

	const registered = [];
	const ctx = {
		tools: { register: (tool) => registered.push(tool) },
		ibmCore: { getProject: (id) => (id === "proj-1" ? { id } : null) },
		get(name) {
			return name === "ibmCore" ? this.ibmCore : undefined;
		},
		labNmrTasks: { get: () => service.current() }
	};
	registerNmrTools(ctx);
	const preflight = registered.find((tool) => tool.name === "lab_characterization_preflight");
	const value = await preflight.execute({ projectId: "proj-1", taskId: "task-1" }, {});
	assert.equal(value.ok, false);
	assert.match(value.error, /read_image.*lab_nmr_recognize_structure/);
});

test("模拟谱遇到图片结构时返回识图提示而不是直接阻止", async () => {
	const service = fakeService(imageRow({ status: "draft" }));
	const result = await LabNmrTasksService.prototype.startSimulation.call(service, "proj-1", "task-1", {});
	assert.equal(result.job.status, "queued");
	assert.match(result.prompt, /read_image/);
	assert.match(result.prompt, /lab_nmr_recognize_structure/);
	assert.match(result.prompt, /lab_nmr_simulation_structure/);
	assert.equal(service.current().structurePath, imagePath);
});

test("识图工具注册后可调用服务并返回机器可读结构路径", async () => {
	const registered = [];
	const calls = [];
	const task = taskSchema.parse({
		...imageRow(),
		structurePath: "target.smi",
		structureImagePath: imagePath,
		compound: { name: "乙醇", smiles: "CCO", formula: "C2H6O" }
	});
	const ctx = {
		tools: { register: (tool) => registered.push(tool) },
		ibmCore: { getProject: (id) => (id === "proj-1" ? { id } : null) },
		get(name) {
			return name === "ibmCore" ? this.ibmCore : undefined;
		},
		labNmrTasks: {
			recognizeStructure: async (...args) => {
				calls.push(args);
				return { task, formula: "C2H6O" };
			}
		}
	};
	registerNmrTools(ctx);
	const tool = registered.find((item) => item.name === "lab_nmr_recognize_structure");
	assert.ok(tool, "应注册 lab_nmr_recognize_structure");
	const value = await tool.execute(
		{ projectId: "proj-1", taskId: "task-1", smiles: "CCO", name: "乙醇" },
		{ agent: { session: { id: "session-1" } } }
	);
	assert.equal(value.ok, true);
	assert.equal(value.taskId, "task-1");
	assert.equal(value.structurePath, "target.smi");
	assert.equal(value.compound.smiles, "CCO");
	assert.deepEqual(calls[0].slice(0, 3), ["task-1", "proj-1", { smiles: "CCO", name: "乙醇" }]);
	assert.equal(calls[0][3].sessionId, "session-1");
});
