export const nmrProgressCss = `
.ib-nmr-progress{--ib-np-line:var(--ib-line,#d8e0e8);--ib-np-ink:var(--ib-text,#17242f);--ib-np-muted:var(--ib-muted,#5b6b7c);--ib-np-bg:var(--ib-panel,#ffffff);--ib-np-card:color-mix(in srgb,var(--ib-np-bg) 96%,var(--ib-np-ink) 4%);--ib-np-run:#1f7a53;--ib-np-warn:#b45309;--ib-np-danger:#b91c1c;display:flex;flex-direction:column;gap:8px;margin:0 0 12px;padding:10px 12px;border:1px solid var(--ib-np-line);border-radius:10px;background:var(--ib-np-bg);font-size:12px;color:var(--ib-np-ink)}
.ib-nmr-progress[data-variant=detail]{margin:10px 0 0;padding:10px;background:var(--ib-np-card);border-radius:10px}
.ib-nmr-progress-head{display:flex;align-items:center;gap:8px}
.ib-nmr-progress-head b{font-size:12.5px;color:var(--ib-np-ink)}
.ib-nmr-progress-head small{margin-left:auto;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-list{display:flex;flex-direction:column;gap:8px;min-width:0}
.ib-nmr-progress-item{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px 10px;border:1px solid var(--ib-np-line);border-radius:8px;background:var(--ib-np-bg);color:var(--ib-np-ink)}
.ib-nmr-progress-item[data-state=failed]{border-color:color-mix(in srgb,var(--ib-np-danger) 40%,var(--ib-np-line))}
.ib-nmr-progress-item[data-liveness=stalled]{border-color:color-mix(in srgb,var(--ib-np-warn) 48%,var(--ib-np-line))}
.ib-nmr-progress-row{display:flex;align-items:center;gap:6px;min-width:0}
.ib-nmr-progress-title{flex:1;min-width:0;font-weight:600;color:var(--ib-np-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-kind{flex:none;color:var(--ib-np-muted);font-size:10.5px;border:1px solid var(--ib-np-line);border-radius:999px;padding:1px 7px;background:var(--ib-np-card)}
.ib-nmr-progress-chip{flex:none;font-size:10.5px;font-weight:600;border-radius:999px;padding:1px 8px;background:color-mix(in srgb,var(--ib-np-ink) 8%,var(--ib-np-bg));color:var(--ib-np-muted)}
.ib-nmr-progress-chip[data-tone=run]{background:color-mix(in srgb,var(--ib-np-run) 14%,var(--ib-np-bg));color:var(--ib-np-run)}
.ib-nmr-progress-chip[data-tone=warn]{background:color-mix(in srgb,var(--ib-np-warn) 16%,var(--ib-np-bg));color:var(--ib-np-warn)}
.ib-nmr-progress-chip[data-tone=danger]{background:color-mix(in srgb,var(--ib-np-danger) 14%,var(--ib-np-bg));color:var(--ib-np-danger)}
.ib-nmr-progress-chip[data-tone=ok]{background:color-mix(in srgb,var(--ib-np-run) 14%,var(--ib-np-bg));color:var(--ib-np-run)}
.ib-nmr-progress-meta{display:flex;align-items:center;gap:8px;min-width:0;color:var(--ib-np-muted);font-size:11.5px}
.ib-nmr-progress-meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-nmr-progress-stage{flex:1;min-width:0;color:var(--ib-np-ink)}
.ib-nmr-progress-bar{height:5px;border-radius:999px;background:color-mix(in srgb,var(--ib-np-ink) 10%,var(--ib-np-bg));overflow:hidden;position:relative}
.ib-nmr-progress-bar>i{display:block;height:100%;background:var(--ib-np-run);border-radius:999px;transition:width .3s ease}
.ib-nmr-progress-bar[data-indeterminate=true]>i{width:38%;animation:ib-nmr-progress-indeterminate 1.2s ease-in-out infinite}
@keyframes ib-nmr-progress-indeterminate{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
.ib-nmr-progress-error{color:var(--ib-np-danger);font-size:11.5px;line-height:1.45;word-break:break-word}
.ib-nmr-progress-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-nmr-progress-btn{appearance:none;border:1px solid var(--ib-np-line);background:var(--ib-np-bg);color:var(--ib-np-ink);border-radius:7px;padding:3px 10px;font:inherit;font-size:11.5px;line-height:18px;cursor:pointer}
.ib-nmr-progress-btn:hover:enabled{border-color:var(--ib-np-run);color:var(--ib-np-run)}
.ib-nmr-progress-btn:disabled{opacity:.55;cursor:default}
`;
