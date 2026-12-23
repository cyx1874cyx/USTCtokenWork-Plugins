/**
 * iBM Lab 文献综述 — 三栏工作台样式（参考设计图：青绿主色 / 白纸预览 / amber 等待）。
 *
 * 全部类名前缀 ib-rw- / ib-paper-，经 SDK injectStyle 注入；复用宿主 --ib-* 主题 token，
 * 窄态用 @container ib-literature（聊天打开时面板约 530px），不用 viewport @media。
 * 纸张正文 ≥14px；滚动条按青绿 palette 自绘。深色模式纸张转为深色面。
 */
export const reviewWorkbenchCss = `
.ib-review-wb-root{
	--rw-teal:var(--ib-accent,#0f9488);--rw-teal-ink:var(--ib-accent-ink,#0a6a61);
	--rw-teal-soft:var(--ib-accent-soft,#e2f4f1);--rw-teal-line:var(--ib-accent-line,rgba(15,148,136,.28));
	--rw-bg:#eef1f4;--rw-paper:#ffffff;--rw-paper-ink:#1f2937;--rw-paper-soft:#6b7280;
	--rw-paper-line:#e5e7eb;--rw-paper-alt:#f3f4f6;
	--rw-ok:#16a34a;--rw-ok-soft:rgba(22,163,74,.12);
	--rw-warn:#d97706;--rw-warn-soft:rgba(217,119,6,.12);
	--rw-danger:#b42318;--rw-danger-soft:rgba(180,35,24,.10);
	--rw-muted:#9ca3af;--rw-amber-bg:#fdf6e3;--rw-amber-line:#f0d9a8;
	height:calc(100vh - 300px);min-height:560px;gap:10px;
}
@media(prefers-color-scheme:dark){.ib-review-wb-root{
	--rw-bg:var(--ib-bg);--rw-paper:#0c1d19;--rw-paper-ink:#eff9f5;--rw-paper-soft:#88a69b;
	--rw-paper-line:rgba(129,205,178,.16);--rw-paper-alt:#102720;
	--rw-ok:#4ade80;--rw-ok-soft:rgba(74,222,128,.14);--rw-warn:#fbbf24;--rw-warn-soft:rgba(251,191,36,.14);
	--rw-danger:#f87171;--rw-danger-soft:rgba(248,113,113,.14);--rw-muted:#6b7280;
	--rw-amber-bg:rgba(251,191,36,.08);--rw-amber-line:rgba(251,191,36,.3);
}}
.ib-review-wb-root *,.ib-review-wb-root *::before,.ib-review-wb-root *::after{box-sizing:border-box}
.ib-review-wb-root button{font-family:inherit}
.ib-review-wb-root button:focus-visible,.ib-review-wb-root select:focus-visible,.ib-review-wb-root input:focus-visible{outline:2px solid var(--rw-teal);outline-offset:-2px}
.ib-rw-icon{flex:none}

/* ── 顶栏 ───────────────────────────────────────────────────────── */
.ib-rw-topbar{flex:none;display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:9px 14px;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px}
.ib-rw-back{display:inline-flex;align-items:center;gap:6px;border:0;background:none;color:var(--ib-text);font-size:14px;font-weight:500;cursor:pointer;padding:6px 8px;border-radius:8px;flex:none}
.ib-rw-back:hover{background:var(--ib-hover)}
.ib-rw-topbar-divider{width:1px;height:22px;background:var(--ib-hair);flex:none}
.ib-rw-title{margin:0;font:600 18px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif);flex:1;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-rw-topbar-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex:none}

/* ── 全局章节进度条（B5） ───────────────────────────────────────── */
.ib-rw-overview{flex:none;display:flex;flex-direction:column;gap:7px;padding:9px 14px;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px}
.ib-rw-overview-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
.ib-rw-overview-head>b{font-weight:600}
.ib-rw-overview-count{color:var(--ib-soft);font-size:12.5px}
.ib-rw-overview-chip{padding:1px 9px;border-radius:999px;font-size:12px;font-weight:500;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft);white-space:nowrap}
.ib-rw-overview-chip[data-tone=run]{background:var(--rw-teal-soft);color:var(--rw-teal-ink)}
.ib-rw-overview-chip[data-tone=warn]{background:var(--rw-warn-soft);color:var(--rw-warn)}
.ib-rw-overview-chip[data-tone=danger]{background:var(--rw-danger-soft);color:var(--rw-danger)}
.ib-rw-overview-stats{margin-left:auto;color:var(--ib-soft);font-size:12.5px}
.ib-rw-overview-bar{height:8px;border-radius:999px;background:var(--ib-row-alt,#f3f6f8);overflow:hidden}
.ib-rw-overview-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--rw-teal-line),var(--rw-teal));transition:width .35s}
.ib-rw-overview-stages{display:flex;gap:6px;flex-wrap:wrap}
.ib-rw-overview-stage{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;border-radius:6px;font-size:11.5px;color:var(--ib-soft);background:var(--ib-row-alt,#f3f6f8)}
.ib-rw-overview-stage[data-empty=true]{opacity:.55}
.ib-rw-overview-stage b{font-weight:600;color:var(--ib-text)}

/* ── 按钮 / 徽标 ────────────────────────────────────────────────── */
.ib-rw-btn{height:36px;padding:0 14px;border:1px solid var(--ib-hair);border-radius:9px;background:var(--ib-bg);color:var(--ib-text);font-size:14px;font-weight:500;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;flex:none}
.ib-rw-btn:hover:enabled{border-color:var(--rw-teal-line);background:var(--ib-hover)}
.ib-rw-btn[data-primary=true]{background:var(--ib-fill,var(--rw-teal));border-color:transparent;color:var(--ib-fill-ink,#fff)}
.ib-rw-btn[data-primary=true]:hover:enabled{background:var(--ib-fill-hover,var(--rw-teal-ink));color:var(--ib-fill-ink,#fff)}
.ib-rw-btn:disabled{opacity:.5;cursor:not-allowed}
.ib-rw-btn[data-small=true]{height:30px;padding:0 10px;font-size:13px}
.ib-rw-icon-btn{width:32px;height:32px;flex:none;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg);color:var(--ib-soft);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.ib-rw-icon-btn:hover{color:var(--rw-teal-ink);border-color:var(--rw-teal-line)}
.ib-rw-mini-btn{border:1px solid var(--ib-hair);background:var(--ib-bg);border-radius:7px;font-size:12px;padding:3px 9px;color:var(--ib-soft);cursor:pointer;flex:none}
.ib-rw-mini-btn:hover{color:var(--rw-teal-ink);border-color:var(--rw-teal-line)}
.ib-rw-link-btn{border:0;background:none;color:var(--rw-teal-ink);font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:3px;padding:2px 0;flex:none}
.ib-rw-link-btn:hover:enabled{color:var(--rw-teal);text-decoration:underline}
.ib-rw-link-btn:disabled{color:var(--rw-muted);cursor:not-allowed}
.ib-rw-chip{display:inline-flex;align-items:center;padding:2px 10px;border-radius:999px;font-size:12.5px;font-weight:500;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft);white-space:nowrap;flex:none}
.ib-rw-chip[data-tone=ok]{background:var(--rw-ok-soft);color:var(--rw-ok)}
.ib-rw-chip[data-tone=warn]{background:var(--rw-warn-soft);color:var(--rw-warn)}
.ib-rw-chip[data-tone=run]{background:var(--rw-teal-soft);color:var(--rw-teal-ink)}
.ib-rw-chip[data-tone=danger]{background:var(--rw-danger-soft);color:var(--rw-danger)}
.ib-rw-chip[data-tone=muted]{background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft)}

/* ── 三栏网格 ───────────────────────────────────────────────────── */
.ib-rw-grid{flex:1;min-height:0;display:grid;grid-template-columns:280px minmax(0,1fr) 340px;gap:12px}
.ib-rw-pane{min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px;overflow:hidden}
.ib-rw-paneswitch{display:none}
.ib-rw-empty{padding:24px 14px;text-align:center;color:var(--ib-soft);font-size:13px;line-height:1.7}
.ib-rw-loading{padding:48px 16px;text-align:center;color:var(--ib-soft);font-size:14px}
.ib-rw-error{flex:none;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:10px;background:var(--rw-danger-soft);color:var(--rw-danger);font-size:13px}
.ib-rw-error span{flex:1;min-width:0;word-break:break-word}
.ib-rw-hint{font-size:13px;color:var(--ib-soft);line-height:1.6;margin:0 0 12px}

/* ── 左：大纲 ───────────────────────────────────────────────────── */
.ib-rw-pane-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 14px 10px}
.ib-rw-pane-title{display:flex;align-items:center;gap:7px;font-size:15px;color:var(--ib-text)}
.ib-rw-pane-title b{font-weight:600}
.ib-rw-pane-sub{color:var(--ib-soft);font-size:13px;font-weight:400}
.ib-rw-outline-scroll{flex:1;min-height:0;overflow:auto;padding:4px 10px 10px}
.ib-rw-chapter{border-radius:9px;margin-bottom:2px}
.ib-rw-chapter[data-selected=true]{background:var(--rw-teal-soft)}
.ib-rw-chapter-row{display:flex;align-items:center;gap:2px}
.ib-rw-caret{width:22px;height:32px;flex:none;border:0;background:none;color:var(--ib-soft);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:transform .15s;padding:0}
.ib-rw-caret[data-open=true]{transform:rotate(90deg)}
.ib-rw-caret[data-empty=true]{visibility:hidden}
.ib-rw-chapter-btn{flex:1;min-width:0;display:flex;align-items:center;gap:7px;border:0;background:none;padding:8px 8px 8px 0;cursor:pointer;text-align:left;color:var(--ib-text);font-size:14px}
.ib-rw-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--rw-muted)}
.ib-rw-dot[data-tone=ok]{background:var(--rw-ok)}
.ib-rw-dot[data-tone=warn]{background:var(--rw-warn)}
.ib-rw-dot[data-tone=run]{background:var(--rw-teal)}
.ib-rw-dot[data-tone=danger]{background:var(--rw-danger)}
.ib-rw-chapter-num{font-size:13px;font-weight:600;color:var(--ib-soft);font-variant-numeric:tabular-nums;flex:none}
.ib-rw-chapter[data-selected=true] .ib-rw-chapter-num{color:var(--rw-teal-ink)}
.ib-rw-chapter-title{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-rw-chapter-status{font-size:12px;color:var(--ib-soft);flex:none}
.ib-rw-chapter-status[data-tone=ok]{color:var(--rw-ok)}
.ib-rw-chapter-status[data-tone=warn]{color:var(--rw-warn)}
.ib-rw-chapter-status[data-tone=run]{color:var(--rw-teal-ink)}
.ib-rw-chapter-status[data-tone=danger]{color:var(--rw-danger)}
.ib-rw-chapter-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:0 8px 7px 38px;font-size:11.5px;color:var(--rw-muted)}
.ib-rw-chapter-flag{padding:0 6px;border-radius:5px;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft)}
.ib-rw-chapter-flag[data-tone=warn]{background:var(--rw-warn-soft);color:var(--rw-warn)}
.ib-rw-chapter-meta .ib-icon-btn{width:22px;height:22px}
.ib-rw-children{padding:2px 0 6px 30px;display:flex;flex-direction:column;gap:1px}
.ib-rw-child{display:flex;align-items:center;gap:8px;border:0;background:none;padding:5px 8px;border-radius:7px;cursor:pointer;color:var(--ib-soft);font-size:13px;text-align:left}
.ib-rw-child:hover{background:var(--ib-hover);color:var(--ib-text)}
.ib-rw-child-dot{width:5px;height:5px;border-radius:50%;background:var(--rw-teal);flex:none}
.ib-rw-outline-foot{flex:none;padding:12px 14px;border-top:1px solid var(--ib-hair)}
.ib-rw-progress-label{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ib-text);margin-bottom:8px}
.ib-rw-progress{height:6px;border-radius:999px;background:var(--ib-row-alt,#f3f6f8);overflow:hidden}
.ib-rw-progress-fill{height:100%;background:var(--rw-teal);border-radius:999px;transition:width .3s}

/* ── 中：纸张预览 ───────────────────────────────────────────────── */
.ib-rw-paper-pane{background:var(--rw-bg)}
.ib-paper{flex:1;min-height:0;display:flex;flex-direction:column}
.ib-paper-toolbar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:var(--ib-panel);border-bottom:1px solid var(--ib-hair)}
.ib-paper-toolbar-title{display:flex;align-items:center;gap:7px;font-size:14px;font-weight:600;color:var(--ib-text)}
.ib-paper-toolbar-icon{color:var(--ib-soft)}
.ib-paper-toolbar-actions{display:flex;align-items:center;gap:8px}
/* 宿主/评审根的全局 select 规则（18px、7px 10px）优先级高于单类名，会把 32px 高控件的文字上下裁切；
   用更高特异性锁定字号/内边距/行高，保证 75%–150% 完整可见。 */
.ib-review-root .ib-paper-toolbar select.ib-paper-zoom{flex:none;width:78px;height:32px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg);font-size:13px;line-height:30px;padding:0 8px;color:var(--ib-text);cursor:pointer;text-align:center;text-align-last:center}
.ib-paper-icon-btn{width:32px;height:32px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-bg);color:var(--ib-soft);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:15px}
.ib-paper-icon-btn:hover{color:var(--rw-teal-ink);border-color:var(--rw-teal-line)}
.ib-paper-scroll{flex:1;min-height:0;overflow:auto;padding:24px 16px 40px;display:flex;flex-direction:column;align-items:center;scrollbar-gutter:stable}
.ib-paper-stack{display:flex;flex-direction:column;align-items:center;gap:24px;transform-origin:top center}
.ib-paper-sheet{width:794px;min-height:1123px;background:var(--rw-paper);box-shadow:0 1px 3px rgba(15,23,42,.12),0 8px 28px rgba(15,23,42,.10);border-radius:2px;padding:56px 76px 48px;display:flex;flex-direction:column;color:var(--rw-paper-ink);position:relative}
.ib-paper-runhead{flex:none;display:flex;justify-content:space-between;gap:12px;font-size:12px;color:var(--rw-paper-soft);border-bottom:1px solid var(--rw-paper-line);padding-bottom:8px;margin-bottom:22px;font-family:var(--ib-serif,Georgia,serif)}
.ib-paper-runhead span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-paper-content{flex:1;min-height:0;font-size:14.5px;line-height:1.95;font-family:var(--ib-serif,Georgia,'Songti SC','SimSun',serif)}
.ib-paper-pagenum{flex:none;text-align:center;font-size:12px;color:var(--rw-paper-soft);border-top:1px solid var(--rw-paper-line);padding-top:8px;margin-top:18px}
.ib-paper-block{display:flow-root}
.ib-paper-chapter{display:flex;align-items:baseline;gap:12px;margin:0 0 6px;font-size:1.79em;font-weight:700;color:var(--rw-teal-ink);font-family:var(--ib-serif,Georgia,'Microsoft YaHei',serif)}
.ib-paper-chapter-num{font-size:1.79em;font-weight:700;color:var(--rw-teal-ink);font-variant-numeric:tabular-nums}
.ib-paper-subtitle{margin:0 0 18px;font-size:1.17em;font-weight:700;color:var(--rw-paper-ink)}
.ib-paper-heading{display:flex;align-items:baseline;gap:9px;margin:20px 0 10px;font-size:1.14em;font-weight:700;color:var(--rw-teal-ink)}
.ib-paper-heading[data-level="3"]{font-size:1.03em}
.ib-paper-heading[data-level="4"]{font-size:1em;color:var(--rw-paper-ink)}
.ib-paper-heading-num{color:var(--rw-teal-ink);font-variant-numeric:tabular-nums;flex:none}
.ib-paper-para{margin:0 0 12px;text-align:justify;text-justify:inter-ideograph;color:var(--rw-paper-ink);overflow-wrap:anywhere}
.ib-paper-list{margin:0 0 12px;padding-left:24px;color:var(--rw-paper-ink)}
.ib-paper-list li{margin:4px 0;text-align:justify}
.ib-paper-quote{margin:0 0 12px;padding:8px 14px;border-left:3px solid var(--rw-teal);background:var(--rw-teal-soft);color:var(--rw-paper-ink);font-style:italic}
.ib-paper-table-wrap{margin:12px 0 16px;overflow-x:auto}
.ib-paper-table{width:100%;border-collapse:collapse;font-size:.88em;line-height:1.5;color:var(--rw-paper-ink)}
.ib-paper-table th{background:var(--rw-paper-alt);font-weight:600;text-align:left;padding:7px 9px;border-top:2px solid var(--rw-paper-ink);border-bottom:1px solid var(--rw-paper-line)}
.ib-paper-table td{padding:6px 9px;border-bottom:1px solid var(--rw-paper-line);vertical-align:top}
.ib-paper-table tbody tr:last-child td{border-bottom:2px solid var(--rw-paper-ink)}
.ib-paper-figslot{margin:14px 0 18px;padding:12px 14px;border:1.5px dashed var(--rw-teal-line);border-radius:8px;background:var(--rw-teal-soft);color:var(--rw-paper-ink);font-size:.88em;line-height:1.55;font-family:var(--ib-font,-apple-system,'Microsoft YaHei',sans-serif)}
.ib-paper-figslot[data-kind=original_schematic]{border-color:rgba(99,102,241,.42);background:rgba(99,102,241,.07)}
.ib-paper-figslot-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
.ib-paper-figslot-badge{padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;background:var(--rw-teal);color:#fff;flex:none}
.ib-paper-figslot[data-kind=original_schematic] .ib-paper-figslot-badge{background:#4f46e5}
.ib-paper-figslot-id{font-size:11.5px;color:var(--rw-paper-soft);font-family:ui-monospace,'Cascadia Code',Consolas,monospace}
.ib-paper-figslot-title{font-weight:600;color:var(--rw-paper-ink)}
.ib-paper-figslot-meta,.ib-paper-figslot-note{font-size:12px;color:var(--rw-paper-soft);margin-top:4px}
.ib-paper-figslot-list{margin:6px 0;padding-left:18px}
.ib-paper-figslot-caption{margin-top:6px;padding-top:6px;border-top:1px dashed var(--rw-paper-line);font-size:12.5px;color:var(--rw-paper-ink);font-style:italic}
.ib-paper-cite-anchor{font-size:.8em;color:var(--rw-teal-ink);background:var(--rw-teal-soft);padding:0 3px;border-radius:3px;font-family:ui-monospace,'Cascadia Code',Consolas,monospace}
.ib-paper-pre{margin:0 0 12px;padding:12px;background:var(--rw-paper-alt);border-radius:6px;font-size:.9em;overflow:auto;font-family:ui-monospace,'Cascadia Code',Consolas,monospace;color:var(--rw-paper-ink)}
.ib-paper-code{font-family:ui-monospace,'Cascadia Code',Consolas,monospace;font-size:.9em;background:var(--rw-paper-alt);padding:1px 4px;border-radius:4px}
.ib-paper-hr{border:0;border-top:1px solid var(--rw-paper-line);margin:18px 0}
.ib-paper-link{color:var(--rw-teal-ink);text-decoration:underline}
.ib-paper-cite{display:inline;border:0;background:none;padding:0 1px;margin:0 1px;font:inherit;font-size:.85em;font-weight:600;color:var(--rw-teal);cursor:pointer;line-height:1;border-radius:3px;transition:background .15s,color .15s}
.ib-paper-cite:hover{color:var(--rw-teal-ink);background:var(--rw-teal-soft)}
.ib-paper-cite[data-active=true]{background:var(--ib-fill,var(--rw-teal));color:var(--ib-fill-ink,#fff);padding:0 3px}
.ib-paper-empty{color:var(--rw-paper-soft);font-size:.97em;text-align:center;padding:40px 0;font-family:var(--ib-font,-apple-system,'Microsoft YaHei',sans-serif)}
.ib-paper-footer{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 16px;background:var(--ib-panel);border-top:1px solid var(--ib-hair);font-size:13px;color:var(--ib-soft)}
.ib-paper-pager{display:flex;align-items:center;gap:10px}
.ib-paper-page-btn{width:26px;height:26px;border:1px solid var(--ib-hair);border-radius:7px;background:var(--ib-bg);color:var(--ib-soft);cursor:pointer;font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center}
.ib-paper-page-btn:hover:enabled{color:var(--rw-teal-ink);border-color:var(--rw-teal-line)}
.ib-paper-page-btn:disabled{opacity:.4;cursor:not-allowed}
.ib-paper-saved{display:flex;align-items:center;gap:6px}
.ib-paper-measure{position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;flex:none}
/* 顶部留出宿主窗口菜单命中区（body 级 fixed，y0-40），否则全屏工具栏左侧按钮被其拦截 */
.ib-paper[data-fullscreen=css]{position:fixed;inset:0;z-index:9300;background:var(--rw-bg);padding-top:40px}
.ib-paper[data-fullscreen=css] .ib-paper-scroll{padding:32px 24px 48px}

/* ── 右：章节关联 ───────────────────────────────────────────────── */
.ib-rw-links-head{flex:none;padding:14px 16px 10px;border-bottom:1px solid var(--ib-hair)}
.ib-rw-links-head b{font-size:15px;font-weight:600;display:block;color:var(--ib-text)}
.ib-rw-links-sub{font-size:13px;color:var(--ib-soft)}
.ib-rw-links-scroll{flex:1;min-height:0;overflow:auto;padding:14px 16px 18px}
.ib-rw-links-section{margin-bottom:20px}
.ib-rw-links-title{margin:0 0 10px;font-size:14px;font-weight:600;display:flex;align-items:center;gap:7px;color:var(--ib-text)}
.ib-rw-links-title-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.ib-rw-links-title-row .ib-rw-links-title{margin:0}
.ib-rw-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft);font-size:12px;font-weight:600}
.ib-rw-links-note{font-size:12px;color:var(--ib-soft);flex:none}
.ib-rw-agent{position:relative;border:1px solid var(--ib-hair);border-radius:11px;padding:13px;background:var(--ib-bg);display:flex;flex-wrap:wrap;gap:11px}
.ib-rw-agent-avatar{width:42px;height:42px;flex:none;display:flex;align-items:center;justify-content:center}
.ib-rw-agent-avatar span{width:34px;height:34px;background:linear-gradient(135deg,color-mix(in srgb,var(--rw-teal) 45%,#fff),var(--rw-teal) 55%,var(--rw-teal-ink));clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);box-shadow:0 2px 6px color-mix(in srgb,var(--rw-teal) 40%,transparent)}
.ib-rw-agent-body{flex:1;min-width:0}
.ib-rw-agent-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px}
.ib-rw-agent-head b{font-size:14px;font-weight:600;color:var(--ib-text)}
.ib-rw-agent-summary{margin:0 0 9px;font-size:12.5px;color:var(--ib-soft);line-height:1.5}
.ib-rw-agent-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ib-rw-agent-meta{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--ib-soft)}
.ib-rw-folder-link{flex-basis:100%;display:inline-flex;align-items:center;gap:5px;border:0;background:none;color:var(--rw-teal-ink);font-size:12.5px;cursor:pointer;padding:8px 0 0;margin-top:2px;border-top:1px dashed var(--ib-hair)}
.ib-rw-folder-link:hover{color:var(--rw-teal)}
.ib-rw-sources{display:flex;flex-direction:column;gap:10px}
.ib-rw-source{display:flex;gap:11px;border:1px solid var(--ib-hair);border-radius:11px;padding:11px;background:var(--ib-bg);transition:border-color .2s,box-shadow .2s,background .2s;scroll-margin:12px}
.ib-rw-source[data-highlighted=true]{border-color:var(--rw-teal);background:var(--rw-teal-soft);box-shadow:0 0 0 3px var(--rw-teal-soft);animation:ib-rw-pulse .6s ease}
@keyframes ib-rw-pulse{0%{box-shadow:0 0 0 0 rgba(15,148,136,.35)}100%{box-shadow:0 0 0 3px var(--rw-teal-soft)}}
.ib-rw-cover{width:52px;height:68px;flex:none;border-radius:5px;position:relative;overflow:hidden;background:linear-gradient(160deg,hsl(var(--cover-hue) 45% 32%),hsl(var(--cover-hue) 55% 22%));display:flex;align-items:flex-start;padding:7px 6px;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.ib-rw-cover-wave{position:absolute;left:0;right:0;bottom:0;height:45%;background:linear-gradient(180deg,transparent,hsl(var(--cover-hue) 60% 45% / .55));clip-path:polygon(0 40%,30% 20%,60% 45%,100% 25%,100% 100%,0 100%)}
.ib-rw-cover-label{position:relative;display:flex;flex-direction:column;gap:1px;font-size:6.5px;font-weight:700;letter-spacing:.3px;color:rgba(255,255,255,.92);line-height:1.25;font-family:Georgia,serif}
.ib-rw-source-body{flex:1;min-width:0}
.ib-rw-source-head{display:flex;align-items:flex-start;gap:6px}
.ib-rw-source-num{font-size:12.5px;font-weight:700;color:var(--ib-text);flex:none}
.ib-rw-source-title{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:1.35;color:var(--ib-text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ib-rw-source-ext{flex:none;border:0;background:none;color:var(--rw-teal-ink);cursor:pointer;padding:0;display:inline-flex}
.ib-rw-source-ext:hover{color:var(--rw-teal)}
.ib-rw-source-zh{font-size:12.5px;font-weight:600;line-height:1.4;color:var(--rw-teal-ink);margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ib-rw-source-meta{font-size:12px;color:var(--ib-soft);margin:4px 0 8px}
.ib-rw-source-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-rw-read-badge{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;padding:2px 8px;border-radius:999px;background:var(--ib-row-alt,#f3f6f8);color:var(--ib-soft)}
.ib-rw-read-badge[data-ready=true]{background:var(--rw-ok-soft);color:var(--rw-ok)}
.ib-rw-waiting{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border:1px solid var(--rw-amber-line);border-radius:11px;background:var(--rw-amber-bg)}
.ib-rw-waiting-label{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:600;color:var(--rw-warn)}
.ib-rw-waiting .ib-rw-btn[data-primary=true]{background:var(--ib-bg);color:var(--rw-teal-ink);border:1px solid var(--rw-teal)}
.ib-rw-waiting .ib-rw-btn[data-primary=true]:hover:enabled{background:var(--rw-teal-soft);color:var(--rw-teal-ink)}

/* ── 弹层 ───────────────────────────────────────────────────────── */
dialog.ib-rw-modal{padding:0;border:0;background:transparent;color:inherit;overflow:visible;max-width:96vw;max-height:90vh}
dialog.ib-rw-modal>.ib-rw-dialog{box-sizing:border-box}
:is(.ib-rw-modal,.ib-direction-history,.ib-revise-dialog)::backdrop{background:rgba(15,23,42,.38)}
html[data-windows-titlebar] :is(.ib-rw-modal,.ib-direction-history,.ib-revise-dialog)::backdrop{top:var(--dsh-windows-titlebar-height,40px)}
.ib-rw-dialog{width:min(520px,94vw);max-height:86vh;overflow:auto;background:var(--ib-bg);border:1px solid var(--ib-line);border-radius:14px;padding:18px 20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.25)}
.ib-rw-dialog-wide{width:min(860px,96vw)}
.ib-rw-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-rw-dialog-head h3{margin:0;font:600 18px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif)}
.ib-rw-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.ib-rw-format-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ib-rw-check{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border:1px solid var(--ib-hair);border-radius:9px;cursor:pointer;font-size:13.5px;background:var(--ib-bg);color:var(--ib-text)}
.ib-rw-check[data-on=true]{border-color:var(--rw-teal-line);background:var(--rw-teal-soft);color:var(--rw-teal-ink);font-weight:600}
.ib-rw-check input{width:16px;height:16px;accent-color:var(--rw-teal);flex:none}
.ib-rw-export-results{display:flex;flex-direction:column;gap:6px}
.ib-rw-export-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border:1px solid var(--ib-hair);border-radius:8px;font-size:13px}
.ib-rw-dropzone{padding:14px;border:1.5px dashed var(--rw-teal-line);border-radius:10px;text-align:center;font-size:12.5px;color:var(--rw-muted);cursor:pointer;background:var(--rw-teal-soft)}
.ib-rw-dropzone[data-active=true]{border-color:var(--rw-teal);background:var(--rw-teal-line);color:var(--rw-teal-ink)}
.ib-rw-architecture{overflow:auto;font-size:14px}
.ib-rw-papers{overflow:auto}

/* ── 自绘滚动条（青绿 palette） ─────────────────────────────────── */
.ib-rw-outline-scroll,.ib-rw-links-scroll,.ib-paper-scroll,.ib-rw-dialog,.ib-rw-architecture,.ib-rw-papers{scrollbar-width:thin;scrollbar-color:var(--rw-teal-line) transparent}
.ib-rw-outline-scroll::-webkit-scrollbar,.ib-rw-links-scroll::-webkit-scrollbar,.ib-paper-scroll::-webkit-scrollbar,.ib-rw-dialog::-webkit-scrollbar,.ib-rw-architecture::-webkit-scrollbar,.ib-rw-papers::-webkit-scrollbar{width:10px;height:10px}
.ib-rw-outline-scroll::-webkit-scrollbar-track,.ib-rw-links-scroll::-webkit-scrollbar-track,.ib-paper-scroll::-webkit-scrollbar-track,.ib-rw-dialog::-webkit-scrollbar-track{background:transparent}
.ib-rw-outline-scroll::-webkit-scrollbar-thumb,.ib-rw-links-scroll::-webkit-scrollbar-thumb,.ib-paper-scroll::-webkit-scrollbar-thumb,.ib-rw-dialog::-webkit-scrollbar-thumb,.ib-rw-architecture::-webkit-scrollbar-thumb,.ib-rw-papers::-webkit-scrollbar-thumb{background:var(--rw-teal-line);border-radius:999px;border:2px solid transparent;background-clip:content-box}
.ib-rw-outline-scroll::-webkit-scrollbar-thumb:hover,.ib-rw-links-scroll::-webkit-scrollbar-thumb:hover,.ib-paper-scroll::-webkit-scrollbar-thumb:hover{background:var(--rw-teal);background-clip:content-box}

/* ── 响应式：容器查询（聊天打开时面板约 530px） ─────────────────── */
@container ib-literature (max-width:1200px){
	.ib-rw-grid{grid-template-columns:240px minmax(0,1fr) 300px}
}
@container ib-literature (max-width:980px){
	.ib-rw-paneswitch{display:flex;gap:4px;flex:none;padding:4px;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:10px}
	.ib-rw-paneswitch-btn{flex:1;border:0;background:none;padding:7px;border-radius:7px;font-size:13px;color:var(--ib-soft);cursor:pointer}
	.ib-rw-paneswitch-btn[data-active=true]{background:var(--rw-teal-soft);color:var(--rw-teal-ink);font-weight:600}
	.ib-rw-grid{grid-template-columns:minmax(0,1fr)}
	.ib-rw-grid .ib-rw-pane{display:none}
	.ib-rw-grid[data-pane=outline] .ib-rw-outline{display:flex}
	.ib-rw-grid[data-pane=paper] .ib-rw-paper-pane{display:flex}
	.ib-rw-grid[data-pane=links] .ib-rw-links{display:flex}
	.ib-rw-topbar-divider{display:none}
	.ib-rw-title{font-size:16px}
	.ib-rw-format-grid{grid-template-columns:1fr}
}

/* ── 第一阶段「综述申请书」工作台（ib-rp-） ─────────────────────── */
.ib-rp-progress{flex:none;font-size:13px;color:var(--ib-soft);padding:4px 10px;background:var(--ib-hover);border-radius:999px}
.ib-rp-busy,.ib-rp-done{flex:none;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:10px;font-size:13px;line-height:1.5}
.ib-rp-busy{background:var(--rw-teal-soft);color:var(--rw-teal-ink);border:1px solid var(--rw-teal-line)}
.ib-rp-done{background:var(--rw-ok-soft);color:var(--rw-ok);border:1px solid rgba(22,163,74,.28)}
.ib-rp-proposal-entry{display:flex;align-items:center;gap:8px;width:100%;border:1px solid var(--ib-line);background:var(--ib-panel);color:var(--ib-text);padding:10px 12px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;margin-bottom:8px;text-align:left}
.ib-rp-proposal-entry:hover{background:var(--ib-hover)}
.ib-rp-proposal-entry[data-selected=true]{background:var(--rw-teal-soft);border-color:var(--rw-teal-line);color:var(--rw-teal-ink)}
.ib-rp-proposal-entry .ib-rw-chip{margin-left:auto}
.ib-rp-direction{display:flex;align-items:center;gap:9px;width:100%;border:0;background:none;padding:9px 10px;border-radius:9px;cursor:pointer;text-align:left;color:var(--ib-text)}
.ib-rp-direction:hover{background:var(--ib-hover)}
.ib-rp-direction[data-selected=true]{background:var(--rw-teal-soft)}
.ib-rp-direction-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ib-rp-direction-title{font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-rp-direction-meta{font-size:12px;color:var(--ib-soft)}
.ib-rp-direction-count{flex:none;font-size:12px;color:var(--rw-teal-ink);background:var(--rw-teal-soft);padding:2px 7px;border-radius:999px}
.ib-rp-outline-head{display:flex;align-items:center;gap:7px;margin:14px 4px 6px;font-size:14px;color:var(--ib-text)}
.ib-rp-outline-head b{font-weight:600}
.ib-rp-outline-list{display:flex;flex-direction:column;gap:2px}
.ib-rp-outline-item{padding:6px 10px;font-size:13px;color:var(--ib-soft);border-left:2px solid var(--ib-hair);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-rp-preview{background:var(--rw-paper)}
.ib-rp-preview-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 18px;border-bottom:1px solid var(--rw-paper-line);color:var(--rw-paper-ink)}
.ib-rp-preview-head b{font:600 15px/1.3 var(--ib-serif,Georgia,'Microsoft YaHei',serif)}
.ib-rp-preview-scroll{flex:1;min-height:0;overflow:auto;padding:20px 26px 32px;background:var(--rw-paper);color:var(--rw-paper-ink);scrollbar-width:thin;scrollbar-color:var(--rw-teal-line) transparent}
.ib-rp-preview-scroll::-webkit-scrollbar{width:10px}
.ib-rp-preview-scroll::-webkit-scrollbar-thumb{background:var(--rw-teal-line);border-radius:999px;border:2px solid transparent;background-clip:content-box}
.ib-rp-preview-scroll .ib-rw-empty{color:var(--rw-paper-soft)}
.ib-rp-papers{min-height:0}
.ib-rp-papers .ib-review-papers{height:auto}
.ib-rp-edit{max-width:760px}
.ib-rp-edit-scroll{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:4px 2px 8px}
.ib-rp-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.ib-rp-field-grow{flex:1}
.ib-rp-field-row{display:flex;gap:12px;flex-wrap:wrap}
.ib-rp-field-row .ib-rp-field{flex:1;min-width:150px}
.ib-rp-field-label{font-size:13px;font-weight:600;color:var(--ib-text)}
.ib-review-wb-root .ib-rp-input,.ib-review-wb-root .ib-rp-select,.ib-review-wb-root .ib-rp-textarea{font-family:inherit;font-size:14px;line-height:1.5;color:var(--ib-text);background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:8px;padding:7px 10px;width:100%}
.ib-review-wb-root .ib-rp-textarea{resize:vertical;min-height:64px}
.ib-review-wb-root .ib-rp-select{width:auto;min-width:110px}
.ib-rp-authors{display:flex;flex-direction:column;gap:8px}
.ib-rp-authors-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-rp-author-row{display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) auto;gap:6px;align-items:center}
.ib-rp-author-row .ib-rw-icon-btn{flex:none}
.ib-rp-supplement{flex:none;display:flex;flex-direction:column;gap:8px;margin:0 14px;padding:12px 16px;border-radius:10px;font-size:13px;line-height:1.6;background:var(--rw-warn-soft,#fef9ec);border:1px solid rgba(217,119,6,.3);color:var(--ib-text)}
.ib-rp-supplement-head{display:flex;align-items:center;gap:8px;font-size:14px}
.ib-rp-supplement-list{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px}
.ib-rp-supplement .ib-rw-dialog-actions{justify-content:flex-start;padding:0;border:0}
.ib-rp-validate{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto}
.ib-rp-validate-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ib-rp-validate-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
.ib-rp-validate-item{display:flex;align-items:flex-start;gap:8px;font-size:13px;line-height:1.6}
.ib-rp-validate-item .ib-rw-chip{flex:none}
.ib-rp-attach{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px dashed var(--ib-line);border-radius:10px}
.ib-rp-attach .ib-rw-dialog-actions{justify-content:flex-start;padding:0;border:0}
.ib-rp-template{display:flex;flex-direction:column;gap:10px;padding:10px 12px;border:1px solid var(--ib-line);border-radius:10px}
.ib-rp-template-fields{display:flex;flex-direction:column;gap:10px}
.ib-rw-reject-box{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2,rgba(127,127,127,.06))}
.ib-rw-reject-input{width:100%;min-height:66px;resize:vertical;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface,#fff);color:inherit;font:inherit;font-size:12.5px}
.ib-rw-reject-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-rw-reject-hint{margin-right:auto;font-size:11.5px;opacity:.72}
.ib-rw-rev-list{display:flex;flex-direction:column;gap:6px}
.ib-rw-rev-item{padding:8px 10px;border:1px solid var(--border);border-radius:8px;display:flex;flex-direction:column;gap:4px}
.ib-rw-rev-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-rw-rev-ver{font-weight:700;font-size:12px}
.ib-rw-rev-time{margin-left:auto;font-size:11px;opacity:.68}
.ib-rw-rev-msg{font-size:12px;opacity:.88;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-rw-rej-log{margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);display:flex;flex-direction:column;gap:4px}
.ib-rw-rej-log-title{font-size:11.5px;font-weight:600;opacity:.78}
.ib-rw-rej-entry{display:flex;align-items:baseline;gap:8px;font-size:12px}
.ib-rw-rej-text{flex:1;min-width:0;opacity:.86}
.ib-rw-int-card{padding:12px 14px;border:1px solid var(--border);border-radius:10px;display:flex;flex-direction:column;gap:8px;background:var(--surface-2,rgba(127,127,127,.05))}
.ib-rw-int-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.ib-rw-int-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ib-rw-int-meta{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;opacity:.78}
.ib-rw-int-fm{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-rw-int-report{padding:10px 12px;border:1px solid var(--border);border-radius:10px;display:flex;flex-direction:column;gap:8px}
.ib-rw-int-report-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ib-rw-int-groups{display:flex;flex-direction:column;gap:8px;max-height:190px;overflow:auto}
.ib-rw-int-group{display:flex;flex-direction:column;gap:4px}
.ib-rw-int-list{margin:0;padding-left:18px;font-size:12px;display:flex;flex-direction:column;gap:3px}
.ib-rw-int-more{opacity:.7;list-style:none}
.ib-rw-int-export{display:flex;flex-direction:column;gap:8px}
.ib-rw-export-row-right{display:flex;align-items:center;gap:6px}
.ib-rw-export-history{font-size:12.5px}
.ib-rw-export-history summary{cursor:pointer;font-weight:600;padding:4px 0}
@container ib-literature (max-width:980px){
	.ib-rp-author-row{grid-template-columns:repeat(2,minmax(0,1fr)) auto}
	.ib-rp-preview-scroll{padding:16px 16px 24px}
}

/* 进度与操作独立滚动，正文从纸张顶部开始。 */
.ib-review-root.ib-review-wb-root{min-height:380px;height:calc(100vh - 344px);margin-top:12px}
.ib-flow-layout{display:grid;grid-template-columns:clamp(156px,12%,192px) minmax(0,1fr) clamp(170px,16%,238px);gap:16px;flex:1;min-height:0;grid-template-rows:minmax(0,1fr)}
.ib-flow-track,.ib-flow-actions,.ib-flow-page,.ib-flow-dialog-body{overflow:auto;scrollbar-width:thin;min-width:0}
.ib-flow-track{--node:26px;--inset:9px;display:flex;flex-direction:column}
.ib-flow-track>.ib-rw-back{align-self:flex-start;min-height:32px;margin:0 0 4px;white-space:nowrap}
.ib-flow-track ol{box-sizing:border-box;list-style:none;padding:6px 0;margin:auto 0;display:flex;flex:0 0 75%;flex-direction:column;min-height:350px}
.ib-flow-track li{position:relative;flex:1;color:var(--ib-muted)}
.ib-flow-track li:last-child{flex:none;min-height:48px}
.ib-flow-track li:not(:last-child)::before{content:"";position:absolute;left:calc(var(--inset) + var(--node)/2 - 1px);top:calc(var(--node) + 11px);bottom:-5px;width:2px;background:var(--ib-hair);pointer-events:none}
.ib-flow-track li[data-phase=done]::before{background:var(--rw-teal)}
.ib-flow-track li button{box-sizing:border-box;display:grid;grid-template-columns:var(--node) minmax(0,1fr);column-gap:10px;align-items:center;width:100%;padding:7px var(--inset);border:0;border-radius:10px;color:inherit;background:transparent;font:inherit;font-size:14px;line-height:var(--node);text-align:left;cursor:pointer;outline-offset:-2px}
.ib-flow-track li button:disabled{cursor:default}
.ib-flow-track li button:enabled:hover{background:var(--ib-hover)}
.ib-flow-track li button[aria-pressed=true]{background:var(--rw-teal-soft);color:var(--rw-teal-ink);font-weight:650}
.ib-flow-dot{box-sizing:border-box;display:grid;place-items:center;width:var(--node);height:var(--node);border:1px solid var(--ib-line);border-radius:50%;font-size:13px;font-weight:600;line-height:1}
.ib-flow-track li[data-phase=done]{color:var(--ib-soft)}
.ib-flow-track li[data-phase=done] .ib-flow-dot{background:var(--rw-teal-soft);border-color:var(--rw-teal-line);color:var(--rw-teal-ink)}
.ib-flow-track li[data-phase=current]{color:var(--rw-teal-ink);font-weight:650}
.ib-flow-track li[data-phase=current] .ib-flow-dot{background:var(--ib-fill,var(--rw-teal));border-color:transparent;color:var(--ib-fill-ink,#fff);box-shadow:0 0 0 3px var(--rw-teal-soft)}
.ib-flow-track li button .ib-flow-status{grid-column:2;font-size:13px;font-weight:400;line-height:1.45;color:var(--ib-soft);overflow-wrap:anywhere}
.ib-flow-actions,.ib-flow-tools,.ib-flow-group{display:flex;flex-direction:column;gap:7px}
.ib-flow-actions,.ib-flow-tools{gap:14px}
.ib-flow-actions{padding:2px}
.ib-flow-tools:empty{display:none}
.ib-stage-directions select{display:none;width:100%;min-width:0;box-sizing:border-box;background:var(--ib-panel);color:var(--ib-text);border:1px solid var(--ib-line);border-radius:6px;height:34px;padding:0 5px}
.ib-stage-directions strong{font-size:14px;padding:4px 8px}
.ib-stage-directions button{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 8px;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:1.45;text-align:left;border:0;border-radius:7px;cursor:pointer}
.ib-stage-directions button span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.ib-stage-directions button:hover{background:var(--ib-hover)}
.ib-stage-directions button[aria-pressed=true]{background:var(--rw-teal-soft);color:var(--rw-teal-ink);font-weight:650}
.ib-stage-directions button small{font-size:12px;opacity:.78}
.ib-flow-page.ib-stage-papers{container:paper-list / inline-size;display:flex;flex-direction:column;min-height:0;overflow:hidden;overflow-wrap:anywhere}
.ib-list-scroll{flex:1;min-height:0;overflow:auto;padding:0 12px 12px;scrollbar-width:thin}
.ib-list-tools{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap;min-width:0}
.ib-list-tools .ib-rw-btn{font-size:13px;height:30px;padding:0 9px;border-radius:6px}
.ib-list-tools>span{margin-left:6px}
.ib-stage-papers>header strong{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-flow-actions .ib-rw-btn.ib-flow-retry{height:auto;white-space:normal;padding:8px;overflow-wrap:anywhere}
dialog.ib-direction-history{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(560px,92vw);max-height:min(70vh,600px);padding:0;border:1px solid var(--ib-line);border-radius:14px;background:var(--ib-panel);color:var(--ib-text);box-shadow:0 16px 56px #10234430;overflow:hidden}
dialog.ib-direction-history[open]{display:flex;flex-direction:column}
.ib-direction-history header{display:flex;align-items:center;gap:12px;padding:14px 16px 14px 20px;border-bottom:1px solid var(--ib-hair)}
.ib-direction-history h3{margin:0;font-size:17px;white-space:nowrap}
.ib-direction-history header span{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ib-muted)}
.ib-direction-history header button{margin-left:auto;padding:0;background:none;color:var(--ib-soft);border:0;border-radius:6px;font-size:21px;cursor:pointer;flex:0 0 28px;height:28px}
.ib-direction-history header button:hover{background:var(--ib-hover)}
.ib-history-rounds{overflow:auto;overscroll-behavior:contain;padding:0 20px;scrollbar-width:thin;overflow-wrap:anywhere}
.ib-direction-history article{padding:16px 0}
.ib-direction-history article+article{border-top:1px solid var(--ib-hair)}
.ib-direction-history article>div{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;color:var(--ib-muted);font-size:12px}
.ib-direction-history article strong{font-size:14px;color:var(--ib-text)}
.ib-direction-history article b{margin-left:auto;padding:3px 9px;border-radius:6px;background:var(--rw-teal-soft);color:var(--rw-teal-ink)}
.ib-direction-history article b[data-status=成功]{color:#127754;background:#e7f6ef}
.ib-direction-history article b[data-status=失败]{color:#b63628;background:#fff0ef}
.ib-direction-history code{display:block;background:var(--ib-hover);padding:10px 12px;border-radius:7px;white-space:pre-wrap;font-size:13px;line-height:1.6;user-select:text}
.ib-direction-history p{margin:9px 0;font-size:13px}
.ib-direction-history small{display:block;margin-top:8px;font-size:12px;color:var(--ib-muted)}
@container paper-list (max-width:850px){
	.ib-stage-papers>header{flex-direction:column;align-items:stretch!important}
	.ib-stage-papers>header strong{flex:auto}
	.ib-list-tools{justify-content:flex-start;gap:4px}
	.ib-list-tools .ib-rw-btn{font-size:12px;padding:0 6px;height:27px}
	.ib-list-tools>span{margin-left:auto}
}
.ib-stage-papers>header{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:19px;padding:12px 14px;flex:none;border-bottom:1px solid var(--ib-hair)}
.ib-stage-papers>header span{white-space:nowrap;font-size:13px;color:var(--ib-muted)}
.ib-stage-papers .ib-st-paper{margin-top:9px;min-width:0}
.ib-stage-papers .ib-st-paper .ib-st-title{font:600 20px/1.45 Georgia,"Times New Roman",serif;overflow-wrap:anywhere}
.ib-stage-papers .ib-st-reasons{margin-bottom:0}
.ib-stage-papers .ib-st-paper>.ib-paper-cover{overflow:hidden}
.ib-stage-papers .ib-st-paper>.ib-paper-cover small{font-size:10px;letter-spacing:1px}
.ib-stage-papers .ib-st-title:hover{color:var(--rw-teal-ink)}
.ib-stage-papers .ib-st-formula code{white-space:pre-wrap;overflow-wrap:anywhere}
@container paper-list (max-width:820px){
	.ib-stage-papers .ib-st-paper{gap:10px;padding:10px;display:grid;grid-template-columns:auto auto minmax(0,1fr)}
	.ib-stage-papers .ib-st-paper>.ib-st-check,.ib-stage-papers .ib-st-paper>.ib-paper-cover{grid-row:1/3}
	.ib-stage-papers .ib-st-paper>.ib-st-paper-side{grid-column:3;flex-direction:row;align-items:center;flex-wrap:wrap}
	.ib-stage-papers .ib-st-paper .ib-st-title{font-size:17px}
	.ib-stage-papers .ib-st-paper .ib-st-metrics{flex-wrap:wrap;max-width:100%}
	.ib-stage-papers .ib-st-metrics .ib-lit-metric-box{width:auto;min-width:64px;height:38px;gap:1px}
	.ib-stage-papers .ib-st-metrics .ib-lit-metric-box b{white-space:nowrap;font-size:12px}
}
@container paper-list (max-width:500px){
	.ib-stage-papers .ib-st-paper{grid-template-columns:auto minmax(0,1fr)}
	.ib-stage-papers .ib-st-paper>.ib-paper-cover,.ib-stage-papers .ib-st-paper .ib-st-metrics{display:none}
	.ib-stage-papers .ib-st-paper>.ib-st-paper-side{grid-column:2}
	.ib-stage-papers .ib-st-paper .ib-st-title{font-size:15px}
	.ib-stage-papers>header{font-size:16px;padding:8px}
}
@container ib-literature (max-width:850px){
	.ib-stage-directions button{font-size:13px;padding:6px 4px}
}
@container ib-literature (max-width:620px){
	.ib-stage-directions button{font-size:12px}
	.ib-list-scroll{padding:0 5px 8px}
}
@media(max-height:1000px){
	.ib-stage-directions button{display:none}
	.ib-stage-directions select{display:block}
	.ib-flow-layout[data-list] .ib-flow-actions,.ib-flow-layout[data-list] .ib-flow-tools,.ib-flow-layout[data-list] .ib-flow-group{gap:4px}
	.ib-flow-layout[data-list] .ib-flow-group:not(:first-child){padding-top:5px}
	.ib-flow-layout[data-list] .ib-flow-actions .ib-rw-btn{height:31px}
}
.ib-flow-group{flex:none}
.ib-flow-group:not(:first-child){padding-top:14px;border-top:1px solid var(--ib-hair)}
.ib-flow-actions .ib-rw-btn,.ib-flow-actions .ib-rw-back{justify-content:center;white-space:normal;line-height:1.25;width:100%;height:34px;padding:0 4px;font-size:13px;border-radius:7px}
.ib-flow-actions .ib-rw-btn:not([data-primary]){background:transparent;border-color:transparent}
.ib-flow-actions .ib-rw-btn:disabled{color:var(--ib-muted);border-color:var(--ib-hair);background:var(--ib-hover);opacity:.78}
.ib-flow-actions .ib-rw-btn:hover:enabled:not([data-primary]),.ib-flow-actions .ib-rw-back:hover{color:var(--rw-teal-ink);background:var(--rw-teal-soft)}
.ib-flow-actions .ib-rw-error{display:block;overflow-wrap:anywhere}
.ib-flow-page.ib-flow-wait{display:grid;place-items:center;text-align:center;color:var(--ib-text);padding:18px}
.ib-flow-wait [role=status]{display:grid;justify-items:center;gap:10px}
.ib-flow-wait strong{font-size:18px;font-weight:600}
.ib-flow-wait p{margin:0;font-size:14px;color:var(--ib-muted)}
.ib-flow-wait span{width:30px;height:30px;margin-bottom:6px;border-radius:50%;border:3px solid var(--rw-teal-soft);border-top-color:var(--rw-teal);animation:ib-review-turn 1s linear infinite}
@keyframes ib-review-turn{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.ib-flow-wait span{animation:none}}
.ib-flow-reader{position:relative;min-width:0;min-height:0}
.ib-flow-page{box-sizing:border-box;height:100%;border:1px solid var(--ib-line);border-radius:10px;background:var(--ib-panel)}
.ib-flow-sheet{max-width:900px;margin:auto;padding:26px clamp(22px,3vw,44px) 50px;line-height:1.8}
.ib-flow-dialog-body summary{cursor:pointer;color:var(--ib-soft);padding:7px 0}
.ib-flow-section{padding:16px 0;border-top:1px solid var(--ib-hair);margin-top:12px}
.ib-flow-copy,.ib-flow-copy *{user-select:text}
.ib-flow-copy{font-size:16px;line-height:1.9;overflow-wrap:anywhere}
.ib-flow-copy :is(h1,h2,h3,h4,h5,h6){line-height:1.55;margin:1.35em 0 .55em;font-weight:650}
.ib-flow-copy h1{margin-top:0;font-size:1.42em}
.ib-flow-copy h2{font-size:1.18em}
.ib-flow-copy :is(h3,h4,h5,h6){font-size:1.04em}
.ib-flow-copy .ib-paper-para{white-space:pre-line;color:inherit}
.ib-flow-copy .ib-paper-list{margin:0;padding-left:1.35em}
.ib-flow-copy .ib-paper-pre{white-space:pre-wrap}
@container ib-literature (max-width:850px){
	.ib-flow-layout{grid-template-columns:116px minmax(0,1fr) 134px;gap:8px}
	.ib-flow-track{--node:26px;--inset:4px}
	.ib-flow-track li button{column-gap:6px;font-size:14px}
	.ib-flow-track li button .ib-flow-status{font-size:11px}
	.ib-flow-sheet{padding:18px 18px 36px}
	.ib-flow-copy{font-size:15px}
}
@container ib-literature (max-width:620px){
	.ib-flow-layout{grid-template-columns:64px minmax(0,1fr) 104px;gap:4px}
	.ib-flow-track>.ib-rw-back{white-space:normal;font-size:12px;padding:4px 0}
	.ib-flow-track ol{min-height:508px}
	.ib-flow-track li button{display:flex;flex-direction:column;font-size:12px;line-height:18px;padding:5px 0}
	.ib-flow-track li:last-child{min-height:70px}
	.ib-flow-track li:not(:last-child)::before{top:53px;left:calc(50% - 1px)}
	.ib-flow-track li[data-phase=current]::before{top:69px}
	.ib-flow-track li button .ib-flow-status{font-size:10px;text-align:center}
	.ib-flow-actions .ib-rw-btn,.ib-flow-actions .ib-rw-back{font-size:12px;padding:0}
	.ib-flow-sheet{padding:15px 12px 32px}
	.ib-flow-copy{font-size:14px}
}
.ib-flow-reader:has(.ib-flow-jumps) .ib-flow-sheet{padding-right:max(38px,min(3vw,44px))}
.ib-flow-jumps{position:absolute;inset:14px 11px 14px 8px;display:flex;justify-content:flex-end;align-items:center;pointer-events:none}
.ib-flow-ticks{position:relative;max-height:100%;overflow:auto;scrollbar-width:none;pointer-events:auto;overscroll-behavior:contain}
.ib-flow-ticks button{display:flex;align-items:center;justify-content:flex-end;width:26px;height:15px;padding:0 3px;border:0;background:transparent;cursor:pointer;outline-offset:-2px}
.ib-flow-ticks button::after{content:"";width:var(--tick);height:2px;border-radius:1px;background:var(--ib-muted);opacity:.36}
.ib-flow-ticks button[aria-current]::after{width:19px;opacity:.85}
.ib-flow-ticks button:is(:hover,:focus-visible)::after{width:20px;background:var(--rw-teal);opacity:1}
.ib-flow-tip{position:absolute;right:32px;top:clamp(64px,calc(var(--y) - 14px),100% - 64px);transform:translateY(-50%);width:min(256px,100% - 36px);box-sizing:border-box;border:1px solid var(--ib-line);border-radius:9px;padding:11px 12px;background:var(--ib-panel);box-shadow:0 5px 16px #0002;overflow-wrap:anywhere}
.ib-flow-tip>*{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;-webkit-line-clamp:2;font-size:14px;line-height:20px}
.ib-flow-tip span{margin-top:4px;-webkit-line-clamp:3;font-size:12px;line-height:19px;color:var(--ib-muted)}
.ib-flow-copy::highlight(ib-review-notes),.ib-flow-copy *::highlight(ib-review-notes){background-color:rgba(255,193,48,.37);text-decoration:underline #d69a20}
.ib-revise-dialog{padding:0;border:0;border-radius:14px;background:var(--ib-bg);color:var(--ib-text);max-width:94vw}
.ib-revise-dialog .ib-rw-dialog{box-sizing:border-box}
.ib-revise-dialog textarea{box-sizing:border-box}
.ib-revise-tools{min-width:0;overflow-wrap:anywhere}
.ib-revise-tools>strong{font-size:14px;margin-top:7px}
.ib-revise-tools>small{color:var(--ib-muted);line-height:1.6}
.ib-revise-note{border:1px solid var(--ib-hair);border-radius:9px;padding:9px;margin-top:4px;font-size:13px;line-height:1.55}
.ib-revise-note>button{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;background:none;color:var(--rw-teal-ink);border:0;text-align:left;font:inherit;font-weight:600;padding:0;cursor:pointer;overflow-wrap:anywhere}
.ib-revise-note>p{margin:6px 0;white-space:pre-wrap}
.ib-revise-note>div{display:flex}
.ib-revise-note .ib-rw-btn{height:26px;width:50%;font-size:12px}
.ib-flow-quote{margin:0;max-height:24vh;overflow:auto;padding:10px 14px;border-left:3px solid var(--rw-teal);background:var(--rw-teal-soft);white-space:pre-wrap;overflow-wrap:anywhere}
.ib-flow-requirements>div{display:grid;grid-template-columns: minmax(130px,23%) minmax(0,1fr);gap:4px 18px;padding:11px 0;border-bottom:1px solid var(--ib-hair)}
@container ib-literature (max-width:700px){.ib-flow-requirements>div{grid-template-columns:1fr}}
.ib-flow-requirements dt{color:var(--ib-muted)}
.ib-flow-requirements dd{margin:0;white-space:pre-wrap}
.ib-flow-form{display:grid;gap:16px}
.ib-flow-restart{width:min(580px,94vw);box-sizing:border-box}
.ib-flow-restart .ib-flow-requirements{margin:0;overflow:auto;overflow-wrap:anywhere}
.ib-flow-restart textarea,.ib-flow-restart select{box-sizing:border-box}
.ib-flow-restart textarea{min-height:100px;resize:vertical}
.ib-flow-restart select{max-width:100%}
.ib-flow-restart .ib-rw-dialog-actions{flex-shrink:0}
.ib-flow-form>div{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr))}
.ib-flow-form label{display:grid;gap:5px;font-weight:500;min-width:0}
.ib-dir-progress{display:grid;gap:8px;margin:0 0 10px;padding:10px;border:1px solid var(--ib-hair);border-radius:10px;background:var(--ib-bg)}
.ib-dir-progress-head{display:grid;gap:6px}
.ib-dir-progress-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-dir-progress-title strong{font-size:13px;color:var(--ib-text)}
.ib-dir-progress-count{font-size:12px;color:var(--ib-muted);white-space:nowrap}
.ib-dir-progress-chips{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.ib-dir-progress-stats{font-size:11.5px;color:var(--ib-muted);margin-left:auto}
.ib-dir-progress-list{display:grid;gap:7px;max-height:38vh;overflow:auto;scrollbar-width:thin}
.ib-dir-progress-row{display:grid;gap:3px;padding:8px 9px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-panel)}
.ib-dir-progress-row[data-stalled=true]{border-color:var(--rw-warn);background:var(--rw-amber-bg)}
.ib-dir-progress-row-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.ib-dir-progress-row-title{font-size:12.5px;line-height:1.4;color:var(--ib-text);overflow-wrap:anywhere}
.ib-dir-progress-label{margin:0;font-size:12px;line-height:1.5;color:var(--ib-text);font-weight:550;overflow-wrap:anywhere}
.ib-dir-progress-activity,.ib-dir-progress-detail,.ib-dir-progress-stalled,.ib-dir-progress-error{margin:0;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}
.ib-dir-progress-activity,.ib-dir-progress-detail{color:var(--ib-soft)}
.ib-dir-progress-stalled{color:var(--rw-warn);font-weight:600}
.ib-dir-progress-error{color:var(--rw-danger)}
.ib-dir-progress-meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;color:var(--ib-muted);line-height:1.4}
.ib-dir-progress-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:3px}
.ib-dir-progress-actions .ib-rw-btn{height:26px;padding:0 9px;font-size:11.5px;border-radius:6px}
.ib-dir-progress-actions .ib-dir-force-retry{color:var(--rw-warn);border-color:var(--rw-warn)}
.ib-dir-progress-actions .ib-dir-retry{color:var(--rw-danger);border-color:var(--rw-danger)}
.ib-dir-progress.ib-dir-progress-modal{margin:0;padding:0;border:0;background:transparent}
.ib-dir-progress-modal .ib-dir-progress-list{max-height:58vh}
.ib-rw-btn.ib-rw-btn-danger{background:var(--rw-danger);border-color:var(--rw-danger);color:#fff}
.ib-rw-btn.ib-rw-btn-danger:hover:enabled{background:var(--rw-danger);filter:brightness(.94);color:#fff}
.ib-flow-actions .ib-rw-btn.ib-rw-btn-danger:not(:disabled),.ib-flow-actions .ib-rw-btn.ib-rw-btn-danger:hover:enabled:not([data-primary]){background:var(--rw-danger);border-color:var(--rw-danger);color:#fff}


.ib-rw-mode-toggle { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-top: 8px; }
.ib-rw-mode-btn { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border-subtle, #d8dee4); background: var(--surface-base, #fff); color: inherit; text-align: left; cursor: pointer; transition: border-color .15s, background .15s; }
.ib-rw-mode-btn[data-active="true"] { border-color: var(--accent, #2563eb); background: color-mix(in srgb, var(--accent, #2563eb) 8%, transparent); }
.ib-rw-mode-btn strong { font-size: 13px; }
.ib-rw-mode-btn span { font-size: 12px; opacity: .78; line-height: 1.45; }
.ib-rw-model-head-actions { display: flex; gap: 6px; }
.ib-rw-model-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-top: 10px; }
.ib-rw-model-card { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border-subtle, #d8dee4); background: var(--surface-subtle, rgba(0,0,0,.02)); }
.ib-rw-model-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ib-rw-model-select { width: 100%; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--border-subtle, #cfd7df); background: var(--surface-base, #fff); color: inherit; font-size: 13px; }
.ib-rw-model-custom { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; }
.ib-rw-model-input { width: 100%; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--border-subtle, #cfd7df); background: var(--surface-base, #fff); color: inherit; font-size: 12px; }
`;