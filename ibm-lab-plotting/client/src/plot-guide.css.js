export const plotGuideCss = `
.ib-plot-guide-layer{position:fixed;inset:0;z-index:10030;pointer-events:auto;font-family:inherit;color:var(--ib-text,#0f172a)}
.ib-plot-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.56)}
.ib-plot-guide-spotlight{position:fixed;border-radius:12px;border:2px solid var(--ib-accent,#248464);box-shadow:0 0 0 9999px rgba(15,23,42,.56),0 0 0 4px color-mix(in srgb,var(--ib-accent,#248464) 28%,transparent);pointer-events:none;transition:top .22s ease,left .22s ease,width .22s ease,height .22s ease}
.ib-plot-guide-card{position:fixed;width:min(368px,calc(100vw - 32px));box-sizing:border-box;border:1px solid var(--ib-line,#d8e4e0);border-radius:14px;background:var(--ib-bg,#fff);color:var(--ib-text,#0f172a);padding:16px 18px 15px;box-shadow:0 22px 56px rgba(15,23,42,.28);outline:none;transition:top .22s ease,left .22s ease}
.ib-plot-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-plot-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--ib-accent-soft,#e7f8f1);color:var(--ib-accent-ink,#155a42);font-size:12px;font-weight:650;line-height:1.3}
.ib-plot-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-plot-guide-count{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums}
.ib-plot-guide-close{width:26px;height:26px;display:grid;place-items:center;border:1px solid var(--ib-line,#d8e4e0);border-radius:8px;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:15px;line-height:1;padding:0}
.ib-plot-guide-close:hover{background:var(--ib-panel2,rgba(15,23,42,.05));color:var(--ib-text,#0f172a)}
.ib-plot-guide-title{margin:0 0 7px;font-size:17px;font-weight:700;line-height:1.35}
.ib-plot-guide-body{margin:0;font-size:13px;line-height:1.75;color:var(--ib-muted,#475569)}
.ib-plot-guide-dots{display:flex;gap:5px;margin:13px 0 12px}
.ib-plot-guide-dot{width:6px;height:6px;border-radius:50%;background:var(--ib-line,#cbd5e1)}
.ib-plot-guide-dot[data-active=true]{background:var(--ib-accent,#248464);width:16px;border-radius:99px}
.ib-plot-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}
.ib-plot-guide-skip{border:0;background:transparent;color:var(--ib-muted,#64748b);font:inherit;font-size:12px;cursor:pointer;padding:5px 0;text-decoration:underline;text-underline-offset:3px}
.ib-plot-guide-actions{display:flex;gap:7px}
.ib-plot-guide-btn{border:1px solid var(--ib-line,#d8e4e0);border-radius:7px;background:var(--ib-panel,#fff);color:var(--ib-text,#0f172a);font:inherit;font-size:12px;padding:6px 11px;cursor:pointer}
.ib-plot-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#248464));border-color:transparent;color:var(--ib-fill-ink,#fff)}
.ib-plot-guide-btn:focus-visible,.ib-plot-guide-close:focus-visible,.ib-plot-guide-skip:focus-visible{outline:2px solid var(--ib-accent,#248464);outline-offset:2px}
@media(max-width:520px){.ib-plot-guide-card{padding:14px 14px 12px}.ib-plot-guide-title{font-size:16px}.ib-plot-guide-body{font-size:12.5px}}
@media(prefers-reduced-motion:reduce){.ib-plot-guide-spotlight,.ib-plot-guide-card{transition:none}}
`;
