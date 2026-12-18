import React, { useEffect, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { SearchPaperContent, downloadSearchRis } from "../search-tasks-panel.js";
import { MATERIAL_STATUS_LABELS, reviewErrorMessage } from "./review-api.js";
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
	const title = active?.title ?? (research ? "文献检索" : "补齐文献");
	return h(React.Fragment, null,
		h("main", { className: "ib-flow-page ib-stage-papers", "aria-label": research ? "文献检索" : "补齐文献" },
			h("header", null, h("strong", { title }, title),
				h("div", { className: "ib-list-tools" },
				button(original ? "显示中文标题" : "显示原始标题", () => showOriginal(!original), !rows.length),
				button(selected.size && selected.size === ids.length ? "取消全选" : "全选", () => { anchor.current = null; select(selected.size === ids.length ? [] : ids); }, !ids.length),
				button(`加入精读 (${selected.size})`, () => run(false), busy || !selected.size),
				!research && active?.id === "missing" && review.stage === "proposal" && review.proposalState === "completed" && button("无法获取，跳过", skipSelected, busy || !selected.size),
				task && button("导出 RIS", () => run(true), busy || !selected.size),
				button("刷新列表", refresh),
				research && h("button", { type: "button", className: "ib-rw-btn ib-history-toggle",
					"aria-haspopup": "dialog", disabled: loading, onClick: () => showHistory(true) }, "检索历史"),
				h("span", null, (research ? "候选文献 " : "") + rows.length + " 篇"))),
			h("div", { className: "ib-list-scroll" },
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
