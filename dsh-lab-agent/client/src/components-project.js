import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from "react";
import { h } from "./h.js";
import { setDesktopProject } from "./desktop-client.js";
import { useProjectViewValue } from "./project-view-state.js";
import { followProjectUpdates } from "./project-live-updates.js";
import { when } from "./lib.js";
import { MotherUpdates } from "./components-updates.js";
import { projectPanelFor, subscribeProjectPanels } from "./panel-registry.js";
import { usePluginSwitches } from "./plugin-switch-hook.js";
import { isPluginEnabled } from "./plugin-switches.js";

function NmrUnavailable() {
 return h("div", { className: "ib-empty", role: "status" }, "核磁解析插件尚未就绪，请安装或启用 @ibm-lab/nmr。");
}

function PlottingUnavailable() {
 return h("div", { className: "ib-empty", role: "status" }, "科研绘图插件尚未就绪，请安装或启用 @ibm-lab/plotting。");
}

export function Project({ call, project, onBack, onDelete, onStartChat, activeTab: controlledTab, visible = true, workbench = false, plottingHeaderTarget = null, characterizationHeaderTarget = null, literatureHeaderTarget = null, onHideChat = null, onShowChat = null }) {
 usePluginSwitches();
 const literaturePanel = useSyncExternalStore(subscribeProjectPanels, () => projectPanelFor("literature"));
 const characterizationPanel = useSyncExternalStore(subscribeProjectPanels, () => projectPanelFor("characterization"));
 const plottingPanel = useSyncExternalStore(subscribeProjectPanels, () => projectPanelFor("plotting"));
 useEffect(() => { setDesktopProject(project.id); return () => setDesktopProject(null); }, [project.id]);
			const [state, setState] = useState({ loading: true, data: null, error: "" });
			const [tab, setTab] = useProjectViewValue(project.id, 'active-tab', 'literature');
			useEffect(() => { if (controlledTab) setTab(controlledTab); }, [controlledTab, setTab]);
			const [visitedTabs, setVisitedTabs] = useState(() => (visible ? { [controlledTab || tab]: true } : {}));
			useEffect(() => {
				if (!visible) return;
				const current = controlledTab || tab;
				if (workbench) setVisitedTabs(previous => previous[current] ? previous : { ...previous, [current]: true });
			}, [controlledTab, tab, workbench, visible]);
			const [draft, setDraft] = useState("");
			const [memoryOpen, setMemoryOpen] = useState(false);
			const memoryDirty = useRef(false);
			const [note, setNote] = useState("");
			const [saving, setSaving] = useState(false);
			const [launching, setLaunching] = useState(false);
			const [deleting, setDeleting] = useState(false);
			const [toast, setToast] = useState("");
			const sync = useRef({ projectId: project.id, request: 0, revision: undefined });
			if (sync.current.projectId !== project.id) sync.current = { projectId: project.id, request: sync.current.request + 1, revision: undefined };
			const load = useCallback(async ({ quiet = false } = {}) => {
				const request = ++sync.current.request;
				try {
					const data = await call("projects_workspace", { request: { projectId: project.id, coreOnly: true } });
					if (sync.current.projectId !== project.id || request !== sync.current.request) return undefined;
					sync.current.revision = data.revision;
					setState({ loading: false, data, error: "" }); setDraft((current) => memoryDirty.current ? current : (data.memory?.markdown || ""));
					return data;
				} catch (reason) { if (sync.current.projectId === project.id && request === sync.current.request) setState(previous => quiet && previous.data ? previous : { loading: false, data: null, error: reason.message }); }
			}, [project.id, call]);
			useEffect(() => {
                memoryDirty.current = false;
                try { const cached = sessionStorage.getItem(`ib-memory-draft:${project.id}`); if (cached !== null) { memoryDirty.current = true; setDraft(cached); } } catch { /* storage may be disabled */ }
                setMemoryOpen(false); void load();
            }, [load]);
			useEffect(() => {
				if ((controlledTab || tab) !== 'literature') return undefined;
				return followProjectUpdates({ call, projectId: project.id, load, getRevision: () => sync.current.revision });
			}, [controlledTab, tab, project.id, call, load]);
			useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(""), 7000); return () => clearTimeout(timer); }, [toast]);
			const save = async () => {
				setSaving(true);
				try { const result = await call("projects_memory_update", { request: { fields: { projectId: project.id, markdown: draft, changeNote: note } } }); setToast(`核心记忆已提交为 v${result.memory.version}`); setNote(""); memoryDirty.current = false; try { sessionStorage.removeItem(`ib-memory-draft:${project.id}`); } catch { /* storage may be disabled */ } await load(); }
				catch (reason) { setToast(reason.message); } finally { setSaving(false); }
			};
			// 人工审核要求去掉课题页右上角的「开始科研助手对话」按钮：
			// 起会话改由具体任务按钮（登记产物、路线方案、表征提交）按需触发，
			// 这里只保留 startTaskChat 那条路径。
			const startTaskChat = async (prompt, autoSubmit = false, translationIdentity, characterizationIdentity, readingIdentity, searchIdentity) => {
				if (!state.data || launching) throw new Error("会话正在启动，请稍后重试");
				setLaunching(true);
				try { const result=await onStartChat(state.data.project, { memory: state.data.memory, presetId: state.data.presetId, prompt, autoSubmit, translationIdentity, characterizationIdentity, readingIdentity, searchIdentity, freshSession: !(readingIdentity||translationIdentity||characterizationIdentity||searchIdentity) });void load({quiet:true});return result; }
				catch (reason) { setToast(reason.message); throw reason; }
				finally { setLaunching(false); }
			};
			const remove = async () => {
				if (!state.data) return;
				const accepted = window.confirm(`确定彻底删除课题「${state.data.project.name}」吗？\n\n将删除课题记录、关联任务、Harness 工作区注册和工作区目录中的全部文件。此操作不可恢复。`);
				if (!accepted) return;
				setDeleting(true);
				try {
					await onDelete(state.data.project);
					onBack();
				} catch (reason) {
					setToast(`删除失败：${reason?.message ?? reason}`);
					setDeleting(false);
				}
			};
			if (state.loading) return h("div", { className: "ib-empty" }, "正在打开课题空间…");
			if (!state.data) return h("div", { className: "ib-empty" }, state.error, h("div", { style: { marginTop: 12 } }, h("button", { className: "ib-btn", onClick: onBack }, "返回")));
			const data = state.data;
			const openEntryConversation=(sessionId,entryIdentity,options={})=>onStartChat(data.project,{openSessionId:sessionId,entryIdentity,entryOpenOnly:true,preserveDraft:true,keepChatClosed:options.reveal===false});
			const characterization = data.characterization || {};
			// 视觉改版：分类导航只保留单行标签，删除解释性副标题。
			const available = { literature: (data.capabilities?.literature ?? true) && isPluginEnabled("literature"), characterization: (data.capabilities?.analysis ?? true) && isPluginEnabled("nmr"), plotting: (data.capabilities?.analysis ?? true) && isPluginEnabled("plotting") };
            const requestedTab = controlledTab || tab;
            const activeTab = workbench && controlledTab && ["literature", "characterization", "plotting"].includes(controlledTab)
             ? controlledTab
             : (available[requestedTab] ? requestedTab : Object.keys(available).find(id => available[id]));
            const tabPlugins = { literature: "literature", characterization: "nmr", plotting: "plotting" };
            const tabs = [["literature", "文献资料"], ["characterization", "核磁解析"], ["plotting", "科研绘图"]]
             .filter(([id]) => !tabPlugins[id] || isPluginEnabled(tabPlugins[id]));
            const contentOnly = workbench && ['literature','characterization','plotting'].includes(activeTab);
			return h("div", { className: workbench ? "ib-wb-project-page" : undefined, 'data-workspace': activeTab },
				!contentOnly ? h("div", { className: "ib-project-head" },
					h("button", { className: "ib-btn", onClick: () => { onBack(); } }, "← 所有课题"),
					h("div", { className: "ib-project-copy" }, h("h1", null, data.project.name), h("p", { title: data.project.projectFilePath }, workbench && data.project.projectFilePath ? `${data.project.projectFilePath} · 核心记忆 v${data.project.memoryVersion}` : `项目编号 ${data.project.id} · 核心记忆 v${data.project.memoryVersion}`)),
					h("button", { className: "ib-btn", "aria-expanded": memoryOpen, onClick: () => setMemoryOpen(!memoryOpen) }, "核心记忆"),
					workbench ? h('button', { className: 'ib-btn', onClick: onBack }, '关闭项目') : h("button", { className: "ib-btn", "data-danger": true, disabled: deleting || launching, onClick: () => void remove() }, deleting ? "正在删除…" : "删除课题")) : null,
				memoryOpen ? h("div", { className: "ib-memory-drawer", role: "dialog", "aria-label": "核心记忆" }, h("button", { className: "ib-btn ib-memory-close", onClick: () => setMemoryOpen(false) }, "收起（保留编辑）"), h("section", { className: "ib-card" }, h("div", { className: "ib-card-head" }, h("span", { className: "ib-card-title" }, "课题核心记忆.md"), h("span", { className: "ib-chip" }, `当前 v${data.memory?.version || "—"}`)), h("textarea", { value: draft, spellCheck: false, onChange: (event) => { memoryDirty.current = true; setDraft(event.target.value); try { sessionStorage.setItem(`ib-memory-draft:${project.id}`, event.target.value); } catch { /* storage may be disabled */ } } }), h("div", { className: "ib-save" }, h("input", { value: note, placeholder: "本次修改说明，例如：补充第二阶段实验结果", onChange: (event) => setNote(event.target.value) }), h("button", { className: "ib-btn", "data-primary": true, disabled: saving || draft === data.memory?.markdown, onClick: () => void save() }, saving ? "提交中…" : "提交新版本"))), h("aside", { className: "ib-card ib-help" }, h("strong", null, "这份 Markdown 有什么用？"), "它是该课题的长期核心记忆。科研助手会读取已提交的版本。未提交的编辑会保留在当前窗口，返回后可继续修改。", h("div", { className: "ib-history" }, (data.memoryHistory || []).slice(0, 6).map((version) => h("div", { className: "ib-version", key: version.id }, h("span", null, h("b", null, `v${version.version}`), ` · ${version.changeNote}`), h("span", null, when(version.createdAt))))))) : null,
				!contentOnly ? h("details", { className: "ib-card ib-plugin-updates", 'data-ibm-plugin-updates': true, style: { margin: "0 0 14px" } },
					h("summary", { style: { cursor: "pointer", fontWeight: 650 } }, "插件更新（母插件与浏览器扩展）"),
					h("div", { style: { marginTop: 12 } }, h(MotherUpdates, { call }))) : null,
				// 单行标签页（选中态用下划线表达），右侧只留一个刷新入口。
				!contentOnly ? !workbench ? h("div", { className: "ib-tabs" },
					tabs.map(([id, label]) => h("button", { className: "ib-tab", "data-active": activeTab === id ? "true" : undefined, disabled: !available[id], title: available[id] ? undefined : "此功能未启用", key: id, onClick: () => setTab(id) }, label)),
					h("button", { className: "ib-btn ib-tab-refresh", onClick: () => void load() }, "刷新")) : h("div", { className: "ib-wb-module-tools" }, h("button", { className: "ib-btn", onClick: () => void load() }, "刷新资料")) : null,
				// 不再外包 ib-board 大框与重复标题：内容区直接就是分组标题 + 条目列表。
				activeTab === "literature" || (workbench && available.literature && visitedTabs.literature) ? h("div", { className: "ib-tab-panel", hidden: activeTab !== "literature" }, literaturePanel ? h(literaturePanel.render, { key: data.project.id, projectId: data.project.id, active: visible && activeTab === "literature", searchRevision: data.revision, call, notify: setToast, onRequestArtifact: startTaskChat, onStartSearchChat: (prompt, autoSubmit, searchIdentity) => startTaskChat(prompt, autoSubmit, undefined, undefined, undefined, searchIdentity), onOpenConversation:openEntryConversation, onStartReviewChat: (reviewId, prompt, autoSubmit = false) => onStartChat(data.project, { entryIdentity: { kind: "review", reviewId }, prompt, autoSubmit, entryOpenOnly: !prompt, preserveDraft: true }), onChanged: load, headerTarget: literatureHeaderTarget, onHideChat, onShowChat }) : h("div", { className: "ib-empty", role: "status" }, "文献插件尚未就绪。")) : null,
				activeTab === "characterization" || (workbench && available.characterization && visitedTabs.characterization) ? h("div", { className: "ib-tab-panel", hidden: activeTab !== "characterization" }, h(characterizationPanel?.render ?? NmrUnavailable, { key: `${data.project.id}:nmr`, projectId: data.project.id, active: visible && activeTab === "characterization", call, taskKind: 'nmr', headerTarget: characterizationHeaderTarget, nmrRows: characterization.nmr || [], onChanged: load, onOpenConversation:openEntryConversation, onSubmitTask: (prompt, identity) => startTaskChat(prompt, true, undefined, identity) })) : null,
				activeTab === "plotting" || (workbench && available.plotting && visitedTabs.plotting) ? h("div", { className: "ib-tab-panel", hidden: activeTab !== "plotting" }, h(plottingPanel?.render ?? PlottingUnavailable, { key: `${data.project.id}:plot`, projectId: data.project.id, active: visible && activeTab === "plotting", call, taskKind: 'plot', headerTarget:plottingHeaderTarget, onOpenConversation:openEntryConversation, onRefineConversation: (row,options={}) => onStartChat(data.project,{entryIdentity:{kind:'plot',recordId:row.id},autoSubmit:true,preserveDraft:true,prompt:options.prompt||`请查看当前绑定的绘图条目（条目 ID：${row.id}）的 Origin 图片，说明当前图的情况并询问我希望如何修改。需要修改时使用绘图编辑工具，不要修改其他条目。`}) })) : null,
				!activeTab ? h("div", { className: "ib-empty" }, "科研功能尚未启用，您仍可查看和更新核心记忆。") : null,
                toast ? h("div", { className: "ib-toast", role: "status", "aria-live": "polite" }, toast) : null
			);
		}
