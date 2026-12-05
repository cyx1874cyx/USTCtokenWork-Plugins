export const reagentsCss = `
.ib-overlay .ib-reagents{container-type:inline-size;padding:0 0 28px;font-size:15px;min-height:calc(100vh - 200px);display:flex;flex-direction:column}
.ib-overlay .ib-reagents.is-dragging{outline:2px dashed var(--ib-accent);outline-offset:6px;border-radius:12px}
.ib-overlay .ib-reagent-cloud-icon{width:14px;height:14px;flex:0 0 auto;opacity:.75}
.ib-overlay .ib-reagent-fullscreen{justify-content:center;align-items:center;min-height:60vh}
.ib-overlay .ib-reagent-empty-hero,.ib-overlay .ib-reagent-exploring-card{margin:auto;width:min(560px,100%);text-align:center;padding:48px 32px;border:2px dashed var(--ib-line);border-radius:16px;background:var(--ib-row-base);display:flex;flex-direction:column;align-items:center;gap:14px}
.ib-overlay .ib-reagent-empty-hero.is-dragging{border-color:var(--ib-accent);background:var(--ib-accent-soft)}
.ib-overlay .ib-reagent-empty-icon{font-size:44px;line-height:1}
.ib-overlay .ib-reagent-empty-hero h2,.ib-overlay .ib-reagent-exploring-card h2{margin:0;font-size:22px}
.ib-overlay .ib-reagent-empty-hero p,.ib-overlay .ib-reagent-exploring-card p{margin:0;color:var(--ib-soft);line-height:1.65;max-width:440px}
.ib-overlay .ib-reagent-empty-hero small{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-empty-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px}
.ib-overlay .ib-btn.ib-reagent-cloud-import{background:#fff!important;color:#111!important;border:1px solid #cfcfcf}
.ib-overlay .ib-btn.ib-reagent-cloud-import:hover{background:#f3f3f3!important;color:#111!important}
.ib-overlay .ib-btn.ib-reagent-cloud-import:disabled{opacity:.6;cursor:not-allowed}
.ib-overlay .ib-reagent-exploring-card{border-style:solid}
.ib-overlay .ib-reagent-exploring-file{font-weight:600;color:var(--ib-text)!important}
.ib-overlay .ib-reagent-exploring-stage{font-size:14px;color:var(--ib-accent-ink)!important}
.ib-overlay .ib-reagent-exploring-steps{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px;font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-spinner{width:38px;height:38px;border:3px solid var(--ib-line);border-top-color:var(--ib-accent);border-radius:50%;animation:ib-reagent-spin .85s linear infinite}
@keyframes ib-reagent-spin{to{transform:rotate(360deg)}}
.ib-overlay .ib-reagent-search-line{display:flex;gap:10px;align-items:center}
.ib-overlay .ib-reagent-search input{flex:1;min-width:0;height:44px;border:1px solid var(--ib-line);border-radius:8px;padding:10px 14px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-reagent-search input:focus{outline:2px solid var(--ib-accent);outline-offset:1px}
.ib-overlay .ib-reagent-filters{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0}
.ib-overlay .ib-reagent-kinds{display:flex;gap:7px;flex-wrap:wrap;margin-right:auto}
.ib-overlay .ib-reagent-kinds button{display:flex;gap:7px;align-items:center}
.ib-overlay .ib-reagent-kinds button[aria-pressed=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-color:var(--ib-accent)}
.ib-overlay .ib-reagent-kinds button span{font-size:12px;opacity:.8}
.ib-overlay .ib-reagent-filters label{display:flex;gap:7px;align-items:center;font-size:14px;min-width:0}
.ib-overlay .ib-reagent-filters select{min-height:34px;max-width:220px;border:1px solid var(--ib-line);border-radius:7px;background:var(--ib-bg);color:var(--ib-text);padding:4px 8px;font:inherit}
.ib-overlay .ib-reagent-agent-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 14px;border-radius:9px;background:var(--ib-row-alt);border:1px solid var(--ib-hair);margin-bottom:14px;font-size:13px}
.ib-overlay .ib-reagent-agent-info{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}
.ib-overlay .ib-reagent-schema-pill{padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-agent-actions{display:flex;gap:6px;flex-shrink:0}
.ib-overlay .ib-reagent-source-warning{padding:10px 12px;border:1px solid var(--ib-line);background:var(--ib-accent-soft);border-radius:7px;font-size:14px;margin-bottom:12px}
.ib-overlay .ib-reagent-results-head{display:flex;gap:12px;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:14px}
.ib-overlay .ib-reagent-results-head span{color:var(--ib-soft);font-size:13px}
.ib-overlay .ib-reagent-row{display:grid;grid-template-columns:minmax(220px,2.4fr) minmax(110px,1fr) minmax(90px,.8fr) auto;gap:14px;align-items:center;padding:16px 12px;border-bottom:1px solid var(--ib-hair);background:var(--ib-row-base);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-row:nth-child(even){background:var(--ib-row-alt)}
.ib-overlay .ib-reagent-row:hover{background:var(--ib-accent-soft)}
.ib-overlay .ib-reagent-row>div{display:grid;gap:5px;min-width:0;line-height:1.55}
.ib-overlay .ib-reagent-title-line{display:flex;align-items:flex-start;gap:6px;min-width:0}
.ib-overlay .ib-reagent-star{border:0;background:transparent;color:var(--ib-soft);font-size:17px;line-height:1.5;padding:0 2px;cursor:pointer;flex-shrink:0}
.ib-overlay .ib-reagent-star[aria-pressed=true]{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-star:hover{color:var(--ib-accent)}
.ib-overlay .ib-reagent-name{display:block;text-align:left;border:0;background:transparent;color:var(--ib-text);font:inherit;font-size:16px;font-weight:600;padding:0;cursor:pointer;overflow-wrap:anywhere;line-height:1.55}
.ib-overlay .ib-reagent-name:hover{color:var(--ib-accent-ink)}
.ib-overlay .ib-reagent-subtitle{font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-identifiers{display:flex;gap:5px 10px;flex-wrap:wrap;font-size:13px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-identifiers span{padding:1px 7px;border-radius:6px;background:var(--ib-bg);border:1px solid var(--ib-hair)}
.ib-overlay .ib-reagent-row small{font-size:12px;color:var(--ib-soft)}
.ib-overlay .ib-reagent-row-actions{display:flex!important;gap:6px;align-items:center;justify-content:flex-end}
.ib-overlay .ib-reagent-pagination{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:18px 0;font-size:14px;color:var(--ib-soft)}
.ib-overlay.ib-reagent-modal{position:fixed;inset:0;z-index:9000;background:#0005;display:grid;place-items:center;padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail{width:min(760px,100%);max-height:calc(100vh - 48px);overflow:auto;border:1px solid var(--ib-line);border-radius:13px;background:var(--ib-bg);padding:24px;box-sizing:border-box}
.ib-overlay .ib-reagent-detail header{display:flex;align-items:flex-start;gap:16px;justify-content:space-between}
.ib-overlay .ib-reagent-detail h2{font-size:20px;line-height:1.5;margin:0;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail p{font-size:14px;color:var(--ib-soft);overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dl>div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;padding:9px 0;border-top:1px solid var(--ib-hair);font-size:14px;line-height:1.6}
.ib-overlay .ib-reagent-detail dt{color:var(--ib-soft)}
.ib-overlay .ib-reagent-detail dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ib-overlay .ib-reagent-detail dd small{display:block;color:var(--ib-soft);font-size:12px;margin-top:4px}
.ib-overlay .ib-reagent-detail footer{display:flex;gap:10px;justify-content:flex-end;margin-top:18px}
.ib-overlay .ib-reagent-cloud-ok{padding:10px 12px;border-radius:8px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);font-size:14px;margin-bottom:12px}
.ib-overlay .ib-reagent-cloud-form{display:grid;gap:14px;margin-top:12px}
.ib-overlay .ib-reagent-cloud-form label{display:grid;gap:6px;font-size:14px}
.ib-overlay .ib-reagent-cloud-form input{height:40px;padding:8px 12px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-bg);color:var(--ib-text);font:inherit}
.ib-overlay .ib-reagent-protocol-box{padding:12px 14px;border-radius:8px;background:var(--ib-row-alt);border:1px solid var(--ib-hair);font-size:12px}
.ib-overlay .ib-reagent-protocol-box pre{margin:8px 0 0;white-space:pre-wrap;font-family:ui-monospace,Consolas,monospace;line-height:1.5;color:var(--ib-soft)}
@container(max-width:760px){.ib-overlay .ib-reagent-row{grid-template-columns:minmax(0,1fr) auto;gap:10px}.ib-overlay .ib-reagent-main{grid-column:1/3}.ib-overlay .ib-reagent-row-actions{grid-column:2}}
.ib-overlay .ib-reagent-progress{width:100%;max-width:360px;height:5px;border-radius:999px;background:var(--ib-line);overflow:hidden;margin-top:2px}
.ib-overlay .ib-reagent-progress span{display:block;height:100%;border-radius:inherit;background:var(--ib-accent);transition:width .25s ease}
.ib-overlay .ib-reagent-exploring-steps span[data-active=true]{color:var(--ib-accent-ink);font-weight:600}
.ib-overlay .ib-reagent-inline-warning{font-size:12px;color:#9a5b00;background:#fff4d6;border:1px solid #f0d28a;border-radius:6px;padding:4px 8px;margin-top:4px;line-height:1.45}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true]{background:#fff8e6}
.ib-overlay .ib-reagent-detail dl>div[data-warning=true] dd small{color:#9a5b00}
.ib-overlay .ib-reagent-stock-badge{display:inline-flex;width:max-content;padding:1px 7px;border-radius:999px;border:1px solid var(--ib-hair);background:var(--ib-row-alt);color:var(--ib-soft);font-size:12px;line-height:1.5}
.ib-overlay .ib-reagent-stock-badge[data-level=low]{color:#9a5b00;background:#fff4d6;border-color:#f0d28a}
.ib-overlay .ib-reagent-stock-badge[data-level=empty]{color:#a12626;background:#ffe9e9;border-color:#f2bcbc}
.ib-overlay .ib-reagent-stock-badge[data-level=normal]{color:#0f766e;background:#e7f8f1;border-color:#b7e5d7}
.ib-overlay .ib-reagent-mapping{width:min(860px,100%)}
.ib-overlay .ib-reagent-mapping-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}
.ib-overlay .ib-reagent-mapping-field{display:grid;gap:6px;font-size:14px;min-width:0;margin:0;padding:0;border:0}
.ib-overlay .ib-reagent-mapping-field>span,.ib-overlay .ib-reagent-mapping-field>legend{padding:0;color:var(--ib-soft);font:inherit;font-size:13px}
.ib-overlay .ib-reagent-mapping-field select{min-height:38px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-bg);color:var(--ib-text);padding:6px 9px;font:inherit;min-width:0}
.ib-overlay .ib-reagent-mapping-options{display:flex;flex-wrap:wrap;gap:6px 12px;max-height:132px;overflow:auto;padding:8px;border:1px solid var(--ib-hair);border-radius:8px;background:var(--ib-row-alt)}
.ib-overlay .ib-reagent-mapping-options label{display:flex;align-items:center;gap:5px;font-size:13px;min-width:calc(50% - 8px);overflow-wrap:anywhere}
@container(max-width:760px){.ib-overlay .ib-reagent-mapping-grid{grid-template-columns:minmax(0,1fr)}}
`;
