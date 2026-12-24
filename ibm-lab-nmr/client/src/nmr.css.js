const m3FoundationCss = `
.ib-md3{
--m3-surface:var(--ib-bg,#F7FAF8);
--m3-surface-lowest:var(--ib-bg,#FFFFFF);
--m3-surface-low:var(--ib-panel,#F0F5F2);
--m3-surface-container-low:color-mix(in srgb,var(--ib-text,#171D1A) 4%,var(--ib-bg,#FFFFFF));
--m3-surface-container:var(--ib-panel2,#EAEFEC);
--m3-surface-container-high:color-mix(in srgb,var(--ib-text,#171D1A) 8%,var(--ib-bg,#FFFFFF));
--m3-surface-high:color-mix(in srgb,var(--ib-text,#171D1A) 12%,var(--ib-bg,#FFFFFF));
--m3-surface-highest:color-mix(in srgb,var(--ib-text,#171D1A) 16%,var(--ib-bg,#FFFFFF));
--m3-on-surface:var(--ib-text,#171D1A);
--m3-on-surface-variant:var(--ib-soft,var(--ib-muted,#404944));
--m3-outline:var(--ib-muted,#707974);
--m3-outline-variant:var(--ib-line,#D5DBD8);
--m3-primary:var(--ib-accent,#0B6B50);
--m3-on-primary:#FFFFFF;
--m3-primary-container:var(--ib-accent-soft,#C4EEDD);
--m3-on-primary-container:var(--ib-accent-ink,#002116);
--m3-secondary-container:color-mix(in srgb,var(--ib-accent,#0B6B50) 11%,var(--ib-bg,#FFFFFF));
--m3-on-secondary-container:var(--ib-accent-ink,var(--ib-text,#0D1F18));
--m3-error:var(--ib-red,#BA1A1A);
--m3-on-error:#FFFFFF;
--m3-error-container:color-mix(in srgb,var(--ib-red,#BA1A1A) 12%,var(--ib-bg,#FFFFFF));
--m3-on-error-container:var(--ib-red,#BA1A1A);
--m3-warning:color-mix(in srgb,#F59E0B 70%,var(--ib-text,#171D1A));
--m3-warning-container:color-mix(in srgb,#F59E0B 16%,var(--ib-bg,#FFFFFF));
--m3-on-warning-container:color-mix(in srgb,#F59E0B 62%,var(--ib-text,#171D1A));
--m3-success:color-mix(in srgb,#15803D 72%,var(--ib-text,#171D1A));
--m3-success-container:color-mix(in srgb,#15803D 14%,var(--ib-bg,#FFFFFF));
--m3-on-success-container:color-mix(in srgb,#15803D 62%,var(--ib-text,#171D1A));
--m3-state-hover:8%;
--m3-state-focus:10%;
--m3-state-pressed:10%;
--m3-elevation-1:0 1px 2px rgba(0,0,0,.3),0 1px 3px 1px rgba(0,0,0,.15);
--m3-elevation-3:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3);
--m3-ease:cubic-bezier(0.2,0,0,1);
color:var(--m3-on-surface);
font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;
}
.ib-md3 *,.ib-md3 *::before,.ib-md3 *::after{box-sizing:border-box}
.ib-md3 :focus-visible:not(input):not(textarea){outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3 input[type=checkbox]:focus-visible,.ib-md3 input[type=radio]:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-md3-btn{appearance:none;height:40px;padding:0 22px;border:0;border-radius:9999px;font:500 14px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease,box-shadow .15s ease;flex:none}
.ib-md3-btn-filled{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-md3-btn-filled:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3-btn-filled:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3-btn-filled:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3-btn-tonal{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-md3-btn-tonal:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-btn-tonal:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-btn-tonal:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-btn-outlined{background:transparent;color:var(--m3-primary);box-shadow:inset 0 0 0 1px var(--m3-outline-variant)}
.ib-md3-btn-outlined:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-outlined:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-outlined:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-text{background:transparent;color:var(--m3-primary);padding:0 16px}
.ib-md3-btn-text:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-md3-btn-text:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-focus),transparent)}
.ib-md3-btn-text:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-md3-btn-danger{background:transparent;color:var(--m3-error);padding:0 14px}
.ib-md3-btn-danger:hover:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-hover),transparent)}
.ib-md3-btn-danger:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-focus),transparent)}
.ib-md3-btn-danger:active:not(:disabled){background:color-mix(in srgb,var(--m3-error) var(--m3-state-pressed),transparent)}
.ib-md3-btn-sm{height:32px;padding:0 14px;font-size:12.5px}
.ib-md3-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);box-shadow:none;cursor:not-allowed}
.ib-md3-btn-text:disabled,.ib-md3-btn-danger:disabled{background:transparent}
.ib-md3-btn-outlined:disabled{background:transparent;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--m3-on-surface) 12%,transparent)}
.ib-md3-icon-btn{appearance:none;width:38px;height:38px;padding:0;border:0;border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s ease,color .15s ease;flex:none}
.ib-md3-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-icon-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-icon-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-icon-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip{appearance:none;min-height:32px;padding:4px 14px;border:1px solid var(--m3-outline-variant);border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;max-width:100%;transition:background .15s ease,border-color .15s ease,color .15s ease}
.ib-md3-chip:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-chip:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-chip:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-chip[aria-pressed=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-color:transparent;font-weight:600}
.ib-md3-chip[aria-pressed=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3-chip:disabled{background:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip span{font-size:11.5px;font-weight:600;padding:1px 7px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-md3-chip[aria-pressed=true] span{background:color-mix(in srgb,var(--m3-on-secondary-container) 12%,transparent);color:var(--m3-on-secondary-container)}
.ib-md3.ib-md3 .ib-btn,.ib-md3.ib-md3 .ib-act{min-width:0;height:36px;padding:0 16px;border-radius:9999px;border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font:500 13px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:6px;box-shadow:none;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease}
.ib-md3.ib-md3 .ib-btn:hover:enabled,.ib-md3.ib-md3 .ib-act:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:focus-visible:enabled,.ib-md3.ib-md3 .ib-act:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn:active:enabled,.ib-md3.ib-md3 .ib-act:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-md3.ib-md3 .ib-btn[data-primary],.ib-md3.ib-md3 .ib-btn[data-primary=true],.ib-md3.ib-md3 .ib-act[data-kind=accent]{background:var(--m3-primary);color:var(--m3-on-primary);border-color:transparent}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:hover:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:focus-visible:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-md3.ib-md3 .ib-btn[data-primary=true]:active:enabled,.ib-md3.ib-md3 .ib-act[data-kind=accent]:active:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-md3.ib-md3 .ib-act[data-kind=danger]{background:var(--m3-error);color:var(--m3-on-error);border-color:transparent}
.ib-md3.ib-md3 .ib-btn:disabled,.ib-md3.ib-md3 .ib-act:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]),.ib-md3.ib-md3 textarea{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;outline:none;box-sizing:border-box;transition:border-color .15s ease,box-shadow .15s ease}
.ib-md3.ib-md3 select{min-height:40px;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:400 13.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;box-sizing:border-box;transition:border-color .15s ease}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):hover:not(:disabled),.ib-md3.ib-md3 textarea:hover:not(:disabled),.ib-md3.ib-md3 select:hover:not(:disabled){border-color:var(--m3-on-surface)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):focus,.ib-md3.ib-md3 textarea:focus{border-color:var(--m3-primary);box-shadow:0 0 0 2px var(--m3-primary)}
.ib-md3.ib-md3 input:not([type=checkbox]):not([type=radio]):not([type=search]):disabled,.ib-md3.ib-md3 textarea:disabled,.ib-md3.ib-md3 select:disabled{border-color:color-mix(in srgb,var(--m3-on-surface) 12%,transparent);background:color-mix(in srgb,var(--m3-on-surface) 4%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3.ib-md3 input[type=checkbox],.ib-md3.ib-md3 input[type=radio]{accent-color:var(--m3-primary);width:16px;height:16px}
.ib-md3.ib-md3 .ib-error{background:var(--m3-error-container);color:var(--m3-on-error-container);border:0;border-radius:14px;padding:12px 16px;font-size:13.5px;line-height:1.5}
.ib-md3.ib-md3 .ib-lit-empty{background:var(--m3-surface-low);border:0;border-radius:22px;padding:44px 24px;color:var(--m3-on-surface-variant);font-size:14px;line-height:1.6;text-align:center}
`;

export const nmrCss=m3FoundationCss+`
.ib-overlay .ib-nmr-panel{container-type:inline-size;min-height:100%;box-sizing:border-box;padding:4px 0 28px;position:relative;display:flex;flex-direction:column;gap:14px;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-panel[data-dragging=true]{outline:2px dashed var(--m3-primary);outline-offset:8px;border-radius:24px;background:color-mix(in srgb,var(--m3-primary-container) 25%,transparent)}
.ib-overlay .ib-nmr-panel .ib-group-head{display:flex;align-items:center;gap:10px;margin:0 0 4px;flex-wrap:wrap}
.ib-overlay .ib-nmr-panel .ib-group-head h3{margin:0;font-size:20px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-panel .ib-group-count{font-size:12.5px;color:var(--m3-on-surface-variant);padding:3px 10px;border-radius:999px;background:var(--m3-surface-container)}
.ib-overlay .ib-nmr-panel .ib-literature-drop-label{border:0;border-radius:16px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);padding:12px 16px;font-size:13.5px;font-weight:500}
.ib-overlay .ib-nmr-panel .ib-muted{font-size:13px;color:var(--m3-on-surface-variant);margin:0;line-height:1.55}

.ib-nmr-main-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}
.ib-nmr-main-actions .ib-btn{font-size:13px!important;white-space:nowrap}

/* 工作台与条目卡片 */
.ib-overlay .ib-nmr-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,460px);gap:20px;align-items:start}
.ib-overlay .ib-nmr-workbench[data-has-detail=false]{grid-template-columns:minmax(0,1fr)}
.ib-overlay .ib-nmr-catalog{min-width:0}
.ib-overlay .ib-nmr-list{display:grid;gap:10px;margin-top:2px;container-type:inline-size}
.ib-overlay .ib-nmr-entry{position:relative;display:grid;grid-template-columns:132px minmax(0,1fr);align-items:center;gap:16px;padding:14px 16px;border:1px solid var(--m3-outline-variant);border-radius:20px;background:var(--m3-surface);box-shadow:none;cursor:pointer;transition:border-color .18s ease,box-shadow .18s ease,background .18s ease}
.ib-overlay .ib-nmr-entry:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface));box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-nmr-entry:active{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),var(--m3-surface))}
.ib-overlay .ib-nmr-entry:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-overlay .ib-nmr-entry[data-selected=true]{border-color:var(--m3-primary);background:color-mix(in srgb,var(--m3-primary-container) 26%,var(--m3-surface));box-shadow:0 0 0 1px var(--m3-primary)}
.ib-overlay .ib-nmr-attention-badge{position:absolute;top:10px;left:10px;z-index:2;width:20px;height:20px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;line-height:1;color:var(--m3-on-error);box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-nmr-attention-badge[data-tone=warn]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-overlay .ib-nmr-attention-badge[data-tone=danger]{background:var(--m3-error);color:var(--m3-on-error)}

.ib-overlay .ib-nmr-molecule{display:grid;place-items:center;min-width:0;min-height:92px;max-height:130px;padding:10px;background:#FFFFFF;border:1px solid color-mix(in srgb,var(--m3-outline-variant) 60%,transparent);border-radius:14px;color:var(--m3-on-surface-variant);font-size:12.5px;text-align:center;overflow:hidden;box-sizing:border-box}
.ib-overlay .ib-nmr-molecule img{display:block;max-width:100%;max-height:112px;object-fit:contain}
.ib-overlay .ib-nmr-identity{display:grid;gap:8px;min-width:0;overflow-wrap:anywhere}
.ib-overlay .ib-nmr-identity-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0}
.ib-overlay .ib-nmr-identity-head b{font-size:15.5px;font-weight:600;line-height:1.4;color:var(--m3-on-surface);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ib-overlay .ib-nmr-identity-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font-size:12.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-status-chip{flex:none;margin-left:auto;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);white-space:nowrap}
.ib-overlay .ib-nmr-status-chip[data-status=completed]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-nmr-status-chip[data-status=running],.ib-overlay .ib-nmr-status-chip[data-status=queued]{background:color-mix(in srgb,var(--m3-primary) 16%,var(--m3-surface));color:var(--m3-primary)}
.ib-overlay .ib-nmr-status-chip[data-status=failed]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-overlay .ib-nmr-inline-progress{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--m3-primary)}
.ib-overlay .ib-nmr-date{color:var(--m3-on-surface-variant);font-size:12px;line-height:1.4}

/* 详情侧栏 */
.ib-overlay .ib-nmr-detail{position:sticky;top:0;display:flex;flex-direction:column;gap:12px;padding:18px;border:0;border-radius:24px;background:var(--m3-surface-low);max-height:calc(100vh - 170px);overflow-y:auto;box-sizing:border-box}
.ib-overlay .ib-nmr-detail-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-overlay .ib-nmr-detail-head h2{margin:0;font-size:14px;font-weight:600;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-detail-head-right{display:flex;align-items:center;gap:8px;margin-left:auto}
.ib-overlay .ib-nmr-detail-head-right .ib-nmr-status-chip{margin-left:0}
.ib-overlay .ib-nmr-head-folder-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--m3-on-surface-variant);cursor:pointer;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-head-folder-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-head-folder-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-overlay .ib-nmr-detail-lead{display:flex;flex-direction:column;gap:8px}
.ib-overlay .ib-nmr-detail-lead h3{margin:0;font-size:19px;font-weight:600;line-height:1.4;color:var(--m3-on-surface);overflow-wrap:anywhere}
.ib-overlay .ib-nmr-detail-meta{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:12.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-detail-meta span{padding:3px 9px;border-radius:999px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-nmr-detail-meta time{align-self:center}
.ib-overlay .ib-nmr-detail-summary{margin:4px 0 0;padding:10px 12px;border-radius:12px;background:var(--m3-secondary-container);font-size:12.5px;line-height:1.6;color:var(--m3-on-secondary-container)}
.ib-overlay .ib-nmr-detail-primary{width:100%;justify-content:center}

.ib-overlay .ib-nmr-detail-section{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:18px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-nmr-detail-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-overlay .ib-nmr-detail-section-head b{font-size:13.5px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-mini-link{border:0;background:transparent;color:var(--m3-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;padding:4px 10px;border-radius:999px}
.ib-overlay .ib-nmr-mini-link:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-mini-link:active:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-detail-card{cursor:pointer;border-radius:14px;overflow:hidden}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule{min-height:150px;max-height:220px}
.ib-overlay .ib-nmr-detail-card .ib-nmr-molecule img{max-height:196px}

.ib-overlay .ib-nmr-spectrum-preview{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:180px;border:1px solid color-mix(in srgb,var(--m3-outline-variant) 55%,transparent);border-radius:14px;background:#FFFFFF;overflow:hidden;color:var(--m3-on-surface-variant);font-size:12.5px;text-align:center;padding:12px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview[data-state=loaded]{padding:0;min-height:240px}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true]{flex:1;min-height:0;border:0;border-radius:0;padding:0}
.ib-overlay .ib-nmr-spectrum-preview img{display:block;width:100%;height:auto;max-height:320px;object-fit:contain;background:#FFFFFF}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] img{max-height:100%;height:100%;padding:16px;box-sizing:border-box}
.ib-overlay .ib-nmr-spectrum-preview iframe{display:block;width:100%;height:280px;border:0;background:#FFFFFF}
.ib-overlay .ib-nmr-spectrum-preview[data-large=true] iframe{height:100%;flex:1}

.ib-overlay .ib-nmr-detail-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.ib-overlay .ib-nmr-detail-btn{display:inline-flex;align-items:center;gap:8px;padding:10px 12px;border:0;border-radius:14px;background:var(--m3-surface-low);color:var(--m3-on-surface-variant);font:inherit;font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;min-width:0;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-detail-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-overlay .ib-nmr-detail-btn svg{flex:none}
.ib-overlay .ib-nmr-detail-btn[data-ready=true]{color:var(--m3-primary);background:var(--m3-secondary-container)}
.ib-overlay .ib-nmr-detail-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),var(--m3-surface-low))}
.ib-overlay .ib-nmr-detail-btn[data-ready=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-overlay .ib-nmr-detail-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),var(--m3-surface-low))}
.ib-overlay .ib-nmr-detail-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}

.ib-overlay .ib-nmr-analysis{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:9999px;background:var(--m3-primary);color:var(--m3-on-primary);padding:12px 20px;font:inherit;font-size:14px;font-weight:500;cursor:pointer;box-shadow:none;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-nmr-analysis:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-focus),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-overlay .ib-nmr-analysis[data-active=true]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-nmr-analysis[data-active=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary-container) var(--m3-state-hover),var(--m3-primary-container))}
.ib-overlay .ib-nmr-analysis[data-active=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary-container) var(--m3-state-pressed),var(--m3-primary-container))}
.ib-overlay .ib-nmr-analysis:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:wait}
.ib-overlay .ib-nmr-working{display:flex;align-items:center;gap:10px;color:var(--m3-on-surface-variant);padding:14px 0}

/* 对话框与表单 */
.ib-overlay.ib-nmr-modal-backdrop{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(15,23,42,.45);backdrop-filter:blur(3px);padding:24px;box-sizing:border-box}
.ib-overlay .ib-nmr-form{width:min(860px,100%);max-height:calc(100vh - 48px);overflow:auto;background:var(--m3-surface-container-high);color:var(--m3-on-surface);border:0;border-radius:28px;padding:28px;box-sizing:border-box;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-nmr-form h3{margin:0 0 18px;font-size:21px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-form p{font-size:13.5px;line-height:1.6;margin:0 0 12px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-form details{margin-bottom:14px;padding:12px 14px;border-radius:16px;background:var(--m3-surface-low)}
.ib-overlay .ib-nmr-form summary{cursor:pointer;font-size:13.5px;font-weight:500;color:var(--m3-primary)}
.ib-overlay .ib-nmr-form details[open] summary{margin-bottom:12px}

.ib-overlay .ib-nmr-input-zones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-bottom:20px}
.ib-overlay .ib-nmr-input-zone{display:flex;flex-direction:column;align-items:stretch;min-width:0;border:2px dashed var(--m3-outline);border-radius:22px;background:var(--m3-surface-low);overflow:hidden;transition:border-color .2s ease,background .2s ease}
.ib-overlay .ib-nmr-input-zone:is([data-selected=true],[data-dragging=true]){border-color:var(--m3-primary);border-style:solid;background:color-mix(in srgb,var(--m3-primary-container) 30%,var(--m3-surface-lowest))}
.ib-overlay .ib-nmr-input-zone[data-dragging=true]{box-shadow:inset 0 0 0 2px var(--m3-primary)}
.ib-overlay .ib-nmr-input-pick{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;min-height:210px;padding:24px 18px 14px;border:0;background:transparent;color:var(--m3-on-surface);cursor:pointer;font:inherit;text-align:center}
.ib-overlay .ib-nmr-input-pick:hover:enabled{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-overlay .ib-nmr-input-pick:active:enabled{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-nmr-pick-icon{width:52px;height:52px;border-radius:16px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:grid;place-items:center;margin-bottom:4px}
.ib-overlay .ib-nmr-input-pick b{font-size:16px;font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-input-name{font-size:13px;line-height:1.5;overflow-wrap:anywhere;max-width:100%;color:var(--m3-primary);font-weight:500}
.ib-overlay .ib-nmr-input-pick small{color:var(--m3-on-surface-variant);font-size:12px;line-height:1.5}
.ib-overlay .ib-nmr-draw-button{align-self:center;margin:0 16px 16px}
.ib-overlay .ib-nmr-input-zone input[hidden]{display:none}
.ib-overlay .ib-nmr-input-progress{margin-right:auto;color:var(--m3-on-surface-variant);font-size:12.5px;align-self:center}
.ib-overlay .ib-nmr-more-inputs{margin-top:4px}
.ib-overlay .ib-nmr-more-inputs summary{color:var(--m3-primary);font-size:14px;margin-bottom:12px;cursor:pointer}
.ib-overlay .ib-nmr-form .ib-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:16px}
.ib-overlay .ib-nmr-form .ib-field{display:grid;gap:6px;min-width:0;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-form .ib-field>span{font-weight:500}
.ib-overlay .ib-nmr-form :is(input:not([type=checkbox]),textarea,select){width:100%;box-sizing:border-box;min-width:0;font-size:14px!important;padding:9px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface)}
.ib-overlay .ib-nmr-form textarea{min-height:96px;resize:vertical;margin-top:2px}
.ib-overlay .ib-nmr-form .ib-form-foot{display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap;margin:20px -28px -28px;padding:14px 28px;background:transparent;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent);position:sticky;bottom:0}
.ib-overlay .ib-nmr-form .ib-form-foot>span:first-child{margin-right:auto}

.ib-overlay .ib-nmr-preview{display:flex;flex-direction:column;width:min(1100px,100%);height:min(850px,calc(100vh - 48px));background:var(--m3-surface-container-high);color:var(--m3-on-surface);border:0;border-radius:28px;overflow:hidden;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-nmr-preview header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 24px;border-bottom:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent);font-size:17px;background:transparent}
.ib-overlay .ib-nmr-preview header b{font-weight:600;overflow-wrap:anywhere}
.ib-overlay .ib-nmr-preview iframe{flex:1;min-height:0;width:100%;border:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule{flex:1;max-height:none;min-height:0;border-radius:0;border:0}
.ib-overlay .ib-nmr-preview .ib-nmr-molecule[data-large] img{width:100%;height:100%;max-height:100%;max-width:100%;object-fit:contain;padding:30px;box-sizing:border-box}
.ib-overlay.ib-nmr-drawing{position:fixed;inset:0;z-index:9500;background:transparent;pointer-events:none}
.ib-nmr-drawing>*{pointer-events:auto}

/* 模拟设置与删除 */
.ib-overlay .ib-nmr-form.ib-nmr-simulation{width:min(1280px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-sim-settings{width:min(540px,100%)}
.ib-overlay .ib-nmr-form.ib-nmr-delete-dialog{width:min(540px,100%)}
.ib-overlay .ib-nmr-delete-options{display:grid;gap:10px;margin:14px 0;padding:14px;border-radius:16px;background:var(--m3-surface-low)}
.ib-overlay .ib-nmr-delete-options label{display:flex;align-items:center;gap:10px;font-size:13.5px;color:var(--m3-on-surface);cursor:pointer}
.ib-overlay .ib-nmr-delete-options input[type=checkbox]{width:16px;flex:none}
.ib-overlay .ib-nmr-sim-settings label:has(>input[type=checkbox]){display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--m3-on-surface);padding:6px 0}
.ib-overlay .ib-nmr-sim-settings input[type=checkbox]{width:16px;accent-color:var(--m3-primary)}
.ib-overlay .ib-nmr-sim-settings details summary{margin-bottom:0}
.ib-overlay .ib-nmr-sim-structure{width:100%;height:180px;object-fit:contain;background:#FFFFFF;border-radius:12px}
.ib-overlay .ib-nmr-sim-layout{display:grid;grid-template-columns:minmax(270px,340px) minmax(0,1fr);gap:24px}
.ib-overlay .ib-nmr-sim-result{min-width:0;overflow:auto}
.ib-overlay .ib-nmr-sim-spectrum{width:100%;background:#FFFFFF;border-radius:12px}
.ib-overlay .ib-nmr-sim-exports{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
.ib-overlay .ib-nmr-sim-result table{width:100%;border-collapse:collapse;font-size:13px}
.ib-overlay .ib-nmr-sim-result td,.ib-overlay .ib-nmr-sim-result th{padding:8px 10px;border-bottom:1px solid var(--m3-outline-variant);text-align:left}
@media(max-width:800px){.ib-overlay .ib-nmr-sim-layout{grid-template-columns:1fr}}

/* Mnova 状态与诊断弹层 */
.ib-nmr-mnova-status{display:flex;align-items:flex-start;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:14px 16px;border:0;border-radius:18px;background:var(--m3-surface-low);color:var(--m3-on-surface)}
.ib-nmr-mnova-status[data-state=ready]{background:var(--m3-success-container);color:var(--m3-on-success-container)}
.ib-nmr-mnova-status[data-state=partial]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-nmr-mnova-status[data-state=degraded]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-nmr-mnova-dot{width:9px;height:9px;border-radius:50%;background:var(--m3-outline);margin-top:5px;flex:none}
.ib-nmr-mnova-status[data-state=ready] .ib-nmr-mnova-dot{background:var(--m3-success)}
.ib-nmr-mnova-status[data-state=partial] .ib-nmr-mnova-dot{background:var(--m3-warning)}
.ib-nmr-mnova-status[data-state=degraded] .ib-nmr-mnova-dot{background:var(--m3-error)}
.ib-nmr-mnova-status[data-state=loading] .ib-nmr-mnova-dot{background:var(--m3-primary)}
.ib-nmr-mnova-copy{display:flex;flex-direction:column;gap:3px;min-width:200px;flex:1}
.ib-nmr-mnova-copy b{font-size:13.5px;font-weight:600;color:var(--m3-on-surface)}
.ib-nmr-mnova-copy span{font-size:12.5px;line-height:1.55;color:var(--m3-on-surface-variant)}
.ib-nmr-mnova-help{flex-basis:100%;font-size:12.5px;line-height:1.6;color:var(--m3-on-surface)}
.ib-nmr-mnova-help summary{cursor:pointer;font-weight:600}
.ib-nmr-mnova-help ul,.ib-nmr-mnova-help ol{margin:6px 0 0 18px;padding:0}
.ib-nmr-mnova-help li+li{margin-top:4px}
.ib-nmr-mnova-help li[data-severity=error]{color:var(--m3-error);font-weight:600}
.ib-nmr-mnova-help li[data-severity=warning]{color:var(--m3-warning);font-weight:600}
.ib-nmr-mnova-status .ib-act{border-radius:999px}

.ib-nmr-diag-wrap{position:relative;display:inline-block}
.ib-nmr-diag-btn[data-tone=ready]{color:var(--m3-primary)}
.ib-nmr-diag-btn[data-tone=warn]{color:var(--m3-warning)}
.ib-nmr-diag-btn[data-tone=danger]{color:var(--m3-error)}
.ib-nmr-diag-popover{position:absolute;top:calc(100% + 8px);right:0;z-index:60;width:364px;max-width:85vw;padding:20px;border:0;border-radius:22px;background:var(--m3-surface-container-low);color:var(--m3-on-surface);box-shadow:var(--m3-elevation-3);white-space:normal;font-size:13.5px;line-height:1.55;text-align:left}
.ib-nmr-diag-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.ib-nmr-diag-head b{font-size:15px;font-weight:600;color:var(--m3-on-surface)}
.ib-nmr-diag-close{width:30px;height:30px;border:0;background:transparent;color:var(--m3-on-surface-variant);cursor:pointer;font-size:18px;line-height:1;padding:0;border-radius:999px;transition:background .15s ease}
.ib-nmr-diag-close:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-nmr-diag-status{display:flex;align-items:flex-start;gap:8px;font-weight:600;color:var(--m3-on-surface);margin-bottom:6px}
.ib-nmr-diag-status[data-state=ready] .ib-nmr-mnova-dot{background:var(--m3-success)}
.ib-nmr-diag-status[data-state=partial] .ib-nmr-mnova-dot{background:var(--m3-warning)}
.ib-nmr-diag-status[data-state=degraded] .ib-nmr-mnova-dot,.ib-nmr-diag-status[data-state=unknown] .ib-nmr-mnova-dot{background:var(--m3-error)}
.ib-nmr-diag-status[data-state=loading] .ib-nmr-mnova-dot{background:var(--m3-primary)}
.ib-nmr-diag-detail{margin:0 0 8px;font-size:12.5px;color:var(--m3-on-surface-variant);overflow-wrap:anywhere}
.ib-nmr-diag-issues,.ib-nmr-diag-guidance{margin:6px 0 10px 18px;padding:0;font-size:12.5px;line-height:1.55}
.ib-nmr-diag-issues li+li,.ib-nmr-diag-guidance li+li{margin-top:4px}
.ib-nmr-diag-issues li[data-severity=error]{color:var(--m3-error);font-weight:600}
.ib-nmr-diag-issues li[data-severity=warning]{color:var(--m3-warning);font-weight:600}
.ib-nmr-diag-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px}
.ib-nmr-diag-popover .ib-btn{height:34px;padding:0 14px;border:0;border-radius:999px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-size:12.5px;cursor:pointer}
.ib-nmr-diag-popover .ib-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary)}

/* 期刊格式与科研助手对话框 */
.ib-overlay .ib-nmr-journal-dialog{width:min(780px,100%)}
.ib-overlay .ib-nmr-assistant-dialog{width:min(680px,100%)}
.ib-overlay .ib-nmr-journal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}
.ib-overlay .ib-nmr-journal-head h3{margin:0 0 4px}
.ib-overlay .ib-nmr-journal-head p{margin:0;font-size:13px}
.ib-overlay .ib-nmr-journal-warning{margin:0 0 12px;padding:10px 14px;border:0;border-radius:12px;background:var(--m3-warning-container);color:var(--m3-on-warning-container);font-size:13px;line-height:1.55}
.ib-overlay .ib-nmr-journal-config{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:14px}
.ib-overlay .ib-nmr-journal-config .ib-field{display:grid;gap:6px;font-size:13px}
.ib-overlay .ib-nmr-journal-config :is(input,select){width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);font:inherit;min-height:40px}
.ib-overlay .ib-nmr-journal-check>span:last-child{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-journal-check input[type=checkbox]{width:16px;margin-right:6px}
.ib-overlay .ib-nmr-journal-preview textarea{min-height:120px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px!important;line-height:1.6;white-space:pre-wrap}
.ib-overlay .ib-nmr-assistant-dialog textarea{min-height:100px}
@media(max-width:600px){.ib-overlay .ib-nmr-journal-config{grid-template-columns:minmax(0,1fr)}}

/* 新手引导弹层（置于 portal 外层 .ib-md3 之外，自带胶囊按钮） */
.ib-nmr-onboarding{width:min(700px,100%)}
.ib-nmr-onboarding-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px}
.ib-nmr-onboarding-head h3{margin:0 0 4px}
.ib-nmr-onboarding-progress{display:flex;gap:6px;margin-bottom:18px}
.ib-nmr-onboarding-progress span{height:5px;flex:1;border-radius:999px;background:var(--m3-outline-variant)}
.ib-nmr-onboarding-progress span[data-done=true],.ib-nmr-onboarding-progress span[data-active=true]{background:var(--m3-primary)}
.ib-nmr-onboarding-step{min-height:210px;padding:20px;border:0;border-radius:18px;background:var(--m3-surface-low);color:var(--m3-on-surface)}
.ib-nmr-onboarding-step h4{margin:0 0 10px;font-size:18px}
.ib-nmr-onboarding-step p{margin:0 0 12px;font-size:14px;line-height:1.75;white-space:pre-line}
.ib-nmr-onboarding-foot{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:18px}
.ib-nmr-onboarding-foot>span{margin-right:auto}

.ib-nmr-guide-layer{position:fixed;inset:0;z-index:10030;pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--ib-text,#171d1a)}
.ib-nmr-guide-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.5)}
.ib-nmr-guide-spotlight{position:fixed;border-radius:16px;border:2.5px solid var(--ib-accent,#0b6b50);box-shadow:0 0 0 9999px rgba(15,23,42,.5),0 0 0 5px color-mix(in srgb,var(--ib-accent,#0b6b50) 24%,transparent);pointer-events:none;transition:top .22s cubic-bezier(0.2,0,0,1),left .22s cubic-bezier(0.2,0,0,1),width .22s cubic-bezier(0.2,0,0,1),height .22s cubic-bezier(0.2,0,0,1)}
.ib-nmr-guide-card{position:fixed;width:min(384px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:24px;background:var(--ib-bg,#fff);color:var(--ib-text,#171d1a);padding:22px 24px 18px;box-shadow:0 24px 64px rgba(15,23,42,.28),0 4px 16px rgba(15,23,42,.12);outline:none;transition:top .22s ease,left .22s ease}
.ib-nmr-guide-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.ib-nmr-guide-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:var(--ib-accent-soft,#c4eedd);color:var(--ib-accent-ink,#002116);font-size:12px;font-weight:600;line-height:1.2}
.ib-nmr-guide-head-right{display:flex;align-items:center;gap:10px;flex:none}
.ib-nmr-guide-count{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums}
.ib-nmr-guide-close{width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:16px;line-height:1;padding:0}
.ib-nmr-guide-close:hover{background:var(--ib-panel2,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-nmr-guide-title{margin:0 0 8px;font-size:18px;font-weight:600;line-height:1.4}
.ib-nmr-guide-body{margin:0;font-size:13.5px;line-height:1.72;color:var(--ib-soft,#475569);white-space:pre-line}
.ib-nmr-guide-hint{margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--ib-muted,#64748b)}
.ib-nmr-guide-dots{display:flex;gap:6px;margin:18px 0 14px}
.ib-nmr-guide-dot{width:7px;height:7px;border-radius:50%;background:var(--ib-line,#cbd5e1);transition:width .2s ease,background .2s ease}
.ib-nmr-guide-dot[data-active=true]{background:var(--ib-accent,#0b6b50);width:22px;border-radius:999px}
.ib-nmr-guide-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:4px}
.ib-nmr-guide-skip{border:0;border-radius:999px;background:transparent;color:var(--ib-muted,#64748b);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:8px 10px}
.ib-nmr-guide-skip:hover{background:var(--ib-panel,#f1f5f9);color:var(--ib-text,#171d1a)}
.ib-nmr-guide-actions{display:flex;gap:8px}
.ib-nmr-guide-btn{border:0;border-radius:999px;background:var(--ib-panel2,var(--ib-panel,#f1f5f9));color:var(--ib-text,#171d1a);font:inherit;font-size:13.5px;font-weight:500;height:38px;padding:0 18px;cursor:pointer}
.ib-nmr-guide-btn:hover:not(:disabled){background:var(--ib-line,#e2e8f0)}
.ib-nmr-guide-btn[data-primary=true]{background:var(--ib-fill,var(--ib-accent,#0b6b50));color:var(--ib-fill-ink,#fff);font-weight:600}
.ib-nmr-guide-btn[data-primary=true]:hover:not(:disabled){background:var(--ib-fill-hover,var(--ib-accent,#0b6b50));filter:brightness(.94)}
.ib-nmr-guide-btn:focus-visible,.ib-nmr-guide-close:focus-visible,.ib-nmr-guide-skip:focus-visible{outline:3px solid var(--ib-accent,#0b6b50);outline-offset:2px}
@media(prefers-reduced-motion:reduce){.ib-nmr-guide-spotlight,.ib-nmr-guide-card{transition:none}}

@container(max-width:760px){.ib-overlay .ib-nmr-workbench{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-detail{position:static;max-height:none}}
@container(max-width:650px){.ib-overlay .ib-nmr-entry{grid-template-columns:110px minmax(0,1fr);gap:12px}.ib-overlay .ib-nmr-molecule{grid-row:auto}}
@container(max-width:380px){.ib-overlay .ib-nmr-entry{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-identity-head{flex-wrap:wrap}.ib-overlay .ib-nmr-status-chip{margin-left:0}}
@media(max-width:960px){.ib-overlay .ib-nmr-workbench{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-detail{position:static;max-height:none}}
@media(max-width:600px){.ib-overlay .ib-nmr-form .ib-form-grid,.ib-overlay .ib-nmr-input-zones{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-nmr-input-pick{min-height:170px}.ib-overlay.ib-nmr-modal-backdrop{padding:12px}.ib-overlay .ib-nmr-form{padding:20px;max-height:calc(100dvh - 24px)}.ib-overlay .ib-nmr-form .ib-form-foot{margin:18px -20px -20px;padding:14px 20px;bottom:-20px}}
`;
