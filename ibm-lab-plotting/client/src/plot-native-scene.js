import {useLayoutEffect,useState,useRef} from 'react';
import {h} from 'dsh-lab-agent/client-sdk';

const palettes={
 classic:['#000000','#0000FF','#800020','#008B8B','#FFA500','#800080'],
 blue:['#000000','#4169E1','#0000FF','#008B8B','#808000','#800080'],
 warm:['#000000','#800020','#FF0000','#FFA500','#800080','#0000FF']
};

// All positions are normalized to the exported PNG. Older projects can use
// their persisted layer frames even if the original vector file is gone.
export function originHitGeometry(scene,spec){
 const targets=[];
 for(const layer of scene?.layers||[]){
  const {index,left,top,width,height,boxes={}}=layer;
  if(![left,top,width,height].every(Number.isFinite)||width<=0||height<=0)continue;
  const add=(key,x,y,w,h,kind,id)=>{
   const box=boxes[key]||{x,y,width:w,height:h};
   if(![box.x,box.y,box.width,box.height].every(Number.isFinite))return;
   // Origin reports the label anchor; raster refinement moves only the visible
   // ink box. Keeping the anchor separate lets the first drag move the anchor
   // by the pointer delta instead of re-basing it on offset ink.
   const center=layer.ink?.[key]||box;
   targets.push({key,layer:index,kind,id,x:left+(center.x-box.width/2)*width,y:top+(center.y-box.height/2)*height,width:box.width*width,height:box.height*height});
  };
  add('x',.5,1,1,.045);
  add('y',0,.5,.045,1);
  add('ticks:x',.5,1.065,1,.08);
  add('ticks:y',-.105,.5,.16,1);
  for(const axis of ['x','y']){
   const horizontal=axis==='x',style=spec[axis+'TitleStyle']||{};
   if(spec[axis+'Label'])add('axis-title:'+axis,style.x??(horizontal?.5:-.22),style.y??(horizontal?1.16:.5),horizontal?.3:.09,horizontal?.09:.3,axis);
  }
  if(index===0){
   if(spec.titleText)add('title',spec.titleStyle?.x??.5,spec.titleStyle?.y??.06,.4,.09,'title');
   for(const note of spec.annotations||[])if(note.kind==='text'&&note.text?.trim())add('note:'+note.id,note.x,note.y,.22,.08,'note',note.id);
  }
  if(spec.showLegend)add('legend',spec.legendX,spec.legendY,.4,Math.min(.95,.11*(spec.layout.mode==='panels'?1:spec.yCols.length)),'legend');
 }
 return targets;
}

// Sample a small neighborhood rather than building a DOM node per point.
const rgb=hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16));
export function seriesCandidates(pixels,spec,layer){
 const background=rgb(spec.background||'#FFFFFF');
 const matches=new Set();
 const palette=palettes[spec.palette]||palettes.classic;
 let distance=75**2;
 for(const [i,column] of spec.yCols.entries()){
  if(spec.layout.mode==='panels'&&i!==layer)continue;
  const style=spec.series?.find(item=>item.column===column)||{};
  const alpha=style.opacity??1;
  if(style.visible===false||alpha===0)continue;
  const base=style.color||palette[i%6];
  const colors=new Set();
  if(['line','line_symbol'].includes(spec.kind))colors.add(base);
  if(spec.kind!=='line'){
   colors.add(style.borderColor||base);
   if(style.symbolFill!=='open'||!['line_symbol','scatter'].includes(spec.kind))colors.add(style.fillColor||base);
  }
  for(const color of colors){
   if(!color)continue;
   const [r,g,b]=rgb(color).map((channel,k)=>Math.round(channel*alpha+background[k]*(1-alpha)));
   for(let j=0;j<pixels.length;j+=4){
    if(!pixels[j+3]||background.every((channel,k)=>channel===pixels[j+k]))continue;
    const d=(pixels[j]-r)**2+(pixels[j+1]-g)**2+(pixels[j+2]-b)**2;
    if(d<distance){distance=d;matches.clear();}
    if(d===distance&&d<75**2)matches.add(column);
   }
  }
 }
 return [...matches];
}

export function seriesAtPixel(pixels,spec,layer){
 const matches=seriesCandidates(pixels,spec,layer);
 return matches.length===1?matches[0]:undefined;
}

const placement=({x,y,width,height})=>({position:'absolute',left:x*100+'%',top:y*100+'%',width:width*100+'%',height:height*100+'%'});
export function NativeSceneOverlay({scene,profile,spec,shown=spec,selected,onSelect,change,disabled,panelEditing=true,previewBusy=false}){
 const [choices,setChoices]=useState([]);
 useLayoutEffect(()=>{setChoices([]);},[scene,selected,disabled,previewBusy]);
 const drag=useRef(null),[ghost,setGhost]=useState(null),floating=useRef(null);
 useLayoutEffect(()=>{if(!previewBusy&&floating.current)floating.current.hidden=true;},[previewBusy,scene]);
 if(!scene?.layers?.length)return null;
 const multi=spec.layout.mode==='panels',targetLayer=index=>scene.layers.find(row=>row.index===index);
 const pickSeries=(e,layer)=>{
  const image=e.currentTarget.closest('.ib-plot-native-frame')?.querySelector('img');
  if(disabled||!image?.naturalWidth)return;
  const rect=image.getBoundingClientRect(),canvas=document.createElement('canvas');
  canvas.width=canvas.height=9;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,rect.left-e.clientX+4,rect.top-e.clientY+4,rect.width,rect.height);
  const columns=seriesCandidates(ctx.getImageData(0,0,9,9).data,shown,layer.index).filter(c=>spec.yCols.includes(c));
  setChoices(columns.length>1?columns:[]);
  if(columns.length===1)onSelect('series:'+columns[0]);
 };
 const moveObject=(e,target)=>{
  const work=drag.current;if(!work)return;
  const image=e.currentTarget.closest('.ib-plot-native-frame')?.querySelector('img'),canvas=floating.current;
  if(!canvas||!image?.naturalWidth)return;
  if(canvas.hidden){
   const {x,y,width,height}=target;
   canvas.width=Math.ceil(width*image.naturalWidth);canvas.height=Math.ceil(height*image.naturalHeight);
   canvas.getContext('2d').drawImage(image,-x*image.naturalWidth,-y*image.naturalHeight);
   Object.assign(canvas.style,placement(target));
   canvas.hidden=false;
  }
  canvas.style.transform='translate('+(e.clientX-work.clientX)+'px,'+(e.clientY-work.clientY)+'px)';
 };
 const move=e=>{
  const box=(e.currentTarget.closest('.ib-plot-native-frame')||e.currentTarget.closest('.ib-plot-paper')).getBoundingClientRect(),frame=targetLayer(drag.current?.layer??0);
  return {x:((e.clientX-box.left)/box.width-frame.left)/frame.width,y:((e.clientY-box.top)/box.height-frame.top)/frame.height};
 };
 const begin=(e,kind,id,layer=0)=>{if(disabled)return;if(floating.current)floating.current.hidden=true;e.preventDefault();e.stopPropagation();drag.current={kind,id,layer,clientX:e.clientX,clientY:e.clientY};drag.current.start=move(e);
 const style=kind==='legend'?{x:shown.legendX,y:shown.legendY}:kind==='title'?{x:.5,y:.06,...spec.titleStyle}:['x','y'].includes(kind)?{x:kind==='x'?.5:-.14,y:kind==='x'?1.12:.5,...targetLayer(layer).boxes?.['axis-title:'+kind],...spec[kind+'TitleStyle']}:spec.annotations.find(n=>n.id===id);
 const key=kind==='title'?'title':kind==='legend'?'legend':kind==='note'?'note:'+id:'axis-title:'+kind;
 const measured=targetLayer(layer).boxes?.[key];
 drag.current.base=kind==='note-end'&&style?{x:style.x2??style.x+.15,y:style.y2??style.y+.15}:measured?{...measured,...style}:style;e.currentTarget.setPointerCapture(e.pointerId);onSelect(kind.startsWith('note')?'note:'+id:['x','y'].includes(kind)?'axis-title:'+kind:kind);};
 const finish=e=>{
  const work=drag.current;if(!work)return;const raw=move(e),point={x:work.base?.x===undefined?raw.x:work.base.x+raw.x-work.start.x,y:work.base?.y===undefined?raw.y:work.base.y+raw.y-work.start.y};drag.current=null;if(Math.hypot(e.clientX-work.clientX,e.clientY-work.clientY)<3){if(floating.current)floating.current.hidden=true;setGhost(null);return;}
  if(work.kind!=='legend'){floating.current.hidden=true;setGhost(null);}
  const rounded=value=>Number(Math.max(-1,Math.min(2,value)).toFixed(3));
  if(work.kind==='note-end')change({annotations:spec.annotations.map(row=>row.id===work.id?{...row,x2:rounded(point.x),y2:rounded(point.y)}:row)});
  else if(work.kind==='note'){
   const old=spec.annotations.find(row=>row.id===work.id),dx=point.x-old.x,dy=point.y-old.y;
   change({annotations:spec.annotations.map(row=>row.id===work.id?{...row,x:rounded(point.x),y:rounded(point.y),...(row.kind!=='text'?{x2:rounded(row.x2+dx),y2:rounded(row.y2+dy)}:{})}:row)});
  }else if(work.kind==='x'||work.kind==='y'||work.kind==='title'){
   const key=work.kind==='title'?'titleStyle':work.kind+'TitleStyle';change({[key]:{...spec[key],x:rounded(point.x),y:rounded(point.y)}});
  }else if(work.kind==='legend'){
   const legendX=Math.max(0,Math.min(1,point.x)),legendY=Math.max(0,Math.min(1,point.y));
   if(legendX===spec.legendX&&legendY===spec.legendY)floating.current.hidden=true;
   else change({legendX,legendY});
  }
 };
 const handle=(kind,id,x,y,label,layer=0)=>{
  const frame=targetLayer(layer);if(!frame)return null;
  const point=ghost?.id===id&&ghost?.kind===kind?ghost:{x,y};
  return h('button',{key:kind+id,className:'ib-plot-object-handle','aria-label':'拖动'+label,title:'拖动'+label,disabled,'data-selected':selected===(kind.startsWith('note')?'note:'+id:kind),style:{left:(frame.left+point.x*frame.width)*100+'%',top:(frame.top+point.y*frame.height)*100+'%'},
   onPointerDown:e=>begin(e,kind,id,layer),onPointerMove:e=>{if(drag.current){const point=move(e);setGhost({...point,id,kind});}},onPointerUp:finish,onPointerCancel:()=>{drag.current=null;if(floating.current)floating.current.hidden=true;setGhost(null);}},label);
 };
 const targets=originHitGeometry(scene,shown);
 return h('div',{className:'ib-plot-native-scene'},
  ...scene.layers.map(layer=>h('div',{key:'layer'+layer.index,onClick:e=>pickSeries(e,layer),style:{...placement({x:layer.left,y:layer.top,width:layer.width,height:layer.height}),pointerEvents:disabled?'none':'auto'}})),
  ...targets.map(target=>{
   const {kind,id,layer,key}=target;
   if(kind==='note'&&!spec.annotations.some(note=>note.id===id))return null;
   const events=kind?{onPointerDown:e=>begin(e,kind,id,layer),onPointerMove:e=>moveObject(e,target),onPointerUp:finish,onPointerCancel:()=>{drag.current=null;floating.current.hidden=true;}}:{onClick:()=>onSelect(key)};
   return h('div',{key:layer+':'+key,'data-native-key':key,...events,style:{...placement(target),pointerEvents:disabled?'none':'auto',outline:selected===key?'2px solid #13A58B':undefined,cursor:kind?'grab':'pointer',touchAction:'none'}});
  }),
  ...spec.annotations.flatMap(note=>[note.kind!=='text'?handle('note',note.id,note.x,note.y,{arrow:'箭头起点',rectangle:'矩形起点',line:'直线起点'}[note.kind]):null,note.kind!=='text'&&selected==='note:'+note.id?handle('note-end',note.id,note.x2??note.x+.15,note.y2??note.y+.15,'标注终点'):null]),
  h('canvas',{ref:floating,hidden:true,'aria-hidden':true,style:{position:'absolute',pointerEvents:'none',opacity:.9,outline:'2px solid #13A58B'}}),
  choices.length>1?h('div',{role:'group','aria-label':'选择数据系列',style:{position:'absolute',top:'5%',left:'5%',maxWidth:'90%',maxHeight:'90%',overflow:'auto',pointerEvents:'auto',background:'white',color:'#222',padding:8,border:'1px solid #bbb',zIndex:3}},
   h('strong',null,'多个系列匹配，请选择'),
   ...choices.map(column=>h('button',{key:column,type:'button',style:{display:'block'},onClick:()=>{setChoices([]);onSelect('series:'+column);}},
    '第 '+(column+1)+' 列 '+(shown.series?.find(item=>item.column===column)?.label||profile?.columns?.[column]?.name||''))),
   h('button',{type:'button',onClick:()=>setChoices([])},'取消')):null,
  multi&&panelEditing?h(PanelHandles,{spec,scene,change,onSelect,disabled}):null);
}

function PanelHandles({spec,scene,change,onSelect,disabled}){
 const drag=useRef(null),[moving,setMoving]=useState(null),frames=spec.layout.panels.length?spec.layout.panels:scene.panelGeometry||[];
 const native=index=>scene.layers.find(row=>row.index===index);
 const begin=(e,panel,resize)=>{if(disabled)return;e.preventDefault();e.stopPropagation();drag.current={panel,resize,x:e.clientX,y:e.clientY,box:(e.currentTarget.closest('.ib-plot-native-frame')||e.currentTarget.closest('.ib-plot-paper')).getBoundingClientRect()};e.currentTarget.setPointerCapture(e.pointerId);onSelect('layout');};
 const next=e=>{
  const {panel,resize,x,y,box}=drag.current,frame=native(panel.index),dx=(e.clientX-x)/box.width*panel.width/frame.width,dy=(e.clientY-y)/box.height*panel.height/frame.height;
  return resize?{...panel,width:Math.max(5,Math.min(100-panel.left,Math.round(panel.width+dx))),height:Math.max(5,Math.min(100-panel.top,Math.round(panel.height+dy)))}:{...panel,left:Math.max(0,Math.min(100-panel.width,Math.round(panel.left+dx))),top:Math.max(0,Math.min(100-panel.height,Math.round(panel.top+dy)))};
 };
 return h('div',null,...frames.map(panel=>{
  const frame=native(panel.index);if(!frame)return null;
  const shown=moving?.index===panel.index?moving:panel;
  const style={left:(frame.left+(shown.left-panel.left)*frame.width/panel.width)*100+'%',top:(frame.top+(shown.top-panel.top)*frame.height/panel.height)*100+'%',width:frame.width*shown.width/panel.width*100+'%',height:frame.height*shown.height/panel.height*100+'%'};
  return h('div',{className:'ib-plot-panel-handle',key:panel.index,style},...['move','resize'].map(kind=>h('button',{key:kind,className:'ib-plot-panel-'+kind,disabled,'aria-label':(kind==='move'?'移动':'缩放')+'面板 '+(panel.index+1),onPointerDown:e=>begin(e,panel,kind==='resize'),onPointerMove:e=>{if(drag.current)setMoving(next(e));},onPointerUp:e=>{if(!drag.current)return;const value=next(e);drag.current=null;setMoving(null);change({layout:{...spec.layout,panels:frames.map(row=>row.index===value.index?value:row)}});},onPointerCancel:()=>{drag.current=null;setMoving(null);}},kind==='move'?String.fromCharCode(97+panel.index):'↘')));
 }));
}
