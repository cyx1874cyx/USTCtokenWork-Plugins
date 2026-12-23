import { ReviewModal } from "./review-modal.js";
/**
 * iBM Lab 文献综述 — 全文统稿、引用完整性校验、多格式导出与章节退回重写（B6）。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { h, when } from "dsh-lab-agent/client-sdk";
import {
	EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_MIME, EXPORT_STATUS_LABELS,
	downloadBase64File, reviewErrorMessage
} from "./review-api.js";
import { sectionRevisionsFor, summarizeFulltextIntegration } from "./fulltext-integrate-model.js";
import { modelRoutingSummary } from "./review-model-config.js";

const SUGGESTION_SECTIONS = Object.freeze([
	{ key: "citation", label: "引用与证据校验", tone: "danger" },
	{ key: "bibliography", label: "书目信息缺失", tone: "warn" },
	{ key: "gap", label: "未解决证据缺口报告", tone: "warn" },
	{ key: "unwritten", label: "待写作章节", tone: "muted" }
]);

/**
 * 右栏「审阅与修订历史」卡片：展示章节修订历史（保留所有 revisions）与局部退回重写入口。
 */
export function SectionReviewCard({ review, chapter, revisions, workPackage, api, notify, onRefresh }) {
	const [rejectOpen, setRejectOpen] = useState(false);
	const [feedback, setFeedback] = useState("");
	const [busy, setBusy] = useState(false);
	const [showAll, setShowAll] = useState(false);

	const history = useMemo(() => sectionRevisionsFor(revisions, chapter?.id), [revisions, chapter?.id]);
	const rejections = Array.isArray(chapter?.rejectionHistory) ? [...chapter.rejectionHistory].reverse() : [];
	const visibleHistory = showAll ? history : history.slice(0, 3);
	const isRunning = workPackage?.status === "running";
	const canReject = Boolean(review && chapter && workPackage && !isRunning);

	useEffect(() => {
		setRejectOpen(false);
		setFeedback("");
		setShowAll(false);
	}, [chapter?.id]);

	const submitReject = async () => {
		const trimmed = feedback.trim();
		if (!trimmed || busy || !canReject) return;
		setBusy(true);
		try {
			await api.rejectSection(review.id, { sectionId: chapter.id, feedback: trimmed });
			setFeedback("");
			setRejectOpen(false);
			notify(`已将「${chapter.title}」退回重写，原有 ${history.length} 条修订历史已完整保留`);
			await onRefresh?.();
		} catch (error) {
			notify(reviewErrorMessage(error));
		} finally {
			setBusy(false);
		}
	};

	return h("section", { className: "ib-rw-links-section ib-rw-revcard", "aria-label": "章节审阅与修订历史" },
		h("div", { className: "ib-rw-links-title-row" },
			h("h3", { className: "ib-rw-links-title" }, "审阅与修订历史", h("span", { className: "ib-rw-count" }, history.length)),
			h("button", {
				type: "button",
				className: "ib-rw-mini-btn",
				disabled: !canReject || busy,
				title: isRunning ? "当前章节正在撰写中，请待本轮结束后退回" : "保留现有修订历史，附修改意见退回子智能体重写本章节",
				onClick: () => setRejectOpen(open => !open)
			}, rejectOpen ? "收起" : "退回重写")),
		rejectOpen ? h("div", { className: "ib-rw-reject-box" },
			h("textarea", {
				className: "ib-rw-reject-input",
				rows: 3,
				value: feedback,
				placeholder: "请填写具体修订意见（如补充对比维度、修正论断口径、补引某篇文献等）…",
				disabled: busy,
				onChange: event => setFeedback(event.target.value)
			}),
			h("div", { className: "ib-rw-reject-actions" },
				h("span", { className: "ib-rw-reject-hint" }, "退回后保留全部修订历史，仅重跑本章节"),
				h("button", { type: "button", className: "ib-rw-btn", disabled: busy, onClick: () => { setRejectOpen(false); setFeedback(""); } }, "取消"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy || !feedback.trim(), onClick: () => void submitReject() }, busy ? "提交中…" : "确认退回"))) : null,
		history.length === 0
			? h("div", { className: "ib-rw-empty" }, "本章节尚未生成正文版本。")
			: h("div", { className: "ib-rw-rev-list" },
				visibleHistory.map(row => h("div", { key: row.id, className: "ib-rw-rev-item" },
					h("div", { className: "ib-rw-rev-head" },
						h("span", { className: "ib-rw-rev-ver" }, `v${row.version}`),
						h("span", { className: "ib-rw-chip", "data-tone": row.authorType === "human" ? "ok" : "run" }, row.authorLabel),
						row.stale ? h("span", { className: "ib-rw-chip", "data-tone": "warn" }, "待更新") : null,
						row.createdAt ? h("span", { className: "ib-rw-rev-time" }, when(row.createdAt)) : null),
					h("div", { className: "ib-rw-rev-msg", title: row.message }, row.message))),
				history.length > 3 ? h("button", {
					type: "button", className: "ib-rw-link-btn", onClick: () => setShowAll(flag => !flag)
				}, showAll ? "收起历史" : `查看全部 ${history.length} 条修订历史`) : null),
		rejections.length > 0 ? h("div", { className: "ib-rw-rej-log" },
			h("div", { className: "ib-rw-rej-log-title" }, `最近退回意见（${rejections.length}）`),
			rejections.slice(0, 2).map(item => h("div", { key: item.id, className: "ib-rw-rej-entry" },
				h("span", { className: "ib-rw-rej-text" }, item.feedback),
				item.at ? h("span", { className: "ib-rw-rev-time" }, when(item.at)) : null))) : null);
}

/**
 * 全文统稿、引用完整性校验与多格式导出弹窗（B6）。
 */
export function IntegrationExportDialog({ review, revisions, chapters, submitted, outlineVersion, api, notify, onRefresh, onOpenModelConfig, onClose }) {
	const [formats, setFormats] = useState(() => new Set(["markdown", "docx", "ris", "bibtex"]));
	const [integrating, setIntegrating] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [retryingFormat, setRetryingFormat] = useState("");
	const [error, setError] = useState("");
	const [latestOutcome, setLatestOutcome] = useState(null);
	const [exportRows, setExportRows] = useState([]);
	const [template, setTemplate] = useState(null);
	const [loadingTemplate, setLoadingTemplate] = useState(false);
	const importTemplate = event => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		setError("");
		setTemplate(null);
		if (!/\.docx$/i.test(file.name) || !file.size || file.size > 8 * 1024 * 1024) {
			setError("请选择 8 MB 以内的 DOCX 模板，旧版 .doc 请先用 Word 另存为 .docx。");
			return;
		}
		const reader = new FileReader();
		reader.onload = () => setTemplate({ name:file.name, data:String(reader.result).split(",")[1] });
		reader.onerror = () => setError("读取模板失败，请重新选择。");
		reader.onloadend = () => setLoadingTemplate(false);
		setLoadingTemplate(true);
		reader.readAsDataURL(file);
	};
	const [historyExports, setHistoryExports] = useState([]);
	const [downloadingId, setDownloadingId] = useState("");

	const summary = useMemo(() => {
		const mergedRevisions = latestOutcome?.revisionRow
			? [latestOutcome.revisionRow, ...(Array.isArray(revisions) ? revisions.filter(row => row.id !== latestOutcome.revisionRow.id) : [])]
			: revisions;
		const effectiveReviewRevision = Number.isFinite(review?.revision) && Number.isFinite(latestOutcome?.revision)
			? Math.max(review.revision, latestOutcome.revision)
			: (review?.revision ?? latestOutcome?.revision ?? null);
		return summarizeFulltextIntegration({
			revisions: mergedRevisions,
			chapters,
			submitted,
			outlineVersion: outlineVersion ?? review?.outlineVersion ?? null,
			reviewRevision: effectiveReviewRevision
		});
	}, [latestOutcome, revisions, chapters, submitted, outlineVersion, review?.outlineVersion, review?.revision]);

	const loadHistory = useCallback(async () => {
		try {
			const res = await api.listExports(review.id);
			setHistoryExports((res.exports ?? []).slice(0, 8));
		} catch { /* 导出历史加载失败不阻断操作 */ }
	}, [api, review.id]);

	useEffect(() => { void loadHistory(); }, [loadHistory]);

	const toggleFormat = format => setFormats(old => {
		const next = new Set(old);
		if (next.has(format)) next.delete(format);
		else next.add(format);
		return next;
	});

	const downloadRecord = async row => {
		if (!row?.exportId && !row?.id) return;
		const exportId = row.exportId ?? row.id;
		setDownloadingId(exportId);
		try {
			const file = await api.downloadExport(review.id, exportId);
			downloadBase64File(file.fileName, EXPORT_MIME[row.format], file.data);
		} catch (downloadError) {
			notify(reviewErrorMessage(downloadError));
		} finally {
			setDownloadingId("");
		}
	};

	const runIntegrate = async (targeted = false) => {
		if (integrating || exporting) return null;
		setIntegrating(targeted ? "targeted" : "editorial");
		setError("");
		try {
			const outcome = targeted
				? await api.integrate(review.id, Math.max(latestOutcome?.revision ?? 0, review.revision), summary.revisionId)
				: await api.integrate(review.id);
			setLatestOutcome(outcome);
			notify(`${targeted ? "定向返修" : "全文统稿"}完成：已整合 ${outcome.sectionCount} 章、${outcome.bibliographyCount} 条去重参考文献`);
			await onRefresh?.();
			return outcome;
		} catch (integrateError) {
			const message = reviewErrorMessage(integrateError);
			setError(message);
			notify(message);
			if (targeted) await onRefresh?.();
			return null;
		} finally {
			setIntegrating(false);
		}
	};

	const runExport = async () => {
		if (exporting || integrating || formats.size === 0) return;
		setExporting(true);
		setError("");
		setExportRows([]);
		try {
			let revisionId = summary.revisionId;
			if (!summary.hasIntegrated || summary.stale) {
				const integrated = await api.integrate(review.id);
				setLatestOutcome(integrated);
				revisionId = integrated.revisionId;
				await onRefresh?.();
			}
			const outcome = await api.exportReview(review.id, { revisionId, formats: [...formats], journalTemplate: formats.has("docx") ? template?.data : undefined });
			const rows = outcome.exports ?? [];
			setExportRows(rows);
			for (const row of rows) {
				if (row.status !== "succeeded") continue;
				await downloadRecord(row);
			}
			await loadHistory();
			if ((outcome.failed ?? []).length) notify(`部分格式导出失败：${outcome.failed.join("、")}，可点击对应行重试`);
			else notify("多格式导出完成，文件已开始下载");
		} catch (exportError) {
			setError(reviewErrorMessage(exportError));
		} finally {
			setExporting(false);
		}
	};

	const retrySingleFormat = async row => {
		if (!row?.format || retryingFormat || exporting) return;
		setRetryingFormat(row.format);
		setError("");
		try {
			const outcome = await api.exportReview(review.id, { revisionId: row.revisionId ?? summary.revisionId, formats: [row.format], journalTemplate: row.format === "docx" ? template?.data : undefined });
			const updated = outcome.exports?.[0];
			if (updated) {
				setExportRows(prev => prev.map(item => item.format === row.format ? updated : item));
				if (updated.status === "succeeded") {
					await downloadRecord(updated);
					notify(`${EXPORT_FORMAT_LABELS[row.format] ?? row.format} 重试导出成功`);
				} else {
					notify(`${EXPORT_FORMAT_LABELS[row.format] ?? row.format} 重试仍失败：${updated.error?.message ?? "请稍后重试"}`);
				}
			}
			await loadHistory();
		} catch (retryError) {
			setError(reviewErrorMessage(retryError));
		} finally {
			setRetryingFormat("");
		}
	};

	const integrity = summary.citationIntegrity;
	const modelSummary = modelRoutingSummary(review);
	const isV2 = modelSummary.version === "v2";
	const current = latestOutcome?.revisionRow?.id === summary.revisionId && latestOutcome?.revisionRow
		|| revisions?.find(row => row.id === summary.revisionId);
	const acceptance = current?.audit?.find(item=>item.chapter==="全文验收");
	const outstanding = acceptance?.checks?.flatMap(c=>c.issues).length ?? 0;
	const missing = Math.max(current?.unwrittenSectionIds?.length ?? 0,
		current?.blocks?.filter(b=>/本节待人工核对引文|原文见分章原稿/.test(b.text)).length ?? 0);

	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "全文统稿与导出", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" },
				h("h3", null, "全文统稿与多格式导出"),
				h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, "✕")),
			h("div", { className: "ib-rw-int-card" },
				h("div", { className: "ib-rw-int-head" },
					h("div", { className: "ib-rw-int-title" },
						h("b", null, summary.hasIntegrated ? (missing ? "统稿正文待补" : summary.stale ? "章节已更新，建议重新统稿" : "全文统稿已就绪") : "尚未执行全文统稿"),
						h("span", { className: "ib-rw-chip", "data-tone": !summary.hasIntegrated ? "muted" : summary.stale ? "warn" : "ok" },
							!summary.hasIntegrated ? "待统稿" : summary.stale ? "需重新统稿" : "已同步"),
						integrity ? h("span", { className: "ib-rw-chip", "data-tone": integrity.passed ? "ok" : "danger" },
							integrity.passed ? `引用校验通过 [1]..[${integrity.bibliographyCount}]` : "存在引用完整性告警") : null),
					acceptance && current.quality?.narrative && h("button", {
						type: "button", className: "ib-rw-btn", "data-primary": true, disabled: !!integrating || exporting,
						title: "从当前统稿和终审意见继续，保留原稿、分节稿与已有缓存",
						onClick: () => void runIntegrate(true)
					}, integrating === "targeted" ? "返修中…" : "定向返修"),
					h("button", {
						type: "button", className: "ib-rw-btn", disabled: integrating || exporting || (!isV2 && summary.submittedChapterCount === 0),
						onClick: () => void runIntegrate()
					}, integrating === "editorial" ? "统稿中…" : (isV2 ? (summary.hasIntegrated ? "按 v2 重新统稿" : "按 v2 蓝图生成全文") : (summary.hasIntegrated ? "重新统稿" : "立即统稿")))),
				h("div", { className: "ib-rw-int-meta" },
					h("span", { className: "ib-rw-chip", "data-tone": isV2 ? "ok" : "muted" }, modelSummary.versionLabel),
					h("span", null, `强模型：${modelSummary.architectLabel}`),
					h("span", null, `普通模型：${modelSummary.workerLabel}`),
					onOpenModelConfig ? h("button", { type: "button", className: "ib-rw-mini-btn", disabled: !!integrating || exporting, onClick: onOpenModelConfig }, "配置模型") : null),
				h("div", { className: "ib-rw-int-meta" },
					h("span", null, `已提交章节 ${summary.submittedChapterCount}/${summary.totalChapterCount}`),
					summary.hasIntegrated ? h("span", null, `去重参考文献 ${summary.bibliographyCount} 条`) : null,
					missing > 0 && h("span", { className:"ib-rw-chip", "data-tone":"warn" }, "正文待补 "+missing+" 节"),
					acceptance && h("span", null, "终审意见 "+outstanding+" 条"),
					summary.createdAt ? h("span", null, `最近统稿 ${when(summary.createdAt)}`) : null),
				summary.frontMatter.length > 0 ? h("div", { className: "ib-rw-int-fm" },
					summary.frontMatter.map(part => h("span", { key: part.key, className: "ib-rw-chip", "data-tone": part.status === "generated" ? "ok" : "warn" }, `${part.label}：${part.statusLabel}`))) : null),
			summary.hasIntegrated ? h("div", { className: "ib-rw-int-report" },
				h("div", { className: "ib-rw-int-report-head" },
					h("b", null, "引用完整性与未解决缺口报告"),
					h("span", { className: "ib-rw-hint" }, summary.suggestions.length === 0 ? "未发现引用、书目或证据缺口。" : `共 ${summary.suggestions.length} 条提示（不阻断导出，可按需退回章节修订）`)),
				summary.suggestions.length > 0 ? h("div", { className: "ib-rw-int-groups" },
					SUGGESTION_SECTIONS.map(group => {
						const items = summary.groupedSuggestions[group.key] ?? [];
						if (items.length === 0) return null;
						return h("div", { key: group.key, className: "ib-rw-int-group" },
							h("div", { className: "ib-rw-int-group-head" },
								h("span", { className: "ib-rw-chip", "data-tone": group.tone }, `${group.label} · ${items.length}`)),
							h("ul", { className: "ib-rw-int-list" },
								items.slice(0, 6).map((item, idx) => h("li", { key: `${group.key}-${idx}` }, item.message)),
								items.length > 6 ? h("li", { className: "ib-rw-int-more" }, `其余 ${items.length - 6} 条已省略`) : null));
					})) : null) : null,
			h("div", { className: "ib-rw-int-export" },
				h("p", { className: "ib-rw-hint" }, "选择导出格式（四格式绑定同一固定全文版本与去重书目，单格式失败可独立重试）："),
				h("div", { className: "ib-rw-format-grid" }, EXPORT_FORMATS.map(format =>
					h("label", { key: format, className: "ib-rw-check", "data-on": formats.has(format) ? "true" : undefined },
						h("input", { type: "checkbox", checked: formats.has(format), onChange: () => toggleFormat(format) }),
						h("span", null, EXPORT_FORMAT_LABELS[format] ?? format)))),
				formats.has("docx") && h("div", { className:"ib-rw-hint" },
					h("label", { className:"ib-rw-btn" }, loadingTemplate ? "正在读取…" : template ? "更换期刊模板" : "导入期刊模板",
						h("input", { type:"file", hidden:true, accept:".docx", disabled:loadingTemplate || integrating || exporting || !!retryingFormat, onChange:importTemplate })),
					template ? h("span", null, " ", template.name, " ", h("button", { type:"button", className:"ib-rw-mini-btn", disabled:exporting || integrating || !!retryingFormat, onClick:()=>setTemplate(null) }, "移除")) : " 可选 · DOCX ≤ 8 MB",
					h("p", null, "仅用于本次 Word 排版，读取页面设置与段落样式。旧版 DOC 请先另存为 DOCX。图位仅导出题注。")),
				error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
				exportRows.length > 0 ? h("div", { className: "ib-rw-export-results" }, exportRows.map(row =>
					h("div", { key: row.exportId, className: "ib-rw-export-row", "data-status": row.status },
						h("span", null, EXPORT_FORMAT_LABELS[row.format] ?? row.format),
						h("div", { className: "ib-rw-export-row-right" },
							h("span", { className: "ib-rw-chip", "data-tone": row.status === "succeeded" ? "ok" : "danger" }, row.status === "succeeded" ? "已下载" : (row.error?.message || "失败")),
							row.status === "succeeded"
								? h("button", { type: "button", className: "ib-rw-mini-btn", disabled: downloadingId === row.exportId, onClick: () => void downloadRecord(row) }, "重新下载")
								: h("button", { type: "button", className: "ib-rw-mini-btn", disabled: retryingFormat === row.format, onClick: () => void retrySingleFormat(row) }, retryingFormat === row.format ? "重试中…" : "重试"))))) : null),
			historyExports.length > 0 ? h("details", { className: "ib-rw-export-history" },
				h("summary", null, `历史导出记录（${historyExports.length}）`),
				h("div", { className: "ib-rw-export-results" }, historyExports.map(row =>
					h("div", { key: row.id, className: "ib-rw-export-row", "data-status": row.status },
						h("span", null, `${EXPORT_FORMAT_LABELS[row.format] ?? row.format} · ${when(row.createdAt)}`),
						h("div", { className: "ib-rw-export-row-right" },
							h("span", { className: "ib-rw-chip", "data-tone": row.status === "succeeded" ? "ok" : row.status === "failed" ? "danger" : "muted" }, EXPORT_STATUS_LABELS[row.status] ?? row.status),
							row.status === "succeeded" ? h("button", { type: "button", className: "ib-rw-mini-btn", disabled: downloadingId === row.id, onClick: () => void downloadRecord(row) }, "下载") : null))))) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"),
				h("button", {
					type: "button", className: "ib-rw-btn", "data-primary": true,
					disabled: loadingTemplate || exporting || integrating || formats.size === 0 || summary.submittedChapterCount === 0,
					onClick: () => void runExport()
				}, exporting ? "正在导出…" : (summary.hasIntegrated && !summary.stale ? "一键导出" : "统稿并导出")))));
}
