import { ReviewModal } from "./review-modal.js";
/**
 * iBM Lab 文献综述 — 缺失全文批量补全弹窗（B4）。
 *
 * 项目级汇总（跨全文综述）仍缺正文/补充材料的论文，提供三种批量入口：
 * 浏览器捕获（复用 manual_capture_browser_batch）、本地多选/拖拽上传（写入当前综述，
 * 解析进度沿用 PDF 入库任务）、摘要降级（标记 skipped/unavailable 并唤醒等待章节）。
 * 材料解析完成后的自动唤醒由领域服务负责，本组件只负责触发与刷新。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage } from "./review-api.js";

const STATUS_LABELS = Object.freeze({
	missing: "缺正文",
	matching: "待确认归属",
	uploading: "上传/解析中",
	ready: "已就绪",
	parse_failed: "解析失败",
	unavailable: "无法获取",
	skipped: "已摘要降级"
});

function fileToBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result ?? "").replace(/^data:[^;]+;base64,/, ""));
		reader.onerror = () => reject(reader.error ?? new Error(`读取文件失败：${file.name}`));
		reader.readAsDataURL(file);
	});
}

function StatusChip({ status }) {
	const tone = status === "ready" ? "ok" : status === "parse_failed" ? "danger" : status === "skipped" || status === "unavailable" ? "muted" : "warn";
	return h("span", { className: "ib-rw-chip", "data-tone": tone }, STATUS_LABELS[status] ?? status);
}

export function MaterialBacklogDialog({ review, api, notify, onClose, onRefresh }) {
	const [backlog, setBacklog] = useState(null);
	const [selected, setSelected] = useState(() => new Set());
	const [busy, setBusy] = useState("");
	const [error, setError] = useState("");
	const [dropActive, setDropActive] = useState(false);
	const [uploadTarget, setUploadTarget] = useState(null);
	const fileInput = useRef(null);

	const load = useCallback(async () => {
		try {
			const result = await api.materialBacklog(review.stage === "proposal" ? review.id : undefined);
			setBacklog(result);
			setError("");
			return result;
		} catch (loadError) {
			setError(reviewErrorMessage(loadError));
			return null;
		}
	}, [api, review.id, review.stage]);

	useEffect(() => { void load(); }, [load]);

	const items = backlog?.items ?? [];
	const selectedRows = useMemo(() => items.filter((item) => selected.has(item.key)), [items, selected]);
	const groups = backlog?.reviews ?? [];

	const toggle = useCallback((key) => {
		setSelected((old) => {
			const next = new Set(old);
			if (next.has(key)) next.delete(key); else next.add(key);
			return next;
		});
	}, []);

	const toggleAll = useCallback(() => {
		setSelected((old) => old.size === items.length ? new Set() : new Set(items.map((item) => item.key)));
	}, [items]);

	const capture = useCallback(async () => {
		if (busy) return;
		const bundleIds = [...new Set(selectedRows.map((row) => row.bundleId).filter(Boolean))];
		if (bundleIds.length === 0) { notify("所选文献都没有可捕获的出版社条目；请改用本地 PDF 上传"); return; }
		setBusy("capture");
		setError("");
		try {
			const result = await api.batchBrowserCapture(bundleIds);
			if (result?.needsBridge) { notify("浏览器捕获桥未就绪：请安装/启用文献捕获扩展并重启宿主后重试"); return; }
			if (!result?.ok) { notify(result?.error || "批量捕获失败"); return; }
			const batchItems = result.batch?.items ?? [];
			const skipped = result.batch?.skipped ?? [];
			const deferredCount = Number(result.batch?.deferredCount) || 0;
			const limit = Number(result.batch?.limit) || 200;
			window.open(result.handoffUrl, "_blank");
			notify(`已开始批量捕获 ${batchItems.length} 篇正文${skipped.length ? `（跳过 ${skipped.length} 篇）` : ""}${deferredCount > 0 ? `；单次上限 ${limit} 篇，剩余 ${deferredCount} 篇可在完成后继续` : ""}；完成后解析会自动唤醒等待章节`);
			await load();
		} catch (captureError) { setError(reviewErrorMessage(captureError)); }
		finally { setBusy(""); }
	}, [api, busy, load, notify, selectedRows]);

	const uploadFiles = useCallback(async (files, target = null) => {
		const list = [...(files ?? [])].filter((file) => /\.pdf$/i.test(file.name));
		if (busy) return;
		if (list.length === 0) { notify("请选择 PDF 文件"); return; }
		// 指定某一行时只接受一个文件：显式 paperId 才能命中摘要降级后的论文。
		const selectedFiles = target ? list.slice(0, 1) : list;
		setBusy("upload");
		setError("");
		let ok = 0;
		let matched = 0;
		const failures = [];
		try {
			for (const file of selectedFiles) {
				try {
					const base64 = await fileToBase64(file);
					// 指定行时写入该行所属综述（项目级清单可跨综述）；批量上传仍写当前综述。
					const result = await api.uploadMaterial(target?.reviewId ?? review.id, {
						name: file.name,
						base64,
						...(target ? { paperId: target.paperId } : {})
					});
					ok += 1;
					if (result?.paperId) matched += 1;
					if (result?.identityConflict) failures.push(`${file.name}：上传成功但题录与该论文不一致，需在「获取文献」中确认关联`);
				} catch (uploadError) {
					failures.push(`${file.name}：${reviewErrorMessage(uploadError)}`);
				}
			}
			notify(target
				? `已为「${target.title || target.paperId}」上传全文${failures.length ? "；请查看提示" : "，解析完成后自动替换摘要降级"}`
				: `已上传 ${ok}/${selectedFiles.length} 个 PDF${matched ? `，自动匹配 ${matched} 篇` : ""}${failures.length ? `；失败 ${failures.length} 个` : ""}`);
			if (failures.length) setError(failures.slice(0, 3).join("；"));
			await load();
			await onRefresh?.();
		} finally { setBusy(""); }
	}, [api, busy, load, notify, onRefresh, review.id]);

	const skipSelected = useCallback(async () => {
		if (busy || selectedRows.length === 0) return;
		setBusy("skip");
		setError("");
		try {
			const byReview = new Map();
			for (const row of selectedRows) {
				if (!byReview.has(row.reviewId)) byReview.set(row.reviewId, []);
				byReview.get(row.reviewId).push(row.paperId);
			}
			let skipped = 0;
			let woken = 0;
			for (const [reviewId, paperIds] of byReview) {
				const result = await api.batchSkipMaterials(reviewId, paperIds, { reason: "全文暂不可得，采用摘要级证据继续写作", skip: true });
				skipped += (result?.skippedPaperIds ?? []).length;
				woken += (result?.readyWorkPackageIds ?? []).length;
			}
			notify(`已摘要降级 ${skipped} 篇${woken ? `，唤醒 ${woken} 个等待章节` : ""}；后续获得全文后可再次上传覆盖`);
			setSelected(new Set());
			await load();
			await onRefresh?.();
		} catch (skipError) { setError(reviewErrorMessage(skipError)); }
		finally { setBusy(""); }
	}, [api, busy, load, notify, onRefresh, selectedRows]);

	const onDrop = useCallback((event) => {
		event.preventDefault();
		setDropActive(false);
		void uploadFiles(event.dataTransfer?.files);
	}, [uploadFiles]);

	const renderItem = (item) => h("label", { key: item.key, className: "ib-rw-source", style: { display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 6, cursor: "pointer" } },
		h("input", { type: "checkbox", checked: selected.has(item.key), onChange: () => toggle(item.key), style: { marginTop: 4 } }),
		h("div", { style: { flex: 1, minWidth: 0 } },
			h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
				h("b", { style: { fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "52%" }, title: item.title }, item.title || item.paperId),
				h(StatusChip, { status: item.materialStatus }),
				item.waitingWorkPackageIds.length ? h("span", { className: "ib-rw-chip", "data-tone": "warn" }, `等待章节 ${item.waitingWorkPackageIds.length}`) : null,
				item.bundleId ? h("span", { className: "ib-rw-chip", "data-tone": "muted" }, "可浏览器捕获") : null),
			h("div", { className: "ib-rw-source-meta", style: { marginTop: 2 } }, [item.journal, item.year, item.doi].filter(Boolean).join(" · ") || "缺少题录信息"),
			item.sections?.length ? h("div", { className: "ib-rw-source-zh" }, item.sections.map((section) => section.title).filter(Boolean).join(" / ")) : null,
			item.materialError ? h("div", { className: "ib-rw-source-zh", title: item.materialError }, item.materialError) : null),
		h("div", { style: { display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" } },
			item.sourceUrl ? h("a", { href: item.sourceUrl, target: "_blank", rel: "noreferrer", className: "ib-rw-link-btn", onClick: (event) => event.stopPropagation() }, "来源") : null,
			h("button", {
				type: "button", className: "ib-rw-link-btn", disabled: Boolean(busy),
				title: "为该论文上传 PDF，覆盖此前的摘要降级",
				onClick: (event) => { event.preventDefault(); event.stopPropagation(); setUploadTarget(item); fileInput.current?.click(); }
			}, "上传替换")));

	const renderGroup = (group) => h("section", { key: group.reviewId, style: { marginBottom: 10 } },
		h("div", { className: "ib-rp-outline-head", style: { marginTop: 0 } },
			h("b", null, group.title || group.reviewId),
			h("span", { className: "ib-rw-pane-sub" }, `${group.total} 篇 · 等待章节 ${group.waitingWorkPackageCount}`),
			group.reviewId === review.id ? h("span", { className: "ib-rw-chip", "data-tone": "ok" }, "当前综述") : null),
		group.items.map(renderItem));

	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "缺失全文批量补全", onClick: (event) => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog", style: { maxWidth: 900, width: "min(900px, 94vw)" } },
			h("div", { className: "ib-rw-dialog-head" },
				h("h3", null, "缺失全文批量补全"),
				h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, "×")),
			h("p", { className: "ib-rw-hint" },
				review.stage === "proposal" ? "请补齐纳入文献，解析完成后返回申请书点击「全文撰写」。" : `共 ${backlog?.total ?? 0} 篇待补全（当前综述 ${review.title || review.id}）；等待章节 ${backlog?.waitingWorkPackageCount ?? 0} 个。材料解析完成后章节工作包会自动置回 ready 并继续写作。`),
			h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "8px 0" } },
				h("button", {
					type: "button", className: "ib-rw-btn", "data-primary": true,
					disabled: Boolean(busy) || selectedRows.length === 0,
					title: selectedRows.length > 200 ? "单次最多批量捕获 200 篇，将自动先获取前 200 篇可捕获文献" : "通过浏览器扩展批量捕获所选文献正文（单次最多 200 篇）",
					onClick: () => void capture()
				}, busy === "capture"
					? "正在布防…"
					: (selectedRows.length > 200 ? `浏览器批量捕获（先取前 200 / ${selectedRows.length}）` : "浏览器批量捕获")),
				h("button", { type: "button", className: "ib-rw-btn", disabled: Boolean(busy), onClick: () => { setUploadTarget(null); fileInput.current?.click(); } }, busy === "upload" ? "上传中…" : "选择本地 PDF"),
				review.stage !== "proposal" && h("button", { type: "button", className: "ib-rw-btn", disabled: Boolean(busy) || selectedRows.length === 0, onClick: () => void skipSelected() }, busy === "skip" ? "处理中…" : "摘要降级（继续写作）"),
				h("button", { type: "button", className: "ib-rw-btn", disabled: Boolean(busy), onClick: () => void load() }, "刷新"),
				h("button", { type: "button", className: "ib-rw-mini-btn", disabled: items.length === 0, onClick: toggleAll }, selected.size === items.length ? "取消全选" : "全选")),
			h("input", {
				ref: fileInput, type: "file", accept: "application/pdf,.pdf", multiple: !uploadTarget, style: { display: "none" },
				onChange: (event) => { const files = Array.from(event.target.files ?? []); const target = uploadTarget; event.target.value = ""; setUploadTarget(null); void uploadFiles(files, target); }
			}),
			h("div", {
				className: "ib-rw-dropzone",
				"data-active": dropActive ? "true" : undefined,
				onDragOver: (event) => { event.preventDefault(); setDropActive(true); },
				onDragLeave: () => setDropActive(false),
				onDrop,
				onClick: () => { setUploadTarget(null); fileInput.current?.click(); }
			}, `拖拽 PDF 到这里批量上传（写入当前综述：${review.title || review.id}；按 DOI/题名自动匹配，解析进度见任务面板）`),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			items.length === 0
				? h("div", { className: "ib-rw-empty" }, backlog ? "当前没有缺失全文的论文，全部章节材料已就绪。" : "正在汇总缺失全文清单…")
				: h("div", { className: "ib-rw-links-scroll", style: { maxHeight: "46vh", marginTop: 8 } }, groups.map(renderGroup)),
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"))));
}
