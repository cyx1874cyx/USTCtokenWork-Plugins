export const plotOutputCss=`
.ib-plot-output{width:min(1050px,100%);height:min(820px,100%)}
.ib-plot-output-head-actions{display:flex;gap:8px;flex:none}
.ib-plot-output-tabs{display:flex;gap:6px;padding:10px 22px;border-bottom:1px solid var(--ib-line);flex:none;flex-wrap:wrap}
.ib-plot-output-tabs button{border:1px solid transparent;background:transparent;color:var(--ib-muted);padding:7px 12px;border-radius:7px;font:inherit;font-size:13px;cursor:pointer}
.ib-plot-output-tabs button[data-active=true]{border-color:var(--ib-line);background:var(--ib-accent-soft,#daf0e8);color:var(--ib-accent-ink,#155a42)}
.ib-plot-output>.ib-error{flex:none;margin:8px 20px;max-height:100px;overflow:auto}
.ib-plot-output-body{flex:1;min-height:0;overflow:auto;padding:18px 22px;display:grid;gap:14px;align-content:start}
.ib-plot-output-body h3{font-size:15px;margin:8px 0 0}
.ib-plot-muted{color:var(--ib-muted);font-size:12px;line-height:1.65;margin:0}
.ib-plot-preset-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}
.ib-plot-preset{border:1px solid var(--ib-line);border-radius:10px;padding:12px;display:grid;gap:8px;background:var(--ib-panel)}
.ib-plot-preset header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-plot-preset header b{font-size:14px}
.ib-plot-preset header span{font-size:11px;border:1px solid var(--ib-line);border-radius:999px;padding:2px 7px;color:var(--ib-muted)}
.ib-plot-preset p{margin:0;color:var(--ib-muted);font-size:12px;line-height:1.55}
.ib-plot-preset dl{display:grid;grid-template-columns:1fr 1fr;gap:5px 12px;margin:0}
.ib-plot-preset dl>div{display:grid;gap:1px;min-width:0}
.ib-plot-preset dt{font-size:10px;color:var(--ib-muted)}
.ib-plot-preset dd{margin:0;font-size:12px;overflow-wrap:anywhere}
.ib-plot-preset>.ib-btn{justify-self:start;font-size:12px;padding:5px 9px}
.ib-plot-export-row{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap}
.ib-plot-export-row label{display:grid;gap:5px;font-size:12px;color:var(--ib-muted)}
.ib-plot-export-row select{min-width:130px}
.ib-plot-export-formats{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px}
.ib-plot-export-format{display:flex!important;flex-direction:row!important;align-items:flex-start;gap:8px;border:1px solid var(--ib-line);border-radius:8px;padding:9px;background:var(--ib-panel);cursor:pointer}
.ib-plot-export-format[data-available=false]{opacity:.65;cursor:not-allowed;background:var(--ib-panel2)}
.ib-plot-export-format input{width:auto!important;margin-top:3px;accent-color:var(--ib-accent,#248464)}
.ib-plot-export-format>span{display:grid;gap:3px;min-width:0;flex:1}
.ib-plot-export-format b{font-size:13px;color:var(--ib-text)}
.ib-plot-export-format small{font-size:11px;line-height:1.5;color:var(--ib-muted)}
.ib-plot-export-format em{font-size:10px;font-style:normal;color:var(--ib-accent,#248464);white-space:nowrap}
.ib-plot-export-errors{margin:0;padding-left:20px;color:var(--ib-red,#b54235);font-size:12px;line-height:1.6}
.ib-plot-export-warnings{margin:0;padding-left:20px;color:#8c5a00;font-size:12px;line-height:1.6}
.ib-plot-artifact-version{border:1px solid var(--ib-line);border-radius:10px;background:var(--ib-panel);overflow:hidden}
.ib-plot-artifact-version[data-current=true]{border-color:var(--ib-accent,#248464)}
.ib-plot-artifact-version>header{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:var(--ib-panel2);border-bottom:1px solid var(--ib-line)}
.ib-plot-artifact-version>header b{font-size:13px}
.ib-plot-artifact-version>header small{font-size:11px;color:var(--ib-muted)}
.ib-plot-artifact-files{display:grid}
.ib-plot-artifact-file{display:grid;grid-template-columns:58px minmax(0,1fr) auto;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid var(--ib-line);min-width:0}
.ib-plot-artifact-file:last-child{border-bottom:0}
.ib-plot-artifact-badge{font-size:10px;text-align:center;border:1px solid var(--ib-line);border-radius:5px;padding:3px 4px;color:var(--ib-muted);text-transform:uppercase}
.ib-plot-artifact-copy{display:grid;gap:2px;min-width:0}
.ib-plot-artifact-copy b{font-size:12px;color:var(--ib-text);font-weight:600}
.ib-plot-artifact-copy small{font-size:10px;color:var(--ib-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-plot-artifact-actions{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.ib-plot-artifact-actions .ib-btn{font-size:11px;padding:4px 8px}
.ib-plot-artifact-history{display:grid;gap:8px}
.ib-plot-artifact-history>h3{margin:8px 0 0;font-size:13px;color:var(--ib-muted)}
@media(max-width:700px){.ib-plot-output{width:100%;height:100%;border-radius:0}.ib-plot-output-body{padding:12px}.ib-plot-preset-grid,.ib-plot-export-formats{grid-template-columns:1fr}.ib-plot-artifact-file{grid-template-columns:50px minmax(0,1fr);align-items:start}.ib-plot-artifact-actions{grid-column:1/-1;justify-content:flex-start}.ib-plot-output-tabs{padding:8px}}
`;
