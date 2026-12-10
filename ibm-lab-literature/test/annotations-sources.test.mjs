import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { annotationMethods } from "../lib/tasks/annotations.js";

test("annotationsCreate and annotationsList isolate pdf, zh, si, and si-zh sources cleanly", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ibm-anno-src-"));
	try {
		const bundle = { id: "b1", projectId: "p1", entryDir: dir, pdfSha256: "abc123" };
		const service = {
			...annotationMethods,
			readerBundle: () => bundle,
			withFolderLock: async (_pid, fn) => fn(),
			annotationRun: async () => {}
		};

		const createdPdf = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "pdf", page: 1, kind: "region", rects: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }], question: "原文图1是什么？" });
		const createdZh = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "zh", page: 2, kind: "region", rects: [{ x: 0.2, y: 0.2, w: 0.2, h: 0.2 }], question: "中文译文第2页这个曲线怎么看？" });
		const createdSi = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "si", page: 3, kind: "region", rects: [{ x: 0.3, y: 0.3, w: 0.2, h: 0.2 }], question: "SI 图 S3 是什么？" });
		const createdSiZh = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "si-zh", page: 4, kind: "region", rects: [{ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }], question: "SI 译文第4页表格含义？" });
		const createdZip0 = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "si-zip:0", page: 1, kind: "region", rects: [{ x: 0.1, y: 0.2, w: 0.2, h: 0.2 }], question: "ZIP 第1个 PDF 的图？" });
		const createdZip2 = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "si-zip:2", page: 1, kind: "region", rects: [{ x: 0.1, y: 0.2, w: 0.2, h: 0.2 }], question: "ZIP 第3个 PDF 的图？" });
		const createdInvalid = await service.annotationsCreate({ projectId: "p1", bundleId: "b1", source: "si-zip:../bad", page: 1, kind: "region", rects: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1 }], question: "非法 source 回退到 pdf" });

		assert.equal(createdPdf.source, "pdf");
		assert.equal(createdZh.source, "zh");
		assert.equal(createdSi.source, "si");
		assert.equal(createdSiZh.source, "si-zh");
		assert.equal(createdZip0.source, "si-zip:0");
		assert.equal(createdZip2.source, "si-zip:2");
		assert.equal(createdInvalid.source, "pdf");

		const pdfList = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "pdf" });
		const zhList = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "zh" });
		const siList = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "si" });
		const siZhList = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "si-zh" });
		const zip0List = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "si-zip:0" });
		const zip2List = await service.annotationsList({ projectId: "p1", bundleId: "b1", source: "si-zip:2" });
		const allList = await service.annotationsList({ projectId: "p1", bundleId: "b1" });

		assert.deepEqual(pdfList.items.map((x) => x.id), [createdPdf.id, createdInvalid.id]);
		assert.deepEqual(zhList.items.map((x) => x.id), [createdZh.id]);
		assert.deepEqual(siList.items.map((x) => x.id), [createdSi.id]);
		assert.deepEqual(siZhList.items.map((x) => x.id), [createdSiZh.id]);
		assert.deepEqual(zip0List.items.map((x) => x.id), [createdZip0.id]);
		assert.deepEqual(zip2List.items.map((x) => x.id), [createdZip2.id]);
		assert.equal(allList.items.length, 7);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test("reader UI exposes independent annotation scroll toggle and detached scroll styles", async () => {
	const { readFile } = await import("node:fs/promises");
	const { fileURLToPath } = await import("node:url");
	const ui = await readFile(fileURLToPath(new URL("../client/src/reader/reader-pdf-ui.js", import.meta.url)), "utf8");
	const anno = await readFile(fileURLToPath(new URL("../client/src/reader/reader-annotations.js", import.meta.url)), "utf8");
	assert.match(ui, /批注独立滚动/);
	assert.match(ui, /data-anno-linked/);
	assert.match(ui, /ib-anno-detached-host/);
	assert.match(anno, /ib-anno-panel-detached/);
	assert.match(anno, /annotationsLinked = true/);
	assert.match(anno, /if \(!host \|\| !flow \|\| !annotationsLinked\) return undefined;/);
});
