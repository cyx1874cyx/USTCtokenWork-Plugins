import { useState, useEffect, useCallback, useRef } from "react";
import { h } from "./h.js";
import { when, cloneForm } from "./lib.js";
import { layoutFormOf, buildLayoutContract, layoutWordBudgetValid, layoutContractSummary, ProposalLayoutFields } from "./proposal-layout.js";
import { skeletonNumbering } from "./skeleton-numbering.js";

// 模板管理组件：Templates/NoteTemplates/NoteTemplateForm/PptTemplates/PptTemplateImport/MetaEditor + SVG 图标
const TEMPLATE_TABS = [
	{ key: "notes", label: "阅读笔记模板", capability: "documents" },
	{ key: "proposal", label: "综述申请书模板", capability: "documents" },
	{ key: "skeleton", label: "综述骨架参考", capability: "documents" },
	{ key: "final", label: "综述最终格式模板", capability: "documents", placeholder: true },
	{ key: "ppt", label: "PPT 模板", capability: "documents" }
];
const MENU_ITEM_STYLE = { display: "block", width: "100%", textAlign: "left", border: 0, background: "transparent", padding: "8px 10px", fontSize: 12.5, color: "var(--ib-text)", cursor: "pointer", borderRadius: 6 };
const SCENARIO_CHIP = { fontSize: 11, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--ib-hair)", background: "var(--ib-panel)", color: "#2f5d50", whiteSpace: "nowrap", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis" };
function TemplateIcon({ name }) {
	const props = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, "aria-hidden": "true" };
	if (name === "notes") return h("svg", props, h("path", { d: "M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2z" }), h("path", { d: "M20 5a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 0 2-2z" }));
	if (name === "proposal") return h("svg", props, h("path", { d: "M6 3h8l4 4v14H6V3Z" }), h("path", { d: "M14 3v4h4" }), h("path", { d: "M9 12h6M9 16h4" }));
	if (name === "skeleton") return h("svg", props, h("path", { d: "M12 3v18" }), h("path", { d: "M5 6h7M5 12h7M5 18h7" }), h("path", { d: "M15 7h4M15 13h4M15 19h3" }));
	if (name === "final") return h("svg", props, h("path", { d: "M12 3 3 8l9 5 9-5-9-5Z" }), h("path", { d: "m3 13 9 5 9-5" }));
	return h("svg", props, h("rect", { x: 3, y: 4, width: 18, height: 13, rx: 1.5 }), h("path", { d: "M8 21h8M12 17v4" }));
}
export function Templates({ call, onBack, sections, onStartAgentChat, onCloseModal, projectId }) {
			const [tab, setTab] = useState("notes");
            const [capabilities, setCapabilities] = useState(null);
            const [capabilityError, setCapabilityError] = useState("");
            useEffect(() => { void call("capabilities").then(setCapabilities).catch(reason => setCapabilityError(reason.message)); }, [call]);
            // sections 用于把模板管理嵌进别的模块（如文献精读），只展示指定页签。
            const visibleTabs = TEMPLATE_TABS.filter(row => !Array.isArray(sections) || sections.length === 0 || sections.includes(row.key));
            // 嵌入文献精读等模块时，阅读笔记模板按场景改称精读模板。
            const embedded = Array.isArray(sections) && sections.length > 0;
            const labelFor = row => embedded && row.key === "notes" ? "精读模板" : row.label;
            // 最终产物页签是纯 UI 占位（无后端），不依赖 documents 能力。
            const tabEnabled = (key) => key === "final" ? true : Boolean(capabilities?.documents);
            const activeTab = visibleTabs.find(row => row.key === tab && tabEnabled(row.key))?.key ?? visibleTabs.find(row => !row.placeholder && tabEnabled(row.key))?.key ?? visibleTabs.find(row => tabEnabled(row.key))?.key ?? null;
			const [notes, setNotes] = useState({ loading: true, list: [], defaultId: null, error: "" });
			const [ppt, setPpt] = useState({ loading: true, list: [], error: "" });
			const [proposals, setProposals] = useState({ loading: true, list: [], defaultId: null, error: "" });
			const [skeletons, setSkeletons] = useState({ loading: true, list: [], error: "" });
			const loadNotes = useCallback(async () => {
				setNotes((s) => ({ ...s, loading: true, error: "" }));
				// kind：note = 单篇阅读笔记；review = 多篇文献综述（写综述时按它生成）
				try { const result = await call("note_templates_list", { request: { kind: "note" } }); setNotes({ loading: false, list: result.templates || [], defaultId: result.defaultId ?? null, error: "" }); }
				catch (reason) { setNotes((s) => ({ ...s, loading: false, list: s.list || [], error: reason.message })); }
			}, [call]);
			const loadProposals = useCallback(async () => {
				setProposals((s) => ({ ...s, loading: true, error: "" }));
				try { const result = await call("note_templates_list", { request: { kind: "proposal" } }); setProposals({ loading: false, list: result.templates || [], defaultId: result.defaultId ?? null, error: "" }); }
				catch (reason) { setProposals((s) => ({ ...s, loading: false, list: s.list || [], error: reason.message })); }
			}, [call]);
			// 默认模板是全局唯一的：任一类别里设置后所有列表都要刷新，
			// 否则其他标签页还显示旧的「默认」标记。
			const setDefault = useCallback(async (id) => {
				await call("note_templates_set_default", { request: { id } });
				await Promise.all([loadNotes(), loadProposals()]);
			}, [call, loadNotes, loadProposals]);
			const loadSkeletons = useCallback(async () => {
				setSkeletons((s) => ({ ...s, loading: true, error: "" }));
				try {
					const result = await call("note_templates_list", { request: { kind: "skeleton" } });
					setSkeletons({ loading: false, list: result.templates || [], error: "" });
				} catch (reason) { setSkeletons((s) => ({ ...s, loading: false, list: s.list || [], error: reason.message })); }
			}, [call]);
			const loadPpt = useCallback(async () => {
				setPpt((s) => ({ ...s, loading: true, error: "" }));
				try { const result = await call("templates_list"); setPpt({ loading: false, list: result.templates || [], error: "" }); }
				catch (reason) { setPpt((s) => ({ ...s, loading: false, list: s.list || [], error: reason.message })); }
			}, [call]);
			useEffect(() => { if (capabilities?.documents) { void loadNotes(); void loadProposals(); void loadSkeletons(); void loadPpt(); } }, [capabilities, loadNotes, loadProposals, loadSkeletons, loadPpt]);
			return h("div", { style: { display: "flex", flexDirection: "column", height: "100%", minHeight: 0, background: "var(--ib-bg)" } },
				capabilityError ? h("div", { className: "ib-error", role: "alert" }, capabilityError) : null,
				h("div", { style: { display: "flex", flex: 1, minHeight: 0, border: "1px solid var(--ib-hair)", borderRadius: 10, overflow: "hidden", background: "var(--ib-bg)" } },
					h("aside", { style: { width: 196, flex: "0 0 196px", borderRight: "1px solid var(--ib-hair)", background: "var(--ib-panel)", padding: "18px 10px" } },
						h("div", { style: { fontSize: 15, fontWeight: 600, color: "var(--ib-text)", margin: "0 10px 12px" } }, "模板分类"),
						visibleTabs.map(row => h("button", { key: row.key, disabled: !tabEnabled(row.key), onClick: () => setTab(row.key), style: { display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", marginBottom: 4, border: 0, borderRadius: 8, background: activeTab === row.key ? "var(--ib-accent-soft)" : "transparent", color: "var(--ib-text)", fontSize: 13, cursor: "pointer", textAlign: "left" } },
							h(TemplateIcon, { name: row.key }), h("span", null, labelFor(row))))),
					h("main", { style: { flex: 1, minWidth: 0, minHeight: 0, overflow: "auto", padding: "20px 22px" } },
						activeTab === "notes" ? h(NoteTemplates, { call, state: notes, reload: loadNotes, kind: "note", defaultId: notes.defaultId, onSetDefault: setDefault }) : (activeTab === "proposal" ? h(NoteTemplates, { call, state: proposals, reload: loadProposals, kind: "proposal", defaultId: proposals.defaultId, onSetDefault: setDefault }) : (activeTab === "skeleton" ? h(SkeletonTemplates, { call, state: skeletons, reload: loadSkeletons, onStartAgentChat, onCloseModal, projectId }) : (activeTab === "final" ? h(FinalTemplatesPlaceholder, null) : (activeTab === "ppt" ? h(PptTemplates, { call, state: ppt, reload: loadPpt }) : h("div", { className: "ib-empty" }, "模板功能尚未启用。")))))))
			);
		}

		/** 阅读笔记模板管理：列表 + 新建/编辑/复制/删除 + 查看要求 + 设为默认模板。 */
export function NoteTemplates({ call, state, reload, kind, defaultId, onSetDefault }) {
			const isProposal = kind === "proposal";
			const [mode, setMode] = useState("list"); // list | form
			const [editing, setEditing] = useState(null); // template row (null = 新建)
			const [draft, setDraft] = useState(null); // 导入的模板草稿（新建模式）
			const [busy, setBusy] = useState({});
			const [toast, setToast] = useState("");
			const [requirements, setRequirements] = useState(null);
			const [selectedId, setSelectedId] = useState(null);
			const [details, setDetails] = useState({});
			const [tab, setTab] = useState("preview"); // preview | requirements
			const [renaming, setRenaming] = useState(null); // { id, value }
			const [tagEditor, setTagEditor] = useState(null); // { id, value }
			const importRef = useRef(null);
			const [importing, setImporting] = useState(false);
			useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);
			useEffect(() => {
				if (!state.list.length) { setSelectedId(null); return; }
				setSelectedId((previous) => previous && state.list.some((row) => row.id === previous) ? previous : state.list[0].id);
			}, [state.list]);
			const selected = state.list.find((row) => row.id === selectedId) ?? state.list[0];
			const detail = selected ? details[selected.id] : undefined;
			useEffect(() => {
				if (!selected || details[selected.id]) return undefined;
				let alive = true;
				void call("note_templates_resolve", { request: { id: selected.id, version: selected.version } })
					.then((result) => { if (alive && result?.template) setDetails((old) => ({ ...old, [selected.id]: result.template })); })
					.catch(() => {});
				return () => { alive = false; };
			}, [call, selected?.id, selected?.version, details]);
			useEffect(() => { setRequirements(null); setTab("preview"); setRenaming(null); setTagEditor(null); }, [selected?.id]);
			const saveName = async (row) => {
				const value = String(renaming?.value ?? "").trim();
				setRenaming(null);
				if (!value || value === row.name) return;
				try {
					await call("note_templates_update", { request: { id: row.id, fields: { name: value } } });
					setDetails((old) => ({ ...old, [row.id]: { ...(old[row.id] || {}), name: value } }));
					await reload();
				} catch (reason) { setToast(reason.message || "重命名失败"); }
			};
			const saveTags = async (row) => {
				const tags = String(tagEditor?.value ?? "").split(/[,，]/).map((tag) => tag.trim()).filter(Boolean);
				setTagEditor(null);
				try {
					await call("note_templates_update", { request: { id: row.id, fields: { tags } } });
					await reload();
				} catch (reason) { setToast(reason.message || "更新适用场景失败"); }
			};
			const run = async (key, work) => {
				if (busy[key]) return;
				setBusy((old) => ({ ...old, [key]: true }));
				try { await work(); }
				catch (reason) { setToast(reason.message || "操作失败"); }
				finally { setBusy((old) => { const n = { ...old }; delete n[key]; return n; }); }
			};
			// 本次改版：全局唯一的默认模板。设置后 Agent 生成对应笔记时优先用它
			// （lab_note_templates_get 不传 id / 精读任务不传 noteTemplateId 都走它）。
			const setAsDefault = (row) => run(`def:${row.id}`, async () => {
				if (typeof onSetDefault !== "function") return;
				await onSetDefault(row.id);
				setToast(`已把「${row.name}」设为默认模板，科研助手生成${isProposal ? "申请书" : "笔记"}时优先使用它`);
			});
			const clearDefault = (row) => run(`def:${row.id}`, async () => {
				if (typeof onSetDefault !== "function") return;
				await onSetDefault(null);
				setToast(`已取消默认模板「${row.name}」`);
			});
			const remove = (row) => run(`del:${row.id}`, async () => {
				if (!window.confirm(`删除${isProposal ? "综述申请书" : "阅读笔记"}模板「${row.name}」？任务快照不受影响，历史版本仍可读。`)) return;
				await call("note_templates_delete", { request: { id: row.id } });
				// 删掉的正好是默认模板时顺手清掉设置，避免默认指向已删除的 id。
				if (defaultId === row.id && typeof onSetDefault === "function") await onSetDefault(null);
				setToast(`已删除模板「${row.name}」`); await reload(); setMode("list");
			});
			const showRequirements = (row) => run(`req:${row.id}`, async () => {
				setTab("requirements");
				if (requirements?.id === row.id) return;
				const result = await call("note_templates_prompt", { request: { id: row.id, version: row.version } });
				setRequirements({ id: row.id, name: result.name, prompt: result.prompt, data: result.requirements });
			});
			// 模板导入：选择 Markdown 模板文件，解析出章节骨架后进入保存表单。
			const openImported = async (event) => {
				const file = event.target.files?.[0];
				event.target.value = "";
				if (!file) return;
				setImporting(true);
				try {
					const text = await file.text();
					const result = await call("note_templates_parse_markdown", { request: { markdown: text, fileName: file.name || "" } });
					const parsed = result?.parsed;
					if (!parsed || !Array.isArray(parsed.sections) || parsed.sections.length === 0) throw new Error("未能从文件解析出章节标题（需使用 # / ## 标题）");
					setDraft({
						id: "", name: parsed.name || file.name.replace(/\.[^.]+$/, ""), audience: "课题组组会", language: "zh",
						length: parsed.length || "", topics: [], tags: [],
						sections: parsed.sections.map(s => ({ key: s.key, title: s.title, required: s.required !== false, hint: s.hint || "" })),
						styleRules: [], evidenceRequirements: [], outputRequirements: [],
						templateMarkdown: parsed.templateMarkdown || text, remark: `从文件导入：${file.name || ""}`
					});
					setEditing(null);
					setMode("form");
				} catch (reason) { setToast(reason.message || "导入模板失败"); }
				finally { setImporting(false); }
			};
			const openForm = (row, copy = false) => run("open", async () => {
				if (!row) { setEditing(null); setMode("form"); return; }
				const result = await call("note_templates_resolve", { request: { id: row.id, version: row.version } });
				setEditing(copy ? { ...result.template, _copy: true } : result.template);
				setMode("form");
			});
			if (mode === "form") return h(NoteTemplateForm, { call, initial: editing, draft, kind, onCancel: () => { setMode("list"); setEditing(null); setDraft(null); }, onSaved: () => { setMode("list"); setEditing(null); setDraft(null); void reload(); } });
			const isDefaultRow = (row) => defaultId === row.id;
			const toggleDefault = (row) => isDefaultRow(row) ? clearDefault(row) : setAsDefault(row);
			const sections = detail?.sections ?? [];
			const templateCard = (row) => {
				const active = row.id === selected?.id;
				return h("div", { key: row.id, role: "button", tabIndex: 0, onClick: () => setSelectedId(row.id), onKeyDown: (event) => { if (event.key === "Enter") setSelectedId(row.id); }, style: { cursor: "pointer", border: `1px solid ${active ? "#2f5d50" : "var(--ib-hair)"}`, borderRadius: 12, overflow: "hidden", background: "var(--ib-bg)", boxShadow: active ? "0 0 0 1px #2f5d50" : "none" } },
					h("div", { style: { position: "relative", height: 150, padding: 14, overflow: "hidden", background: "linear-gradient(135deg,#dcebe3 0%,#f6f3ea 72%)" } },
						h("div", { style: { fontSize: 9, letterSpacing: 1.6, color: "#3f5f55", textTransform: "uppercase", lineHeight: 1.5 } }, "Research", h("br"), isProposal ? "Proposal" : "Reading", h("br"), isProposal ? "Layout" : "Note"),
						h("div", { style: { position: "absolute", right: 14, top: 12, fontFamily: "Georgia, 'Songti SC', serif", fontSize: 18, color: "#2f5d50" } }, String(state.list.indexOf(row) + 1).padStart(2, "0")),
						h("div", { style: { position: "absolute", left: -40, right: -40, bottom: -80, height: 220, borderRadius: "50%", background: "repeating-radial-gradient(circle at 50% 100%, rgba(47,93,80,.18) 0 1px, transparent 1px 10px)" } })),
					h("div", { style: { padding: "10px 12px", display: "grid", gap: 6 } },
						renaming?.id === row.id
							? h("input", { autoFocus: true, value: renaming.value, onClick: (event) => event.stopPropagation(), onChange: (event) => setRenaming({ id: row.id, value: event.target.value }), onBlur: () => void saveName(row), onKeyDown: (event) => { event.stopPropagation(); if (event.key === "Enter") void saveName(row); if (event.key === "Escape") setRenaming(null); }, style: { width: "100%", fontSize: 13, padding: "3px 6px", border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)" } })
							: h("b", { title: "双击重命名", onDoubleClick: (event) => { event.stopPropagation(); setRenaming({ id: row.id, value: row.name }); }, style: { fontSize: 13, color: "var(--ib-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, row.name),
						h("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" } },
							isDefaultRow(row) ? h("span", { style: SCENARIO_CHIP }, "默认") : null,
							(row.tags || []).map((tag) => h("button", { key: tag, title: "点击修改适用场景", onClick: (event) => { event.stopPropagation(); setTagEditor({ id: row.id, value: (row.tags || []).join(", ") }); }, style: { ...SCENARIO_CHIP, cursor: "pointer" } }, tag)),
							h("button", { title: "添加适用场景", onClick: (event) => { event.stopPropagation(); setTagEditor({ id: row.id, value: (row.tags || []).join(", ") }); }, style: { ...SCENARIO_CHIP, cursor: "pointer", borderStyle: "dashed" } }, (row.tags || []).length ? "+ 场景" : "设置场景")),
						tagEditor?.id === row.id ? h("div", { style: { display: "flex", gap: 6 }, onClick: (event) => event.stopPropagation() },
							h("input", { autoFocus: true, value: tagEditor.value, placeholder: "生物, 材料, 工程", onChange: (event) => setTagEditor({ id: row.id, value: event.target.value }), onKeyDown: (event) => { event.stopPropagation(); if (event.key === "Enter") void saveTags(row); if (event.key === "Escape") setTagEditor(null); }, style: { flex: 1, minWidth: 0, fontSize: 11.5, padding: "3px 6px", border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)" } }),
							h("button", { className: "ib-btn", onClick: () => void saveTags(row), style: { padding: "3px 8px", fontSize: 11.5 } }, "保存")) : null));
			};
			const previewPanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "#faf7ef", padding: "26px 30px 18px", minHeight: 420, display: "flex", flexDirection: "column" } },
				h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, letterSpacing: 2, color: "#2f5d50", textTransform: "uppercase" } }, "Output Structure", h("span", null, "01")),
				h("div", { style: { height: 1, background: "rgba(47,93,80,.35)", margin: "10px 0 16px" } }),
				h("h2", { style: { margin: "0 0 6px", fontFamily: "Georgia, 'Songti SC', serif", fontSize: 30, color: "#123c33" } }, selected?.name ?? "（未选择模板）"),
				h("div", { style: { fontSize: 12, color: "#7a766a", marginBottom: 22 } }, isProposal ? "最终产物：申请书 DOCX / Markdown；版式契约如下" : "最终产物：Markdown（.md）→ DOCX；章节顺序如下"),
				isProposal
					? (detail
						? layoutContractSummary(detail.layoutContract ?? null).map((line, index) => h("div", { key: index, style: { display: "flex", gap: 16, marginBottom: 14 } },
							h("div", { style: { flex: "0 0 34px", fontFamily: "Georgia, serif", fontSize: 20, color: "#2f5d50" } }, String(index + 1).padStart(2, "0")),
							h("div", { style: { fontSize: 14, color: "#123c33", lineHeight: 1.6 } }, line)))
						: h("div", { className: "ib-empty" }, "正在载入模板预览…"))
					: (sections.length ? sections.map((section, index) => h("div", { key: section.key || index, style: { display: "flex", gap: 16, marginBottom: 20 } },
						h("div", { style: { flex: "0 0 34px", fontFamily: "Georgia, serif", fontSize: 22, color: "#2f5d50" } }, String(index + 1).padStart(2, "0")),
						h("div", null, h("div", { style: { fontSize: 16, fontWeight: 600, color: "#123c33" } }, section.title), h("div", { style: { fontSize: 12.5, color: "#6f6b60", marginTop: 4 } }, section.hint || "")))) : h("div", { className: "ib-empty" }, "正在载入模板预览…")),
				h("div", { style: { marginTop: "auto", borderTop: "1px solid rgba(47,93,80,.35)", paddingTop: 8, textAlign: "right", fontFamily: "Georgia, serif", color: "#2f5d50", fontSize: 12 } }, "01"));
			const requirementsPanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "var(--ib-panel)", padding: 18 } },
				requirements ? h("div", null,
					h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 } },
						h("b", { style: { fontSize: 12.5, color: "var(--ib-text)" } }, "模型 Prompt"),
						h("button", { className: "ib-btn", style: { marginLeft: "auto", fontSize: 11, padding: "4px 10px" }, onClick: () => { try { void navigator.clipboard?.writeText(requirements.prompt); } catch { /* ignore */ } } }, "复制")),
					h("pre", { style: { margin: 0, whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.7, color: "var(--ib-text)" } }, requirements.prompt),
					h("details", { style: { marginTop: 12 } },
						h("summary", { style: { cursor: "pointer", fontSize: 11, color: "var(--ib-muted, #8a8a84)" } }, "结构化要求"),
						h("pre", { style: { margin: "8px 0 0", whiteSpace: "pre-wrap", fontSize: 10.5, lineHeight: 1.6, color: "var(--ib-text)" } }, JSON.stringify(requirements.data, null, 2))))
					: h("div", { className: "ib-empty" }, "选择模板后查看生成要求。"));
			const tabsBar = h("div", { style: { display: "flex", alignItems: "center", gap: 18, borderBottom: "1px solid var(--ib-hair)", paddingBottom: 8, marginBottom: 14 } },
				h("button", { onClick: () => setTab("preview"), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "preview" ? 600 : 400, color: "#123c33", borderBottom: tab === "preview" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "模板预览"),
				h("button", { onClick: () => selected && void showRequirements(selected), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "requirements" ? 600 : 400, color: "#123c33", borderBottom: tab === "requirements" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "生成要求"),
				// 全局默认模板入口：默认链（显式参数 → 用户默认 → 内置）里的「用户默认」由这里设置。
				selected ? h("button", { className: "ib-btn", disabled: Boolean(busy[`def:${selected.id}`]), onClick: () => void toggleDefault(selected), title: isDefaultRow(selected) ? "取消后生成时回退到内置默认模板" : "生成申请书 / 阅读笔记时优先使用本模板", style: { marginLeft: "auto", fontSize: 11, padding: "4px 10px" } }, isDefaultRow(selected) ? "取消默认模板" : "设为默认模板") : null);
			const detailPane = h("div", { style: { flex: 1, minWidth: 0 } }, tabsBar, tab === "requirements" ? requirementsPanel : previewPanel);
			return h("div", null,
				h("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16 } },
					h("h2", { style: { margin: 0, fontSize: 20, fontWeight: 700, color: "var(--ib-text)", fontFamily: "Georgia, 'Songti SC', serif" } }, isProposal ? "综述申请书模板" : (kind === "review" ? "文献综述模板" : "阅读笔记模板")),
					h("span", { style: { fontSize: 12, color: "var(--ib-muted, #8a8a84)" } }, `| ${state.list.length} 个模板`),
					h("div", { style: { marginLeft: "auto" } },
						isProposal
							? h("button", { className: "ib-btn", "data-primary": true, onClick: () => void openForm(null), style: { borderRadius: 8, padding: "8px 14px" } }, "+ 新建模板")
							: [h("button", { className: "ib-btn", "data-primary": true, disabled: importing, onClick: () => importRef.current && importRef.current.click(), style: { borderRadius: 8, padding: "8px 14px" } }, h("span", { style: { marginRight: 6 } }, "⤓"), importing ? "导入中…" : "导入模板"),
								h("input", { ref: importRef, type: "file", accept: ".md,.markdown,text/markdown,text/plain", style: { display: "none" }, onChange: (event) => void openImported(event) })])),
				state.error ? h("div", { className: "ib-error" }, state.error) : null,
				state.loading ? h("div", { className: "ib-empty" }, "正在读取模板…") : (state.list.length
					? h("div", { style: { display: "flex", gap: 18, alignItems: "flex-start" } },
						h("div", { style: { width: 260, flex: "0 0 260px", display: "grid", gap: 12 } }, state.list.map(templateCard)),
						detailPane)
					: h("div", { className: "ib-empty" }, isProposal
						? "还没有综述申请书模板。点击“新建模板”创建，或使用内置默认模板 proposal-default（默认版式）。"
						: "还没有阅读笔记模板。点击“导入模板”导入 Markdown 模板，或直接使用内置默认模板 note-default。")),
				toast ? h("div", { className: "ib-toast" }, toast) : null
			);
		}

		/**
	 * 综述骨架参考（只读展示）：上传范文后由科研助手对话自动提取并保存。
	 * 面板与其他模板一致：左侧骨架列表，右侧「骨架预览 / 生成要求」两个页签；
	 * 不提供提取范围、文本校正或节点编辑，避免同一份骨架出现手工分歧。
	 */
export function SkeletonTemplates({ call, state, reload, onStartAgentChat, onCloseModal, projectId }) {
			const [tab, setTab] = useState("preview");
			const [selectedId, setSelectedId] = useState(null);
			const [details, setDetails] = useState({});
			const [brief, setBrief] = useState(null);
			const [briefError, setBriefError] = useState("");
			const [busy, setBusy] = useState({});
			const [error, setError] = useState("");
			const [toast, setToast] = useState("");
			const fileRef = useRef(null);
			useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(""), 4000); return () => clearTimeout(timer); }, [toast]);
			useEffect(() => {
				let alive = true;
				void call("note_templates_skeleton_brief")
					.then(result => { if (alive) setBrief(result?.brief ?? null); })
					.catch(reason => { if (alive) setBriefError(reason.message || "生成要求加载失败"); });
				return () => { alive = false; };
			}, [call]);
			useEffect(() => {
				if (state.list.length === 0) { setSelectedId(null); return; }
				setSelectedId(current => current && state.list.some(row => row.id === current) ? current : state.list[0].id);
			}, [state.list]);
			const selected = state.list.find(row => row.id === selectedId) ?? state.list[0] ?? null;
			const detail = selected ? details[selected.id] : null;
			useEffect(() => {
				if (!selected || details[selected.id]) return undefined;
				let alive = true;
				void call("note_templates_resolve", { request: { id: selected.id, version: selected.version } })
					.then(result => { if (alive && result?.template) setDetails(old => ({ ...old, [selected.id]: result.template })); })
					.catch(() => {});
				return () => { alive = false; };
			}, [call, selected?.id, selected?.version, details]);
			const run = async (key, work) => {
				if (busy[key]) return;
				setBusy(old => ({ ...old, [key]: true }));
				setError("");
				try { await work(); }
				catch (reason) { setError(reason.message || "操作失败"); }
				finally { setBusy(old => { const next = { ...old }; delete next[key]; return next; }); }
			};
			// 上传后的提取由 Agent 对话完成：面板只做转 Markdown → 把路径和固定要求交给科研助手。
			const canHandoff = typeof onStartAgentChat === "function";
			const pickFile = () => {
				if (!canHandoff) { setError("当前页面无法启动科研助手对话：请从「我的科研课题 → 文献阅读 → 模板管理」上传范文"); return; }
				if (!brief?.prompt) { setError(briefError || "生成要求尚未载入，请稍后重试"); return; }
				fileRef.current?.click();
			};
			const upload = file => {
				if (!file) return;
				if (!/\.(pdf|docx)$/i.test(file.name || "")) { setError("仅支持 PDF、DOCX 文件"); return; }
				void run("upload", async () => {
					const dataUrl = await new Promise((resolve, reject) => {
						const reader = new FileReader();
						reader.onload = () => resolve(String(reader.result || ""));
						reader.onerror = () => reject(new Error("读取文件失败"));
						reader.readAsDataURL(file);
					});
					const base64 = dataUrl.split(",")[1] || "";
					if (!base64) throw new Error("文件内容为空");
					// 优先存进当前课题 workspace：转换后的 Markdown 在 Agent 可读范围内，
					// 同时留下这份范文的来源文件；没有课题上下文时回退到全局 converted 目录。
					const uploaded = projectId
						? await call("project_file_upload", { request: { projectId, name: file.name, base64 } })
						: await call("convert_upload", { request: { name: file.name, base64 } });
					const payload = uploaded?.file ?? uploaded?.result ?? uploaded;
					if (payload?.conversion?.status === "failed") throw new Error(payload.conversion.error || "转换失败");
					if (!payload?.mdPath) throw new Error(payload?.error || "转换未返回 Markdown 路径");
					const prompt = [
						brief.prompt,
						"",
						`上传文件：${file.name}`,
						`转换后的 Markdown（绝对路径）：${payload.mdPath}`,
						"请直接读取该 Markdown 提取并保存，不要向用户追问提取范围。"
					].join("\n");
					await onStartAgentChat(prompt);
					if (typeof onCloseModal === "function") onCloseModal();
				});
			};
			const remove = row => run(`del:${row.id}`, async () => {
				if (!window.confirm(`删除骨架「${row.name}」？历史版本仍可读，已使用它的任务快照不受影响。`)) return;
				await call("note_templates_delete", { request: { id: row.id } });
				setDetails(old => { const next = { ...old }; delete next[row.id]; return next; });
				setToast(`已删除骨架「${row.name}」`);
				await reload();
			});
			const uploadButton = h("button", {
				type: "button", className: "ib-btn", "data-primary": true, disabled: Boolean(busy.upload) || !canHandoff, onClick: pickFile,
				title: canHandoff ? "上传后由科研助手自动提取并保存骨架" : "请在课题内的文献阅读 → 模板管理中上传"
			}, busy.upload ? "正在转换…" : "上传范文，由助手提取");
			const fileInput = h("input", {
				ref: fileRef, type: "file", accept: ".pdf,.docx", style: { display: "none" },
				onChange: event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) upload(file); }
			});
			const skeletonCard = (row, index) => {
				const active = row.id === selected?.id;
				return h("div", {
					key: row.id, role: "button", tabIndex: 0,
					onClick: () => setSelectedId(row.id),
					onKeyDown: event => { if (event.key === "Enter") setSelectedId(row.id); },
					style: { cursor: "pointer", border: `1px solid ${active ? "#2f5d50" : "var(--ib-hair)"}`, borderRadius: 12, overflow: "hidden", background: "var(--ib-bg)", boxShadow: active ? "0 0 0 1px #2f5d50" : "none" }
				},
					h("div", { style: { position: "relative", height: 104, padding: 12, overflow: "hidden", background: "linear-gradient(135deg,#dcebe3 0%,#f6f3ea 72%)" } },
						h("div", { style: { fontSize: 9, letterSpacing: 1.6, color: "#3f5f55", textTransform: "uppercase", lineHeight: 1.5 } }, "Skeleton", h("br"), "Reference"),
						h("div", { style: { position: "absolute", right: 12, top: 10, fontFamily: "Georgia, 'Songti SC', serif", fontSize: 17, color: "#2f5d50" } }, String(index + 1).padStart(2, "0")),
						h("div", { style: { position: "absolute", left: -40, right: -40, bottom: -90, height: 190, borderRadius: "50%", background: "repeating-radial-gradient(circle at 50% 100%, rgba(47,93,80,.18) 0 1px, transparent 1px 10px)" } })),
					h("div", { style: { padding: "10px 12px", display: "grid", gap: 4 } },
						h("b", { style: { fontSize: 13, color: "var(--ib-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, row.name),
						h("div", { style: { fontSize: 11, color: "var(--ib-muted, #8a8a84)" } }, `${row.docType === "proposal" ? "申请书" : "已发表综述"} · ${row.nodeCount ?? 0} 节 · v${row.version}`)));
			};
			const tabsBar = h("div", { style: { display: "flex", alignItems: "center", gap: 18, borderBottom: "1px solid var(--ib-hair)", paddingBottom: 8, marginBottom: 14 } },
				h("button", { onClick: () => setTab("preview"), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "preview" ? 600 : 400, color: "#123c33", borderBottom: tab === "preview" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "骨架预览"),
				h("button", { onClick: () => setTab("requirements"), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "requirements" ? 600 : 400, color: "#123c33", borderBottom: tab === "requirements" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "生成要求"));
			const previewPanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "#faf7ef", padding: "22px 24px", minHeight: 380 } },
				h("div", { style: { fontSize: 10.5, letterSpacing: 2, textTransform: "uppercase", color: "#3f5f55" } }, "Skeleton Reference"),
				selected ? h("div", { style: { display: "flex", alignItems: "flex-start", gap: 10 } },
					h("div", null,
						h("h2", { style: { margin: "6px 0 4px", fontFamily: "Georgia, 'Songti SC', serif", fontSize: 26, color: "#123c33" } }, selected.name),
						h("div", { style: { fontSize: 11.5, color: "#7a766a", marginBottom: 18 } }, `${detail?.skeletonMeta?.docType === "proposal" ? "申请书" : "已发表综述"} · ${(detail?.skeletonNodes ?? []).length} 个章节 · v${selected.version}${detail?.skeletonMeta?.fileName ? ` · ${detail.skeletonMeta.fileName}` : ""}`)),
					h("button", { type: "button", className: "ib-btn", style: { marginLeft: "auto", fontSize: 11, padding: "4px 10px" }, disabled: Boolean(busy[`del:${selected.id}`]), onClick: () => void remove(selected) }, "删除")) : null,
				detail
					? ((detail.skeletonNodes ?? []).length === 0
						? h("div", { className: "ib-empty" }, "该骨架没有章节节点。")
						: (() => {
							const nodes = detail.skeletonNodes ?? [];
							const labels = skeletonNumbering(nodes);
							return nodes.map((node, index) => h("div", { key: node.id || index, style: { marginLeft: Math.max(0, (node.level ?? 1) - 1) * 22, marginBottom: 12, display: "flex", gap: 12 } },
								h("span", { style: { flex: "0 0 44px", fontFamily: "Georgia, serif", fontSize: 15, color: "#2f5d50" } }, labels[index]),
								h("div", null,
									h("div", { style: { fontSize: (node.level ?? 1) === 1 ? 14 : 13, fontWeight: (node.level ?? 1) === 1 ? 600 : 500, color: "#123c33" } }, node.title),
									h("div", { style: { fontSize: 12, color: "#6f6b60", lineHeight: 1.65, marginTop: 2 } }, node.organizationNote || "（未填写组织简述）"),
									node.sourceRef?.paragraph ? h("div", { style: { fontSize: 10, color: "#9a9588", marginTop: 2 } }, `来源：转换文本第 ${node.sourceRef.paragraph} 段`) : null)));
						})())
					: h("div", { className: "ib-empty" }, state.list.length ? "正在载入骨架预览…" : "还没有骨架参考。点击右上角「上传范文，由助手提取」，科研助手会在对话中自动提取并保存。"),
				(detail?.skeletonMeta?.warnings ?? []).length ? h("div", { style: { marginTop: 14, border: "1px solid #c99", borderRadius: 8, background: "#fff6f3", padding: "8px 12px", fontSize: 11.5, color: "#7a3a2a" } }, detail.skeletonMeta.warnings.map((warning, index) => h("div", { key: index }, `· ${warning}`))) : null);
			const requirementsPanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "var(--ib-panel)", padding: 18 } },
				briefError ? h("div", { className: "ib-error" }, briefError)
					: !brief ? h("div", { className: "ib-empty" }, "正在读取生成要求…")
						: h("div", null,
							h("div", { style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 8 } },
								h("b", { style: { fontSize: 12.5, color: "var(--ib-text)" } }, brief.title || "综述骨架参考生成要求"),
								h("button", { className: "ib-btn", style: { marginLeft: "auto", fontSize: 11, padding: "4px 10px" }, onClick: () => { try { void navigator.clipboard?.writeText(brief.prompt); } catch { /* ignore */ } } }, "复制")),
							h("pre", { style: { margin: 0, whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.7, color: "var(--ib-text)" } }, brief.prompt),
							h("details", { style: { marginTop: 12 } },
								h("summary", { style: { cursor: "pointer", fontSize: 11, color: "var(--ib-muted, #8a8a84)" } }, "结构化要求"),
								h("div", { style: { margin: "8px 0 0", display: "grid", gap: 6 } }, (brief.rules ?? []).map((rule, index) => h("div", { key: index, style: { fontSize: 11.5, lineHeight: 1.65, color: "var(--ib-text)" } }, `${index + 1}. ${rule}`)))),
							detail ? h("div", { style: { marginTop: 14, borderTop: "1px solid var(--ib-hair)", paddingTop: 10, fontSize: 11.5, lineHeight: 1.8, color: "var(--ib-muted, #8a8a84)" } },
								`当前骨架：${selected.name}（v${selected.version}）`,
								h("br"), `来源：${detail.skeletonMeta?.fileName || "（未记录）"} · 转换文本 ${detail.skeletonMeta?.paragraphCount ?? 0} 段`,
								h("br"), `保存工具：${brief.saveTool || "lab_note_templates_save_skeleton"}`) : null));
			return h("div", null,
				h("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" } },
					h("h2", { style: { margin: 0, fontSize: 20, fontWeight: 700, color: "var(--ib-text)", fontFamily: "Georgia, 'Songti SC', serif" } }, "综述骨架参考"),
					h("span", { style: { fontSize: 12, color: "var(--ib-muted, #8a8a84)" } }, `| ${state.list.length} 个骨架`),
					h("span", { style: { fontSize: 11.5, color: "var(--ib-muted, #8a8a84)" } }, "上传范文后由科研助手自动提取，无需手工校正"),
					h("div", { style: { marginLeft: "auto", display: "flex", gap: 6 } },
						h("button", { type: "button", className: "ib-btn", disabled: state.loading, onClick: () => void reload() }, "刷新"),
						uploadButton)),
				fileInput,
				!canHandoff ? h("div", { style: { fontSize: 11.5, color: "var(--ib-muted, #8a8a84)", marginBottom: 10 } }, "上传范文需要科研助手对话：请从「我的科研课题 → 文献阅读 → 模板管理」进入。") : null,
				state.error ? h("div", { className: "ib-error", role: "alert" }, state.error) : null,
				error ? h("div", { className: "ib-error", role: "alert" }, error) : null,
				state.loading ? h("div", { className: "ib-empty" }, "正在读取骨架参考…")
					: h("div", { style: { display: "flex", gap: 18, alignItems: "flex-start" } },
						h("div", { style: { width: 260, flex: "0 0 260px", display: "grid", gap: 12 } },
							state.list.length ? state.list.map(skeletonCard) : h("div", { className: "ib-empty", style: { fontSize: 12 } }, "暂无骨架参考。上传一份申请书或已发表综述，助手会自动提取。")),
						h("div", { style: { flex: 1, minWidth: 0 } }, tabsBar, tab === "requirements" ? requirementsPanel : previewPanel)),
				toast ? h("div", { className: "ib-toast" }, toast) : null);
		}

		/** 阅读笔记模板表单：新建（无 id）/ 编辑 / 复制（保留原 id 但可改名，复制时允许改 id）。
		 *  kind=proposal 时改为申请书版式契约表单（无章节骨架/.md 导入）。 */
export function NoteTemplateForm({ call, initial, draft, kind, onCancel, onSaved }) {
			const isProposal = kind === "proposal" || initial?.kind === "proposal";
			const blank = isProposal
				? { id: "", name: "", audience: "开题与基金申请评审", language: "zh", length: "", topics: [], tags: [], sections: [], styleRules: [], evidenceRequirements: [], outputRequirements: [], layoutContract: null, remark: "" }
				: { id: "", name: "", audience: "课题组组会", language: "zh", length: "单篇 600-1000 字，突出与课题相关的关键内容", topics: [], tags: [], sections: [{ key: "citation", title: "文献信息", required: true, hint: "标题、作者、期刊、年份、DOI 的规范短引用" }, { key: "one-sentence-summary", title: "一句话概述", required: true, hint: "问题、做法、机制、成果各一短句" }], styleRules: [], evidenceRequirements: [], outputRequirements: [], remark: "" };
			const [form, setForm] = useState(() => draft ? cloneForm(draft) : initial ? cloneForm(initial) : cloneForm(blank));
			const [layout, setLayout] = useState(() => layoutFormOf(initial?.layoutContract ?? null));
			const setLayoutField = (key, value) => setLayout(old => ({ ...old, [key]: value }));
			const [busy, setBusyTemp] = useState(false);
			const [error, setErrorTemp] = useState("");
			const isCreate = draft ? true : !initial;
			const isCopy = !draft && !!initial && initial._copy;
			const field = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));
			const arrayField = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value.split("\n").map((s) => s.trim()).filter(Boolean) }));
			const listField = (key) => (event) => {
				const value = event.target.value;
				setForm((old) => ({ ...old, [key]: value === "" ? [] : value.split(/[,，]/).map((s) => s.trim()).filter(Boolean) }));
			};
			const setSection = (index, patch) => setForm((old) => ({ ...old, sections: (old.sections || []).map((s, i) => i === index ? { ...s, ...patch } : s) }));
			const addSection = () => setForm((old) => ({ ...old, sections: [...(old.sections || []), { key: "", title: "", required: true, hint: "" }] }));
			const removeSection = (index) => setForm((old) => ({ ...old, sections: (old.sections || []).filter((_, i) => i !== index) }));
			/** 「从 .md 导入」：解析 Markdown 标题为真实章节骨架（原文留在 templateMarkdown）。 */
			const fileRef = useRef(null);
			const importFromMd = (event) => {
				const file = event.target.files?.[0];
				event.target.value = "";
				if (!file) return;
				const reader = new FileReader();
				reader.onload = () => {
					void (async () => {
						const text = String(reader.result || "");
						try {
							const result = await call("note_templates_parse_markdown", { request: { markdown: text, fileName: file.name || "" } });
							const parsed = result?.parsed;
							if (!parsed || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
								throw new Error("未能从 Markdown 解析出章节标题（需使用 # / ## 标题）");
							}
							setForm((old) => ({
								...old,
								name: old.name?.trim() ? old.name : parsed.name,
								...(parsed.length ? { length: parsed.length } : {}),
								sections: parsed.sections.map((s) => ({ key: s.key, title: s.title, required: s.required !== false, hint: s.hint || "" })),
								templateMarkdown: parsed.templateMarkdown || text,
								remark: old.remark || `从 Markdown 导入：${file.name || ""}`
							}));
							setErrorTemp("");
						} catch (reason) {
							setErrorTemp(reason.message || "解析 Markdown 失败");
						}
					})();
				};
				reader.onerror = () => setErrorTemp("读取 Markdown 文件失败");
				reader.readAsText(file);
			};
			const save = async () => {
				setBusyTemp(true); setErrorTemp("");
				try {
					if (!form.name.trim()) throw new Error("请填写模板名称");
					if (isCreate && !/^[a-z0-9][a-z0-9-]*$/.test(form.id)) throw new Error("模板编号请使用小写字母、数字和连字符，例如 lab-note-v2");
					const fields = { ...form, id: undefined };
					if (isProposal) {
						if (layout.enabled && !layoutWordBudgetValid(layout)) throw new Error("字数窗必须是正整数区间 [min,max] 且 min≤max（如 150–250），或两项都留空表示不限");
						fields.kind = "proposal";
						fields.sections = [];
						fields.layoutContract = layout.enabled ? buildLayoutContract(layout) : null;
					}
					let payload;
					if (isCreate) payload = { id: form.id.trim(), fields };
					else if (isCopy) payload = { id: initial.id, newId: form.id.trim() || (form.name + "-copy"), name: form.name };
					else payload = { id: form.id, fields };
					const method = isCopy ? "note_templates_copy" : (isCreate ? "note_templates_create" : "note_templates_update");
					const result = await call(method, { request: isCopy ? payload : { id: payload.id, fields } });
					onSaved(result.template.name || form.name);
				} catch (reason) { setErrorTemp(reason.message); } finally { setBusyTemp(false); }
			};
			if (isProposal) return h("section", { className: "ib-card ib-form" },
				h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, isCopy ? "复制申请书版式模板" : (isCreate ? "新建申请书版式模板" : `编辑模板 v${form.version}`)), h("span", { className: "ib-chip" }, isCopy ? "origin " + initial.id : (isCreate ? "新模板" : `当前 v${form.version}`))),
				h("div", { className: "ib-req" },
					h("div", { style: { fontSize: 12, color: "var(--ib-muted, #8a8a84)", marginBottom: 10, lineHeight: 1.7 } }, "版式契约控制申请书导出的标题编号、引文样式、参考文献样式、每章字数窗与禁用语；不启用则保持默认版式。在综述工作台选择本模板后仍可逐字段覆盖，保存值优先于模板。"),
					h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 } },
						!isCopy && h("div", { className: "ib-req" }, h("label", null, "模板编号（英文小写）"), h("input", { value: form.id, disabled: !isCreate && !isCopy ? true : false, placeholder: "proposal-nsfc-v1", onChange: field("id") })),
						h("div", { className: "ib-req" }, h("label", null, "模板名称"), h("input", { value: form.name, placeholder: "基金申请书版式", onChange: field("name") })),
						h("div", { className: "ib-req" }, h("label", null, "适用课题（逗号分隔）"), h("input", { value: (form.topics || []).join(", "), onChange: listField("topics") })),
						h("div", { className: "ib-req" }, h("label", null, "标签（逗号分隔）"), h("input", { value: (form.tags || []).join(", "), onChange: listField("tags") }))),
					h("label", { style: { display: "flex", alignItems: "center", gap: 8, margin: "10px 0", fontSize: 13, color: "var(--ib-text)" } },
						h("input", { type: "checkbox", checked: layout.enabled, onChange: event => setLayoutField("enabled", event.target.checked) }),
						h("span", null, "启用版式契约（导出与校验按契约执行；关闭则保持默认版式）")),
					layout.enabled ? h(ProposalLayoutFields, { value: layout, onChange: setLayoutField }) : null,
					error ? h("div", { className: "ib-error" }, error) : null,
					h("div", { className: "ib-form-foot" }, h("button", { className: "ib-btn", onClick: onCancel }, "取消"), h("button", { className: "ib-btn", "data-primary": true, disabled: busy, onClick: () => void save() }, busy ? "保存中…" : (isCopy ? "保存副本" : "保存")))));
			return h("section", { className: "ib-card ib-form" }, h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, isCopy ? "复制阅读笔记模板" : (isCreate ? (draft ? "导入阅读笔记模板" : "新建阅读笔记模板") : `编辑模板 v${form.version}`)), h("span", { className: "ib-chip" }, isCopy ? "origin " + initial.id : (isCreate ? (draft ? "从文件导入" : "新模板") : `当前 v${form.version}`))),
				h("div", { className: "ib-req" },
					h("div", { className: "vertical-stack", style: { display: "flex", alignItems: "center", gap: 8, marginBottom: 10 } }, h("button", { className: "ib-btn", onClick: () => fileRef.current && fileRef.current.click() }, "从 .md 文件导入"), h("input", { ref: fileRef, type: "file", accept: ".md,text/markdown,text/plain", style: { display: "none" }, onChange: importFromMd }), h("span", { style: { color: "var(--ib-text)", fontSize: 9.5 } }, "解析 Markdown 的 #/## 标题为章节骨架（含子节与表格要求），原文一并保留；导入后仍可逐项调整。")),
					h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 } },
						!isCopy && h("div", { className: "ib-req" }, h("label", null, "模板编号（英文小写）"), h("input", { value: form.id, disabled: !isCreate && !isCopy ? true : false, placeholder: "lab-note-v2", onChange: field("id") })),
						h("div", { className: "ib-req" }, h("label", null, "模板名称"), h("input", { value: form.name, placeholder: "科研精读笔记模板", onChange: field("name") })),
						h("div", { className: "ib-req" }, h("label", null, "受众"), h("input", { value: form.audience, onChange: field("audience") })),
						h("div", { className: "ib-req" }, h("label", null, "语言"), h("select", { value: form.language, onChange: field("language") }, ["zh", "en", "zh-en"].map((l) => h("option", { value: l, key: l }, l)))),
						h("div", { className: "ib-req", style: { gridColumn: "1/-1" } }, h("label", null, "篇幅说明"), h("input", { value: form.length, onChange: field("length") })),
						h("div", { className: "ib-req" }, h("label", null, "适用课题（逗号分隔）"), h("input", { value: (form.topics || []).join(", "), onChange: listField("topics") })),
						h("div", { className: "ib-req" }, h("label", null, "标签（逗号分隔）"), h("input", { value: (form.tags || []).join(", "), onChange: listField("tags") }))
					),
					h("label", null, "章节结构（科研助手生成时按此章节组织笔记）"),
					h("div", { className: "ib-sections" }, (form.sections || []).map((s, index) => h("div", { className: "ib-section-row", key: index }, h("input", { type: "text", value: s.key, placeholder: "key", className: "ib-mini", onChange: (e) => setSection(index, { key: e.target.value }) }), h("input", { type: "text", value: s.title, placeholder: "章节标题", className: "ib-mini", onChange: (e) => setSection(index, { title: e.target.value }) }), h("input", { type: "text", value: s.hint, placeholder: "写作要点", className: "ib-mini", onChange: (e) => setSection(index, { hint: e.target.value }) }), h("input", { type: "checkbox", checked: !!s.required, title: "必填", onChange: (e) => setSection(index, { required: e.target.checked }) }), h("button", { className: "ib-mini ib-lit-btn", onClick: () => removeSection(index) }, "×"))), h("button", { className: "ib-mini ib-lit-btn", onClick: addSection }, "+ 加一节")),
					h("div", { className: "vertical-stack", style: { marginTop: 8, display: "grid", gap: 8, gridTemplateColumns: "repeat(2,1fr)" } },
						h("div", { className: "ib-req" }, h("label", null, "风格规则（每行一条）"), h("textarea", { value: (form.styleRules || []).join("\n"), onChange: arrayField("styleRules") })),
						h("div", { className: "ib-req" }, h("label", null, "证据与来源要求（每行一条）"), h("textarea", { value: (form.evidenceRequirements || []).join("\n"), onChange: arrayField("evidenceRequirements") })),
						h("div", { className: "ib-req" }, h("label", null, "附加输出要求（每行一条）"), h("textarea", { value: (form.outputRequirements || []).join("\n"), onChange: arrayField("outputRequirements") }))
					),
					error ? h("div", { className: "ib-error" }, error) : null,
					h("div", { className: "ib-form-foot" }, h("button", { className: "ib-btn", onClick: onCancel }, "取消"), h("button", { className: "ib-btn", "data-primary": true, disabled: busy, onClick: () => void save() }, busy ? "保存中…" : (isCopy ? "保存副本" : "保存")))
				)
			);
		}

		/** 综述最终格式模板：纯 UI 占位（无后端）。全文版式暂由导出器固定，风格走需求卡。 */
export function FinalTemplatesPlaceholder() {
			return h("div", null,
				h("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16 } },
					h("h2", { style: { margin: 0, fontSize: 20, fontWeight: 700, color: "var(--ib-text)", fontFamily: "Georgia, 'Songti SC', serif" } }, "综述最终格式模板"),
					h("span", { style: { fontSize: 12, color: "var(--ib-muted, #8a8a84)" } }, "| 规划中")),
				h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "var(--ib-panel)", padding: "26px 30px", display: "grid", gap: 12 } },
					h("div", { style: { fontSize: 14, fontWeight: 600, color: "var(--ib-text)" } }, "综述全文的版式模板尚未开放"),
					h("div", { style: { fontSize: 12.5, color: "var(--ib-muted, #8a8a84)", lineHeight: 1.9 } },
						"当前综述全文导出的版式由导出器固定（标题层级、引文上标、参考文献格式）。", h("br"),
						"写作风格请在综述需求卡设置：语域 styleRegister（通用/期刊/学位论文）、目标期刊 targetJournal、行文 voice。", h("br"),
						"申请书阶段的版式契约请使用左侧「综述申请书模板」页签，可在综述工作台选择并逐字段覆盖。")));
		}

		/** PPT 模板管理：模板用于格式参考，检查结果不参与产物人工审核门禁。 */
export function PptTemplates({ call, state, reload }) {
			const [mode, setMode] = useState("list"); // list | import
			const [selectedId, setSelectedId] = useState(null);
			const [previews, setPreviews] = useState({});
			const [guides, setGuides] = useState({});
			const [tab, setTab] = useState("preview"); // preview | mapping
			const [renaming, setRenaming] = useState(null); // { id, value }
			const [tagEditor, setTagEditor] = useState(null); // { id, value }
			const [toast, setToast] = useState("");
			useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);
			useEffect(() => {
				if (!state.list.length) { setSelectedId(null); return; }
				setSelectedId((previous) => previous && state.list.some((row) => row.id === previous) ? previous : state.list[0].id);
			}, [state.list]);
			const selected = state.list.find((row) => row.id === selectedId) ?? state.list[0];
			const preview = selected ? previews[selected.id] : undefined;
			const guide = selected ? guides[selected.id] : undefined;
			useEffect(() => {
				if (!selected || previews[selected.id]) return undefined;
				let alive = true;
				void call("templates_preview", { request: { id: selected.id, version: selected.version } })
					.then((result) => { if (alive) setPreviews((old) => ({ ...old, [selected.id]: result.preview })); })
					.catch(() => {});
				return () => { alive = false; };
			}, [call, selected?.id, selected?.version, previews]);
			useEffect(() => {
				if (tab !== "requirements" || !selected || guides[selected.id]) return undefined;
				let alive = true;
				void call("templates_guide", { request: { id: selected.id, version: selected.version } })
					.then((result) => { if (alive) setGuides((old) => ({ ...old, [selected.id]: result.guide })); })
					.catch(() => {});
				return () => { alive = false; };
			}, [call, tab, selected?.id, selected?.version, guides]);
			useEffect(() => { setTab("preview"); setRenaming(null); setTagEditor(null); }, [selected?.id]);
			const scenarios = (row) => String(row.purpose || "").split(/[,，]/).map((scene) => scene.trim()).filter(Boolean);
			const saveName = async (row) => {
				const value = String(renaming?.value ?? "").trim();
				setRenaming(null);
				if (!value || value === row.name) return;
				try {
					await call("templates_update_meta", { request: { id: row.id, fields: { name: value } } });
					await reload();
				} catch (reason) { setToast(reason.message || "重命名失败"); }
			};
			const saveTags = async (row) => {
				const purpose = String(tagEditor?.value ?? "").split(/[,，]/).map((scene) => scene.trim()).filter(Boolean).join(", ");
				setTagEditor(null);
				try {
					await call("templates_update_meta", { request: { id: row.id, fields: { purpose } } });
					await reload();
				} catch (reason) { setToast(reason.message || "更新适用场景失败"); }
			};
			if (mode === "import") return h(PptTemplateImport, { call, onCancel: () => setMode("list"), onDone: (id) => { setToast(`已导入模板 ${id}，请确认映射后发布`); setMode("list"); void reload(); } });
			const templateCard = (row) => {
				const active = row.id === selected?.id;
				return h("div", { key: row.id, role: "button", tabIndex: 0, onClick: () => setSelectedId(row.id), onKeyDown: (event) => { if (event.key === "Enter") setSelectedId(row.id); }, style: { cursor: "pointer", border: `1px solid ${active ? "#2f5d50" : "var(--ib-hair)"}`, borderRadius: 12, overflow: "hidden", background: "var(--ib-bg)", boxShadow: active ? "0 0 0 1px #2f5d50" : "none" } },
					h("div", { style: { position: "relative", height: 150, padding: 14, overflow: "hidden", background: "linear-gradient(135deg,#e2ece5 0%,#f6f3ea 72%)" } },
						h("div", { style: { fontSize: 9, letterSpacing: 1.6, color: "#3f5f55", textTransform: "uppercase", lineHeight: 1.5 } }, "Research", h("br"), "Presentation", h("br"), "Template"),
						h("div", { style: { position: "absolute", right: 14, top: 12, fontFamily: "Georgia, 'Songti SC', serif", fontSize: 18, color: "#2f5d50" } }, String(state.list.indexOf(row) + 1).padStart(2, "0")),
						h("div", { style: { position: "absolute", left: 16, right: 16, bottom: 18, height: 54, border: "1px solid rgba(47,93,80,.25)", borderRadius: 6, background: "rgba(255,255,255,.45)" } })),
					h("div", { style: { padding: "10px 12px", display: "grid", gap: 6 } },
						renaming?.id === row.id
							? h("input", { autoFocus: true, value: renaming.value, onClick: (event) => event.stopPropagation(), onChange: (event) => setRenaming({ id: row.id, value: event.target.value }), onBlur: () => void saveName(row), onKeyDown: (event) => { event.stopPropagation(); if (event.key === "Enter") void saveName(row); if (event.key === "Escape") setRenaming(null); }, style: { width: "100%", fontSize: 13, padding: "3px 6px", border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)" } })
							: h("b", { title: "双击重命名", onDoubleClick: (event) => { event.stopPropagation(); setRenaming({ id: row.id, value: row.name }); }, style: { fontSize: 13, color: "var(--ib-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, row.name),
						h("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" } },
							row.status && row.status !== "ready" ? h("span", { style: SCENARIO_CHIP }, "草稿") : null,
							row.builtIn ? h("span", { style: SCENARIO_CHIP }, "内置默认") : scenarios(row).map((scene) => h("button", { key: scene, title: "点击修改适用场景", onClick: (event) => { event.stopPropagation(); setTagEditor({ id: row.id, value: scenarios(row).join(", ") }); }, style: { ...SCENARIO_CHIP, cursor: "pointer" } }, scene)),
							row.builtIn ? null : h("button", { title: "添加适用场景", onClick: (event) => { event.stopPropagation(); setTagEditor({ id: row.id, value: scenarios(row).join(", ") }); }, style: { ...SCENARIO_CHIP, cursor: "pointer", borderStyle: "dashed" } }, scenarios(row).length ? "+ 场景" : "设置场景")),
						tagEditor?.id === row.id ? h("div", { style: { display: "flex", gap: 6 }, onClick: (event) => event.stopPropagation() },
							h("input", { autoFocus: true, value: tagEditor.value, placeholder: "单文献, 多文献综述", onChange: (event) => setTagEditor({ id: row.id, value: event.target.value }), onKeyDown: (event) => { event.stopPropagation(); if (event.key === "Enter") void saveTags(row); if (event.key === "Escape") setTagEditor(null); }, style: { flex: 1, minWidth: 0, fontSize: 11.5, padding: "3px 6px", border: "1px solid var(--ib-line)", borderRadius: 6, background: "var(--ib-bg)", color: "var(--ib-text)" } }),
							h("button", { className: "ib-btn", onClick: () => void saveTags(row), style: { padding: "3px 8px", fontSize: 11.5 } }, "保存")) : null));
			};
			const roles = preview?.roles ?? [];
			const previewPanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "#faf7ef", padding: "26px 30px 18px", minHeight: 420, display: "flex", flexDirection: "column" } },
				h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, letterSpacing: 2, color: "#2f5d50", textTransform: "uppercase" } }, "Output Structure", h("span", null, "01")),
				h("div", { style: { height: 1, background: "rgba(47,93,80,.35)", margin: "10px 0 16px" } }),
				h("h2", { style: { margin: "0 0 6px", fontFamily: "Georgia, 'Songti SC', serif", fontSize: 30, color: "#123c33" } }, selected?.name ?? "（未选择模板）"),
				h("div", { style: { fontSize: 12, color: "#7a766a", marginBottom: 22 } }, `最终产物：PPTX；页序如下${preview?.pageSize?.ratio ? `（版式比例 ${preview.pageSize.ratio}）` : ""}`),
				roles.length ? roles.map((role, index) => h("div", { key: role.role || index, style: { display: "flex", gap: 16, marginBottom: 16 } },
					h("div", { style: { flex: "0 0 34px", fontFamily: "Georgia, serif", fontSize: 20, color: "#2f5d50" } }, String(index + 1).padStart(2, "0")),
					h("div", null, h("div", { style: { fontSize: 15, fontWeight: 600, color: "#123c33" } }, role.role), h("div", { style: { fontSize: 12, color: "#6f6b60", marginTop: 3 } }, role.layoutName || role.layoutId || "默认版式")))) : h("div", { className: "ib-empty" }, "正在载入模板预览…"),
				h("div", { style: { marginTop: "auto", borderTop: "1px solid rgba(47,93,80,.35)", paddingTop: 8, textAlign: "right", fontFamily: "Georgia, serif", color: "#2f5d50", fontSize: 12 } }, "01"));
			const guidePanel = h("div", { style: { border: "1px solid var(--ib-hair)", borderRadius: 12, background: "var(--ib-panel)", padding: 18, maxHeight: 520, overflow: "auto" } },
				guide ? h("pre", { style: { margin: 0, whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.7, color: "var(--ib-text)" } }, guide) : h("div", { className: "ib-empty" }, "正在载入生成要求…"));
			const tabsBar = h("div", { style: { display: "flex", alignItems: "center", gap: 18, borderBottom: "1px solid var(--ib-hair)", paddingBottom: 8, marginBottom: 14 } },
				h("button", { onClick: () => setTab("preview"), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "preview" ? 600 : 400, color: "#123c33", borderBottom: tab === "preview" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "模板预览"),
				h("button", { onClick: () => setTab("requirements"), style: { border: 0, background: "transparent", padding: "0 0 6px", fontSize: 13, fontWeight: tab === "requirements" ? 600 : 400, color: "#123c33", borderBottom: tab === "requirements" ? "2px solid #2f5d50" : "2px solid transparent", cursor: "pointer" } }, "生成要求"));
			return h("div", null,
				h("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16 } },
					h("h2", { style: { margin: 0, fontSize: 20, fontWeight: 700, color: "var(--ib-text)", fontFamily: "Georgia, 'Songti SC', serif" } }, "PPT 模板"),
					h("span", { style: { fontSize: 12, color: "var(--ib-muted, #8a8a84)" } }, `| ${state.list.length} 个模板`),
					h("div", { style: { marginLeft: "auto" } }, h("button", { className: "ib-btn", "data-primary": true, onClick: () => setMode("import"), style: { borderRadius: 8, padding: "8px 14px" } }, h("span", { style: { marginRight: 6 } }, "⤓"), "导入 PPT 模板"))),
				state.error ? h("div", { className: "ib-error" }, state.error) : null,
				state.loading ? h("div", { className: "ib-empty" }, "正在读取模板…") : (state.list.length
					? h("div", { style: { display: "flex", gap: 18, alignItems: "flex-start" } },
						h("div", { style: { width: 260, flex: "0 0 260px", display: "grid", gap: 12 } }, state.list.map(templateCard)),
						h("div", { style: { flex: 1, minWidth: 0 } }, tabsBar, tab === "requirements" ? guidePanel : previewPanel))
					: h("div", { className: "ib-empty" }, "还没有 PPT 模板。点击“导入 PPT 模板”上传 .pptx，或使用内置默认模板 nature-default。")),
				toast ? h("div", { className: "ib-toast" }, toast) : null
			);
		}

		/** 导入 .pptx → 解析 → 确认版式角色映射 → 发布。 */
export function PptTemplateImport({ call, onCancel, onDone }) {
			const [form, setForm] = useState({ id: "", name: "", audience: "课题组组会", purpose: "", file: null });
			const [busy, setBusy] = useState(false);
			const [error, setError] = useState("");
			const [staged, setStaged] = useState(null); // { profile, parsed, suggestions }
			const [mapping, setMapping] = useState(null); // role → layoutId
			const field = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));
			const readFile = (event) => {
				const file = event.target.files?.[0];
				if (!file) return;
				setForm((old) => ({ ...old, file }));
			};
			const toBase64 = (file) => new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => { const text = String(reader.result || ""); resolve(text.includes(",") ? text.split(",")[1] : text); };
				reader.onerror = () => reject(new Error("读取文件失败"));
				reader.readAsDataURL(file);
			});
			const doImport = async () => {
				setBusy(true); setError("");
				try {
					if (!/^[a-z0-9][a-z0-9-]*$/.test(form.id)) throw new Error("模板编号请使用小写字母、数字和连字符，例如 lab-ppt-v3");
					if (!form.name.trim()) throw new Error("请填写模板名称");
					if (!form.file) throw new Error("请选择 .pptx 文件");
					const base64 = await toBase64(form.file);
					const result = await call("templates_import", { request: { id: form.id.trim(), name: form.name.trim(), base64, meta: { audience: form.audience, purpose: form.purpose } } });
					const profile = result?.profile;
					const parsed = result?.parsed;
					const suggestions = result?.suggestions;
					if (!profile || !parsed || !suggestions || typeof suggestions !== "object") {
						throw new Error("模板解析结果不完整，请确认文件是有效的 .pptx 后重试");
					}
					const initialMapping = Object.fromEntries(Object.entries(suggestions).map(([role, suggestion]) => {
						if (!suggestion?.layoutId) throw new Error(`模板解析结果缺少「${role}」版式映射`);
						return [role, suggestion.layoutId];
					}));
					// React 17 不会批处理异步回调中的连续状态更新。必须先写 mapping，
					// 再切换到 staged 视图，否则首次渲染会读取 null["cover"]。
					setMapping(initialMapping);
					setStaged({ profile, parsed, suggestions });
					setBusy(false);
				} catch (reason) { setError(reason.message); setBusy(false); }
			};
			const confirm = async () => {
				setBusy(true); setError("");
				try {
					if (!mapping) throw new Error("版式映射尚未准备完成，请稍后重试");
					const result = await call("templates_confirm", { request: { id: staged.profile.id, version: staged.profile.version, mapping: Object.fromEntries(Object.entries(mapping).map(([role, layoutId]) => [role, { layoutId }])) } });
					if (!result.ok) throw new Error(`模板映射无效：${(result.problems || []).join("；")}`);
					onDone(result.profile?.id || staged.profile.id);
				} catch (reason) { setError(reason.message); } finally { setBusy(false); }
			};
			if (!staged) {
				// 上传步骤
				return h("section", { className: "ib-card ib-form" }, h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, "导入 PPT 模板"), h("span", { className: "ib-chip" }, "先解析，再映射")),
					h("div", { className: "ib-req" }, h("div", { className: "ib-req" }, h("label", null, "模板编号（英文小写）"), h("input", { value: form.id, placeholder: "lab-ppt-v3", onChange: field("id") })), h("div", { className: "ib-req" }, h("label", null, "模板名称"), h("input", { value: form.name, placeholder: "课题组组会模板", onChange: field("name") })), h("div", { className: "ib-req" }, h("label", null, "受众"), h("input", { value: form.audience, onChange: field("audience") })), h("div", { className: "ib-req" }, h("label", null, "用途"), h("input", { value: form.purpose, placeholder: "组会汇报 / 论文答辩", onChange: field("purpose") })), h("div", { className: "ib-req" }, h("label", null, ".pptx 文件"), h("input", { type: "file", accept: ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation", onChange: readFile }))),
					error ? h("div", { className: "ib-error" }, error) : null,
					h("div", { className: "ib-form-foot" }, h("button", { className: "ib-btn", onClick: onCancel }, "取消"), h("button", { className: "ib-btn", "data-primary": true, disabled: busy || (!form.file || !form.id || !form.name), onClick: () => void doImport() }, busy ? "解析中…" : "解析并生成映射")));
			}
			// 已解析：确认每个版式角色 → 布局 → 发布
			const roles = staged.profile.layoutRoleMapping ? Object.keys(staged.profile.layoutRoleMapping) : [];
			const roleRows = roles.map((role) => h("div", { className: "ib-table-row", key: role },
				h("span", { className: "ib-tm-key", style: { flex: 1 } }, role),
				h("select", { style: { flex: 1, marginRight: 8 }, value: mapping?.[role] || "", onChange: (e) => setMapping((old) => ({ ...(old || {}), [role]: e.target.value })) }, (staged.parsed?.layouts || []).map((l) => h("option", { value: l.id, key: l.id }, `${l.name || l.id}（${(l.placeholders || []).map((p) => p.type).join("+") || "空"}）`))),
				h("span", { className: "ib-sub", style: { flex: 1 } }, (staged.suggestions && staged.suggestions[role] && staged.suggestions[role].reason) || "")
			));
			return h("section", { className: "ib-card ib-form" }, h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, `确认「${staged.profile.name}」角色映射`), h("span", { className: "ib-chip" }, `${staged.parsed?.layoutCount || "?"} 个布局`)),
				h("div", { className: "ib-lit-note" }, "自动映射已按布局占位符特征生成，可逐角色调整；映射无效会明确拒绝并保持草稿状态，不会静默替换为默认模板。"),
				h("div", { className: "ib-table" }, [h("div", { className: "ib-table-head" }, h("span", { style: { flex: 1 } }, "角色"), h("span", { style: { flex: 1 } }, "布局"), h("span", { style: { flex: 1 } }, "说明")), ...roleRows]),
				error ? h("div", { className: "ib-error" }, error) : null,
				h("div", { className: "ib-form-foot" }, h("button", { className: "ib-btn", onClick: onCancel }, "取消"), h("button", { className: "ib-btn", "data-primary": true, disabled: busy, onClick: () => void confirm() }, busy ? "发布中…" : "确认映射并发布到可用")));
		}

		/** PPT 模板元数据编辑（名称/受众/用途/备注要求/最大页数）。 */
export function MetaEditor({ call, initial, onCancel, onSaved }) {
			const [form, setFormTemp] = useState({ name: initial.name || "", purpose: initial.purpose || "", audience: initial.audience || "", notesRequirement: initial.notesRequirement || "", maxPages: initial.maxPages ?? "" });
			const [busy, setBusyTemp] = useState(false);
			const [error, setErrorTemp] = useState("");
			const field = (key) => (event) => setFormTemp((old) => ({ ...old, [key]: event.target.value }));
			const save = async () => {
				setBusyTemp(true); setErrorTemp("");
				try {
					if (!form.name.trim()) throw new Error("请填写模板名称");
					await onSaved({ id: initial.id, ...form });
				} catch (reason) { setErrorTemp(reason.message); } finally { setBusyTemp(false); }
			};
			return h("section", { className: "ib-card ib-form", style: { marginTop: 14 } }, h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, `编辑「${initial.id}」元数据`), h("span", { className: "ib-chip" }, `当前 v${initial.version}`)),
				h("div", { className: "ib-req", style: { display: "grid", gap: 8 } }, h("div", { className: "ib-req" }, h("label", null, "模板名称"), h("input", { value: form.name, onChange: field("name") })), h("div", { className: "ib-req" }, h("label", null, "受众"), h("input", { value: form.audience, onChange: field("audience") })), h("div", { className: "ib-req" }, h("label", null, "用途"), h("input", { value: form.purpose, onChange: field("purpose") })), h("div", { className: "ib-req" }, h("label", null, "备注/讲稿要求"), h("input", { value: form.notesRequirement, onChange: field("notesRequirement") })), h("div", { className: "ib-req" }, h("label", null, "最大页数"), h("input", { type: "number", value: form.maxPages, onChange: field("maxPages") }))),
				error ? h("div", { className: "ib-error" }, error) : null,
				h("div", { className: "ib-form-foot" }, h("button", { className: "ib-btn", onClick: onCancel }, "取消"), h("button", { className: "ib-btn", "data-primary": true, disabled: busy, onClick: () => void save() }, busy ? "保存中…" : "保存"))
			);
		}

		/** 实验室烧瓶 SVG：跟随所在按钮的文字颜色，兼容 DSH 黑白主题。 */
export function FlaskSvg({ width = 18, height = 18 }) {			return h("svg", { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true" },
				h("path", { d: "M9 3h6M10 3v5.5L4.8 17.2A3 3 0 0 0 7.4 22h9.2a3 3 0 0 0 2.6-4.8L14 8.5V3", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" }),
				h("path", { d: "M7 16h10l-2.4-3.4h-5.2L7 16Z", fill: "currentColor", opacity: 0.24 }),
				h("circle", { cx: 12, cy: 13.2, r: 0.55, fill: "currentColor" }),
				h("circle", { cx: 13.6, cy: 15, r: 0.4, fill: "currentColor" })
			);
		}

		/** 图书图标（文献条目 PDF 按钮）：未提交灰色，提交后随按钮点亮。 */
export function BookSvg({ width = 15, height = 15 }) {
			return h("svg", { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true" },
				h("path", { d: "M12 6.5C10.2 4.9 7.7 4.2 4 4.2v13.6c3.7 0 6.2.7 8 2.3 1.8-1.6 4.3-2.3 8-2.3V4.2c-3.7 0-6.2.7-8 2.3Z", stroke: "currentColor", strokeWidth: 1.5, strokeLinejoin: "round" }),
				h("path", { d: "M12 6.5v13.6", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })
			);
		}

		/** SI 补充材料图标（文献条目 SI 按钮）：文档 + 加号，表示 Supplementary Information。 */
export function SiSvg({ width = 15, height = 15 }) {
			return h("svg", { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true" },
				h("path", { d: "M6 3h8l4 4v14H6V3Z", stroke: "currentColor", strokeWidth: 1.5, strokeLinejoin: "round" }),
				h("path", { d: "M14 3v4h4", stroke: "currentColor", strokeWidth: 1.5, strokeLinejoin: "round" }),
				h("path", { d: "M12 8.5v6M9 11.5h6", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })
			);
		}

		/** 完成勾选图标：精读/PPT 完成后按钮左侧的「已完成」标记（颜色由按钮填充色承担）。 */
export function CheckSvg({ width = 14, height = 14 }) {
			return h("svg", { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true" },
				h("path", { d: "M5 12.8 10 18 19 6.6", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" })
			);
		}

		/** 加载图标：正在生成时替代完成图标（CSS 负责旋转）。 */
export function SpinSvg({ width = 14, height = 14 }) {
			return h("svg", { viewBox: "0 0 24 24", fill: "none", width, height, "aria-hidden": "true", className: "ib-spin" },
				h("circle", { cx: 12, cy: 12, r: 8.5, stroke: "currentColor", strokeWidth: 2.4, opacity: 0.28 }),
				h("path", { d: "M12 3.5a8.5 8.5 0 0 1 8.5 8.5", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" })
			);
		}
