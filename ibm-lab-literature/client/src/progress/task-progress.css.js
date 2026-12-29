/** B1 统一任务进度组件样式（自包含；高对比度浅/深色自适应）。 */
export const taskProgressCss = String.raw`
.ib-task-progress{--ib-tp-line:var(--ib-line,#d8e1dc);--ib-tp-ink:var(--ib-text,#172b42);--ib-tp-muted:color-mix(in srgb,var(--ib-text,#172b42) 64%,transparent);--ib-tp-bg:var(--ib-panel,#f0f5f2);--ib-tp-card:var(--ib-bg,#ffffff);--ib-tp-chip-bg:var(--ib-panel2,#eaefec);--ib-tp-run:var(--ib-accent,#1f7a4c);--ib-tp-warn:#b45309;--ib-tp-danger:var(--ib-red,#ba1a1a);--ib-tp-queued:var(--ib-tp-muted);display:flex;flex-direction:column;gap:8px;font-size:12px;font-family:system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;color:var(--ib-tp-ink)}
.ib-task-progress[data-variant=tray]{gap:6px;padding:10px 12px;border:1px solid var(--ib-tp-line);border-radius:16px;background:var(--ib-tp-bg)}
.ib-task-progress[data-variant=panel]{padding:14px 16px;border:1px solid var(--ib-tp-line);border-radius:16px;background:var(--ib-tp-bg)}
.ib-task-progress[data-variant=detail]{gap:6px;padding:0;border:0;background:transparent}
.ib-task-progress-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:12px;color:var(--ib-tp-ink)}
.ib-task-progress-head small{margin-left:auto;font-weight:400;color:var(--ib-tp-muted);font-size:11px}
.ib-task-progress-list{display:flex;flex-direction:column;gap:8px;min-width:0}
.ib-task-progress-item{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid var(--ib-tp-line);border-radius:12px;background:var(--ib-tp-card);color:var(--ib-tp-ink);min-width:0;transition:background .15s cubic-bezier(0.2,0,0,1)}
.ib-task-progress-item[data-state=waiting]{border-color:color-mix(in srgb,var(--ib-tp-warn) 38%,var(--ib-tp-line));background:color-mix(in srgb,var(--ib-tp-warn) 5%,var(--ib-tp-bg))}
.ib-task-progress-item[data-state=failed]{border-color:color-mix(in srgb,var(--ib-tp-danger) 40%,var(--ib-tp-line));background:color-mix(in srgb,var(--ib-tp-danger) 5%,var(--ib-tp-bg))}
.ib-task-progress-item[data-liveness=stalled]{border-color:color-mix(in srgb,var(--ib-tp-warn) 45%,var(--ib-tp-line))}
.ib-task-progress-row{display:flex;align-items:center;gap:6px;min-width:0}
.ib-task-progress-title{font-weight:600;color:var(--ib-tp-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.ib-task-progress-kind{flex:0 0 auto;color:var(--ib-tp-muted);font-size:10.5px;border:1px solid var(--ib-tp-line);border-radius:999px;padding:1px 7px;background:var(--ib-tp-bg)}
.ib-task-progress-chip{flex:0 0 auto;font-size:10.5px;font-weight:600;border-radius:999px;padding:2px 8px;background:var(--ib-tp-chip-bg);color:var(--ib-tp-muted)}
.ib-task-progress-chip[data-tone=run]{background:color-mix(in srgb,var(--ib-tp-run) 12%,var(--ib-tp-bg));color:var(--ib-tp-run)}
.ib-task-progress-chip[data-tone=warn]{background:color-mix(in srgb,var(--ib-tp-warn) 14%,var(--ib-tp-bg));color:var(--ib-tp-warn)}
.ib-task-progress-chip[data-tone=danger]{background:color-mix(in srgb,var(--ib-tp-danger) 13%,var(--ib-tp-bg));color:var(--ib-tp-danger)}
.ib-task-progress-chip[data-tone=ok]{background:color-mix(in srgb,var(--ib-tp-run) 12%,var(--ib-tp-bg));color:var(--ib-tp-run)}
.ib-task-progress-meta{display:flex;align-items:center;gap:8px;color:var(--ib-tp-muted);font-size:11.5px;min-width:0}
.ib-task-progress-meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-task-progress-stage{flex:1;min-width:0;color:var(--ib-tp-ink)}
.ib-task-progress-bar{height:4px;border-radius:999px;background:color-mix(in srgb,var(--ib-tp-ink) 12%,transparent);overflow:hidden;position:relative}
.ib-task-progress-bar>i{display:block;height:100%;background:var(--ib-tp-run);border-radius:999px;transition:width .3s ease}
.ib-task-progress-bar[data-indeterminate=true]>i{width:38%;animation:ib-tp-indeterminate 1.2s ease-in-out infinite}
@keyframes ib-tp-indeterminate{0%{transform:translateX(-110%)}100%{transform:translateX(280%)}}
.ib-task-progress-wait,.ib-task-progress-error{display:flex;gap:6px;align-items:flex-start;font-size:11.5px;line-height:1.45}
.ib-task-progress-wait{color:var(--ib-tp-warn);font-weight:500}
.ib-task-progress-error{color:var(--ib-tp-danger);font-weight:500;word-break:break-word}
.ib-task-progress-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.ib-task-progress-btn{appearance:none;border:0;background:color-mix(in srgb,var(--ib-tp-run) 11%,var(--ib-tp-card));color:var(--ib-tp-ink);border-radius:9999px;padding:4px 12px;font-size:11.5px;font-weight:500;line-height:18px;cursor:pointer;transition:background .15s cubic-bezier(0.2,0,0,1)}
.ib-task-progress-btn:hover:not(:disabled){background:color-mix(in srgb,var(--ib-tp-ink) 8%,color-mix(in srgb,var(--ib-tp-run) 11%,var(--ib-tp-card)))}
.ib-task-progress-btn:focus-visible{outline:3px solid var(--ib-tp-run);outline-offset:2px}
.ib-task-progress-btn:disabled{background:color-mix(in srgb,var(--ib-tp-ink) 10%,transparent);color:color-mix(in srgb,var(--ib-tp-ink) 38%,transparent);opacity:1;cursor:not-allowed}
.ib-task-progress-btn[data-primary=true]{background:var(--ib-tp-run);color:#fff}
.ib-task-progress-btn[data-primary=true]:hover:not(:disabled){background:color-mix(in srgb,#fff 8%,var(--ib-tp-run))}
.ib-task-progress-empty{padding:6px 2px;color:var(--ib-tp-muted);font-size:11.5px}
.ib-task-progress-more{padding:2px 2px 0;color:var(--ib-tp-muted);font-size:11.5px}
.ib-task-timeline{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:10.5px;color:var(--ib-tp-muted)}
.ib-task-timeline-chip{display:inline-flex;align-items:center;gap:2px;border-radius:999px;padding:2px 7px;background:var(--ib-tp-chip-bg);color:var(--ib-tp-muted)}
.ib-task-timeline-chip>i{font-style:normal;opacity:.6;margin-right:2px}
.ib-task-timeline-chip[data-status=done]{color:var(--ib-tp-run);background:color-mix(in srgb,var(--ib-tp-run) 10%,var(--ib-tp-bg))}
.ib-task-timeline-chip[data-status=active]{color:var(--ib-tp-run);background:color-mix(in srgb,var(--ib-tp-run) 16%,var(--ib-tp-bg));font-weight:600}
.ib-task-timeline-chip[data-status=failed]{color:var(--ib-tp-danger);background:color-mix(in srgb,var(--ib-tp-danger) 12%,var(--ib-tp-bg));font-weight:600}
.ib-task-timeline-chip[data-status=skipped]{text-decoration:line-through;opacity:.7}
.ib-task-timeline-chip[data-status=pending]{opacity:.72}
.ib-task-chain,.ib-task-subagents,.ib-task-queue{display:flex;flex-direction:column;gap:3px;font-size:10.5px;color:var(--ib-tp-muted)}
.ib-task-chain-row{display:flex;gap:8px;align-items:baseline;min-width:0}
.ib-task-chain-name{flex:0 0 auto;color:var(--ib-tp-ink);font-weight:600}
.ib-task-chain-status{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-task-chain-row[data-status=hit] .ib-task-chain-status{color:var(--ib-tp-run)}
.ib-task-chain-row[data-status=failed] .ib-task-chain-status{color:var(--ib-tp-danger)}
.ib-task-chain-row[data-status=active] .ib-task-chain-status{color:var(--ib-tp-run)}
.ib-task-subagent{display:flex;gap:8px;align-items:baseline;min-width:0}
.ib-task-subagent-name{flex:0 1 auto;color:var(--ib-tp-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-task-subagent-step{flex:0 0 auto}
.ib-task-subagent[data-status=failed] .ib-task-subagent-step{color:var(--ib-tp-danger)}
.ib-task-subagent-error{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ib-tp-danger)}
.ib-task-subagent-age{margin-left:auto;flex:0 0 auto}
.ib-task-queue-row{display:flex;gap:8px;align-items:baseline;min-width:0}
.ib-task-queue-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ib-tp-ink)}
.ib-task-queue-expiry{flex:0 0 auto;font-variant-numeric:tabular-nums}
.ib-task-queue-next{color:var(--ib-tp-warn)}
.ib-task-queue-recent{display:flex;flex-wrap:wrap;gap:2px;line-height:1.5}
.ib-task-queue-recent span[data-state=failed]{color:var(--ib-tp-danger)}
.ib-lit-card[data-attention],.ib-lit-item[data-attention]{position:relative}
.ib-lit-attention-badge{position:absolute;top:5px;left:5px;z-index:2;width:16px;height:16px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;line-height:1;color:#fff;background:#d97706;box-shadow:0 1px 3px rgba(0,0,0,.22);pointer-events:auto;cursor:help}
.ib-lit-attention-badge[data-tone=danger]{background:#dc2626}
.ib-st-loading-center{flex:1;min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px 20px;text-align:center}
.ib-st-loading-card{width:min(440px,100%);display:flex;flex-direction:column;align-items:center;gap:12px;padding:22px 24px;border:1px solid var(--ib-line,#d8e1dc);border-radius:14px;background:var(--ib-bg,#ffffff);box-sizing:border-box}
.ib-st-loading-title{font-size:15px;font-weight:600;color:var(--ib-text,#172b42);line-height:1.4}
.ib-st-loading-bar{width:100%;height:6px;border-radius:999px;background:color-mix(in srgb,var(--ib-text,#172b42) 12%,transparent);overflow:hidden;position:relative}
.ib-st-loading-bar>i{display:block;height:100%;background:var(--ib-accent,#1f7a4c);border-radius:999px;transition:width .3s ease}
.ib-st-loading-bar[data-indeterminate=true]>i{width:38%;animation:ib-tp-indeterminate 1.2s ease-in-out infinite}
.ib-st-loading-meta{font-size:12.5px;color:var(--ib-muted,#64748b);line-height:1.5}
.ib-st-loading-chain{width:100%;text-align:left;padding-top:8px;border-top:1px solid var(--ib-hair,rgba(15,23,42,.08))}
.ib-st-inline-progress{flex:none;margin:10px 0 2px}
@media (max-width:700px){.ib-task-progress[data-variant=panel]{padding:10px}.ib-task-progress-title{white-space:normal}}
`;
