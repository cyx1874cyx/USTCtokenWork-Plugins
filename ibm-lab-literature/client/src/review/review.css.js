/**
 * iBM Lab 文献综述 — 自包含样式（M10，批次 A）。
 *
 * 全部类名前缀 ib-review-，经 SDK injectStyle 注入；不修改宿主 workbench.css.js。
 * 业务面板窄态用 @container ib-literature（宿主 .ib-wb-project-page 容器），
 * 不用 viewport @media；正文字号下限 14px。颜色复用宿主 --ib-* 主题 token。
 */
export const reviewCss = `
.ib-review-results-main{flex:1;min-height:0;display:flex;flex-direction:column;border:1px solid var(--ib-line);border-radius:12px;background:var(--ib-panel);overflow:hidden}
.ib-review-results .ib-review-scroll{flex:1;min-height:0;padding:20px 24px;overflow:auto}
.ib-review-result-section{display:flex;flex-direction:column;gap:5px;width:100%;text-align:left;padding:16px;border:0;border-bottom:1px solid var(--ib-hair);background:transparent;color:inherit;cursor:pointer}
.ib-review-result-section:hover,.ib-review-result-section[data-selected=true]{background:var(--ib-accent-soft)}
.ib-review-result-section strong{font-size:16px}.ib-review-result-section span{color:var(--ib-soft);font-size:14px}
.ib-review-submitted-section{max-width:900px;margin:0 auto 28px;padding-bottom:20px;border-bottom:1px solid var(--ib-hair)}
.ib-review-submitted-section h3{margin:12px 0;font-size:20px}
.ib-review-submitted-text{font-size:15px;line-height:1.95;overflow-wrap:anywhere}
.ib-review-submitted-text p{white-space:pre-wrap;margin:14px 0}
.ib-review-md{min-width:0;overflow-wrap:anywhere}
.ib-review-module-links{margin-top:12px}
.ib-review-outline-view{display:grid;grid-template-columns:minmax(200px,260px) minmax(0,1fr);gap:16px;align-items:start}
.ib-review-outline-view .ib-review-result-outline{border:1px solid var(--ib-hair);border-radius:10px;overflow:hidden}
@container ib-literature (max-width:900px){.ib-review-outline-view{grid-template-columns:minmax(0,1fr)}}
.ib-review-material-reminder{display:block;width:100%;margin-bottom:18px;padding:12px 16px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);text-align:left;cursor:pointer}
.ib-review-root{
	--rv-ok:#15803d;--rv-ok-soft:rgba(22,163,74,.12);
	--rv-warn:#b45309;--rv-warn-soft:rgba(217,119,6,.14);
	--rv-danger:#b42318;--rv-danger-soft:rgba(180,35,24,.10);
	--rv-info:var(--ib-accent-ink,#0a6a61);--rv-info-soft:var(--ib-accent-soft,#e2f4f1);
	display:flex;flex-direction:column;gap:12px;height:calc(100vh - 330px);min-height:520px;
	margin-top:14px;color:var(--ib-text);
	font:14px/1.55 var(--ib-font,-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif);
}
@media(prefers-color-scheme:dark){.ib-review-root{
	--rv-ok:#4ade80;--rv-ok-soft:rgba(74,222,128,.14);
	--rv-warn:#fbbf24;--rv-warn-soft:rgba(251,191,36,.14);
	--rv-danger:#f87171;--rv-danger-soft:rgba(248,113,113,.14);
}}
/* 综述面板自管高度与滚动（仅在综述挂载时生效，不影响精读/检索布局）。 */
.ib-lit-catalog:has(> .ib-review-root){max-height:none;overflow:visible;padding-right:0}
.ib-review-root *,.ib-review-root *::before,.ib-review-root *::after{box-sizing:border-box}
.ib-review-root button{font-family:inherit}
.ib-review-root button:focus-visible,.ib-review-root input:focus-visible,.ib-review-root textarea:focus-visible,.ib-review-root select:focus-visible{outline:2px solid var(--ib-accent);outline-offset:-2px}

/* ── 顶栏（M10-03） ─────────────────────────────────────────────── */
.ib-review-topbar{flex:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px}
.ib-review-topbar-title{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
.ib-review-topbar-title h2{margin:0;font:600 18px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-review-topbar-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-topbar-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-version{font-size:14px;color:var(--ib-soft);white-space:nowrap}

/* ── 状态徽标 ──────────────────────────────────────────────────── */
.ib-review-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 10px;border-radius:999px;font-size:14px;line-height:1.5;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft);white-space:nowrap}
.ib-review-chip[data-tone=run]{background:var(--rv-info-soft);color:var(--rv-info)}
.ib-review-chip[data-tone=ok]{background:var(--rv-ok-soft);color:var(--rv-ok)}
.ib-review-chip[data-tone=warn]{background:var(--rv-warn-soft);color:var(--rv-warn)}
.ib-review-chip[data-tone=danger]{background:var(--rv-danger-soft);color:var(--rv-danger)}
.ib-review-chip[data-tone=muted]{background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft)}

/* ── 按钮与表单控件 ────────────────────────────────────────────── */
.ib-review-btn{height:34px;padding:0 12px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg);color:var(--ib-text);font-size:14px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;flex:none}
.ib-review-btn:hover:enabled{border-color:var(--ib-accent-line);background:var(--ib-hover)}
.ib-review-btn:disabled{opacity:.5;cursor:not-allowed}
.ib-review-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent));border-color:transparent;color:var(--ib-fill-ink,#fff)}
.ib-review-btn[data-primary=true]:hover:enabled{background:var(--ib-fill-hover,var(--ib-accent-ink));color:var(--ib-fill-ink,#fff)}
.ib-review-btn[data-danger=true]{color:var(--rv-danger)}
.ib-review-btn[data-ghost=true]{border-color:transparent;background:transparent}
.ib-review-btn[data-ghost=true]:hover:enabled{background:var(--ib-hover)}
.ib-review-btn[data-small=true]{height:30px;padding:0 9px}
.ib-review-icon-btn{width:30px;height:30px;flex:none;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg);color:var(--ib-soft);font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.ib-review-icon-btn:hover:enabled{border-color:var(--ib-accent-line);color:var(--ib-accent-ink);background:var(--ib-hover)}
.ib-review-icon-btn:disabled{opacity:.45;cursor:not-allowed}
.ib-review-root input[type=text],.ib-review-root input[type=number],.ib-review-root textarea,.ib-review-root select{width:100%;font-size:14px;line-height:1.5;font-family:inherit;color:var(--ib-text);background:var(--ib-bg);border:1px solid var(--ib-hair);border-radius:8px;padding:7px 10px}
.ib-review-root textarea{min-height:70px;resize:vertical}
.ib-review-root input::placeholder,.ib-review-root textarea::placeholder{color:var(--ib-muted)}
.ib-review-root input[type=checkbox]{width:16px;height:16px;accent-color:var(--ib-accent);flex:none}
.ib-review-field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px;min-width:0}
.ib-review-label{font-size:14px;font-weight:600;color:var(--ib-text)}
.ib-review-hint{font-size:14px;color:var(--ib-soft)}
.ib-review-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.ib-review-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ib-review-check{display:inline-flex;align-items:center;gap:7px;font-size:14px;padding:5px 10px;border:1px solid var(--ib-hair);border-radius:999px;cursor:pointer;background:var(--ib-bg);color:var(--ib-text)}
.ib-review-check[data-on=true]{border-color:var(--ib-accent-line);background:var(--rv-info-soft);color:var(--rv-info);font-weight:600}
.ib-review-check:hover{border-color:var(--ib-accent-line)}

/* ── 三栏布局（M10-02） ────────────────────────────────────────── */
.ib-review-body{flex:1;min-height:0;display:grid;grid-template-columns:230px minmax(0,1fr);gap:12px}
.ib-review-body[data-assistant=open]{grid-template-columns:230px minmax(0,1fr) 300px}
.ib-review-tree,.ib-review-main,.ib-review-assistant{min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px;overflow:hidden}
.ib-review-pane-head{flex:none;display:flex;align-items:center;gap:8px;padding:12px 12px 8px}
.ib-review-pane-head b{font-size:16px;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-review-scroll{flex:1;min-height:0;overflow:auto;padding:4px 12px 14px;scrollbar-gutter:stable}
.ib-review-main .ib-review-scroll{padding:14px 16px}

/* ── 章节树 ────────────────────────────────────────────────────── */
.ib-review-node{display:flex;align-items:center;gap:5px;width:100%;padding:7px 8px;border:0;border-radius:8px;background:none;text-align:left;color:var(--ib-text);font-size:14px;cursor:pointer}
.ib-review-node:hover{background:var(--ib-hover)}
.ib-review-node[data-selected=true]{background:var(--rv-info-soft);color:var(--rv-info);font-weight:600}
.ib-review-node-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-review-caret{width:18px;height:18px;flex:none;border:0;background:none;color:var(--ib-soft);font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}
.ib-review-caret[data-empty=true]{visibility:hidden}
.ib-review-node-count{flex:none;font-size:14px;color:var(--ib-muted)}
.ib-review-deleted{margin-top:10px;border-top:1px dashed var(--ib-hair);padding-top:8px}
.ib-review-deleted-row{display:flex;align-items:center;gap:6px;padding:5px 8px;font-size:14px;color:var(--ib-soft)}
.ib-review-deleted-row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:line-through}

/* ── 子视图标签 ────────────────────────────────────────────────── */
.ib-review-subtabs{flex:none;display:flex;gap:2px;padding:8px 10px 0;border-bottom:1px solid var(--ib-hair);overflow-x:auto;scrollbar-width:thin}
.ib-review-subtab{border:0;background:none;padding:8px 12px;font-size:14px;color:var(--ib-soft);cursor:pointer;border-bottom:2px solid transparent;white-space:nowrap;flex:none}
.ib-review-subtab:hover{color:var(--ib-text)}
.ib-review-subtab[data-active=true]{color:var(--rv-info);border-bottom-color:var(--ib-accent);font-weight:600}
.ib-review-subtab[data-placeholder=true]{opacity:.7}
.ib-review-subview-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.ib-review-subview-head h3{margin:0;font:600 17px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif);flex:1;min-width:0}
.ib-review-placeholder{display:flex;flex-direction:column;align-items:center;gap:10px;padding:44px 18px;text-align:center;color:var(--ib-soft);font-size:14px}
.ib-review-placeholder b{font-size:16px;color:var(--ib-text)}

/* ── 卡片列表（任务/工作包） ───────────────────────────────────── */
.ib-review-cards{display:flex;flex-direction:column;gap:10px}
.ib-review-papers-toolbar{position:sticky;top:0;z-index:6;background:var(--ib-panel);padding:2px 0 6px}
.ib-rp-papers .ib-review-papers-toolbar{margin:-14px -16px 8px;padding:12px 16px 6px;border-bottom:1px solid var(--ib-hair);box-shadow:0 -14px 0 0 var(--ib-panel)}
.ib-review-selectall{display:inline-flex;align-items:center;gap:6px;font-size:14px;color:var(--ib-soft);cursor:pointer;white-space:nowrap;user-select:none;margin-right:auto}
.ib-review-pick{display:inline-flex;align-items:center;flex:none;margin-top:1px;cursor:pointer}
.ib-review-card[data-papers-selectable=true]{cursor:pointer}
.ib-review-card{border:1px solid var(--ib-hair);border-radius:10px;padding:12px 14px;background:var(--ib-bg);display:flex;flex-direction:column;gap:8px}
.ib-review-card[data-selected=true]{border-color:var(--ib-accent-line)}
.ib-review-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-card-title{font-size:16px;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-review-card-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:var(--ib-soft)}
.ib-review-card-zh{font-size:14px;font-weight:600;color:var(--ib-accent-ink,var(--ib-text));line-height:1.5;overflow-wrap:anywhere}
.ib-review-card-summary{font-size:14px;color:var(--ib-soft);line-height:1.6;overflow-wrap:anywhere}
.ib-review-card-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-tag{display:inline-flex;align-items:center;padding:2px 9px;border-radius:6px;font-size:14px;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft);border:1px solid var(--ib-hair)}
.ib-review-empty{padding:30px 16px;text-align:center;color:var(--ib-soft);font-size:14px;line-height:1.7}
.ib-review-error{flex:none;display:flex;gap:10px;align-items:flex-start;padding:10px 14px;border-radius:10px;background:var(--rv-danger-soft);color:var(--rv-danger);font-size:14px;line-height:1.55}
.ib-review-error span{flex:1;min-width:0;word-break:break-word}
.ib-review-notice{flex:none;padding:9px 14px;border-radius:10px;background:var(--rv-warn-soft);color:var(--rv-warn);font-size:14px}

/* ── 问题清单编辑器 ────────────────────────────────────────────── */
.ib-review-question{display:flex;gap:8px;align-items:flex-start;margin-bottom:8px}
.ib-review-question input{flex:1}
.ib-review-question-index{flex:none;width:26px;height:34px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;color:var(--ib-muted)}

/* ── 新建任务表单 ──────────────────────────────────────────────── */
.ib-review-create{border:1px solid var(--ib-accent-line);border-radius:12px;padding:14px 16px;background:var(--ib-bg);display:flex;flex-direction:column;gap:10px;margin-bottom:12px}
.ib-review-create textarea{min-height:96px}
.ib-review-list-head{flex:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px}
.ib-review-list-head h2{margin:0;font:600 18px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif);flex:1;min-width:0}
.ib-review-list-body{flex:1;min-height:0;overflow:auto;padding:12px 2px 14px;scrollbar-gutter:stable}

/* ── 弹层（拆分/合并/历史） ────────────────────────────────────── */
.ib-review-modal{position:fixed;inset:0;z-index:9200;display:grid;place-items:center;background:rgba(15,23,42,.35);padding:24px}
.ib-review-dialog{width:min(600px,92vw);max-height:82vh;overflow:auto;background:var(--ib-bg);border:1px solid var(--ib-line);border-radius:14px;padding:18px 20px;display:flex;flex-direction:column;gap:12px}
.ib-review-dialog h3{margin:0;font:600 18px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif)}
.ib-review-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.ib-review-history-item{border:1px solid var(--ib-hair);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;font-size:14px}
.ib-review-history-item pre{margin:0;padding:8px 10px;background:var(--ib-row-alt,#f3f6f8);border-radius:8px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--ib-soft)}

/* ── 助手占位（右侧可收起） ────────────────────────────────────── */
.ib-review-assistant-copy{display:flex;flex-direction:column;gap:10px;font-size:14px;color:var(--ib-soft);line-height:1.65}
.ib-review-assistant-copy b{color:var(--ib-text);font-size:15px}

/* ── 响应式：容器查询（聊天打开时面板约 530px） ────────────────── */
@container ib-literature (max-width:1200px){
	.ib-review-body{grid-template-columns:200px minmax(0,1fr)}
	.ib-review-body[data-assistant=open]{grid-template-columns:200px minmax(0,1fr) 260px}
}
@container ib-literature (max-width:900px){
	.ib-review-body,.ib-review-body[data-assistant=open]{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}
	.ib-review-tree{max-height:200px}
	.ib-review-assistant{max-height:220px}
	.ib-review-grid2{grid-template-columns:1fr}
	.ib-review-topbar-title{flex-basis:100%}
	.ib-review-main .ib-review-scroll{padding:12px}
}

/* ── 批次 D：执行控制 / 概览统计 ─────────────────────────────────── */
.ib-review-exec{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.ib-review-stat{display:flex;flex-direction:column;gap:4px;padding:12px 14px;border:1px solid var(--ib-hair);border-radius:10px;background:var(--ib-bg)}
.ib-review-stat[data-tone=run]{border-color:var(--ib-accent-line);background:var(--rv-info-soft)}
.ib-review-stat[data-tone=ok]{background:var(--rv-ok-soft)}
.ib-review-stat[data-tone=warn]{background:var(--rv-warn-soft)}
.ib-review-stat-value{font:600 26px/1.2 var(--ib-serif,Georgia,'Microsoft YaHei',serif);color:var(--ib-text)}
.ib-review-stat-value small{font-size:15px;color:var(--ib-soft);font-weight:500}
.ib-review-stat-label{font-size:14px;color:var(--ib-soft)}
.ib-review-gap-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg)}
.ib-review-gap-text{flex:1;min-width:120px;font-size:14px;color:var(--ib-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* ── 批次 D：事件流 ──────────────────────────────────────────────── */
.ib-review-events{display:flex;flex-direction:column;gap:8px}
.ib-review-event{border:1px solid var(--ib-hair);border-radius:10px;padding:9px 12px;background:var(--ib-bg)}
.ib-review-event[data-failed=true]{border-color:var(--rv-danger);background:var(--rv-danger-soft)}
.ib-review-event-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-review-event-seq{flex:none;font-size:14px;color:var(--ib-muted);font-variant-numeric:tabular-nums}
.ib-review-event-summary{flex:1;min-width:140px;font-size:14px;color:var(--ib-text);word-break:break-word}
.ib-review-event-time{flex:none;font-size:14px;color:var(--ib-muted);white-space:nowrap}
.ib-review-event-detail{margin-top:8px;border-top:1px dashed var(--ib-hair);padding-top:8px;display:flex;flex-direction:column;gap:6px}
.ib-review-event-detail pre{margin:0;padding:8px 10px;background:var(--ib-row-alt,#f3f6f8);border-radius:8px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--ib-soft);max-height:280px;overflow:auto}

/* ── 批次 D：证据 / 缺口 ─────────────────────────────────────────── */
.ib-review-coverage-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 10px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg)}
.ib-review-excerpt{margin-top:6px;padding:8px 10px;border-left:3px solid var(--ib-accent-line);background:var(--ib-row-alt,#f3f6f8);border-radius:0 8px 8px 0;font-size:14px;line-height:1.6;color:var(--ib-soft);word-break:break-word}
.ib-review-card[data-deprecated=true]{opacity:.6}
.ib-review-card[data-deprecated=true] .ib-review-card-title{text-decoration:line-through}

/* ── 批次 D 响应式：容器查询（聊天打开时面板约 530px） ───────────── */
@container ib-literature (max-width:1200px){
	.ib-review-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container ib-literature (max-width:900px){
	.ib-review-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
	.ib-review-stat-value{font-size:22px}
	.ib-review-event-summary{flex-basis:100%;order:3}
	.ib-review-gap-text{flex-basis:100%;order:3;white-space:normal}
	.ib-review-exec{width:100%}
	.ib-review-exec .ib-review-btn{flex:1}
}
`;
