import { ReviewModal } from "./review-modal.js";
/**
 * iBM Lab 文献综述 — 本地 PDF 上传登记弹窗（UX-3 精简版）。
 *
 * 浏览器批量捕获与待下载文献清单已上提到「补齐文献」中央工具栏，本弹窗职责单一化为：
 * 选择或拖拽本地 PDF 文件批量上传并按 DOI/题名自动匹配到当前综述，秒开无全量列表加载。
 */
import { useCallback, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage } from "./review-api.js";

function fileToBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result ?? "").replace(/^data:[^;]+;base64,/, ""));
		reader.onerror = () => reject(reader.error ?? new Error(`读取文件失败：${file.name}`));
		reader.readAsDataURL(file);
	});
}

export function MaterialBacklogDialog({ review, api, notify, onClose, onRefresh }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [results, setResults] = useState([]);
	const [dropActive, setDropActive] = useState(false);
	const fileInput = useRef(null);

	const uploadFiles = useCallback(async (files) => {
		const list = [...(files ?? [])].filter((file) => /\.pdf$/i.test(file.name));
		if (busy) return;
		if (list.length === 0) {
			const msg = "请选择 PDF 文件";
			setError(msg);
			notify(msg);
			return;
		}
		setBusy(true);
		setError("");
		let ok = 0;
		let matched = 0;
		const failures = [];
		const nextResults = [];
		try {
			for (const file of list) {
				try {
					const base64 = await fileToBase64(file);
					const result = await api.uploadMaterial(review.id, { name: file.name, base64 });
					ok += 1;
					if (result?.paperId) matched += 1;
					if (result?.identityConflict) {
						const warn = `${file.name}：上传成功但题录冲突，需手动确认归属`;
						failures.push(warn);
						nextResults.push({ name: file.name, ok: true, detail: "题录待确认" });
					} else {
						nextResults.push({ name: file.name, ok: true, detail: result?.paperId ? "已自动匹配" : "已上传，等待匹配" });
					}
				} catch (uploadError) {
					const reason = reviewErrorMessage(uploadError);
					failures.push(`${file.name}：${reason}`);
					nextResults.push({ name: file.name, ok: false, detail: reason });
				}
			}
			setResults(nextResults);
			notify(`已上传 ${ok}/${list.length} 个 PDF${matched ? `，自动匹配 ${matched} 篇` : ""}${failures.length ? `；失败 ${failures.length} 个` : ""}`);
			if (failures.length) setError(failures.slice(0, 3).join("；"));
			await onRefresh?.();
		} finally {
			setBusy(false);
		}
	}, [api, busy, notify, onRefresh, review.id]);

	const onDrop = useCallback((event) => {
		event.preventDefault();
		setDropActive(false);
		void uploadFiles(event.dataTransfer?.files);
	}, [uploadFiles]);

	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "上传本地 PDF 文献", onClick: (event) => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog", style: { maxWidth: 620, width: "min(620px, 92vw)" } },
			h("div", { className: "ib-rw-dialog-head" },
				h("h3", null, "上传本地 PDF 文献"),
				h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, "×")),
			h("p", { className: "ib-rw-hint" },
				`批量选择或拖拽本地 PDF 到此处，系统会自动按 DOI 与题名匹配到当前综述（${review.title || review.id}）并启动解析；浏览器批量捕获与导出 DOI 请直接在「补齐文献」中央工具栏操作。`),
			h("input", {
				ref: fileInput, type: "file", accept: "application/pdf,.pdf", multiple: true, style: { display: "none" },
				onChange: (event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void uploadFiles(files); }
			}),
			h("div", {
				className: "ib-rw-dropzone",
				"data-active": dropActive ? "true" : undefined,
				onDragOver: (event) => { event.preventDefault(); setDropActive(true); },
				onDragLeave: () => setDropActive(false),
				onDrop,
				onClick: () => { if (!busy) fileInput.current?.click(); }
			}, busy ? "正在上传并登记 PDF…" : "点击选择或拖拽多个 PDF 文件到这里批量上传登记"),
			error ? h("div", { className: "ib-rw-error", role: "alert", style: { marginTop: 8 } }, error) : null,
			results.length > 0 && h("ul", { style: { margin: "10px 0 0", paddingLeft: 18, maxHeight: "28vh", overflow: "auto", fontSize: 12.5, lineHeight: 1.7 } },
				results.map((row, idx) => h("li", { key: idx },
					h("b", null, row.name), " — ",
					h("span", { style: { color: row.ok ? "var(--ib-ok, #2f5d50)" : "var(--ib-danger, #b42318)" } }, row.detail)))),
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy, onClick: () => fileInput.current?.click() }, busy ? "上传中…" : "选择本地 PDF"),
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"))));
}
