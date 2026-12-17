import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { saveNmrDraft, nmrStructureSource, assertNmrAnalysisStructure, assertNmrAnalysisReadyStructure, isNmrStructureImage } from "../lib/nmr-intake.js";
import { todayLocal } from "../src/dates.js";

let root;
const table = new Map();

function fakeService() {
	return {
		ctx: {
			ibmCore: {
				getProject: (id) => (id === "proj-1" ? { id } : null),
				ensureProjectWorkspace: async () => ({ path: root })
			},
			labNmr: { listDatasets: () => [] }
		},
		table: {
			get: (id) => table.get(id),
			put: async (id, row) => table.set(id, row)
		},
		serial: async (_id, fn) => fn(),
		filePath: async (_projectId, value) => (isAbsolute(value) ? value : join(root, value)),
		findNmrDatasetRoot: async (dir) => dir,
		materializeNmrInput: async (_projectId, _id, path) => path,
		inferNmrMetadata: async () => ({ nucleus: "H1", deuteratedSolvent: "cdcl3", date: "2026-08-03" })
	};
}

before(async () => {
	root = await mkdtemp(join(tmpdir(), "nmr-intake-"));
});

after(async () => {
	await rm(root, { recursive: true, force: true });
});

test("登记 Mnova 输入生成 draft 任务并记录哈希", async () => {
	await writeFile(join(root, "raw.mnova"), "fake-mnova-bytes");
	const { task } = await saveNmrDraft(fakeService(), {
		taskId: "task-1",
		projectId: "proj-1",
		inputPath: "raw.mnova",
		title: "乙醇核磁"
	});
	assert.equal(task.kind, "nmr");
	assert.equal(task.status, "draft");
	assert.equal(task.title, "乙醇核磁");
	assert.equal(task.compound.name, "乙醇核磁");
	assert.equal(task.date, todayLocal());
	assert.match(task.inputSha256, /^[a-f0-9]{64}$/);
	assert.equal(task.instructions.length > 0, true);
	assert.equal(table.get("task-1"), task);
});

test("登记真实 FID 时保留厂商采集日期与溶剂", async () => {
	await mkdir(join(root, "run.fid"));
	await writeFile(join(root, "run.fid", "fid"), "fid-bytes");
	await writeFile(join(root, "run.mol"), "DEGMA\n  test\n");
	const { task } = await saveNmrDraft(fakeService(), {
		taskId: "task-meta",
		projectId: "proj-1",
		inputPath: "run.fid",
		structurePath: "run.mol"
	});
	assert.equal(task.date, "2026-08-03");
	assert.equal(task.deuteratedSolvent, "cdcl3");
	const explicit = await saveNmrDraft(fakeService(), {
		taskId: "task-meta-explicit",
		projectId: "proj-1",
		inputPath: "run.fid",
		structurePath: "run.mol",
		date: "2026-12-06",
		deuteratedSolvent: "CD3OD"
	});
	assert.equal(explicit.task.date, "2026-12-06");
	assert.equal(explicit.task.deuteratedSolvent, "CD3OD");
});

test("拒绝非法编号、外部课题与不支持的数据格式", async () => {
	const service = fakeService();
	await assert.rejects(saveNmrDraft(service, { taskId: "bad id", projectId: "proj-1" }), /无效课题或条目编号/);
	await assert.rejects(saveNmrDraft(service, { taskId: "task-2", projectId: "proj-2" }), /课题不存在/);
	await writeFile(join(root, "notes.txt"), "x");
	await assert.rejects(
		saveNmrDraft(service, { taskId: "task-3", projectId: "proj-1", inputPath: "notes.txt" }),
		/核磁数据支持/
	);
});

test("MOL 结构登记后读取首行作为化合物名", async () => {
	await writeFile(join(root, "ethanol.mol"), "Ethanol\n  test\n");
	const { task } = await saveNmrDraft(fakeService(), {
		taskId: "task-4",
		projectId: "proj-1",
		structurePath: "ethanol.mol"
	});
	assert.equal(task.compound.name, "Ethanol");
	assert.match(task.structureSha256, /^[a-f0-9]{64}$/);
	assert.equal(task.title, "Ethanol");
});

test("SMILES 写入工程内 .smi 并绑定结构", async () => {
	const { task } = await saveNmrDraft(fakeService(), {
		taskId: "task-5",
		projectId: "proj-1",
		compound: { name: "ethanol", smiles: "CCO" }
	});
	assert.match(task.structurePath, /nmr-inputs[\\/]task-5[\\/]target-[a-f0-9]{12}\.smi$/);
	assert.equal(task.compound.smiles, "CCO");
	assert.equal((await readFile(task.structurePath, "utf8")).trim(), "CCO");
});

test("分析启动后不允许替换原始输入", async () => {
	const row = table.get("task-1");
	table.set("task-1", { ...row, status: "queued" });
	await writeFile(join(root, "other.mnova"), "other");
	await assert.rejects(
		saveNmrDraft(fakeService(), { taskId: "task-1", projectId: "proj-1", inputPath: "other.mnova" }),
		/分析已启动/
	);
	table.set("task-1", row);
});

test("结构读取校验哈希并在 CDX 时回退到 SMILES", async () => {
	const service = fakeService();
	const smilesTask = table.get("task-5");
	const source = await nmrStructureSource(service, "task-5", "proj-1");
	assert.equal(source.format, "smi");
	assert.equal(source.source.trim(), "CCO");

	await writeFile(smilesTask.structurePath, "CCC\n");
	await assert.rejects(nmrStructureSource(service, "task-5", "proj-1"), /输入结构已改变/);

	table.set("task-6", { ...smilesTask, id: "task-6", structurePath: join(root, "x.cdx"), structureSha256: undefined, compound: { name: "x", smiles: "CCO" } });
	await writeFile(join(root, "x.cdx"), "cdx");
	const fallback = await nmrStructureSource(service, "task-6", "proj-1");
	assert.deepEqual(fallback, { source: "CCO", format: "smiles", message: "CDX 结构将在 Mnova 读取后回填预览；也可使用 MOL 或 CDXML" });
});

test("结构图片可作为分子结构式登记并返回图片预览", async () => {
	const service = fakeService();
	const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	await writeFile(join(root, "target.png"), png);
	const { task } = await saveNmrDraft(service, {
		taskId: "task-7",
		projectId: "proj-1",
		structurePath: "target.png"
	});
	assert.equal(task.structurePath, join(root, "target.png"));
	assert.equal(task.compound.name, "target");
	assert.equal(isNmrStructureImage(task.structurePath), true);
	const source = await nmrStructureSource(service, "task-7", "proj-1");
	assert.equal(source.source, null);
	assert.equal(source.format, "png");
	assert.equal(source.image, "data:image/png;base64," + png.toString("base64"));

	const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
	await writeFile(join(root, "photo.JPG"), jpeg);
	const uppercase = await saveNmrDraft(service, {
		taskId: "task-8",
		projectId: "proj-1",
		structurePath: "photo.JPG"
	});
	assert.equal(isNmrStructureImage(uppercase.task.structurePath), true);
	const jpegSource = await nmrStructureSource(service, "task-8", "proj-1");
	assert.match(jpegSource.image, /^data:image\/jpeg;base64,/);
});

test("拒绝不支持的结构文件并禁止图片直接进入 Mnova 分析", async () => {
	const service = fakeService();
	await writeFile(join(root, "structure.txt"), "x");
	await assert.rejects(
		saveNmrDraft(service, { taskId: "task-9", projectId: "proj-1", structurePath: "structure.txt" }),
		/不支持该结构文件格式/
	);
	assert.throws(() => assertNmrAnalysisStructure("structure.png"), /图片识别生成结构 SMILES/);
	assert.throws(() => assertNmrAnalysisStructure("structure.svg"), /图片识别生成结构 SMILES/);
	assert.throws(() => assertNmrAnalysisStructure("structure.txt"), /结构文件格式不支持/);
	assert.doesNotThrow(() => assertNmrAnalysisStructure("structure.mol"));
	assert.throws(() => assertNmrAnalysisReadyStructure("structure.png"), /read_image.*lab_nmr_recognize_structure/);
	assert.throws(() => assertNmrAnalysisReadyStructure("structure.svg"), /read_image.*lab_nmr_recognize_structure/);
	assert.throws(() => assertNmrAnalysisReadyStructure("structure.txt"), /结构文件格式不支持/);
	assert.doesNotThrow(() => assertNmrAnalysisReadyStructure("structure.mol"));
});
