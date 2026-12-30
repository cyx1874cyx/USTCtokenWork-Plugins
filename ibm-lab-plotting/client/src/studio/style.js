export const css = `
.pym1{height:100%;overflow:auto;background:#f4f7f8;color:#203441;padding:16px;font:14px/1.55 system-ui;container-type:inline-size}
.pym1 *,.pym1{box-sizing:border-box}
.pym1 header,.pym1 .bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.pym1 header strong,.pym1 .empty strong{font-size:20px}
.pym1 button,.pym1 select,.pym1 input,.pym1 textarea{border:1px solid #d4dfe4;color:inherit;background:white;border-radius:7px;font:inherit;padding:6px 10px;min-width:0;max-width:100%}
.pym1 button{cursor:pointer;overflow-wrap:anywhere}
.pym1 button.accent{color:white;background:#096863;border-color:#096863}
.pym1 button:disabled{opacity:.52;cursor:default}
.pym1 button:hover:enabled{border-color:#0a9281}
.pym1 small,.pym1 .note{color:#516a76;overflow-wrap:anywhere}
.pym1 .err{color:#a33113;background:#fff1e8;padding:8px;overflow-wrap:anywhere}
.pym1 .layout{display:grid;grid-template-columns:154px minmax(0,1fr) 236px;gap:14px;margin-top:10px}
.pym1 .empty,.pym1 fieldset,.pym1 .ai,.pym1 .canvas{border:1px solid #dae4e7;background:white;border-radius:12px;padding:14px;margin:0 0 12px;min-width:0}
.pym1 .empty{text-align:center;padding:12% 10px}
.pym1 fieldset{display:flex;flex-direction:column;gap:12px;align-self:start}
.pym1 label{display:flex;align-items:center;justify-content:space-between;gap:6px}
.pym1 label input:not([type=checkbox]),.pym1 label select{width:65%}
.pym1 input[type=color]{height:34px;padding:2px}
.pym1 textarea{width:100%;margin:8px 0;resize:vertical}
.pym1 .ai .bar{justify-content:space-between;margin:0}
.pym1 .paper{position:relative;max-width:880px;margin:auto}
.pym1 img{display:block;width:100%}
.pym1 i{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;border:1px solid white}
.pym1 .objects{align-self:start;background:white;border:1px solid #dae4e7;border-radius:12px;display:flex;flex-direction:column;gap:5px;padding:10px;min-width:0}
.pym1 .objects button{text-align:left;border-color:transparent}
.pym1 .objects small{margin-top:8px}
.pym1 .paper img{cursor:crosshair;user-select:none}
.pym1 .paper canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;filter:drop-shadow(0 0 3px #00a99d)}
.pym1 .paper .object{position:absolute;cursor:move;touch-action:none;background:transparent;border:1px solid transparent;border-radius:3px;padding:0;min-height:0;min-width:0}
.pym1 .paper .object:is(:hover,:focus-visible,.picked){outline:2px solid #008578;outline-offset:2px;background:#00bbaa14}
@container(max-width:960px){.pym1 .layout{grid-template-columns:minmax(0,1fr) 230px}.pym1 .objects{grid-column:1/-1;flex-direction:row;align-items:center;flex-wrap:wrap}.pym1 .objects small{margin:0 0 0 6px}}
.pym1 .themes{display:grid;gap:7px;padding-bottom:10px;border-bottom:1px solid #dae4e7}
.pym1 .themes button{display:flex;align-items:center;justify-content:space-between;font-size:12px}
.pym1 .themes i{height:14px;width:14px;margin:0;border:0;border-radius:0}
.pym1 .analysis-fields{display:grid;gap:9px;border-top:1px solid #dae4e7;padding-top:10px}
.pym1 .results,.pym1 .bundle{border:1px solid #c6dedb;background:#f1fbfa;border-radius:10px;padding:12px;margin-bottom:12px;overflow-wrap:anywhere}
.pym1 .series-result{border-top:1px solid #c6dedb;margin-top:8px;padding-top:8px}
.pym1 .series-result code{color:#08554c;white-space:normal}
.pym1 label.bundle{justify-content:flex-start;cursor:pointer}
.pym1 .sheet-editor{display:grid;grid-template-columns:minmax(0,1fr) 235px;gap:14px}
.pym1 .sheet-paper{position:relative;background:white;isolation:isolate}
.pym1 .sheet-paper img{width:100%;height:100%;user-select:none;pointer-events:none}
.pym1 .frame{position:absolute;padding:0;border:1px dashed #799f9a;border-radius:0;background:transparent;touch-action:none;cursor:move;min-height:0}
.pym1 .frame.active{outline:2px solid #018a80;z-index:1}
.pym1 .frame span{position:absolute;bottom:-2px;right:-2px;background:#018a80;width:14px;height:14px;cursor:nwse-resize}
.pym1 .frame b{background:white;padding:3px}
.pym1 .qc{margin:8px 0;padding:10px;background:white;border:1px solid #d5e2e4;border-radius:8px}
.pym1 .qc summary{font-weight:600;cursor:pointer}
.pym1 .qc div{color:#884309}
.pym1 .new-sheet label{justify-content:flex-start}
.pym1 .review{background:white;padding:16px;border:1px solid #dae4e7;border-radius:12px;overflow-wrap:anywhere}
.pym1 .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:14px}
.pym1 .pair img{margin-top:8px;border:1px solid #e4edef}
.pym1 .review ul{max-height:180px;overflow:auto;padding-inline-start:22px}
.pym1 .revision{display:grid;grid-template-columns:50px 1fr 1fr auto;align-items:center;gap:8px;padding:8px 0;border-top:1px solid #e4edef}
@container(max-width:720px){.pym1 .pair{grid-template-columns:1fr}}
@container(max-width:720px){.pym1 .sheet-editor,.pym1 .layout{grid-template-columns:minmax(0,1fr)}}
`;
