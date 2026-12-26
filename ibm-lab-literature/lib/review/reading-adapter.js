/** 全文通用卡片和旧版章节定向提取共用宿主 llm，不创建 Agent 会话。 */
import { splitInput } from "./task-budget.js";
import { cachedCard, requestEvidence, sharedCard, withReadingRetries } from "./reading-card.js";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { atomicWrite } from "../tasks/shared.js";
import { convertDocumentWithMineruFallback } from "../mineru-client.js";
import { ReviewError } from "./contracts.js";

function cachedMarkdownPath(root, digest) {
	return root && /^[a-f0-9]{64}$/i.test(String(digest ?? ""))
		? join(root, "review-reading-cards", "md", `${digest}.md`)
		: null;
}

export class RealReadingAdapter {
	constructor(ctx, lab) {
		this.ctx = ctx;
		this.lab = lab;
	}

	/** 材料状态：区分摘要级与全文级；返回材料哈希供复用键与待复核判断。 */
	async getMaterial(projectId, paperId, paper) {
		const bundleId = paper?.bundleId;
		if (!bundleId) return { status: "missing", sourceLevel: "abstract", paperId };
		const bundle = this.lab.getBundle(bundleId);
		if (!bundle || bundle.projectId !== projectId) return { status: "missing", sourceLevel: "abstract", paperId };
		const workspaceRoot = this.ctx.ibmCore?.requireProject?.(projectId)?.workspacePath ?? null;
		const fallbackMd = cachedMarkdownPath(workspaceRoot, bundle.pdfSha256);
		const mdPath = bundle.paperMdPath && existsSync(bundle.paperMdPath)
			? bundle.paperMdPath
			: (fallbackMd && existsSync(fallbackMd) ? fallbackMd : null);
		const hasFulltext = Boolean(mdPath || (bundle.pdfPath && existsSync(bundle.pdfPath)));
		const status = bundle.pdfIntake?.status === "failed" ? "parse_failed"
			: hasFulltext ? "ready"
			: bundle.acquisitionStatus === "awaiting-pdf" ? "missing" : "ready";
		return {
			status,
			sourceLevel: hasFulltext ? "fulltext" : "abstract",
			paperId,
			bundleId,
			pdfPath: bundle.pdfPath ?? null,
			siPath: bundle.siPath ?? null,
			mdPath,
			siMdPath: bundle.siMdPath ?? null,
			materialHash: bundle.pdfSha256 ?? null,
			parseVersion: bundle.metadataExtractedAt ?? null
		};
	}

	/** 通用精读报告是否已完成（论文卡片文件存在即视为已读全文）。 */
	async isReadingReportReady(projectId, bundleId) {
		if (!bundleId) return false;
		const report = this.lab.listReadingReports(projectId).find(row => row.bundleId === bundleId);
		return Boolean(report?.paperCardPath && existsSync(report.paperCardPath));
	}

	/** 通用精读复用：同一 bundle 只建一个精读条目；内容是否就绪由报告状态判断。 */
	async ensureGeneralReading(projectId, { bundleId, materialHash, requirementsVersion }) {
		if (!bundleId) throw new ReviewError("MATERIAL_MISSING", "论文尚无全文条目，无法通用精读");
		const report = await this.lab.ensureReadingEntry(projectId, bundleId);
		const ready = Boolean(report.paperCardPath && existsSync(report.paperCardPath));
		return { readingResultId: report.id, reused: true, ready, materialHash, requirementsVersion };
	}

	async extractEvidence(projectId, { paper, sectionId, questions, sourceLevel, material, signal, readingResultId, review = null }) {
		signal?.throwIfAborted();
		const general = sectionId == null && sourceLevel === "fulltext";
		const root = this.ctx.ibmCore?.requireProject?.(projectId)?.workspacePath ?? null;
		const mdCachePath = cachedMarkdownPath(root, material?.materialHash);
		const mdPath = material?.mdPath && existsSync(material.mdPath)
			? material.mdPath
			: (mdCachePath && existsSync(mdCachePath) ? mdCachePath : null);
		let text = mdPath ? await readFile(mdPath, "utf8") : "";
		// 优先命中按 PDF SHA-256 缓存的通用精读卡片：仅当缓存明确记录 hasSi === false（不含补充材料来源）
		// 且当前材料也无 SI 时才短路跳过 PDF 转换；旧版无 provenance 缓存回退转换一次并补写 provenance。
		const hasSi = Boolean(material?.siMdPath && existsSync(material.siMdPath));
		if (!text.trim() && !hasSi && general && root && material?.materialHash) {
			const prior = await cachedCard(root, material.materialHash);
			if (prior?.hasSi === false && prior?.rows?.length) {
				return prior.rows.map(row => ({ ...row, paperId: paper.id, sectionId, sourceLevel }));
			}
		}
		// 浏览器捕获的 PDF 不经过上传识别。在精读槽内按需转换（配置了 MinerU 时优先走 MinerU，失败自动降级本地转换），并落盘缓存 Markdown 供后续定向原文补证复用。
		if (!text.trim() && sourceLevel === "fulltext" && material?.pdfPath && existsSync(material.pdfPath)) {
			const runtime = this.ctx.ibmRuntime;
			const result = await convertDocumentWithMineruFallback(material.pdfPath, {
				runtime,
				runtimeOptions: { venvPython: runtime.python(this.lab.config) },
				logger: this.ctx.logger,
				signal
			});
			if (!result.available || result.error) throw new ReviewError("PARSE_FAILED", result.error || "PDF 转换服务不可用");
			text = result.text?.trim();
			if (!text) throw new ReviewError("PARSE_FAILED", "PDF 未提取到正文，请检查是否需要 OCR");
			if (mdCachePath) {
				await atomicWrite(mdCachePath, Buffer.from(text, "utf8")).catch(() => { /* 缓存写盘失败不阻断精读 */ });
			}
		}
		if (!text.trim() && sourceLevel === "abstract") text = paper.abstract ?? "";
		if (!text.trim()) throw new ReviewError("MATERIAL_MISSING", "缺少可阅读的材料文本");
		if (sourceLevel === "fulltext" && material.siMdPath && existsSync(material.siMdPath)) {
			const si=(await readFile(material.siMdPath,"utf8")).trim();
			if(si) text+="\n【补充材料 SI】\n"+si.slice(0,15000);
		}
		const report = general && readingResultId && this.lab.getReadingReport?.(readingResultId);
		const note = report?.bundleId === material.bundleId && report?.paperCardPath
			? await readFile(report.paperCardPath, "utf8").catch(() => "") : "";
		const generate = async () => {
			const results = [];
			const input = general ? [] : questions;
			const size = 400000 - Buffer.byteLength(JSON.stringify([paper.title, input]));
			const chunks = splitInput(text, size);
			for (const markdown of chunks) {
				const run = () => withReadingRetries((active, attempt) => this.extractChunk(projectId, {
					paper, sectionId, questions: input, sourceLevel, markdown, note, signal: active, attempt, review
				}), signal);
				const rows = general && chunks.length > 1
					? await sharedCard({ root, text: markdown, generate: run, signal }) : await run();
				results.push(...rows);
			}
			return results;
		};
		const rows = general ? await sharedCard({ root, digest: material.materialHash, text, note, generate, signal, hasSi }) : await generate();
		return rows.map(row => ({ ...row, paperId: paper.id, sectionId, sourceLevel }));
	}

	async extractChunk(projectId, input) {
		return requestEvidence(this.ctx, input);
	}
}
