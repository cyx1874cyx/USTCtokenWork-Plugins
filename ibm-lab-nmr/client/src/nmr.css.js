export const nmrCss=`
.ib-overlay .ib-nmr-form.ib-nmr-simulation{width:min(1280px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-sim-settings{width:min(500px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-delete-dialog{width:min(540px,100%)}
.ib-overlay .ib-nmr-delete-options{display:grid;gap:12px;margin:16px 0}
.ib-overlay .ib-nmr-delete-options label{display:flex;align-items:center;gap:10px}
.ib-overlay .ib-nmr-delete-options input[type=checkbox]{width:auto;flex:none}
.ib-overlay .ib-nmr-sim-settings select{width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--ib-line);border-radius:7px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-nmr-sim-settings input[type=checkbox]{width:auto}
.ib-overlay .ib-nmr-sim-structure{width:100%;height:180px;object-fit:contain;background:white;border-radius:8px}
.ib-overlay .ib-nmr-sim-layout{display:grid;grid-template-columns:minmax(270px,340px) minmax(0,1fr);gap:24px}
.ib-overlay .ib-nmr-sim-layout .ib-field{margin:10px 0}
.ib-overlay .ib-nmr-sim-layout input,.ib-overlay .ib-nmr-sim-layout select{max-width:100%;box-sizing:border-box}
.ib-overlay .ib-nmr-sim-result{min-width:0;overflow:auto}
.ib-overlay .ib-nmr-sim-spectrum{width:100%;background:white;border-radius:8px}
.ib-overlay .ib-nmr-sim-exports{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
.ib-overlay .ib-nmr-sim-result table{width:100%;border-collapse:collapse;font-size:13px}
.ib-overlay .ib-nmr-sim-result td,.ib-overlay .ib-nmr-sim-result th{padding:7px;border-bottom:1px solid var(--ib-hair);text-align:left}
@media(max-width:800px){.ib-overlay .ib-nmr-sim-layout{grid-template-columns:1fr}}
.ib-overlay .ib-nmr-panel{min-height:100%;box-sizing:border-box;padding:0 0 24px;position:relative}
.ib-overlay .ib-nmr-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,460px);gap:20px;align-items:start}
.ib-overlay .ib-nmr-workbench[data-has-detail=false]{grid-template-columns:minmax(0,1fr)}
.ib-overlay .ib-nmr-catalog{min-width:0}
.ib-overlay .ib-nmr-list{display:grid;gap:10px;margin-top:6px;container-type:inline-size}
.ib-overlay .ib-nmr-entry{position:relative;display:grid;grid-template-columns:132px minmax(0,1fr);align-items:center;gap:16px;padding:14px;border:1px solid var(--ib-hair,#e5e7eb);border-radius:12px;background:var(--ib-panel,#ffffff);cursor:pointer;transition:border-color .15s ease,box-shadow .15s ease,background .15s ease}
.ib-overlay .ib-nmr-entry:hover{border-color:color-mix(in srgb,var(--ib-accent,#2563eb) 45%,var(--ib-line,#cbd5e1));background:color-mix(in srgb,var(--ib-accent,#2563eb) 4%,var(--ib-panel,#ffffff))}
.ib-overlay .ib-nmr-entry[data-selected=true]{border-color:var(--ib-accent,#2563eb);box-shadow:0 0 0 1px color-mix(in srgb,var(--ib-accent,#2563eb) 35%,transparent);background:color-mix(in srgb,var(--ib-accent,#2563eb) 6%,var(--ib-panel,#ffffff))}
.ib-overlay .ib-nmr-attention-badge{position:absolute;top:8px;left:8px;z-index:2;width:20px;height:20px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;line-height:1;color:#fff;box-shadow:0 2px 6px #0003}
.ib-overlay .ib-nmr-attention-badge[data-tone=warn]{background:#d97706}
.ib-overlay .ib-nmr-attention-badge[data-tone=danger]{background:#dc2626}
.ib-overlay .ib-nmr-molecule{display:grid;place-items:center;min-width:0;min-height:92px;max-height:130px;padding:8px;background:#fff;border:1px solid var(--ib-hair,#edf0f5);border-radius:8px;color:var(--ib-muted,#64748b);font-size:12.5px;text-align:center;overflow:hidden;box-sizing:border-box}
.ib-overlay .ib-nmr-molecule img{display:block;max-width:100%;max-height:112px;object-fit:contain}
.ib-overlay .ib-nmr-identity{display:grid;gap:6px;min-width:0;overflow-wrap:anywhere}
.ib-overlay .ib-nmr-identity-head{display:flex;align-items:center;gap:8px;min-width:0}
.ib-overlay .ib-nmr-identity-head b{font-size:15.5px;line-height:1.4;color:var(--ib-text,#172b42);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ib-overlay .ib-nmr-identity-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:13px;color:var(--ib-muted,#64748b)}
.ib-overlay .ib-nmr-status-chip{flex:none;margin-left:auto;font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--ib-text,#172b42) 8%,var(--ib-panel,#fff));color:var(--ib-muted,#64748b)}
.ib-overlay .ib-nmr-status-chip[data-status=completed]{background:color-mix(in srgb,#16a34a 14%,var(--ib-panel,#fff));color:#15803d}
.ib-overlay .ib-nmr-status-chip[data-status=running],.ib-overlay .ib-nmr-status-chip[data-status=queued]{background:color-mix(in srgb,#2563eb 14%,var(--ib-panel,#fff));color:#1d4ed8}
.ib-overlay .ib-nmr-status-chip[data-status=failed]{background:color-mix(in srgb,#dc2626 14%,var(--ib-panel,#fff));color:#b91c1c}
.ib-overlay .ib-nmr-inline-progress{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ib-accent,#2563eb)}
.ib-overlay .ib-nmr-date{color:var(--ib-muted,#64748b);font-size:12.5px;line-height:1.4}
.ib-overlay .ib-nmr-detail{position:sticky;top:0;display:flex;flex-direction:column;gap:14px;padding:16px 18px;border:1px solid var(--ib-hair,#e5e7eb);border-radius:14px;background:var(--ib-panel,#ffffff);max-height:calc(100vh - 170px);overflow-y:auto;box-sizing:border-box}
.ib-overlay .ib-nmr-detail-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:10px;border-bottom:1px solid var(--ib-hair,#e5e7eb)}
.ib-overlay .ib-nmr-detail-head h2{margin:0;font-size:15px;font-weight:700;color:var(--ib-text,#172b42)}
.ib-overlay .ib-nmr-detail-head-right{display:flex;align-items:center;gap:8px;margin-left:auto}
.ib-overlay .ib-nmr-detail-head-right .ib-nmr-status-chip{margin-left:0}
.ib-overlay .ib-nmr-head-folder-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:1px solid var(--ib-line,#d8e0e8);border-radius:7px;background:var(--ib-panel,#ffffff);color:var(--ib-text,#172b42);cursor:pointer;transition:border-color .15s ease,color .15s ease,background .15s ease}
.ib-overlay .ib-nmr-head-folder-btn:hover:enabled{border-color:var(--ib-accent,#2563eb);color:var(--ib-accent,#2563eb);background:color-mix(in srgb,var(--ib-accent,#2563eb) 8%,var(--ib-panel,#fff))}
.ib-overlay .ib-nmr-head-folder-btn:disabled{opacity:.45;cursor:not-allowed}
.ib-overlay .ib-nmr-detail-lead{display:flex;flex-direction:column;gap:6px}
.ib-overlay .ib-nmr-detail-lead h3{margin:0;font-size:17px;line-height:1.4;color:var(--ib-text,#172b42);overflow-wrap:anywhere}
.ib-overlay .ib-nmr-detail-meta{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12.5px;color:var(--ib-muted,#64748b)}
.ib-overlay .ib-nmr-detail-summary{margin:4px 0 0;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--ib-accent,#2563eb) 6%,var(--ib-panel,#fff));font-size:12.5px;line-height:1.55;color:var(--ib-text,#172b42)}
.ib-overlay .ib-nmr-detail-primary{width:100%;justify-content:center}
.ib-overlay .ib-nmr-detail-section{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid var(--ib-hair,#e5e7eb)}
.ib-overlay .ib-nmr-detail-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-overlay .ib-nmr-detail-section-head b{font-size:13px;font-weight:700;color:var(--ib-text,#172b42)}
.ib-overlay .ib-nmr-mini-link{border:0;background:transparent;color:var(--ib-accent,#2563eb);font:inherit;font-size:12px;cursor:pointer;padding:2px 4px;border-radius:4px}
.ib-overlay .ib-nmr-mini-link:hover{background:color-mix(in srgb,var(--ib-accent,#2563eb) 10%,transparent)}
.ib-overlay .ib-nmr-detail-card{cursor:pointer}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule{min-height:150px;max-height:220px}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule img{max-height:196px}
.ib-overlay .ib-nmr-spectrum-preview{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:180px;border:1px solid var(--ib-hair,#e5e7eb);border-radius:10px;background:#fff;overflow:hidden;color:var(--ib-muted,#64748b);font-size:12.5px;text-align:center;padding:8px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview[data-state=loaded]{padding:0;min-height:240px}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true]{flex:1;min-height:0;border:0;border-radius:0;padding:0}
.ib-overlay .ib-nmr-spectrum-preview img{display:block;width:100%;height:auto;max-height:320px;object-fit:contain;background:#fff}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] img{max-height:100%;height:100%;padding:16px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview iframe{display:block;width:100%;height:280px;border:0;background:#fff}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] iframe{height:100%;flex:1}
.ib-overlay .ib-nmr-detail-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.ib-overlay .ib-nmr-detail-btn{display:inline-flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid var(--ib-line,#d8e0e8);border-radius:8px;background:var(--ib-panel,#ffffff);color:var(--ib-text,#172b42);font:inherit;font-size:12.5px;cursor:pointer;text-align:left;min-width:0;transition:border-color .15s ease,background .15s ease}
.ib-overlay .ib-nmr-detail-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-overlay .ib-nmr-detail-btn svg{flex:none}
.ib-overlay .ib-nmr-detail-btn[data-ready=true]{border-color:color-mix(in srgb,var(--ib-accent,#2563eb) 36%,var(--ib-line,#d8e0e8));color:var(--ib-accent,#2563eb);background:color-mix(in srgb,var(--ib-accent,#2563eb) 6%,var(--ib-panel,#fff))}
.ib-overlay .ib-nmr-detail-btn:hover:enabled{border-color:var(--ib-accent,#2563eb);background:color-mix(in srgb,var(--ib-accent,#2563eb) 10%,var(--ib-panel,#fff))}
.ib-overlay .ib-nmr-detail-btn:disabled{opacity:.45;cursor:not-allowed}
@media(max-width:960px){.ib-overlay .ib-nmr-workbench{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-detail{position:static;max-height:none}}
.ib-overlay .ib-nmr-analysis{display:flex;align-items:center;justify-self:start;gap:7px;border:1px solid var(--ib-fill);border-radius:7px;background:var(--ib-fill);color:var(--ib-fill-ink);padding:7px 12px;font:inherit;font-size:14px;cursor:pointer}
.ib-overlay .ib-nmr-analysis[data-active=true]{color:var(--ib-accent-ink);background:var(--ib-accent-soft)}
.ib-overlay .ib-nmr-analysis:disabled{opacity:.6;cursor:wait}
.ib-overlay .ib-nmr-analysis:hover:enabled{background:var(--ib-fill-hover);border-color:var(--ib-fill-hover)}
.ib-overlay .ib-nmr-actions{display:flex;gap:8px;flex-wrap:nowrap;width:auto;max-width:100%;overflow-x:auto;align-items:center}
.ib-overlay .ib-nmr-actions .ib-icon-btn{box-sizing:border-box;flex:none}
.ib-overlay .ib-nmr-actions .ib-icon-btn[aria-label="模拟谱 · Mnova"][data-ready=false]{color:#858b8e;background:#eceeef;border-color:#c9ced0;opacity:1}
.ib-overlay .ib-nmr-actions .ib-icon-btn:disabled{opacity:.4;cursor:default}
.ib-overlay .ib-nmr-working{display:flex;align-items:center;gap:10px;color:var(--ib-soft);padding:14px 0}
.ib-overlay.ib-nmr-modal-backdrop{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:#0005;padding:24px;box-sizing:border-box}
.ib-overlay .ib-nmr-form{width:min(860px,100%);max-height:calc(100vh - 48px);overflow:auto;background:var(--ib-bg);border:1px solid var(--ib-hair);border-radius:14px;padding:24px;box-sizing:border-box}
.ib-overlay .ib-nmr-form h3{margin:0 0 18px;font-size:21px}
.ib-overlay .ib-nmr-input-zones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-bottom:22px}
.ib-overlay .ib-nmr-input-zone{display:flex;flex-direction:column;align-items:stretch;min-width:0;border:2px dashed var(--ib-line);border-radius:12px;background:var(--ib-bg);overflow:hidden}
.ib-overlay .ib-nmr-input-zone:is([data-selected=true],[data-dragging=true]){border-color:var(--ib-accent);background:var(--ib-accent-soft)}
.ib-overlay .ib-nmr-input-zone[data-dragging=true]{box-shadow:inset 0 0 0 1px var(--ib-accent)}
.ib-overlay .ib-nmr-input-pick{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:100%;min-height:205px;padding:22px 16px;border:0;background:transparent;color:var(--ib-accent-ink);cursor:pointer;font:inherit;text-align:center}
.ib-overlay .ib-nmr-input-pick b{font-size:18px;color:var(--ib-text)}
.ib-overlay .ib-nmr-input-name{font-size:15px;line-height:1.5;overflow-wrap:anywhere;max-width:100%}
.ib-overlay .ib-nmr-input-pick small{color:var(--ib-soft);font-size:13px;line-height:1.5}
.ib-overlay .ib-nmr-input-pick:hover:enabled{background:var(--ib-accent-soft)}
.ib-overlay .ib-nmr-draw-button{align-self:center;margin:0 16px 16px}
.ib-overlay .ib-nmr-input-zone input[hidden]{display:none}
.ib-overlay .ib-nmr-input-progress{margin-right:auto;color:var(--ib-soft);font-size:14px;align-self:center}
.ib-overlay .ib-nmr-more-inputs{margin-top:4px}
.ib-overlay .ib-nmr-more-inputs summary{color:var(--ib-soft);font-size:15px;margin-bottom:12px;cursor:pointer}
.ib-overlay .ib-nmr-form .ib-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:16px}
.ib-overlay .ib-nmr-form .ib-field{display:grid;gap:6px;min-width:0;font-size:15px}
.ib-overlay .ib-nmr-form :is(input,textarea){width:100%;box-sizing:border-box;min-width:0;font-size:15px!important;padding:8px 10px;border:1px solid var(--ib-line);border-radius:7px}
.ib-overlay .ib-nmr-form textarea{min-height:90px;resize:vertical;margin-top:6px}
.ib-overlay .ib-nmr-form .ib-form-foot{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px}
.ib-overlay .ib-nmr-preview{display:flex;flex-direction:column;width:min(1100px,100%);height:min(850px,calc(100vh - 48px));background:var(--ib-bg);border:1px solid var(--ib-hair);border-radius:14px;overflow:hidden}
.ib-overlay .ib-nmr-preview header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 18px;border-bottom:1px solid var(--ib-hair);font-size:18px}
.ib-overlay .ib-nmr-preview iframe{flex:1;min-height:0;width:100%;border:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule{flex:1;max-height:none;min-height:0;border-radius:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule[data-large] img{width:100%;height:100%;max-height:100%;max-width:100%;object-fit:contain;padding:30px;box-sizing:border-box}
.ib-overlay.ib-nmr-drawing{position:fixed;inset:0;z-index:9500;background:transparent;pointer-events:none}
.ib-nmr-drawing>*{pointer-events:auto}
@container(max-width:650px){.ib-overlay .ib-nmr-entry{grid-template-columns:130px minmax(0,1fr);gap:12px}.ib-overlay .ib-nmr-actions{grid-column:2}.ib-overlay .ib-nmr-molecule{grid-row:span 2}}
@container(max-width:380px){.ib-overlay .ib-nmr-entry{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-actions{grid-column:1}.ib-overlay .ib-nmr-molecule{grid-row:auto}}
@media(max-width:600px){.ib-overlay .ib-nmr-form .ib-form-grid,.ib-overlay .ib-nmr-input-zones{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-input-pick{min-height:165px}}
.ib-nmr-mnova-status{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:12px 14px;border:1px solid var(--ib-line,#cbd5e1);border-radius:10px;background:var(--ib-panel,#ffffff);color:var(--ib-text,#172b42)}
.ib-nmr-mnova-status[data-state=ready]{border-color:color-mix(in srgb,#16a34a 38%,var(--ib-line,#cbd5e1));background:color-mix(in srgb,#16a34a 7%,var(--ib-panel,#ffffff))}
.ib-nmr-mnova-status[data-state=partial]{border-color:color-mix(in srgb,#d97706 42%,var(--ib-line,#cbd5e1));background:color-mix(in srgb,#d97706 8%,var(--ib-panel,#ffffff))}
.ib-nmr-mnova-status[data-state=degraded]{border-color:color-mix(in srgb,#dc2626 42%,var(--ib-line,#cbd5e1));background:color-mix(in srgb,#dc2626 7%,var(--ib-panel,#ffffff))}
.ib-nmr-mnova-dot{width:9px;height:9px;border-radius:50%;background:#94a3b8;margin-top:6px;flex:none}
.ib-nmr-mnova-status[data-state=ready] .ib-nmr-mnova-dot{background:#16a34a}
.ib-nmr-mnova-status[data-state=partial] .ib-nmr-mnova-dot{background:#d97706}
.ib-nmr-mnova-status[data-state=degraded] .ib-nmr-mnova-dot{background:#dc2626}
.ib-nmr-mnova-status[data-state=loading] .ib-nmr-mnova-dot{background:#2563eb}
.ib-nmr-mnova-copy{display:flex;flex-direction:column;gap:3px;min-width:200px;flex:1}
.ib-nmr-mnova-copy b{font-size:13.5px;font-weight:700;color:var(--ib-text,#172b42)}
.ib-nmr-mnova-copy span{font-size:12.5px;line-height:1.55;color:color-mix(in srgb,var(--ib-text,#172b42) 82%,transparent)}
.ib-nmr-mnova-status .ib-act{flex:none}
.ib-nmr-mnova-help{flex-basis:100%;font-size:12.5px;line-height:1.6;color:color-mix(in srgb,var(--ib-text,#172b42) 86%,transparent)}
.ib-nmr-mnova-help summary{cursor:pointer;font-weight:600;color:var(--ib-text,#172b42)}
.ib-nmr-mnova-help ul,.ib-nmr-mnova-help ol{margin:6px 0 0 18px;padding:0}
.ib-nmr-mnova-help li+li{margin-top:4px}
.ib-nmr-mnova-help li[data-severity=error]{color:var(--ib-red,#b91c1c);font-weight:600}
.ib-nmr-mnova-help li[data-severity=warning]{color:color-mix(in srgb,#b45309 88%,var(--ib-text,#172b42));font-weight:600}
.ib-overlay .ib-nmr-journal-dialog{width:min(780px,100%)}
.ib-overlay .ib-nmr-assistant-dialog{width:min(680px,100%)}
.ib-overlay .ib-nmr-journal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:14px}
.ib-overlay .ib-nmr-journal-head h3{margin:0 0 4px}
.ib-overlay .ib-nmr-journal-head p{margin:0;font-size:14px}
.ib-overlay .ib-nmr-journal-warning{margin:0 0 12px;padding:9px 11px;border:1px solid #f0c36d;border-radius:8px;background:#fff8e6;color:#7a4b00;font-size:13px;line-height:1.55}
.ib-overlay .ib-nmr-journal-config{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:12px}
.ib-overlay .ib-nmr-journal-config .ib-field{display:grid;gap:6px;font-size:14px}
.ib-overlay .ib-nmr-journal-config :is(input,select){width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--ib-line);border-radius:7px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-nmr-journal-check input[type=checkbox]{width:auto;margin-right:6px}
.ib-overlay .ib-nmr-journal-check>span:last-child{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-nmr-journal-preview textarea{min-height:120px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px!important;line-height:1.6;white-space:pre-wrap}
.ib-overlay .ib-nmr-assistant-dialog textarea{min-height:100px}
@media(max-width:600px){.ib-overlay .ib-nmr-journal-config{grid-template-columns:minmax(0,1fr)}}
.ib-overlay .ib-nmr-onboarding{width:min(700px,100%)}
.ib-overlay .ib-nmr-onboarding-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}
.ib-overlay .ib-nmr-onboarding-head h3{margin:0 0 4px}
.ib-overlay .ib-nmr-onboarding-head p{margin:0;font-size:14px}
.ib-overlay .ib-nmr-onboarding-progress{display:flex;gap:6px;margin-bottom:18px}
.ib-overlay .ib-nmr-onboarding-progress span{height:4px;flex:1;border-radius:999px;background:var(--ib-hair)}
.ib-overlay .ib-nmr-onboarding-progress span[data-done=true]{background:var(--ib-accent)}
.ib-overlay .ib-nmr-onboarding-progress span[data-active=true]{background:var(--ib-accent);box-shadow:0 0 0 2px var(--ib-accent-soft)}
.ib-overlay .ib-nmr-onboarding-step{min-height:210px;padding:16px;border:1px solid var(--ib-line,#cbd5e1);border-radius:12px;background:var(--ib-panel,#ffffff);color:var(--ib-text,#172b42)}
.ib-overlay .ib-nmr-onboarding-step[data-tone=warning]{border-color:#e6c27a;background:#fff9ec}
.ib-overlay .ib-nmr-onboarding-step[data-tone=ok]{border-color:#b9d9c5;background:#f4fbf6}
.ib-overlay .ib-nmr-onboarding-step h4{margin:0 0 10px;font-size:19px}
.ib-overlay .ib-nmr-onboarding-step p{margin:0 0 12px;font-size:15px;line-height:1.75;white-space:pre-line}
.ib-overlay .ib-nmr-onboarding-step small{display:block;font-size:13px;line-height:1.65}
.ib-overlay .ib-nmr-onboarding-warning{display:flex;align-items:flex-start;gap:8px;margin:0 0 14px;padding:9px 11px;border:1px solid #e6c27a;border-radius:8px;background:#fff;font-size:13px;line-height:1.55;flex-wrap:wrap}
.ib-overlay .ib-nmr-onboarding-warning b{font-weight:600}
.ib-overlay .ib-nmr-onboarding-dot{width:9px;height:9px;margin-top:4px;border-radius:50%;background:#d97706;flex:none}
.ib-overlay .ib-nmr-onboarding-loading{display:flex;align-items:center;gap:8px;margin-top:12px;color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-nmr-onboarding-foot{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px}
.ib-overlay .ib-nmr-onboarding-foot>span{margin-right:auto}
.ib-overlay .ib-nmr-onboarding-foot .ib-act[data-kind=accent]{background:var(--ib-accent);border-color:var(--ib-accent);color:var(--ib-accent-ink)}
@media(max-width:600px){.ib-overlay .ib-nmr-onboarding-foot{justify-content:stretch}.ib-overlay .ib-nmr-onboarding-foot>span{flex-basis:100%}}
.ib-nmr-main-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}
.ib-nmr-main-actions .ib-btn{font:inherit;font-size:13px;padding:8px 13px;white-space:nowrap}
.ib-nmr-main-actions .ib-btn[data-primary]{background:var(--ib-fill,var(--ib-accent,#248464));color:var(--ib-fill-ink,#fff);border-color:transparent}
.ib-nmr-diag-wrap{position:relative;display:inline-block}
.ib-nmr-diag-btn[data-tone=ready]{color:var(--ib-accent,#248464)}
.ib-nmr-diag-btn[data-tone=warn]{color:#b45309}
.ib-nmr-diag-btn[data-tone=danger]{color:var(--ib-red,#b54235)}
.ib-nmr-diag-popover{position:absolute;top:calc(100% + 6px);left:0;z-index:60;width:360px;max-width:85vw;padding:14px;border:1px solid var(--ib-line,#cbd5e1);border-radius:10px;background:var(--ib-panel,#fff);color:var(--ib-text,#172b42);box-shadow:0 8px 25px #0002;white-space:normal;font-size:13.5px;line-height:1.55;text-align:left}
.ib-nmr-diag-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.ib-nmr-diag-head b{font-size:14px;color:var(--ib-text,#172b42)}
.ib-nmr-diag-close{border:0;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:18px;line-height:1;padding:2px 6px;border-radius:4px}
.ib-nmr-diag-close:hover{background:var(--ib-hover,#f1f5f9);color:var(--ib-text,#172b42)}
.ib-nmr-diag-status{display:flex;align-items:flex-start;gap:8px;font-weight:600;color:var(--ib-text,#172b42);margin-bottom:6px}
.ib-nmr-diag-status[data-state=ready] .ib-nmr-mnova-dot{background:#16a34a}
.ib-nmr-diag-status[data-state=partial] .ib-nmr-mnova-dot{background:#d97706}
.ib-nmr-diag-status[data-state=degraded] .ib-nmr-mnova-dot,.ib-nmr-diag-status[data-state=unknown] .ib-nmr-mnova-dot{background:#dc2626}
.ib-nmr-diag-status[data-state=loading] .ib-nmr-mnova-dot{background:#2563eb}
.ib-nmr-diag-detail{margin:0 0 8px;font-size:12.5px;color:color-mix(in srgb,var(--ib-text,#172b42) 82%,transparent);overflow-wrap:anywhere}
.ib-nmr-diag-issues,.ib-nmr-diag-guidance{margin:6px 0 10px 18px;padding:0;font-size:12.5px;line-height:1.55}
.ib-nmr-diag-issues li+li,.ib-nmr-diag-guidance li+li{margin-top:4px}
.ib-nmr-diag-issues li[data-severity=error]{color:var(--ib-red,#b91c1c);font-weight:600}
.ib-nmr-diag-issues li[data-severity=warning]{color:color-mix(in srgb,#b45309 88%,var(--ib-text,#172b42));font-weight:600}
.ib-nmr-diag-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.ib-nmr-guide-layer{position:fixed;inset:0;z-index:10030;pointer-events:auto;font-family:inherit;color:var(--ib-text,#0f172a)}
.ib-nmr-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.56)}
.ib-nmr-guide-spotlight{position:fixed;border-radius:12px;border:2px solid var(--ib-accent,#2563eb);box-shadow:0 0 0 9999px rgba(15,23,42,.56),0 0 0 4px color-mix(in srgb,var(--ib-accent,#2563eb) 28%,transparent);pointer-events:none;transition:top .22s ease,left .22s ease,width .22s ease,height .22s ease}
.ib-nmr-guide-card{position:fixed;width:min(368px,calc(100vw - 32px));box-sizing:border-box;border:1px solid var(--ib-line,#d8e4e0);border-radius:14px;background:var(--ib-bg,#fff);color:var(--ib-text,#0f172a);padding:16px 18px 15px;box-shadow:0 22px 56px rgba(15,23,42,.28);outline:none;transition:top .22s ease,left .22s ease}
.ib-nmr-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-nmr-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--ib-accent-soft,#e7f0fe);color:var(--ib-accent-ink,var(--ib-accent,#2563eb));font-size:12px;font-weight:650;line-height:1.3}
.ib-nmr-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-nmr-guide-count{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums}
.ib-nmr-guide-close{width:26px;height:26px;display:grid;place-items:center;border:1px solid var(--ib-line,#d8e4e0);border-radius:8px;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:15px;line-height:1;padding:0}
.ib-nmr-guide-close:hover{background:var(--ib-panel2,rgba(15,23,42,.05));color:var(--ib-text,#0f172a)}
.ib-nmr-guide-title{margin:0 0 7px;font-size:17px;font-weight:700;line-height:1.35}
.ib-nmr-guide-body{margin:0;font-size:13px;line-height:1.75;color:var(--ib-muted,#475569);white-space:pre-line}
.ib-nmr-guide-hint{margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--ib-muted,#64748b)}
.ib-nmr-guide-dots{display:flex;gap:5px;margin:13px 0 12px}
.ib-nmr-guide-dot{width:6px;height:6px;border-radius:50%;background:var(--ib-line,#cbd5e1)}
.ib-nmr-guide-dot[data-active=true]{background:var(--ib-accent,#2563eb);width:16px;border-radius:99px}
.ib-nmr-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}
.ib-nmr-guide-skip{border:0;background:transparent;color:var(--ib-muted,#64748b);font:inherit;font-size:12px;cursor:pointer;padding:5px 0;text-decoration:underline;text-underline-offset:3px}
.ib-nmr-guide-actions{display:flex;gap:7px}
.ib-nmr-guide-btn{border:1px solid var(--ib-line,#d8e4e0);border-radius:7px;background:var(--ib-panel,#fff);color:var(--ib-text,#0f172a);font:inherit;font-size:12px;padding:6px 11px;cursor:pointer}
.ib-nmr-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#2563eb));border-color:transparent;color:var(--ib-fill-ink,#fff)}
.ib-nmr-guide-btn:focus-visible,.ib-nmr-guide-close:focus-visible,.ib-nmr-guide-skip:focus-visible{outline:2px solid var(--ib-accent,#2563eb);outline-offset:2px}
@media(prefers-reduced-motion:reduce){.ib-nmr-guide-spotlight,.ib-nmr-guide-card{transition:none}}
`;
