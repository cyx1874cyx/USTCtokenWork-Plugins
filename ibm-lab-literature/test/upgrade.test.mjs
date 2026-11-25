import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDescriptors } from "../lib/remote-contract.js";
import { LabLiteratureRemoteService } from "../lib/remote.js";
import { readerMethods } from "../lib/tasks/reader.js";
import { organizationMethods } from "../lib/tasks/organization.js";
import { ReadingUploadStaging } from "../lib/tasks/upload-staging.js";
import { paperSourceBundleSchema } from "dsh-lab-agent/task-models";

test("each published literature endpoint resolves to a unique implementation", () => {
 const methods = buildDescriptors().map(row => row.method);
 assert.equal(new Set(methods).size, methods.length);
 for (const method of methods) assert.equal(typeof LabLiteratureRemoteService.prototype[method], "function", method);
});

test("existing paper, chunk upload, RIS import, PDF reading and translation survive client replacement", async t => {
 const directory = await mkdtemp(join(tmpdir(), "literature-upgrade-"));
 t.after(() => rm(directory, { recursive: true, force: true }));
 const projectId = "old-project";
 const bundleId = "old-paper";
 const request = { projectId, bundleId, kind: "pdf" };
 const pdf = Buffer.from("%PDF-1.4\nexisting paper\n%%EOF");
 const upload = new ReadingUploadStaging(join(directory, "staging"));
 const { uploadId } = await upload.begin({ name: "paper.pdf" });
 for (const [index, block] of [pdf.subarray(0, 6), pdf.subarray(6)].entries()) {
  await upload.append({ uploadId, index, base64: block.toString("base64") });
 }
 const file = await upload.assemble({ uploadId });
 const pdfPath = join(directory, file.name);
 await writeFile(pdfPath, file.buffer);
 await upload.abort({ uploadId });
 const row = { id: bundleId, projectId, pdfPath, entryDir: directory, createdAt: "2025-01-01", updatedAt: "2025-01-01", extensionField: { persisted: true } };
 const records = { bundles: new Map([[bundleId, row]]), searches: new Map() };
 const service = {
  ...readerMethods, ...organizationMethods,
  table(name) {
   const rows = records[name];
   return { get: id => rows.get(id), put: (id, value) => rows.set(id, value), keys: () => rows.keys() };
  },
  ctx: { ibmCore: {
   requireProject: id => assert.equal(id, projectId),
   activity: { update() {} },
   bundleFile: async () => ({ buffer: await readFile(pdfPath), fileName: "paper.pdf" })
  } },
  ensureProjectWorkspace: async () => ({ path: directory }),
  withFolderLock: (_project, action) => action(),
  ensureBundleEntryLayout: async bundle => bundle
 };
 const ris = { projectId, fileName: "search.ris", base64: Buffer.from("TY  - JOUR\nTI  - Historical research paper\nDO  - 10.1000/example\nER  -\n").toString("base64") };
 const imported = await service.importSearchRis(ris);
 assert.equal(imported.run.results.length, 1);
 assert.equal((await service.importSearchRis(ris)).reused, true);
 const opened = await service.readerOpen(request);
 assert.equal(opened.format, "pdf");
 assert.deepEqual(Buffer.from(service.readerChunk({ ...request, lease: opened.lease }).base64, "base64"), pdf);
 service.readerClose({ ...request, lease: opened.lease });
 assert.throws(() => service.readerChunk({ ...request, lease: opened.lease }));
 const created = await service.translationCreate(request);
 assert.equal(created.translation.status, "queued");
 assert.equal((await service.translationCreate(request)).reused, true);
 const job = { ...request, translationId: created.translation.id };
 const waiting = await service.translationRead(job);
 assert.equal(waiting.ready, false);
 assert.equal(waiting.total, undefined);
 await assert.rejects(service.translationFinish(job), /准备尚未完成/);
 assert.deepEqual(paperSourceBundleSchema.parse(records.bundles.get(bundleId)).extensionField, row.extensionField);
 assert.equal((await service.translationCancel({ ...request, translationId: created.translation.id })).translation.status, "cancelled");
});
