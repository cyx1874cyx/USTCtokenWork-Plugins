import { ReviewModal } from "./review-modal.js";
import { useEffect, useId, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { PROPOSAL_STATE_LABELS, reviewErrorMessage } from "./review-api.js";
import { RequirementsForm } from "./review-reader.js";
import { ReviewLayout, ReviewDialog } from "./review-layout.js";
import { SearchSummary } from "./review-stage-preview.js";
import { planningPrompt, researchPlanReady, reviewStep } from "./review-flow.js";
import { MaterialBacklogDialog } from "./material-backlog.js";
import { DirectionProgressPanel } from "./review-direction-progress.js";

const BUSY_STATES = new Set(["synthesizing", "supplementing", "generating", "exporting"]);
const ICON_PATHS = {
	back: ["M19 12H5", "M12 19l-7-7 7-7"],
	export: ["M12 3v12", "M8 7l4-4 4 4", "M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"],
	sparkle: ["M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"],
	list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3.5 6h.01", "M3.5 12h.01", "M3.5 18h.01"],
	doc: ["M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z", "M14 2v6h6"],
	close: ["M18 6L6 18", "M6 6l12 12"],
	chat: ["M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8z"],
	external: ["M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6", "M15 3h6v6", "M10 14L21 3"],
	edit: ["M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7", "M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4z"],
	check: ["M22 11.08V12a10 10 0 11-5.93-9.14", "M22 4L12 14.01l-3-3"],
	plus: ["M12 5v14", "M5 12h14"]
};

function Icon({ name, size = 18 }) {
	return h("svg", {
		className: "ib-rw-icon", width: size, height: size, viewBox: "0 0 24 24",
		fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true
	}, (ICON_PATHS[name] ?? []).map((d, index) => h("path", { key: index, d })));
}

function Chip({ tone, children }) { return h("span", { className: "ib-rw-chip", "data-tone": tone }, children); }

/** 补检建议恢复横幅：正常缺口会自动派包；仅自动派发失败回退时显示，批准/跳过走 resume withSupplements。 */
function SupplementApprovalBanner({ review, proposal, api, notify, onRefresh }) {
	const [budget, setBudget] = useState(null);
	const [busy, setBusy] = useState("");
	const requests = proposal?.supplementRequests ?? [];
	useEffect(() => {
		let cancelled = false;
		api.overview(review.id).then(result => { if (!cancelled) setBudget(result?.supplementBudget ?? null); }).catch(() => {});
		return () => { cancelled = true; };
	}, [api, review.id]);
	const decide = async withSupplements => {
		if (busy) return;
		setBusy(withSupplements ? "approve" : "skip");
		try {
			await api.resume(review.id, { withSupplements });
			notify(withSupplements ? "已批准补检，方向子智能体已派出" : "已跳过补检，带缺口定稿并导出");
			await onRefresh?.();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setBusy(""); }
	};
	const budgetText = budget
		? `补检预算：轮次 ${budget.roundsUsed ?? 0}/${budget.maxRounds ?? 3} · 墙钟 ${Math.round((budget.wallClockElapsedMs ?? 0) / 60000)}/${Math.round((budget.wallClockLimitMs ?? 5400000) / 60000)} 分钟 · 失败包 ${budget.failedPackageCount ?? 0}/${budget.maxFailedPackages ?? 3} · 连续超时 ${budget.consecutiveTimeouts ?? 0}/${budget.maxConsecutiveTimeouts ?? 2}`
		: "";
	return h("div", { className: "ib-rp-supplement", role: "region", "aria-label": "补检建议待恢复" },
		h("div", { className: "ib-rp-supplement-head" },
			h(Icon, { name: "sparkle", size: 15 }),
			h("b", null, `综合提出 ${requests.length} 项定向补检建议（自动派发未完成）`)),
		requests.length ? h("ul", { className: "ib-rp-supplement-list" }, requests.map((item, index) =>
			h("li", { key: index }, h("span", null, item.query), item.reason ? h("span", { className: "ib-rw-pane-sub" }, `（${item.reason}）`) : null))) : null,
		budgetText ? h("p", { className: "ib-rw-hint" }, budgetText) : null,
		h("p", { className: "ib-rw-hint" }, "批准后按建议清单建包补检（受预算约束）；跳过则带缺口直接定稿导出，缺口写入完成摘要。"),
		h("div", { className: "ib-rw-dialog-actions" },
			h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: Boolean(busy), onClick: () => void decide(true) }, busy === "approve" ? "批准中…" : "批准补检"),
			h("button", { type: "button", className: "ib-rw-btn", disabled: Boolean(busy), onClick: () => void decide(false) }, busy === "skip" ? "定稿中…" : "跳过补检，直接定稿")));
}

function SkeletonPickerDialog({ review, api, notify, onClose, onRefresh }) {
	const [state, setState] = useState({ loading: true, list: [], error: "" });
	const [busy, setBusy] = useState("");
	useEffect(() => {
		let alive = true;
		api.listSkeletons()
			.then(result => { if (alive) setState({ loading: false, list: result.skeletons ?? [], error: "" }); })
			.catch(error => { if (alive) setState({ loading: false, list: [], error: reviewErrorMessage(error) }); });
		return () => { alive = false; };
	}, [api]);
	const choose = async row => {
		if (busy) return;
		setBusy(row.id);
		try {
			await api.setSkeleton(review.id, { id: row.id, version: row.version, expectedRevision: review.revision });
			notify(`已选择骨架「${row.name}」v${row.version}；任务保留该版本快照，大纲尚未改动`);
			await onRefresh?.();
			onClose();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setBusy(""); }
	};
	const clear = async () => {
		if (busy) return;
		setBusy("clear");
		try {
			await api.setSkeleton(review.id, { id: null, expectedRevision: review.revision });
			notify("已清除本任务的骨架参考；大纲不变");
			await onRefresh?.();
			onClose();
		} catch (error) { notify(reviewErrorMessage(error)); }
		finally { setBusy(""); }
	};
	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "选择综述骨架参考", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "选择骨架参考"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, "骨架只借鉴章节组织方式，不是申请书/全文的格式限制。选择后任务冻结该版本快照；大纲与检索不会自动变化。"),
			state.error ? h("div", { className: "ib-rw-error", role: "alert" }, state.error) : null,
			state.loading ? h("div", { className: "ib-rw-loading", role: "status" }, "正在读取骨架参考…") : null,
			!state.loading && state.list.length === 0 ? h("div", { className: "ib-rw-empty" }, "模板管理中还没有综述骨架参考。请先到「模板管理 → 综述骨架参考 → 从文件提取」建立。") : null,
			state.list.length ? h("div", { style: { display: "grid", gap: 8, maxHeight: 380, overflow: "auto" } }, state.list.map(row => h("button", {
				key: row.id, type: "button", disabled: Boolean(busy), onClick: () => void choose(row),
				style: { textAlign: "left", border: `1px solid ${review.skeletonRef?.id === row.id ? "#2f5d50" : "var(--ib-hair)"}`, borderRadius: 10, padding: "10px 12px", background: "var(--ib-bg)", cursor: "pointer" }
			},
				h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
					h("b", { style: { fontSize: 13, color: "var(--ib-text)" } }, row.name),
					h(Chip, { tone: "muted" }, row.docType === "proposal" ? "申请书" : "综述"),
					review.skeletonRef?.id === row.id ? h(Chip, { tone: "ok" }, "当前") : null),
				h("div", { style: { fontSize: 11, color: "var(--ib-muted, #8a8a84)", marginTop: 3 } }, `${row.nodeCount ?? 0} 个章节 · v${row.version}`)))) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				review.skeletonRef ? h("button", { type: "button", className: "ib-rw-btn", disabled: Boolean(busy), onClick: () => void clear() }, busy === "clear" ? "清除中…" : "清除当前骨架") : null,
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "取消"))));
}

/** 范文怎么组织 / 本课题准备怎么写：只预览，用户确认后才写 organizationNote。 */
function SkeletonCompareDialog({ review, sections, api, notify, onClose, onRefresh }) {
	const skeleton = review.skeletonSnapshot ?? null;
	const nodes = skeleton?.nodes ?? [];
	const [rows, setRows] = useState(() => nodes.map((node, index) => ({
		nodeIndex: index,
		adopt: index < sections.length,
		sectionId: sections[index]?.id ?? "",
		note: node.organizationNote ?? ""
	})));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const setRow = (index, patch) => setRows(old => old.map((row, i) => i === index ? { ...row, ...patch } : row));
	const confirm = async () => {
		if (busy) return;
		const operations = rows
			.filter(row => row.adopt && row.sectionId && String(row.note).trim())
			.map(row => ({ op: "update", sectionId: row.sectionId, patch: { organizationNote: String(row.note).trim() } }));
		if (operations.length === 0) { setError("请至少选择一个章节并填写组织说明"); return; }
		if (!window.confirm(`将把 ${operations.length} 条组织说明写入当前大纲？预览和取消不会改动任务，写入也不会启动检索。`)) return;
		setBusy(true); setError("");
		try {
			await api.updateOutline(review.id, operations, review.revision);
			notify(`已写入 ${operations.length} 条章节组织说明`);
			await onRefresh?.();
			onClose();
		} catch (reason) { setError(reviewErrorMessage(reason)); }
		finally { setBusy(false); }
	};
	return h(ReviewModal, { close: onClose, "aria-modal": true, "aria-label": "骨架对照大纲", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "骨架对照：范文怎么组织 / 本课题准备怎么写"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, `骨架「${skeleton?.name ?? ""}」v${skeleton?.version ?? ""} · ${nodes.length} 个节点。可只采用需要的章节；本课题已有但范文没有的章节保持原样，不需要匹配。`),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			sections.length === 0 ? h("div", { className: "ib-rw-empty" }, "当前任务还没有大纲章节。先在科研助手中确认大纲，再回来对照写入。") : null,
			nodes.length === 0 ? h("div", { className: "ib-rw-empty" }, "本任务尚未选择骨架，或骨架没有节点。") : null,
			nodes.length && sections.length ? h("div", { style: { display: "grid", gap: 10, maxHeight: 460, overflow: "auto" } }, nodes.map((node, index) => {
				const row = rows[index];
				return h("div", { key: node.id || index, style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, border: "1px solid var(--ib-hair)", borderRadius: 10, padding: "10px 12px", background: "var(--ib-bg)" } },
					h("div", null,
						h("div", { style: { fontSize: 10.5, letterSpacing: 1.2, color: "#3f5f55", textTransform: "uppercase", marginBottom: 4 } }, "范文怎么组织"),
						h("div", { style: { fontSize: 13, fontWeight: 600, color: "var(--ib-text)", marginLeft: Math.max(0, (node.level ?? 1) - 1) * 12 } }, node.title),
						h("div", { style: { fontSize: 11.5, lineHeight: 1.65, color: "var(--ib-muted, #8a8a84)", marginTop: 3 } }, node.organizationNote || "（该节点未填写组织简述）")),
					h("div", null,
						h("div", { style: { fontSize: 10.5, letterSpacing: 1.2, color: "#3f5f55", textTransform: "uppercase", marginBottom: 4 } }, "本课题准备怎么写"),
						h("div", { style: { display: "flex", gap: 6, alignItems: "center", marginBottom: 5 } },
							h("input", { type: "checkbox", checked: row.adopt, title: "采用本节点", onChange: event => setRow(index, { adopt: event.target.checked }) }),
							h("select", { value: row.sectionId, disabled: !row.adopt, onChange: event => setRow(index, { sectionId: event.target.value }), style: { flex: 1, minWidth: 0, fontSize: 12 } },
								h("option", { value: "" }, "（不采用）"),
								sections.map((section, sectionIndex) => h("option", { key: section.id, value: section.id }, `${sectionIndex + 1}. ${section.title || "未命名章节"}`)))),
						h("textarea", { value: row.note, disabled: !row.adopt, rows: 3, placeholder: "本章内容如何展开", onChange: event => setRow(index, { note: event.target.value }), style: { width: "100%", fontSize: 12, lineHeight: 1.6, padding: "6px 8px", border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)", resize: "vertical" } })));
			})) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "取消（不改任务）"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy || nodes.length === 0 || sections.length === 0, onClick: () => void confirm() }, busy ? "写入中…" : "确认写入组织说明"))));
}

export function ProposalWorkbench({ review, snapshot, proposalData, reports, sections, api, notify, onBack, send, onRefresh, taskError }) {
	const [modal, setModal] = useState(null);
	const [pending, setPending] = useState(false);
	const [phase, setPhase] = useState("editing");
	const formId = useId();
	const proposal = proposalData?.proposal;
	const state = proposalData?.proposalState ?? review.proposalState;
	const packages = snapshot.outline.workPackages.filter(row => !row.deleted);
	const planning = !proposal && !reports.length && ["draft", "queued"].includes(review.runStatus);
	useEffect(() => {
		if (!snapshot.generation && planning && !sections.length && phase === "sent") setPhase("editing");
	}, [snapshot.generation, planning, sections.length, phase]);
	const stage = proposal ? "申请书全文" : !planning ? "分节检索进度" : sections.length ? "分节大纲" : "综述需求";
	const ready = researchPlanReady(sections, packages);
	const remaining = snapshot.download.items.length;
	const step = reviewStep({ review, planning, sections, state, proposal, remaining });
	const submitted = packages.filter(row => reports.some(report => report.workPackageId === row.id && report.status === "submitted")).length;
	const status = planning ? (sections.length ? (ready ? "待确认" : "规划中") : (phase === "sent" ? "生成大纲中" : "待填写"))
		: step === "materials" ? `待下载 ${remaining} 篇` : step === "writing" ? "待开始"
		: review.proposalError ? "汇总失败" : review.runStatus === "paused" ? "已暂停" : review.runStatus === "failed" ? "检索失败"
		: state === "researching" ? `${submitted} / ${packages.length} 份报告` : (state === "synthesizing" && review.proposalProgress?.label) || PROPOSAL_STATE_LABELS[state];
	const busy = pending || (BUSY_STATES.has(state) && !review.proposalError);
	const run = async fn => {
		if (pending) return;
		setPending(true);
		try {
			const result = await fn();
			if (result?.scheduleError) notify(`已进入全文写作，调度启动失败：${result.scheduleError}`);
		} catch (e) { notify(reviewErrorMessage(e)); }
		finally { await onRefresh(); setPending(false); }
	};
	const button = (text, action, disabled = false, primary = false, danger = false) => h("button", {
		className: "ib-rw-btn" + (danger ? " ib-rw-btn-danger" : ""), type: "button", disabled, "data-primary": primary || undefined, onClick: action
	}, text);
	const restartResearch = () => {
		if (pending) return;
		if (!window.confirm("确定重新调研？\n将删除当前全部检索结果、方向调研报告、申请书及后续全文结果，并按现有大纲重新开始文献检索。\n此操作无法撤销。")) return;
		void run(async () => {
			const result = await api.restart(review.id, "research", review.revision);
			await api.start(review.id, crypto.randomUUID(), result?.revision ?? review.revision);
			notify("已删除后续结果并重新开始文献检索");
			return result;
		});
	};
	const dialogs = { review, proposal, api, notify, onRefresh, onClose: () => setModal(null) };
	const actions = view => h("div", { className: "ib-flow-tools" },
		taskError && h("div", { role: "alert", className: "ib-rw-error" }, taskError, button("重试", onRefresh)),
		review.proposalError && h("div", { className: "ib-rw-error" }, review.proposalError.message || "综合失败"),
		view === "requirements" && planning && !sections.length && (phase === "sent" ? button("返回填写", () => setPhase("editing")) :
			h("button", { type: "submit", form: formId, className: "ib-rw-btn", "data-primary": true, disabled: phase === "saving" },
				phase === "saving" ? "提交中…" : "生成分节大纲")),
		planning && !sections.length && phase !== "sent" && button(review.skeletonRef ? "更换骨架" : "选择骨架", () => setModal("skeleton")),
		view === "outline" && planning && sections.length > 0 && review.skeletonRef && button("对照骨架", () => setModal("compare")),
		view === "outline" && planning && sections.length > 0 && button("开始调研", () => run(() => api.start(review.id, crypto.randomUUID(), review.revision)), busy || !ready, true),
		view === "outline" && planning && sections.length > 0 && !ready && button("补全计划", () => run(() => send(planningPrompt(review.id))), pending),
		view === "outline" && !planning && sections.length > 0 && button("重新调研", restartResearch, pending, false, true),
		view === "research" && h("div", { className: "ib-flow-group" },
			button("分方向调研进度", () => setModal("directions"), false),
			state !== "completed" && ["running", "waiting_material"].includes(review.runStatus) &&
				button("暂停调研", () => run(() => api.pause(review.id)), pending),
			state !== "completed" && ["running", "waiting_material", "paused"].includes(review.runStatus) &&
				button("取消调研", () => { if (window.confirm("确定取消本次综述任务？已提交的成果会保留，未完成的方向将停止。")) void run(() => api.cancel(review.id)); }, pending),
			state !== "completed" && packages.filter(row => row.status === "failed" && !reports.some(report =>
				report.workPackageId === row.id && report.status === "submitted")).map(row =>
				h("button", { type: "button", key: row.id, className: "ib-rw-btn ib-flow-retry", disabled: busy,
					onClick: () => run(() => api.retryStep(review.id, { workPackageId: row.id })) }, "重试检索 · " + row.title)),
			state === "supplement_pending" && button("处理补检", () => setModal("supplement"), pending, true),
			!proposal && review.runStatus === "paused" && state !== "supplement_pending" && button("继续调研", () => run(() => api.resume(review.id)), pending, true)),
		!proposal && (view === "proposal" || view === "research") && reports.some(row => row.status === "submitted") &&
			!packages.some(row => ["pending", "running", "ready"].includes(row.status)) &&
			button(review.proposalError ? "重试汇总" : "重新汇总", () => run(() => api.synthesizeProposal(review.id)), busy),
		view === "materials" && button("上传文献", () => setModal("upload"), false, remaining > 0),
		proposal && (view === "materials" || view === "writing") &&
			button("全文撰写", () => run(() => api.startFulltext(review.id, {}, review.revision)), busy || remaining > 0 || state !== "completed" || !!taskError, true));
	return h("div", { className: "ib-review-root ib-review-wb-root ib-rp-root", "aria-label": "综述申请书工作台" },
		h(ReviewLayout, { step, status, title: review.title, documentKey: stage, snapshot, sections, api, notify, onRefresh, defaultView: proposal && step !== "research" ? "proposal" : step, actions, onBack, send, formId, editing: planning && !sections.length },
			planning && !sections.length && h(RequirementsForm, { key: review.requirementsVersion, review, api, send, onRefresh, formId, phase, setPhase }),
			!planning && !proposal && h(SearchSummary, { snapshot, sections })),
		modal === "skeleton" && h(SkeletonPickerDialog, dialogs),
		modal === "compare" && h(SkeletonCompareDialog, { ...dialogs, sections }),
		modal === "directions" && h(ReviewDialog, { title: "分方向调研进度", close: dialogs.onClose },
			h(DirectionProgressPanel, { packages, review, api, notify, onRefresh, inDialog: true })),
		modal === "supplement" && state === "supplement_pending" && h(ReviewDialog, { title: "处理补检", close: dialogs.onClose }, h(SupplementApprovalBanner, dialogs)),
		modal === "upload" && h(MaterialBacklogDialog, dialogs));
}
