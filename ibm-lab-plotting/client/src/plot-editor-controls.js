import {h} from 'dsh-lab-agent/client-sdk';
import {useEffect,useRef,useState} from 'react';
import {fonts,seriesStyle,seriesColor,updateSeries} from '../../src/plot/editor.js';
import {plotSpecSchema} from '../../src/plot/workspace.js';

function TextInput({value,onChange,disabled,...props}){
 const [draft,setDraft]=useState(value??''),composing=useRef(false),committed=useRef(value??'');
 useEffect(()=>{setDraft(value??'');committed.current=value??'';},[value]);
 const commit=()=>{if(!composing.current&&draft!==committed.current){committed.current=draft;onChange(draft);}};
 return h('input',{...props,value:draft,disabled,onChange:e=>setDraft(e.target.value),onCompositionStart:()=>{composing.current=true;},onCompositionEnd:()=>{composing.current=false;},onBlur:commit,onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!composing.current){e.preventDefault();commit();}}});
}
function NumberInput({value,onChange,disabled,...props}){
 const [draft,setDraft]=useState(value??''),committed=useRef(value??'');
 useEffect(()=>{setDraft(value??'');committed.current=value??'';},[value]);
 const commit=node=>{
  // Preserve incomplete signs/decimals and out-of-range values while typing.
  // Validate the completed field before a draft can reach the render pipeline.
  if(!node.checkValidity()){node.reportValidity();return;}
  const next=node.value===''?undefined:node.valueAsNumber;
  if(next!==undefined&&!Number.isFinite(next))return;
  if(next!==(committed.current===''?undefined:committed.current)){committed.current=next??'';onChange(next);}
 };
 return h('input',{...props,type:'number',value:draft,disabled,'data-plot-edited-field':String(draft)!==String(value??'')||undefined,onChange:e=>setDraft(e.target.value),onBlur:e=>commit(e.currentTarget),onKeyDown:e=>{
  if(e.key==='Enter'){e.preventDefault();if(!e.currentTarget.checkValidity()){e.stopPropagation();e.currentTarget.reportValidity();return;}commit(e.currentTarget);}
  if(e.key==='Escape'){e.stopPropagation();setDraft(committed.current);}
 }});
}
const input=(label,value,onChange,disabled,props={})=>h('label',null,label,props.type==='number'?h(NumberInput,{value,onChange,disabled,...props}):(!props.type||props.type==='text')?h(TextInput,{value,onChange,disabled,...props}):h('input',{value:value??'',disabled,...props,onChange:e=>onChange(e.target.value)}));
const select=(label,value,options,onChange,disabled)=>h('label',null,label,h('select',{value,disabled,onChange:e=>onChange(e.target.value)},...options.map(([id,text])=>h('option',{key:id,value:id},text))));
const check=(label,value,onChange,disabled)=>h('label',{className:'ib-plot-check'},h('input',{type:'checkbox',checked:value,disabled,onChange:e=>onChange(e.target.checked)}),label);
const action=(label,onClick,disabled)=>h('button',{type:'button',className:'ib-btn',onClick,disabled},label);
const num=(label,value,onChange,disabled,min,max,step=1)=>input(label,value,onChange,disabled,{type:'number',min,max,step});

/** Keep edits local while focus moves between settings. Submit one coherent
 * patch on Enter or when the user leaves the properties panel. */
export function BufferedEditorProperties({spec,change,...props}){
 const [draft,setDraft]=useState(spec),draftRef=useRef(spec),pending=useRef({}),root=useRef(null),composing=useRef(false);
 const [validationError,setValidationError]=useState('');
 useEffect(()=>{draftRef.current=spec;pending.current={};setDraft(spec);setValidationError('');},[spec]);
 const update=patch=>{pending.current={...pending.current,...patch};draftRef.current={...draftRef.current,...patch};setDraft(draftRef.current);setValidationError('');};
 const commit=()=>{
  if(!Object.keys(pending.current).length)return;
  // Origin readback positions can have more precision than the input step.
  // Only unfinished user input may block a patch, never untouched readback.
  if(root.current?.querySelector('input[data-plot-edited-field]:invalid'))return;
  const parsed=plotSpecSchema.safeParse(draftRef.current);
  if(!parsed.success){setValidationError('请检查参数：'+parsed.error.issues[0].message);return;}
  const patch=pending.current;pending.current={};change(patch);
 };
 useEffect(()=>{
  const leave=e=>{const node=root.current;if(!node||node.contains(e.target))return;if(node.contains(document.activeElement))document.activeElement.blur();commit();};
  // Canvas dragging prevents pointerdown's default focus change, so blur alone
  // cannot reliably submit settings when clicking a graph object.
  document.addEventListener('pointerdown',leave,true);
  return()=>document.removeEventListener('pointerdown',leave,true);
 });
 return h('div',{ref:root,'data-plot-property-draft':true,onCompositionStart:()=>{composing.current=true;},onCompositionEnd:()=>{composing.current=false;},onBlur:e=>{if(!e.currentTarget.contains(e.relatedTarget))commit();},onKeyDown:e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&!composing.current)commit();}},h(EditorProperties,{key:props.selected,...props,spec:draft,change:update}),validationError?h('small',{className:'ib-error',role:'alert'},validationError):Object.keys(pending.current).length?h('small',{role:'status'},'参数待应用：按回车或离开设置区后更新图片'):null);
}

export function TextProperties({text,onText,style={},onChange,spec,disabled,position=true}){
 return h('div',{className:'ib-plot-text-properties'},onText?input('文字内容',text,onText,disabled):null,
  select('字体',style.font||spec.fontFamily||'Arial',fonts.map(name=>[name,name]),font=>onChange({font}),disabled),
  num('字号',style.size??spec.fontSize,size=>onChange({size}),disabled,6,100),input('文字颜色',style.color||'#000000',color=>onChange({color}),disabled,{type:'color'}),
  h('div',{className:'ib-plot-checks'},check('加粗',!!style.bold,bold=>onChange({bold}),disabled),check('斜体',!!style.italic,italic=>onChange({italic}),disabled),check('显示',style.visible!==false,visible=>onChange({visible}),disabled)),
  num('旋转角度（°）',style.rotation||0,rotation=>onChange({rotation}),disabled,-360,360),
  position?h('div',{className:'ib-plot-small-grid'},num('水平位置',style.x,x=>onChange({x}),disabled,-1,2,.01),num('垂直位置',style.y,y=>onChange({y}),disabled,-1,2,.01)):null);
}

export function EditorProperties({selected,spec,change,profile,disabled,scene,onSelect}){
 const axis=['x','y'].includes(selected)?selected:selected.startsWith('ticks:')?selected.slice(6):selected.startsWith('axis-title:')?selected.slice(11):null;
 const seriesColumn=selected.startsWith('series:')?Number(selected.split(':')[1]):spec.yCols[0];
 const current=seriesStyle(spec,seriesColumn),seriesPatch=patch=>change({series:updateSeries(spec,seriesColumn,patch)});
 const textStyle=(key,patch)=>change({[key]:{...spec[key],...patch}});
 if(selected==='title')return h(TextProperties,{text:spec.titleText,onText:titleText=>change({titleText,...(!spec.titleText?{titleStyle:{...spec.titleStyle,x:spec.titleStyle.x??.5,y:spec.titleStyle.y??.06}}:{})}),style:{size:spec.titleSize,x:.5,y:.06,...spec.titleStyle},onChange:patch=>textStyle('titleStyle',patch),spec,disabled});
 if(axis){
  const settings=spec[axis+'Axis'],patch=value=>change({[axis+'Axis']:{...settings,...value}}),styleKey=axis+'TitleStyle';
  const setScale=scale=>{
   const next={scale};
   if(scale==='log10'){
    if(settings.min!==undefined&&settings.min<=0)next.min=undefined;
    if(settings.max!==undefined&&settings.max<=0)next.max=undefined;
    next.step=undefined;
   }else if(settings.scale==='log10'){
    next.step=undefined;
   }
   patch(next);
  };
  const positionFields=h('div',null,num('数字刻度水平偏移（% 字号）',settings.tickOffsetX??0,tickOffsetX=>patch({tickOffsetX}),disabled,-500,500,5),num('数字刻度垂直偏移（% 字号，向下为正）',settings.tickOffsetY??0,tickOffsetY=>patch({tickOffsetY}),disabled,-500,500,5),action('重置数字刻度位置',()=>patch({tickOffsetX:0,tickOffsetY:0}),disabled));
  const part=selected.startsWith('axis-title:')?'title':selected.startsWith('ticks:')?'digits':'axis';
  return h('div',null,h('div',{className:'ib-plot-axis-tabs',role:'tablist','aria-label':axis.toUpperCase()+' 坐标轴设置'},...[["axis","轴线与刻度"],["title","轴标题"],["digits","数字刻度"]].map(([id,label])=>h('button',{key:id,type:'button',role:'tab','aria-selected':part===id,onClick:()=>onSelect(id==='axis'?axis:id==='title'?'axis-title:'+axis:'ticks:'+axis)},label))),part==='title'?h('section',{'data-axis-section':'title'},h(TextProperties,{text:spec[axis+'Label'],onText:value=>change({[axis+'Label']:value}),style:{size:spec.titleSize,...spec[styleKey]},onChange:value=>textStyle(styleKey,value),spec,disabled})):part==='axis'?h('section',{'data-axis-section':'axis'},h('h5',null,'坐标与刻度'),select('坐标尺度',settings.scale,[['linear','线性'],['log10','对数（10）']],setScale,disabled),
   num('最小值（留空自动）',settings.min,min=>patch({min}),disabled,undefined,undefined,'any'),num('最大值（留空自动）',settings.max,max=>patch({max}),disabled,undefined,undefined,'any'),num('主刻度间隔（留空自动）',settings.step,step=>patch({step}),disabled,0,undefined,'any'),num('次刻度数',settings.minorTicks??3,minorTicks=>patch({minorTicks}),disabled,0,20),
   select('刻度方向',settings.ticks||'in',[['none','隐藏'],['in','向内'],['out','向外'],['both','双向']],ticks=>patch({ticks}),disabled),select('网格',settings.grid||'none',[['none','隐藏'],['major','主网格'],['both','主 / 次网格']],grid=>patch({grid}),disabled),check('显示坐标轴',settings.visible!==false,visible=>patch({visible}),disabled),check('反向坐标轴（由大到小）',!!settings.reverse,reverse=>patch({reverse}),disabled),
   input('轴线颜色',settings.color||'#000000',color=>patch({color}),disabled,{type:'color'}),num('轴线宽度（pt）',settings.lineWidth??3,lineWidth=>patch({lineWidth}),disabled,.5,8,.5),
   h('h5',null,'断轴设置（Axis Break）'),
   (()=>{const brk=(settings.breaks||[])[0];return h('div',null,
    num('断轴起点',brk?.from,from=>{if(from===undefined)return patch({breaks:[]});const to=brk?.to!==undefined&&brk.to>from?brk.to:from+1;patch({breaks:[{from,to,...(brk?.position!==undefined?{position:brk.position}:{})}]});},disabled,undefined,undefined,'any'),
    num('断轴终点',brk?.to,to=>{if(to===undefined)return patch({breaks:[]});const from=brk?.from!==undefined&&brk.from<to?brk.from:to-1;patch({breaks:[{from,to,...(brk?.position!==undefined?{position:brk.position}:{})}]});},disabled,undefined,undefined,'any'),
    brk?num('断轴位置（% 轴长）',brk.position??50,position=>patch({breaks:[{...brk,position}]}),disabled,5,95,1):null,
    brk?action('清除断轴',()=>patch({breaks:[]}),disabled):null);})()):h('section',{'data-axis-section':'digits'},h('h5',null,'刻度文字'),positionFields,select('刻度字体',settings.tickFont||spec.fontFamily,fonts.map(font=>[font,font]),tickFont=>patch({tickFont}),disabled),num('刻度字号',settings.tickSize??spec.fontSize,tickSize=>patch({tickSize}),disabled,6,100),input('刻度颜色',settings.tickColor||'#000000',tickColor=>patch({tickColor}),disabled,{type:'color'}),num('刻度文字旋转（°）',settings.tickRotation||0,tickRotation=>patch({tickRotation}),disabled,-180,180),select('数字格式',settings.format||'decimal',[['decimal','小数'],['scientific','科学计数'],['engineering','工程计数']],format=>patch({format}),disabled),num('小数位（-1 自动）',settings.decimals??-1,decimals=>patch({decimals}),disabled,-1,12)));
 }
 if(selected==='series'||selected.startsWith('series:')){const filled=['column','bar','box','histogram','stacked_column','area','violin'].includes(spec.kind),symbols=['scatter','line_symbol'].includes(spec.kind),errSupported=['line','line_symbol','scatter','column'].includes(spec.kind),currentErr=spec.yErrCols?.[String(seriesColumn)],errCandidates=(profile?.columns||[]).filter(c=>c.type==='number'&&c.count>0&&c.index!==spec.xCol&&!spec.yCols.includes(c.index));
  const setErrCol=val=>{
   const nextErr={...(spec.yErrCols||{})};
   if(val==='')delete nextErr[String(seriesColumn)];
   else nextErr[String(seriesColumn)]=Number(val);
   const patch={yErrCols:nextErr};
   if(val!==''){
    const yCol=profile?.columns?.[seriesColumn],eCol=profile?.columns?.[Number(val)];
    if(yCol?.type==='number'&&eCol?.type==='number'&&Number.isFinite(yCol.min)&&Number.isFinite(yCol.max)){
     const maxErr=Math.max(Number.isFinite(eCol.max)?Math.abs(eCol.max):0,Number.isFinite(eCol.min)?Math.abs(eCol.min):0);
     if(maxErr>0){
      const yAxis={...(spec.yAxis||{})};
      let expanded=false;
      if(Number.isFinite(yAxis.min)&&yCol.min-maxErr<yAxis.min){delete yAxis.min;delete yAxis.step;expanded=true;}
      if(Number.isFinite(yAxis.max)&&yCol.max+maxErr>yAxis.max){delete yAxis.max;delete yAxis.step;expanded=true;}
      if(expanded)patch.yAxis=yAxis;
     }
    }
   }
   change(patch);
  };
  return h('div',null,
  select('数据系列',String(seriesColumn),spec.yCols.map(col=>[String(col),profile?.columns[col]?.name||'系列 '+(col+1)]),col=>onSelect('series:'+col),disabled),
  spec.layout?.mode!=='panels'&&errSupported&&spec.yCols.length>1?select('绑定 Y 轴',current.yAxis||'left',[['left','左 Y 轴（主轴）'],['right','右 Y 轴（双 Y 轴）']],yAxis=>seriesPatch({yAxis}),disabled):null,
  spec.layout?.mode!=='panels'&&errSupported&&spec.series?.some(s=>s.yAxis==='right')?h('fieldset',{className:'ib-plot-panel-editor'},h('legend',null,'右 Y 轴设置'),
   input('右 Y 轴标题',spec.y2Label||'',y2Label=>change({y2Label}),disabled),
   select('右轴尺度',spec.yAxis2?.scale||'linear',[['linear','线性'],['log10','对数（10）']],scale=>{const cur=spec.yAxis2||{scale:'linear'};const next={...cur,scale};if(scale==='log10'){if(next.min!==undefined&&next.min<=0)delete next.min;if(next.max!==undefined&&next.max<=0)delete next.max;delete next.step;}else if(cur.scale==='log10'){delete next.step;}change({yAxis2:next});},disabled),
   num('右轴最小值（留空自动）',spec.yAxis2?.min,min=>change({yAxis2:{...(spec.yAxis2||{scale:'linear'}),min}}),disabled,undefined,undefined,'any'),
   num('右轴最大值（留空自动）',spec.yAxis2?.max,max=>change({yAxis2:{...(spec.yAxis2||{scale:'linear'}),max}}),disabled,undefined,undefined,'any'),
   check('右轴反向',!!spec.yAxis2?.reverse,reverse=>change({yAxis2:{...(spec.yAxis2||{scale:'linear'}),reverse}}),disabled),
   input('右轴颜色',spec.yAxis2?.color||'#000000',color=>change({yAxis2:{...(spec.yAxis2||{scale:'linear'}),color}}),disabled,{type:'color'})):null,
  errSupported&&(errCandidates.length||currentErr!==undefined)?select('误差棒列（±Y Error）',currentErr!==undefined?String(currentErr):'',[['','无误差棒'],...errCandidates.map(c=>[String(c.index),c.name])],setErrCol,disabled):null,
  errSupported&&currentErr!==undefined?h('div',null,
   input('误差棒颜色',current.errColor||seriesColor(spec,seriesColumn),errColor=>seriesPatch({errColor}),disabled,{type:'color'}),
   num('误差棒线宽（pt）',current.errLineWidth??Number(Math.max(1,(current.lineWidth??spec.lineWidth)*.75).toFixed(2)),errLineWidth=>seriesPatch({errLineWidth}),disabled,.5,8,.5),
   num('误差棒端帽宽度（pt，留空自动）',current.errCapWidth,errCapWidth=>seriesPatch({errCapWidth}),disabled,0,50,.5),
   select('误差棒方向',current.errDirection||'both',[['both','双向（±）'],['plus','仅向上（+，柱状图常用）'],['minus','仅向下（-）']],errDirection=>seriesPatch({errDirection}),disabled),
   spec.kind!=='column'?select('误差展示形式',current.errStyle||'bar',[['bar','经典误差棒'],['band','半透明误差阴影带']],errStyle=>seriesPatch({errStyle}),disabled):null,
   spec.kind!=='column'&&current.errStyle==='band'?num('阴影带不透明度',current.errBandOpacity??.25,errBandOpacity=>seriesPatch({errBandOpacity}),disabled,.05,1,.05):null):null,
  input('系列颜色',seriesColor(spec,seriesColumn),color=>seriesPatch({color,...(current.fillColor?{fillColor:color}:{}),...(current.borderColor?{borderColor:color}:{})}),disabled,{type:'color'}),
  filled||symbols?h('div',null,input(symbols?'符号填充颜色':'填充颜色',current.fillColor||seriesColor(spec,seriesColumn),fillColor=>seriesPatch({fillColor}),disabled,{type:'color'}),input(symbols?'符号边框颜色':'边框颜色',current.borderColor||seriesColor(spec,seriesColumn),borderColor=>seriesPatch({borderColor}),disabled,{type:'color'})):null,
  spec.kind!=='scatter'?num(filled?'边框宽度（pt）':'线宽（pt）',current.lineWidth??spec.lineWidth,lineWidth=>seriesPatch({lineWidth}),disabled,.5,8,.5):null,spec.kind!=='scatter'?select(filled?'边框线型':'线型',String(current.lineStyle??(!filled&&spec.lineStyle==='distinct'?spec.yCols.indexOf(seriesColumn)%2:0)),[['0','实线'],['1','虚线'],['2','点线'],['3','点划线'],['4','双点划线']],value=>seriesPatch({lineStyle:Number(value)}),disabled):null,
  symbols?h('div',null,num('符号大小',current.symbolSize??spec.symbolSize,symbolSize=>seriesPatch({symbolSize}),disabled,1,30),select('符号形状',String(current.symbolKind??spec.yCols.indexOf(seriesColumn)%5+1),[['1','方形'],['2','圆形'],['3','上三角'],['4','下三角'],['5','菱形']],value=>seriesPatch({symbolKind:Number(value)}),disabled),select('符号填充',current.symbolFill||'solid',[['solid','实心'],['open','空心']],symbolFill=>seriesPatch({symbolFill}),disabled)):null,
  ['column','bar','stacked_column'].includes(spec.kind)?num('柱间距（%）',current.barGap??20,barGap=>seriesPatch({barGap}),disabled,0,100):null,
  ['box','violin'].includes(spec.kind)?num(spec.kind==='violin'?'小提琴宽度（pt）':'箱体宽度（pt）',current.boxWidth??20,boxWidth=>seriesPatch({boxWidth}),disabled,1,100):null,
  spec.kind==='stacked_lines'?num('堆叠纵轴间距（留空自动）',spec.stackOffset,stackOffset=>change({stackOffset}),disabled,0,undefined,'any'):null,
  ['box','violin','column'].includes(spec.kind)?check('叠加原始数据散点',!!current.showPoints,showPoints=>seriesPatch({showPoints}),disabled):null,
  ['line','line_symbol','scatter'].includes(spec.kind)?(()=>{const fit=current.fit||{kind:'none',showEquation:true};const patchFit=v=>seriesPatch({fit:{...fit,...v}});return h('fieldset',{className:'ib-plot-panel-editor'},h('legend',null,'曲线拟合（Curve Fit）'),
   select('拟合模型',fit.kind||'none',[['none','无拟合'],['linear','线性拟合 (y = ax + b)'],['poly2','二次多项式'],['poly3','三次多项式'],['exp','指数拟合'],['gaussian','高斯峰拟合'],['sigmoid','Sigmoid 拟合']],kind=>patchFit({kind}),disabled),
   fit.kind&&fit.kind!=='none'?h('div',null,
    check('在图中显示方程与 R²',fit.showEquation!==false,showEquation=>patchFit({showEquation}),disabled),
    input('拟合线颜色',fit.color||seriesColor(spec,seriesColumn),color=>patchFit({color}),disabled,{type:'color'}),
    num('拟合线宽（pt）',fit.lineWidth??2,lineWidth=>patchFit({lineWidth}),disabled,.5,8,.5),
    select('拟合线型',String(fit.lineStyle??1),[['0','实线'],['1','虚线'],['2','点线'],['3','点划线']],v=>patchFit({lineStyle:Number(v)}),disabled)):null);})():null,
  spec.kind==='histogram'?num('分箱宽度（留空自动）',current.binWidth,binWidth=>seriesPatch({binWidth}),disabled,0,undefined,'any'):null,
  symbols?num('符号边框宽度（% 半径）',current.symbolEdgeWidth??15,symbolEdgeWidth=>seriesPatch({symbolEdgeWidth}),disabled,0,100):null,
  num(spec.kind==='box'?'箱体不透明度':'不透明度',current.opacity??1,opacity=>seriesPatch({opacity}),disabled,0,1,.05),check('显示此系列',current.visible!==false,visible=>seriesPatch({visible}),disabled));}
 if(selected==='legend'){
  const order=[...(spec.legendOrder||[]),...spec.yCols.filter(col=>!spec.legendOrder?.includes(col))];
  return h('div',null,h('h5',null,'图例名称'),...order.map(col=>h('div',{key:'legend-name-'+col},input(profile?.columns[col]?.name||'系列 '+(col+1),seriesStyle(spec,col).label??profile?.columns[col]?.name??'',label=>change({series:updateSeries(spec,col,{label})}),disabled))),check('显示图例',spec.showLegend,showLegend=>change({showLegend}),disabled),check('显示边框',spec.legendFrame,legendFrame=>change({legendFrame}),disabled),h(TextProperties,{style:spec.legendStyle,onChange:patch=>textStyle('legendStyle',patch),spec,disabled,position:false}),
   num('水平位置',spec.legendX,legendX=>change({legendX}),disabled,0,1,.01),num('垂直位置',spec.legendY,legendY=>change({legendY}),disabled,0,1,.01),h('h5',null,'图例顺序'),...order.map((col,index)=>h('div',{className:'ib-plot-legend-order',key:col},h('span',null,seriesStyle(spec,col).label||profile?.columns[col]?.name||String(col)),action('↑',()=>{const next=[...order];[next[index-1],next[index]]=[next[index],next[index-1]];change({legendOrder:next});},disabled||index===0),action('↓',()=>{const next=[...order];[next[index+1],next[index]]=[next[index],next[index+1]];change({legendOrder:next});},disabled||index===order.length-1))));
 }
 if(selected==='annotations'||selected.startsWith('note:')){
  const note=spec.annotations.find(row=>row.id===selected.slice(5));
  const patch=value=>change({annotations:spec.annotations.map(row=>row.id===note.id?{...row,...value}:row)});
  return h('div',null,h('div',{className:'ib-plot-annotation-add'},...['text','arrow','line','rectangle','bracket'].map(kind=>action({text:'＋文字',arrow:'＋箭头',line:'＋直线',rectangle:'＋矩形',bracket:'＋显著性支架'}[kind],()=>{const id='note'+crypto.randomUUID().replaceAll('-','').slice(0,10);change({annotations:[...spec.annotations,{id,kind,text:kind==='text'?'Text':kind==='bracket'?'***':'',x:.3,y:.2,x2:.6,y2:.35,...(kind==='bracket'?{drop:.03}:{}),style:{},lineWidth:kind==='bracket'?1.5:2,opacity:1}]});onSelect('note:'+id);},disabled))),
   ...spec.annotations.map(row=>h('button',{className:'ib-plot-object-button',key:row.id,onClick:()=>onSelect('note:'+row.id),'data-selected':row.id===note?.id},row.text||{arrow:'箭头',line:'直线',rectangle:'矩形',bracket:'显著性支架'}[row.kind])),
   note?h('div',null,note.kind==='text'?h(TextProperties,{text:note.text,onText:text=>patch({text}),style:note.style,onChange:value=>patch({style:{...note.style,...value}}),spec,disabled,position:false}):note.kind==='bracket'?h('div',null,input('显著性标签',note.text||'',text=>patch({text}),disabled),h('div',{className:'ib-plot-annotation-add'},...['*','**','***','ns'].map(sig=>action(sig,()=>patch({text:sig}),disabled))),input('颜色',note.style.color||'#000000',color=>patch({style:{...note.style,color}}),disabled,{type:'color'}),num('线宽',note.lineWidth,lineWidth=>patch({lineWidth}),disabled,.5,8,.5),num('支架腿高',note.drop??.03,drop=>patch({drop}),disabled,0,.3,.005)):h('div',null,input('颜色',note.style.color||'#000000',color=>patch({style:{...note.style,color}}),disabled,{type:'color'}),num('线宽',note.lineWidth,lineWidth=>patch({lineWidth}),disabled,.5,8,.5),note.kind==='rectangle'?h('div',null,input('填充色',note.fill||'#FFFFFF',fill=>patch({fill}),disabled,{type:'color'}),num('不透明度',note.opacity,opacity=>patch({opacity}),disabled,0,1,.05)):null),
    num('起点 X',note.x,x=>patch({x}),disabled,-1,2,.01),num('起点 Y',note.y,y=>patch({y}),disabled,-1,2,.01),note.kind!=='text'?h('div',null,num('终点 X',note.x2,x2=>patch({x2}),disabled,-1,2,.01),note.kind!=='bracket'?num('终点 Y',note.y2,y2=>patch({y2}),disabled,-1,2,.01):null):null,action('删除此标注',()=>{change({annotations:spec.annotations.filter(row=>row.id!==note.id)});onSelect('annotations');},disabled)):null,
   h('fieldset',{className:'ib-plot-panel-editor'},h('legend',null,'参考线与高亮区间'),
    h('div',{className:'ib-plot-annotation-add'},
     action('＋水平参考线',()=>{const id='ref'+crypto.randomUUID().replaceAll('-','').slice(0,8);change({referenceLines:[...(spec.referenceLines||[]),{id,axis:'y',value:0,color:'#666666',lineWidth:1.5,lineStyle:1}]});},disabled),
     action('＋垂直参考线',()=>{const id='ref'+crypto.randomUUID().replaceAll('-','').slice(0,8);change({referenceLines:[...(spec.referenceLines||[]),{id,axis:'x',value:0,color:'#666666',lineWidth:1.5,lineStyle:1}]});},disabled),
     action('＋X 高亮区间',()=>{const id='band'+crypto.randomUUID().replaceAll('-','').slice(0,8);change({referenceBands:[...(spec.referenceBands||[]),{id,axis:'x',from:0,to:1,color:'#3B82F6',opacity:.18}]});},disabled),
     action('＋Y 高亮区间',()=>{const id='band'+crypto.randomUUID().replaceAll('-','').slice(0,8);change({referenceBands:[...(spec.referenceBands||[]),{id,axis:'y',from:0,to:1,color:'#3B82F6',opacity:.18}]});},disabled)),
    ...(spec.referenceLines||[]).map(rl=>h('div',{key:rl.id,className:'ib-plot-panel-editor'},
     num((rl.axis==='y'?'水平 Y=':'垂直 X=')+'参考值',rl.value,value=>{if(value!==undefined)change({referenceLines:spec.referenceLines.map(r=>r.id===rl.id?{...r,value}:r)});},disabled,undefined,undefined,'any'),
     input('标签（可选）',rl.label||'',label=>change({referenceLines:spec.referenceLines.map(r=>r.id===rl.id?{...r,label}:r)}),disabled),
     input('颜色',rl.color||'#666666',color=>change({referenceLines:spec.referenceLines.map(r=>r.id===rl.id?{...r,color}:r)}),disabled,{type:'color'}),
     action('删除参考线',()=>change({referenceLines:spec.referenceLines.filter(r=>r.id!==rl.id)}),disabled))),
    ...(spec.referenceBands||[]).map(rb=>h('div',{key:rb.id,className:'ib-plot-panel-editor'},
     num((rb.axis==='x'?'X':'Y')+' 区间起点',rb.from,from=>{if(from!==undefined)change({referenceBands:spec.referenceBands.map(b=>b.id===rb.id?{...b,from,to:b.to>from?b.to:from+1}:b)});},disabled,undefined,undefined,'any'),
     num((rb.axis==='x'?'X':'Y')+' 区间终点',rb.to,to=>{if(to!==undefined)change({referenceBands:spec.referenceBands.map(b=>b.id===rb.id?{...b,to,from:b.from<to?b.from:to-1}:b)});},disabled,undefined,undefined,'any'),
     input('填充色',rb.color||'#3B82F6',color=>change({referenceBands:spec.referenceBands.map(b=>b.id===rb.id?{...b,color}:b)}),disabled,{type:'color'}),
     num('不透明度',rb.opacity??.18,opacity=>change({referenceBands:spec.referenceBands.map(b=>b.id===rb.id?{...b,opacity}:b)}),disabled,.05,.8,.05),
     action('删除高亮区',()=>change({referenceBands:spec.referenceBands.filter(b=>b.id!==rb.id)}),disabled)))));
 }
 if(selected==='layout'){
  const layout=spec.layout,patch=value=>change({layout:{...layout,...value}}),frames=layout.panels.length?layout.panels:(scene?.panelGeometry||[]);
  return h('div',null,select('页面排版',layout.mode,[['single','叠加在同一图层'],['panels','每个系列一个面板']],mode=>patch({mode}),disabled||spec.yCols.length<2||!['line','line_symbol','scatter','column'].includes(spec.kind)),num('网格列数',layout.columns,columns=>patch({columns,panels:[]}),disabled,1,4),num('面板间距（%）',layout.gap,gap=>patch({gap,panels:[]}),disabled,0,30),check('显示 (a)(b)(c) 标签',layout.labels,labels=>patch({labels}),disabled),
   h('p',{className:'ib-muted'},'更新预览后可在画布拖动、缩放各面板。位置吸附到 1% 网格。'),action('恢复网格对齐',()=>patch({panels:[]}),disabled),
   ...frames.map(panel=>h('fieldset',{className:'ib-plot-panel-editor',key:panel.index},h('legend',null,'面板 '+String.fromCharCode(97+panel.index)),...['left','top','width','height'].map(key=>num({left:'左侧（%）',top:'顶部（%）',width:'宽度（%）',height:'高度（%）'}[key],panel[key],value=>patch({panels:frames.map(row=>row.index===panel.index?{...row,[key]:value}:row)}),disabled,key==='width'||key==='height'?5:0,100)))));
 }
 return h('div',null,select('画布边距',spec.pageFit||'border',[['border','保留边距'],['tight','Tight（紧凑）']],pageFit=>change({pageFit}),disabled),check('无顶/右框线（L 型开放式坐标框）',!!spec.openFrame,openFrame=>change({openFrame}),disabled),num('图层宽度（cm）',spec.widthCm,widthCm=>change({widthCm}),disabled,4,30,.1),num('图层高度（cm）',spec.heightCm,heightCm=>change({heightCm}),disabled,4,30,.1),select('默认字体',spec.fontFamily,fonts.map(font=>[font,font]),fontFamily=>change({fontFamily}),disabled),num('刻度 / 图例字号',spec.fontSize,fontSize=>change({fontSize}),disabled,6,72),num('轴标题字号',spec.titleSize,titleSize=>change({titleSize}),disabled,8,80),input('背景颜色',spec.background,background=>change({background}),disabled,{type:'color'}),
  spec.layout?.mode!=='panels'&&['line','line_symbol','scatter','column'].includes(spec.kind)?(()=>{const ins=spec.inset||{enabled:false,left:55,top:12,width:36,height:34,showBox:true};const patchIns=v=>change({inset:{...ins,...v}});return h('fieldset',{className:'ib-plot-panel-editor'},h('legend',null,'画中画局部放大（Inset Zoom）'),
   check('启用局部放大图',!!ins.enabled,enabled=>patchIns({enabled}),disabled),
   ins.enabled?h('div',null,
    num('放大 X 起点',ins.xMin,xMin=>patchIns({xMin}),disabled,undefined,undefined,'any'),
    num('放大 X 终点',ins.xMax,xMax=>patchIns({xMax}),disabled,undefined,undefined,'any'),
    num('放大 Y 起点',ins.yMin,yMin=>patchIns({yMin}),disabled,undefined,undefined,'any'),
    num('放大 Y 终点',ins.yMax,yMax=>patchIns({yMax}),disabled,undefined,undefined,'any'),
    num('小图左侧（%）',ins.left??55,left=>patchIns({left}),disabled,5,90,1),
    num('小图顶部（%）',ins.top??12,top=>patchIns({top}),disabled,5,90,1),
    num('小图宽度（%）',ins.width??36,width=>patchIns({width}),disabled,10,70,1),
    num('小图高度（%）',ins.height??34,height=>patchIns({height}),disabled,10,70,1),
    check('主图显示虚线放大框',ins.showBox!==false,showBox=>patchIns({showBox}),disabled)):null);})():null,
  h('p',{className:'ib-muted'},'原始数据保持不变。修改在退出微调时自动保存并写入 Origin 工程。'));
}
