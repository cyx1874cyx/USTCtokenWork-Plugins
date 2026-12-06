/**
 * iBM Lab 文献综述 — 第一阶段「综述申请书」工作台。
 *
 * 左：研究方向（工作包 + 报告状态）与最终大纲；中：申请书 / 方向报告预览与编辑；
 * 右：待获取文献 + 方向子智能体对话。顶栏：阶段 / 调度状态 / 报告进度 / 重新汇总 / 导出申请书。
 * 数据由 review-panel 轮询注入；本组件只管展示与交互，所有写入经 api（review_* remote）。
 * 申请阶段只读题录与摘要、无需全文 PDF；全文写作工作台（ReviewWorkbench）保持独立。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { h, layoutFormOf, buildLayoutContract, layoutWordBudgetValid, ProposalLayoutFields } from "dsh-lab-agent/client-sdk";
import {
	STAGE_LABELS, PROPOSAL_STATE_LABELS, DIRECTION_TASK_TYPE_LABELS, DIRECTION_REPORT_STATUS_LABELS,
	PROPOSAL_DOC_STATUS_LABELS, WORK_STATUS_LABELS, EXPORT_FORMATS, EXPORT_FORMAT_LABELS, EXPORT_MIME,
	downloadBase64File, reviewErrorMessage, flattenSections
} from "./review-api.js";
import { proposalPreviewMarkdown, directionReportMarkdown } from "./review-display.js";
import { MarkdownView } from "./markdown-view.js";
import { PapersPanel } from "./papers-panel.js";

const BUSY_STATES = new Set(["synthesizing", "supplementing", "generating", "exporting"]);
const STATE_TONES = { researching: "run", reports_ready: "warn", synthesizing: "run", supplement_pending: "warn", supplementing: "run", generating: "run", exporting: "run", completed: "ok" };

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

function DirectionRow({ wp, report, selected, onSelect }) {
	const status = report ? (report.status === "submitted" ? "ok" : "warn") : (wp.status === "succeeded" ? "ok" : wp.status === "running" ? "run" : "muted");
	const statusLabel = report ? DIRECTION_REPORT_STATUS_LABELS[report.status] : (WORK_STATUS_LABELS[wp.status] ?? wp.status);
	return h("button", { type: "button", className: "ib-rp-direction", "data-selected": selected ? "true" : undefined, onClick: onSelect },
		h("span", { className: "ib-rw-dot", "data-tone": status }),
		h("span", { className: "ib-rp-direction-body" },
			h("span", { className: "ib-rp-direction-title" }, wp.title || "未命名方向"),
			h("span", { className: "ib-rp-direction-meta" }, DIRECTION_TASK_TYPE_LABELS[wp.taskType] ?? wp.taskType, " · ", statusLabel)),
		report ? h("span", { className: "ib-rp-direction-count" }, `${(report.paperIds ?? []).length} 篇`) : null);
}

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

/** 左侧「需求与大纲」中的骨架入口：选择版本 + 打开对照；写入前不改变任务。 */
export function SkeletonReferenceEntry({ review, sections, api, notify, onRefresh }) {
	const [modal, setModal] = useState(null);
	const ref = review?.skeletonRef ?? null;
	return h("div", null,
		h("div", { className: "ib-rp-outline-head", style: { marginTop: 4 } }, h(Icon, { name: "list", size: 15 }), h("b", null, "骨架参考"), h("span", { className: "ib-rw-pane-sub" }, ref ? `v${ref.version}` : "未选择")),
		h("div", { style: { padding: "4px 10px 8px", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } },
			ref ? h("span", { style: { fontSize: 11.5, color: "var(--ib-text)", flex: "1 1 100%" }, title: ref.name }, `当前：${ref.name}`) : h("span", { style: { fontSize: 11, color: "var(--ib-muted, #8a8a84)", flex: "1 1 100%" } }, "可选：按一篇申请书/综述的章节组织方式规划大纲。"),
			h("button", { type: "button", className: "ib-rw-mini-btn", onClick: () => setModal("picker") }, ref ? "更换" : "选择骨架"),
			ref ? h("button", { type: "button", className: "ib-rw-mini-btn", onClick: () => setModal("compare") }, "对照大纲") : null),
		modal === "picker" ? h(SkeletonPickerDialog, { review, api, notify, onClose: () => setModal(null), onRefresh }) : null,
		modal === "compare" ? h(SkeletonCompareDialog, { review, sections, api, notify, onClose: () => setModal(null), onRefresh }) : null);
}

/**
 * 申请书定稿 → 全文写作转场配置。
 * 目标字数/语言计划/目标期刊/引用格式写入综述状态（review-store），并展示将继承的
 * 文献、方向报告、章节与工作包数量；确认后初始化全文工作包并启动调度。
 */
function FulltextTransitionDialog({ review, snapshot, reports, sections, api, notify, onClose, onRefresh }) {
	const requirements = review?.requirements ?? {};
	const initialWords = Number(requirements.targetLength?.value ?? 6000);
	const [targetWordCount, setTargetWordCount] = useState(Number.isFinite(initialWords) ? initialWords : 6000);
	const [draftLanguage, setDraftLanguage] = useState(requirements.languagePlan?.draft ?? "中文");
	const [finalLanguage, setFinalLanguage] = useState(requirements.languagePlan?.final ?? "中文");
	const [submissionLanguage, setSubmissionLanguage] = useState(requirements.languagePlan?.submission ?? "English");
	const [targetJournal, setTargetJournal] = useState(requirements.targetJournal ?? "");
	const [citationFormat, setCitationFormat] = useState(requirements.citationFormat ?? "numeric");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const submittedReports = (reports ?? []).filter(report => report.status === "submitted");
	const paperCount = new Set((snapshot?.papers ?? []).map(paper => paper.paperId)).size;
	const topSections = (sections ?? []).filter(section => !section.parentId).length;
	const confirm = async () => {
		if (busy) return;
		const words = Number(targetWordCount);
		if (!Number.isInteger(words) || words < 500 || words > 500000) { setError("目标字数必须是 500–500000 的整数"); return; }
		setBusy(true);
		setError("");
		try {
			const result = await api.startFulltext(review.id, {
				targetWordCount: words,
				languagePlan: {
					draft: draftLanguage.trim() || null,
					final: finalLanguage.trim() || null,
					submission: submissionLanguage.trim() || null
				},
				targetJournal: targetJournal.trim(),
				citationFormat: citationFormat.trim() || "numeric"
			}, review.revision);
			const stats = result?.stats ?? {};
			notify(result?.scheduleError
				? `已进入全文写作（${stats.workPackageCount ?? 0} 个工作包），但调度启动失败：${result.scheduleError}`
				: `已进入全文写作：继承 ${stats.paperCount ?? 0} 篇文献、${stats.mappedReportCount ?? 0} 份方向报告，初始化 ${stats.workPackageCount ?? 0} 个工作包`);
			await onRefresh?.();
			onClose();
		} catch (transitionError) { setError(reviewErrorMessage(transitionError)); }
		finally { setBusy(false); }
	};
	const field = (label, input) => h("label", { style: { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: "var(--ib-text)" } },
		h("span", { style: { fontWeight: 600 } }, label), input);
	const textInput = (value, onChange, extra = {}) => h("input", {
		value, onChange: event => onChange(event.target.value), style: {
			width: "100%", boxSizing: "border-box", fontSize: 12, lineHeight: 1.6, padding: "6px 8px",
			border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)"
		}, ...extra
	});
	return h("div", { className: "ib-rw-modal", role: "dialog", "aria-modal": true, "aria-label": "进入全文写作", onClick: event => { if (event.target === event.currentTarget) onClose(); } },
		h("div", { className: "ib-rw-dialog", style: { maxWidth: 640 } },
			h("div", { className: "ib-rw-dialog-head" }, h("h3", null, "进入全文写作"), h("button", { type: "button", className: "ib-rw-icon-btn", "aria-label": "关闭", onClick: onClose }, h(Icon, { name: "close" }))),
			h("p", { className: "ib-rw-hint" }, `将继承当前文献池（${paperCount} 篇）、${submittedReports.length} 份已提交方向报告、${topSections} 个顶层章节与骨架参考，按大纲初始化全文写作工作包并启动写作。`),
			h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, margin: "10px 0" } },
				field("目标总字数", textInput(String(targetWordCount), value => setTargetWordCount(value), { type: "number", min: 500, max: 500000 })),
				field("目标期刊", textInput(targetJournal, setTargetJournal, { placeholder: "可留空" })),
				field("引用格式", textInput(citationFormat, setCitationFormat, { placeholder: "numeric / author-year / Vancouver" }))),
			h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, minmax(120px, 1fr))", gap: 10, margin: "10px 0" } },
				field("语言计划 · 起草", textInput(draftLanguage, setDraftLanguage)),
				field("语言计划 · 定稿", textInput(finalLanguage, setFinalLanguage)),
				field("语言计划 · 投稿", textInput(submissionLanguage, setSubmissionLanguage))),
			h("p", { className: "ib-rw-hint" }, "配置会持久化到综述任务并同步到写作风格；转场后仍可在科研助手中调整需求。申请书阶段工作包将归档，方向报告与文献池保留。"),
			error ? h("div", { className: "ib-rw-error", role: "alert" }, error) : null,
			h("div", { className: "ib-rw-dialog-actions" },
				h("button", { type: "button", className: "ib-rw-btn", disabled: busy, onClick: onClose }, "取消"),
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy, onClick: () => void confirm() }, busy ? "正在转场…" : "确认进入全文写作"))));
}

export function ProposalWorkbench({
	review, snapshot, proposalData, reports, sections, api, projectId, notify,
	onBack, onTalk, chatBusy, createBusy, onOpenDirectionChat, onOpenReadingFolder, onRefresh, taskError, onRetry
}) {
	const [mode, setMode] = useState("proposal");
	const [selectedWpId, setSelectedWpId] = useState("");
	const [modal, setModal] = useState(null);
	const [busySynth, setBusySynth] = useState(false);
	const [pane, setPane] = useState("paper");

	const proposal = proposalData?.proposal ?? null;
	const proposalState = proposalData?.proposalState ?? review?.proposalState ?? "researching";
	const proposalError = review?.proposalError ?? null;
	const workPackages = useMemo(() => (snapshot?.outline?.workPackages ?? []).filter(wp => !wp.deleted), [snapshot?.outline?.workPackages]);
	const outlineSections = useMemo(() => flattenSections(snapshot?.outline?.sections ?? []), [snapshot?.outline?.sections]);
	const papersById = useMemo(() => Object.fromEntries((snapshot?.papers ?? []).map(paper => [paper.paperId, paper])), [snapshot?.papers]);
	const reportByWp = useMemo(() => {
		const map = new Map();
		for (const report of reports ?? []) if (report.workPackageId && !map.has(report.workPackageId)) map.set(report.workPackageId, report);
		return map;
	}, [reports]);
	const submittedCount = proposalData?.submittedDirectionReportCount ?? (reports ?? []).filter(r => r.status === "submitted").length;
	const totalDirections = workPackages.length;
	const busy = BUSY_STATES.has(proposalState);
	const selectedWp = workPackages.find(wp => wp.id === selectedWpId) ?? null;
	const selectedReport = selectedWp ? reportByWp.get(selectedWp.id) ?? null : null;

	const proposalMd = useMemo(() => proposalPreviewMarkdown(proposal, papersById, outlineSections), [proposal, papersById, outlineSections]);
	const reportMd = useMemo(() => directionReportMarkdown(selectedReport, selectedWp?.title, papersById), [selectedReport, selectedWp, papersById]);

	const selectDirection = useCallback(id => { setSelectedWpId(id); setMode("report"); setPane("paper"); }, []);
	const synthesize = useCallback(async () => {
		if (busySynth || busy) return;
		setBusySynth(true);
		try { await api.synthesizeProposal(review.id); notify("已触发跨方向综合，完成后自动导出申请书"); await onRefresh?.(); }
		catch (error) { notify(reviewErrorMessage(error)); }
		finally { setBusySynth(false); }
	}, [api, review, busySynth, busy, notify, onRefresh]);

	if (!snapshot) return h("div", { className: "ib-review-root ib-review-wb-root" }, h("div", { className: "ib-rw-loading", role: "status" }, "正在读取综述申请书…"));

	const stateLabel = PROPOSAL_STATE_LABELS[proposalState] ?? proposalState;
	const progressPct = totalDirections ? Math.round(submittedCount / totalDirections * 100) : 0;

	return h("div", { className: "ib-review-root ib-review-wb-root ib-rp-root", "aria-label": "综述申请书工作台" },
		h("div", { className: "ib-rw-topbar" },
			h("button", { type: "button", className: "ib-rw-back", onClick: onBack }, h(Icon, { name: "back", size: 18 }), "任务列表"),
			h("span", { className: "ib-rw-topbar-divider" }),
			h("h2", { className: "ib-rw-title", title: review?.title }, review?.title || "正在读取…"),
			review ? h(Chip, { tone: "run" }, STAGE_LABELS[review.stage] ?? "综述申请书") : null,
			review ? h(Chip, { tone: STATE_TONES[proposalState] ?? "run" }, stateLabel) : null,
			h("span", { className: "ib-rp-progress" }, `方向报告 ${submittedCount} / ${totalDirections}`),
			h("div", { className: "ib-rw-topbar-actions" },
				h("button", { type: "button", className: "ib-rw-btn", disabled: !review || submittedCount === 0 || busy || busySynth, title: submittedCount === 0 ? "至少一份已提交方向报告后可综合" : "跨方向综合并自动导出", onClick: () => void synthesize() }, h(Icon, { name: "sparkle", size: 16 }), busy || busySynth ? "综合中…" : "重新汇总"),
				h("button", { type: "button", className: "ib-rw-btn", disabled: !proposal, onClick: () => setModal("validate") }, h(Icon, { name: "check", size: 16 }), "校验申请书"),
				h("button", { type: "button", className: "ib-rw-btn", disabled: !proposal, onClick: () => setModal("export") }, h(Icon, { name: "export", size: 16 }), "导出申请书"),
				proposalState === "completed" && proposal ? h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: busy || busySynth, onClick: () => setModal("fulltext") }, h(Icon, { name: "sparkle", size: 16 }), "进入全文写作") : null,
				h("button", { type: "button", className: "ib-rw-btn", "data-primary": true, disabled: chatBusy || createBusy || !review, onClick: () => void onTalk() }, h(Icon, { name: "sparkle", size: 16 }), chatBusy ? "打开中…" : "科研助手"))),
		taskError ? h("div", { className: "ib-rw-error", role: "alert" }, h("span", null, taskError), h("button", { type: "button", className: "ib-rw-btn", "data-small": true, onClick: () => void onRetry() }, "重试")) : null,
		proposalError ? h("div", { className: "ib-rw-error", role: "alert" }, h("span", null, `申请书流程：${proposalError.message ?? proposalError.code ?? "未知错误"}`), h("button", { type: "button", className: "ib-rw-btn", "data-small": true, disabled: busy || busySynth, onClick: () => void synthesize() }, "重试综合")) : null,
		proposalState === "supplement_pending" && review ? h(SupplementApprovalBanner, { review, proposal, api, notify, onRefresh }) : null,
		busy ? h("div", { className: "ib-rp-busy", role: "status" }, h(Icon, { name: "sparkle", size: 15 }), `${stateLabel}…完成后自动刷新并导出申请书 DOCX。`) : null,
		proposalState === "completed" ? h("div", { className: "ib-rp-done", role: "status", style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } }, h(Icon, { name: "check", size: 15 }), h("span", null, "申请书已定稿。可先配置目标字数、语言计划、目标期刊与引用格式，再一键进入全文写作。"), h("button", { type: "button", className: "ib-rw-btn", "data-small": true, "data-primary": true, disabled: !!busy || busySynth, onClick: () => setModal("fulltext") }, "进入全文写作")) : null,
		h("div", { className: "ib-rw-paneswitch", role: "tablist", "aria-label": "申请书工作台视图" },
			[["outline", "方向"], ["paper", "预览"], ["links", "文献"]].map(([id, label]) =>
				h("button", { key: id, type: "button", role: "tab", "aria-selected": pane === id, className: "ib-rw-paneswitch-btn", "data-active": pane === id ? "true" : undefined, onClick: () => setPane(id) }, label))),
		h("main", { className: "ib-rw-grid ib-rp-grid", "data-pane": pane },
			h("aside", { className: "ib-rw-pane ib-rw-outline", "aria-label": "研究方向与大纲" },
				h("div", { className: "ib-rw-pane-head" }, h("span", { className: "ib-rw-pane-title" }, h(Icon, { name: "list" }), h("b", null, "研究方向"), h("span", { className: "ib-rw-pane-sub" }, `${totalDirections} 个方向`))),
				h("div", { className: "ib-rw-outline-scroll" },
					h("button", { type: "button", className: "ib-rp-proposal-entry", "data-selected": mode === "proposal" ? "true" : undefined, onClick: () => { setMode("proposal"); setPane("paper"); } },
						h(Icon, { name: "doc", size: 16 }), h("span", null, "综述申请书"),
						proposal ? h("span", { className: "ib-rw-chip", "data-tone": proposal.status === "generated" ? "ok" : "warn" }, PROPOSAL_DOC_STATUS_LABELS[proposal.status] ?? proposal.status) : null),
					h(SkeletonReferenceEntry, { review, sections: outlineSections, api, notify, onRefresh }),
					totalDirections === 0 ? h("div", { className: "ib-rw-empty" }, "正在与科研助手明确需求并划分研究方向。")
						: workPackages.map(wp => h(DirectionRow, { key: wp.id, wp, report: reportByWp.get(wp.id), selected: mode === "report" && selectedWpId === wp.id, onSelect: () => selectDirection(wp.id) })),
					h("div", { className: "ib-rp-outline-head" }, h(Icon, { name: "list", size: 15 }), h("b", null, "最终大纲"), h("span", { className: "ib-rw-pane-sub" }, `${outlineSections.length} 节`)),
					outlineSections.length === 0 ? h("div", { className: "ib-rw-empty" }, "大纲提交后显示在这里。")
						: h("div", { className: "ib-rp-outline-list" }, outlineSections.map(section => h("div", { key: section.id, className: "ib-rp-outline-item", title: section.organizationNote || section.goal || "" },
						h("span", { style: { display: "block" } }, section.title || "未命名章节"),
						section.organizationNote ? h("span", { style: { display: "block", fontSize: 10.5, color: "var(--ib-muted, #8a8a84)", lineHeight: 1.5, marginTop: 2 } }, section.organizationNote) : null)))),
				h("div", { className: "ib-rw-outline-foot" },
					h("div", { className: "ib-rw-progress-label" }, h(Icon, { name: "doc", size: 15 }), h("span", null, `方向报告已提交 ${submittedCount} / ${totalDirections}`)),
					h("div", { className: "ib-rw-progress" }, h("div", { className: "ib-rw-progress-fill", style: { width: `${progressPct}%` } })))),
			h("section", { className: "ib-rw-pane ib-rw-paper-pane ib-rp-preview", "aria-label": mode === "proposal" ? "申请书预览" : "方向报告预览" },
				h("div", { className: "ib-rp-preview-head" },
					h("b", null, mode === "proposal" ? "申请书预览" : (selectedWp?.title || "方向报告")),
					mode === "proposal" && proposal ? h("button", { type: "button", className: "ib-rw-mini-btn", onClick: () => setModal("edit") }, h(Icon, { name: "edit", size: 14 }), "编辑") : null),
				h("div", { className: "ib-rp-preview-scroll" },
					mode === "proposal"
						? (proposal ? h(MarkdownView, { text: proposalMd, className: "ib-review-md" })
							: h("div", { className: "ib-rw-empty" }, submittedCount === 0 ? "方向子智能体提交报告后，点击「重新汇总」生成申请书。" : "点击「重新汇总」跨方向综合生成申请书。"))
						: (selectedReport ? h(MarkdownView, { text: reportMd, className: "ib-review-md" })
							: h("div", { className: "ib-rw-empty" }, selectedWp ? "该方向尚未保存报告。子智能体检索并阅读摘要后形成方向调研报告。" : "从左侧选择一个研究方向查看报告。")))),
			h("aside", { className: "ib-rw-pane ib-rw-links ib-rp-links", "aria-label": "文献与子智能体" },
				h("div", { className: "ib-rw-links-head" }, h("b", null, "文献与子智能体"), h("span", { className: "ib-rw-links-sub" }, mode === "report" && selectedWp ? (selectedWp.title || "") : "待获取文献")),
				h("div", { className: "ib-rw-links-scroll" },
					mode === "report" && selectedWp ? h("section", { className: "ib-rw-links-section" },
						h("h3", { className: "ib-rw-links-title" }, "方向子智能体"),
						h("div", { className: "ib-rw-agent" },
							h("div", { className: "ib-rw-agent-body" },
								h("div", { className: "ib-rw-agent-head" }, h("b", null, selectedWp.title || "方向调研"), h(Chip, { tone: selectedReport?.status === "submitted" ? "ok" : "run" }, selectedReport ? DIRECTION_REPORT_STATUS_LABELS[selectedReport.status] : WORK_STATUS_LABELS[selectedWp.status])),
								h("p", { className: "ib-rw-agent-summary" }, selectedWp.objective || "检索并阅读题录与摘要，筛选有效文献，形成方向调研报告。"),
								h("div", { className: "ib-rw-agent-foot" },
									h("button", { type: "button", className: "ib-rw-link-btn", disabled: !selectedReport?.workerSessionId, title: selectedReport?.workerSessionId ? "进入科研助手，与该方向子智能体继续对话" : "该方向尚未绑定子智能体对话", onClick: () => onOpenDirectionChat?.(selectedReport) }, "查看对话", h(Icon, { name: "external", size: 13 })))))) : null,
					h("section", { className: "ib-rw-links-section ib-rp-papers" },
						h(PapersPanel, { key: review?.id, review, api, notify, sections, onRefresh }))))),
		modal === "export" && review ? h(ProposalExportDialog, { review, proposal, api, notify, onClose: () => setModal(null) }) : null,
		modal === "validate" && review ? h(ProposalValidateDialog, { review, proposal, api, onClose: () => setModal(null) }) : null,
		modal === "edit" && review ? h(ProposalEditDialog, { review, proposal, api, notify, onClose: () => setModal(null), onSaved: onRefresh }) : null,
		modal === "fulltext" && review ? h(FulltextTransitionDialog, { review, snapshot, reports, sections: outlineSections, api, notify, onClose: () => setModal(null), onRefresh }) : null);
}