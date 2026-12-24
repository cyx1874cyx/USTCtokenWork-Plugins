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

export const reagentsCss = m3FoundationCss + `
.ib-overlay .ib-reagents{container-type:inline-size;padding:4px 0 32px;font-size:14px;min-height:calc(100vh - 200px);display:flex;flex-direction:column;gap:14px}
.ib-overlay .ib-reagents.is-dragging{outline:2px dashed var(--m3-primary);outline-offset:8px;border-radius:24px;background:color-mix(in srgb,var(--m3-primary-container) 25%,transparent)}
.ib-overlay .ib-reagent-cloud-icon{width:14px;height:14px;flex:0 0 auto;opacity:.85}

/* 空状态 / 导入探索 */
.ib-overlay .ib-reagent-fullscreen{justify-content:center;align-items:center;min-height:62vh}
.ib-overlay .ib-reagent-empty-hero,.ib-overlay .ib-reagent-exploring-card{margin:auto;width:min(640px,100%);text-align:center;padding:44px 36px;border:0;border-radius:28px;background:var(--m3-surface-low);display:flex;flex-direction:column;align-items:center;gap:14px;box-shadow:none}
.ib-overlay .ib-reagent-empty-hero.is-dragging{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-reagent-empty-icon{width:72px;height:72px;border-radius:22px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:grid;place-items:center;margin-bottom:4px}
.ib-overlay .ib-reagent-empty-hero h2,.ib-overlay .ib-reagent-exploring-card h2{margin:0;font:600 22px/1.35 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--m3-on-surface);letter-spacing:-.2px}
.ib-overlay .ib-reagent-empty-hero p,.ib-overlay .ib-reagent-exploring-card p{margin:0;color:var(--m3-on-surface-variant);line-height:1.65;max-width:480px;font-size:14px}
.ib-overlay .ib-reagent-empty-hero small{color:var(--m3-on-surface-variant);font-size:12.5px;margin-top:4px}
.ib-overlay .ib-reagent-empty-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:10px}
.ib-overlay .ib-reagent-exploring-card{border-style:solid;text-align:center}
.ib-overlay .ib-reagent-exploring-file{font-weight:600;color:var(--m3-on-surface)!important;font-size:15px!important;background:var(--m3-surface-lowest);padding:6px 16px;border-radius:999px;max-width:100%;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-exploring-stage{font-size:13.5px;color:var(--m3-primary)!important}
.ib-overlay .ib-reagent-exploring-steps{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px;font-size:12.5px}
.ib-overlay .ib-reagent-exploring-steps span{padding:6px 12px;border-radius:999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);transition:background .2s ease,color .2s ease}
.ib-overlay .ib-reagent-exploring-steps span[data-active=true]{background:var(--m3-primary-container);color:var(--m3-on-primary-container);font-weight:600}
.ib-overlay .ib-reagent-spinner{width:44px;height:44px;border:3.5px solid var(--m3-primary);border-top-color:transparent;border-radius:50%;animation:ib-reagent-spin .85s linear infinite}
.ib-overlay .ib-reagent-progress{width:100%;max-width:380px;height:6px;border-radius:999px;background:var(--m3-surface-container);overflow:hidden;margin-top:4px}
.ib-overlay .ib-reagent-progress span{display:block;height:100%;border-radius:inherit;background:var(--m3-primary);transition:width .3s var(--m3-ease)}
@keyframes ib-reagent-spin{to{transform:rotate(360deg)}}

/* 搜索栏 */
.ib-overlay .ib-reagent-search-line{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 6px 6px 0}
.ib-overlay .ib-reagent-search-box{flex:1 1 280px;min-width:0;display:flex;align-items:center;gap:10px;height:48px;padding:0 18px;border:0;border-radius:9999px;background:var(--m3-surface-container-high);box-shadow:var(--m3-elevation-3);transition:background .15s ease,box-shadow .15s ease}
.ib-overlay .ib-reagent-search-box:focus-within{outline:3px solid var(--m3-primary);outline-offset:2px}
.ib-overlay .ib-reagent-search-icon{flex:none;color:var(--m3-on-surface-variant);display:inline-flex}
.ib-overlay .ib-reagent-search-line input{flex:1;min-width:0;width:100%;height:auto;border:0;background:transparent;color:var(--m3-on-surface);font:400 14.5px/1.4 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;padding:0;outline:none;box-shadow:none}
.ib-overlay .ib-reagent-search-line input:focus{outline:none;box-shadow:none;border:0}
.ib-overlay .ib-reagent-search-line input::placeholder{color:var(--m3-on-surface-variant)}

/* 来源 Chip 与筛选区 */
.ib-overlay .ib-reagent-filter-panel{border-radius:22px;background:var(--m3-surface-low);padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.ib-overlay .ib-reagent-filters{display:flex;flex-direction:row;align-items:center;gap:12px;flex-wrap:wrap;margin:0;border-radius:22px;background:var(--m3-surface-low);padding:14px 16px}
.ib-overlay .ib-reagent-kinds{display:flex;gap:8px;flex-wrap:wrap;margin-right:auto}
.ib-overlay .ib-reagent-workspace{display:flex;flex-direction:column;gap:14px;min-width:0}
.ib-overlay .ib-reagent-flask-icon{display:block}
.ib-overlay .ib-md3-svg-icon{display:block}
.ib-overlay .ib-reagent-selects{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ib-overlay .ib-reagent-filters label{display:inline-flex;gap:8px;align-items:center;font-size:12.5px;min-width:0;color:var(--m3-on-surface-variant);background:var(--m3-surface-lowest);padding:4px 8px 4px 12px;border-radius:12px;border:1px solid var(--m3-outline)}
.ib-overlay .ib-reagent-filters select{min-height:32px;height:32px;padding:0 28px 0 6px;max-width:210px;border:0;background:transparent;color:var(--m3-on-surface);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;border-radius:4px;cursor:pointer}
.ib-overlay .ib-reagent-filters select:disabled{color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}

/* Agent 映射状态条 */
.ib-overlay .ib-reagent-agent-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-radius:18px;background:var(--m3-surface-low);border:0;margin:0;font-size:13px}
.ib-overlay .ib-reagent-agent-info{display:flex;align-items:center;gap:10px;min-width:0;flex:1;flex-wrap:wrap;color:var(--m3-on-surface-variant);line-height:1.5}
.ib-overlay .ib-reagent-schema-pill{padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;background:var(--m3-primary-container);color:var(--m3-on-primary-container);flex:none}
.ib-overlay .ib-reagent-schema-pill[data-mode=heuristic]{background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-agent-actions{display:flex;gap:4px;flex-shrink:0;flex-wrap:wrap}
.ib-overlay .ib-reagent-source-warning{padding:12px 16px;border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-radius:14px;font-size:13.5px;margin:0;line-height:1.55}

/* 结果卡片列表 */
.ib-overlay .ib-reagent-results-head{display:flex;gap:12px;justify-content:space-between;align-items:center;margin:4px 4px -2px;font-size:14px}
.ib-overlay .ib-reagent-results-head b{font-weight:600;color:var(--m3-on-surface)}
.ib-overlay .ib-reagent-results-head span{color:var(--m3-on-surface-variant);font-size:12.5px}
.ib-overlay .ib-reagent-results{border-radius:22px;background:var(--m3-surface-low);padding:10px;display:grid;gap:8px;transition:opacity .2s ease}
.ib-overlay .ib-reagent-results[aria-busy=true]{opacity:.72}
.ib-overlay .ib-reagent-results:empty{display:none}
.ib-overlay .ib-reagent-row{display:grid;grid-template-columns:minmax(220px,2.6fr) minmax(110px,1fr) minmax(100px,.9fr) auto;gap:16px;align-items:center;padding:15px 18px;border:1px solid var(--m3-outline-variant);border-radius:16px;background:var(--m3-surface);overflow-wrap:anywhere;transition:box-shadow .15s ease,background .15s ease}
.ib-overlay .ib-reagent-row:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface));box-shadow:var(--m3-elevation-1)}
.ib-overlay .ib-reagent-row>div{display:grid;gap:5px;min-width:0;line-height:1.5}
.ib-overlay .ib-reagent-title-line{display:flex;align-items:flex-start;gap:4px;min-width:0}
.ib-overlay .ib-reagent-star{width:28px;height:28px;border:0;border-radius:999px;background:transparent;color:var(--m3-on-surface-variant);font-size:18px;line-height:1;padding:0;cursor:pointer;flex-shrink:0;display:inline-grid;place-items:center;transition:background .15s ease,color .15s ease}
.ib-overlay .ib-reagent-star:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-overlay .ib-reagent-star:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-reagent-star[aria-pressed=true]{color:var(--m3-primary)}
.ib-overlay .ib-reagent-star:disabled{color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-overlay .ib-reagent-name{display:block;text-align:left;border:0;background:transparent;color:var(--m3-on-surface);font:600 15.5px/1.45 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;padding:2px 0;cursor:pointer;overflow-wrap:anywhere;border-radius:6px;min-width:0}
.ib-overlay .ib-reagent-name:hover{color:var(--m3-primary);background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-overlay .ib-reagent-name:active{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),transparent)}
.ib-overlay .ib-reagent-subtitle{font-size:13px;color:var(--m3-on-surface-variant);padding-left:32px}
.ib-overlay .ib-reagent-identifiers{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--m3-on-surface-variant);padding-left:32px}
.ib-overlay .ib-reagent-identifiers span{padding:3px 10px;border-radius:999px;background:var(--m3-surface-low);border:0;color:var(--m3-on-surface-variant);font-size:11.5px;line-height:1.35}
.ib-overlay .ib-reagent-row small{font-size:11.5px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-main>small{padding-left:32px}
.ib-overlay .ib-reagent-place,.ib-overlay .ib-reagent-stock{padding-left:2px}
.ib-overlay .ib-reagent-place>span,.ib-overlay .ib-reagent-stock>span{font-size:13.5px;color:var(--m3-on-surface);font-weight:500}
.ib-overlay .ib-reagent-row-actions{display:flex!important;gap:6px;align-items:center;justify-content:flex-end}
.ib-overlay .ib-reagent-pagination{display:flex;justify-content:center;align-items:center;gap:12px;padding:4px 0;font-size:13px;color:var(--m3-on-surface-variant)}
.ib-overlay .ib-reagent-inline-warning{font-size:12px;color:var(--m3-on-error-container);background:var(--m3-error-container);border:0;border-radius:10px;padding:5px 10px;margin-top:2px;margin-left:32px;line-height:1.45;width:max-content;max-width:100%}

/* 库存胶囊 */
.ib-overlay .ib-reagent-stock-badge{display:inline-flex;width:max-content;padding:3px 10px;border-radius:999px;border:0;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);font-size:11.5px;font-weight:600;line-height:1.35}
.ib-overlay .ib-reagent-stock-badge[data-level=low]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-overlay .ib-reagent-stock-badge[data-level=empty]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-overlay .ib-reagent-stock-badge[data-level=normal]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}

/* 详情与映射对话框 */
.ib-overlay.ib-reagent-modal{position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.45);backdrop-filter:blur(3px);display:grid;place-items:center;padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail{width:min(780px,100%);max-height:calc(100vh - 48px);overflow:hidden;border:0;border-radius:28px;background:var(--m3-surface-container-high);color:var(--m3-on-surface);padding:0;box-sizing:border-box;display:flex;flex-direction:column;box-shadow:var(--m3-elevation-3)}
.ib-overlay .ib-reagent-detail header{display:flex;align-items:center;gap:16px;justify-content:space-between;padding:20px 24px;flex:none;background:transparent;border-bottom:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent)}
.ib-overlay .ib-reagent-detail header h2{flex:1;min-width:0;font:600 20px/1.35 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;margin:0;color:var(--m3-on-surface);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-dialog-body{padding:20px 24px;overflow:auto;min-height:0;flex:1}
.ib-overlay .ib-reagent-detail p{font-size:13px;color:var(--m3-on-surface-variant);margin:0 0 14px;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dl{margin:0;border-radius:18px;background:var(--m3-surface-low);padding:4px 18px;overflow:hidden}
.ib-overlay .ib-reagent-detail dl>div{display:grid;grid-template-columns:160px minmax(0,1fr);gap:16px;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 40%,transparent);font-size:14px;line-height:1.6}
.ib-overlay .ib-reagent-detail dl>div:first-child{border-top:0}
.ib-overlay .ib-reagent-detail dt{color:var(--m3-on-surface-variant);font-weight:500}
.ib-overlay .ib-reagent-detail dd{margin:0;color:var(--m3-on-surface);white-space:pre-wrap;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dd small{display:block;color:var(--m3-on-surface-variant);font-size:12px;margin-top:4px}
.ib-overlay .ib-reagent-detail footer{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding:14px 24px;margin:0;flex:none;background:transparent;border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 45%,transparent)}
.ib-overlay .ib-reagent-cloud-ok{padding:10px 14px;border-radius:12px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);font-size:13.5px;margin-bottom:12px}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true]{background:var(--m3-error-container);margin:0 -18px;padding-left:18px;padding-right:18px}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true] dd small{color:var(--m3-on-error-container)}

/* 字段映射 */
.ib-overlay .ib-reagent-mapping{width:min(880px,100%)}
.ib-overlay .ib-reagent-mapping-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:6px}
.ib-overlay .ib-reagent-mapping-field{display:grid;gap:8px;font-size:14px;min-width:0;margin:0;padding:0;border:0}
.ib-overlay .ib-reagent-mapping-field>span,.ib-overlay .ib-reagent-mapping-field>legend{padding:0;color:var(--m3-on-surface-variant);font:inherit;font-size:13px;font-weight:500}
.ib-overlay .ib-reagent-mapping-field select{width:100%;min-height:42px;border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);padding:8px 12px;font:inherit;min-width:0}
.ib-overlay .ib-reagent-mapping-options{display:flex;flex-wrap:wrap;gap:8px;max-height:150px;overflow:auto;padding:12px;border:1px solid var(--m3-outline-variant);border-radius:16px;background:var(--m3-surface-lowest)}
.ib-overlay .ib-reagent-mapping-options label{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;min-width:calc(50% - 10px);overflow-wrap:anywhere;padding:5px 10px;border-radius:10px;background:var(--m3-surface-low);cursor:pointer}

@container(max-width:820px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr) minmax(120px,auto);gap:10px 14px}.ib-overlay .ib-reagent-main{grid-column:1/3}.ib-overlay .ib-reagent-row-actions{grid-column:2;grid-row:2}}
@container(max-width:560px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-reagent-main{grid-column:1}.ib-overlay .ib-reagent-row-actions{grid-column:1;grid-row:auto;justify-content:flex-start}.ib-overlay .ib-reagent-search-line{padding:0}.ib-overlay .ib-reagent-search-line .ib-md3-btn{flex:1}.ib-overlay .ib-reagent-detail dl>div{grid-template-columns:minmax(0,1fr);gap:4px}.ib-overlay .ib-reagent-mapping-grid{grid-template-columns:minmax(0,1fr)}.ib-overlay .ib-reagent-empty-hero{padding:32px 20px}.ib-overlay.ib-reagent-modal{padding:12px}.ib-overlay .ib-reagent-detail{max-height:calc(100dvh - 24px)}}
`;
