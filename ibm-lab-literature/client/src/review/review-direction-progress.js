import React, { useEffect, useMemo, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { reviewErrorMessage } from "./review-api.js";
import {
	DIRECTION_STALL_MS, formatDirectionDuration, summarizeDirections
} from "./review-direction-progress-model.js";

const STATUS_ORDER = { running: 0, ready: 1, pending: 1, stale: 1, failed: 2, blocked: 2, paused: 3, cancelled: 4, succeeded: 9 };

function toneFor(view) {
	if (view.stalled || view.status === "failed" || view.status === "blocked") return "danger";
	if (view.status === "running") return "run";
	if (view.status === "succeeded") return "ok";
	if (view.status === "paused") return "warn";
	return "muted";
}

/** 分方向调研实时进度：展示当前阶段/活动/检索与入池计数/最近心跳，支持中断重试卡住方向。 */
export function DirectionProgressPanel({ packages, review, api, notify, onRefresh, inDialog = false, selectedId = null, onSelect = null }) {
	const directions = useMemo(() => (packages ?? []).filter(row => row && !row.deleted && row.unit !== "read" && row.unit !== "write"), [packages]);
	const [now, setNow] = useState(() => Date.now());
	const [busy, setBusy] = useState("");
	const summary = summarizeDirections(directions, { now });
	const live = summary.counts.running > 0 || summary.counts.queued > 0;
	useEffect(() => {
		if (!live) return undefined;
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [live]);
	useEffect(() => { setNow(Date.now()); }, [packages]);
	const rows = [...summary.views].sort((a, b) =>
		(STATUS_ORDER[a.view.status] ?? 5) - (STATUS_ORDER[b.view.status] ?? 5)
		|| String(a.row.createdAt ?? "").localeCompare(String(b.row.createdAt ?? ""))
		|| String(a.row.id).localeCompare(String(b.row.id)));
	const firstRowId = rows[0]?.row?.id ?? null;
	useEffect(() => {
		if (!onSelect) return undefined;
		if (selectedId && directions.some(row => row.id === selectedId)) return undefined;
		onSelect(firstRowId);
		return undefined;
	}, [directions, firstRowId, onSelect, selectedId]);
	useEffect(() => () => { onSelect?.(null); }, [onSelect]);
	if (!directions.length) return null;
	const pausedOrCancelled = ["paused", "cancelled"].includes(review.runStatus);
	const act = async (id, fn) => {
		if (busy) return;
		setBusy(id);
		try {
			await fn();
			await onRefresh?.();
		} catch (error) { notify?.(reviewErrorMessage(error)); }
		finally { setBusy(""); }
	};
	const forceRetry = row => {
		if (typeof window !== "undefined" && !window.confirm(`将中断该方向所在章节会话并重新排队未提交的方向，确定中断并重试「${row.title || row.id}」吗？`)) return;
		void act(`force:${row.id}`, async () => {
			const result = await api.retryStep(review.id, { workPackageId: row.id, force: true });
			const count = result?.interruptedWorkPackageIds?.length ?? 1;
			notify?.(`已中断本章会话并重新排队 ${count} 个方向`);
		});
	};
	const retryFailed = row => void act(`retry:${row.id}`, async () => {
		await api.retryStep(review.id, { workPackageId: row.id });
		notify?.(`已重新排队「${row.title || row.id}」`);
	});
	const count = summary.counts;
	return h("section", { className: "ib-dir-progress" + (inDialog ? " ib-dir-progress-modal" : ""), role: "region", "aria-label": "分方向调研进度" },
		h("header", { className: "ib-dir-progress-head" },
			h("div", { className: "ib-dir-progress-title" },
				h("strong", null, "分方向调研进度"),
				h("span", { className: "ib-dir-progress-count" }, `${count.submittedReports}/${count.total} 份报告`)),
			h("div", { className: "ib-dir-progress-chips" },
				count.running > 0 && h("span", { className: "ib-rw-chip", "data-tone": "run" }, `调研中 ${count.running}`),
				count.queued > 0 && h("span", { className: "ib-rw-chip", "data-tone": "muted" }, `排队 ${count.queued}`),
				count.stalled > 0 && h("span", { className: "ib-rw-chip", "data-tone": "warn" }, `疑似卡死 ${count.stalled}`),
				count.failed > 0 && h("span", { className: "ib-rw-chip", "data-tone": "danger" }, `失败 ${count.failed}`),
				count.paused > 0 && h("span", { className: "ib-rw-chip", "data-tone": "warn" }, `暂停 ${count.paused}`),
				count.succeeded > 0 && h("span", { className: "ib-rw-chip", "data-tone": "ok" }, `已完成 ${count.succeeded}`),
				h("span", { className: "ib-dir-progress-stats" }, `检索 ${count.searches} 轮 · 入池 ${count.papers} 篇`))),
		h("div", { className: "ib-dir-progress-list" }, rows.map(({ row, view }) => {
			const title = row.title || row.id;
			const interactive = view.status === "running" || view.status === "failed";
			const busyKey = view.canForceRetry ? `force:${row.id}` : `retry:${row.id}`;
			const isSelected = Boolean(onSelect && selectedId === row.id);
			return h("article", {
				key: row.id,
				className: "ib-dir-progress-row",
				"data-status": view.status,
				"data-stalled": view.stalled ? "true" : undefined,
				"data-selected": isSelected ? "true" : undefined,
				style: onSelect ? { cursor: "pointer", outline: isSelected ? "2px solid var(--ib-accent, #2f5d50)" : undefined } : undefined,
				onClick: onSelect ? () => onSelect(row.id) : undefined
			},
				h("div", { className: "ib-dir-progress-row-head" },
					h("b", { className: "ib-dir-progress-row-title", title }, title),
					h("div", { style: { display: "flex", gap: 6, alignItems: "center", flexShrink: 0 } },
						view.stageLabel && view.stageLabel !== view.statusLabel && h("span", { className: "ib-rw-chip", "data-tone": "muted" }, view.stageLabel),
						h("span", { className: "ib-rw-chip", "data-tone": toneFor(view) }, view.stalled ? "疑似卡死" : view.statusLabel))),
				h("p", { className: "ib-dir-progress-label" }, view.label || view.stageLabel),
				view.activity && view.activity !== view.label && h("p", { className: "ib-dir-progress-activity" }, "活动：", view.activity),
				view.detail && h("p", { className: "ib-dir-progress-detail" }, view.detail),
				view.stalled && h("p", { className: "ib-dir-progress-stalled", role: "status" },
					`已超过 ${Math.round(DIRECTION_STALL_MS / 1000)} 秒无新进展，可能卡住；可中断并重试该章节会话。`),
				(view.status === "failed" || view.status === "blocked") && view.errorMessage && h("p", { className: "ib-dir-progress-error", role: "alert" }, view.errorMessage),
				h("div", { className: "ib-dir-progress-meta" },
					view.elapsedMs != null && ["running", "ready", "pending"].includes(view.status) && h("span", null, `已运行 ${formatDirectionDuration(view.elapsedMs)}`),
					view.lastProgressAgoMs != null && h("span", null, `最近更新 ${formatDirectionDuration(view.lastProgressAgoMs)}前`),
					view.searches > 0 && h("span", null, `检索 ${view.searches} 轮`),
					view.papers > 0 && h("span", null, `入池 ${view.papers} 篇`),
					view.reportDraft && h("span", null, "报告草稿已保存"),
					view.reportSubmitted && h("span", null, "报告已提交")),
				interactive && h("div", { className: "ib-dir-progress-actions" },
					view.canForceRetry && h("button", { type: "button", className: "ib-rw-btn ib-dir-force-retry",
						disabled: Boolean(busy) || pausedOrCancelled, title: "中断当前章节会话并重新排队未提交方向",
						onClick: () => forceRetry(row) }, busy === busyKey ? "中断中…" : "中断并重试"),
					view.canRetry && h("button", { type: "button", className: "ib-rw-btn ib-dir-retry",
						disabled: Boolean(busy) || pausedOrCancelled, onClick: () => retryFailed(row) },
						busy === busyKey ? "重试中…" : "重试")));
		})));
}
