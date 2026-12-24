import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { renameForNewStem } from "../lib/tasks/entry-admin.js";
import { siStemOf } from "../lib/entry-layout.js";
import { registerReaderTools } from "../lib/reader-tools.js";
import { readerMethods } from "../lib/tasks/reader.js";

test("renameForNewStem renames main PDF cleanly when oldStem exceeds SI_STEM_MAX without leaving old tail", () => {
	const oldStem = "Adv Mater 2024 Suxin Li 双pH响应聚合物胶束协同递送多柔比星与PD L1抗体 Sequential pH Responsive Polymeric Micelles for Chemoimmunotherapy";
	const newStem = "Adv Mater 2024 Suxin Li 双pH响应胶束 Sequential";
	const oldSi = siStemOf(oldStem);
	assert.notEqual(oldSi, oldStem, "precondition: oldStem must be truncated by siStemOf");

	assert.equal(renameForNewStem(`${oldStem}.pdf`, oldStem, newStem), `${newStem}.pdf`);
	assert.equal(renameForNewStem(`${oldStem} 精读报告.docx`, oldStem, newStem), `${newStem} 精读报告.docx`);
	assert.equal(renameForNewStem(`${oldSi} SI.pdf`, oldStem, newStem), `${siStemOf(newStem)} SI.pdf`);
	assert.equal(renameForNewStem("other-file.txt", oldStem, newStem), "other-file.txt");
});

test("lab_reader_translation_prepare exposes cursor parameter to avoid repeated-tool-call collisions", () => {
	const registered = new Map();
	const ctx = {
		tools: {
			register(tool) {
				registered.set(tool.name, tool);
			}
		}
	};
	registerReaderTools(ctx);
	const prepare = registered.get("lab_reader_translation_prepare");
	assert.ok(prepare);
	const props = prepare.parameters?.properties ?? prepare.inputSchema?.properties ?? prepare.parameters;
	assert.equal(props?.cursor?.type, "string");
});

test("translationPrepare returns monotonically advancing nextCursor when ready=false", async () => {
	const stored = [];
	const row = {
		id: "translation-11111111-2222-3333-4444-555555555555",
		kind: "pdf",
		sourceSha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		directory: "",
		status: "queued"
	};
	const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
	const { tmpdir } = await import("node:os");
	const { join } = await import("node:path");
	const dir = await mkdtemp(join(tmpdir(), "ibm-tr-cursor-"));
	try {
		await writeFile(join(dir, "original.pdf"), Buffer.alloc(0));
		row.directory = dir;
		const bundle = { id: "b1", projectId: "p1", translations: [row] };
		const fakeService = {
			...readerMethods,
			withFolderLock: async (_pid, fn) => fn(),
			translationFind: () => ({ bundle, row }),
			translationStore: async (_b, next) => { stored.push(next); },
			ctx: {
				ibmRuntime: { track: (fn) => fn() }
			},
			executor: {
				resolvePython: async () => ({ command: [process.execPath] }),
				spawnImpl: null
			}
		};
		const { EventEmitter } = await import("node:events");
		fakeService.executor.spawnImpl = () => {
			const child = new EventEmitter();
			child.stdout = new EventEmitter();
			child.stderr = new EventEmitter();
			child.kill = () => {};
			queueMicrotask(() => {
				child.stdout.emit("data", '\nIBM_READER_RESULT_V1:{"ready":false,"page":3,"pageCount":13,"block":5}\n');
				child.emit("close", 0, null);
			});
			return child;
		};
		const result = await fakeService.translationPrepare({ projectId: "p1", bundleId: "b1", kind: "pdf", translationId: row.id });
		assert.equal(result.ready, false);
		assert.equal(result.nextCursor, "p3/13:b5");
		assert.match(result.instructions, /cursor="p3\/13:b5"/);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("reader_source.py uses win_long_path, clockwise 90-degree OCR rotation, and deduplicated warnings", async () => {
	const source = await readFile(fileURLToPath(new URL("../scripts/runtime/reader_source.py", import.meta.url)), "utf8");
	assert.match(source, /def win_long_path\(/);
	assert.match(source, /np\.rot90\(bgr,\s*k=-1\)/);
	assert.match(source, /mapped = \[\[p\[1\], image\.height - 1 - p\[0\]\] for p in quad\]/);
	assert.match(source, /deduped_warnings = list\(dict\.fromkeys\(warnings\)\)/);
});

test("reader_source.py keeps scanned pages and appends their full transcription and translation", async () => {
	const source = await readFile(fileURLToPath(new URL("../scripts/runtime/reader_source.py", import.meta.url)), "utf8");
	assert.doesNotMatch(source, /需要带位置的 OCR/);
	assert.match(source, /for block in \[b for b in data\['blocks'\] if b\['page'\] == number and b\['kind'\] == 'scan'\]/);
	assert.match(source, /translation\.get\('original'\) or block\.get\('original', ''\)/);
	assert.match(source, /'kind': 'scan'/);
	assert.match(source, /label='扫描页转写'/);
	assert.match(source, /完整原文转写与中文译文见文末补充文字对照页/);
});
