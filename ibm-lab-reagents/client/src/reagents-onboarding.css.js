export const reagentsOnboardingCss = `
.ib-reagents-guide-layer{position:fixed;inset:0;z-index:2147483100;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-reagents-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.5);transition:opacity .2s ease}
.ib-reagents-guide-spotlight{position:fixed;border-radius:16px;border:2.5px solid var(--ib-accent,#0b6b50);box-shadow:0 0 0 9999px rgba(15,23,42,.5),0 0 0 5px color-mix(in srgb,var(--ib-accent,#0b6b50) 24%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-reagents-guide-card{position:fixed;width:min(404px,calc(100vw - 32px));border:0;border-radius:28px;background:var(--ib-panel,#f7faf8);color:var(--ib-text,#171d1a);padding:22px 24px 18px;box-sizing:border-box;box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1)}
.ib-reagents-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ib-reagents-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:var(--ib-accent-soft,#c4eedd);color:var(--ib-accent-ink,#002116);font-size:12px;font-weight:600;line-height:1.2}
.ib-reagents-guide-head-right{display:flex;align-items:center;gap:10px;flex:none}
.ib-reagents-guide-count{font-size:12px;color:var(--ib-soft,#64748b);font-variant-numeric:tabular-nums}
.ib-reagents-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--ib-soft,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0}
.ib-reagents-guide-close:hover{background:var(--ib-panel2,var(--ib-hover,rgba(15,23,42,.08)));color:var(--ib-text,#171d1a)}
.ib-reagents-guide-title{margin:0 0 8px;font-size:18px;font-weight:600;line-height:1.4;color:var(--ib-text,#171d1a)}
.ib-reagents-guide-body{margin:0;font-size:13.5px;line-height:1.7;color:var(--ib-soft,#475569)}
.ib-reagents-guide-dots{display:flex;align-items:center;gap:6px;margin:18px 0 14px}
.ib-reagents-guide-dot{width:7px;height:7px;border-radius:999px;background:var(--ib-line,#cbd5e1);transition:width .2s ease,background .2s ease}
.ib-reagents-guide-dot[data-active=true]{width:22px;background:var(--ib-accent,#0b6b50)}
.ib-reagents-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-reagents-guide-skip{border:0;border-radius:999px;background:transparent;color:var(--ib-soft,#64748b);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:8px 10px}
.ib-reagents-guide-skip:hover{background:var(--ib-panel,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-reagents-guide-actions{display:flex;align-items:center;gap:8px}
.ib-reagents-guide-btn{border:0;border-radius:999px;background:var(--ib-panel2,var(--ib-panel,#f1f5f9));color:var(--ib-text,#171d1a);font:inherit;font-size:13.5px;font-weight:500;height:38px;padding:0 18px;cursor:pointer;white-space:nowrap}
.ib-reagents-guide-btn:hover:not(:disabled){background:var(--ib-line,#e2e8f0);color:var(--ib-text,#171d1a)}
.ib-reagents-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#0b6b50));color:var(--ib-fill-ink,#fff);font-weight:600}
.ib-reagents-guide-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,#fff 8%,var(--ib-fill,var(--ib-accent,#0b6b50)));color:var(--ib-fill-ink,#fff)}
.ib-reagents-guide-btn:focus-visible,.ib-reagents-guide-close:focus-visible,.ib-reagents-guide-skip:focus-visible{outline:3px solid var(--ib-accent,#0b6b50);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.ib-reagents-guide-backdrop,.ib-reagents-guide-spotlight,.ib-reagents-guide-card,.ib-reagents-guide-dot{transition:none}}
`;
