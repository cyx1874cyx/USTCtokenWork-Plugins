import { h, EntryConversationButton, SpinSvg } from "dsh-lab-agent/client-sdk";
import {
	canCancel,
	canRetry,
	elapsedLabel,
	progressBarText,
	progressKindLabel,
	progressPercent,
	progressSessionId,
	progressStageLabel,
	progressStateLabel,
	progressTone,
	visibleProgress
} from "./state.js";

function StateChip({ entry }) {
	const stalled = entry.liveness?.state === "stalled";
	return h("span", { className: "ib-nmr-progress-chip", "data-tone": stalled ? "warn" : progressTone(entry) },
		stalled ? "疑似卡住" : progressStateLabel(entry.state));
}

function ProgressBar({ entry }) {
	const percent = progressPercent(entry);
	const active = entry?.state === "running" || entry?.state === "queued";
	const indeterminate = percent === undefined && active;
	if (percent === undefined && !active) return null;
	return h("div", {
		className: "ib-nmr-progress-bar",
		"data-indeterminate": indeterminate ? "true" : "false",
		role: "progressbar",
		"aria-valuemin": 0,
		"aria-valuemax": 100,
		"aria-valuenow": percent
	}, h("i", { style: indeterminate ? undefined : { width: `${percent}%` } }));
}

function ProgressItem({ entry, onCancel, onRetry, onOpenConversation, busy }) {
	const sessionId = progressSessionId(entry);
	return h("article", {
		className: "ib-nmr-progress-item",
		"data-state": entry.state,
		"data-liveness": entry.liveness?.state,
		"data-kind": entry.kind
	},
		h("div", { className: "ib-nmr-progress-row" },
			h("span", { className: "ib-nmr-progress-title", title: entry.title }, entry.title),
			h("span", { className: "ib-nmr-progress-kind" }, progressKindLabel(entry)),
			h(StateChip, { entry })),
		h("div", { className: "ib-nmr-progress-meta" },
			h("span", { className: "ib-nmr-progress-stage" }, progressStageLabel(entry)),
			h("span", null, progressBarText(entry)),
			h("span", null, elapsedLabel(entry)),
			entry.attempt ? h("span", null, `尝试 ${entry.attempt}`) : null),
		h(ProgressBar, { entry }),
		entry.error?.message ? h("div", { className: "ib-nmr-progress-error", role: "alert" }, entry.error.message) : null,
		h("div", { className: "ib-nmr-progress-actions" },
			canCancel(entry) && onCancel
				? h("button", { type: "button", className: "ib-nmr-progress-btn", disabled: busy, onClick: () => onCancel(entry) }, "取消")
				: null,
			canRetry(entry) && onRetry
				? h("button", { type: "button", className: "ib-nmr-progress-btn", disabled: busy, onClick: () => onRetry(entry) }, "重试")
				: null,
			sessionId && onOpenConversation
				? h(EntryConversationButton, { sessionId, onOpen: onOpenConversation })
				: null));
}

function LocalItem({ local }) {
	const entry = {
		title: local.title || "处理中",
		state: "running",
		stage: { label: local.stage || "处理中" },
		progress: { mode: "indeterminate" },
		liveness: { state: "active" },
		startedAt: local.startedAt,
		updatedAt: local.startedAt
	};
	return h("article", { className: "ib-nmr-progress-item", "data-state": "running", "data-kind": "local" },
		h("div", { className: "ib-nmr-progress-row" },
			h(SpinSvg, null),
			h("span", { className: "ib-nmr-progress-title" }, entry.title),
			h("span", { className: "ib-nmr-progress-kind" }, local.subtitle || "面板操作"),
			h(StateChip, { entry })),
		h("div", { className: "ib-nmr-progress-meta" },
			h("span", { className: "ib-nmr-progress-stage" }, entry.stage.label),
			h("span", null, "进行中")),
		h(ProgressBar, { entry }));
}

/**
 * 自包含进度托盘：只依赖统一 TaskProgress 形状，不读取母包状态。
 * A4/A5 可把同一个组件放进统一任务中心，只需传入 snapshot 与回调。
 */
export function NmrProgressTray({ snapshot, entries: explicitEntries, variant = "panel", title = "处理进度", error = "", local, onCancel, onRetry, onOpenConversation, busy = false }) {
	const entries = Array.isArray(explicitEntries) ? explicitEntries : visibleProgress(snapshot);
	if (!local && !entries.length && !error) return null;
	const active = entries.filter((entry) => entry.state === "running" || entry.state === "queued").length + (local ? 1 : 0);
	return h("section", { className: "ib-nmr-progress", "data-variant": variant, "data-ibm-nmr-progress": true, "aria-label": "核磁处理进度" },
		h("div", { className: "ib-nmr-progress-head" },
			h("b", null, title),
			h("small", null, active ? `${active} 项进行中` : `${entries.length} 项任务`)),
		error ? h("div", { className: "ib-nmr-progress-error", role: "alert" }, `进度读取失败：${error}`) : null,
		h("div", { className: "ib-nmr-progress-list" },
			local ? h(LocalItem, { key: "local", local }) : null,
			entries.map((entry) => h(ProgressItem, {
				key: entry.id,
				entry,
				onCancel,
				onRetry,
				onOpenConversation,
				busy
			}))));
}
