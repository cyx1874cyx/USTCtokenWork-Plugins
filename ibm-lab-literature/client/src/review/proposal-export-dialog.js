import { ReviewModal } from "./review-modal.js";
import { useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_MIME, downloadBase64File, reviewErrorMessage } from "./review-api.js";

export function ProposalExportDialog({ review, proposal, api, notify, onClose }) {
	const [formats, setFormats] = useState(new Set(["docx", "markdown"]));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [results, setResults] = useState([]);
	const [attachBusy, setAttachBusy] = useState(false);
	const [attachError, setAttachError] = useState("");
	const [attachedId, setAttachedId] = useState(proposal?.attachedDocxExportId ?? null);
	const toggle = format => setFormats(old => { const next = new Set(old); if (next.has(format)) next.delete(format); else next.add(format); return next; });
	const attachDocx = file => {
		if (!file || attachBusy) return;
		if (file.size > 20 * 1024 * 1024) { setAttachError("DOCX 文件超过 20MB 上限"); return; }
		setAttachBusy(true); setAttachError("");
		const reader = new FileReader();
		reader.onload = async () => {
			try {
				const dataBase64 = String(reader.result ?? "").split(",")[1] ?? "";
				const outcome = await api.attachProposalDocx(review.id, { proposalId: proposal?.id, fileName: file.name, dataBase64 });
				setAttachedId(outcome?.exportId ?? null);
				notify("自定义版式 DOCX 已挂载到申请书（不改动申请书内容）");
			} catch (attachErr) { setAttachError(reviewErrorMessage(attachErr)); }
			finally { setAttachBusy(false); }
		};
		reader.onerror = () => { setAttachError("文件读取失败"); setAttachBusy(false); };
		reader.readAsDataURL(file);
	};
	const downloadAttached = async () => {
		if (!attachedId) return;
		try {
			const file = await api.downloadExport(review.id, attachedId);
			downloadBase64File(file.fileName, EXPORT_MIME.docx, file.data);
		} catch (downloadError) { notify(reviewErrorMessage(downloadError)); }
	};
	const run = async () => {
		if (busy || formats.size === 0) return;
		setBusy(true); setError(""); setResults([]);
		try {
			const outcome = await api.exportProposal(review.id, { proposalId: proposal?.id, formats: [...formats] });
			const rows = outcome.exports ?? [];
			setResults(rows);
			for (const row of rows) {
				if (row.status !== "succeeded") continue;
				try {
					const file = await api.downloadExport(review.id, row.exportId);
					downloadBase64File(file.fileName, EXPORT_MIME[row.format], file.data);
				} catch (downloadError) { notify(reviewErrorMessage(downloadError)); }
			}
			if ((outcome.failed ?? []).length) notify(`部分格式导出失败：${outcome.failed.join("、")}（可重试，仅重导出）`);
			else notify("申请书导出完成，文件已开始下载");
		} catch (exportError) { setError(reviewErrorMessage(exportError)); }
		finally { setBusy(false); }
	};
	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "导出申请书", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "导出综述申请书"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, "×")),
			h("p", { className: "ib-rw-hint" }, "导出当前申请书（九段式表单：选题论证、详细大纲、统一编号参考文献；书目=章节引用并集，延伸阅读为显式列表）。有版式模板时按契约渲染并随导出落 proposal-contract.json。重试只重新导出，不重新检索。"),
			h("div", { className: "ib-rw-format-grid" }, EXPORT_FORMATS.map(format =>
				h("label", { key: format, className: "ib-rw-check", "data-on": formats.has(format) ? "true" : undefined },
					h("input", { type: "checkbox", checked: formats.has(format), onChange: () => toggle(format) }),
					h("span", null, EXPORT_FORMAT_LABELS[format] ?? format)))),
			review.stage === "proposal" && h("div", { className: "ib-rp-attach" },
				h("span", { className: "ib-rp-field-label" }, "自定义版式 DOCX"),
				h("p", { className: "ib-rw-hint" }, "按你自己的模板改好申请书后上传挂载（≤20MB，仅记录为导出产物，不改动申请书内容）。"),
				h("div", { className: "ib-rw-dialog-actions" },
					h("label", { className: "ib-rw-btn", "data-disabled": attachBusy ? "true" : undefined },
						attachBusy ? "挂载中…" : "选择 DOCX 上传",
						h("input", { type: "file", accept: ".docx", style: { display: "none" }, disabled: attachBusy, onChange: event => { const file = event.target.files?.[0]; event.target.value = ""; attachDocx(file); } })),
					attachedId ? h("button", { type: "button", className: "ib-rw-btn", onClick: () => void downloadAttached() }, "下载已挂载 DOCX") : null),
				attachError ? h("div", { className: "ib-rw-error", role: "alert" }, attachError) : null),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			results.length ? h("div", { className: "ib-rw-export-results" }, results.map(row =>
				h("div", { key: row.exportId, className: "ib-rw-export-row", "data-status": row.status },
					h("span", null, EXPORT_FORMAT_LABELS[row.format] ?? row.format),
					h("span", { className: "ib-rw-chip", "data-tone": row.status === "succeeded" ? "ok" : "danger" }, row.status === "succeeded" ? "已下载" : "失败")))) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy || formats.size === 0, onClick: () => void run() }, busy ? "正在导出…" : "导出并下载"))));
}
