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

async function pptxBytes() {
	const zip = new JSZip();
	zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
</Types>`);
	zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);
	zip.file("ppt/presentation.xml", `<?xml version="1.0" encoding="UTF-8"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`);
	zip.file("ppt/_rels/presentation.xml.rels", `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`);
	zip.file("ppt/slides/slide1.xml", `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`);
	return zip.generateAsync({type: "nodebuffer"});
}

function unavailableRenderer(calls) {
	return {
		render: async (input) => {
			calls?.push(input);
			throw new Error("Office preview renderer unavailable: 未找到 LibreOffice");
		}
	};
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
	const calls = [];
	service.officePdfRenderer = unavailableRenderer(calls);
	await assert.rejects(() => officePdf(service, "reports", "report-1"), (error) => {
		assert.equal(error.code, "office-pdf-unavailable");
		assert.match(error.message, /Word\/PPT 已保存/);
		assert.match(error.message, /未找到 LibreOffice/);
		return true;
	});
	assert.equal(calls.length, 1);
	assert.equal(rows.get("report-1").docxPath, docxPath);
	assert.equal(rows.get("report-1").previewPdfPath, undefined);
});

test("officeToPdf 缺失时回退到本地 LibreOffice 渲染器生成 PDF", async (t) => {
	const {docxPath, rows, service} = await fixture(t);
	let seen;
	const pdf = Buffer.from("%PDF-1.4\nlocal renderer preview\n%%EOF");
	service.officePdfRenderer = {
		render: async (input) => {
			seen = input;
			return {buffer: pdf};
		}
	};
	const preview = await officePdf(service, "reports", "report-1");
	assert.equal(seen.kind, "docx");
	assert.ok(seen.buffer.length > 0);
	assert.deepEqual(preview.buffer, pdf);
	assert.equal(preview.path, docxPath.replace(/\.docx$/i, ".pdf"));
	assert.equal((await readFile(preview.path)).subarray(0, 5).toString("ascii"), "%PDF-");
	assert.equal(rows.get("report-1").previewSourceSha256, preview.sourceSha256);
	assert.equal(rows.get("report-1").previewError, undefined);
});

test("PPTX 预览在宿主服务缺失时同样回退本地渲染器", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "office-pdf-pptx-"));
	t.after(() => rm(dir, {recursive: true, force: true}));
	const pptxPath = join(dir, "deck.pptx");
	await writeFile(pptxPath, await pptxBytes());
	const rows = new Map([["ppt-1", {id: "ppt-1", projectId: "project-1", pptxPath}]]);
	const table = {get: (id) => rows.get(id), put: async (id, row) => { rows.set(id, row); return row; }};
	let seen;
	const service = {
		ctx: {get: () => undefined, root: {get: () => undefined}, logger: {warn() {}}},
		table: () => table,
		officePdfRenderer: {
			render: async (input) => {
				seen = input;
				return {buffer: Buffer.from("%PDF-1.4\npptx preview\n%%EOF")};
			}
		}
	};
	const preview = await officePdf(service, "presentations", "ppt-1");
	assert.equal(seen.kind, "pptx");
	assert.equal(preview.path, pptxPath.replace(/\.pptx$/i, ".pdf"));
	assert.equal(rows.get("ppt-1").previewError, undefined);
});

test("falls back to the root context when the service lives outside this realm", async (t) => {
	let calls = 0;
	let localCalls = 0;
	const converter = {convert: async () => { calls += 1; return {pdf: Buffer.from("%PDF-1.4\nfixture preview\n%%EOF")}; }};
	const {docxPath, rows, service} = await fixture(t, {converter: undefined});
	service.officePdfRenderer = {render: async () => { localCalls += 1; return {buffer: Buffer.from("%PDF-1.4\nlocal\n%%EOF")}; }};
	service.ctx.root = {get: () => converter};
	assert.equal(resolveOfficePdf(service).source, "root");
	const preview = await officePdf(service, "reports", "report-1");
	assert.equal(calls, 1);
	assert.equal(localCalls, 0);
	assert.equal(preview.path, docxPath.replace(/\.docx$/i, ".pdf"));
	assert.equal((await readFile(preview.path)).subarray(0, 5).toString("ascii"), "%PDF-");
	assert.equal(rows.get("report-1").previewError, undefined);
	assert.equal(rows.get("report-1").previewSourceSha256, preview.sourceSha256);
});

test("retrying the same record after the service recovers succeeds", async (t) => {
	const converter = {convert: async () => ({pdf: Buffer.from("%PDF-1.4\nrecovered\n%%EOF")})};
	const {rows, service} = await fixture(t);
	const calls = [];
	service.officePdfRenderer = unavailableRenderer(calls);
	await assert.rejects(() => officePdf(service, "reports", "report-1"), {code: "office-pdf-unavailable"});
	service.ctx.get = () => converter;
	const preview = await officePdf(service, "reports", "report-1");
	assert.equal(rows.get("report-1").previewPdfPath, preview.path);
	assert.equal(rows.get("report-1").previewError, undefined);
});
