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
.pym1 .layout{display:grid;grid-template-columns:minmax(0,1fr) 236px;gap:14px;margin-top:10px}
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
.pym1 button.anchor{position:absolute;transform:translate(-50%,-50%);padding:0;width:14px;height:14px;background:#16a195;border:2px solid white;box-shadow:0 0 0 1px #00645a;touch-action:none;cursor:move}
@container(max-width:720px){.pym1 .layout{grid-template-columns:minmax(0,1fr)}}
`;
