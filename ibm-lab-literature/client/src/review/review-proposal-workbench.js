import { useEffect, useId, useMemo, useState } from "react";
import { h, layoutFormOf, buildLayoutContract, layoutWordBudgetValid, ProposalLayoutFields } from "dsh-lab-agent/client-sdk";
import {
	PROPOSAL_STATE_LABELS,
	WORK_STATUS_LABELS, EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_MIME,
	downloadBase64File, reviewErrorMessage
} from "./review-api.js";
import { outlineMarkdown, proposalPreviewMarkdown, directionReportMarkdown } from "./review-display.js";
import { MarkdownView } from "./markdown-view.js";
import { PapersPanel } from "./papers-panel.js";

import { RequirementsForm, ReviewReader } from "./review-reader.js";
import { ReviewLayout, ReviewDialog } from "./review-layout.js";
import { ChapterBody } from "./review-paper.js";
import { planningPrompt, researchPlanReady, reviewStep } from "./review-flow.js";
import { MaterialBacklogDialog } from "./material-backlog.js";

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

/** 交付前校验对话框（只读）：I1/I2/I3 与版式契约违例清单 + 统计。 */
function ProposalValidateDialog({ review, proposal, api, onClose }) {
	const [result, setResult] = useState(null);
	const [error, setError] = useState("");
	useEffect(() => {
		let cancelled = false;
		api.validateProposal(review.id, proposal?.id)
			.then(value => { if (!cancelled) setResult(value); })
			.catch(validateError => { if (!cancelled) setError(reviewErrorMessage(validateError)); });
		return () => { cancelled = true; };
	}, [api, review.id, proposal?.id]);
	const violations = result?.violations ?? [];
	const stats = result?.stats ?? null;
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "校验申请书", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "校验申请书"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, "只读校验：书目≡章节关键文献并集（I1）、引用覆盖（I2）、章节引用只认纳入/优先（I3）与版式契约（禁用语/字数窗/必备要素/占位语）。"),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			!result && !error ? h("div", { className: "ib-rw-loading", role: "status" }, "正在校验…") : null,
			result ? h("div", { className: "ib-rp-validate" },
				h("div", { className: "ib-rp-validate-head" },
					h("span", { className: "ib-rw-chip", "data-tone": result.ok ? "ok" : "danger" }, result.ok ? "校验通过" : `${violations.length} 项违例`),
					stats ? h("span", { className: "ib-rw-pane-sub" }, `书目 ${stats.bibliographyCount ?? 0} 篇 · 章节 ${stats.sectionCount ?? 0} · 引用覆盖率 ${Math.round((stats.citationCoverage ?? 0) * 100)}% · 延伸阅读 ${stats.additionalReadingCount ?? 0} 篇`) : null),
				violations.length ? h("ul", { className: "ib-rp-validate-list" }, violations.map((violation, index) =>
					h("li", { key: index, className: "ib-rp-validate-item" },
						h("span", { className: "ib-rw-chip", "data-tone": "warn" }, violation.rule),
						h("span", null, violation.message)))) : h("p", { className: "ib-rw-hint" }, "无违例，可提交或导出。")) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "关闭"))));
}

function ProposalExportDialog({ review, proposal, api, notify, onClose }) {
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
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "导出申请书", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "导出综述申请书"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, "导出当前申请书（九段式表单：选题论证、详细大纲、统一编号参考文献；书目=章节引用并集，延伸阅读为显式列表）。有版式模板时按契约渲染并随导出落 proposal-contract.json。重试只重新导出，不重新检索。"),
			h("div", { className: "ib-rw-format-grid" }, EXPORT_FORMATS.map(format =>
				h("label", { key: format, className: "ib-rw-check", "data-on": formats.has(format) ? "true" : undefined },
					h("input", { type: "checkbox", checked: formats.has(format), onChange: () => toggle(format) }),
					h("span", null, EXPORT_FORMAT_LABELS[format] ?? format)))),
			h("div", { className: "ib-rp-attach" },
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

const EMPTY_AUTHOR = { name: "", affiliation: "", email: "", orcid: "", homepage: "" };
const AUTHOR_FIELDS = [["name", "姓名"], ["affiliation", "单位"], ["email", "邮箱"], ["orcid", "ORCID"], ["homepage", "主页"]];

function ProposalEditDialog({ review, proposal, api, notify, onClose, onSaved }) {
	const [form, setForm] = useState(() => ({
		title: proposal?.title ?? review?.title ?? "",
		language: proposal?.language === "en" ? "en" : "zh",
		submissionDate: proposal?.submissionDate ?? "",
		importance: proposal?.importance ?? "",
		significance: proposal?.significance ?? "",
		readership: proposal?.readership ?? "",
		existingReviews: proposal?.existingReviews ?? "",
		authors: (Array.isArray(proposal?.authors) && proposal.authors.length ? proposal.authors : [{ ...EMPTY_AUTHOR }]).map(a => typeof a === "string" ? { ...EMPTY_AUTHOR, name: a } : { ...EMPTY_AUTHOR, ...a }),
		template: layoutFormOf(proposal?.proposalTemplate ?? null)
	}));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	// 版式模板来源：下拉选模板管理里的申请书模板；选中后逐字段可覆盖，保存值优先。
	const [templates, setTemplates] = useState([]);
	const [templateRef, setTemplateRef] = useState(() => proposal?.proposalTemplateRef ?? null);
	const [templateChoice, setTemplateChoice] = useState(() => proposal?.proposalTemplateRef
		? `${proposal.proposalTemplateRef.id}@${proposal.proposalTemplateRef.version ?? ""}`
		: (proposal?.proposalTemplate ? "__custom__" : ""));
	useEffect(() => {
		let alive = true;
		void api.listProposalTemplates()
			.then(result => { if (alive) setTemplates(result.templates); })
			.catch(() => {});
		return () => { alive = false; };
	}, [api]);
	const chooseTemplate = async (value) => {
		setTemplateChoice(value);
		if (value === "") {
			setTemplateRef(null);
			setForm(old => ({ ...old, template: layoutFormOf(null) }));
			return;
		}
		if (value === "__custom__") { setTemplateRef(null); return; }
		const [id, version] = value.split("@");
		try {
			const template = await api.resolveNoteTemplate(id, version || undefined);
			if (!template) throw new Error("模板不存在或已归档");
			setTemplateRef({ id: template.id, version: template.version });
			setForm(old => ({ ...old, template: layoutFormOf(template.layoutContract ?? null) }));
			setError("");
		} catch (reason) { setError(reviewErrorMessage(reason)); }
	};
	const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
	const setTemplate = (key, value) => setForm(old => ({ ...old, template: { ...old.template, [key]: value } }));
	const setAuthor = (index, key, value) => setForm(old => ({ ...old, authors: old.authors.map((a, i) => i === index ? { ...a, [key]: value } : a) }));
	const addAuthor = () => setForm(old => ({ ...old, authors: [...old.authors, { ...EMPTY_AUTHOR }] }));
	const removeAuthor = index => setForm(old => ({ ...old, authors: old.authors.filter((_, i) => i !== index) }));
	const save = async () => {
		if (busy) return;
		const template = buildLayoutContract(form.template);
		if (form.template.enabled && !layoutWordBudgetValid(form.template)) {
			setError("字数窗必须是正整数区间 [min,max] 且 min≤max（如 150–250），或两项都留空表示不限");
			return;
		}
		setBusy(true); setError("");
		try {
			const authors = form.authors.map(a => ({ name: a.name.trim(), affiliation: a.affiliation.trim(), email: a.email.trim(), orcid: a.orcid.trim(), homepage: a.homepage.trim() })).filter(a => a.name || a.affiliation || a.email || a.orcid || a.homepage);
			await api.saveProposal(review.id, {
				title: form.title.trim(), language: form.language, submissionDate: form.submissionDate.trim(),
				importance: form.importance, significance: form.significance, readership: form.readership, existingReviews: form.existingReviews, authors,
				proposalTemplate: template,
				proposalTemplateRef: form.template.enabled ? templateRef : null
			}, { proposalId: proposal?.id, expectedRevision: review?.revision });
			notify("申请书已保存（编辑不触发重检索；如已生成需重新导出）");
			onSaved?.(); onClose();
		} catch (saveError) { setError(reviewErrorMessage(saveError)); }
		finally { setBusy(false); }
	};
	const textarea = (key, label, rows = 3) => h("label", { className: "ib-rp-field" },
		h("span", { className: "ib-rp-field-label" }, label),
		h("textarea", { className: "ib-rp-textarea", rows, value: form[key], onChange: event => set(key, event.target.value) }));
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "编辑申请书", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog ib-rw-dialog-wide ib-rp-edit" },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "编辑申请书"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, "编辑标题、语言、作者与投稿日期、选题论证、版式模板。语言/作者编辑绝不触发重检索；内容编辑后回到草稿，需重新导出。书目由章节关键文献并集派生（I1），不在此直接编辑；未被正文引用的有效文献进延伸阅读。"),
			h("div", { className: "ib-rp-edit-scroll" },
				h("div", { className: "ib-rp-field-row" },
					h("label", { className: "ib-rp-field ib-rp-field-grow" }, h("span", { className: "ib-rp-field-label" }, "标题"),
						h("input", { className: "ib-rp-input", type: "text", value: form.title, onChange: event => set("title", event.target.value) })),
					h("label", { className: "ib-rp-field" }, h("span", { className: "ib-rp-field-label" }, "语言"),
						h("select", { className: "ib-rp-select", value: form.language, onChange: event => set("language", event.target.value) },
							h("option", { value: "zh" }, "中文"), h("option", { value: "en" }, "English"))),
					h("label", { className: "ib-rp-field" }, h("span", { className: "ib-rp-field-label" }, "拟投稿日期"),
						h("input", { className: "ib-rp-input", type: "text", placeholder: "YYYY-MM-DD", value: form.submissionDate, onChange: event => set("submissionDate", event.target.value) }))),
				h("div", { className: "ib-rp-authors" },
					h("div", { className: "ib-rp-authors-head" }, h("span", { className: "ib-rp-field-label" }, "作者与单位"),
						h("button", { type: "button", className: "ib-rw-mini-btn", onClick: addAuthor }, h(Icon, { name: "plus", size: 14 }), "添加作者")),
					form.authors.map((author, index) => h("div", { key: index, className: "ib-rp-author-row" },
						AUTHOR_FIELDS.map(([key, label]) => h("input", { key, className: "ib-rp-input", type: "text", placeholder: label, value: author[key], onChange: event => setAuthor(index, key, event.target.value) })),
						h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "移除作者", onClick: () => removeAuthor(index) }, h(Icon, { name: "close", size: 15 }))))),
				textarea("importance", "一、选题为何重要（当前时机）"),
				textarea("significance", "二、更广泛的意义"),
				textarea("readership", "三、目标读者"),
				textarea("existingReviews", "四、已有综述与差异化"),
				h("div", { className: "ib-rp-template" },
					h("label", { className: "ib-rp-field" }, h("span", { className: "ib-rp-field-label" }, "版式模板（来自模板管理 · 申请书模板）"),
						h("select", { className: "ib-rp-select", value: templateChoice, onChange: event => void chooseTemplate(event.target.value) },
							h("option", { value: "" }, "无模板（默认版式）"),
							proposal?.proposalTemplate && !proposal?.proposalTemplateRef ? h("option", { value: "__custom__" }, "自定义（当前已保存契约）") : null,
							templates.map(row => h("option", { key: `${row.id}@${row.version}`, value: `${row.id}@${row.version}` }, `${row.name}（v${row.version}）`)),
							templateChoice && templateChoice !== "__custom__" && !templates.some(row => `${row.id}@${row.version}` === templateChoice)
								? h("option", { value: templateChoice }, `当前来源模板 ${templateChoice}（不在列表）`) : null)),
					h("label", { className: "ib-rw-check", "data-on": form.template.enabled ? "true" : undefined },
						h("input", { type: "checkbox", checked: form.template.enabled, onChange: event => setTemplate("enabled", event.target.checked) }),
						h("span", null, "启用版式契约（导出与校验按契约执行；关闭则保持默认版式）")),
					form.template.enabled ? h("div", { className: "ib-rp-template-fields" },
						templateRef ? h("p", { className: "ib-rw-hint" }, `基于模板 ${templateRef.id}@${templateRef.version ?? "最新"}：以下字段可逐项覆盖，保存值优先于模板。`) : null,
						h(ProposalLayoutFields, { value: form.template, onChange: setTemplate, ui: { row: "ib-rp-field-row", field: "ib-rp-field", label: "ib-rp-field-label", input: "ib-rp-input", select: "ib-rp-select" } })) : null),
				proposal ? h("p", { className: "ib-rw-hint" }, `当前书目 ${(proposal.bibliographyPaperIds ?? []).length} 篇（=章节关键文献并集，只读派生）· 延伸阅读 ${(proposal.additionalReadingPaperIds ?? []).length} 篇。修改章节关键文献请用科研助手 lab_review_save_proposal，书目自动同步。`) : null),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", onClick: onClose }, "取消"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy, onClick: () => void save() }, busy ? "保存中…" : "保存申请书"))));
}

/** 骨架版本选择：从模板管理已保存的「综述骨架参考」中选一个，任务冻结快照但不改大纲。 */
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
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "选择综述骨架参考", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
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
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "骨架对照大纲", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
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

function ResearchProgress({ sections, packages, reports, papers, run, busy }) {
	const byPackage = new Map();
	for (const report of reports) if (!byPackage.has(report.workPackageId)) byPackage.set(report.workPackageId, report);
	const submitted = packages.filter(row => byPackage.get(row.id)?.status === "submitted").length;
	return h("div", null,
		h("p", { className: "ib-rw-hint" }, `已提交 ${submitted} / ${packages.length} 份调研报告`),
		h("progress", { value: submitted, max: packages.length || 1, style: { width: "100%", accentColor: "var(--rw-teal)" } }),
		sections.map(section => {
			const rows = packages.filter(row => row.sectionIds?.includes(section.id));
			return h("section", { key: section.id, className: "ib-flow-section" },
				h("b", null, section.title),
				!rows.length && h("span", { className: "ib-rw-hint" }, " · 待规划"),
				rows.map(row => {
					const report = byPackage.get(row.id);
					const failed = row.status === "failed";
					const done = report?.status === "submitted";
					const count = report?.paperIds?.length ?? Object.values(papers).filter(p => p.sectionIds?.includes(section.id)).length;
					return h("details", { key: row.id },
						h("summary", null, row.title, " · ", h(Chip, { tone: failed ? "danger" : done ? "ok" : "run" },
							failed ? "检索失败" : done ? "已提交" : WORK_STATUS_LABELS[row.status] ?? row.status), ` · ${count} 篇`),
						failed && h("button", { className: "ib-rw-btn", disabled: busy, onClick: () => run(row.id) }, "重试检索"),
						report ? h(MarkdownView, { text: directionReportMarkdown(report, row.title, papers) }) : row.objective);
				}));
		}));
}

export function ProposalWorkbench({ review, snapshot, proposalData, reports, sections, api, notify, onBack, onTalk, chatBusy, send, onRefresh, taskError }) {
	const [modal, setModal] = useState(null);
	const [pending, setPending] = useState(false);
	const [phase, setPhase] = useState("editing");
	const formId = useId();
	const proposal = proposalData?.proposal;
	const state = proposalData?.proposalState ?? review.proposalState;
	const packages = snapshot.outline.workPackages.filter(row => !row.deleted);
	const papers = useMemo(() => Object.fromEntries(snapshot.papers.map(p => [p.paperId, p])), [snapshot.papers]);
	const planning = !proposal && !reports.length && ["draft", "queued"].includes(review.runStatus);
	const stage = proposal ? "申请书全文" : !planning ? "分节检索进度" : sections.length ? "分节大纲" : "综述需求";
	const ready = researchPlanReady(sections, packages);
	const remaining = snapshot.download.items.length;
	const step = reviewStep({ review, planning, sections, state, proposal, remaining });
	const submitted = packages.filter(row => reports.some(report => report.workPackageId === row.id && report.status === "submitted")).length;
	const status = planning ? (sections.length ? (ready ? "待确认" : "规划中") : (phase === "sent" ? "生成大纲中" : "待填写"))
		: step === "materials" ? `待下载 ${remaining} 篇` : step === "writing" ? "待开始"
		: review.proposalError ? "汇总失败" : review.runStatus === "paused" ? "已暂停" : review.runStatus === "failed" ? "检索失败"
		: state === "researching" ? `${submitted} / ${packages.length} 份报告` : PROPOSAL_STATE_LABELS[state];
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
	const button = (text, action, disabled = false, primary = false) => h("button", {
		className: "ib-rw-btn", type: "button", disabled, "data-primary": primary || undefined, onClick: action
	}, text);
	const dialogs = { review, proposal, api, notify, onRefresh, onClose: () => setModal(null) };
	const progress = h(ResearchProgress, { sections, packages, reports, papers, busy,
		run: workPackageId => run(() => api.retryStep(review.id, { workPackageId })) });
	const actions = h("div", { className: "ib-flow-tools" },
		taskError && h("div", { role: "alert", className: "ib-rw-error" }, taskError, button("重试", onRefresh)),
		review.proposalError && h("div", { className: "ib-rw-error" }, review.proposalError.message || "综合失败"),
		planning && !sections.length && (phase === "sent" ? button("返回填写", () => setPhase("editing")) :
			h("button", { type: "submit", form: formId, className: "ib-rw-btn", "data-primary": true, disabled: phase === "saving" },
				phase === "saving" ? "提交中…" : "生成分节大纲")),
		planning && !sections.length && phase !== "sent" && button(review.skeletonRef ? "更换骨架" : "选择骨架", () => setModal("skeleton")),
		planning && sections.length > 0 && review.skeletonRef && button("对照骨架", () => setModal("compare")),
		planning && sections.length > 0 && button("开始调研", () => run(() => api.start(review.id, crypto.randomUUID(), review.revision)), busy || !ready, true),
		planning && sections.length > 0 && !ready && button("补全计划", () => run(() => send(planningPrompt(review.id))), pending),
		state === "supplement_pending" && button("处理补检", () => setModal("supplement"), pending, true),
		!planning && !proposal && review.runStatus === "paused" && state !== "supplement_pending" && button("继续调研", () => run(() => api.resume(review.id)), pending, true),
		proposal && h("div", { className: "ib-flow-group" },
			button("全文撰写", () => run(() => api.startFulltext(review.id, {}, review.revision)), busy || remaining > 0 || state !== "completed" || !!taskError, true),
			button("上传文献", () => setModal("upload"), false, remaining > 0),
			button(`待下载 ${remaining} 篇`, () => setModal("papers"))),
		!planning && h("div", { className: "ib-flow-group" },
			button("分节检索进度", () => setModal("research")),
			reports.some(row => row.status === "submitted") && !packages.some(row => ["pending", "running", "ready"].includes(row.status)) && button(review.proposalError ? "重试汇总" : "重新汇总", () => run(() => api.synthesizeProposal(review.id)), busy),
			proposal && button("编辑申请书", () => setModal("edit")),
			proposal && button("校验申请书", () => setModal("validate")),
			proposal && button("导出申请书", () => setModal("export"))));
	return h("div", { className: "ib-review-root ib-review-wb-root ib-rp-root", "aria-label": "综述申请书工作台" },
		h(ReviewLayout, { step, status, title: review.title, documentKey: stage, actions, onBack, onTalk, chatBusy, editing: planning && !sections.length },
			planning && !sections.length && h(RequirementsForm, { review, api, send, onRefresh, formId, phase, setPhase }),
			!planning && !proposal && h("div", { className: "ib-flow-copy" },
				h("h1", null, review.title),
				sections.map(section => {
					const rows = packages.filter(row => row.sectionIds?.includes(section.id));
					return h("section", { key: section.id }, h("h2", null, section.title),
						!rows.length && h("p", null, "待规划"),
						rows.map(row => {
							const report = reports.find(item => item.workPackageId === row.id);
							const label = report?.status === "submitted" ? "已提交" : WORK_STATUS_LABELS[row.status] ?? row.status;
							const count = report?.paperIds?.length ?? snapshot.papers.filter(p => p.sectionIds?.includes(section.id)).length;
							return h("p", { key: row.id }, `${row.title} · ${label} · ${count} 篇`);
						}));
				})),
			(planning && sections.length > 0 || proposal) && h(ReviewReader, { review, send, notify,
				target: proposal ? { kind: "申请书", id: proposal.id, revision: proposal.revision } : { kind: "分节大纲", version: snapshot.outline.outlineVersion } },
				!proposal && h("h1", null, review.title),
				h(ChapterBody, { body: proposal ? proposalPreviewMarkdown(proposal, papers, sections) : outlineMarkdown(snapshot.outline.sections) }))),
		modal === "research" && h(ReviewDialog, { title: "分节检索进度", close: dialogs.onClose }, progress),
		modal === "skeleton" && h(SkeletonPickerDialog, dialogs),
		modal === "compare" && h(SkeletonCompareDialog, { ...dialogs, sections }),
		modal === "supplement" && state === "supplement_pending" && h(ReviewDialog, { title: "处理补检", close: dialogs.onClose }, h(SupplementApprovalBanner, dialogs)),
		modal === "papers" && h("div", { role: "dialog", className: "ib-rw-modal", "aria-label": "待下载文献" },
			h("div", { className: "ib-rw-dialog ib-rw-dialog-wide" }, h("div", { className: "ib-rw-dialog-head" }, h("b", null, "待下载文献"), button("关闭", dialogs.onClose)),
				h("div", { className: "ib-rw-papers" }, h(PapersPanel, { ...dialogs, sections, downloadOnly: true, downloadSnapshot: snapshot.download })))),
		modal === "upload" && h(MaterialBacklogDialog, dialogs),
		modal === "export" && h(ProposalExportDialog, dialogs),
		modal === "validate" && h(ProposalValidateDialog, dialogs),
		modal === "edit" && h(ProposalEditDialog, { ...dialogs, onSaved: onRefresh }));

}
