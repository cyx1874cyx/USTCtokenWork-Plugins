import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LabNmrTasksService } from "../lib/tasks.js";

function previewService() {
	const service = Object.create(LabNmrTasksService.prototype);
	service.filePath = async (_projectId, path) => path;
	return service;
}

async function tempRoot(t) {
	const root = await mkdtemp(join(tmpdir(), "nmr-preview-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	return root;
}

async function writeFiles(files) {
	for (const [path, content] of Object.entries(files)) {
		await mkdir(join(path, ".."), { recursive: true });
		await writeFile(path, content);
	}
}

test("最终目录缺少预览时在任务目录内发现 proc/spectrum.pdf", async (t) => {
	const root = await tempRoot(t);
	const taskId = "nmr-task-fallback";
	const taskRoot = join(root, taskId);
	const finalDir = join(taskRoot, "final");
	const spectrumFile = join(finalDir, "H-FZY 1H NMR.mnova");
	const reportFile = join(taskRoot, "核磁分析报告.docx");
	await writeFiles({
		[spectrumFile]: "mnova",
		[reportFile]: "docx",
		[join(taskRoot, "proc", "spectrum.pdf")]: "TASK-SPECTRUM",
		[join(taskRoot, "diag2-molcheck", "prepared.pdf")]: "STALE-SPECTRUM"
	});
	const row = {
		id: taskId,
		artifacts: {
			spectrum: { path: spectrumFile },
			report: { path: reportFile }
		}
	};

	const preview = await previewService().findSpectrumPreview("proj-1", row);
	assert.equal(preview.fileName, "spectrum.pdf");
	assert.equal(preview.mime, "application/pdf");
	assert.equal(preview.buffer.toString("utf8"), "TASK-SPECTRUM");
});

test("最终目录已有 assigned.pdf 时优先返回该预览", async (t) => {
	const root = await tempRoot(t);
	const taskId = "nmr-task-primary";
	const taskRoot = join(root, taskId);
	const finalDir = join(taskRoot, "final");
	const spectrumFile = join(finalDir, "sample.mnova");
	await writeFiles({
		[spectrumFile]: "mnova",
		[join(taskRoot, "report.docx")]: "docx",
		[join(finalDir, "assigned.pdf")]: "ASSIGNED-PDF",
		[join(taskRoot, "proc", "spectrum.pdf")]: "PROC-PDF"
	});
	const row = {
		id: taskId,
		artifacts: {
			spectrum: { path: spectrumFile },
			report: { path: join(taskRoot, "report.docx") }
		}
	};

	const preview = await previewService().findSpectrumPreview("proj-1", row);
	assert.equal(preview.fileName, "assigned.pdf");
	assert.equal(preview.buffer.toString("utf8"), "ASSIGNED-PDF");
});

test("任务目录回退不会跨到其他任务目录抓取谱图", async (t) => {
	const root = await tempRoot(t);
	const taskId = "nmr-task-scope";
	const taskRoot = join(root, taskId);
	const finalDir = join(taskRoot, "final");
	const spectrumFile = join(finalDir, "sample.mnova");
	await writeFiles({
		[spectrumFile]: "mnova",
		[join(taskRoot, "report.docx")]: "docx",
		[join(root, "other-task", "proc", "spectrum.pdf")]: "OTHER-TASK"
	});
	const row = {
		id: taskId,
		artifacts: {
			spectrum: { path: spectrumFile },
			report: { path: join(taskRoot, "report.docx") }
		}
	};

	await assert.rejects(
		previewService().findSpectrumPreview("proj-1", row),
		/未找到标峰谱图预览文件/
	);
});
