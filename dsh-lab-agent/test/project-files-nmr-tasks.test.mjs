import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ProjectFileStore } from "../lib/core/project-files.js";

test("ProjectFileStore.parse accepts lab_nmr.tasks written by @ibm-lab/nmr and preserves journalData/cancelled simulationJob", async () => {
	const dir = await mkdtemp(join(tmpdir(), "ibm-project-nmr-"));
	const file = join(dir, "demo.ibmproject");
	const now = new Date().toISOString();
	try {
		const doc = {
			format: "ibm-lab-project",
			version: 1,
			project: {
				id: "proj-demo",
				projectUid: "00000000-0000-4000-8000-000000000001",
				name: "Demo Project",
				slug: "demo-project",
				workspacePath: dir,
				projectFilePath: file,
				createdAt: now,
				updatedAt: now
			},
			domains: {
				lab_tasks: { version: 0, tables: {} },
				lab_nmr: {
					version: 0,
					tables: {
						nmr_datasets: [],
						tasks: [
							[
								"nmr-1",
								{
									id: "nmr-1",
									projectId: "proj-demo",
									kind: "nmr",
									title: "Compound 1",
									date: "2026-12-08",
									status: "draft",
									instructions: "Run NMR",
									simulationJob: {
										id: "sim-1",
										status: "cancelled",
										parameters: { fieldMHz: 400 }
									},
									journalData: {
										nucleus: "1H",
										solvent: "CDCl3",
										peaks: [{ shiftPpm: 7.26, multiplicity: "s", integral: 1 }]
									},
									createdAt: now,
									updatedAt: now
								}
							]
						]
					}
				}
			}
		};
		await writeFile(file, JSON.stringify(doc, null, 2), "utf8");
		const store = new ProjectFileStore();
		const parsed = await store.parse(file);
		assert.equal(parsed.document.domains.lab_nmr.tables.tasks.length, 1);
		const [, row] = parsed.document.domains.lab_nmr.tables.tasks[0];
		assert.equal(row.id, "nmr-1");
		assert.equal(row.simulationJob.status, "cancelled");
		assert.equal(row.journalData.nucleus, "1H");

		// Truly unknown tables are still rejected.
		doc.domains.lab_nmr.tables.bogus_table = [];
		await writeFile(file, JSON.stringify(doc, null, 2), "utf8");
		await assert.rejects(() => store.parse(file), /工程文件包含未知的数据表/);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
