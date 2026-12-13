import {validatePlotSelection} from '../src/plot/workspace.js';

const guidance={
 line:'折线图：优先分清相邻曲线与交叉点。实线为主，用少数清楚的虚线辅助区分，检查终点和峰值。',
 line_symbol:'点线图：点是实测值，线引导视线。密集时减小点径、使用空心点，避免点连成色带。',
 scatter:'散点图：保持离散，重点是点云密度和离群点。重叠时用较小点、空心轮廓或适度透明度，不添加趋势线。',
 column:'柱状图：相同系列统一填色，组间留白大于组内间隔，检查 Y 轴零基线与长类别名。',
 bar:'水平条形图：为左侧类别名预留空间，检查 X 轴零基线和正负条的方向。',
 box:'箱线图：让中位线、箱体、须和离群点清楚可见，填充色与边线明度分离，不添加显著性。',
 histogram:'直方图：用单一填色、相邻柱紧贴，保留分箱和尾部，频数轴从零开始。'
};
const colors=['#16639A','#BD4B19','#00796B','#824C94','#465563','#996515'];

export const planStyleGuide='初稿先按比较目的设计。单组用深蓝，多组可从 '+colors.join('、')+' 中选择，保持同一样品跨方案同色。仅在明确对照时强调特定组。用 style.series 按原始 column 指定 color；多条线配合 lineStyle 整数 0–4，散点配合 symbolKind 整数 1–10，柱形指定 fillColor。避免彩虹配色、满屏网格、粗重图例框和不必要的装饰。不隐藏任何系列，不修改分箱。';

export function figureBrief(spec,profile,templateId){
 const ids=[...new Set([spec.xCol,...spec.yCols])].filter(Number.isInteger);
 const columns=ids.map(index=>{
  const {name,type,min,max,unique,missing}=profile.columns[index];
  return {index,name,type,min,max,unique,missing};
 });
 const series=spec.yCols.map((column,i)=>{
  const color=colors[i%colors.length];
  const style={column,color};
  if(['line','line_symbol'].includes(spec.kind))style.lineStyle=(i%2+2*Math.floor(i/colors.length))%5;
  if(['line_symbol','scatter'].includes(spec.kind)){
   style.symbolKind=i%5+1;
   style.symbolFill=i%2?'open':'solid';
  }
  if(['column','bar','histogram','box'].includes(spec.kind)){
   style.fillColor=spec.kind==='box'?'#DCE7F0':color;
   style.borderColor=spec.kind==='box'?color:'#303D48';
  }
  return {...style,...spec.series.find(item=>item.column===column)};
 });
 return [
  '模板 '+(templateId||'沿用当前配置')+'，数据行数 '+profile.rows+'，系列数 '+spec.yCols.length,
  guidance[spec.kind],
  '已选列（column 使用原始编号）'+JSON.stringify(columns),
  '可选系列样式示例，仅在有助于辨识时采用。多于六组时结合形状、线型或有语义的同色明度序列，避免同色同形。'+JSON.stringify({series}),
  'series[].lineStyle 为整数 0–4，symbolKind 为整数 1–10，颜色为 #RRGGBB。刻度使用 xAxis/yAxis.step、decimals、tickSize，刻度方向 ticks="in"，网格 grid="none"。'
 ].join('\n');
}

export function designCandidate(current,patch,profile){
 const next={...current,...patch};
 // Preserve template details when the model only supplies a changed field.
 for(const key of ['xAxis','yAxis','titleStyle','xTitleStyle','yTitleStyle','legendStyle']){
  if(patch[key]&&typeof patch[key]==='object'&&!Array.isArray(patch[key]))next[key]={...current[key],...patch[key]};
 }
 if(Array.isArray(patch.series)){
  const rows=patch.series.map(item=>({...current.series.find(s=>s.column===item.column),...item}));
  next.series=[...rows,...current.series.filter(s=>!rows.some(item=>item.column===s.column))];
 }
 const candidate=validatePlotSelection(next,profile);
 for(const column of current.yCols){
  const before=current.series.find(s=>s.column===column),after=candidate.series.find(s=>s.column===column);
  if((before?.visible!==false)!==(after?.visible!==false)||after?.opacity===0&&before?.opacity!==0)
   throw Error('不得通过隐藏系列或完全透明来美化图稿');
  if(current.kind==='histogram'&&before?.binWidth!==after?.binWidth)throw Error('不得改变分箱宽度');
 }
 for(const key of ['xAxis','yAxis']){
  const axis=candidate[key],old=current[key];
  if(axis.scale!==old.scale)throw Error('不得更改线性或对数尺度');
  if(axis.min===old.min&&axis.max===old.max)continue;
  const x=key==='xAxis',bar=current.kind==='bar';
  if(current.kind==='histogram'&&!x){
   if(axis.min>0||axis.max!==old.max)throw Error('频数轴请保留零基线和原上界');
   continue;
  }
  if(current.kind==='histogram'||(x&&current.kind==='box')||(!x&&bar))
   throw Error('分箱或类别轴请保留原范围');
  const ids=x&&!bar?[current.xCol]:current.yCols;
  const values=ids.map(i=>profile.columns[i]).filter(c=>c?.type==='number').flatMap(c=>[c.min,c.max]).filter(Number.isFinite);
  if(!values.length)throw Error('类别轴请保留原范围');
  if(axis.scale==='linear'&&(bar||(!x&&current.kind==='column')))values.push(0);
  if(axis.min>Math.min(...values)||axis.max<Math.max(...values))throw Error('坐标范围必须覆盖全部数据和柱形零基线');
 }
 return candidate;
}
