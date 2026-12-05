export const litOnboardingCss = `
.ib-lit-guide-layer{position:fixed;inset:0;z-index:2147483100;pointer-events:auto;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-lit-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.56);transition:opacity .2s ease}
.ib-lit-guide-spotlight{position:fixed;border-radius:10px;border:2px solid var(--ib-accent,#0f9d76);box-shadow:0 0 0 9999px rgba(15,23,42,.56),0 0 0 4px color-mix(in srgb,var(--ib-accent,#0f9d76) 28%,transparent);pointer-events:none;transition:top .22s ease,left .22s ease,width .22s ease,height .22s ease}
.ib-lit-guide-card{position:fixed;width:min(404px,calc(100vw - 32px));border:1px solid var(--ib-line,#d8e4e0);border-radius:14px;background:var(--ib-bg,#ffffff);color:var(--ib-text,#0f172a);padding:16px 18px 15px;box-sizing:border-box;box-shadow:0 22px 56px rgba(15,23,42,.28);transition:top .22s ease,left .22s ease}
.ib-lit-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-lit-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--ib-accent-soft,#e7f8f1);color:var(--ib-accent-ink,#0f766e);font-size:12px;font-weight:650;line-height:1.3}
.ib-lit-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-lit-guide-count{font-size:12px;color:var(--ib-soft,#64748b);font-variant-numeric:tabular-nums}
.ib-lit-guide-close{width:26px;height:26px;display:grid;place-items:center;border:1px solid var(--ib-hair,var(--ib-line,#e2e8f0));border-radius:8px;background:transparent;color:var(--ib-soft,#64748b);cursor:pointer;font-size:15px;line-height:1;padding:0}
.ib-lit-guide-close:hover{background:var(--ib-hover,rgba(15,23,42,.05));color:var(--ib-text,#0f172a)}
.ib-lit-guide-title{margin:0 0 7px;font-size:17px;font-weight:700;line-height:1.35;color:var(--ib-text,#0f172a)}
.ib-lit-guide-body{margin:0;font-size:13.5px;line-height:1.68;color:var(--ib-soft,#475569)}
.ib-lit-guide-dots{display:flex;align-items:center;gap:6px;margin:14px 0 12px}
.ib-lit-guide-dot{width:7px;height:7px;border-radius:999px;background:var(--ib-line,#cbd5e1);transition:width .18s ease,background .18s ease}
.ib-lit-guide-dot[data-active=true]{width:20px;background:var(--ib-accent,#0f9d76)}
.ib-lit-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-lit-guide-skip{border:0;background:none;color:var(--ib-soft,#64748b);font:inherit;font-size:13px;cursor:pointer;padding:6px 4px}
.ib-lit-guide-skip:hover{color:var(--ib-text,#0f172a)}
.ib-lit-guide-actions{display:flex;align-items:center;gap:8px}
.ib-lit-guide-btn{border:1px solid var(--ib-line,#cbd5e1);border-radius:9px;background:var(--ib-panel,#f8fafc);color:var(--ib-text,#0f172a);font:inherit;font-size:13px;font-weight:550;padding:7px 13px;cursor:pointer;white-space:nowrap}
.ib-lit-guide-btn:hover:not(:disabled){border-color:var(--ib-accent,#0f9d76);color:var(--ib-accent-ink,#0f766e)}
.ib-lit-guide-btn[data-primary=true]{border-color:var(--ib-fill,var(--ib-accent,#0f9d76));background:var(--ib-fill,var(--ib-accent,#0f9d76));color:var(--ib-fill-ink,#fff);font-weight:650}
.ib-lit-guide-btn[data-primary=true]:hover:not(:disabled){background:var(--ib-fill-hover,var(--ib-accent-ink,#0f766e));color:var(--ib-fill-ink,#fff)}
.ib-reader-header-actions{display:inline-flex;align-items:center;gap:6px;flex:none}
@media (prefers-reduced-motion:reduce){.ib-lit-guide-backdrop,.ib-lit-guide-spotlight,.ib-lit-guide-card,.ib-lit-guide-dot{transition:none}}
`;
