import React, { useEffect, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { SearchPaperContent, downloadSearchRis } from "../search-tasks-panel.js";
import { MATERIAL_STATUS_LABELS, downloadBlob, reviewErrorMessage } from "./review-api.js";
import { materialGroups, researchDirections, searchHistory } from "./review-paper-groups.js";

export function PaperStage({ view, snapshot, api, notify, onRefresh, actions, onDirection }) {
	const research = view === "research";
	const { review } = snapshot;
	const [data, setData] = useState(null);
	const [error, setError] = useState("");
	const [choice, setChoice] = useState("");
	const [version, reload] = useState(0);
	const refresh = () => { reload(n => n + 1); void onRefresh(); };
	const live = review.stage === "proposal" && (snapshot.proposalData?.proposalState ?? review.proposalState) !== "completed";
	useEffect(() => {
		if (!research) return;
		let disposed = false, timer;
		async function load() {
			try {
				const result = await api.listReviewSearchTasks(review.id);
				if (disposed) return;
				const group = result.groups?.find(row => row.reviewId === review.id);
				const ids = group?.searchTaskIds ?? [];
				setData({ tasks: result.tasks ?? [], ids, directions: group?.directions });
				setError("");
			} catch (e) {
				if (!disposed) setError(reviewErrorMessage(e));
			} finally {
				if (live && !disposed) timer = setTimeout(load, 5000);
			}
		}
		void load();
		return () => { disposed = true; clearTimeout(timer); };
	}, [research, api, review.id, version, live]);
	const groups = research && !data && !error ? [] : research ? researchDirections(snapshot, data?.tasks ?? [], data?.ids ?? []) : materialGroups(snapshot);
	const active = groups.find(group => group.id === choice) ?? groups.find(group => group.rows.length) ?? groups[0];
	const directionId = active?.task ? data?.directions?.[active.task.id] : active?.id.startsWith("work:") ? active.id.slice(5) : null;
	useEffect(() => { onDirection(directionId || null); return () => onDirection(null); }, [directionId, onDirection]);
	const directions = h("div", { className: "ib-flow-group ib-stage-directions" },
		h("strong", null, research ? "检索方向" : "文献范围"),
		groups.length > 0 && h("select", { "aria-label": research ? "检索方向" : "文献范围",
			value: active.id, onChange: e => setChoice(e.target.value) },
			groups.map(group => h("option", { key: group.id, value: group.id }, group.title + " (" + group.rows.length + ")"))),
		groups.map(group => h("button", { key: group.id, type: "button", title: group.title,
			"aria-pressed": group === active, onClick: () => setChoice(group.id) },
			h("span", null, group.title), h("small", null, group.rows.length))));
	return h(PaperList, { key: active?.id ?? "empty", active, directions, research, actions,
		api, notify, refresh, review, error, loading: research && !data && !error });
}

function DirectionHistory({ task, title, close }) {
	const dialog = useRef(null);
	useEffect(() => {
		const node = dialog.current;
		node.showModal();
		return () => node.close();
	}, []);
	const rounds = searchHistory(task);
	return h("dialog", { ref: dialog, className: "ib-direction-history", "aria-label": "检索历史",
		onCancel: close, onClick: event => { if (event.target === event.currentTarget) close(); } },
		h("header", null, h("h3", null, "检索历史"), h("span", { title }, title),
			h("button", { type: "button", "aria-label": "关闭检索历史", onClick: close }, "×")),
		h("div", { className: "ib-history-rounds" },
			!rounds.length && h("p", null, task?.query ? "检索词　" + task.query : "该方向暂无检索记录"),
			rounds.map(round => h("article", { key: round.id },
				h("div", null, h("strong", null, round.label),
					h("time", null, Number.isFinite(Date.parse(round.createdAt)) ? new Date(round.createdAt).toLocaleString("zh-CN", { hour12: false }) : "时间未记录"),
					h("b", { "data-status": round.status }, round.status)),
				h("p", null, "数据库　", round.source),
				round.unavailable && h("p", null, "未响应　", round.unavailable),
				h("code", { "aria-label": "检索词" }, round.terms.join("\n") || "检索词未记录"),
				round.failed && round.error ? h("p", null, String(round.error)) : round.stats && h("small", null, round.stats)))));
}

function PaperList({ active, directions, research, actions, api, notify, refresh, review, error, loading }) {
	const [picked, select] = useState([]);
	const [original, showOriginal] = useState(false);
	const [history, showHistory] = useState(false);
	const [busy, setBusy] = useState(false);
	const [capturing, setCapturing] = useState(false);
	const [actionError, setActionError] = useState("");
	const task = active?.task;
	const rows = active?.rows ?? [];
	const keyOf = paper => task ? paper.id : paper.paperId;
	const ids = rows.map(keyOf);
	const visible = new Set(ids);
	const selected = new Set(picked.filter(id => visible.has(id)));
	const anchor = useRef(null);
	const toggle = (id, shift) => {
		const start = ids.indexOf(anchor.current), end = ids.indexOf(id);
		if (shift && start >= 0) {
			select([...new Set([...selected, ...ids.slice(Math.min(start, end), Math.max(start, end) + 1)])]);
		} else {
			anchor.current = id;
			select(selected.has(id) ? [...selected].filter(key => key !== id) : [...selected, id]);
		}
	};
	const request = { reviewId: review.id, taskId: task?.id, candidateIds: [...selected] };
	const button = (label, onClick, disabled = false) => h("button", { type: "button", className: "ib-rw-btn", onClick, disabled }, label);
	async function skipSelected() {
		if (busy || !selected.size || !window.confirm("跳过选中的 " + selected.size + " 篇？保留题录并记录缺口，不作为全文证据，也不再阻塞撰写。")) return;
		setBusy(true);
		try {
			const result = await api.batchSkipMaterials(review.id, [...selected], { reason: "全文无法获取，跳过精读，不作全文证据" });
			notify("已跳过 " + result.skippedPaperIds.length + " 篇");
			select([]);
			refresh();
		} catch (e) { notify(reviewErrorMessage(e)); }
		finally { setBusy(false); }
	}
	async function run(exporting) {
		if (busy || !selected.size) return;
		setBusy(true);
		try {
			if (exporting) {
				downloadSearchRis(await api.invoke("search_tasks_export_ris", request));
			} else {
				const result = task ? await api.invoke("search_tasks_add_to_reading", request)
					: await api.addPendingToReading(review.id, undefined, [...selected]);
				const failed = task ? result.failed : result.failed?.length;
				notify(`已加入精读 ${result.succeeded ?? result.added ?? 0} 篇${failed ? "，失败 " + failed + " 篇" : ""}`);
				select([]);
				refresh();
			}
		} catch (e) { notify(reviewErrorMessage(e)); }
		finally { setBusy(false); }
	}
	async function batchCapture() {
		if (busy || capturing) return;
		const targetRows = (selected.size > 0 ? rows.filter(paper => selected.has(keyOf(paper))) : rows)
			.filter(paper => paper?.material?.status !== "ready");
		if (!targetRows.length) {
			const msg = selected.size > 0 ? "所选文献都已有正文，无需捕获" : "当前范围没有待下载的文献";
			setActionError(msg);
			notify(msg);
			return;
		}
		const limit = 200;
		const slice = targetRows.slice(0, limit);
		const preDeferred = targetRows.length - slice.length;
		setCapturing(true);
		setActionError("");
		try {
			const bundleSet = new Set(slice.map(p => p.bundleId ?? p.material?.bundleId).filter(Boolean));
			const needRegisterIds = slice.filter(p => !(p.bundleId ?? p.material?.bundleId)).map(keyOf).filter(Boolean);
			let firstPrepareError = "";
			if (needRegisterIds.length > 0) {
				const prepared = await api.addPendingToReading(review.id, undefined, needRegisterIds);
				for (const id of prepared?.bundleIds ?? []) {
					if (id) bundleSet.add(id);
				}
				if (prepared?.failed?.[0]?.message) firstPrepareError = prepared.failed[0].message;
			}
			const bundleIds = [...bundleSet];
			if (!bundleIds.length) {
				const msg = firstPrepareError || "所选文献无法建立可捕获条目；请改用「导出 DOI」或本地 PDF 上传";
				setActionError(msg);
				notify(msg);
				return;
			}
			const result = await api.batchBrowserCapture(bundleIds);
			if (result?.needsBridge) {
				const msg = "浏览器捕获桥未就绪：请安装/启用文献捕获扩展并重启宿主后重试";
				setActionError(msg);
				notify(msg);
				return;
			}
			if (!result?.ok) {
				const msg = result?.error || "浏览器批量捕获启动失败";
				setActionError(msg);
				notify(msg);
				return;
			}
			const batchItems = result.batch?.items ?? [];
			const skipped = result.batch?.skipped ?? [];
			const deferred = preDeferred + (Number(result.batch?.deferredCount) || 0);
			const batchLimit = Number(result.batch?.limit) || limit;
			window.open(result.handoffUrl, "_blank");
			notify(`已开始浏览器批量捕获 ${batchItems.length} 篇正文${skipped.length ? `（跳过 ${skipped.length} 篇）` : ""}${deferred > 0 ? `；单次上限 ${batchLimit} 篇，剩余 ${deferred} 篇可在完成后继续` : ""}`);
			refresh();
		} catch (e) {
			const msg = reviewErrorMessage(e);
			setActionError(msg);
			notify(msg);
		} finally {
			setCapturing(false);
		}
	}
	function exportDois() {
		const targetRows = selected.size > 0 ? rows.filter(paper => selected.has(keyOf(paper))) : rows;
		const dois = [];
		const seen = new Set();
		let missingDoi = 0;
		for (const paper of targetRows) {
			const raw = String(paper?.doi ?? "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim();
			if (!raw) { missingDoi += 1; continue; }
			const key = raw.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			dois.push(raw);
		}
		if (!dois.length) {
			const msg = "当前所选文献都没有可导出的 DOI";
			setActionError(msg);
			notify(msg);
			return;
		}
		const content = dois.join("\n") + "\n";
		const safeName = String(review.title || "待下载文献").replace(/[\\/:*?"<>|]/g, "_").slice(0, 60);
		downloadBlob(`${safeName}-DOI.txt`, new Blob([content], { type: "text/plain;charset=utf-8" }));
		navigator.clipboard?.writeText?.(dois.join("\n")).catch(() => {});
		setActionError("");
		notify(`已导出 ${dois.length} 条 DOI（已同步复制到剪贴板${missingDoi ? `；另有 ${missingDoi} 篇无 DOI` : ""}）`);
	}
	const title = active?.title ?? (research ? "文献检索" : "补齐文献");
	return h(React.Fragment, null,
		h("main", { className: "ib-flow-page ib-stage-papers", "aria-label": research ? "文献检索" : "补齐文献" },
			h("header", null, h("strong", { title }, title),
				h("div", { className: "ib-list-tools" },
				button(original ? "显示中文标题" : "显示原始标题", () => showOriginal(!original), !rows.length),
				button(selected.size && selected.size === ids.length ? "取消全选" : "全选", () => { anchor.current = null; select(selected.size === ids.length ? [] : ids); }, !ids.length),
				!research && h("button", { type: "button", className: "ib-rw-btn", "data-primary": true,
					onClick: () => void batchCapture(), disabled: busy || capturing || !rows.length },
					capturing ? "准备捕获中…" : (selected.size ? `浏览器批量捕获 (${selected.size})` : "浏览器批量捕获")),
				!research && button(selected.size ? `导出 DOI (${selected.size})` : "导出 DOI", exportDois, !rows.length),
				button(`加入精读 (${selected.size})`, () => run(false), busy || capturing || !selected.size),
				!research && active?.id === "missing" && (review.stage === "fulltext" || (review.stage === "proposal" && review.proposalState === "completed")) && button("无法获取，跳过", skipSelected, busy || capturing || !selected.size),
				task && button("导出 RIS", () => run(true), busy || !selected.size),
				button("刷新列表", refresh),
				research && h("button", { type: "button", className: "ib-rw-btn ib-history-toggle",
					"aria-haspopup": "dialog", disabled: loading, onClick: () => showHistory(true) }, "检索历史"),
				h("span", null, (research ? "候选文献 " : "") + rows.length + " 篇"))),
			h("div", { className: "ib-list-scroll" },
			actionError && h("p", { role: "alert", className: "ib-rw-error" }, actionError),
			error && h("p", { role: "alert", className: "ib-rw-error" }, "检索记录读取失败，显示可用的文献池数据。", error),
			!rows.length && h("p", { className: "ib-st-empty" }, loading ? "正在读取检索记录…" : research ? "该方向暂无检索结果" : "当前范围暂无文献"),
			rows.map((paper, index) => {
				const id = keyOf(paper);
				const checked = selected.has(id);
				const reason = paper.selectionReason || paper.purpose || paper.summaryZh || paper.matchReason || paper.abstract;
				const status = active?.id === "verify" ? paper.publicationIssue : MATERIAL_STATUS_LABELS[paper.material?.status] ?? "待核对";
				return h("article", { key: id, className: "ib-st-paper", "data-selected": checked,
					onClick: e => { if (!e.target.closest("button,input,label,.ib-paper-cover")) toggle(id, e.shiftKey); } },
					h("label", { className: "ib-st-check" }, h("input", { type: "checkbox", checked, "aria-label": "勾选 " + (paper.titleZh || paper.title || id),
						onChange: e => toggle(id, e.nativeEvent.shiftKey) }), String(index + 1).padStart(2, "0")),
					h(SearchPaperContent, { paper: { ...paper, matchReason: reason }, call: api.call, showOriginalTitle: original,
						onTitle: () => toggle(id, false),
						badge: research ? undefined : h("span", { className: "ib-st-rec", "data-kind": paper.material?.status === "ready" ? "priority" : "support" }, status) }));
			}))),
		h("aside", { className: "ib-flow-actions", "aria-label": "综述操作" },
			directions,
			actions),
		history && h(DirectionHistory, { task, title, close: () => showHistory(false) }));
}
