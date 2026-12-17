export const workbenchCss = `
html[data-windows-titlebar] .ib-wb{background-image:linear-gradient(var(--dsw-specific-sidebar-fill,#f9fafb),var(--dsw-specific-sidebar-fill,#f9fafb));background-repeat:no-repeat;background-size:100% var(--dsh-windows-titlebar-height,40px);padding-top:var(--dsh-windows-titlebar-height,40px);box-sizing:border-box}
.ib-wb-titlebar{display:none}
html[data-windows-titlebar] .ib-wb-titlebar{display:block;position:absolute;top:0;left:env(titlebar-area-x,0px);width:env(titlebar-area-width,calc(100% - 138px));height:var(--dsh-windows-titlebar-height,40px);z-index:20;-webkit-app-region:drag;user-select:none}
.ib-wb-top{-webkit-app-region:drag;user-select:none}
.ib-wb-top :is(button,a,input,textarea,select,[role=button],[contenteditable]){-webkit-app-region:no-drag}
.ib-wb-module-tools{display:flex;justify-content:flex-end;margin:-8px 0 12px}
.ib-wb-project-holder,.ib-wb-project-seat{height:100%;min-height:0}.ib-wb-project-page{height:100%;min-height:0;display:flex;flex-direction:column}.ib-wb-project-page>.ib-project-head,.ib-wb-project-page>.ib-wb-module-tools{flex:none}.ib-wb-project-page>.ib-tab-panel{flex:1;min-height:0;overflow:auto;padding-right:3px}
.ib-wb{height:100%;min-height:0;display:grid;grid-template-columns:190px minmax(0,1fr) 5px minmax(320px,min(var(--ib-wb-chat-width,380px),45vw));grid-template-rows:54px minmax(0,1fr);background:var(--ib-bg);color:var(--ib-text);font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif;position:relative;isolation:isolate;--dsh-windows-sidebar-width:190px}
.ib-wb *{box-sizing:border-box}.ib-wb [hidden]{display:none!important}.ib-wb button{font-family:inherit}.ib-wb button:focus-visible,.ib-wb [role=separator]:focus-visible{outline:2px solid var(--ib-accent);outline-offset:-2px}
.ib-wb-top{grid-column:1/-1;display:flex;align-items:center;gap:16px;padding:0 18px;border-bottom:1px solid var(--ib-hair);background:var(--ib-bg);z-index:10}.ib-wb-brand{display:flex;align-items:center;gap:9px;color:var(--ib-text);font-size:17px;font-weight:650;background:none;border:0;padding:0;cursor:pointer;letter-spacing:-.5px;white-space:nowrap}.ib-wb-brand-mark{width:29px;height:29px;display:grid;place-items:center;border-radius:8px;background:var(--ib-accent);color:white}.ib-wb-top-divider{width:1px;height:20px;background:var(--ib-hair);margin:0 2px 0 20px}.ib-wb-project-picker{display:flex;align-items:center;gap:16px;border:0;background:none;color:var(--ib-soft);font-size:13px;cursor:pointer;max-width:40vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ib-wb-top-spacer{flex:1}.ib-wb-dev-label{font-size:12px;color:var(--ib-soft)}.ib-wb-tool{border:1px solid var(--ib-hair);background:var(--ib-bg);color:var(--ib-soft);border-radius:7px;padding:5px 10px;cursor:pointer;font-size:12px;white-space:nowrap}.ib-wb-tool:hover{background:var(--ib-hover)}
.ib-wb-nav{grid-column:1;grid-row:2;display:flex;flex-direction:column;min-height:0;padding:23px 10px 14px;background:var(--ib-panel);border-right:1px solid var(--ib-hair)}.ib-wb-nav-label{font-size:11px;color:var(--ib-soft);letter-spacing:.08em;padding:0 14px;margin-bottom:12px}.ib-wb-nav nav{display:grid;gap:5px;overflow:auto}.ib-wb-nav-item{display:flex;align-items:center;gap:11px;min-height:43px;width:100%;text-align:left;border:0;background:none;color:var(--ib-soft);border-radius:8px;padding:9px 13px;font-size:14px;cursor:pointer;white-space:nowrap}.ib-wb-nav-item svg{flex:none}.ib-wb-nav-item:hover{background:var(--ib-hover);color:var(--ib-text)}.ib-wb-nav-item[aria-current=page]{color:var(--ib-accent-ink);background:var(--ib-accent-soft);font-weight:600}.ib-wb-nav-bottom{margin-top:auto;padding-top:24px}
.ib-wb-center{grid-column:2;grid-row:2;min-width:0;min-height:0;display:flex;flex-direction:column;position:relative;overflow:hidden;background:var(--ib-bg)}.ib-wb-page-head{padding:23px 26px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid var(--ib-hair);flex:none}.ib-wb-breadcrumb{display:flex;align-items:center;gap:9px;font-size:11px;color:var(--ib-soft);margin-bottom:11px}.ib-wb-breadcrumb span{opacity:.5}.ib-wb-page-head h1{font-size:23px;font-weight:650;letter-spacing:-.7px;margin:0 0 4px}.ib-wb-page-head p{font-size:12px;color:var(--ib-soft);margin:0}.ib-wb-content.ib-overlay{position:relative;inset:auto;z-index:0;flex:1;min-height:0;overflow:auto;background:var(--ib-bg);padding:22px 26px 40px;font-size:14px}.ib-wb-content .ib-head h1{font-size:22px}.ib-wb-content .ib-head{align-items:flex-start;flex-wrap:wrap;gap:14px}.ib-wb-content .ib-head p{font-size:13px}.ib-wb-content .ib-grid{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}.ib-wb-content .ib-project{min-height:155px;border:1px solid var(--ib-hair);border-radius:10px;padding:18px}.ib-wb-content .ib-project:hover{border-color:var(--ib-accent-line);transform:none}.ib-wb-content .ib-project h2{font-size:16px;margin:16px 0 6px}.ib-wb-content .ib-project p{font-size:12px;padding-bottom:28px}.ib-wb-content .ib-project-foot{font-size:11px}.ib-wb-content .ib-project-head{flex-wrap:wrap;gap:8px;margin-bottom:18px}.ib-wb-content .ib-project-copy h1{font-size:17px}.ib-wb-content .ib-project-copy p{font-size:11px}.ib-wb-content .ib-project-head>[data-danger]{margin-left:auto}.ib-wb-content .ib-btn{font-size:12px;padding:0 11px;height:33px}.ib-wb-content .ib-form-grid{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
.ib-wb-resize{grid-column:3;grid-row:2;cursor:col-resize;touch-action:none;z-index:9;background:var(--ib-bg);border-left:1px solid var(--ib-hair)}.ib-wb-resize:hover,.ib-wb-resize:active{background:var(--ib-accent-soft);border-color:var(--ib-accent)}.ib-wb-chat{grid-column:4;grid-row:2;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--ib-bg);container-type:inline-size}.ib-wb-context{padding:10px 16px;background:var(--ib-panel);font-size:11px;display:grid;gap:3px;border-bottom:1px solid var(--ib-hair);flex:none}.ib-wb-context span{color:var(--ib-soft)}.ib-wb-context b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ib-accent-ink)}.ib-wb-conversation{flex:1;min-height:0;overflow:hidden;position:relative;--dsh-composer-card-max-width:100%;--dsh-conversation-max-width:100%}.ib-wb-conversation>div{height:100%;min-height:0}.ib-wb-conversation [class*='_headline']{font-size:19px;line-height:1.5}.ib-wb-conversation [class*='_workspaceRow']{flex-wrap:wrap}.ib-wb-conversation [class*='_root']:has(>[class*='_stack']){padding:0 16px}.ib-wb-conversation [class*='_headerLeading']{max-width:42px}.ib-wb[data-chat-hidden]{grid-template-columns:190px minmax(0,1fr)}.ib-wb[data-chat-hidden] .ib-wb-resize{display:none}
.ib-wb-resources{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:8}.ib-wb-resources:has([data-sidebar-right-open]){pointer-events:auto;background:var(--ib-bg)}.ib-wb-resources [data-sidebar-right-panel]{position:absolute!important;inset:0!important;width:100%!important;max-width:100%!important;height:100%!important;--dsh-sidebar-width:100%!important}
@media(min-width:1151px){.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true]){display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,min(440px,46%));grid-template-rows:auto minmax(0,1fr)}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head{flex-wrap:nowrap;align-items:center;gap:14px}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head>div:first-child{flex:0 1 190px;min-width:130px}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head .ib-lit-head-slot{position:static;flex:1 1 0;min-width:0}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head .ib-lit-toolbar{flex-wrap:wrap;gap:6px;max-width:100%}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head .ib-lit-toolbar .ib-act{height:34px;padding:0 10px;font-size:13px;gap:5px}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-page-head{grid-column:1;grid-row:1}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-content.ib-overlay{grid-column:1;grid-row:2}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-resources{position:relative;inset:auto;grid-column:2;grid-row:1/-1;overflow:hidden;border-left:1px solid var(--ib-hair);z-index:1}
.ib-wb-center:is([data-ib-guide=open],[data-ib-guide=closing]):has(>.ib-wb-resources [data-dockkit-tab-quiet=true][aria-selected=true])>.ib-wb-resources [data-sidebar-right-panel]{position:relative!important;inset:auto!important;width:100%!important;max-width:100%!important;height:100%!important;--dsh-sidebar-width:100%!important}}
.ib-wb-global{position:absolute;inset:0;overflow:auto;background:var(--ib-bg);z-index:7;padding-top:42px}.ib-wb-back{position:absolute;left:16px;top:6px;z-index:2}.ib-wb-overlays{position:absolute;inset:0;z-index:30;pointer-events:none}.ib-wb-overlays>*{pointer-events:auto}.ib-wb-leading{position:absolute;left:0;top:0;pointer-events:none}
.ib-wb-writing{max-width:850px;margin:0 auto}.ib-wb-section-title{display:flex;align-items:center;gap:10px}.ib-wb-section-title svg{color:var(--ib-accent)}.ib-wb-section-title h2{font-size:19px;margin:6px 0}.ib-wb-writing>p{font-size:13px;color:var(--ib-soft);margin:4px 0 24px}.ib-wb-writing label{display:block;font-size:12px;font-weight:600;margin-bottom:9px}.ib-wb-writing textarea{width:100%;min-height:320px;padding:15px;resize:vertical;line-height:1.8;outline:none;color:var(--ib-text)}.ib-wb-writing textarea:focus{border-color:var(--ib-accent)}.ib-wb-writing-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px}.ib-wb-writing-footer small{font-size:11px!important;color:var(--ib-soft)}.ib-wb-pending{max-width:460px;margin:70px auto;text-align:center}.ib-wb-pending-icon{display:grid;place-items:center;width:52px;height:52px;margin:auto;background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-radius:14px}.ib-wb-pending h2{font-size:21px;margin:16px 0 8px}.ib-wb-status{font-size:11px;color:var(--ib-soft);background:var(--ib-panel);border:1px solid var(--ib-hair);padding:3px 9px;border-radius:20px}.ib-wb-pending p{font-size:13px;color:var(--ib-soft);line-height:1.8;margin:18px 0 23px}.ib-wb-alert{display:flex;align-items:center;gap:8px;padding:10px 24px;background:var(--ib-panel);color:var(--ib-red);font-size:12px;flex:none}
@media(max-width:1150px){.ib-wb{grid-template-columns:164px minmax(0,1fr) 5px 330px}.ib-wb[data-chat-hidden]{grid-template-columns:164px minmax(0,1fr)}.ib-wb-nav{padding-inline:7px}.ib-wb-nav-item{font-size:12px;gap:8px;padding-inline:10px}.ib-wb-page-head{padding:18px}.ib-wb-content.ib-overlay{padding:18px}.ib-wb-dev-label{display:none}}
@media(max-width:850px){.ib-wb{grid-template-columns:58px minmax(0,1fr) 5px 320px}.ib-wb[data-chat-hidden]{grid-template-columns:58px minmax(0,1fr)}.ib-wb-nav{padding:16px 5px}.ib-wb-nav-label,.ib-wb-nav-item span{display:none}.ib-wb-nav-item{justify-content:center;padding:10px 0}.ib-wb-mode-switch{width:36px!important;height:36px;margin:2px auto!important;padding:0!important;justify-content:center}.ib-wb-mode-copy,.ib-wb-account-copy,.ib-wb-account-chevron,.ib-wb-account-hint{display:none!important}.ib-wb-account-icon{display:flex!important}.ib-wb-account-trigger{justify-content:center;width:36px!important;min-height:36px;margin:0 auto;padding:0!important}.ib-wb-top{gap:8px;padding-inline:12px}.ib-wb-top-divider{margin:0 2px}.ib-wb-brand{font-size:15px}.ib-wb-project-picker{max-width:25vw}.ib-wb-tool{padding:5px 7px;font-size:11px}}
@media(max-width:650px){.ib-wb{grid-template-columns:58px minmax(0,1fr)}.ib-wb-chat{position:absolute;right:0;top:54px;bottom:0;width:min(380px,calc(100vw - 58px));z-index:15;border-left:1px solid var(--ib-hair);box-shadow:-8px 0 30px rgba(0,0,0,.08)}.ib-wb-resize{display:none}.ib-wb-project-picker{display:none}.ib-wb-page-head h1{font-size:21px}}
.ib-wb-conversation [class*='_headline'] [class*='_headline']{font-size:inherit!important;line-height:inherit!important}
.ib-wb .ib-wb-chat .ib-wb-conversation [class*='_titleGroup'],.ib-wb .ib-wb-chat .ib-wb-conversation [class*='_titleGroup']>span{font-size:22px!important;line-height:1.4!important}
.ib-wb-conversation .ib-hero-avatar{width:40px;height:40px}.ib-wb-conversation .ib-hero-project{display:none}
html[data-windows-titlebar] .ib-wb-leading{display:none}
html[data-windows-titlebar] .ib-wb-chat{--ib-wb-caption:var(--dsh-windows-titlebar-height,40px)}
@media(max-width:650px){html[data-windows-titlebar] .ib-wb-chat{top:calc(54px + var(--ib-wb-caption,0px))}}
/* Readable desktop scale. Keep the viewport and window geometry native. */
.ib-wb .ib-wb-brand-mark{overflow:hidden;background:transparent;flex:none}.ib-wb-brand-mark img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}
.ib-wb .ib-wb-conversation [class*='_headline']{display:none!important}
.ib-wb{font-size:18px;line-height:1.6;grid-template-columns:220px minmax(0,1fr) 5px minmax(320px,min(var(--ib-wb-chat-width,380px),45vw));--dsh-windows-sidebar-width:220px}
.ib-wb[data-chat-hidden]{grid-template-columns:220px minmax(0,1fr)}
.ib-wb .ib-wb-brand{font-size:22px}.ib-wb .ib-wb-brand-mark{width:34px;height:34px}
.ib-wb :is(.ib-wb-project-picker,.ib-wb-tool,.ib-wb-dev-label){font-size:16px}
.ib-wb .ib-wb-tool{padding:6px 12px}.ib-wb .ib-wb-project-picker{min-width:0}
.ib-wb .ib-wb-nav-label{font-size:15px}.ib-wb .ib-wb-nav-item{font-size:18px;min-height:49px;padding:11px 13px}
.ib-wb .ib-wb-breadcrumb{font-size:15px}.ib-wb .ib-wb-page-head h1{font-size:30px;line-height:1.35}
.ib-wb .ib-wb-page-head p{font-size:16px;line-height:1.65}
.ib-wb .ib-wb-content.ib-overlay{font-size:18px;line-height:1.65;--ib-control-h:40px;--ib-action-h:38px}
.ib-wb .ib-wb-content :is(.ib-head h1,.ib-project-copy h1){font-size:24px;line-height:1.4}
.ib-wb .ib-wb-content :is(.ib-head p,.ib-project-copy p,.ib-project p,.ib-project-foot){font-size:16px;line-height:1.65}
.ib-wb .ib-wb-content .ib-project h2{font-size:22px}
.ib-wb .ib-wb-content :is(.ib-group-head h3,.ib-card-title,.sw-head h3,.ib-preview-title b,.ib-tm-title b){font-size:22px;line-height:1.5}
.ib-wb .ib-wb-content :is(.ib-lit-title){font-size:22px;line-height:1.5}
.ib-wb .ib-wb-content :is(.ib-lit-zh,.ib-lit-overview){font-size:18px;line-height:1.75}
.ib-wb .ib-wb-content :is(.ib-lit-meta,.ib-group-count,.ib-muted,.ib-chip,.ib-lit-flag,.ib-lit-overview-meta,.ib-lit-overview-time,.ib-search-citation,.ib-table-head,.ib-table-row,.ib-help,.ib-fulltext-note,.ib-lit-note,.ib-sub,small,label){font-size:16px;line-height:1.65}
.ib-wb .ib-wb-content :is(.ib-lit-empty,.ib-empty){font-size:16px;line-height:1.8;padding:24px 18px;overflow-wrap:anywhere}
.ib-wb .ib-wb-content :is(.ib-btn,.ib-act,.ib-sub-btn,.ib-lit-btn,.ib-preview-btn){font-size:16px;min-height:38px;height:auto;line-height:1.4;padding:8px 10px}
.ib-wb .ib-wb-page-head .ib-btn{font-size:16px;min-height:38px;line-height:1.4;padding:8px 12px}
.ib-wb .ib-wb-content :is(input,textarea,select){font-size:18px;line-height:1.6}
.ib-wb .ib-wb-content :is(.ib-tab,.ib-tm-tab){font-size:18px;min-height:44px}
.ib-wb .ib-wb-writing :is(p,label){font-size:17px}.ib-wb .ib-wb-writing textarea{font-size:18px}
.ib-wb .ib-wb-writing-footer small{font-size:15px!important}.ib-wb .ib-wb-section-title h2,.ib-wb .ib-wb-pending h2{font-size:26px}
.ib-wb :is(.ib-wb-pending p,.ib-wb-alert){font-size:17px;line-height:1.7}.ib-wb .ib-wb-status{font-size:15px}
.ib-wb .ib-wb-context{font-size:16px;line-height:1.6;padding:12px 16px}
.ib-wb .ib-wb-conversation{--dsh-content-font-size:18px;font-size:18px;line-height:1.7}
.ib-wb .ib-wb-conversation :is([contenteditable=true],[contenteditable=true] p,textarea){font-size:18px!important;line-height:1.7}
.ib-wb .ib-wb-conversation :is(button,[class*='_workspaceLabel'],[class*='_seatLabel'],[class*='_triggerLabel'],[class*='_triggerEffort']){font-size:16px}
.ib-wb .ib-wb-chat .ib-wb-conversation [class*='_titleGroup']>span{font-size:26px!important}
.ib-wb .ib-wb-content :is(.sw-cond-label,.sw-cond-value,.sw-mini-btn,.sw-step-btn,.sw-step-sub,.sw-field-label,.sw-field-input,.sw-field-select,.sw-apply-btn,.sw-evidence-quote,.sw-evidence-locator,.sw-plan-label,.sw-step-status,.sw04-step-meta,.sw04-cond-key,.sw04-cond-val,.sw04-tab,.sw04-field-label,.sw04-cond-cell,.sw04-status,.sw04-route-btn,.sw04-subtitle,.sw04-inline-note,.sw04-step-title,.sw04-plan-grid span,.sw04-mini-btn,.sw04-quality-note,.sw04-file-tag,.sw04-difficulty){font-size:16px;line-height:1.6}
.ib-wb .ib-wb-content :is(.ib-version,.ib-key,.ib-tm-sub,.ib-tm-btn,.ib-tm-chip,.ib-row,.ib-row b,.ib-dl-main b,.ib-dl-main small,.ib-dl-state,.ib-review-detail-head span,.ib-review-finding,.ib-preview-title small,.ib-preview-foot-note,.ib-preview-state,.sw-head p,.sw-select,.sw-step-id,.sw-step-preview,.sw-cond,.sw-note,.sw-analy-block,.sw-plan-row,.sw-hint,.sw-plan-empty,.sw-plan-empty b,.sw-meta-note,.sw-ev-meta,.sw-ev-tag,.sw-struct-name,.sw-struct-src,.sw-ev-act button,.sw-ev-shot-note,.sw-ev-shot-fail,.sw-review-quote,.sw04-reaction-side>small,.sw04-arrow>span,.sw04-plan-preview p,.sw04-plan-preview li,.sw04-plan-preview h4,.sw04-structure-candidate-head small){font-size:16px;line-height:1.65}
@media(max-width:1150px){.ib-wb{grid-template-columns:200px minmax(0,1fr) 5px 330px}.ib-wb[data-chat-hidden]{grid-template-columns:200px minmax(0,1fr)}.ib-wb .ib-wb-nav-item{font-size:17px;padding-inline:9px;gap:8px}.ib-wb .ib-wb-top{gap:10px}.ib-wb .ib-wb-top-divider{margin-left:4px}}
@media(max-width:850px){.ib-wb{grid-template-columns:58px minmax(0,1fr) 5px 320px}.ib-wb[data-chat-hidden]{grid-template-columns:58px minmax(0,1fr)}.ib-wb .ib-wb-nav-item{padding:11px 0}.ib-wb .ib-wb-brand{font-size:18px}.ib-wb .ib-wb-tool{font-size:15px;padding:6px 8px}.ib-wb .ib-wb-project-picker{font-size:15px}.ib-wb .ib-wb-page-head{flex-wrap:wrap}}
@media(max-width:650px){.ib-wb{grid-template-columns:58px minmax(0,1fr)}.ib-wb .ib-wb-brand-mark{width:28px;height:28px}}
.ib-project-file-home{max-width:1050px;margin:0 auto;padding:8px 4px 40px}.ib-project-file-home>p{color:var(--ib-muted,#64748b);line-height:1.8}.ib-project-file-home h2{font-size:28px}.ib-project-file-home h3{margin-top:32px;font-size:22px}.ib-project-file-actions{display:flex;gap:12px;margin:24px 0}.ib-project-file-new{padding:22px;border:1px solid var(--ib-border,#e2e8f0);border-radius:12px;background:var(--ib-card,#fff)}.ib-project-file-new label{display:block;font-size:20px;font-weight:600;margin-bottom:14px}.ib-project-file-new>div{display:flex;gap:12px;flex-wrap:wrap}.ib-project-file-new input{min-width:180px;flex:1;padding:10px 14px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}.ib-project-file-new small{display:block;margin-top:14px;line-height:1.7;color:#64748b}.ib-project-file-recents{display:grid;gap:12px}.ib-project-file-recent{display:flex;flex-direction:column;gap:8px;text-align:left;padding:18px 22px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;cursor:pointer;font:inherit;min-width:0}.ib-project-file-recent:hover{border-color:#0d9488;background:#f0fdfa}.ib-project-file-recent span{font-size:15px;color:#64748b;overflow-wrap:anywhere}.ib-wb .ib-project-copy p{overflow-wrap:anywhere}
.ib-wb-chat-empty{padding:40px 28px;font-size:17px;line-height:1.8;color:#64748b}
/* An unloaded workbench is a full welcome page, without research navigation or chat. */
.ib-wb[data-welcome],.ib-wb[data-welcome][data-chat-hidden]{grid-template-columns:minmax(0,1fr);--dsh-windows-sidebar-width:0px}
.ib-wb[data-welcome]>.ib-wb-center{grid-column:1;grid-row:2}
.ib-wb .ib-wb-current-project{display:flex;align-items:center;gap:12px;min-width:0;max-width:45vw;font-size:17px}
.ib-wb-current-project>span{color:var(--ib-soft);white-space:nowrap;font-size:15px}
.ib-wb-current-project>strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.ib-wb .ib-wb-welcome.ib-overlay{padding:clamp(36px,7vh,96px) clamp(24px,6vw,110px) 64px;background:linear-gradient(145deg,var(--ib-bg) 45%,var(--ib-panel))}
.ib-project-file-welcome{max-width:1200px;width:100%;padding:0}
.ib-project-file-welcome>h1{font-size:clamp(30px,3vw,44px);line-height:1.3;letter-spacing:-1px;margin:0 0 18px;font-weight:650}
.ib-project-file-welcome>p{font-size:18px;margin:0 0 42px;max-width:780px}
.ib-project-file-welcome .ib-project-file-entry-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px}
.ib-project-file-welcome .ib-project-file-actions{margin:0 0 24px}
.ib-project-file-welcome .ib-project-file-history h3{margin:0 0 20px;font-size:22px}
.ib-project-file-welcome .ib-project-file-new>div{flex-direction:column}
.ib-project-file-welcome .ib-project-file-new input{min-width:0;width:100%}
.ib-project-file-welcome .ib-project-file-new button{align-self:flex-start}
.ib-project-file-welcome .ib-project-file-recent span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
@media(max-width:850px){.ib-project-file-welcome .ib-project-file-entry-grid{grid-template-columns:minmax(0,1fr);gap:36px}.ib-wb .ib-wb-current-project{gap:6px;max-width:35vw}.ib-wb-current-project>span{display:none}}
@media(max-width:650px){.ib-wb .ib-wb-current-project{font-size:15px;max-width:30vw}.ib-wb[data-welcome]>.ib-wb-top{padding-inline:18px}.ib-project-file-welcome>p{font-size:16px}}
/* Dock both the project/model selectors and the editor at the bottom of the chat pane. */
.ib-wb .ib-wb-conversation [class*='_scrollBody']{justify-content:flex-start!important}
.ib-wb .ib-wb-conversation [class*='_composerSeat']{margin-top:auto}
.ib-wb .ib-wb-conversation [class*='_composerHero']{padding-bottom:16px}
/* Base the literature columns on usable workspace width, including chat/sidebar changes. */
.ib-wb-project-page{container-name:ib-literature;container-type:inline-size}
.ib-wb .ib-wb-business:has(.ib-wb-project-page:is([data-workspace=literature],[data-workspace=characterization])){padding-bottom:0}
.ib-wb-project-page[data-workspace=literature]>.ib-memory-drawer{display:none}
.ib-wb .ib-wb-project-page .ib-lit{grid-template-columns:minmax(0,1fr);grid-template-rows:max-content minmax(min-content,1fr);align-items:stretch;align-content:stretch;gap:28px;min-height:100%}
.ib-wb .ib-lit-group{align-content:start}
@container ib-literature (min-width:1000px){
 .ib-wb .ib-wb-project-page .ib-lit{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(min-content,1fr);gap:28px}
 .ib-wb .ib-lit-group+.ib-lit-group{border-left:1px solid var(--ib-hair);padding-left:28px}
}
.ib-wb .ib-literature-drop{position:relative;min-height:200px}
.ib-wb .ib-literature-drop[data-dragging=true]{outline:2px dashed var(--ib-accent);outline-offset:-2px;background:var(--ib-row-alt)}
.ib-literature-drop-label{position:sticky;top:0;z-index:2;padding:12px 14px;color:var(--ib-accent-ink);background:var(--ib-accent-soft);border-radius:6px;font-size:15px;pointer-events:none}
.ib-wb-chat{position:relative}.ib-wb-chat[data-dragging=true]::after{content:'松开以添加到对话框';position:absolute;inset:8px;z-index:20;display:grid;place-items:center;border:2px dashed var(--ib-accent);border-radius:8px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);font-size:18px;pointer-events:none}
/* Literature workbench redesign: catalog + detail. */
.ib-wb .ib-wb-project-page .ib-lit.ib-lit-workbench{display:grid;grid-template-columns:minmax(0,1fr) minmax(340px,420px);grid-template-rows:1fr;gap:0;align-items:start;min-height:100%}.ib-wb .ib-wb-project-page .ib-lit.ib-lit-workbench:not(:has(.ib-lit-detail)){grid-template-columns:minmax(0,1fr)}
.ib-tab-panel:has(.ib-lit-workbench){overflow:hidden}.ib-lit-catalog{min-width:0;position:relative;max-height:calc(100vh - 300px);overflow-y:auto;overflow-x:hidden;padding-right:4px;scrollbar-gutter:stable}
.ib-wb:has(.ib-reader) .ib-lit-toolbar,.ib-wb:has(.ib-reader) .ib-lit-tabs,.ib-wb:has(.ib-reader) .ib-lit-folders{display:none!important}
.ib-lit-workbench{position:relative}.ib-lit-workbench[data-detail-visible=false],.ib-lit-workbench:not(:has(.ib-lit-detail)){grid-template-columns:minmax(0,1fr)}
.ib-lit-head-actions{position:absolute;left:250px;top:44px;z-index:3;display:flex;align-items:center;gap:10px}
.ib-wb-page-head{position:relative}
.ib-lit-head-actions .ib-lit-toolbar{margin:0}
.ib-lit-drop-overlay{position:absolute;inset:0;z-index:30;display:grid;place-items:center;border:2px dashed var(--ib-accent);border-radius:12px;background:rgba(227,242,236,.92);color:var(--ib-accent-ink);font:600 18px/1.4 var(--ib-font,system-ui);pointer-events:none}
.ib-lit-toolbar{position:sticky;top:0;z-index:20;display:flex;justify-content:flex-end;align-items:center;gap:10px;background:var(--ib-bg);height:56px;padding:0;box-sizing:border-box}.ib-lit-toolbar .ib-act{height:38px;padding:0 14px;font-size:15px}.ib-lit-head-slot{position:absolute;left:250px;right:20px;top:44px;z-index:3;display:flex;align-items:center;justify-content:flex-start;min-width:0}.ib-lit-head-slot .ib-lit-toolbar{position:static;height:auto;padding:0;background:transparent;justify-content:flex-start}.ib-lit-head-slot .ib-lit-toolbar .ib-act{flex:none;height:40px;padding:0 16px;white-space:nowrap;border:1px solid var(--ib-accent);border-radius:8px;background:transparent;color:var(--ib-accent-ink);font:600 15px/1 var(--ib-font,system-ui);display:inline-flex;align-items:center;gap:7px;box-shadow:none}.ib-lit-head-slot .ib-lit-toolbar .ib-act:hover{background:var(--ib-accent-soft)}.ib-lit-head-slot .ib-lit-toolbar .ib-act-primary{background:var(--ib-fill);border-color:var(--ib-fill);color:var(--ib-fill-ink)}.ib-lit-head-slot .ib-lit-toolbar .ib-act-primary:hover{background:var(--ib-fill-hover)}
@media(max-width:1400px){.ib-lit-head-slot .ib-lit-toolbar .ib-act{height:34px;padding:0 10px;font-size:13px;gap:5px}}.ib-lit-workbench[data-toolbar-in-header] .ib-lit-tabs{top:0}.ib-lit-workbench[data-toolbar-in-header] .ib-lit-folders{top:48px}
.ib-lit-head-actions .ib-lit-toolbar .ib-act{flex:none;height:40px;padding:0 16px;white-space:nowrap;border:1px solid var(--ib-accent);border-radius:8px;background:transparent;color:var(--ib-accent-ink);font:600 15px/1 var(--ib-font,system-ui);display:inline-flex;align-items:center;gap:7px;box-shadow:none}
.ib-lit-head-actions .ib-lit-toolbar .ib-act:hover{background:var(--ib-accent-soft)}
.ib-lit-head-actions .ib-lit-toolbar .ib-act-primary{background:var(--ib-fill);border-color:var(--ib-fill);color:var(--ib-fill-ink)}
.ib-lit-head-actions .ib-lit-toolbar .ib-act-primary:hover{background:var(--ib-fill-hover)}
.ib-lit-upload-wrap{position:relative;display:inline-flex}
.ib-lit-upload-menu{position:absolute;right:0;top:48px;z-index:40;min-width:168px;padding:6px;border:1px solid var(--ib-line);border-radius:9px;background:var(--ib-panel);box-shadow:0 12px 28px rgba(15,23,42,.18)}
.ib-lit-upload-menu button{display:block;width:100%;border:0;border-radius:6px;background:transparent;text-align:left;padding:10px 12px;color:var(--ib-text);font:500 14px/1.2 var(--ib-font,system-ui);cursor:pointer}
.ib-lit-upload-menu button:hover{background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-lit-link-modal{position:fixed;inset:0;z-index:9500;display:grid;place-items:center;background:rgba(20,30,28,.3);backdrop-filter:blur(2px);padding:24px}
.ib-lit-link-dialog{width:min(860px,92vw);background:#fbfcfb;border:1px solid #e4eae6;border-radius:18px;padding:26px 30px 0;box-shadow:0 30px 80px rgba(15,40,32,.24);color:#1d2a25}
.ib-lit-link-head{display:flex;align-items:flex-start;gap:16px;padding-bottom:18px}
.ib-lit-link-icon{flex:none;width:54px;height:54px;border-radius:14px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);display:grid;place-items:center}
.ib-lit-link-icon svg{width:28px;height:28px}
.ib-lit-link-head-copy{min-width:0;flex:1}
.ib-lit-link-head-copy h2{margin:0;font:600 30px/1.2 var(--ib-serif,Georgia,serif);letter-spacing:.01em}
.ib-lit-link-head-copy p{margin:6px 0 0;font:400 16px/1.4 var(--ib-font,system-ui);color:#66736d}
.ib-lit-link-close{flex:none;border:0;background:transparent;color:#5f6d66;font:300 32px/1 var(--ib-font,system-ui);cursor:pointer;padding:0 2px}
.ib-lit-link-form{display:flex;flex-direction:column}
.ib-lit-link-label{font:600 18px/1.2 var(--ib-font,system-ui);margin:4px 0 10px}
.ib-lit-link-field{display:flex;align-items:center;height:56px;border:1.5px solid var(--ib-accent);border-radius:10px;background:#fff;padding:0 8px 0 18px;box-sizing:border-box}
.ib-lit-link-field input{flex:1;min-width:0;height:100%;border:0!important;outline:none!important;box-shadow:none!important;background:transparent;color:#1d2a25;font:400 17px/1 var(--ib-font,system-ui);padding:0;box-sizing:border-box;appearance:none}
.ib-lit-link-field input:focus,.ib-lit-link-field input:focus-visible{outline:none!important;box-shadow:none!important;border:0!important}
.ib-lit-link-field input::placeholder{color:#8b9690}
.ib-lit-link-divider{width:1px;height:28px;background:#d9e1dc;margin:0 12px}
.ib-lit-link-paste{display:inline-flex;align-items:center;gap:7px;border:0;background:transparent;color:#33443d;font:500 16px/1 var(--ib-font,system-ui);cursor:pointer;padding:6px 10px;border-radius:7px}
.ib-lit-link-paste:hover{background:#eef4f0}
.ib-lit-link-hint{margin:10px 0 2px;color:#8a9690;font:400 14px/1.5 var(--ib-font,system-ui)}
.ib-lit-link-error{margin:8px 0 0;color:#b42318;font:400 14px/1.4 var(--ib-font,system-ui)}
.ib-lit-link-actions{display:flex;justify-content:flex-end;gap:12px;border-top:1px solid #e5ebe7;margin-top:26px;padding:18px 0 22px}
.ib-lit-link-cancel{height:48px;min-width:112px;border:1px solid #d8e1db;border-radius:9px;background:#fff;color:#1d2a25;font:500 17px/1 var(--ib-font,system-ui);cursor:pointer}
.ib-lit-link-submit{height:48px;min-width:176px;border:0;border-radius:9px;background:var(--ib-fill);color:var(--ib-fill-ink);font:600 17px/1 var(--ib-font,system-ui);cursor:pointer}
.ib-lit-link-submit:hover:enabled{background:var(--ib-fill-hover)}
.ib-lit-link-submit:disabled{opacity:1;background:var(--ib-fill);color:var(--ib-fill-ink);cursor:not-allowed}
.ib-lit-toolbar .ib-act-primary{background:var(--ib-fill);border-color:var(--ib-fill);color:var(--ib-fill-ink)}
.ib-lit-tabs{position:sticky;top:56px;z-index:19;display:flex;justify-content:flex-start;align-items:center;gap:56px;border-bottom:1px solid var(--ib-line);height:48px;margin:0;background:var(--ib-bg);box-sizing:border-box}
.ib-lit-tab{position:relative;border:0;background:none;padding:6px 2px 14px;color:var(--ib-muted);font:600 20px/1.2 var(--ib-serif,Georgia,serif);cursor:pointer;display:flex;align-items:baseline;gap:10px;white-space:nowrap;flex:none}
.ib-lit-tab span{font:500 14px/1 var(--ib-font,system-ui);color:var(--ib-muted)}
.ib-lit-tab[data-active=true]{color:var(--ib-text)}
.ib-lit-tab[data-active=true]::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--ib-accent);border-radius:3px 3px 0 0}
.ib-lit-tab[data-drop-search=true]{outline:2px dashed var(--ib-accent);outline-offset:2px;background:var(--ib-accent-soft)}
.ib-lit-tabs[data-drop-search=true]{outline:2px dashed var(--ib-accent);outline-offset:-2px;background:var(--ib-accent-soft)}
@media(max-width:1150px){.ib-wb-page-head{flex-wrap:wrap}.ib-lit-head-slot{position:static;order:3;flex-basis:100%;margin-top:10px}.ib-lit-head-slot .ib-lit-toolbar{flex-wrap:wrap;gap:8px}.ib-lit-tabs{gap:24px;overflow-x:auto}.ib-lit-tab{font-size:17px;gap:6px}}
@media(max-width:900px){.ib-lit-tabs{gap:16px}.ib-lit-tab{font-size:15px;gap:5px;padding:6px 2px 12px}}
.ib-lit-folders{position:sticky;top:104px;z-index:18;display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:44px;margin:0 0 10px;padding:0;background:var(--ib-bg);box-sizing:border-box}
.ib-lit-folder{border:1px solid transparent;background:transparent;border-radius:999px;padding:7px 14px;font:500 14px/1 var(--ib-font,system-ui);color:var(--ib-text);cursor:pointer}
.ib-lit-folder span{margin-left:8px;color:var(--ib-muted)}
.ib-lit-folder[data-active=true]{background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-lit-folder[data-drop-folder=true]{outline:2px dashed var(--ib-accent);outline-offset:2px}
.ib-lit-folder-add{font-size:18px;line-height:1;padding:4px 11px}
.ib-lit-folder-input{width:160px;height:34px;border:1px solid var(--ib-accent);border-radius:999px;padding:0 12px;background:var(--ib-panel);color:var(--ib-text);font:400 14px/1 var(--ib-font,system-ui);outline:none}
.ib-lit-folder-menu{position:fixed;z-index:9000;min-width:132px;padding:6px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-panel);box-shadow:0 10px 24px rgba(15,23,42,.16)}
.ib-lit-folder-menu button{width:100%;border:0;background:transparent;text-align:left;padding:9px 12px;border-radius:6px;color:#b42318;font:500 14px/1 var(--ib-font,system-ui);cursor:pointer}
.ib-lit-folder-menu button:hover{background:rgba(180,35,24,.08)}
.ib-lit-folder-editor{display:flex;align-items:center;gap:8px;margin:-6px 0 14px}
.ib-lit-folder-editor input{height:34px;min-width:220px;border:1px solid var(--ib-accent);border-radius:7px;padding:0 10px;background:var(--ib-panel);color:var(--ib-text);font:400 14px/1 var(--ib-font,system-ui)}
.ib-lit-folder-group{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;border:1px solid transparent;border-radius:12px;padding:2px 4px}.ib-lit-folder-group[data-open=true]{border-color:var(--ib-line);background:var(--ib-row-alt)}.ib-lit-folder-group-head{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--ib-accent-line);background:var(--ib-accent-soft);color:var(--ib-accent-ink);border-radius:999px;padding:7px 14px;font:500 14px/1 var(--ib-font,system-ui);cursor:pointer}.ib-lit-folder-group-head span{margin-left:8px;color:var(--ib-accent-ink);opacity:.75}.ib-lit-folder-group-head span.ib-lit-folder-group-caret{margin-left:0;color:var(--ib-accent);opacity:1;font-size:12px}.ib-lit-folder-group-items{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.ib-lit-card[data-dragging-entry=true]{opacity:.45}
.ib-lit-card[data-drop-position=before]{box-shadow:inset 0 3px 0 var(--ib-accent)}
.ib-lit-card[data-drop-position=after]{box-shadow:inset 0 -3px 0 var(--ib-accent)}
.ib-lit-card-detail{background:var(--ib-accent-soft);border-color:var(--ib-accent);box-shadow:none}
.ib-lit-cards{display:flex;flex-direction:column;gap:14px}
.ib-lit-card{display:flex;align-items:center;gap:22px;width:100%;min-width:0;min-height:118px;padding:12px 18px;border:1px solid var(--ib-line);border-radius:10px;background:var(--ib-panel);cursor:pointer;overflow:hidden;box-sizing:border-box;transition:background .15s,border-color .15s}
.ib-lit-card:hover{border-color:var(--ib-accent)}
.ib-lit-card[data-selected=true]{background:var(--ib-accent-soft);border-color:var(--ib-accent)}
.ib-paper-cover{flex:none;width:82px;height:100px;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;background:linear-gradient(160deg,#536a7c,#354958);box-sizing:border-box;text-align:center;overflow:hidden}
.ib-paper-cover img{width:100%;height:100%;object-fit:cover;display:block}.ib-paper-cover b{font:700 22px/1 var(--ib-serif,Georgia,serif);letter-spacing:.01em}.ib-paper-cover small{font:600 8px/1 var(--ib-font,system-ui);letter-spacing:.12em;color:#dbe6ea}.ib-paper-cover-lg{width:96px;height:116px}
.ib-lit-card-copy{min-width:0;flex:1 1 0;display:flex;flex-direction:column;gap:8px;overflow:hidden}
.ib-lit-card .ib-lit-title{font:600 20px/1.35 var(--ib-serif,Georgia,serif);color:var(--ib-text);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ib-lit-card-cite{display:flex;align-items:center;gap:8px;min-width:0;overflow:hidden}.ib-lit-cite-text{min-width:0;font:italic 400 14px/1.35 var(--ib-font,system-ui);color:#6a7780;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ib-lit-field-pill{flex:none;padding:4px 10px;border-radius:999px;background:#eef2f0;color:#52645d;font:500 12px/1 var(--ib-font,system-ui)}
.ib-lit-card-more{color:var(--ib-muted);font-size:22px;line-height:1;flex:none}
.ib-lit-metrics[data-missing=true]{cursor:pointer}.ib-lit-metrics[data-missing=true]:hover{opacity:.82}.ib-lit-metrics{flex:none;display:flex;align-items:center;gap:6px}.ib-lit-metric-box{width:62px;height:72px;border-radius:10px;background:#f3f6f5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:4px;box-sizing:border-box}.ib-lit-metric-box span{font:500 10px/1.2 var(--ib-font,system-ui);color:#78867f;white-space:nowrap}.ib-lit-metric-box b{font:700 18px/1 var(--ib-serif,Georgia,serif);color:#4b5b54}.ib-lit-metric-box[data-tone=if]{background:#eaf5ef}.ib-lit-metric-box[data-tone=if] b{color:#0f766e}.ib-lit-metric-box[data-tone=cas]{background:#eef4fb}.ib-lit-metric-box[data-tone=cas] b{color:#2563eb}.ib-lit-metric-box[data-tone=top]{background:#f3f4f6}.ib-lit-metric-box[data-tone=top] b{color:#6b7280;font-size:14px}
.ib-lit-card-metrics b{font:600 13px/1.2 var(--ib-font,system-ui);color:#0f6b5c}
.ib-lit-card-metrics span{white-space:nowrap}
.ib-lit-card-metrics small{max-width:104px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px}
.ib-lit-metrics-loading,.ib-lit-metrics-empty{font-size:10px;color:#9aa6b2}
.ib-lit-card-loading{cursor:default;background:var(--ib-row-alt);border-style:dashed;opacity:.9}
.ib-lit-loading-spinner{flex:none;width:82px;height:100px;border-radius:7px;display:grid;place-items:center;background:var(--ib-panel2);color:var(--ib-muted)}
.ib-lit-loading-spinner svg{width:22px;height:22px}
.ib-lit-search-list{display:flex;flex-direction:column;gap:12px}
.ib-lit-search-card{min-height:86px}
.ib-lit-detail{position:sticky;top:4px;min-width:0;border-left:1px solid var(--ib-hair);padding-left:30px;max-height:calc(100vh - 300px);overflow-y:auto;scrollbar-width:none}.ib-lit-detail::-webkit-scrollbar{display:none}
.ib-lit-detail-empty{display:grid;place-items:center;min-height:260px;color:var(--ib-muted);font-size:15px}
.ib-lit-detail-head h2{font:600 28px/1.2 var(--ib-serif,Georgia,serif);margin:0 0 22px}
.ib-lit-detail-lead{display:flex;align-items:flex-start;gap:18px;margin-bottom:22px}
.ib-lit-detail-title h3{font:600 22px/1.4 var(--ib-serif,Georgia,serif);margin:0 0 10px}
.ib-lit-detail-title-row{display:flex;align-items:flex-start;gap:10px}.ib-lit-detail-title-row h3{flex:1;min-width:0}.ib-lit-detail .ib-st-lang{font-size:14px}
.ib-lit-detail-cite{display:flex;align-items:center;gap:10px;color:var(--ib-muted);font:400 14px/1.3 var(--ib-font,system-ui);font-style:italic}
.ib-lit-detail-cite a{color:var(--ib-accent);text-decoration:none;font-size:18px}
.ib-lit-detail h4{font:600 17px/1.3 var(--ib-serif,Georgia,serif);margin:0 0 8px}
.ib-lit-detail-intro p{font:400 14px/1.7 var(--ib-font,system-ui);color:var(--ib-text);margin:0 0 22px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.ib-lit-detail-section{border-top:1px solid var(--ib-hair);padding:16px 0 4px;margin-top:8px}
.ib-lit-detail-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.ib-lit-mini-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:32px;padding:0 13px;border:1px solid #d9e2dd;border-radius:7px;background:#fff;color:#263a33;font:500 13px/1 var(--ib-font,system-ui);cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}
.ib-lit-mini-btn:hover{background:#f3f7f5;border-color:#b9cec5;color:#0f6b5c}.ib-lit-detail-section-head .ib-lit-mini-btn{color:#0f6b5c;border-color:#cfe0d9}
.ib-lit-mini-btn:disabled{opacity:.45;cursor:default}
.ib-lit-file-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--ib-hair)}
.ib-lit-file-row>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.ib-lit-file-row b{font:600 14px/1.2 var(--ib-font,system-ui)}
.ib-lit-file-row small{font:400 12px/1.2 var(--ib-font,system-ui);color:var(--ib-muted)}
.ib-lit-translate-progress{height:4px;margin:-4px 0 8px;border-radius:999px;background:#e3ede8;overflow:hidden}
.ib-lit-translate-progress i{display:block;height:100%;border-radius:inherit;background:var(--ib-accent);transition:width .3s ease}
.ib-lit-translate-progress[data-indeterminate=true] i{width:35%;animation:ib-lit-translate-progress 1.4s ease-in-out infinite alternate}
@keyframes ib-lit-translate-progress{to{transform:translateX(185%)}}
@media(prefers-reduced-motion:reduce){.ib-lit-translate-progress i{animation:none!important;transition:none}}
.ib-lit-file-icon{width:22px;text-align:center;color:var(--ib-accent)}
.ib-lit-dot{width:7px;height:7px;border-radius:50%;background:var(--ib-muted);flex:none}
.ib-lit-dot[data-ready=true]{background:var(--ib-accent)}
.ib-lit-detail-actions{display:flex;flex-direction:column;gap:10px;margin-top:24px}
.ib-lit-primary,.ib-lit-secondary{display:flex;align-items:center;justify-content:center;gap:10px;height:52px;border-radius:9px;font:600 17px/1 var(--ib-font,system-ui);cursor:pointer}
.ib-lit-primary{border:1px solid var(--ib-fill);background:var(--ib-fill);color:var(--ib-fill-ink)}
.ib-lit-primary:hover:enabled{background:var(--ib-fill-hover);border-color:var(--ib-fill-hover)}
.ib-lit-secondary{border:1px solid var(--ib-line);background:#fff;color:var(--ib-text)}
.ib-lit-secondary[data-done=false]{background:#f1f4f2;border-color:#e1e7e3;color:#8a9690}
.ib-lit-secondary[data-done=true]{background:#fff;border-color:#cfdad4;color:#1d2a25}
.ib-lit-secondary[data-done=false]:hover{background:#e9efec;border-color:#cbd8d2;color:#5f6d66}
.ib-lit-primary svg,.ib-lit-secondary svg{width:20px;height:20px}
.ib-lit-secondary:disabled{opacity:.5;cursor:default}
.ib-lit-primary:disabled{background:#e5e9e7;border-color:#d7dedb;color:#8a9690;cursor:not-allowed;opacity:1}
@container ib-literature (max-width:900px){.ib-wb .ib-wb-project-page .ib-lit.ib-lit-workbench{grid-template-columns:minmax(0,1fr);gap:24px}.ib-lit-detail{position:static;border-left:0;border-top:1px solid var(--ib-hair);padding:24px 0 0;max-height:none}.ib-wb:not([data-chat-hidden]) .ib-lit-detail{display:none}}
.ib-lit-search-list,.ib-search-drop{display:none!important}.ib-lit-catalog:has(> div:not([hidden]) .ib-st){max-height:none;overflow:visible;padding-right:0}.ib-st{--ib-font:Arial,"Microsoft YaHei","微软雅黑",sans-serif;font-family:var(--ib-font);display:grid;grid-template-columns:240px minmax(0,1fr) 330px;gap:14px;height:calc(100vh - 330px);min-height:520px;margin-top:14px}.ib-st button{font-family:var(--ib-font,system-ui)}.ib-st-tasks,.ib-st-main,.ib-st-ai{min-width:0;background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px;overflow:hidden}.ib-st-tasks{display:flex;flex-direction:column}.ib-st-tasks-head{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 8px;font-size:17px}.ib-st-add{width:30px;height:30px;border:0;border-radius:8px;background:var(--ib-fill);color:var(--ib-fill-ink);font-size:21px;line-height:1;cursor:pointer}.ib-st-search{display:flex;align-items:center;gap:6px;margin:2px 14px 10px;padding:0 9px;height:34px;border:1px solid var(--ib-line);border-radius:8px;color:var(--ib-muted)}.ib-st-search input{border:0;outline:0;background:transparent;min-width:0;width:100%;font-size:13px;color:var(--ib-text)}.ib-st-task-list{flex:1;overflow:auto;padding:0 8px}.ib-st-task{display:flex;align-items:flex-start;gap:8px;width:100%;padding:10px;border:0;border-radius:8px;background:transparent;text-align:left;cursor:pointer;color:var(--ib-text)}.ib-st-task[data-active=true]{background:var(--ib-accent-soft)}.ib-st-task-icon{color:var(--ib-accent);padding-top:2px}.ib-st-task-copy{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}.ib-st-task-copy b{font-size:16px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.ib-st-task-copy small{font-size:11px;color:var(--ib-muted)}.ib-st-task-more{color:var(--ib-muted)}.ib-st-savehint{padding:10px 14px;border-top:1px solid var(--ib-hair);font-size:11px;color:var(--ib-muted)}.ib-st-import{display:flex;align-items:center;justify-content:center;gap:6px;margin:8px;padding:8px;border:1px dashed var(--ib-line);border-radius:7px;font-size:12px;color:var(--ib-accent);cursor:pointer}.ib-st-import:hover{background:var(--ib-accent-soft)}.ib-st-main{display:flex;flex-direction:column;position:relative}.ib-st-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px 6px}.ib-st-head h2{font:600 22px/1.35 var(--ib-serif,Georgia,serif);margin:0 0 6px}.ib-st-head p{margin:0;color:var(--ib-muted);font-size:13px;line-height:1.5}
.ib-st-head-right{display:flex;align-items:center;gap:12px}
.ib-st-count{font:600 13px/1.2 var(--ib-font,system-ui);color:var(--ib-muted);white-space:nowrap}
.ib-st-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:9px 20px;background:var(--ib-panel);border-top:1px solid var(--ib-hair);border-bottom:1px solid var(--ib-hair);font-size:14px;color:var(--ib-text)}
.ib-st-toolbar-sep{width:1px;height:16px;background:var(--ib-line)}
.ib-st-selectall,.ib-st-priority,.ib-st-roundselect,.ib-st-sort{display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
.ib-st-selectall input,.ib-st-priority input{margin:0;cursor:pointer;accent-color:var(--ib-accent)}
.ib-st-roundselect select,.ib-st-sort select{border:1px solid var(--ib-line);background:var(--ib-panel);border-radius:6px;padding:4px 8px;font-size:14px;color:var(--ib-text);cursor:pointer}
.ib-st-sort{color:var(--ib-muted)}
.ib-st-sort-icon{color:var(--ib-muted);flex:none}.ib-st-link{border:0;background:none;color:var(--ib-accent);font:500 12px/1.4 var(--ib-font,system-ui);cursor:pointer;padding:4px}.ib-st-link:disabled{opacity:.4;cursor:default}.ib-st-rounds{display:flex;align-items:center;gap:8px;padding:8px 20px 10px;border-bottom:1px solid var(--ib-hair);overflow:auto}.ib-st-round{border:1px solid var(--ib-line);border-radius:999px;background:var(--ib-panel);padding:6px 12px;font-size:12px;color:var(--ib-muted);cursor:pointer;white-space:nowrap}.ib-st-round[data-active=true]{background:var(--ib-fill);border-color:var(--ib-fill);color:var(--ib-fill-ink)}.ib-st-round-new{font-size:12px;color:var(--ib-muted);margin-left:auto;white-space:nowrap}.ib-st-filter{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:8px 20px;background:var(--ib-row-alt);font-size:12px;color:var(--ib-muted)}.ib-st-filter label{display:flex;align-items:center;gap:6px}.ib-st-filter [data-ok=true]{color:#0f766e}.ib-st-filter [data-ok=false]{color:#b42318}.ib-st-listhead{display:flex;align-items:center;gap:14px;padding:10px 20px;font-size:12px;color:var(--ib-muted)}.ib-st-listhead b{font:600 15px/1.2 var(--ib-font,system-ui);color:var(--ib-text)}.ib-st-listtools{margin-left:auto;display:flex;gap:8px;align-items:center}.ib-st-chip{border:1px solid var(--ib-line);background:var(--ib-panel);border-radius:6px;padding:5px 10px;font-size:12px;color:var(--ib-text);cursor:pointer}.ib-st-chip[data-active=true]{border-color:var(--ib-accent);color:var(--ib-accent)}.ib-st-hint{font-size:11px}.ib-st-candidates{flex:1;overflow:auto;padding:0 14px 70px;display:flex;flex-direction:column;gap:9px}.ib-st-paper{display:flex;gap:10px;border:1px solid var(--ib-line);border-radius:9px;padding:11px 12px;background:var(--ib-panel)}.ib-st-paper[data-added=true]{border-color:var(--ib-accent-line);background:#f5fbf8}.ib-st-check{display:flex;align-items:flex-start;gap:7px;color:var(--ib-muted);font-size:11px}.ib-st-check input{margin-top:2px;accent-color:var(--ib-accent)}.ib-st-paper-copy{flex:1;min-width:0}.ib-st-title{display:block;border:0;background:none;padding:0;text-align:left;font:600 15px/1.35 var(--ib-font,system-ui);color:var(--ib-text);cursor:pointer}.ib-st-meta{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ib-muted);margin-top:4px}.ib-st-added{border:1px solid #b7d8cc;background:#e9f7f1;color:#0f6b5c;border-radius:999px;padding:2px 7px;font-size:10px}.ib-st-reason{margin:7px 0 0;font-size:12px;line-height:1.5;color:#40534a}.ib-st-reason b{color:#0f6b5c}.ib-st-basis{font-size:11px;color:var(--ib-muted);margin-top:5px}.ib-st-detail{border-top:1px dashed var(--ib-line);margin-top:8px;padding-top:8px;font-size:12px;line-height:1.55;color:var(--ib-muted);display:flex;flex-direction:column;gap:5px}.ib-st-detail p{margin:0;color:var(--ib-text)}.ib-st-detail a{color:var(--ib-accent);word-break:break-all}.ib-st-paper-side{flex:none;display:flex;flex-direction:column;align-items:flex-end;justify-content:space-between;gap:8px;min-width:100px}.ib-st-rec{border:1px solid #cde5da;background:#eef8f3;color:#0f6b5c;border-radius:4px;padding:3px 6px;font-size:10px;white-space:nowrap}.ib-st-rec[data-kind=support]{background:#f6f3eb;border-color:#e4dcc6;color:#8a6a2f}.ib-st-feedback{display:flex;gap:6px}.ib-st-feedback button{border:0;background:none;padding:3px;font-size:11px;color:var(--ib-muted);cursor:pointer}.ib-st-feedback button[data-active=true]{color:var(--ib-accent);font-weight:600}.ib-st-batch{white-space:nowrap;position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;gap:14px;padding:11px 18px;border-top:1px solid var(--ib-line);background:var(--ib-panel,#fff);font-size:12px;color:var(--ib-muted)}.ib-st-spacer{flex:1}.ib-st-primary,.ib-st-secondary{border-radius:7px;padding:9px 15px;font:500 13px/1.2 var(--ib-font,system-ui);cursor:pointer;white-space:nowrap}.ib-st-primary{border:1px solid var(--ib-fill);background:var(--ib-fill);color:var(--ib-fill-ink)}.ib-st-primary:disabled{opacity:.45;cursor:default}.ib-st-secondary{border:1px solid var(--ib-line);background:#fff;color:var(--ib-text)}.ib-st-ai{display:flex;flex-direction:column}.ib-st-ai>header{display:flex;align-items:flex-start;justify-content:space-between;padding:16px 16px 10px;border-bottom:1px solid var(--ib-hair)}.ib-st-ai-title{display:flex;gap:8px;align-items:flex-start}.ib-st-ai-title b{font-size:16px}.ib-st-ai-title small{display:block;color:var(--ib-muted);font-size:11px;margin-top:4px}.ib-st-ai-icon{width:24px;height:24px;border-radius:7px;background:#e7f4ef;color:#0f6b5c;display:grid;place-items:center}.ib-st-chat{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}.ib-st-chat-empty{color:var(--ib-muted);font-size:12px;line-height:1.6;padding:10px}.ib-st-msg{display:flex;gap:8px;align-items:flex-start}.ib-st-msg-icon{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:#eef3f7;color:#526b7e;font-size:11px}.ib-st-msg[data-role=assistant] .ib-st-msg-icon{background:#e7f4ef;color:#0f6b5c}.ib-st-msg p{margin:0;padding:9px 10px;border-radius:8px;background:#f4f7f6;font-size:12px;line-height:1.55;color:var(--ib-text)}.ib-st-compose{border-top:1px solid var(--ib-hair);padding:10px}.ib-st-compose textarea{width:100%;min-height:74px;resize:vertical;border:1px solid var(--ib-line);border-radius:8px;padding:9px;font:400 12px/1.5 var(--ib-font,system-ui);color:var(--ib-text);background:var(--ib-panel);box-sizing:border-box}.ib-st-compose-actions{display:flex;align-items:center;gap:8px;margin-top:8px}.ib-st-ai-import{display:block;width:calc(100% - 20px);margin:0 10px 10px}.ib-st-empty{padding:20px 12px;text-align:center;color:var(--ib-muted);font-size:12px}.ib-st-empty.big{display:grid;place-items:center;height:100%;font-size:14px}.ib-st-error{padding:8px 16px;border-top:1px solid #f2d4d0;background:#fff5f4;color:#b42318;font-size:12px}.ib-st-modal{position:fixed;inset:0;z-index:9200;background:rgba(15,23,42,.35);display:grid;place-items:center;padding:24px}.ib-st-dialog{width:min(560px,90vw);background:var(--ib-panel);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 24px 60px rgba(0,0,0,.2)}.ib-st-dialog h3{margin:0;font:600 19px/1.3 var(--ib-serif,Georgia,serif)}.ib-st-dialog label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--ib-muted)}.ib-st-dialog input,.ib-st-dialog textarea{border:1px solid var(--ib-line);border-radius:8px;padding:9px;font:400 13px/1.5 var(--ib-font,system-ui);color:var(--ib-text);background:var(--ib-panel);box-sizing:border-box}.ib-st-dialog textarea{min-height:100px;resize:vertical}.ib-st-dialog-actions{display:flex;justify-content:flex-end;gap:10px}.ib-st button:focus-visible{outline:2px solid var(--ib-accent);outline-offset:1px}@media(max-width:1200px){.ib-st{grid-template-columns:210px minmax(0,1fr) 280px}}@media(max-width:900px){.ib-st{grid-template-columns:1fr;height:auto;min-height:0}.ib-st-tasks{max-height:220px}.ib-st-ai{min-height:320px}}

.ib-db-dialog{width:min(560px,92vw)}.ib-db-body{padding:18px 20px 20px;display:flex;flex-direction:column;gap:12px}.ib-db-row{display:flex;align-items:center;justify-content:space-between;gap:12px}.ib-db-row b{display:block;font-size:14px}.ib-db-row small{display:block;color:var(--ib-muted);font-size:11px;margin-top:3px}.ib-db-state{font:600 12px/1 var(--ib-font,system-ui);color:var(--ib-accent)}.ib-db-input{height:40px;border:1px solid var(--ib-line);border-radius:8px;padding:0 11px;font:400 13px/1.4 var(--ib-font,system-ui);color:var(--ib-text);background:var(--ib-panel)}.ib-db-message{border-radius:7px;padding:8px 10px;background:var(--ib-row-alt);font-size:12px;color:var(--ib-text)}.ib-db-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:4px}
.ib-st-detail-pane{background:var(--ib-panel);border:1px solid var(--ib-line);border-radius:12px;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:16px}.ib-st-detail-head{display:flex;gap:14px;align-items:flex-start}.ib-st-detail-cover{flex:none;width:74px;height:92px;border-radius:8px;background:linear-gradient(160deg,#536a7c,#354958);color:#fff;display:grid;place-items:center;font:700 18px/1 var(--ib-serif,Georgia,serif)}.ib-st-detail-head h3{margin:0 0 6px;font:600 18px/1.4 var(--ib-serif,Georgia,serif)}.ib-st-detail-head p{margin:0;font-size:12px;color:var(--ib-muted)}.ib-st-detail-section{border-top:1px solid var(--ib-hair);padding-top:11px}.ib-st-detail-section h4{margin:0 0 6px;font:600 13px/1.3 var(--ib-font,system-ui);color:var(--ib-text)}.ib-st-detail-section p{margin:0;font-size:12px;line-height:1.65;color:#52645d}.ib-st-detail-section a{display:block;font-size:12px;color:var(--ib-accent);word-break:break-all;margin-top:5px}.ib-st-detail-section small{font-size:11px;color:var(--ib-muted)}.ib-st-detail-actions{display:flex;align-items:center;gap:10px;margin-top:auto;border-top:1px solid var(--ib-hair);padding-top:12px}.ib-st-detail-feedback{display:flex;gap:6px;margin-left:auto}.ib-st-detail-feedback button{border:0;background:none;font-size:11px;color:var(--ib-muted);cursor:pointer}.ib-st-detail-feedback button[data-active=true]{color:var(--ib-accent);font-weight:600}
.ib-st-paper{align-items:center;background:var(--ib-panel);border-radius:10px;border-color:var(--ib-line)}.ib-st-cover{flex:none;width:58px;height:70px;border-radius:7px;background:linear-gradient(160deg,#536a7c,#354958);color:#fff;display:grid;place-items:center;font:700 15px/1 var(--ib-serif,Georgia,serif);letter-spacing:.02em}.ib-st-paper .ib-st-title{font-size:15px;line-height:1.4}.ib-st-metrics{display:flex;gap:4px;flex:none}.ib-st-metrics .ib-lit-metric-box{width:50px;height:60px;border-radius:8px;gap:3px;padding:3px}.ib-st-metrics .ib-lit-metric-box span{font-size:9px}.ib-st-metrics .ib-lit-metric-box b{font-size:15px}.ib-st-metrics .ib-lit-metric-box[data-tone=top] b{font-size:11px}
.ib-st-task-detail{padding:4px 2px;display:flex;flex-direction:column;gap:14px}.ib-st-task-detail>h3{margin:0;font:600 20px/1.4 var(--ib-serif,Georgia,serif)}.ib-st-task-stats{font-size:12px;color:var(--ib-muted)}.ib-st-paper{cursor:pointer}.ib-st-paper:hover{border-color:var(--ib-accent-line);background:#fbfdfc}.ib-st-paper[data-selected=true]{background:var(--ib-accent-soft);border-color:var(--ib-accent)}.ib-st-paper[data-dragging-entry=true]{opacity:.45}.ib-st-title-zh{margin:4px 0 0!important;font:600 14px/1.5 var(--ib-font,system-ui)!important;color:#263a33!important}
.ib-st-formula{display:flex;flex-direction:column;gap:4px;margin:8px 0}.ib-st-formula b{font:600 11px/1.3 var(--ib-font,system-ui);color:var(--ib-muted)}.ib-st-formula code{display:block;white-space:pre-wrap;word-break:break-word;background:#f3f6f5;border:1px solid var(--ib-line);border-radius:6px;padding:7px 8px;font:400 11px/1.5 Consolas,monospace;color:#263a33}
.ib-db-public{border-top:1px solid var(--ib-hair);padding-top:12px;display:flex;flex-direction:column;gap:8px}.ib-db-public>b{font-size:13px}.ib-db-public-row{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--ib-text)}.ib-db-public-row small{margin-left:auto;color:var(--ib-muted)}.ib-db-dot{width:8px;height:8px;border-radius:50%;background:#b6c2bc}.ib-db-dot[data-ok=true]{background:#12a67a}.ib-db-dot[data-ok=false]{background:#d0453a}.ib-db-dot[data-ok=pending]{background:#d6a545}
.ib-st-reasons{margin:6px 0 0;padding-left:16px;display:flex;flex-direction:column;gap:2px;font-size:12px;line-height:1.5;color:#52645d}.ib-st-reasons li::marker{color:var(--ib-accent)}
.ib-st-paper{flex:none;overflow:hidden;height:auto;min-height:118px;padding:9px 18px;gap:18px;align-items:center}.ib-st .ib-st-paper .ib-st-title{display:-webkit-box;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-family:Georgia,"Times New Roman",serif!important;font-size:22px!important;font-weight:600!important;line-height:1.5!important}.ib-st-paper .ib-st-cover{width:74px;height:92px;border-radius:8px}.ib-st-paper .ib-st-meta{font-size:12px;margin-top:4px}.ib-st-paper .ib-st-reasons{margin-top:4px;font-size:12px;line-height:1.5;padding-left:0;list-style:none}.ib-st-paper .ib-st-reasons li{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ib-st-paper .ib-st-reasons li::before{content:"• ";color:var(--ib-accent)}.ib-st-paper .ib-st-check{align-items:center}
.ib-paper-cover b{max-width:100%;padding:4px;text-align:center;line-height:1.15;word-break:break-word;overflow-wrap:anywhere}.ib-st-detail-copy{flex:1;min-width:0}.ib-st-detail-title-row{display:flex;align-items:flex-start;gap:10px}.ib-st-detail-title-row h3{flex:1;min-width:0}.ib-st-lang{flex:none;border:1px solid var(--ib-line);background:var(--ib-panel);color:var(--ib-muted);border-radius:6px;font-size:11px;padding:3px 7px;cursor:pointer}.ib-st-lang:hover{color:var(--ib-accent);border-color:var(--ib-accent-line)}
.ib-db-db{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}.ib-db-name{display:flex;align-items:center;gap:8px;font-size:13px}.ib-db-keyline{display:flex;align-items:center;gap:8px}.ib-db-keyline .ib-db-input{flex:1;width:auto}.ib-db-keyline .ib-lit-link-submit{padding:6px 14px;white-space:nowrap}
.ib-st input,.ib-st select,.ib-st textarea{font-family:var(--ib-font)}
.ib-st .ib-st-search input,.ib-st .ib-st-head p,.ib-st .ib-st-count,.ib-st .ib-st-link,.ib-st .ib-st-listhead,.ib-st .ib-st-chip,.ib-st .ib-st-hint,.ib-st .ib-st-check,.ib-st .ib-st-meta,.ib-st .ib-st-added,.ib-st .ib-st-reason,.ib-st .ib-st-basis,.ib-st .ib-st-detail,.ib-st .ib-st-rec,.ib-st .ib-st-feedback button,.ib-st .ib-st-batch,.ib-st .ib-st-primary,.ib-st .ib-st-secondary,.ib-st .ib-st-ai-title small,.ib-st .ib-st-chat-empty,.ib-st .ib-st-msg-icon,.ib-st .ib-st-msg p,.ib-st .ib-st-compose textarea,.ib-st .ib-st-empty,.ib-st .ib-st-error,.ib-st .ib-st-dialog label,.ib-st .ib-st-dialog input,.ib-st .ib-st-dialog textarea,.ib-st .ib-st-detail-head p,.ib-st .ib-st-detail-section h4,.ib-st .ib-st-detail-section p,.ib-st .ib-st-detail-section a,.ib-st .ib-st-detail-section small,.ib-st .ib-st-detail-feedback button,.ib-st .ib-st-formula b,.ib-st .ib-st-task-stats,.ib-st .ib-st-lang,.ib-st .ib-st-reasons{font-size:14px}
.ib-st .ib-st-metrics .ib-lit-metric-box span,.ib-st .ib-st-metrics .ib-lit-metric-box[data-tone=top] b{font-size:14px}
.ib-st .ib-st-formula code{font-size:14px}
.ib-st .ib-st-task-icon{font-size:16px}
.ib-st-task-group{margin:2px 0}.ib-st-task-group-head{display:flex;align-items:center;gap:8px;width:100%;padding:10px;border:1px solid var(--ib-line);border-radius:8px;background:var(--ib-row-alt);text-align:left;cursor:pointer;color:var(--ib-text)}.ib-st-task-group-head:hover{border-color:var(--ib-accent-line)}.ib-st-task-group-caret{flex:none;color:var(--ib-accent);font-size:12px}.ib-st-task-group-copy{flex:1;min-width:0}.ib-st-task-group-copy b{font-size:15px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.ib-st-task-group-count{flex:none;border:1px solid var(--ib-line);border-radius:999px;padding:2px 8px;font:600 12px/1.2 var(--ib-font,system-ui);color:var(--ib-muted);background:var(--ib-panel)}.ib-st-task-group[data-open=true] .ib-st-task-group-head{border-color:var(--ib-accent-line);background:var(--ib-accent-soft)}.ib-st-task-group-items{display:flex;flex-direction:column;gap:2px;padding:4px 0 4px 10px;border-left:2px solid var(--ib-accent-line);margin:4px 0 4px 12px}
.ib-st .ib-st-task-group-copy b,.ib-st .ib-st-task-group-count{font-size:14px}
@container ib-literature (max-width:900px){.ib-st{grid-template-columns:200px minmax(0,1fr)}.ib-st-detail-pane{display:none}}
@container ib-literature (max-width:560px){.ib-st{grid-template-columns:minmax(0,1fr);height:auto;min-height:0}.ib-st-tasks{max-height:240px}.ib-st-main{min-height:420px}}
.ib-st-paper{display:flex;align-items:center;gap:14px}
.ib-st-paper>.ib-st-check{flex:none;align-self:center}
.ib-st-paper>.ib-paper-cover{flex:none}
.ib-st-paper>.ib-st-paper-copy{flex:1;min-width:0}
.ib-st-paper>.ib-st-paper-side{flex:none;display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-start;min-width:0;gap:8px}
.ib-st .ib-st-metrics{display:flex;flex-direction:row;flex-wrap:nowrap;flex:none;min-width:0;gap:6px;align-items:center}
.ib-st .ib-st-metrics .ib-lit-metric-box{width:auto;height:auto;min-height:0;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:5px 9px;border-radius:8px}
.ib-st .ib-st-metrics .ib-lit-metric-box b{font:700 14px/1.2 var(--ib-font)}
.ib-st-head h2{flex:1;min-width:0}
.ib-st-head-right{flex:none}
.ib-st .ib-st-link{white-space:nowrap}
.ib-st-batch{flex-wrap:wrap;white-space:normal;gap:8px 10px;padding:10px 12px}
.ib-st-paper{row-gap:6px;padding:8px 14px}
.ib-st-paper .ib-st-meta{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-st-candidates{padding-bottom:120px}
@container ib-literature (max-width:1199px){.ib-st-paper{display:grid;grid-template-columns:auto auto minmax(0,1fr);grid-template-areas:"check cover copy" "side side side";column-gap:12px;row-gap:8px;align-items:start}.ib-st-paper>.ib-st-check{grid-area:check}.ib-st-paper>.ib-paper-cover{grid-area:cover}.ib-st-paper>.ib-st-paper-copy{grid-area:copy}.ib-st-paper>.ib-st-paper-side{grid-area:side;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:8px}.ib-st .ib-st-metrics{flex:1 1 100%;flex-wrap:wrap}}
@container ib-literature (max-width:900px){.ib-st-paper{grid-template-columns:auto minmax(0,1fr);grid-template-areas:"check copy" "side side"}.ib-st-paper>.ib-paper-cover{display:none}.ib-st .ib-st-metrics .ib-lit-metric-box{flex-direction:row;align-items:baseline;gap:6px;padding:4px 8px}}
/* 宿主「开始」指南页：Studio / 文献 已由科研工作台承接，
   不再作为入口卡片展示；连同外层格位一起隐藏，避免留下空行。 */
[data-sidebar-right-guide] [data-sidebar-right-guide-entry="knowledge-studio"],
[data-sidebar-right-guide] [data-sidebar-right-guide-entry="ibm-literature"]{display:none!important}
[data-sidebar-right-guide] div:has(> button[data-sidebar-right-guide-entry="knowledge-studio"]),
[data-sidebar-right-guide] div:has(> button[data-sidebar-right-guide-entry="ibm-literature"]){display:none!important}
/* 课题概览开始页 */
.ib-overview{max-width:1240px;margin:0 auto;box-sizing:border-box}
.ib-overview-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin:0 0 18px}
.ib-overview-head h1{font-size:30px;margin:6px 0 8px;color:var(--ib-text,#0f172a)}
.ib-overview-head p{margin:0;color:var(--ib-muted,#64748b);font-size:14px}
.ib-overview-actions{display:flex;gap:10px;flex-wrap:wrap}
.ib-overview-actions .ib-btn{display:inline-flex;align-items:center;gap:6px}
.ib-overview-grid{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:18px;align-items:start}
.ib-overview-main{display:grid;gap:18px;min-width:0}
.ib-overview-banner{display:block;width:100%;height:auto;border-radius:14px}
.ib-overview-card{border:1px solid var(--ib-border,#e2e8f0);border-radius:14px;background:var(--ib-card,#fff);padding:18px 20px;box-sizing:border-box}
.ib-overview-tools-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.ib-overview-tools-head h2,.ib-overview-org h2{margin:0;font-size:20px;color:var(--ib-text,#0f172a)}
.ib-overview-tools-head p{margin:6px 0 0;color:var(--ib-muted,#64748b);font-size:13.5px}
.ib-overview-tools-meta{display:inline-flex;align-items:center;gap:10px;flex-shrink:0}
.ib-overview-refresh{height:30px;padding:0 10px;font-size:12px;display:inline-flex;align-items:center;gap:5px}
.ib-overview-tools-note{margin-top:10px;font-size:12.5px;color:var(--ib-muted,#64748b)}
.ib-overview-installed{color:var(--ib-muted,#64748b);font-size:13px;white-space:nowrap}
.ib-overview-installed b{color:var(--ib-accent-ink,#0f766e);font-size:15px}
.ib-overview-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:16px}
.ib-overview-tool{display:flex;flex-direction:column;gap:10px;border:1px solid #e6eeeb;border-radius:12px;padding:14px 16px;background:#fff;min-width:0}
.ib-overview-tool-top{display:flex;gap:12px;align-items:flex-start;min-width:0}
.ib-overview-tool-icon{flex:none;width:38px;height:38px;border-radius:10px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);display:flex;align-items:center;justify-content:center}
.ib-overview-tool-copy{min-width:0;flex:1}
.ib-overview-tool-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ib-overview-tool-title h3{margin:0;font-size:16px;color:var(--ib-text,#0f172a);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib-overview-status{flex:none;font-size:12px;color:#94a3b8;border:1px solid #e2e8f0;border-radius:999px;padding:1px 8px}
.ib-overview-tool[data-state="已安装"] .ib-overview-status{color:var(--ib-accent-ink);border-color:var(--ib-accent-line);background:var(--ib-accent-soft)}
.ib-overview-tool p{margin:5px 0 0;color:var(--ib-muted,#64748b);font-size:13px;line-height:1.5}
.ib-overview-tool-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}
.ib-overview-version{font-size:12px;color:var(--ib-muted,#64748b);font-variant-numeric:tabular-nums;white-space:nowrap}
.ib-overview-version[data-update=true]{color:var(--ib-accent-ink,#0f766e);font-weight:600}
.ib-overview-add{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--ib-accent-line);background:#fff;color:var(--ib-accent-ink);border-radius:8px;padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
.ib-overview-add:hover:not(:disabled){background:var(--ib-accent-soft)}
.ib-overview-add:disabled{color:#94a3b8;border-color:#e2e8f0;background:#f8fafc;cursor:default}
.ib-overview-org>p{margin:6px 0 14px;color:var(--ib-muted,#64748b);font-size:13.5px}
.ib-overview-tree{border:1px solid #e8eeec;border-radius:10px;background:#f8fbfa;padding:12px 14px;font-size:13px;color:#334155}
.ib-overview-tree-title{font-size:12.5px;color:#94a3b8;margin-bottom:8px}
.ib-overview-tree-row{display:flex;align-items:center;gap:8px;padding:4px 0;min-height:24px}
.ib-overview-tree-row[data-level="1"]{padding-left:22px}
.ib-overview-tree-icon{display:inline-flex;width:16px;justify-content:center;color:#94a3b8;flex:none}
.ib-overview-tree-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-overview-tree-label[data-strong]{font-weight:600;color:#0f172a}
.ib-overview-entry-badge{margin-left:auto;font-size:11px;color:var(--ib-accent-ink);background:var(--ib-accent-soft);border-radius:6px;padding:1px 7px;white-space:nowrap}
.ib-overview-org-notes{display:grid;gap:8px;margin:14px 0 0;color:#475569;font-size:13px}
.ib-overview-org-notes>div{display:flex;align-items:center;gap:8px}
.ib-overview-org-notes svg{color:#94a3b8;flex:none}
.ib-overview-org-tip{display:flex;align-items:center;gap:8px;margin:14px 0;padding:10px 12px;border-radius:8px;background:var(--ib-accent-soft);color:var(--ib-accent-ink);font-size:13px}
.ib-overview-org-tip svg{flex:none}
.ib-overview-open-folder{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.ib-wb-nav-hint{padding:0 12px 8px;color:var(--ib-muted,#94a3b8);font-size:12.5px}
.ib-overview-modal{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(15,23,42,.35);padding:20px;box-sizing:border-box;-webkit-app-region:no-drag}
.ib-overview-modal-card{width:min(440px,94vw);max-height:calc(100vh - var(--dsh-windows-titlebar-height,40px) - 40px);overflow:auto;background:var(--ib-bg,#fff);border:1px solid var(--ib-line,#e2e8f0);border-radius:14px;padding:20px;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.25)}
.ib-overview-modal-card h2{margin:0 0 6px;font-size:20px}
.ib-overview-modal-card p{margin:0 0 14px;color:var(--ib-muted,#64748b);font-size:13.5px;line-height:1.6}
.ib-overview-modal-card input{width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;box-sizing:border-box}
.ib-overview-modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
/* 诊断与更新：课题概览右上入口与合并弹窗 */
.ib-overview-diag[data-rc-update="true"]{border-color:var(--ib-accent-line);color:var(--ib-accent-ink)}
.ib-overview-diag[data-rc-blink="true"]{border-color:var(--ib-accent);color:var(--ib-accent-ink);animation:ib-overview-diag-blink .6s ease-in-out 5}
@keyframes ib-overview-diag-blink{0%,100%{background:#fff;border-color:#cbd5e1;box-shadow:0 0 0 0 color-mix(in srgb,var(--ib-accent) 0%,transparent)}50%{background:var(--ib-accent-soft);border-color:var(--ib-accent);color:var(--ib-accent-ink);box-shadow:0 0 0 5px color-mix(in srgb,var(--ib-accent) 24%,transparent)}}
.ib-du-channels{display:grid;gap:10px;padding-top:4px;border-top:1px solid #eef2f5}
.ib-du-channel-card{border:1px solid #e8eeec;border-radius:10px;background:#f8fbfa;padding:10px 12px;display:grid;gap:8px}
.ib-du-channel-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.ib-du-channel-copy{min-width:0}
.ib-du-channel-copy b{display:block;font-size:13.5px;color:#0f172a}
.ib-du-channel-copy small{display:block;margin-top:2px;font-size:12px;color:#64748b}
.ib-du-modal{position:fixed;inset:0;z-index:9200;display:grid;place-items:center;background:rgba(15,23,42,.38);padding:20px;box-sizing:border-box;-webkit-app-region:no-drag}
html[data-windows-titlebar] .ib-du-modal,html[data-windows-titlebar] .ib-overview-modal{top:var(--dsh-windows-titlebar-height,40px)}
.ib-du-card{position:relative;width:min(920px,94vw);max-height:calc(100vh - var(--dsh-windows-titlebar-height,40px) - 40px);display:flex;flex-direction:column;background:var(--ib-bg,#fff);color:var(--ib-text,#0f172a);border:1px solid var(--ib-line,#e2e8f0);border-radius:16px;box-shadow:0 24px 70px rgba(15,23,42,.28);overflow:hidden;font-size:13px;box-sizing:border-box}
.ib-du-head{flex:none;display:flex;align-items:center;gap:12px;padding:18px 20px 12px}
.ib-du-head-icon{flex:none;width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-du-head h2{flex:1;margin:0;font-size:20px;font-weight:700;letter-spacing:-.02em}
.ib-du-close{flex:none;width:32px;height:32px;display:grid;place-items:center;border:1px solid #e2e8f0;border-radius:9px;background:#fff;color:#64748b;cursor:pointer}
.ib-du-close:hover{background:#f8fafc;border-color:#cbd5e1;color:#0f172a}
.ib-du-body{flex:1;min-height:0;overflow:auto;padding:2px 20px 16px;display:grid;gap:18px;align-content:start}
.ib-du-columns{display:grid;grid-template-columns:minmax(0,1.04fr) minmax(0,1fr);gap:18px;align-items:start}
.ib-du-col{display:grid;gap:18px;min-width:0;align-content:start}
@media(max-width:780px){.ib-du-columns{grid-template-columns:minmax(0,1fr)}}
.ib-du-message{padding:9px 12px;border-radius:9px;background:var(--ib-accent-soft);border:1px solid var(--ib-accent-line);color:var(--ib-accent-ink);font-size:12.5px;line-height:1.6}
.ib-du-section{display:grid;gap:10px}
.ib-du-section-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.ib-du-section-head h3{margin:0;font-size:16px;font-weight:700;color:#0f172a}
.ib-du-section-head small{color:#94a3b8;font-size:12px}
.ib-du-diag{border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#fff}
.ib-du-diag-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:22px;padding:8px 14px}
.ib-du-diag-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;font-size:13px;color:#334155;min-width:0}
.ib-du-diag-row>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-du-diag-status{display:inline-flex;align-items:center;gap:6px;flex:none;font-size:12.5px;color:var(--ib-accent-ink)}
.ib-du-diag-status i{width:7px;height:7px;border-radius:50%;background:var(--ib-accent)}
.ib-du-diag-status[data-tone=idle]{color:#94a3b8}
.ib-du-diag-status[data-tone=idle] i{background:#cbd5e1}
.ib-du-diag-status[data-tone=bad]{color:#c2410c}
.ib-du-diag-status[data-tone=bad] i{background:#e11d48}
.ib-du-detail{display:flex;align-items:center;justify-content:space-between;width:100%;border:0;border-top:1px solid #eef2f5;background:#fff;color:var(--ib-accent-ink);padding:10px 14px;font:inherit;font-size:13px;cursor:pointer}
.ib-du-detail:hover{background:#f6fbf9}
.ib-du-detail svg{transition:transform .18s}
.ib-du-detail[aria-expanded=true] svg{transform:rotate(180deg)}
.ib-du-report{margin:0;padding:0 14px 12px;max-height:220px;overflow:auto;font:11.5px/1.55 ui-monospace,Consolas,monospace;color:#475569;white-space:pre-wrap;word-break:break-word;background:#fff}
.ib-du-plugin{border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:14px;display:grid;gap:12px}
.ib-du-plugin-head{display:flex;align-items:center;gap:10px;min-width:0}
.ib-du-plugin-icon{flex:none;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--ib-accent-soft);color:var(--ib-accent-ink)}
.ib-du-plugin-title{flex:1;min-width:0}
.ib-du-plugin-title b{display:block;font-size:15px;color:#0f172a}
.ib-du-plugin-title small{display:block;margin-top:1px;font-size:12px;color:#64748b}
.ib-du-badge{display:inline-flex;align-items:center;gap:6px;flex:none;border-radius:999px;padding:2px 9px;font-size:12px;color:var(--ib-accent-ink);background:var(--ib-accent-soft);border:1px solid var(--ib-accent-line);white-space:nowrap}
.ib-du-badge i{width:6px;height:6px;border-radius:50%;background:currentColor}
.ib-du-badge[data-tone=warn]{color:#b45309;background:#fdf6e7;border-color:#f3d9a4}
.ib-du-badge[data-tone=idle]{color:#64748b;background:#f8fafc;border-color:#e2e8f0}
.ib-du-badge[data-tone=bad]{color:#b91c1c;background:#fef2f2;border-color:#fecaca}
.ib-du-meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 14px}
.ib-du-meta-two{grid-template-columns:repeat(2,minmax(0,1fr));max-width:260px}
.ib-du-meta span{display:block;font-size:12px;color:#94a3b8;margin-bottom:2px}
.ib-du-meta b{display:block;font-size:13px;font-weight:650;color:#0f172a;overflow-wrap:anywhere}
.ib-du-notes summary{cursor:pointer;color:var(--ib-accent-ink);font-size:12.5px;list-style:none}
.ib-du-notes summary::-webkit-details-marker{display:none}
.ib-du-notes summary::after{content:' \\2304'}
.ib-du-notes[open] summary::after{content:' \\2303'}
.ib-du-notes pre{margin:8px 0 0;padding:10px;border-radius:8px;background:#f8fafc;border:1px solid #eef2f5;color:#475569;font-size:12px;line-height:1.6;white-space:pre-wrap;max-height:160px;overflow:auto}
.ib-du-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.ib-du-hint{color:#94a3b8;font-size:12.5px}
.ib-du-primary{border:0;border-radius:9px;background:var(--ib-fill);color:var(--ib-fill-ink);font:inherit;font-size:13px;font-weight:650;padding:8px 14px;cursor:pointer;white-space:nowrap}
.ib-du-primary:hover:not(:disabled){background:var(--ib-fill-hover)}
.ib-du-primary:disabled{opacity:.55;cursor:not-allowed}
.ib-du-ghost{display:inline-flex;align-items:center;gap:6px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#334155;font:inherit;font-size:13px;padding:8px 13px;cursor:pointer;white-space:nowrap}
.ib-du-ghost:hover:not(:disabled){border-color:var(--ib-accent-line);color:var(--ib-accent-ink);background:#f6fbf9}
.ib-du-ghost:disabled{opacity:.5;cursor:not-allowed}
.ib-du-refresh{border-color:var(--ib-accent-line);color:var(--ib-accent-ink)}
.ib-du-note{margin:0;color:#94a3b8;font-size:12px;line-height:1.6}
.ib-du-progress{display:grid;gap:8px;padding:12px 14px;border:1px solid var(--ib-accent-line);border-radius:12px;background:var(--ib-accent-soft)}
.ib-du-progress-head{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;color:#0f172a}
.ib-du-progress-head span{color:var(--ib-accent-ink);font-weight:650}
.ib-du-bar{position:relative;height:6px;border-radius:999px;background:color-mix(in srgb,var(--ib-accent) 18%,var(--ib-bg));overflow:hidden}
.ib-du-bar i{display:block;height:100%;width:0;border-radius:inherit;background:var(--ib-accent);transition:width .35s ease}
.ib-du-bar[data-indeterminate=true] i{width:38%;animation:ib-du-sweep 1.25s ease-in-out infinite}
.ib-du-bar[data-tone=bad] i{background:#e11d48}
@keyframes ib-du-sweep{0%{transform:translateX(-110%)}100%{transform:translateX(365%)}}
.ib-du-steps{display:grid;grid-template-columns:1fr 1fr;gap:6px 16px}
.ib-du-step{display:flex;align-items:center;gap:7px;font-size:12.5px;color:#94a3b8;min-width:0}
.ib-du-step>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-du-step-dot{flex:none;width:15px;height:15px;border-radius:50%;border:1.5px solid #cbd5e1;display:grid;place-items:center;font-size:9px;line-height:1;color:transparent}
.ib-du-step[data-state=done]{color:var(--ib-accent-ink)}
.ib-du-step[data-state=done] .ib-du-step-dot{border-color:var(--ib-accent);background:var(--ib-accent);color:var(--ib-fill-ink)}
.ib-du-step[data-state=active]{color:#0f172a;font-weight:650}
.ib-du-step[data-state=active] .ib-du-step-dot{border-color:var(--ib-accent);border-right-color:transparent;animation:ib-du-spin .9s linear infinite}
@keyframes ib-du-spin{to{transform:rotate(360deg)}}
.ib-du-warn{display:flex;align-items:flex-start;gap:8px;padding:9px 11px;border-radius:9px;border:1px solid #f3d9a4;background:#fdf6e7;color:#8a5a00;font-size:12.5px;line-height:1.6}
.ib-du-warn svg{flex:none;margin-top:2px}
.ib-du-last{display:flex;align-items:center;gap:12px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:12px 14px}
.ib-du-last-main{flex:1;min-width:0}
.ib-du-last-line{display:flex;align-items:center;gap:9px;min-width:0}
.ib-du-last-line b{font-size:13px;font-weight:650;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ib-du-last-main small{display:block;margin-top:4px;color:#94a3b8;font-size:12px}
.ib-du-link{flex:none;display:inline-flex;align-items:center;gap:2px;border:0;background:none;color:#64748b;font:inherit;font-size:12.5px;cursor:pointer;padding:4px 2px}
.ib-du-link:hover{color:var(--ib-accent-ink)}
.ib-du-log{margin:0;padding:11px 13px;max-height:220px;overflow:auto;border-radius:9px;background:#0f172a;color:#d7e8e1;font:11.5px/1.6 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.ib-du-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 20px 16px;border-top:1px solid #eef2f5;background:#fff}
.ib-du-confirm{position:absolute;inset:0;z-index:2;display:grid;place-items:center;padding:24px;background:rgba(248,250,252,.92);backdrop-filter:blur(2px)}
.ib-du-confirm-card{width:min(420px,100%);border:1px solid #e2e8f0;border-radius:14px;background:#fff;padding:20px;box-shadow:0 20px 50px rgba(15,23,42,.18)}
.ib-du-confirm-card h3{margin:0 0 8px;font-size:17px;color:#0f172a}
.ib-du-confirm-card p{margin:0;color:#64748b;font-size:13px;line-height:1.7}
.ib-du-confirm-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
@media (max-width:640px){.ib-du-diag-grid,.ib-du-steps{grid-template-columns:1fr}.ib-du-meta{grid-template-columns:repeat(2,minmax(0,1fr))}.ib-du-card{max-height:94vh}.ib-du-modal{padding:12px}}
@media (max-width:980px){.ib-overview-grid{grid-template-columns:minmax(0,1fr)}.ib-overview-org{order:2}}
@media (max-width:760px){.ib-overview-tools{grid-template-columns:minmax(0,1fr)}.ib-overview-head{flex-direction:column;align-items:stretch}.ib-overview-actions{justify-content:flex-start}}
`;
