import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readerMethods } from "../lib/tasks/reader.js";

test("readerMaterials exposes review state for report and PPT previews", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "reader-review-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const docxPath = join(root, "report.docx");
	const pptxPath = join(root, "deck.pptx");
	await mkdir(root, { recursive: true });
	await writeFile(docxPath, "docx");
	await writeFile(pptxPath, "pptx");
	const bundle = { id: "bundle-1", projectId: "project-1", translations: [] };
	const reports = new Map([["report-1", {
		id: "report-1", projectId: "project-1", bundleId: bundle.id, docxPath,
		status: "under-review", review: { status: "pending" }
	}]]);
	const presentations = new Map([["ppt-1", {
		id: "ppt-1", projectId: "project-1", reportId: "report-1", pptxPath,
		status: "succeeded", review: { status: "approved" }
	}]]);
	const tables = { reports, presentations };
	const service = {
		...readerMethods,
		readerBundle: () => bundle,
		table: (name) => ({
			keys: () => tables[name].keys(),
			get: (id) => tables[name].get(id)
		}),
		ctx: { ibmCore: { listPresentationsForReport: (id) => [...presentations.values()].filter((row) => row.reportId === id) } }
	};
	const { materials } = await service.readerMaterials({ projectId: "project-1", bundleId: bundle.id });
	const report = materials.find((row) => row.officeKind === "docx");
	const ppt = materials.find((row) => row.officeKind === "pptx");
	assert.equal(report.status, "under-review");
	assert.equal(report.reviewStatus, "pending");
	assert.equal(report.path, undefined);
	assert.equal(ppt.status, "succeeded");
	assert.equal(ppt.reviewStatus, "approved");
	assert.equal(ppt.path, undefined);
});

test("文献阅读器为精读报告与 PPT 提供审核确认并调用现有审核接口", async () => {
	const packageRoot = fileURLToPath(new URL("..", import.meta.url));
	const ui = await readFile(join(packageRoot, "client", "src", "reader", "reader-pdf-ui.js"), "utf8");
	assert.match(ui, /审核确认/);
	assert.match(ui, /审核已完成/);
	assert.match(ui, /确认完成审核/);
	assert.match(ui, /tasks_review_details/);
	assert.match(ui, /tasks_report_review/);
	assert.match(ui, /tasks_presentation_review/);
	assert.match(ui, /decision:'approved'/);
	const bundle = await readFile(join(packageRoot, "client", "index.js"), "utf8");
	assert.ok(bundle.includes("审核确认"));
	assert.ok(bundle.includes("审核已完成"));
	assert.ok(bundle.includes("确认完成审核"));
});
