export const plotProgressCss=`
.ib-plot-progress-card{border:1px solid var(--ib-line);border-radius:10px;padding:10px 12px;background:var(--ib-panel2);display:grid;gap:8px;margin:0 0 12px}
.ib-plot-progress-card[data-compact=true]{padding:6px 8px;gap:5px;margin:0;background:transparent;border-color:transparent}
.ib-plot-progress-head{display:flex;align-items:center;gap:8px;justify-content:space-between;min-width:0;font-size:12px;color:var(--ib-muted)}
.ib-plot-progress-head b{font-size:12px;color:var(--ib-text);font-weight:650}
.ib-plot-progress-head span{white-space:nowrap}
.ib-plot-progress-bar{height:5px;border-radius:999px;background:var(--ib-line);overflow:hidden}
.ib-plot-progress-card[data-compact=true] .ib-plot-progress-bar{height:3px}
.ib-plot-progress-bar i{display:block;height:100%;border-radius:inherit;background:var(--ib-accent,#248464);transition:width .18s ease}
.ib-plot-progress-card[data-status=failed] .ib-plot-progress-bar i{background:var(--ib-red,#b54235)}
.ib-plot-progress-message{font-size:11px;line-height:1.5;color:var(--ib-muted);overflow-wrap:anywhere}
.ib-plot-progress-stages{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.ib-plot-progress-card[data-compact=true] .ib-plot-progress-stages{display:none}
.ib-plot-progress-stage{display:grid;grid-template-columns:16px 96px minmax(0,1fr) auto;align-items:center;gap:6px;font-size:11px;color:var(--ib-muted);min-width:0}
.ib-plot-progress-stage i{width:12px;height:12px;border-radius:50%;border:1px solid var(--ib-line);display:grid;place-items:center;font-style:normal;font-size:8px;line-height:1;color:transparent;background:var(--ib-panel)}
.ib-plot-progress-stage[data-status=running] i{border-color:var(--ib-accent,#248464);border-top-color:transparent;animation:ib-plot-progress-spin .9s linear infinite}
.ib-plot-progress-stage[data-status=done] i{border-color:var(--ib-accent,#248464);background:var(--ib-accent,#248464);color:#fff}
.ib-plot-progress-stage[data-status=failed] i{border-color:var(--ib-red,#b54235);background:var(--ib-red,#b54235);color:#fff}
.ib-plot-progress-stage b{color:var(--ib-text);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-plot-progress-stage span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-plot-progress-stage small{font-size:10px;color:var(--ib-muted)}
.ib-plot-progress-stage[data-status=failed] span,.ib-plot-progress-stage[data-status=failed] small{color:var(--ib-red,#b54235)}
.ib-plot-startup-check{border:1px solid var(--ib-line);border-radius:10px;padding:9px 12px;margin:0 0 12px;display:flex;gap:10px;align-items:flex-start;font-size:12px;line-height:1.55;background:var(--ib-panel)}
.ib-plot-startup-check[data-status=ready]{border-color:var(--ib-accent,#248464);background:var(--ib-accent-soft,#daf0e8)}
.ib-plot-startup-check[data-status=blocked],.ib-plot-startup-check[data-status=error]{border-color:var(--ib-red,#b54235);background:#b542350d}
.ib-plot-startup-check[data-status=degraded]{border-color:#c58a1a;background:#c58a1a0d}
.ib-plot-startup-check[data-status=pending]{color:var(--ib-muted)}
.ib-plot-startup-icon{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;font-size:11px;font-weight:700;background:var(--ib-panel2);color:var(--ib-accent,#248464)}
.ib-plot-startup-check[data-status=blocked] .ib-plot-startup-icon,.ib-plot-startup-check[data-status=error] .ib-plot-startup-icon{background:var(--ib-red,#b54235);color:#fff}
.ib-plot-startup-check[data-status=degraded] .ib-plot-startup-icon{background:#c58a1a;color:#fff}
.ib-plot-startup-body{min-width:0;display:grid;gap:4px;flex:1}
.ib-plot-startup-body strong{font-size:12px;color:var(--ib-text)}
.ib-plot-startup-body p{margin:0;color:var(--ib-muted);overflow-wrap:anywhere}
.ib-plot-startup-suggestions{margin:2px 0 0;padding-left:18px;color:var(--ib-muted);display:grid;gap:2px}
.ib-plot-startup-suggestions li{overflow-wrap:anywhere}
.ib-plot-startup-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.ib-plot-startup-actions .ib-btn{font-size:11px;padding:4px 8px}
.ib-plot-live-surface{background:#fff;min-width:0}
.ib-plot-live-note{margin:0;padding:5px 10px;font-size:11px;line-height:1.45;color:#8c5a00;background:#fff8e8;border-bottom:1px solid #eadcae}
.ib-plot-live-surface svg[data-live-preview]{width:100%;height:auto}
@keyframes ib-plot-progress-spin{to{transform:rotate(360deg)}}
@media(max-width:700px){.ib-plot-progress-stage{grid-template-columns:16px 80px minmax(0,1fr)}.ib-plot-progress-stage small{display:none}}
`;
