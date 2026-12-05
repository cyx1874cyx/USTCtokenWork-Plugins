export const reagentsOnboardingCss = `
.ib-reagents-guide-layer{position:fixed;inset:0;z-index:2147483100;pointer-events:auto;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-reagents-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.56);transition:opacity .2s ease}
.ib-reagents-guide-spotlight{position:fixed;border-radius:10px;border:2px solid var(--ib-accent,#0f9d76);box-shadow:0 0 0 9999px rgba(15,23,42,.56),0 0 0 4px color-mix(in srgb,var(--ib-accent,#0f9d76) 28%,transparent);pointer-events:none;transition:top .22s ease,left .22s ease,width .22s ease,height .22s ease}
.ib-reagents-guide-card{position:fixed;width:min(404px,calc(100vw - 32px));border:1px solid var(--ib-line,#d8e4e0);border-radius:14px;background:var(--ib-bg,#ffffff);color:var(--ib-text,#0f172a);padding:16px 18px 15px;box-sizing:border-box;box-shadow:0 22px 56px rgba(15,23,42,.28);transition:top .22s ease,left .22s ease}
.ib-reagents-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-reagents-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:var(--ib-accent-soft,#e7f8f1);color:var(--ib-accent-ink,#0f766e);font-size:12px;font-weight:650;line-height:1.3}
.ib-reagents-guide-head-right{display:flex;align-items:center;gap:8px;flex:none}
.ib-reagents-guide-count{font-size:12px;color:var(--ib-soft,#64748b);font-variant-numeric:tabular-nums}
.ib-reagents-guide-close{width:26px;height:26px;display:grid;place-items:center;border:1px solid var(--ib-hair,var(--ib-line,#e2e8f0));border-radius:8px;background:transparent;color:var(--ib-soft,#64748b);cursor:pointer;font-size:15px;line-height:1;padding:0}
.ib-reagents-guide-close:hover{background:var(--ib-hover,rgba(15,23,42,.05));color:var(--ib-text,#0f172a)}
.ib-reagents-guide-title{margin:0 0 7px;font-size:17px;font-weight:700;line-height:1.35;color:var(--ib-text,#0f172a)}
.ib-reagents-guide-body{margin:0;font-size:13.5px;line-height:1.68;color:var(--ib-soft,#475569)}
.ib-reagents-guide-dots{display:flex;align-items:center;gap:6px;margin:14px 0 12px}
.ib-reagents-guide-dot{width:7px;height:7px;border-radius:999px;background:var(--ib-line,#cbd5e1);transition:width .18s ease,background .18s ease}
.ib-reagents-guide-dot[data-active=true]{width:20px;background:var(--ib-accent,#0f9d76)}
.ib-reagents-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-reagents-guide-skip{border:0;background:none;color:var(--ib-soft,#64748b);font:inherit;font-size:13px;cursor:pointer;padding:6px 4px}
.ib-reagents-guide-skip:hover{color:var(--ib-text,#0f172a)}
.ib-reagents-guide-actions{display:flex;align-items:center;gap:8px}
.ib-reagents-guide-btn{border:1px solid var(--ib-line,#cbd5e1);border-radius:9px;background:var(--ib-panel,#f8fafc);color:var(--ib-text,#0f172a);font:inherit;font-size:13px;font-weight:550;padding:7px 13px;cursor:pointer;white-space:nowrap}
.ib-reagents-guide-btn:hover:not(:disabled){border-color:var(--ib-accent,#0f9d76);color:var(--ib-accent-ink,#0f766e)}
.ib-reagents-guide-btn[data-primary=true]{border-color:var(--ib-fill,var(--ib-accent,#0f9d76));background:var(--ib-fill,var(--ib-accent,#0f9d76));color:var(--ib-fill-ink,#fff);font-weight:650}
.ib-reagents-guide-btn[data-primary=true]:hover:not(:disabled){background:var(--ib-fill-hover,var(--ib-accent-ink,#0f766e));color:var(--ib-fill-ink,#fff)}
@media (prefers-reduced-motion:reduce){.ib-reagents-guide-backdrop,.ib-reagents-guide-spotlight,.ib-reagents-guide-card,.ib-reagents-guide-dot{transition:none}}
`;
