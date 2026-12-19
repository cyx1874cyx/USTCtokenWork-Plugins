import { requirementsPrompt } from "./review-flow.js";
import { ReviewModal } from "./review-modal.js";
import { useEffect, useId, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { downloadBlob, reviewErrorMessage } from "./review-api.js";
import { formRequirements, planningPrompt } from "./review-flow.js";
import { reviewDocument } from "./review-documents.js";
import { RequirementsForm } from "./review-reader.js";
import { ProposalExportDialog } from "./proposal-export-dialog.js";

const impact = {
	requirements: "更新需求并舍弃原大纲、检索结果、申请书和全文",
	outline: "替换原大纲并舍弃检索结果、申请书和全文",
	reviseOutline: "保留大纲供返修，舍弃检索结果、申请书和全文",
	research: "按现有大纲重新检索全部方向，舍弃原检索结果、申请书和全文",
	proposal: "保留调研报告和文献，替换申请书并舍弃全文",
	materials: "保留申请书和文献，舍弃已撰写的全文",
	writing: "保留申请书和文献，舍弃原章节与统稿并重新撰写"
};

export function useNodeActions({ direction, view, step, snapshot, api, notify, send, onRefresh, formId }) {
	const { review, outline, proposalData } = snapshot;
	const proposal = proposalData?.proposal;
	const [dialogState, setDialogState] = useState(null);
	const modal = dialogState?.name;
	const open = name => setDialogState(name ? { name, revision: review.revision } : null);
	const [busy, setBusy] = useState(false);
	const close = () => open(null);
	const fulltext = review.stage === "fulltext";
	const button = (label, onClick, primary = false) => h("button", { className: "ib-rw-btn", type: "button",
		disabled: busy, "data-primary": primary || undefined, onClick }, label);
	async function execute(fn, propagate = false) {
		if (busy) return false;
		setBusy(true);
		try { await fn(); close(); return true; }
		catch (e) { if (propagate) throw e; notify(reviewErrorMessage(e)); return false; }
		finally { await onRefresh(); setBusy(false); }
	}
	const revise = prompt => send(prompt, view === "preview" ? "writing" : view, "返修");
	async function restart(node, options, prompt) {
		const impactText = options?.discuss ? "保留需求表并将后续产物移入历史，开始对话修改需求" : options?.workPackageId ? "仅重检当前方向并重新生成申请书，原全文将失效" : impact[node];
		if (!window.confirm("确定" + impactText + "？\n此操作无法撤销。已上传的原始文件和精读库会保留。")) return false;
		return execute(async () => {
			const { revision } = await api.restart(review.id, node, dialogState?.revision ?? review.revision, options);
			if (options?.discuss) await send(requirementsPrompt(review.id), "requirements");
			else if (prompt) {
				if (await revise(prompt) === false) throw new Error("修改意见未发出，已保留待提交意见。");
			}
			else if (node === "requirements" || node === "outline") {
				await send(planningPrompt(review.id));
				notify("大纲生成请求已发送，保存后将自动显示。");
			}
			else if (node === "research") await api.start(review.id, crypto.randomUUID(), revision);
			else if (node === "proposal") await api.synthesizeProposal(review.id);
			else if (node === "writing") {
				const result = await api.startFulltext(review.id, review.fulltextConfig ?? {}, revision);
				if (result.scheduleError) notify(result.scheduleError);
			}
		}, !!prompt);
	}
	const annotate = (prompt, items) => {
		if (items?.length && fulltext && items[0].target.kind === "全文" && outline.workPackages.some(w => w.unit === "write")) {
			const changes = items.map(({ target, quote, note }) => {
				const source = snapshot.revisions.find(r => r.id === target.revision);
				const ids = new Set(source?.blocks?.filter(b => b.text?.includes(quote)).map(b => b.sectionId));
				return { revision: target.revision, quote, note, sectionId: target.sectionId || (ids.size === 1 && [...ids][0]) };
			});
			if (changes.every(c => c.sectionId))
				return execute(() => api.restart(review.id, "reviseSections", review.revision, { changes }), true);
		}
		if (view === "outline" && step !== "outline") return restart("reviseOutline", {}, prompt);
		if (view === "proposal" && fulltext) return restart("materials", {}, prompt);
		return revise(prompt);
	};
	function download(kind) {
		try {
			const form = kind === "requirements" && formId && document.getElementById(formId);
			const req = form ? formRequirements(new FormData(form)) : review.requirements;
			const svg = kind === "map";
			const name = (req?.topic || review.title).replace(/[\\/:*?"<>|]/g, "_").slice(0, 70);
			const suffix = { map: "思维导图.svg", requirements: "需求文档.md", outline: "大纲.md" }[kind];
			downloadBlob(name + "-" + suffix, new Blob([reviewDocument(kind, review.title, req, outline.sections)],
				{ type: svg ? "image/svg+xml" : "text/markdown;charset=utf-8" }));
		} catch (error) { notify(reviewErrorMessage(error)); }
	}
	let actions;
	const group = (...children) => h("div", { className: "ib-flow-group" }, ...children);
	switch (view) {
		case "requirements":
			actions = group(step === view && button("对话完善需求", () => execute(() => send(requirementsPrompt(review.id), "requirements"))),
				button("导出需求文档", () => download(view)),
				step !== view && button("修改需求", () => open(view)),
				step !== view && button("对话修改需求", () => restart("requirements", { discuss: true, patch: { topic: review.requirements.topic } })));
			break;
		case "outline":
			actions = group(button("导出大纲文档", () => download(view)), button("导出为思维导图", () => download("map")),
				button("查看大纲模板", () => open(view)));
			break;
		case "research":
			actions = button("重新检索", () => open(view));
			break;
		case "proposal":
			if (proposal) actions = group(button("导出申请书", () => open("export"), true), button("查看申请书模板", () => open(view)));
			break;
		case "materials":
			if (fulltext && proposal) actions = button("重新补齐文献", () => restart("materials"));
			break;
		case "writing":
			if (fulltext && proposal) actions = button("重新撰写全文", () => restart("writing"));
			if (fulltext && (review.runStatus === "waiting_material" || (review.runStatus === "paused" && !outline.workPackages.some(w => w.unit === "read"))))
				actions = group(button("继续撰写", () => execute(() => api.resume(review.id)), true), actions);
			break;
		case "preview":
			actions = button("重新统稿", () => execute(() => api.integrate(review.id, review.revision)));
			break;
	}
	if (review.history?.length && view === "requirements") actions = group(actions, button("历史产物", () => open("versions")));
	const dialog = modal === "versions" ? h(History, { review, api, close }) : modal === "export" ? h(ProposalExportDialog, { review, proposal, api, notify, onClose: close })
		: modal && h(RestartDialog, { direction, node: modal, review, proposal, api, send, onRefresh, restart, close, busy });
	return { actions, dialog, annotate };
}

function History({ review, api, close }) {
	const [version, choose] = useState(review.history.at(-1).version);
	const [past, show] = useState(null);
	const [error, fail] = useState("");
	useEffect(() => {
		let active = true;
		show(null); fail("");
		api.invoke("review_get", { reviewId: review.id, historyVersion: version })
			.then(result => { if (active) show(result.previous); })
			.catch(e => { if (active) fail(reviewErrorMessage(e)); });
		return () => { active = false; };
	}, [version, api, review.id]);
	return h(ReviewModal, { close, "aria-label": "历史产物" }, h("div", { className: "ib-rw-dialog ib-flow-restart" },
		h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "历史产物"),
			h("button", { className: "ib-rw-btn", onClick: close }, "关闭")),
		h("select", { value: version, className: "ib-rp-select", onChange: e => choose(Number(e.target.value)) },
			[...review.history].reverse().map(row => h("option", { key: row.version, value: row.version }, "v" + row.version + " · " + new Date(row.at).toLocaleString()))),
		past ? h("div", { style: { overflow: "auto", maxHeight: "55vh", whiteSpace: "pre-wrap", overflowWrap: "anywhere" } },
			h("h4", null, past.requirements.topic),
			[["需求表", reviewDocument("requirements", "", past.requirements)], ["大纲", past.outline.map(s => s.title).join("\n")],
				["检索摘要", past.reports.map(r => r.summary).join("\n")], ["申请书", past.proposals.map(p =>
					[p.title, p.importance, p.significance, ...(p.sections ?? []).map(s => s.title + " " + s.contentNote)].join("\n")).join("\n")],
				["全文", past.text]].map(([name, value]) => value && h("details", { key: name }, h("summary", null, name), value)),
			h("button", { className: "ib-rw-btn", onClick: () => downloadBlob("综述-v" + version + ".json", new Blob([JSON.stringify(past, null, 2)], { type: "application/json" })) }, "导出历史产物"))
			: error || "正在读取…"));
}

function templateDetails(contract) {
	return [
		["标题编号", contract?.headingScheme ? "十进制 · 最多 " + contract.headingScheme.maxLevel + " 级" : "默认层级"],
		["每节字数", contract?.perSection?.wordBudget?.join(" – ") || "不限"],
		["必备内容", contract?.perSection?.requiredElements?.join("、") || "无额外要求"],
		["文内引用", contract?.citation?.style === "superscript" ? "上标" : "行内"],
		["参考文献", contract?.referenceStyle || "默认格式"],
		["禁用表述", contract?.forbiddenLabels?.join("、") || "默认规则"]
	];
}

function RestartDialog({ direction, node, review, proposal, api, send, onRefresh, restart, close, busy }) {
	const formId = useId();
	const [phase, setPhase] = useState("editing");
	const [onlyCurrent, setOnlyCurrent] = useState(!!direction);
	const [note, setNote] = useState("");
	const [templates, setTemplates] = useState([]);
	const [choice, setChoice] = useState("current");
	const [selected, select] = useState(null);
	const [error, setError] = useState("");
	const outline = node === "outline";
	const template = outline || node === "proposal";
	const title = { requirements: "修改需求", outline: "大纲参考模板", proposal: "申请书模板", research: "重新检索" }[node];
	const action = { requirements: "保存并生成大纲", outline: "重新生成大纲", proposal: "重新生成申请书", research: "重新检索" }[node];
	useEffect(() => {
		if (!template) return;
		let alive = true;
		(outline ? api.listSkeletons() : api.listProposalTemplates())
			.then(result => { if (alive) setTemplates(outline ? result.skeletons : result.templates); })
			.catch(e => { if (alive) setError(reviewErrorMessage(e)); });
		return () => { alive = false; };
	}, [api, outline, template]);
	const row = templates[Number(choice)];
	useEffect(() => {
		if (!row) return;
		let alive = true;
		(outline ? api.getSkeleton(review.id, row).then(result => result.skeleton) : api.resolveNoteTemplate(row.id, row.version))
			.then(value => {
				if (!alive) return;
				if (!value || (!outline && !value.layoutContract)) throw new Error("模板不可用，请重新选择");
				select(value);
			}).catch(e => { if (alive) setError(reviewErrorMessage(e)); });
		return () => { alive = false; };
	}, [row, api, outline, review.id]);
	const current = outline ? review.skeletonSnapshot : proposal?.proposalTemplate;
	const source = choice === "current" ? current :
		(outline ? selected : selected?.layoutContract);
	const ref = outline ? review.skeletonRef : proposal?.proposalTemplateRef;
	const details = outline ? (source?.nodes ?? []).map((n, i) => [n.title || "章节 " + (i + 1), n.organizationNote || "—"])
		: templateDetails(source);
	const submit = () => {
		if (!template) return restart(node, { note: note.trim(), workPackageId: onlyCurrent && direction ? direction : undefined });
		const reference = selected && { id: selected.id, version: String(selected.version) };
		if (outline) return restart(node, choice === "current" ? {} : { skeleton: reference });
		return restart(node, { patch: { proposalTemplate: source ?? null, proposalTemplateRef: choice === "current" ? ref ?? null : reference } });
	};
	return h(ReviewModal, { close: () => { if (!busy) close(); }, "aria-modal": true, "aria-label": title },
		h("div", { className: "ib-rw-dialog ib-flow-restart" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, title),
				h("button", { type: "button", className: "ib-rw-btn", disabled: busy, onClick: close }, "关闭")),
			node === "requirements" && h(RequirementsForm, { review, api, send, onRefresh, formId, phase, setPhase, restart }),
			node === "research" && direction && h("label", null, h("input", { type: "checkbox", checked: onlyCurrent, onChange: e => setOnlyCurrent(e.target.checked) }), " 仅重新检索当前方向"),
			node === "research" && h("textarea", { className: "ib-rp-textarea", autoFocus: true, value: note, "aria-label": "检索说明",
				placeholder: "补充检索要求，例如关键词、数据库、年份或排除条件", onChange: e => setNote(e.target.value) }),
			template && h("select", { className: "ib-rp-select", value: choice, "aria-label": "参考模板", onChange: e => { select(null); setError(""); setChoice(e.target.value); } },
				h("option", { value: "current" }, "当前 · " + (ref ? (ref.name || templates.find(t => t.id === ref.id)?.name || ref.id) + " v" + ref.version : current ? "自定义" : "默认模板")),
				h("option", { value: "default" }, outline ? "按需求自动规划" : "使用默认模板"),
				templates.map((t, i) => h("option", { key: i, value: i }, t.name + " · v" + t.version))),
			template && (!row || selected) && (details.length
				? h("dl", { className: "ib-flow-requirements" }, details.map(([k, v], i) => h("div", { key: i }, h("dt", null, k), h("dd", null, v))))
				: h("p", { className: "ib-rw-hint" }, "将根据需求自动规划章节层级。")),
			error && h("div", { role: "alert", className: "ib-rw-error" }, error),
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { className: "ib-rw-btn", "data-primary": true, disabled: busy || !!row && !selected,
					...(node === "requirements" ? { type: "submit", form: formId } : { type: "button", onClick: submit }) }, busy ? "提交中…" : action))));
}
