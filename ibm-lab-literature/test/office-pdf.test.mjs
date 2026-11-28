import assert from "node:assert/strict";
import {mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import JSZip from "jszip";
import {officePdf, resolveOfficePdf} from "../lib/tasks/office-pdf.js";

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

async function fixture(t, {converter} = {}) {
	const dir = await mkdtemp(join(tmpdir(), "office-pdf-"));
	t.after(() => rm(dir, {recursive: true, force: true}));
	const docxPath = join(dir, "report.docx");
	await writeFile(docxPath, await docxBytes());
	const rows = new Map([["report-1", {id: "report-1", projectId: "project-1", docxPath}]]);
	const table = {get: (id) => rows.get(id), put: async (id, row) => { rows.set(id, row); return row; }};
	const service = {
		ctx: {
			get: () => converter,
			root: {get: () => undefined},
			logger: {warn() {}}
		},
		table: () => table
	};
	return {dir, docxPath, rows, service};
}

test("missing officeToPdf reports a retryable preview error without touching the DOCX", async (t) => {
	const {docxPath, rows, service} = await fixture(t);
	await assert.rejects(() => officePdf(service, "reports", "report-1"), (error) => {
		assert.equal(error.code, "office-pdf-unavailable");
		assert.match(error.message, /Word\/PPT 已保存/);
		return true;
	});
	assert.equal(rows.get("report-1").docxPath, docxPath);
	assert.equal(rows.get("report-1").previewPdfPath, undefined);
});

test("falls back to the root context when the service lives outside this realm", async (t) => {
	let calls = 0;
	const converter = {convert: async () => { calls += 1; return {pdf: Buffer.from("%PDF-1.4\nfixture preview\n%%EOF")}; }};
	const {docxPath, rows, service} = await fixture(t, {converter: undefined});
	service.ctx.root = {get: () => converter};
	assert.equal(resolveOfficePdf(service).source, "root");
	const preview = await officePdf(service, "reports", "report-1");
	assert.equal(calls, 1);
	assert.equal(preview.path, docxPath.replace(/\.docx$/i, ".pdf"));
	assert.equal((await readFile(preview.path)).subarray(0, 5).toString("ascii"), "%PDF-");
	assert.equal(rows.get("report-1").previewError, undefined);
	assert.equal(rows.get("report-1").previewSourceSha256, preview.sourceSha256);
});

test("retrying the same record after the service recovers succeeds", async (t) => {
	const converter = {convert: async () => ({pdf: Buffer.from("%PDF-1.4\nrecovered\n%%EOF")})};
	const {rows, service} = await fixture(t);
	await assert.rejects(() => officePdf(service, "reports", "report-1"), {code: "office-pdf-unavailable"});
	service.ctx.get = () => converter;
	const preview = await officePdf(service, "reports", "report-1");
	assert.equal(rows.get("report-1").previewPdfPath, preview.path);
	assert.equal(rows.get("report-1").previewError, undefined);
});