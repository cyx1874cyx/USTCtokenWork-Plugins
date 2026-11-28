import assert from "node:assert/strict";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import JSZip from "jszip";
import {entryAdminMethods} from "../lib/tasks/entry-admin.js";

async function docxBytes() {
	const zip = new JSZip();
	zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
	zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
	zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>`);
	return zip.generateAsync({type: "nodebuffer"});
}

async function fixture(t) {
	const root = await mkdtemp(join(tmpdir(), "resubmit-"));
	t.after(() => rm(root, {recursive: true, force: true}));
	const entryDir = join(root, "literature", "entry");
	await mkdir(entryDir, {recursive: true});
	const tables = {reports: new Map(), bundles: new Map(), presentations: new Map()};
	const service = {
		table: (name) => ({get: (id) => tables[name].get(id), put: async (id, row) => { tables[name].set(id, row); return row; }}),
		ensureProjectWorkspace: async () => ({path: root}),
		ctx: {get: () => undefined, root: {get: () => undefined}, logger: {warn() {}}}
	};
	const bundle = {id: "bundle-1", projectId: "project-1", entryStem: "entry", entryDir};
	tables.bundles.set(bundle.id, bundle);
	return {root, entryDir, tables, service, bundle};
}

function reportRow(entryDir, overrides = {}) {
	return {
		id: "report-1", projectId: "project-1", bundleId: "bundle-1",
		goalSnapshot: null, paperCardRequirements: null,
		paperCardPath: join(entryDir, "entry 精读报告.md"),
		docxPath: join(entryDir, "entry 精读报告.docx"),
		status: "under-review", createdAt: "2026-11-28T00:00:00.000Z", updatedAt: "2026-11-28T00:00:00.000Z",
		...overrides
	};
}

test("resubmitReport rejects a corrupted DOCX before replacing the staged file", async (t) => {
	const {root, entryDir, tables, service} = await fixture(t);
	const original = await docxBytes();
	const report = reportRow(entryDir, {artifactSha256: "a".repeat(64), previewError: "old preview failure"});
	tables.reports.set(report.id, report);
	await writeFile(report.paperCardPath, "# report\n");
	await writeFile(report.docxPath, original);

	await assert.rejects(
		() => entryAdminMethods.resubmitReport.call(service, {projectId: "project-1", reportId: report.id, format: "docx", buffer: Buffer.from("not an office package")}),
		/DOCX is not a ZIP/
	);
	assert.deepEqual(await readFile(report.docxPath), original);
	const stored = tables.reports.get(report.id);
	assert.equal(stored.docxPath, report.docxPath);
	assert.equal(stored.artifactSha256, "a".repeat(64));
	assert.equal(stored.previewError, "old preview failure");
});

test("resubmitPresentation rejects a corrupted PPTX before replacing the staged file", async (t) => {
	const {entryDir, tables, service} = await fixture(t);
	const report = reportRow(entryDir);
	tables.reports.set(report.id, report);
	const run = {
		id: "ppt-1", projectId: "project-1", reportId: report.id,
		pptxPath: join(entryDir, "entry 文献汇报.pptx"), artifactSha256: "b".repeat(64), previewError: "old preview failure",
		status: "under-review", createdAt: "2026-11-28T00:00:00.000Z", updatedAt: "2026-11-28T00:00:00.000Z"
	};
	tables.presentations.set(run.id, run);
	await writeFile(run.pptxPath, "original pptx bytes");

	await assert.rejects(
		() => entryAdminMethods.resubmitPresentation.call(service, {projectId: "project-1", presentationId: run.id, buffer: Buffer.from("not a pptx")}),
		/PPTX is not a ZIP/
	);
	assert.equal(await readFile(run.pptxPath, "utf8"), "original pptx bytes");
	const stored = tables.presentations.get(run.id);
	assert.equal(stored.pptxPath, run.pptxPath);
	assert.equal(stored.artifactSha256, "b".repeat(64));
	assert.equal(stored.previewError, "old preview failure");
});

test("Markdown-only resubmit keeps the valid DOCX hash and preview error", async (t) => {
	const {entryDir, tables, service} = await fixture(t);
	const report = reportRow(entryDir, {
		artifactSha256: "c".repeat(64),
		previewError: "preview service unavailable",
		previewPdfPath: join(entryDir, "entry 精读报告.pdf"),
		previewSourceSha256: "c".repeat(64),
		previewPdfSha256: "d".repeat(64)
	});
	tables.reports.set(report.id, report);
	await writeFile(report.paperCardPath, "# old report\n");

	await entryAdminMethods.resubmitReport.call(service, {projectId: "project-1", reportId: report.id, format: "md", markdown: "# updated report\n"});
	const stored = tables.reports.get(report.id);
	assert.equal(stored.previewError, "preview service unavailable");
	assert.equal(stored.artifactSha256, "c".repeat(64));
	assert.equal(stored.docxPath, report.docxPath);
	assert.equal(await readFile(stored.paperCardPath, "utf8"), "# updated report\n");
});