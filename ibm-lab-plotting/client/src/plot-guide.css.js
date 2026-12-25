export const plotGuideCss = `
.ib-plot-guide-layer{position:fixed;inset:0;z-index:10030;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--ib-text,#0f172a)}
.ib-plot-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.52)}
.ib-plot-guide-spotlight{position:fixed;border-radius:16px;border:2px solid var(--ib-accent,#248464);box-shadow:0 0 0 9999px rgba(15,23,42,.52),0 0 0 4px color-mix(in srgb,var(--ib-accent,#248464) 28%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-card{position:fixed;width:min(368px,calc(100vw - 32px));box-sizing:border-box;border:1px solid var(--ib-line,#d8e4e0);border-radius:28px;background:var(--ib-panel,#f7faf8);color:var(--ib-text,#0f172a);padding:22px 24px 20px;box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);outline:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-plot-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;background:var(--ib-accent-soft,#e7f8f1);color:var(--ib-accent-ink,#155a42);font-size:12px;font-weight:650;line-height:1.3}
.ib-plot-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-plot-guide-count{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums}
.ib-plot-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:9999px;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-close:hover{background:color-mix(in srgb,var(--ib-text,#0f172a) 8%,transparent);color:var(--ib-text,#0f172a)}
.ib-plot-guide-title{margin:0 0 7px;font-size:18px;font-weight:700;line-height:1.35}
.ib-plot-guide-body{margin:0;font-size:13.5px;line-height:1.75;color:var(--ib-muted,#475569)}
.ib-plot-guide-dots{display:flex;gap:6px;margin:16px 0 14px}
.ib-plot-guide-dot{width:7px;height:7px;border-radius:9999px;background:var(--ib-line,#cbd5e1);transition:width .18s cubic-bezier(0.2,0,0,1),background .18s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-dot[data-active=true]{background:var(--ib-accent,#248464);width:20px;border-radius:9999px}
.ib-plot-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}
.ib-plot-guide-skip{border:0;border-radius:9999px;background:transparent;color:var(--ib-muted,#64748b);font:inherit;font-size:13px;cursor:pointer;padding:6px 10px;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-skip:hover{background:color-mix(in srgb,var(--ib-text,#0f172a) 8%,transparent);color:var(--ib-text,#0f172a)}
.ib-plot-guide-actions{display:flex;gap:8px}
.ib-plot-guide-btn{height:38px;border:0;border-radius:9999px;background:color-mix(in srgb,var(--ib-accent,#248464) 11%,var(--ib-bg,#fff));color:var(--ib-accent-ink,var(--ib-text,#0f172a));font:inherit;font-size:13px;font-weight:550;padding:0 18px;cursor:pointer;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-plot-guide-btn:hover:not(:disabled){background:color-mix(in srgb,var(--ib-accent-ink,#155a42) 8%,color-mix(in srgb,var(--ib-accent,#248464) 11%,var(--ib-bg,#fff)))}
.ib-plot-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#248464));color:var(--ib-fill-ink,#fff);font-weight:650}
.ib-plot-guide-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,#fff 8%,var(--ib-fill,var(--ib-accent,#248464)))}
.ib-plot-guide-btn:disabled{background:color-mix(in srgb,var(--ib-text,#0f172a) 10%,transparent);color:color-mix(in srgb,var(--ib-text,#0f172a) 38%,transparent);cursor:not-allowed}
.ib-plot-guide-btn:focus-visible,.ib-plot-guide-close:focus-visible,.ib-plot-guide-skip:focus-visible{outline:3px solid var(--ib-accent,#248464);outline-offset:2px}
@media(max-width:520px){.ib-plot-guide-card{padding:18px 18px 16px}.ib-plot-guide-title{font-size:16px}.ib-plot-guide-body{font-size:12.5px}}
@media(prefers-reduced-motion:reduce){.ib-plot-guide-spotlight,.ib-plot-guide-card,.ib-plot-guide-dot,.ib-plot-guide-close,.ib-plot-guide-skip,.ib-plot-guide-btn{transition:none}}
`;
