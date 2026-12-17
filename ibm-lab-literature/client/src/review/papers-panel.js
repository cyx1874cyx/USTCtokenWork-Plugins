/**
 * iBM Lab 文献综述 — 待获取文献（M10-04 / M04 / M05，批次 D）。
 *
 * 单一视图「待获取文献」：共享文献池与待下载清单的并集（按 paperId 去重，待下载条目
 * 排在前）。卡片只呈现智能体已筛选的文献信息（标题、中文标题、摘要、年份/期刊、
 * 章节标签、获取理由）。勾选沿用检索条目逻辑（单击单选、Ctrl/⌘ 多选、Shift 范围选、
 * 表头全选），顶部「加入精读」把勾选文献登记进文献精读（只登记占位条目，绝不自动下载全文）。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { SELECTION_LABELS, isRevisionConflict, reviewErrorMessage } from "./review-api.js";

const SELECTION_TONE = { pending: "muted", included: "ok", excluded: "muted", priority: "run" };

function FolderArrowIcon() {
	return h("svg", {
		width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
		strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true
	},
		h("path", { d: "M3 17l6-6 4 4 7-9" }),
		h("path", { d: "M14 6h7v7" }));
}

function BrowserBatchIcon() {
	return h("svg", {
		width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
		strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true
	},
		h("path", { d: "M12 3v12" }),
		h("path", { d: "M7 10l5 5 5-5" }),
		h("path", { d: "M4 19h16" }));
}

function bridgeErrorNotice(bridge) {
	if (bridge?.installError) return `浏览器捕获桥注册失败：${bridge.installError}`;
	if (bridge?.reason === "unsupported-platform") return "浏览器捕获目前仅支持 Windows";
	if (bridge?.reason === "node-missing") return "未找到 Node 运行时，无法启用浏览器捕获";
	return "浏览器捕获桥尚未就绪，请先安装并启用 iBM Lab 文献捕获浏览器扩展";
}

export function PapersPanel({ review, api, notify, sections = [], onRefresh, downloadOnly = false, downloadSnapshot }) {
	const [papers, setPapers] = useState([]);
	const [download, setDownload] = useState({ items: [], total: 0, waitingWorkPackageIds: [] });
	const [sectionFilter, setSectionFilter] = useState("");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState("");
	const [selectedIds, setSelectedIds] = useState([]);
	const [batchCapture, setBatchCapture] = useState(null);
	const selectAnchor = useRef(null);
	const selectAllRef = useRef(null);
	const lastCompletedCount = useRef(0);

	const flatSections = sections;
	const sectionTitle = (id) => flatSections.find((row) => row.id === id)?.title || id;

	const load = useCallback(async () => {
		setLoading(true);
		setError("");
		try {
			const [poolResult, downloadResult] = await Promise.all([
				downloadOnly ? Promise.resolve(null) : api.listPapers(review.id, sectionFilter || undefined),
				api.getDownloadList(review.id, review.stage === "proposal")
			]);
			if (poolResult) setPapers(poolResult.papers ?? []);
			setDownload({
				items: downloadResult?.items ?? [],
				total: downloadResult?.total ?? 0,
				waitingWorkPackageIds: downloadResult?.waitingWorkPackageIds ?? []
			});
		} catch (loadError) {
			setError(reviewErrorMessage(loadError));
		} finally {
			setLoading(false);
		}
	}, [api, review.id, review.stage, sectionFilter, downloadOnly]);

	useEffect(() => { void load(); }, [load, review.revision]);
	useEffect(() => {
		if (downloadOnly && downloadSnapshot) setDownload(downloadSnapshot);
	}, [downloadOnly, downloadSnapshot]);

	/* 并集：待下载清单在前（按优先级），其余文献池条目随后；按 paperId 去重。 */
	const rows = useMemo(() => {
		const poolById = new Map((papers ?? []).map((paper) => [paper.paperId ?? paper.id, paper]));
		const pendingIds = new Set((download.items ?? []).map((item) => item.paperId));
		const matchesSection = (paper, item) => {
			if (!sectionFilter) return true;
			const ids = paper?.sectionIds ?? (item?.sections ?? []).map((section) => section.id);
			return (ids ?? []).includes(sectionFilter);
		};
		const result = [];
		for (const item of download.items ?? []) {
			const paper = poolById.get(item.paperId) ?? null;
			if (matchesSection(paper, item)) result.push({ paper, item });
		}
		if (!downloadOnly) {
			for (const paper of papers ?? []) {
				const id = paper.paperId ?? paper.id;
				if (pendingIds.has(id) || !matchesSection(paper, null)) continue;
				result.push({ paper, item: null });
			}
		}
		return result;
	}, [papers, download, sectionFilter, downloadOnly]);

	const rowIds = useMemo(() => rows
		.map(({ paper, item }) => paper?.paperId ?? paper?.id ?? item?.paperId)
		.filter(Boolean), [rows]);
	const missingPaperIds = useMemo(() => rows
		.filter(({ paper, item }) => (paper?.material?.status ?? item?.material?.status) !== "ready")
		.map(({ paper, item }) => paper?.paperId ?? paper?.id ?? item?.paperId)
		.filter(Boolean), [rows]);
	const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
	const selectedMissingIds = useMemo(() => {
		const missingSet = new Set(missingPaperIds);
		return [...selected].filter((id) => missingSet.has(id));
	}, [selected, missingPaperIds]);
	const allSelected = rowIds.length > 0 && rowIds.every((id) => selected.has(id));
	const someSelected = rowIds.some((id) => selected.has(id));

	useEffect(() => {
		const ids = new Set(rowIds);
		setSelectedIds((old) => old.every((id) => ids.has(id)) ? old : old.filter((id) => ids.has(id)));
	}, [rowIds]);
	useEffect(() => {
		if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected && !allSelected;
	}, [someSelected, allSelected]);

	const choose = (event, id) => {
		if (event.shiftKey) {
			event.preventDefault();
			const start = rowIds.indexOf(selectAnchor.current), end = rowIds.indexOf(id);
			const range = start < 0 ? [id] : rowIds.slice(Math.min(start, end), Math.max(start, end) + 1);
			setSelectedIds((old) => event.ctrlKey || event.metaKey ? [...new Set([...old, ...range])] : range);
			if (start < 0) selectAnchor.current = id;
		} else if (event.ctrlKey || event.metaKey) {
			setSelectedIds((old) => old.includes(id) ? old.filter((value) => value !== id) : [...old, id]);
			selectAnchor.current = id;
		} else {
			setSelectedIds([id]);
			selectAnchor.current = id;
		}
	};

	const toggleSelectAll = () => {
		if (!rowIds.length) return;
		setSelectedIds(allSelected ? [] : rowIds);
		selectAnchor.current = null;
	};

	/* 勾选后加入精读：只登记占位条目，绝不自动下载。 */
	const addSelectedToReading = async () => {
		if (busy) return;
		if (selected.size === 0) { notify("请先勾选要加入精读的文献"); return; }
		setBusy("reading-folder");
		try {
			const result = await api.addPendingToReading(review.id, undefined, [...selected]);
			const failedCount = (result?.failed ?? []).length;
			if (result?.folderName && (result.added ?? 0) > 0) {
				notify(`${result.folderCreated ? "已新建" : "已加入"}精读文件夹「${result.folderName}」：${result.added}/${result.total} 篇${failedCount ? `，失败 ${failedCount} 篇` : ""}`);
			} else if (failedCount) notify(result.failed[0]?.message ?? "加入精读失败");
			else notify("未能加入精读");
			await onRefresh?.();
			await load();
		} catch (actionError) {
			if (isRevisionConflict(actionError)) {
				notify("任务已被其他会话修改，已刷新最新状态，请重试");
				await onRefresh?.();
				await load();
			} else notify(reviewErrorMessage(actionError));
		} finally {
			setBusy("");
		}
	};

	/* 批量补全：先将目标文献登记进精读占位条目以获得 bundleId，再发起浏览器批量捕获队列（单次上限 200 篇，超出自动取前 200 篇）。 */
	const startBatchComplete = async () => {
		if (busy) return;
		const allTargets = selected.size > 0 ? selectedMissingIds : missingPaperIds;
		if (allTargets.length === 0) {
			notify(selected.size > 0 ? "所选文献都已有正文，无需补全" : "当前没有需要补全正文的文献");
			return;
		}
		const targetIds = allTargets.slice(0, 200);
		const preDeferred = allTargets.length - targetIds.length;
		setBusy("batch-capture");
		try {
			const prepared = await api.addPendingToReading(review.id, undefined, targetIds);
			const rowBundleByPaperId = new Map(rows.map(({ paper, item }) => [
				paper?.paperId ?? paper?.id ?? item?.paperId,
				paper?.bundleId ?? paper?.material?.bundleId ?? item?.bundleId ?? null
			]));
			const bundleIds = [...new Set([
				...(Array.isArray(prepared?.bundleIds) ? prepared.bundleIds : []),
				...targetIds.map((id) => rowBundleByPaperId.get(id))
			].filter(Boolean))];
			if (bundleIds.length === 0) {
				notify(prepared?.failed?.[0]?.message || "未能为所选文献建立精读条目，无法发起批量补全");
				return;
			}
			const result = await api.batchBrowserCapture(bundleIds);
			if (result?.needsBridge) {
				notify(bridgeErrorNotice(result.bridge));
				return;
			}
			if (!result?.ok) {
				notify(result?.error || "批量补全启动失败");
				return;
			}
			const items = result.batch?.items ?? [];
			const skipped = result.batch?.skipped ?? [];
			const deferred = preDeferred + (Number(result.batch?.deferredCount) || 0);
			lastCompletedCount.current = 0;
			setBatchCapture({ taskIds: items.map((item) => item.taskId), total: items.length, completed: 0, settled: 0 });
			window.open(result.handoffUrl, "_blank");
			notify(`已开始批量补全 ${items.length} 篇正文${skipped.length ? `（跳过 ${skipped.length} 篇）` : ""}${deferred > 0 ? `；单次上限 200 篇，剩余 ${deferred} 篇可在完成后继续` : ""}；请在浏览器中配合扩展逐篇归档`);
			await onRefresh?.();
		} catch (actionError) {
			if (isRevisionConflict(actionError)) {
				notify("任务已被其他会话修改，已刷新最新状态，请重试");
				await onRefresh?.();
				await load();
			} else notify(reviewErrorMessage(actionError));
		} finally {
			setBusy("");
		}
	};

	useEffect(() => {
		const taskIds = batchCapture?.taskIds;
		if (!taskIds?.length) return undefined;
		let disposed = false;
		let timer;
		const poll = async () => {
			try {
				const result = await api.listCaptureTasks();
				if (disposed) return;
				const byId = new Map((result?.tasks ?? []).map((row) => [row.id, row]));
				const completed = taskIds.filter((id) => byId.get(id)?.status === "completed").length;
				const settled = taskIds.filter((id) => ["completed", "failed", "expired", "cancelled"].includes(byId.get(id)?.status)).length;
				setBatchCapture((current) => current && current.taskIds === taskIds ? { ...current, completed, settled } : current);
				if (completed > lastCompletedCount.current) {
					lastCompletedCount.current = completed;
					void onRefresh?.();
					void load();
				}
				if (settled >= taskIds.length) {
					notify(`批量补全结束：已归档 ${completed}/${taskIds.length} 篇`);
					void onRefresh?.();
					void load();
					timer = setTimeout(() => setBatchCapture((current) => current?.taskIds === taskIds ? null : current), 8000);
					return;
				}
			} catch { /* 临时查询失败继续等待 */ }
			timer = setTimeout(() => void poll(), 3000);
		};
		void poll();
		return () => { disposed = true; clearTimeout(timer); };
	}, [batchCapture?.taskIds, api, onRefresh, load, notify]);

	const renderRow = ({ paper, item }) => {
		const paperId = paper?.paperId ?? paper?.id ?? item?.paperId;
		const source = paper ?? item;
		const selection = paper?.selection ?? item?.selection ?? "pending";
		const sectionIds = paper?.sectionIds ?? (item?.sections ?? []).map((section) => section.id);
		const reason = paper?.selectionReason || item?.selectionReason;
		const checked = selected.has(paperId);
		return h("article", {
			key: paperId, className: "ib-review-card", "data-papers-selectable": "true",
			"data-selected": checked ? "true" : undefined,
			"aria-selected": checked,
			onClick: (event) => { if (event.target.closest("input,label,button,a,select,textarea")) return; choose(event, paperId); }
		},
			h("div", { className: "ib-review-card-head" },
				h("label", { className: "ib-review-pick", title: "勾选后点击上方「加入精读」" },
					h("input", {
						type: "checkbox", checked, "aria-label": `勾选 ${source?.title ?? paperId}`,
						onClick: (event) => { event.stopPropagation(); choose(event, paperId); },
						onChange: () => {}
					})),
				h("b", { className: "ib-review-card-title", title: source?.title }, source?.title || "（无标题）"),
				h("span", { className: "ib-review-chip", "data-tone": SELECTION_TONE[selection] ?? "muted" }, SELECTION_LABELS[selection] ?? selection ?? "待定")),
			source?.titleZh ? h("div", { className: "ib-review-card-zh" }, source.titleZh) : null,
			source?.summaryZh ? h("div", { className: "ib-review-card-summary" }, source.summaryZh) : null,
			source?.year || source?.journal ? h("div", { className: "ib-review-card-meta" },
				source?.year ? h("span", null, source.year) : null,
				source?.journal ? h("span", null, source.journal) : null) : null,
			(sectionIds ?? []).length ? h("div", { className: "ib-review-card-meta" },
				sectionIds.map((id) => h("span", { key: id, className: "ib-review-tag", title: id }, sectionTitle(id)))) : null,
			reason ? h("div", { className: "ib-review-hint" }, `获取理由：${reason}`) : null);
	};

	const renderRows = () => rows.length === 0
		? h("div", { className: "ib-review-empty" }, downloadOnly
			? "当前没有需要获取的文献。下一轮检索筛选后，所需文献会出现在这里。"
			: "当前没有待获取文献。论文由检索/精读共享而来；下一轮检索筛选后，所需文献会出现在这里。")
		: h("div", { className: "ib-review-cards" }, rows.map(renderRow));

	return h("section", { "aria-label": "文献与材料", className: "ib-review-papers" },
		h("div", { className: "ib-review-papers-toolbar" },
			!downloadOnly ? h("div", { className: "ib-review-subview-head" },
				h("h3", null, "文献与材料"),
				h("span", { className: "ib-review-subtab", "data-active": "true", title: "共享文献池与待下载清单的并集" }, `待获取文献${rows.length ? `（${rows.length}）` : ""}`)) : null,
			h("div", { className: "ib-review-row", style: { marginBottom: 8 } },
				h("label", { className: "ib-review-selectall" },
					h("input", { ref: selectAllRef, type: "checkbox", checked: allSelected, onChange: () => void toggleSelectAll() }),
					h("span", null, "全选")),
				h("button", {
					type: "button", className: "ib-review-btn", "data-small": true, "data-primary": true,
					disabled: !!busy || (selected.size > 0 ? selectedMissingIds.length === 0 : missingPaperIds.length === 0),
					title: selected.size > 0
						? "通过浏览器扩展批量获取所选文献正文并自动归档（单次最多 200 篇，超出自动取前 200 篇）"
						: "通过浏览器扩展批量获取当前全部待补全文献正文并自动归档（单次最多 200 篇，超出自动取前 200 篇）",
					onClick: () => void startBatchComplete()
				}, h(BrowserBatchIcon), busy === "batch-capture"
					? "正在准备…"
					: (() => {
						const count = selected.size > 0 ? selectedMissingIds.length : missingPaperIds.length;
						if (!count) return "批量补全";
						return count > 200 ? `批量补全（先取前 200 / ${count}）` : `批量补全（${count}）`;
					})()),
				h("button", {
					type: "button", className: "ib-review-btn", "data-small": true,
					disabled: !!busy || rows.length === 0,
					title: "把勾选的文献加入文献精读（只登记条目，不下载全文）",
					onClick: () => void addSelectedToReading()
				}, h(FolderArrowIcon), busy === "reading-folder" ? "正在加入…" : `加入精读${selected.size ? `（${selected.size}）` : ""}`),
				h("button", { type: "button", className: "ib-review-btn", "data-small": true, disabled: loading, onClick: () => void load() }, loading ? "读取中…" : "刷新")),
			!downloadOnly ? h("div", { className: "ib-review-row" },
				h("span", { className: "ib-review-hint" }, "按章节筛选："),
				h("select", {
					value: sectionFilter, "aria-label": "按章节筛选文献", style: { maxWidth: 260 },
					onChange: (event) => setSectionFilter(event.target.value)
				},
					h("option", { value: "" }, "全部章节"),
					flatSections.map((section) => h("option", { key: section.id, value: section.id }, section.title || "未命名章节")))) : null),
		batchCapture ? h("div", { className: "ib-review-row", role: "status", style: { marginTop: 8, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--ib-line)", background: "var(--ib-bg)", justifyContent: "space-between" } },
			h("span", { className: "ib-review-hint", style: { margin: 0 } },
				`批量补全进行中：已归档 ${batchCapture.completed}/${batchCapture.total} 篇${batchCapture.settled > batchCapture.completed ? `（已跳过/结束 ${batchCapture.settled - batchCapture.completed} 篇）` : ""}；可在浏览器扩展气泡中查看队列或跳过`),
			h("button", { type: "button", className: "ib-review-btn", "data-small": true, onClick: () => setBatchCapture(null) }, "关闭提示")) : null,
		!downloadOnly && (download.waitingWorkPackageIds ?? []).length ? h("div", { className: "ib-review-hint", style: { marginTop: 8 } },
			`等待全文的工作包：${download.waitingWorkPackageIds.length} 个（材料就绪后自动唤醒调度）`) : null,
		error ? h("div", { className: "ib-review-error", role: "alert" },
			h("span", null, error),
			h("button", { type: "button", className: "ib-review-btn", "data-small": true, onClick: () => void load() }, "重试")) : null,
		loading ? h("div", { className: "ib-review-empty", role: "status" }, "正在读取文献数据…") : renderRows());
}
