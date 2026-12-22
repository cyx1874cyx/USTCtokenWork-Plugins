export const plottingCss=`
.ib-plot-reference{display:flex;flex-wrap:wrap;gap:12px;align-items:center;border:1px dashed var(--ib-accent,#248464);background:var(--ib-panel);padding:14px 16px;border-radius:12px;margin:14px 0}
.ib-plot-reference[data-active=true]{border-style:solid}
.ib-plot-reference>div{flex:1 1 210px;min-width:0;overflow-wrap:anywhere}
.ib-plot-reference p{font-size:12px;line-height:1.6;color:var(--ib-muted);margin:4px 0 0}
.ib-plot-reference img{width:clamp(140px,32%,320px);max-height:230px;object-fit:contain;border-radius:6px;background:white}

.ib-layout-picker{max-height:90vh;display:flex;flex-direction:column;gap:12px}.ib-layout-candidates{overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;min-height:80px}.ib-layout-candidate{display:flex!important;align-items:center;gap:10px;padding:8px;border:1px solid var(--ib-line);border-radius:8px;cursor:pointer}.ib-layout-candidate[data-selected=true]{border-color:var(--ib-accent)}.ib-layout-candidate input{width:auto!important}.ib-layout-candidate img{width:72px;height:60px;object-fit:contain;background:#fff}.ib-layout-candidate span{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}.ib-layout-picker-actions{display:flex;align-items:center;gap:10px}.ib-layout-editor{display:flex;flex-direction:column;width:min(1700px,100%)}.ib-layout-editor>.ib-plot-wizard-head input{font:600 18px Arial;width:min(450px,60vw);padding:4px}.ib-layout-body{display:grid;grid-template-columns:160px minmax(0,1fr) 260px;flex:1;min-height:0;overflow:hidden}.ib-layout-library,.ib-layout-properties{padding:12px;overflow:auto;min-width:0;border-right:1px solid var(--ib-line)}.ib-layout-properties{border-right:0;border-left:1px solid var(--ib-line)}.ib-layout-properties fieldset{border:0;padding:0;margin:0;min-width:0}.ib-layout-properties fieldset>div{display:flex;flex-direction:column;gap:10px}.ib-layout-properties label{display:flex!important;align-items:center;justify-content:space-between;gap:6px;font-size:15px!important}.ib-layout-properties input[type=number]{width:92px;min-width:0;font:inherit;padding:5px}.ib-layout-properties select{width:125px;min-width:0;font:inherit}.ib-layout-properties textarea{width:100%;font:inherit}.ib-layout-check input{width:auto!important}.ib-layout-properties .ib-btn{font-size:13px;padding:5px 7px}.ib-layout-asset{display:grid;width:100%;padding:6px;margin:8px 0;border:1px solid var(--ib-line);border-radius:6px;background:var(--ib-panel);color:var(--ib-text);cursor:pointer;text-align:left;font:12px Arial;overflow-wrap:anywhere}.ib-layout-asset img{width:100%;height:75px;object-fit:contain;background:white}.ib-layout-layer{display:block;width:100%;padding:7px 3px;border:0;border-radius:4px;background:transparent;text-align:left;font:13px Arial;color:var(--ib-text);cursor:pointer;overflow-wrap:anywhere}.ib-layout-layer[data-selected=true]{background:var(--ib-accent-soft,#daf0e8)}.ib-layout-stage{min-width:0;min-height:0;overflow:auto;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--ib-panel2,#e9efed)}.ib-layout-page{flex:none;display:block;touch-action:none;user-select:none;box-shadow:0 1px 14px #0002;background:repeating-conic-gradient(#eee 0% 25%,#fff 0% 50%) 0 0/16px 16px}.ib-layout-button-grid{display:grid!important;grid-template-columns:1fr 1fr;gap:5px}.ib-layout-editor .ib-plot-editor-foot{flex-wrap:wrap;gap:8px}.ib-layout-editor .ib-plot-editor-foot label{display:flex;gap:5px;align-items:center}.ib-layout-editor .ib-plot-editor-foot [role=alert]{flex-basis:100%;overflow-wrap:anywhere}.ib-layout-editor .ib-plot-editor-foot small{flex-basis:100%;color:var(--ib-muted)}@media(max-width:900px){.ib-layout-body{grid-template-columns:100px minmax(0,1fr) 210px}.ib-layout-properties{padding:8px}.ib-layout-stage{padding:12px}}@media(max-width:650px){.ib-layout-body{grid-template-columns:minmax(0,1fr) 180px}.ib-layout-library{display:none}.ib-layout-properties label{font-size:12px!important}.ib-layout-properties input[type=number]{width:75px}.ib-layout-stage{padding:5px}}
.ib-image-editor{display:flex;flex-direction:column}.ib-image-editor-body{display:grid;grid-template-columns:minmax(0,1fr) 240px;flex:1;min-height:0;overflow:auto;gap:16px;padding:16px}.ib-image-stage{display:flex;align-items:center;justify-content:center;min-width:0;min-height:240px;overflow:hidden;background:repeating-conic-gradient(#e8e8e8 0% 25%,#fff 0% 50%) 0 0/20px 20px}.ib-image-stage canvas{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain}.ib-image-crop-stage{position:relative;overflow:hidden;max-width:100%;flex:none;touch-action:none}.ib-image-crop-stage>img{display:block;width:100%;height:auto;user-select:none}.ib-image-crop-box{position:absolute;border:2px solid #168b6a;box-shadow:0 0 0 9999px #0007;box-sizing:border-box;cursor:move;touch-action:none}.ib-image-crop-handle{position:absolute;width:16px;height:16px;padding:0;border:2px solid white;background:#168b6a;touch-action:none}.ib-image-crop-handle[data-corner=nw]{left:0;top:0;cursor:nwse-resize}.ib-image-crop-handle[data-corner=ne]{right:0;top:0;cursor:nesw-resize}.ib-image-crop-handle[data-corner=sw]{left:0;bottom:0;cursor:nesw-resize}.ib-image-crop-handle[data-corner=se]{right:0;bottom:0;cursor:nwse-resize}.ib-image-properties{display:flex;flex-direction:column;gap:10px;min-width:0;font-size:16px}.ib-image-editor .ib-image-properties label{display:flex;align-items:center;justify-content:space-between;gap:8px}.ib-image-properties input{width:110px;min-width:0;font:inherit;padding:5px}.ib-image-properties p{margin:4px 0}.ib-image-editor .ib-plot-editor-foot{flex-wrap:wrap}.ib-image-editor .ib-plot-editor-foot [role=alert]{flex:1;min-width:160px}@media(max-width:650px){.ib-image-editor-body{grid-template-columns:minmax(0,1fr)}.ib-image-properties{display:grid;grid-template-columns:1fr 1fr}}
.ib-plot-origin-connection{position:relative;display:inline-block;margin:0 0 10px}.ib-plot-canvas-toolbar .ib-plot-origin-connection,.ib-plot-main-actions .ib-plot-origin-connection{margin:0}.ib-plot-origin-connection[data-connected=true]>button,.ib-plot-origin-connection[data-tone=ready]>button{color:var(--ib-accent,#248464)}.ib-plot-origin-connection[data-tone=warn]>button{color:#b45309}.ib-plot-origin-connection[data-connected=false]>button,.ib-plot-origin-connection[data-tone=danger]>button{color:var(--ib-red,#b54235)}.ib-plot-origin-details{position:absolute;top:calc(100% + 6px);left:0;z-index:60;width:360px;max-width:85vw;padding:14px;border:1px solid var(--ib-line);border-radius:10px;background:var(--ib-panel,#fff);color:var(--ib-text);box-shadow:0 8px 25px #0002;white-space:normal;font-size:13.5px;line-height:1.55;text-align:left}.ib-plot-origin-details p{margin:6px 0;overflow-wrap:anywhere}.ib-plot-origin-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.ib-plot-origin-close{border:0;background:transparent;color:var(--ib-muted,#64748b);cursor:pointer;font-size:18px;line-height:1;padding:2px 6px;border-radius:4px}.ib-plot-origin-close:hover{background:var(--ib-hover,#f1f5f9);color:var(--ib-text)}.ib-plot-origin-suggestions{margin:6px 0 10px 18px;padding:0;font-size:12.5px;line-height:1.55}.ib-plot-origin-suggestions li+li{margin-top:4px}.ib-plot-origin-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.ib-plot-local-full{width:min(900px,100%);background:#fff}
.ib-plot-axis-tabs{display:flex;gap:4px;margin-bottom:12px}.ib-plot-axis-tabs button{flex:1;padding:7px 3px;border:1px solid var(--ib-line);border-radius:6px;background:var(--ib-panel);color:var(--ib-text);cursor:pointer}.ib-plot-axis-tabs button[aria-selected=true]{background:var(--ib-accent-soft,#daf0e8);color:var(--ib-accent,#248464)}
.ib-plot-comparison{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:14px;width:100%}.ib-plot-comparison figure{margin:0;min-width:0}.ib-plot-comparison figcaption{font-size:12px}.ib-plot-comparison figure img,.ib-plot-comparison>svg{display:block;width:100%;max-width:100%;height:auto;max-height:max(120px,calc(100vh - 340px));object-fit:contain;object-position:top center}.ib-plot-paper:has(.ib-plot-comparison){width:95%!important}.ib-plot-native-warning{padding:8px;color:#8c5a00}
.ib-plot-sketch{min-width:0}.ib-plot-sketch>small{display:block;font-size:12px;color:#8c5a00}.ib-plot-paper figure{margin:0;min-width:0}.ib-plot-paper figure img{display:block;max-width:100%;height:auto}
.ib-plot-native-frame{position:relative}
.ib-plot-sync-badge{position:absolute;top:10px;right:10px;z-index:8;padding:4px 10px;border-radius:999px;background:rgba(15,23,42,.74);color:#fff;font-size:12px;line-height:1.4;pointer-events:none;box-shadow:0 2px 8px rgba(15,23,42,.18)}
.ib-plot-wizard:has(.ib-plot-editor[data-native-pixels]){width:min(2200px,100%);height:min(2200px,100%)}
.ib-plot-canvas-toolbar{flex-wrap:wrap}
.ib-plotting{position:relative;min-height:100%;padding:6px;box-sizing:border-box}.ib-plot-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}.ib-plot-toolbar h2{font-size:20px;margin:0 0 6px}.ib-plot-toolbar p{margin:0;color:var(--ib-muted);font-size:13px}.ib-plotting .ib-btn,.ib-plot-backdrop .ib-btn,.ib-plot-main-actions .ib-btn{font:inherit;font-size:13px;padding:8px 13px;white-space:nowrap}.ib-plotting .ib-btn[data-primary],.ib-plot-backdrop .ib-btn[data-primary],.ib-plot-main-actions .ib-btn[data-primary]{background:var(--ib-fill,var(--ib-accent,#248464));color:var(--ib-fill-ink,#fff);border-color:transparent}.ib-plot-empty{width:100%;min-height:290px;border:1px dashed var(--ib-line);border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:var(--ib-panel);color:var(--ib-muted);font:inherit;cursor:pointer}.ib-plot-empty b{color:var(--ib-text);font-size:17px}.ib-plot-notice{color:var(--ib-accent,#248464);font-size:13px}.ib-plot-drop-hint{position:absolute;inset:0;display:grid;place-items:center;background:var(--ib-accent-soft,#daf0e8);color:var(--ib-text);border:2px dashed var(--ib-accent,#248464);border-radius:14px;pointer-events:none;font-size:20px;z-index:10}.ib-plot-progress{font-size:11px;color:var(--ib-accent,#248464)}
.ib-plot-backdrop{position:fixed;inset:var(--ib-native-top,0px) 0 0;z-index:10020;background:#0007;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;font:14px/1.55 Arial,'Microsoft YaHei',sans-serif;color:var(--ib-text)}.ib-plot-backdrop *{box-sizing:border-box}.ib-plot-import{width:min(630px,100%);border:1px solid var(--ib-line);border-radius:18px;background:var(--ib-panel);padding:24px;box-shadow:0 25px 100px #0003}.ib-plot-import header,.ib-plot-wizard-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.ib-plot-import h3{font-size:22px;margin:0}.ib-plot-import-steps{list-style:none;margin:20px 0;padding:0;display:grid;gap:8px;color:var(--ib-muted)}.ib-plot-upload-zone{width:100%;min-height:220px;border:1px dashed var(--ib-accent,#248464);border-radius:12px;background:var(--ib-panel2);color:var(--ib-text);display:flex;flex-direction:column;justify-content:center;align-items:center;gap:12px;font:inherit;cursor:pointer}.ib-plot-upload-zone svg{color:var(--ib-accent,#248464)}.ib-plot-upload-zone span{font-size:12px;color:var(--ib-muted)}.ib-plot-wizard{width:min(1320px,100%);height:min(850px,100%);min-height:0;display:flex;flex-direction:column;border-radius:16px;border:1px solid var(--ib-line);background:var(--ib-panel);overflow:hidden;box-shadow:0 25px 100px #0004}.ib-plot-wizard-head{flex:none;padding:16px 22px;border-bottom:1px solid var(--ib-line)}.ib-plot-wizard-head b{display:block;font-size:17px}.ib-plot-wizard-head small{color:var(--ib-muted)}.ib-plot-head-actions{display:flex;align-items:center;gap:12px}.ib-plot-head-actions .ib-plot-zoom{flex-direction:row!important;align-items:center;gap:6px;font-size:12px;color:var(--ib-muted);white-space:nowrap}.ib-plot-head-actions .ib-plot-zoom select{width:96px}.ib-plot-steps{display:flex;gap:8px;padding:14px 22px;border-bottom:1px solid var(--ib-line);flex:none}.ib-plot-steps button{flex:1;display:flex;align-items:center;justify-content:center;gap:10px;padding:8px;border:0;border-radius:7px;background:transparent;color:var(--ib-muted);font:inherit;cursor:pointer}.ib-plot-steps span{width:26px;height:26px;display:grid;place-items:center;border:1px solid var(--ib-line);border-radius:50%;font-size:12px}.ib-plot-steps button[data-active=true]{background:var(--ib-accent-soft,#daf0e8);color:var(--ib-accent-ink,#155a42)}.ib-plot-steps button[data-active=true] span{background:var(--ib-fill,var(--ib-accent,#248464));color:var(--ib-fill-ink,#fff);border-color:transparent}.ib-plot-steps button:disabled{opacity:.4;cursor:default}.ib-plot-job{flex:none;display:flex;align-items:center;gap:10px;padding:10px 22px;background:var(--ib-panel2);color:var(--ib-accent,#248464)}.ib-plot-spinner{width:16px;height:16px;border:2px solid var(--ib-line);border-top-color:currentColor;border-radius:50%;animation:ib-plot-spin 1s linear infinite}@keyframes ib-plot-spin{to{transform:rotate(360deg)}}.ib-plot-wizard>.ib-error{flex:none;margin:8px 20px;max-height:100px;overflow:auto}.ib-plot-data,.ib-plot-choose{flex:1;min-height:0;overflow:auto;padding:18px 22px}.ib-plot-data h3,.ib-plot-choose h3{margin:0 0 8px}.ib-plot-data-file{display:flex;gap:15px;align-items:center;padding:14px;background:var(--ib-panel2);border-radius:9px}.ib-plot-data-file span{flex:1;color:var(--ib-muted)}.ib-plot-form-grid{display:grid;grid-template-columns:2fr 1fr 1fr;gap:14px;margin:18px 0}.ib-plot-backdrop label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--ib-muted)}.ib-plot-backdrop input:not([type=checkbox]):not([type=radio]),.ib-plot-backdrop select,.ib-plot-backdrop textarea{min-width:0;width:100%;padding:8px 9px;border:1px solid var(--ib-line);border-radius:6px;background:var(--ib-panel);color:var(--ib-text);font:inherit;outline:none}.ib-plot-backdrop input:focus,.ib-plot-backdrop select:focus,.ib-plot-backdrop textarea:focus{border-color:var(--ib-accent,#248464)}.ib-plot-backdrop input[type=checkbox],.ib-plot-backdrop input[type=radio]{accent-color:var(--ib-accent,#248464)}.ib-plot-backdrop textarea{min-height:60px;resize:vertical}.ib-plot-backdrop .ib-muted{font-size:12px;line-height:1.7}.ib-plot-data footer,.ib-plot-choose footer{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}.ib-plot-table-scroll{overflow:auto;max-height:230px;border:1px solid var(--ib-line);border-radius:8px}.ib-plot-profile table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}.ib-plot-profile th,.ib-plot-profile td{padding:7px 12px;text-align:left;border-bottom:1px solid var(--ib-line)}.ib-plot-profile th{background:var(--ib-panel2)}.ib-plot-profile th small{display:block;color:var(--ib-muted);font-weight:400}.ib-plot-profile details{margin-top:10px;color:var(--ib-muted);font-size:12px}.ib-plot-choose-head p{margin:0 0 16px;color:var(--ib-muted);font-size:12px}.ib-plot-recommendations{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ib-plot-choice{display:flex;align-items:center;gap:12px;position:relative;text-align:left;padding:17px 15px 24px;border:1px solid var(--ib-line);border-radius:10px;background:var(--ib-panel);color:var(--ib-text);font:inherit;cursor:pointer}.ib-plot-choice[data-selected=true]{border:2px solid var(--ib-accent,#248464);padding:16px 14px 23px;background:var(--ib-accent-soft,#daf0e8)}.ib-plot-choice svg{flex:none;color:var(--ib-accent,#248464)}.ib-plot-rank{align-self:flex-start;font-size:11px;color:var(--ib-muted)}.ib-plot-choice b{font-size:15px}.ib-plot-choice em{display:inline-block;margin-left:10px;color:var(--ib-accent,#248464);font-size:10px;font-style:normal}.ib-plot-choice p{margin:7px 0 0;font-size:12px;color:var(--ib-muted);line-height:1.65}.ib-plot-choice>small{position:absolute;left:53px;bottom:5px;font-size:9px;color:var(--ib-muted)}.ib-plot-mapping{margin-top:18px;padding:15px;border:1px solid var(--ib-line);border-radius:9px}.ib-plot-mapping h4{margin:0 0 9px}.ib-plot-column-map{display:flex;gap:18px;align-items:flex-start}.ib-plot-column-map>label{min-width:170px}.ib-plot-column-map fieldset{display:flex;flex-wrap:wrap;gap:10px 16px;flex:1;border:1px solid var(--ib-line);border-radius:6px;padding:8px 12px}.ib-plot-column-map fieldset label,.ib-plot-check{flex-direction:row!important;align-items:center;gap:6px!important}
.ib-plot-editor{min-height:0;flex:1;display:flex;flex-direction:column}.ib-plot-canvas-toolbar{display:flex;align-items:center;gap:8px;padding:10px 18px;border-bottom:1px solid var(--ib-line);flex:none}.ib-plot-canvas-toolbar>label{flex-direction:row;align-items:center;margin-left:8px}.ib-plot-canvas-toolbar select{width:85px}.ib-plot-render-state{margin-left:auto;color:var(--ib-muted);font-size:12px}.ib-plot-editor-body{flex:1;min-height:0;display:grid;grid-template-columns:135px minmax(0,1fr) 228px}.ib-plot-object-tree{padding:16px 10px;border-right:1px solid var(--ib-line);overflow:auto}.ib-plot-object-tree>b{display:block;color:var(--ib-muted);font-size:11px;margin:0 6px 12px}.ib-plot-object-tree button{display:block;width:100%;border:0;text-align:left;border-radius:6px;background:transparent;color:var(--ib-text);font:inherit;font-size:12px;padding:10px 9px;cursor:pointer}.ib-plot-object-tree button[data-selected=true]{background:var(--ib-accent-soft,#daf0e8);color:var(--ib-accent-ink,#155a42)}.ib-plot-canvas-scroll{overflow:auto;min-height:0;background:repeating-conic-gradient(var(--ib-panel2) 0% 25%,var(--ib-panel) 0% 50%) 50%/18px 18px;padding:28px 20px;display:block}.ib-plot-paper{max-width:none;min-width:200px;box-shadow:0 3px 17px #0002;background:white;margin:0 auto}.ib-plot-paper>img{display:block;width:100%;height:auto;user-select:none}.ib-plot-canvas-pending{min-height:330px;display:flex;align-items:center;justify-content:center;flex-direction:column;padding:25px;color:#697c75;text-align:center;font-size:13px}.ib-plot-properties{padding:15px 16px;border-left:1px solid var(--ib-line);overflow:auto}.ib-plot-properties h4{font-size:14px;margin:0 0 16px}.ib-plot-properties label{margin-bottom:12px}.ib-plot-legend-locator{position:relative;width:100%;height:140px;border:1px solid var(--ib-line);background:var(--ib-panel2);touch-action:none;margin:16px 0 24px;cursor:crosshair;outline-offset:3px}.ib-plot-legend-locator>span{position:absolute;transform:translate(-50%,-50%);padding:2px 7px;border:1px solid var(--ib-accent,#248464);border-radius:4px;background:var(--ib-panel);color:var(--ib-accent,#248464);font-size:11px;pointer-events:none}.ib-plot-editor-foot{display:flex;align-items:center;gap:9px;padding:13px 18px;border-top:1px solid var(--ib-line);flex:none}.ib-plot-editor-foot>span{flex:1;color:var(--ib-muted);font-size:12px}.ib-plot-backdrop button:disabled{opacity:.5;cursor:not-allowed}
@media(max-width:1050px){.ib-plot-editor-body{grid-template-columns:110px minmax(0,1fr) 205px}.ib-plot-recommendations{grid-template-columns:1fr}.ib-plot-form-grid{grid-template-columns:1fr 1fr}.ib-plot-form-grid>label:first-child{grid-column:1/-1}}
@media(max-width:700px){.ib-plot-backdrop{padding:0}.ib-plot-wizard{width:100%;height:100%;border-radius:0}.ib-plot-steps{padding:8px;gap:2px}.ib-plot-steps button{font-size:11px;gap:5px}.ib-plot-steps span{width:21px;height:21px;flex:none}.ib-plot-editor-body{grid-template-columns:minmax(0,1fr) 180px;grid-template-rows:auto minmax(0,1fr)}.ib-plot-object-tree{grid-column:1/-1;display:flex;gap:4px;padding:6px;border-bottom:1px solid var(--ib-line)}.ib-plot-object-tree>b{display:none}.ib-plot-object-tree button{width:auto;white-space:nowrap;font-size:11px;padding:6px}.ib-plot-properties{padding:12px 10px}.ib-plot-canvas-scroll{padding:15px 8px}.ib-plot-canvas-toolbar{padding:8px;flex-wrap:wrap}.ib-plot-render-state{display:none}.ib-plot-editor-foot{flex-wrap:wrap;padding:10px}.ib-plot-editor-foot>span{flex-basis:100%}.ib-plot-column-map{flex-direction:column}.ib-plot-column-map fieldset{width:100%}.ib-plot-toolbar{align-items:flex-start}.ib-plot-toolbar p{font-size:11px}.ib-plot-data,.ib-plot-choose{padding:14px}.ib-plot-form-grid{grid-template-columns:1fr}.ib-plot-choice{gap:7px}.ib-plot-choice svg{width:60px}.ib-plot-data-file{flex-wrap:wrap}.ib-plot-data-file b{width:100%;overflow-wrap:anywhere}}
.ib-plot-paper{position:relative}.ib-plot-canvas-handles{position:absolute;inset:0;pointer-events:none}.ib-plot-axis-hit{position:absolute;padding:0;border:0;background:transparent;pointer-events:auto;cursor:pointer}.ib-plot-axis-hit:hover,.ib-plot-axis-hit:focus-visible{outline:2px solid var(--ib-accent,#248464);outline-offset:-2px;background:#2484640c}.ib-plot-legend-handle{position:absolute;transform:translate(-50%,-50%);width:25px;height:25px;border:1px solid var(--ib-accent,#248464);border-radius:50%;background:#fff;color:#248464;pointer-events:auto;cursor:move;touch-action:none;opacity:.2;font:16px Arial}.ib-plot-legend-handle[data-selected=true],.ib-plot-legend-handle:hover,.ib-plot-legend-handle:focus-visible{opacity:1}.ib-plot-image-scroll{flex:1;min-height:0;overflow:auto;display:grid;place-items:start center;background:var(--ib-panel2);padding:22px}.ib-plot-image-scroll img{display:block;max-width:100%;max-height:100%;object-fit:contain;background:white;box-shadow:0 3px 16px #0002}
.ib-plot-choice[data-selected=false]{border:1px solid var(--ib-line);padding:17px 15px 24px;background:var(--ib-panel)}.ib-plot-steps button[data-active=false]{background:transparent;color:var(--ib-muted)}.ib-plot-steps button[data-active=false] span{background:transparent;color:inherit;border:1px solid var(--ib-line)}.ib-plot-object-tree button[data-selected=false]{background:transparent;color:var(--ib-text)}.ib-wb .ib-plot-toolbar>div{display:none}.ib-wb .ib-plot-toolbar{justify-content:flex-end;margin-bottom:14px}.ib-plotting{container-type:inline-size;container-name:ib-plot-panel}.ib-plot-canvas-toolbar select{width:105px}@container ib-plot-panel (max-width:750px){}
.ib-wb-project-page[data-workspace=plotting]>.ib-memory-drawer{display:none}
.ib-plot-native-scene{position:absolute;inset:0;pointer-events:none}.ib-plot-geometry-hits{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}.ib-plot-geometry-hits [data-column]{cursor:pointer;pointer-events:stroke}.ib-plot-object-handle{position:absolute;transform:translate(-50%,-50%);padding:3px 7px;max-width:170px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;border:1px dashed var(--ib-accent,#248464);border-radius:4px;background:#fff;color:#248464;font:11px Arial;pointer-events:auto;touch-action:none;cursor:move;opacity:.08}.ib-plot-object-handle[data-selected=true],.ib-plot-object-handle:hover,.ib-plot-object-handle:focus-visible{opacity:1}.ib-plot-properties h5{font-size:12px;padding-top:10px;border-top:1px solid var(--ib-line);margin:18px 0 12px}.ib-plot-checks{display:flex;flex-wrap:wrap;gap:4px 10px}.ib-plot-small-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ib-plot-legend-order{display:flex;align-items:center;gap:5px;margin:8px 0}.ib-plot-legend-order>span{flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px}.ib-plot-legend-order .ib-btn{padding:3px 7px}.ib-plot-annotation-add{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}.ib-plot-annotation-add .ib-btn{font-size:11px;padding:5px 8px}.ib-plot-object-button{display:block;width:100%;padding:6px;border:1px solid var(--ib-line);background:var(--ib-panel);color:var(--ib-text);border-radius:5px;margin-bottom:6px;cursor:pointer}.ib-plot-object-button[data-selected=true]{border-color:var(--ib-accent,#248464)}.ib-plot-panel-editor{border:1px solid var(--ib-line);margin:14px 0;padding:10px}.ib-plot-panel-handle{position:absolute;border:1px dashed transparent;pointer-events:none}.ib-plot-panel-handle:hover{border-color:#139680}.ib-plot-panel-handle button{position:absolute;pointer-events:auto;background:#fff;color:#248464;border:1px solid #248464;border-radius:4px;padding:2px 5px;touch-action:none;opacity:.35}.ib-plot-panel-handle:hover button,.ib-plot-panel-handle button:focus-visible{opacity:1}.ib-plot-panel-move{left:0;top:0;cursor:move}.ib-plot-panel-resize{bottom:0;right:0;cursor:nwse-resize}.ib-plot-properties input[type=color]{height:34px;padding:3px!important}.ib-plot-object-tree button{overflow:hidden;text-overflow:ellipsis}

/* Editor UI typography; exported Origin figure typography is independent. */
.ib-plot-editor .ib-plot-object-tree,.ib-plot-editor .ib-plot-object-tree *,.ib-plot-editor .ib-plot-properties,.ib-plot-editor .ib-plot-properties *{font-size:22px!important;line-height:1.45}
.ib-plot-editor-body{grid-template-columns:190px minmax(0,1fr) 360px}
.ib-plot-properties input,.ib-plot-properties select{min-height:42px;max-width:100%}
.ib-plot-axis-tabs button{white-space:normal;min-width:0}
@media(max-width:900px){.ib-plot-editor-body{grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:auto minmax(0,1fr)}.ib-plot-object-tree{grid-column:1/-1;display:flex;overflow:auto;gap:4px}.ib-plot-object-tree>b{display:none}.ib-plot-object-tree button{width:auto;flex-shrink:0;white-space:nowrap}}
@media(max-width:580px){.ib-plot-editor-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(200px,1fr) minmax(160px,.8fr)}.ib-plot-properties{border-left:0;border-top:1px solid var(--ib-line)}}
.ib-plot-main-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}
.ib-plot-selection-grid{display:grid;grid-template-columns:minmax(160px,220px) minmax(0,1fr);gap:14px;align-items:start}
.ib-plot-selection-grid fieldset{display:flex;flex-wrap:wrap;gap:8px 14px;border:1px solid var(--ib-line);border-radius:6px;padding:8px 12px;min-width:0}
.ib-plot-templates{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:16px}
.ib-plot-templates h4{grid-column:1/-1;margin:0}
.ib-plot-template{display:flex;flex-direction:column;gap:6px;text-align:left;padding:12px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-panel);color:var(--ib-text);font:inherit;cursor:pointer}
.ib-plot-template[data-selected=true]{border:2px solid var(--ib-accent,#248464);padding:11px;background:var(--ib-accent-soft,#daf0e8)}.ib-plot-template[data-selected=true] b{color:var(--ib-accent-ink,#155a42)}
.ib-plot-template em{font-size:10px;font-style:normal;color:var(--ib-accent,#248464)}
.ib-plot-template p{margin:0;font-size:12px;color:var(--ib-muted);line-height:1.6}
.ib-plot-template small{color:var(--ib-muted)}
.ib-plot-plan-note{margin:10px 22px 0;padding:8px 12px;border-radius:7px;background:var(--ib-panel2);color:var(--ib-text);font-size:13px}
@media(max-width:700px){.ib-plot-selection-grid{grid-template-columns:1fr}}

.ib-plot-browser{display:grid;min-width:0;grid-template-columns:minmax(0,1fr) clamp(310px,29%,440px);gap:clamp(18px,2.3cqw,40px);align-items:start;color:var(--ib-text)}

.ib-plot-library{min-width:0}
.ib-plot-detail-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ib-plot-folders,.ib-plot-folder-edit{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ib-plot-folders{position:sticky;top:0;z-index:2;background:var(--ib-bg,#fff);padding:6px 0;margin-bottom:10px}
.ib-plot-folders .ib-lit-folder{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-plot-folders .ib-lit-folder[data-active=true]{background:var(--ib-accent-soft,#edf3ff);color:var(--ib-accent)}
.ib-plot-folders .ib-lit-folder[data-drop-folder=true]{outline:2px dashed var(--ib-accent);outline-offset:1px}
.ib-plot-folders .ib-btn{min-height:32px;padding:4px 10px}
.ib-plot-folder-edit [role=alert]{color:var(--ib-danger,#b44)}
.ib-plot-placeholder{min-height:300px;color:var(--ib-muted)}
.ib-plot-placeholder b{font-size:20px;color:var(--ib-text)}
.ib-plot-placeholder p{margin:70px 0 8px;text-align:center}
.ib-plot-placeholder small{display:block;text-align:center}
.ib-plot-main-actions [data-plot-guide=panel-layout]:disabled{opacity:.45;cursor:not-allowed}
.ib-plot-detail-tools{display:flex;align-items:center;gap:8px;flex:none}
.ib-plot-detail-tools .ib-plot-detail-tool{box-sizing:border-box;width:42px;height:42px;padding:0}
.ib-plot-detail-tool svg{display:block;width:24px;height:24px;pointer-events:none}
.ib-plot-detail-tool:focus-visible,.ib-plot-detail-actions button:focus-visible{outline:2px solid var(--ib-accent,#3775eb);outline-offset:2px}
.ib-plot-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--plot-tile-size)),1fr));gap:16px}
.ib-plot-tile,.ib-plot-detail-picture{appearance:none;box-sizing:border-box;min-width:0;margin:0;color:inherit;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:12px;background:transparent}
.ib-plot-tile{position:relative;display:grid;gap:9px;grid-template-columns:minmax(0,1fr);padding:8px 8px 10px;text-align:center}
.ib-plot-sheet,.ib-plot-detail-picture{display:grid;place-items:center;overflow:hidden;background:white;border:1px solid var(--ib-line,#dfe3eb);border-radius:8px}
.ib-plot-sheet{aspect-ratio:4/3;width:100%;box-sizing:border-box;box-shadow:0 2px 4px #10182808;color:#5182c5}
.ib-plot-sheet img,.ib-plot-detail-picture img{display:block;box-sizing:border-box;width:100%;height:100%;min-height:0;min-width:0;object-fit:contain;padding:5%}
.ib-plot-caption{display:block;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-weight:500;font-size:14px;line-height:1.45}
.ib-plot-tile:hover{background:var(--ib-panel2,#f2f5fa)}
.ib-plot-tile[aria-pressed=true]{color:var(--ib-accent,#356ae6);border-color:currentColor;background:color-mix(in srgb,currentColor 8%,transparent)}
.ib-plot-tile:focus-visible,.ib-plot-detail-picture:focus-visible{outline:2px solid var(--ib-accent,#356ae6);outline-offset:2px}
.ib-plot-detail{position:sticky;top:4px;min-width:0;border-left:1px solid var(--ib-hair,var(--ib-line));padding-left:clamp(16px,1.9cqw,30px);max-height:max(380px,calc(100dvh - 220px));overflow:auto;scrollbar-width:thin;outline:none}
.ib-plot-detail-head h2{font:600 26px/1.25 var(--ib-serif,Georgia,serif);margin:0}
.ib-plot-detail-picture{width:100%;display:block;max-height:42vh;padding:0;margin:18px 0 0;cursor:zoom-in}
.ib-plot-detail-picture img{height:auto;max-height:42vh;padding:0}
.ib-plot-detail-picture:enabled:hover{border-color:var(--ib-accent,#356ae6)}
.ib-plot-detail h3{font:600 21px/1.4 var(--ib-serif,Georgia,serif);overflow-wrap:anywhere;margin:18px 0 12px}
.ib-plot-detail dl{display:grid;gap:9px;margin:0;font-size:14px}
.ib-plot-detail dl>div{display:grid;grid-template-columns:5em minmax(0,1fr);gap:12px}
.ib-plot-detail dt,.ib-plot-detail-status{color:var(--ib-muted)}
.ib-plot-detail dd{margin:0;overflow-wrap:anywhere}
.ib-plot-detail-status{line-height:1.6;font-size:13px;overflow-wrap:anywhere;margin:14px 0}
@container ib-plot-panel (max-width:740px){
 .ib-plot-browser{grid-template-columns:minmax(0,1fr)}
 .ib-plot-browser .ib-plot-placeholder{display:none}
 .ib-plot-detail{position:static;max-height:none;border:0;padding:0}

}

.ib-m3-alert-badge{position:absolute;top:2px;left:2px;z-index:3;width:23px;height:23px;border-radius:9999px;background:#BA1A1A;color:#fff;font:800 13px/1 system-ui,-apple-system,Segoe UI,sans-serif;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(186,26,26,.38);pointer-events:none}
.ib-m3-busy-badge{position:absolute;top:4px;left:4px;z-index:3;width:22px;height:22px;border-radius:9999px;background:var(--ib-panel,#fff);border:1px solid var(--ib-line,#dfe3eb);display:inline-flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.1);pointer-events:none}
.ib-m3-busy-badge::after{content:'';width:12px;height:12px;border-radius:9999px;border:2px solid #0B6B50;border-top-color:transparent;animation:ib-spin .85s linear infinite}
@keyframes ib-spin{to{transform:rotate(360deg)}}

.ib-m3-dialog{
 --m3-surface:#F7FAF8;
 --m3-surface-lowest:#FFFFFF;
 --m3-surface-low:#F0F5F2;
 --m3-surface-container:#EAEFEC;
 --m3-surface-high:#E3E9E5;
 --m3-on-surface:#171D1A;
 --m3-on-surface-variant:#404944;
 --m3-outline:#707974;
 --m3-outline-variant:#BFC9C3;
 --m3-primary:#0B6B50;
 --m3-on-primary:#FFFFFF;
 --m3-primary-container:#C4EEDD;
 --m3-on-primary-container:#002116;
 --m3-secondary-container:#D3E6DD;
 --m3-on-secondary-container:#0D1F18;
 --m3-error:#BA1A1A;
 --m3-error-container:#FFDAD6;
 --m3-on-error-container:#410002;
 --m3-ease:cubic-bezier(0.2,0,0,1);
 width:min(1140px,96vw);
 height:min(700px,91vh);
 min-height:min(540px,91vh);
 max-height:91vh;
 display:flex;
 flex-direction:column;
 border-radius:28px;
 background:var(--m3-surface);
 color:var(--m3-on-surface);
 box-shadow:0 8px 28px rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.1);
 overflow:hidden;
 box-sizing:border-box;
}
:root[data-theme=dark] .ib-m3-dialog,.dark .ib-m3-dialog{
 --m3-surface:#111513;
 --m3-surface-lowest:#0C0F0E;
 --m3-surface-low:#191D1B;
 --m3-surface-container:#1D211F;
 --m3-surface-high:#272B29;
 --m3-on-surface:#E1E3DF;
 --m3-on-surface-variant:#BFC9C3;
 --m3-outline:#89938E;
 --m3-outline-variant:#404944;
 --m3-primary:#8BD6B8;
 --m3-on-primary:#003828;
 --m3-primary-container:#00513B;
 --m3-on-primary-container:#A7F2D3;
 --m3-secondary-container:#364B42;
 --m3-on-secondary-container:#D3E6DD;
 --m3-error:#FFB4AB;
 --m3-error-container:#93000A;
 --m3-on-error-container:#FFDAD6;
}
.ib-m3-head{height:64px;flex:none;padding:0 22px;display:flex;align-items:center;justify-content:space-between;gap:14px;background:var(--m3-surface-lowest);border-bottom:1px solid color-mix(in srgb,var(--m3-outline-variant) 55%,transparent)}
.ib-m3-head-left{display:flex;align-items:center;min-width:0;width:240px}
.ib-m3-topic-input{width:100%;font:600 15px/1.3 system-ui,-apple-system,Segoe UI,sans-serif;color:var(--m3-on-surface);background:transparent;border:0;border-radius:8px;padding:6px 10px;outline:none;text-overflow:ellipsis}
.ib-m3-topic-input:hover,.ib-m3-topic-input:focus{background:var(--m3-surface-low)}
.ib-m3-topic-input:focus{box-shadow:inset 0 0 0 2px var(--m3-primary)}
.ib-m3-tabs{height:100%;display:flex;align-items:center;gap:8px}
.ib-m3-tab{position:relative;height:100%;padding:0 14px;border:0;background:transparent;color:var(--m3-on-surface-variant);font:500 14px/1 system-ui,-apple-system,Segoe UI,sans-serif;display:inline-flex;align-items:center;gap:8px;cursor:pointer;transition:color .16s ease}
.ib-m3-tab:hover:not(:disabled){color:var(--m3-on-surface)}
.ib-m3-tab:disabled{opacity:.38;cursor:not-allowed}
.ib-m3-tab[data-active=true]{color:var(--m3-primary);font-weight:600}
.ib-m3-tab[data-active=true]::after{content:'';position:absolute;left:12px;right:12px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:var(--m3-primary)}
.ib-m3-tab-num{width:24px;height:24px;border-radius:9999px;background:var(--m3-surface-container);color:var(--m3-on-surface-variant);font:600 12px/1 system-ui,-apple-system,sans-serif;display:inline-flex;align-items:center;justify-content:center}
.ib-m3-tab[data-active=true] .ib-m3-tab-num{background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-m3-head-right{display:flex;align-items:center;justify-content:flex-end;gap:10px;min-width:0;width:240px}
.ib-m3-chip{font:500 12px/1 system-ui,-apple-system,sans-serif;padding:6px 12px;border-radius:9999px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);white-space:nowrap}
.ib-m3-chip[data-tone=pending]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-m3-icon-btn{width:38px;height:38px;border-radius:9999px;border:0;background:transparent;color:var(--m3-on-surface-variant);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s ease;flex:none}
.ib-m3-icon-btn:hover:not(:disabled){background:var(--m3-surface-container);color:var(--m3-on-surface)}
.ib-m3-error-bar{margin:10px 22px 0;padding:10px 14px;border-radius:12px;background:var(--m3-error-container);color:var(--m3-on-error-container);font-size:13px;flex:none}
.ib-m3-body{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.ib-m3-foot{height:68px;flex:none;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:14px;background:var(--m3-surface-lowest);border-top:1px solid color-mix(in srgb,var(--m3-outline-variant) 55%,transparent)}

.ib-m3-btn-filled,.ib-m3-btn-tonal,.ib-m3-btn-text{height:40px;border-radius:9999px;border:0;font:500 14px/1 system-ui,-apple-system,Segoe UI,sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;transition:filter .15s ease,background .15s ease;white-space:nowrap}
.ib-m3-btn-filled{padding:0 24px;background:var(--m3-primary);color:var(--m3-on-primary);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.ib-m3-btn-filled:hover:not(:disabled){filter:brightness(.95)}
.ib-m3-btn-filled:disabled{background:var(--m3-surface-high);color:color-mix(in srgb,var(--m3-on-surface-variant) 48%,transparent);box-shadow:none;cursor:not-allowed}
.ib-m3-btn-tonal{padding:0 18px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-m3-btn-tonal:hover:not(:disabled){filter:brightness(.96)}
.ib-m3-btn-tonal:disabled{opacity:.45;cursor:not-allowed}
.ib-m3-btn-text{padding:0 16px;background:transparent;color:var(--m3-primary)}
.ib-m3-btn-text:hover:not(:disabled){background:color-mix(in srgb,var(--m3-primary) 10%,transparent)}
.ib-m3-btn-text:disabled{opacity:.38;cursor:not-allowed}
.ib-m3-btn-sm{height:32px;padding:0 14px;font-size:12.5px}

.ib-m3-step1{height:100%;padding:20px 24px;display:grid;grid-template-columns:7fr 5fr;gap:18px;min-height:0;box-sizing:border-box}
.ib-m3-step1-left{display:flex;flex-direction:column;gap:16px;min-height:0;min-width:0}
.ib-m3-zone{border-radius:22px;background:var(--m3-surface-low);padding:18px 20px;display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0;box-sizing:border-box}
.ib-m3-zone-grow{flex:1}
.ib-m3-zone-desc{height:168px;flex:none}
.ib-m3-zone-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.ib-m3-zone-head h3{font:600 14px/1.35 system-ui,-apple-system,sans-serif;margin:0;color:var(--m3-on-surface)}
.ib-m3-zone-head p{font-size:12px;color:var(--m3-on-surface-variant);margin:3px 0 0;line-height:1.45}
.ib-m3-dropzone{flex:1;border-radius:16px;background:var(--m3-surface-lowest);border:1.5px dashed var(--m3-outline-variant);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;padding:16px;cursor:pointer;transition:border-color .15s ease,background .15s ease;min-height:110px}
.ib-m3-dropzone:hover:not([data-disabled=true]){border-color:var(--m3-primary);background:color-mix(in srgb,var(--m3-primary-container) 22%,var(--m3-surface-lowest))}
.ib-m3-drop-icon{width:46px;height:46px;border-radius:16px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:flex;align-items:center;justify-content:center}
.ib-m3-drop-icon[data-secondary=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container)}
.ib-m3-dropzone strong{font-size:14px;font-weight:500;color:var(--m3-on-surface)}
.ib-m3-dropzone span{font-size:12px;color:var(--m3-on-surface-variant)}
.ib-m3-file-card{flex:1;border-radius:16px;background:var(--m3-surface-lowest);padding:14px 16px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;min-height:0;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.ib-m3-file-meta{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ib-m3-file-info{display:flex;align-items:center;gap:12px;min-width:0}
.ib-m3-file-badge{width:38px;height:38px;border-radius:12px;background:var(--m3-primary-container);color:var(--m3-on-primary-container);display:flex;align-items:center;justify-content:center;flex:none}
.ib-m3-file-title{font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-m3-file-sub{font-size:12px;color:var(--m3-on-surface-variant)}
.ib-m3-raw-peek{flex:1;border-radius:12px;background:var(--m3-surface-low);padding:10px 12px;font:11.5px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--m3-on-surface-variant);overflow:auto;min-height:60px;white-space:pre}
.ib-m3-textarea{flex:1;width:100%;border-radius:14px;border:1px solid var(--m3-outline-variant);background:var(--m3-surface-lowest);color:var(--m3-on-surface);padding:10px 14px;font:13.5px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;resize:none;outline:none;box-sizing:border-box}
.ib-m3-textarea:focus{border-color:var(--m3-primary);box-shadow:0 0 0 1px var(--m3-primary)}
.ib-m3-ref-preview{flex:1;border-radius:16px;background:var(--m3-surface-lowest);padding:14px;display:flex;align-items:center;justify-content:center;overflow:hidden;min-height:0;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.ib-m3-ref-preview img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}

.ib-m3-step2{width:100%;height:100%;overflow:hidden;display:flex;flex-direction:column}
.ib-m3-slide-track{flex:1;display:flex;width:100%;height:100%;will-change:transform;transition:transform 380ms var(--m3-ease)}
.ib-m3-slide{width:100%;height:100%;flex:0 0 100%;padding:22px 52px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;overflow-y:auto;box-sizing:border-box}
.ib-m3-q-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.ib-m3-q-cat{padding:4px 10px;border-radius:8px;background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font:600 12px/1.2 system-ui,-apple-system,sans-serif}
.ib-m3-q-nav{display:flex;align-items:center;gap:6px}
.ib-m3-q-title{font:600 20px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;margin:8px 0 4px;color:var(--m3-on-surface)}
.ib-m3-q-sub{font-size:13.5px;color:var(--m3-on-surface-variant);margin:0;line-height:1.5}
.ib-m3-options{display:flex;flex-direction:column;gap:10px;margin:auto 0;padding:6px 0}
.ib-m3-option{width:100%;padding:14px 18px;border-radius:16px;border:0;background:var(--m3-surface-low);color:var(--m3-on-surface);text-align:left;display:flex;align-items:center;gap:14px;cursor:pointer;transition:background .16s ease,color .16s ease}
.ib-m3-option:hover:not(:disabled){background:var(--m3-surface-container)}
.ib-m3-option[data-chosen=true]{background:var(--m3-primary-container);color:var(--m3-on-primary-container)}
.ib-m3-option-radio{width:20px;height:20px;border-radius:9999px;border:2px solid var(--m3-outline);display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box}
.ib-m3-option[data-chosen=true] .ib-m3-option-radio{border-color:var(--m3-primary);background:var(--m3-primary);color:var(--m3-on-primary)}
.ib-m3-option-text{flex:1;min-width:0}
.ib-m3-option-label{font:600 14.5px/1.35 system-ui,-apple-system,sans-serif}
.ib-m3-option-desc{font-size:12.5px;color:var(--m3-on-surface-variant);margin-top:3px;line-height:1.45}
.ib-m3-option[data-chosen=true] .ib-m3-option-desc{color:color-mix(in srgb,var(--m3-on-primary-container) 80%,transparent)}
.ib-m3-note-input{width:100%;height:42px;padding:0 16px;border-radius:12px;border:1.5px solid transparent;background:var(--m3-surface-low);color:var(--m3-on-surface);font:13.5px/1 system-ui,-apple-system,sans-serif;outline:none;box-sizing:border-box}
.ib-m3-note-input:focus{background:var(--m3-surface-lowest);border-color:var(--m3-primary)}
.ib-m3-dots{display:flex;align-items:center;gap:8px}
.ib-m3-dot{height:10px;width:10px;padding:0;border:0;border-radius:9999px;background:var(--m3-outline-variant);cursor:pointer;transition:width .24s var(--m3-ease),background .2s ease}
.ib-m3-dot[data-answered=true]{background:color-mix(in srgb,var(--m3-primary) 48%,transparent)}
.ib-m3-dot[data-active=true]{width:28px;background:var(--m3-primary)}

.ib-m3-center-wait{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center}
.ib-m3-spinner{width:36px;height:36px;border-radius:9999px;border:3px solid var(--m3-primary);border-top-color:transparent;animation:ib-spin .85s linear infinite}

.ib-m3-segmented{height:40px;border-radius:9999px;border:1px solid var(--m3-outline);display:inline-flex;overflow:hidden}
.ib-m3-seg-btn{height:100%;padding:0 18px;border:0;background:transparent;color:var(--m3-on-surface);font:500 13.5px/1 system-ui,-apple-system,sans-serif;display:inline-flex;align-items:center;gap:6px;cursor:pointer;transition:background .15s ease}
.ib-m3-seg-btn+.ib-m3-seg-btn{border-left:1px solid var(--m3-outline)}
.ib-m3-seg-btn:hover:not([data-active=true]){background:var(--m3-surface-container)}
.ib-m3-seg-btn[data-active=true]{background:var(--m3-secondary-container);color:var(--m3-on-secondary-container);font-weight:600}

.ib-m3-annot-grid{height:100%;padding:18px 22px;display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:18px;min-height:0;box-sizing:border-box}
.ib-m3-canvas-well{height:100%;border-radius:22px;background:var(--m3-surface-low);padding:20px;display:flex;align-items:center;justify-content:center;overflow:auto;min-height:0;box-sizing:border-box}
.ib-m3-annot-stage{position:relative;display:inline-block;max-width:min(640px,100%);background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08),0 4px 14px rgba(0,0,0,.06);cursor:crosshair;user-select:none;touch-action:none;overflow:hidden}
.ib-m3-annot-stage img{display:block;width:100%;height:auto;max-height:500px;object-fit:contain;pointer-events:none}
.ib-m3-annot-box{position:absolute;border:2px solid var(--m3-error);background:rgba(186,26,26,.11);border-radius:6px;pointer-events:none;box-sizing:border-box}
.ib-m3-annot-num{position:absolute;top:-19px;left:-1px;padding:2px 6px;border-radius:6px;background:var(--m3-error);color:#fff;font:700 11px/1 system-ui,sans-serif}
.ib-m3-draft-box{position:absolute;border:2px dashed var(--m3-primary);background:rgba(11,107,80,.15);border-radius:6px;pointer-events:none;box-sizing:border-box}
.ib-m3-annot-side{height:100%;border-radius:22px;background:var(--m3-surface-low);padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;overflow-y:auto;min-height:0;box-sizing:border-box}
.ib-m3-draft-card,.ib-m3-annot-item{border-radius:16px;background:var(--m3-surface-lowest);padding:12px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.ib-m3-annot-item{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;font-size:12.5px}
.ib-m3-annot-idx{width:20px;height:20px;border-radius:9999px;background:var(--m3-error-container);color:var(--m3-on-error-container);font:700 11px/1 system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;flex:none}
.ib-m3-manual-host{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.ib-m3-manual-host .ib-plot-editor{flex:1;min-height:0;display:flex;flex-direction:column;border:0;margin:0}
.ib-m3-manual-host .ib-plot-editor-body{flex:1;min-height:0}
.ib-m3-snackbar{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:10040;padding:10px 18px;border-radius:12px;background:#2C322F;color:#EEF2EF;font:500 13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.22);pointer-events:none}

@media(max-width:860px){
 .ib-m3-step1,.ib-m3-annot-grid{grid-template-columns:1fr;overflow-y:auto}
 .ib-m3-slide{padding:18px 20px}
 .ib-m3-head-left,.ib-m3-head-right{width:auto}
}
`;
