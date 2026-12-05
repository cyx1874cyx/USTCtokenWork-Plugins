/** B1 统一任务进度组件样式（自包含；A5 可整体替换）。 */
export const taskProgressCss = String.raw`
.ib-task-progress{--ib-tp-line:var(--ib-hair,#e3e8e5);--ib-tp-ink:var(--ib-ink,#123c33);--ib-tp-muted:var(--ib-muted,#6f7f79);--ib-tp-bg:var(--ib-bg,#fff);--ib-tp-soft:var(--ib-soft,#f5f8f6);--ib-tp-run:#2f7a4f;--ib-tp-warn:#946a16;--ib-tp-danger:#a33;--ib-tp-queued:#6f7f79;display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--ib-tp-ink)}
.ib-task-progress[data-variant=tray]{gap:6px;padding:8px 10px;border:1px solid var(--ib-tp-line);border-radius:10px;background:var(--ib-tp-bg)}
.ib-task-progress[data-variant=panel]{padding:12px 14px;border:1px solid var(--ib-tp-line);border-radius:12px;background:var(--ib-tp-bg)}
.ib-task-progress-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:12px}
.ib-task-progress-head small{margin-left:auto;font-weight:400;color:var(--ib-tp-muted);font-size:11px}
.ib-task-progress-list{display:flex;flex-direction:column;gap:6px;min-width:0}
.ib-task-progress-item{display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1px solid var(--ib-tp-line);border-radius:9px;background:var(--ib-tp-soft);min-width:0}
.ib-task-progress-item[data-state=failed]{border-color:color-mix(in srgb,var(--ib-tp-danger) 30%,var(--ib-tp-line))}
.ib-task-progress-item[data-liveness=stalled]{border-color:color-mix(in srgb,var(--ib-tp-warn) 45%,var(--ib-tp-line))}
.ib-task-progress-row{display:flex;align-items:center;gap:6px;min-width:0}
.ib-task-progress-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
.ib-task-progress-kind{flex:0 0 auto;color:var(--ib-tp-muted);font-size:10px;border:1px solid var(--ib-tp-line);border-radius:999px;padding:1px 6px}
.ib-task-progress-chip{flex:0 0 auto;font-size:10px;border-radius:999px;padding:1px 7px;background:#eef3f0;color:var(--ib-tp-muted)}
.ib-task-progress-chip[data-tone=run]{background:#e9f5ee;color:var(--ib-tp-run)}
.ib-task-progress-chip[data-tone=warn]{background:#fbf1dd;color:var(--ib-tp-warn)}
.ib-task-progress-chip[data-tone=danger]{background:#fdeeee;color:var(--ib-tp-danger)}
.ib-task-progress-chip[data-tone=ok]{background:#e9f5ee;color:var(--ib-tp-run)}
.ib-task-progress-meta{display:flex;align-items:center;gap:8px;color:var(--ib-tp-muted);font-size:11px;min-width:0}
.ib-task-progress-meta span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-task-progress-stage{flex:1;min-width:0;color:var(--ib-tp-ink)}
.ib-task-progress-bar{height:4px;border-radius:999px;background:#e4eae6;overflow:hidden;position:relative}
.ib-task-progress-bar>i{display:block;height:100%;background:var(--ib-tp-run);border-radius:999px;transition:width .3s ease}
.ib-task-progress-bar[data-indeterminate=true]>i{width:38%;animation:ib-tp-indeterminate 1.2s ease-in-out infinite}
@keyframes ib-tp-indeterminate{0%{transform:translateX(-110%)}100%{transform:translateX(280%)}}
.ib-task-progress-wait,.ib-task-progress-error{display:flex;gap:6px;align-items:flex-start;font-size:11px;line-height:1.4}
.ib-task-progress-wait{color:var(--ib-tp-warn)}
.ib-task-progress-error{color:var(--ib-tp-danger);word-break:break-word}
.ib-task-progress-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.ib-task-progress-btn{appearance:none;border:1px solid var(--ib-tp-line);background:var(--ib-tp-bg);color:var(--ib-tp-ink);border-radius:7px;padding:2px 8px;font-size:11px;line-height:18px;cursor:pointer}
.ib-task-progress-btn:hover{background:var(--ib-tp-soft)}
.ib-task-progress-btn:disabled{opacity:.55;cursor:default}
.ib-task-progress-btn[data-primary=true]{background:var(--ib-tp-run);border-color:var(--ib-tp-run);color:#fff}
.ib-task-progress-empty{padding:6px 2px;color:var(--ib-tp-muted);font-size:11px}
.ib-task-progress-more{padding:2px 2px 0;color:var(--ib-tp-muted);font-size:11px}
.ib-task-timeline{display:flex;flex-wrap:wrap;align-items:center;gap:2px;font-size:10px;color:var(--ib-tp-muted)}
.ib-task-timeline-chip{display:inline-flex;align-items:center;gap:2px;border-radius:999px;padding:1px 6px;background:#eef3f0}
.ib-task-timeline-chip>i{font-style:normal;opacity:.55;margin-right:2px}
.ib-task-timeline-chip[data-status=done]{color:var(--ib-tp-run)}
.ib-task-timeline-chip[data-status=active]{color:var(--ib-tp-run);background:#e3f2e9;font-weight:600}
.ib-task-timeline-chip[data-status=failed]{color:var(--ib-tp-danger);background:#fdeeee}
.ib-task-timeline-chip[data-status=skipped]{text-decoration:line-through;opacity:.7}
.ib-task-timeline-chip[data-status=pending]{opacity:.65}
.ib-task-chain,.ib-task-subagents,.ib-task-queue{display:flex;flex-direction:column;gap:3px;font-size:10px;color:var(--ib-tp-muted)}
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
@media (max-width:700px){.ib-task-progress[data-variant=panel]{padding:10px}.ib-task-progress-title{white-space:normal}}
`;
