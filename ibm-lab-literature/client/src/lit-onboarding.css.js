export const litOnboardingCss = `
.ib-lit-guide-layer{position:fixed;inset:0;z-index:2147483100;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-lit-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.52);transition:opacity .2s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-spotlight{position:fixed;border-radius:16px;border:2px solid var(--ib-accent,#0f9d76);box-shadow:0 0 0 9999px rgba(15,23,42,.52),0 0 0 4px color-mix(in srgb,var(--ib-accent,#0f9d76) 28%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-card{position:fixed;width:min(404px,calc(100vw - 32px));border:1px solid var(--ib-line,#d8e4e0);border-radius:28px;background:var(--ib-panel,#f7faf8);color:var(--ib-text,#0f172a);padding:22px 24px 20px;box-sizing:border-box;box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-lit-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:9999px;background:var(--ib-accent-soft,#e7f8f1);color:var(--ib-accent-ink,#0f766e);font-size:12px;font-weight:650;line-height:1.3}
.ib-lit-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-lit-guide-count{font-size:12px;color:var(--ib-soft,#64748b);font-variant-numeric:tabular-nums}
.ib-lit-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:9999px;background:transparent;color:var(--ib-soft,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-close:hover{background:color-mix(in srgb,var(--ib-text,#0f172a) 8%,transparent);color:var(--ib-text,#0f172a)}
.ib-lit-guide-close:focus-visible,.ib-lit-guide-skip:focus-visible,.ib-lit-guide-btn:focus-visible{outline:3px solid var(--ib-accent,#0f9d76);outline-offset:2px}
.ib-lit-guide-title{margin:0 0 7px;font-size:18px;font-weight:700;line-height:1.35;color:var(--ib-text,#0f172a)}
.ib-lit-guide-body{margin:0;font-size:13.5px;line-height:1.68;color:var(--ib-soft,#475569)}
.ib-lit-guide-dots{display:flex;align-items:center;gap:6px;margin:16px 0 14px}
.ib-lit-guide-dot{width:7px;height:7px;border-radius:9999px;background:var(--ib-line,#cbd5e1);transition:width .18s cubic-bezier(0.2,0,0,1),background .18s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-dot[data-active=true]{width:20px;background:var(--ib-accent,#0f9d76)}
.ib-lit-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-lit-guide-skip{border:0;border-radius:9999px;background:none;color:var(--ib-soft,#64748b);font:inherit;font-size:13px;cursor:pointer;padding:6px 10px;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-skip:hover{background:color-mix(in srgb,var(--ib-text,#0f172a) 8%,transparent);color:var(--ib-text,#0f172a)}
.ib-lit-guide-actions{display:flex;align-items:center;gap:8px}
.ib-lit-guide-btn{height:38px;border:0;border-radius:9999px;background:color-mix(in srgb,var(--ib-accent,#0f9d76) 11%,var(--ib-bg,#ffffff));color:var(--ib-accent-ink,var(--ib-text,#0f172a));font:inherit;font-size:13px;font-weight:550;padding:0 18px;cursor:pointer;white-space:nowrap;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-lit-guide-btn:hover:not(:disabled){background:color-mix(in srgb,var(--ib-accent-ink,#0f766e) 8%,color-mix(in srgb,var(--ib-accent,#0f9d76) 11%,var(--ib-bg,#ffffff)))}
.ib-lit-guide-btn:disabled{background:color-mix(in srgb,var(--ib-text,#0f172a) 10%,transparent);color:color-mix(in srgb,var(--ib-text,#0f172a) 38%,transparent);cursor:not-allowed}
.ib-lit-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#0f9d76));color:var(--ib-fill-ink,#fff);font-weight:650}
.ib-lit-guide-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,#fff 8%,var(--ib-fill,var(--ib-accent,#0f9d76)));color:var(--ib-fill-ink,#fff)}
.ib-reader-header-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
@media (prefers-reduced-motion:reduce){.ib-lit-guide-backdrop,.ib-lit-guide-spotlight,.ib-lit-guide-card,.ib-lit-guide-dot,.ib-lit-guide-close,.ib-lit-guide-skip,.ib-lit-guide-btn{transition:none}}
`;
