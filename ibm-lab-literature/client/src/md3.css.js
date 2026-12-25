/**
 * @ibm-lab/literature: Material Design 3 统一设计令牌与综述/工作台覆盖层。
 *
 * 自包含定义 --m3-* 令牌（映射自宿主 --ib-* 变量），兼容全部皮肤与深色模式，
 * 不依赖母包加载顺序。覆盖范围：
 *   - 综述面板 (.ib-review-*)
 *   - 综述三栏工作台 (.ib-review-wb-root / .ib-rw-* / .ib-paper-*)
 *   - 文献引导与任务进度组件
 */
export const litMd3Css = `
:is(.ib-review-root,.ib-review-wb-root,.ib-lit-guide-layer,.ib-task-progress){
--m3-surface:var(--ib-bg,#F7FAF8);
--m3-surface-lowest:var(--ib-bg,#FFFFFF);
--m3-surface-low:var(--ib-panel,#F0F5F2);
--m3-surface-container-low:color-mix(in srgb,var(--ib-text,#171D1A) 4%,var(--ib-bg,#FFFFFF));
--m3-surface-container:var(--ib-panel2,#EAEFEC);
--m3-surface-container-high:color-mix(in srgb,var(--ib-text,#171D1A) 8%,var(--ib-bg,#FFFFFF));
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
--m3-state-hover:8%;
--m3-state-focus:10%;
--m3-state-pressed:10%;
--m3-elevation-1:0 1px 2px rgba(0,0,0,.18),0 1px 3px 1px rgba(0,0,0,.10);
--m3-elevation-3:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.25);
--m3-ease:cubic-bezier(0.2,0,0,1);
}

/* ── 焦点指示（M3 3px 焦点环，跳过文本框） ──────────────────────────────── */
:is(.ib-review-root,.ib-review-wb-root,.ib-lit-guide-layer,.ib-task-progress) :focus-visible:not(input):not(textarea):not(select){outline:3px solid var(--m3-primary);outline-offset:2px}
:is(.ib-review-root,.ib-review-wb-root) input[type=checkbox]:focus-visible{outline:3px solid var(--m3-primary);outline-offset:2px}

/* ── 综述面板 (.ib-review-*) ────────────────────────────────────────────── */
.ib-review-root{font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--m3-on-surface)}
.ib-review-topbar,.ib-review-results-main,.ib-review-tree,.ib-review-main,.ib-review-assistant{background:var(--m3-surface-low);border:1px solid var(--m3-outline-variant);border-radius:16px}
.ib-review-material-reminder{border-radius:16px;border:0;background:var(--m3-primary-container);color:var(--m3-on-primary-container);padding:14px 18px;transition:background .15s var(--m3-ease)}
.ib-review-material-reminder:hover{background:color-mix(in srgb,var(--m3-on-primary-container) var(--m3-state-hover),var(--m3-primary-container))}
.ib-review-result-section{transition:background .15s var(--m3-ease)}
.ib-review-result-section:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-review-result-section[data-selected=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-review-outline-view .ib-review-result-outline{border:1px solid var(--m3-outline-variant);border-radius:16px}
.ib-review-chip{border-radius:9999px;padding:3px 12px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-review-chip[data-tone=run]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-review-chip[data-tone=ok]{background:var(--m3-success-container);color:var(--m3-on-success-container)}
.ib-review-chip[data-tone=warn]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-review-chip[data-tone=danger]{background:var(--m3-error-container);color:var(--m3-on-error-container)}

.ib-review-btn{height:36px;padding:0 16px;border:0;border-radius:9999px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-weight:500;transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-review-btn:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-review-btn:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-review-btn:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-review-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-review-btn[data-primary=true]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary));color:var(--m3-on-primary)}
.ib-review-btn[data-primary=true]:active:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-pressed),var(--m3-primary))}
.ib-review-btn[data-danger=true]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-review-btn[data-danger=true]:hover:enabled{background:color-mix(in srgb,var(--m3-on-error-container) var(--m3-state-hover),var(--m3-error-container))}
.ib-review-btn[data-ghost=true]{background:transparent;color:var(--m3-primary)}
.ib-review-btn[data-ghost=true]:hover:enabled{background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent)}
.ib-review-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);opacity:1}
.ib-review-icon-btn{width:34px;height:34px;border:0;border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-review-icon-btn:hover:enabled{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-review-icon-btn:disabled{color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);opacity:1}
.ib-review-node{border-radius:9999px;padding:8px 12px;transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-review-node:hover{background:color-mix(in srgb,var(--m3-on-surface) var(--m3-state-hover),transparent)}
.ib-review-node[data-selected=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-review-check{border-radius:9999px;border:1px solid var(--m3-outline-variant);background:transparent;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),border-color .15s var(--m3-ease)}
.ib-review-check:hover{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent)}
.ib-review-check[data-on=true]{border-color:transparent;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-review-root input[type=text],.ib-review-root input[type=number],.ib-review-root textarea,.ib-review-root select{border:1px solid var(--m3-outline);border-radius:4px;background:var(--m3-surface-lowest);color:var(--m3-on-surface);outline:none;transition:border-color .15s var(--m3-ease),box-shadow .15s var(--m3-ease)}
.ib-review-root input[type=text]:hover:not(:disabled),.ib-review-root input[type=number]:hover:not(:disabled),.ib-review-root textarea:hover:not(:disabled),.ib-review-root select:hover:not(:disabled){border-color:var(--m3-on-surface)}
.ib-review-root input[type=text]:focus,.ib-review-root input[type=number]:focus,.ib-review-root textarea:focus,.ib-review-root select:focus{border-color:var(--m3-primary);box-shadow:0 0 0 2px var(--m3-primary)}
.ib-review-root input[type=checkbox]{accent-color:var(--m3-primary)}

/* ── 综述三栏工作台 (.ib-rw-* / .ib-review-wb-root) ─────────────────────── */
.ib-review-wb-root{font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}
.ib-rw-topbar,.ib-rw-overview,.ib-rw-pane{background:var(--m3-surface-low);border:1px solid var(--m3-outline-variant);border-radius:16px}
.ib-rw-back{border-radius:9999px;padding:6px 12px;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-rw-back:hover{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-rw-overview-bar{height:6px;border-radius:9999px;background:var(--m3-surface-container)}
.ib-rw-overview-fill{background:var(--m3-primary);transition:width .35s var(--m3-ease)}
.ib-rw-overview-chip,.ib-rw-chip{border-radius:9999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant)}
.ib-rw-overview-chip[data-tone=run],.ib-rw-chip[data-tone=run]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-rw-overview-chip[data-tone=ok],.ib-rw-chip[data-tone=ok]{background:var(--m3-success-container);color:var(--m3-on-success-container)}
.ib-rw-overview-chip[data-tone=warn],.ib-rw-chip[data-tone=warn]{background:var(--m3-warning-container);color:var(--m3-on-warning-container)}
.ib-rw-overview-chip[data-tone=danger],.ib-rw-chip[data-tone=danger]{background:var(--m3-error-container);color:var(--m3-on-error-container)}
.ib-rw-btn{height:36px;padding:0 16px;border:0;border-radius:9999px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-weight:500;transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-rw-btn:hover:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-hover),var(--m3-secondary-container))}
.ib-rw-btn:focus-visible:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-focus),var(--m3-secondary-container))}
.ib-rw-btn:active:enabled{background:color-mix(in srgb,var(--m3-on-secondary-container) var(--m3-state-pressed),var(--m3-secondary-container))}
.ib-rw-btn[data-primary=true]{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-rw-btn[data-primary=true]:hover:enabled{background:color-mix(in srgb,var(--m3-on-primary) var(--m3-state-hover),var(--m3-primary));color:var(--m3-on-primary)}
.ib-rw-btn:disabled{background:color-mix(in srgb,var(--m3-on-surface) 10%,transparent);color:color-mix(in srgb,var(--m3-on-surface) 38%,transparent);opacity:1}
.ib-rw-icon-btn{border:0;border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-rw-icon-btn:hover{background:color-mix(in srgb,var(--m3-on-surface-variant) var(--m3-state-hover),transparent);color:var(--m3-on-surface)}
.ib-rw-mini-btn{border:1px solid var(--m3-outline-variant);border-radius:9999px;background:transparent;color:var(--m3-on-surface-variant);padding:3px 10px;transition:background .15s var(--m3-ease),color .15s var(--m3-ease)}
.ib-rw-mini-btn:hover{background:color-mix(in srgb,var(--m3-primary) var(--m3-state-hover),transparent);border-color:var(--m3-primary);color:var(--m3-primary)}

/* ── 减少动效偏好 ───────────────────────────────────────────────────────── */
@media(prefers-reduced-motion:reduce){
.ib-review-material-reminder,.ib-review-result-section,.ib-review-btn,.ib-review-icon-btn,.ib-review-node,.ib-review-check,
.ib-rw-back,.ib-rw-overview-fill,.ib-rw-btn,.ib-rw-icon-btn,.ib-rw-mini-btn{transition:none!important}
}
`;
