export const nmrProgressCss = `
.ib-nmr-progress{--ib-np-line:var(--ib-line,#d8e0e8);--ib-np-ink:var(--ib-text,#17242f);--ib-np-muted:var(--ib-muted,#5b6b7c);--ib-np-bg:var(--ib-bg,#ffffff);--ib-np-card:var(--ib-panel,#f1f5f9);--ib-np-run:var(--ib-accent,#0b6b50);--ib-np-warn:#b45309;--ib-np-danger:var(--ib-red,#b91c1c);display:flex;flex-direction:column;gap:10px;margin:0 0 12px;padding:14px 16px;border:0;border-radius:18px;background:var(--ib-panel,#f1f5f9);font-size:12px;color:var(--ib-np-ink)}
.ib-nmr-progress[data-variant=detail]{margin:0;padding:12px 14px;background:var(--ib-panel2,var(--ib-panel,#eaefec));border-radius:16px}
.ib-nmr-progress-head{display:flex;align-items:center;gap:8px}
.ib-nmr-progress-head b{font-size:13px;font-weight:600;color:var(--ib-np-ink)}
.ib-nmr-progress-head small{margin-left:auto;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-list{display:flex;flex-direction:column;gap:8px;min-width:0}
.ib-nmr-progress-item{display:flex;flex-direction:column;gap:7px;min-width:0;padding:11px 12px;border:0;border-radius:14px;background:var(--ib-bg,#ffffff);color:var(--ib-np-ink)}
.ib-nmr-progress-item[data-state=failed]{background:color-mix(in srgb,var(--ib-np-danger) 8%,var(--ib-bg,#ffffff))}
.ib-nmr-progress-item[data-liveness=stalled]{background:color-mix(in srgb,var(--ib-np-warn) 10%,var(--ib-bg,#ffffff))}
.ib-nmr-progress-row{display:flex;align-items:center;gap:6px;min-width:0}
.ib-nmr-progress-title{flex:1;min-width:0;font-weight:600;color:var(--ib-np-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-kind{flex:none;color:var(--ib-np-muted);font-size:10.5px;border:0;border-radius:999px;padding:2px 8px;background:var(--ib-np-card)}
.ib-nmr-progress-chip{flex:none;font-size:10.5px;font-weight:600;border-radius:999px;padding:3px 9px;background:var(--ib-np-card);color:var(--ib-np-muted)}
.ib-nmr-progress-chip[data-tone=run]{background:var(--ib-accent-soft,color-mix(in srgb,var(--ib-np-run) 14%,#fff));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-chip[data-tone=warn]{background:color-mix(in srgb,var(--ib-np-warn) 16%,var(--ib-np-bg));color:var(--ib-np-warn)}
.ib-nmr-progress-chip[data-tone=danger]{background:color-mix(in srgb,var(--ib-np-danger) 14%,var(--ib-np-bg));color:var(--ib-np-danger)}
.ib-nmr-progress-chip[data-tone=ok]{background:var(--ib-accent-soft,color-mix(in srgb,var(--ib-np-run) 14%,#fff));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-meta{display:flex;align-items:center;gap:8px;min-width:0;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-stage{flex:1;min-width:0;color:var(--ib-np-ink)}
.ib-nmr-progress-bar{height:6px;border-radius:999px;background:color-mix(in srgb,var(--ib-np-ink) 10%,var(--ib-np-bg));overflow:hidden;position:relative}
.ib-nmr-progress-bar>i{display:block;height:100%;background:var(--ib-np-run);border-radius:999px;transition:width .3s cubic-bezier(0.2,0,0,1)}
.ib-nmr-progress-bar[data-indeterminate=true]>i{width:38%;animation:ib-nmr-progress-indeterminate 1.2s ease-in-out infinite}
@keyframes ib-nmr-progress-indeterminate{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
.ib-nmr-progress-error{color:var(--ib-np-danger);font-size:11.5px;line-height:1.45;word-break:break-word}
.ib-nmr-progress-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-nmr-progress-btn{appearance:none;border:0;background:var(--ib-np-card);color:var(--ib-np-ink);border-radius:9999px;padding:4px 12px;font:inherit;font-size:11.5px;font-weight:500;line-height:18px;cursor:pointer;transition:background .15s cubic-bezier(0.2,0,0,1),color .15s cubic-bezier(0.2,0,0,1)}
.ib-nmr-progress-btn:hover:enabled{background:color-mix(in srgb,var(--ib-np-ink) 8%,var(--ib-np-card));color:var(--ib-accent-ink,var(--ib-np-run))}
.ib-nmr-progress-btn:focus-visible{outline:3px solid var(--ib-np-run);outline-offset:2px}
.ib-nmr-progress-btn:disabled{background:color-mix(in srgb,var(--ib-np-ink) 10%,transparent);color:color-mix(in srgb,var(--ib-np-ink) 38%,transparent);opacity:1;cursor:not-allowed}
`;
