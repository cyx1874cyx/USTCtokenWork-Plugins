/**
 * dsh-lab-agent: Material Design 3 统一设计令牌与组件层。
 *
 * 追加在 styles.js 所有既有样式层（themeCss / redesignCss / workbenchCss /
 * knowledgeCss / onboardingCss）之后，确保：
 *   1. --m3-* 令牌统一映射自宿主 --ib-* / --dsw-alias-* 变量，兼容全部皮肤与深色模式；
 *   2. 对标 ibm-lab-reagents / ibm-lab-nmr / ibm-lab-plotting 的 M3 规范：
 *      -  tonal 表面层级（surface / low / container / high / highest）
 *      - 精确状态层（hover 8% / focus 10% / pressed 10% / disabled 38%）
 *      - 统一 3px focus-visible 焦点环
 *      - 胶囊形按钮/Chip/导航指示器（9999px）、大圆角卡片（16–22px）、
 *        28px 对话框与引导卡、4px 描边文本框、12px 通知条
 *      - M3 强调缓动 cubic-bezier(0.2, 0, 0, 1) 与 prefers-reduced-motion 降级
 */
export const md3Css = `
:root,body,.ib-overlay,.ib-wb,.ib-settings,.ib-guide-layer{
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
--m3-on-primary:var(--ib-fill-ink,#FFFFFF);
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
--m3-inverse-surface:color-mix(in srgb,var(--ib-text,#171D1A) 88%,var(--ib-bg,#FFFFFF));
--m3-inverse-on-surface:var(--ib-bg,#FFFFFF);
--m3-state-hover:8%;
--m3-state-focus:10%;
--m3-state-pressed:10%;
--m3-elevation-1:0 1px 2px rgba(0,0,0,.18),0 1px 3px 1px rgba(0,0,0,.10);
--m3-elevation-2:0 2px 6px 2px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.18);
--m3-elevation-3:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);
--m3-ease:cubic-bezier(0.2,0,0,1);
--m3-shape-xs:4px;
--m3-shape-sm:8px;
--m3-shape-md:12px;
--m3-shape-lg:16px;
--m3-shape-xl:28px;
--m3-shape-full:9999px;
}

/* ── 通用 M3 焦点环（跳过文本框，文本框使用描边+2px内环表达焦点） ──────── */
:is(.ib-overlay,.ib-wb,.ib-settings,.ib-guide-layer) :focus-visible:not(input):not(textarea):not(select){outline:3px solid var(--m3-primary);outline-offset:2px}
:is(.ib-overlay,.ib-wb,.ib-settings,.ib-guide-layer) input[type=checkbox]:focus-visible,
:is(.ib-overlay,.ib-wb,.ib-settings,.ib-guide-layer) input[type=radio]:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}

/* ── 通用 M3 语义组件类（供母插件与子插件按需复用） ─────────────────────── */
.ib-md3{color:var(--m3-on-surface);font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-md3 *,.ib-md3 *::before,.ib-md3 *::after{box-sizing:border-box}
.ib-md3-btn{appearance:none;height:40px;padding:0 22px;border:0;border-radius:var(--m3-shape-full);font:500 14px/1 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background .15s var(--m3-ease),color .15s var(--m3-ease),box-shadow .15s var(--m3-ease);flex:none}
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
.ib-md3-icon-btn{appearance:none;width:38px;height:38px;padding:0;border:0;border-radius:var(--m3-shape-full);background:transparent;color:var(--m3-on-surface-variant);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s var(--m3-ease),color .15s var(--m3-ease);flex:none}
.ib-md3-icon-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-icon-btn:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-icon-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-icon-btn:disabled{background:transparent;color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);cursor:not-allowed}
.ib-md3-chip{appearance:none;min-height:32px;padding:4px 14px;border:1px solid var(--m3-outline-variant);border-radius:var(--m3-shape-full);background:transparent;color:var(--m3-on-surface-variant);font:500 13px/1.3 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;max-width:100%;transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-md3-chip:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-md3-chip:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-focus),transparent)}
.ib-md3-chip:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),transparent)}
.ib-md3-chip[aria-pressed=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-color:transparent;font-weight:600}
.ib-md3-chip[aria-pressed=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:focus-visible:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-md3-chip[aria-pressed=true]:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}

/* ── 工作台壳层（M3 Top App Bar / Navigation Rail / Surface） ───────────── */
.ib-wb{background:var(--m3-surface);color:var(--m3-on-surface);font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-wb-top{background:var(--m3-surface-low);border-bottom:1px solid var(--m3-outline-variant)}
.ib-wb-brand-mark{border-radius:var(--m3-shape-md)}
.ib-wb-tool,.ib-wb-guide-btn{border-radius:var(--m3-shape-full);border:1px solid var(--m3-outline-variant);background:var(--m3-surface-lowest);color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-wb-tool:hover:not(:disabled),.ib-wb-guide-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),var(--m3-surface-lowest));border-color:var(--m3-outline);color:var(--m3-on-surface)}
.ib-wb-tool:active:not(:disabled),.ib-wb-guide-btn:active:not(:disabled){background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-pressed),var(--m3-surface-lowest))}
.ib-wb-nav{background:var(--m3-surface-low);border-right:1px solid var(--m3-outline-variant)}
.ib-wb-nav-label{color:var(--m3-on-surface-variant)}
.ib-wb-nav-item{border-radius:var(--m3-shape-full);color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-wb-nav-item:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-wb-nav-item:focus-visible{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-focus),transparent)}
.ib-wb-nav-item:active{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-pressed),transparent)}
.ib-wb-nav-item[aria-current=page]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-weight:600}
.ib-wb-nav-item[aria-current=page]:hover{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-wb-center,.ib-wb-content.ib-overlay,.ib-wb-chat{background:var(--m3-surface);color:var(--m3-on-surface)}
.ib-wb-page-head{background:var(--m3-surface);border-bottom:1px solid var(--m3-outline-variant)}
.ib-wb-breadcrumb{color:var(--m3-on-surface-variant)}
.ib-wb-page-head p{color:var(--m3-on-surface-variant)}
.ib-wb-resize{background:var(--m3-surface);border-left:1px solid var(--m3-outline-variant);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease)}
.ib-wb-resize:hover,.ib-wb-resize:active{background:var(--m3-primary-container);border-color:var(--m3-primary)}
.ib-wb-context{background:var(--m3-surface-low);border-bottom:1px solid var(--m3-outline-variant)}
.ib-wb-context span{color:var(--m3-on-surface-variant)}
.ib-wb-context b{color:var(--m3-on-primary-container)}
.ib-wb-pending{padding:36px 28px;border-radius:var(--m3-shape-xl);background:var(--m3-surface-low)}
.ib-wb-pending-icon{border-radius:var(--m3-shape-lg);background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-wb-status{border-radius:var(--m3-shape-full);background:var(--m3-surface-container);border:0;color:var(--m3-on-surface-variant);padding:4px 12px}
.ib-wb-alert{border-radius:var(--m3-shape-md);background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-wb-chat-empty{color:var(--m3-on-surface-variant)}

/* ── 按钮体系（M3 Pill Filled / Tonal / Outlined / Danger） ────────────── */
.ib-overlay .ib-btn,
.ib-overlay .ib-act,
.ib-overlay .ib-sub-btn,
.ib-overlay .ib-lit-btn,
.ib-overlay .ib-preview-btn,
.ib-overlay .sw-mini-btn,
.ib-settings .ib-btn{border-radius:var(--m3-shape-full);border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);box-shadow:none;font-weight:500;padding-inline:16px;transition:background .15s var(--m3-ease),color .15s var(--m3-ease),box-shadow .15s var(--m3-ease)}
.ib-overlay .ib-btn:hover:enabled,
.ib-overlay .ib-act:hover:enabled,
.ib-overlay .ib-sub-btn:hover:enabled,
.ib-overlay .ib-lit-btn:hover:enabled,
.ib-overlay .ib-preview-btn:hover:enabled,
.ib-overlay .sw-mini-btn:hover:enabled,
.ib-settings .ib-btn:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container));border-color:transparent;transform:none}
.ib-overlay .ib-btn:focus-visible:enabled,
.ib-overlay .ib-act:focus-visible:enabled,
.ib-overlay .ib-preview-btn:focus-visible:enabled,
.ib-settings .ib-btn:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-overlay .ib-btn:active:enabled,
.ib-overlay .ib-act:active:enabled,
.ib-overlay .ib-preview-btn:active:enabled,
.ib-settings .ib-btn:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container));transform:none}
.ib-overlay .ib-btn[data-primary=true],
.ib-overlay .ib-btn[data-primary],
.ib-overlay .ib-act[data-kind=accent],
.ib-overlay .ib-preview-btn[data-primary=true],
.ib-overlay .sw-mini-btn[data-primary=true],
.ib-settings .ib-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary);border-color:transparent}
.ib-overlay .ib-btn[data-primary=true]:hover:enabled,
.ib-overlay .ib-act[data-kind=accent]:hover:enabled,
.ib-overlay .ib-preview-btn[data-primary=true]:hover:enabled,
.ib-overlay .sw-mini-btn[data-primary=true]:hover:enabled,
.ib-settings .ib-btn[data-primary=true]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary));color:var(--m3-on-primary)}
.ib-overlay .ib-btn[data-primary=true]:active:enabled,
.ib-overlay .ib-act[data-kind=accent]:active:enabled,
.ib-settings .ib-btn[data-primary=true]:active:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-overlay .ib-btn[data-danger=true],
.ib-overlay .ib-act[data-kind=danger],
.ib-overlay .ib-preview-btn[data-danger=true],
.ib-settings .ib-btn[data-danger=true]{background:var(--m3-error-container);color:var(--m3-on-error-container);border-color:transparent}
.ib-overlay .ib-btn[data-danger=true]:hover:enabled,
.ib-overlay .ib-act[data-kind=danger]:hover:enabled,
.ib-overlay .ib-preview-btn[data-danger=true]:hover:enabled,
.ib-settings .ib-btn[data-danger=true]:hover:enabled{background:color-mix(in srgb,var(--m3-on-error-container) var(--m3-state-hover),var(--m3-error-container))}
.ib-overlay .ib-btn:disabled,
.ib-overlay .ib-act:disabled,
.ib-overlay .ib-preview-btn:disabled,
.ib-settings .ib-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);opacity:1;cursor:not-allowed}
.ib-overlay .ib-icon-btn{border-radius:var(--m3-shape-full);border:0;background:transparent;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-overlay .ib-icon-btn:hover:enabled{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-overlay .ib-icon-btn[data-ready=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}

/* ── Chip 与徽标 ────────────────────────────────────────────────────────── */
.ib-overlay .ib-chip,.ib-overlay .ib-badge,.ib-overlay .sw-chip,.ib-overlay .ib-lit-flag,.ib-overlay .ib-preview-state{border-radius:var(--m3-shape-full);border:0;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);padding:4px 12px}
.ib-overlay .ib-lit-flag{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-nmr-confidence{border-radius:var(--m3-shape-full);background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-overlay .ib-nmr-confidence[data-level="high"]{background:var(--m3-success-container);color:var(--m3-on-success-container)}
.ib-overlay .ib-nmr-confidence[data-level="medium"]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-overlay .ib-nmr-confidence[data-level="low"]{background:var(--m3-error-container);color:var(--m3-on-error-container)}

/* ── M3 Outlined Text Fields（4px 圆角 + 焦点双环） ────────────────────── */
.ib-overlay input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),
.ib-overlay textarea,
.ib-overlay select,
.ib-settings input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]),
.ib-settings textarea,
.ib-settings select{border:1px solid var(--m3-outline);border-radius:var(--m3-shape-xs);background:var(--m3-surface-lowest);color:var(--m3-on-surface);outline:none;transition:border-color .15s var(--m3-ease),box-shadow .15s var(--m3-ease)}
.ib-overlay input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):hover:not(:disabled),
.ib-overlay textarea:hover:not(:disabled),
.ib-overlay select:hover:not(:disabled),
.ib-settings input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):hover:not(:disabled),
.ib-settings textarea:hover:not(:disabled),
.ib-settings select:hover:not(:disabled){border-color:var(--m3-on-surface)}
.ib-overlay input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):focus,
.ib-overlay textarea:focus,
.ib-overlay select:focus,
.ib-settings input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):focus,
.ib-settings textarea:focus,
.ib-settings select:focus{border-color:var(--m3-primary);box-shadow:0 0 0 2px var(--m3-primary)}
.ib-overlay input[type=checkbox],.ib-overlay input[type=radio],
.ib-settings input[type=checkbox],.ib-settings input[type=radio]{accent-color:var(--m3-primary)}

/* ── 标签页（M3 Primary Tabs 3px 指示条 + 状态层） ─────────────────────── */
.ib-overlay .ib-tabs,.ib-overlay .ib-tm-tabs{border-bottom:1px solid var(--m3-outline-variant)}
.ib-overlay .ib-tab,.ib-overlay .ib-tm-tab{padding-inline:12px;border-radius:var(--m3-shape-sm) var(--m3-shape-sm) 0 0;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-overlay .ib-tab:hover:enabled,.ib-overlay .ib-tm-tab:hover:enabled{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-overlay .ib-tab[data-active=true],.ib-overlay .ib-tm-tab[data-active=true]{color:var(--m3-primary);background:transparent}
.ib-overlay .ib-tab[data-active=true]::after,.ib-overlay .ib-tm-tab[data-active=true]::after{height:3px;border-radius:3px 3px 0 0;background:var(--m3-primary)}

/* ── Tonal 卡片、项目首页与设置页 ───────────────────────────────────────── */
.ib-wb-content .ib-project{border:1px solid var(--m3-outline-variant);border-radius:var(--m3-shape-lg);background:var(--m3-surface-low);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease),box-shadow .15s var(--m3-ease)}
.ib-wb-content .ib-project:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface-low));border-color:var(--m3-outline);box-shadow:var(--m3-elevation-1)}
.ib-settings .ib-card{border:1px solid var(--m3-outline-variant);border-radius:var(--m3-shape-lg);background:var(--m3-surface-low);padding:18px 20px;box-shadow:none}
.ib-settings pre{border-radius:var(--m3-shape-md);background:var(--m3-surface-container);border:1px solid var(--m3-outline-variant);color:var(--m3-on-surface)}
.ib-settings button[data-active=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);border-color:transparent}
.ib-project-file-home>p,.ib-project-file-new small,.ib-project-file-recent span{color:var(--m3-on-surface-variant)}
.ib-project-file-new{border:1px solid var(--m3-outline-variant);border-radius:var(--m3-shape-xl);background:var(--m3-surface-low)}
.ib-project-file-new input{border-color:var(--m3-outline);border-radius:var(--m3-shape-xs);background:var(--m3-surface-lowest);color:var(--m3-on-surface)}
.ib-project-file-recent{border:1px solid var(--m3-outline-variant);border-radius:var(--m3-shape-lg);background:var(--m3-surface-low);color:var(--m3-on-surface);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease),box-shadow .15s var(--m3-ease)}
.ib-project-file-recent:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface-low));border-color:var(--m3-primary);box-shadow:var(--m3-elevation-1)}

/* ── 知识库问答（M3 Tonal Surface） ─────────────────────────────────────── */
.ib-wb .ib-knowledge-actions .ib-act{border-radius:var(--m3-shape-full);border:0;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);padding:8px 16px}
.ib-wb .ib-knowledge-actions .ib-act:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-overlay .ib-knowledge-base{border-radius:var(--m3-shape-lg);border:1px solid var(--m3-outline-variant);background:var(--m3-surface-low);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease)}
.ib-overlay .ib-knowledge-base:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),var(--m3-surface-low))}
.ib-overlay .ib-knowledge-base[data-selected]{border-color:transparent;background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-knowledge-settings,.ib-overlay .ib-knowledge-evidence{background:var(--m3-surface-low);border-color:var(--m3-outline-variant)}
.ib-overlay .ib-knowledge-notice{border-radius:var(--m3-shape-md);background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-overlay .ib-knowledge-empty,.ib-overlay .ib-knowledge-drop{border-radius:var(--m3-shape-xl);border-color:var(--m3-outline-variant);background:var(--m3-surface-low)}
.ib-overlay .ib-knowledge-drop{border-color:var(--m3-primary);background:color-mix(in srgb,var(--m3-primary-container) 35%,var(--m3-surface));color:var(--m3-on-primary-container)}

/* ── 对话框、抽屉、菜单与通知（M3 28px Dialog / 12px Snackbar） ─────────── */
.ib-overlay .ib-error,.ib-wb .ib-error{border-radius:var(--m3-shape-md);background:var(--m3-error-container);color:var(--m3-on-error-container);padding:12px 16px;border:0}
.ib-overlay .ib-approval-card,.sw-struct-edit-box{border-radius:var(--m3-shape-xl);background:var(--m3-surface-low);border:1px solid var(--m3-outline-variant);box-shadow:var(--m3-elevation-3)}
.ib-memory-drawer,.ib-overlay .ib-preview-drawer{background:var(--m3-surface-low);border-color:var(--m3-outline-variant);box-shadow:var(--m3-elevation-3)}
.ib-memory-drawer{border-radius:var(--m3-shape-xl)}
.ib-toast{border-radius:var(--m3-shape-md);border:0;background:var(--m3-inverse-surface);color:var(--m3-inverse-on-surface);box-shadow:var(--m3-elevation-3);padding:14px 18px}
.ib-reading-context-menu{border-radius:var(--m3-shape-md);border:1px solid var(--m3-outline-variant);background:var(--m3-surface-container-low);box-shadow:var(--m3-elevation-2);padding:6px}
.ib-reading-context-menu button{border-radius:var(--m3-shape-sm)}
.ib-reading-context-menu button:hover,.ib-reading-context-menu button:focus-visible{background:color-mix(in srgb,var(--m3-error) var(--m3-state-hover),transparent);outline:3px solid var(--m3-primary);outline-offset:-3px}
.ib-non-paper-notice{border-radius:var(--m3-shape-lg);background:var(--m3-error-container);border:1px solid var(--m3-error);color:var(--m3-on-error-container);box-shadow:var(--m3-elevation-3)}

/* ── 引导浮层（M3 28px Dialog + Pill Actions） ──────────────────────────── */
.ib-guide-spotlight{border-radius:var(--m3-shape-lg);border-color:var(--m3-primary);box-shadow:0 0 0 9999px rgba(15,23,42,.52),0 0 0 4px color-mix(in srgb,var(--m3-primary) 28%,transparent)}
.ib-guide-card{border-radius:var(--m3-shape-xl);border:1px solid var(--m3-outline-variant);background:var(--m3-surface-low);color:var(--m3-on-surface);padding:22px 24px 20px;box-shadow:var(--m3-elevation-3)}
.ib-guide-badge{border-radius:var(--m3-shape-full);background:var(--m3-primary-container);color:var(--m3-on-primary-container);padding:4px 12px}
.ib-guide-close{width:32px;height:32px;border:0;border-radius:var(--m3-shape-full);color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease)}
.ib-guide-close:hover{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-guide-title{color:var(--m3-on-surface)}
.ib-guide-body,.ib-guide-count,.ib-guide-skip{color:var(--m3-on-surface-variant)}
.ib-guide-dot{background:var(--m3-outline-variant)}
.ib-guide-dot[data-active=true]{background:var(--m3-primary)}
.ib-guide-btn{height:38px;padding:0 18px;border:0;border-radius:var(--m3-shape-full);background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-weight:500;transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-guide-btn:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container));color:var(--m3-on-secondary-container)}
.ib-guide-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-guide-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary));color:var(--m3-on-primary)}
.ib-guide-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);opacity:1}

/* ── 减少动效偏好 ───────────────────────────────────────────────────────── */
@media(prefers-reduced-motion:reduce){
.ib-md3-btn,.ib-md3-icon-btn,.ib-md3-chip,.ib-wb-tool,.ib-wb-guide-btn,.ib-wb-nav-item,.ib-wb-resize,
.ib-overlay .ib-btn,.ib-overlay .ib-act,.ib-overlay .ib-icon-btn,.ib-overlay .ib-tab,.ib-overlay .ib-tm-tab,
.ib-wb-content .ib-project,.ib-project-file-recent,.ib-overlay .ib-knowledge-base,
.ib-guide-backdrop,.ib-guide-spotlight,.ib-guide-card,.ib-guide-dot,.ib-guide-btn,.ib-guide-close{transition:none!important}
}
`;
