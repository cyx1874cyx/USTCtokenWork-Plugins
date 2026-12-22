// Resolve an initial layout once. Manual edits and old projects keep their exact limits.
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const rounded=n=>Number(n.toPrecision(14));

function linearLimits(lo,hi,intervals){
 const raw=(hi-lo)/intervals;
 if(!(raw>0&&Number.isFinite(raw)))return {};
 const unit=10**Math.floor(Math.log10(raw));
 const step=rounded(([1,2,2.5,5,10].find(n=>n*unit>=raw*(1-1e-12))??10)*unit);
 if(!(step>0&&Number.isFinite(step)))return {};
 const min=Math.min(lo,rounded(Math.floor(lo/step)*step)),max=Math.max(hi,rounded(Math.ceil(hi/step)*step));
 if(!Number.isFinite(max-min))return {};
 const magnitude=Math.max(Math.abs(min),Math.abs(max));
 const scientific=step<1e-12||(magnitude>=100000||step<0.0001)&&magnitude/step<=1e10;
 const scaled=scientific?step/10**Math.floor(Math.log10(magnitude)):step;
 if(!Number.isFinite(scaled)||scaled<=0)return {};
 let decimals=0;
 while(decimals<12&&Number(scaled.toFixed(decimals))!==rounded(scaled))decimals++;
 return {min,max,step,format:scientific?'scientific':'decimal',decimals};
}

export function readableDraft(input,profile,reference={}){
 const spec={...input};
 if(!profile)return input;
 const compact=Math.min(spec.widthCm/9,spec.heightCm/8);
 const tick=clamp(Math.round(Math.min(spec.fontSize,14*compact,reference.tickSize??100)),8,20);
 spec.fontSize=tick;
 spec.titleSize=clamp(Math.round(Math.min(spec.titleSize,tick*1.3)),tick,26);
 spec.lineWidth=Math.min(spec.lineWidth,Math.max(1,tick/8));
 if(profile.rows>250)spec.symbolSize=Math.min(spec.symbolSize,Math.max(1.5,tick/6));
 for(const key of ['xAxis','yAxis']){
  const x=key==='xAxis',axis=spec[key]={...input[key]};
  axis.tickSize=Math.min(axis.tickSize??tick,tick);
  axis.lineWidth=Math.min(axis.lineWidth??2,Math.max(1,tick/8));
  if(spec.kind==='histogram'||spec.kind==='heatmap'||(x&&['box','violin'].includes(spec.kind))||(!x&&['bar','stacked_lines','stacked_column'].includes(spec.kind)))continue;
  const colIndices=x&&spec.kind!=='bar'?[spec.xCol]:spec.yCols;
  const cols=colIndices.map(i=>profile.columns[i]);
  if(!cols.length||cols.some(c=>c?.type!=='number'||!Number.isFinite(c.min)||!Number.isFinite(c.max)))continue;
  let lo=Math.min(...cols.map(c=>c.min)),hi=Math.max(...cols.map(c=>c.max));
  if(!x&&spec.yErrCols&&typeof spec.yErrCols==='object'){
   for(const yIdx of colIndices){
    const errIdx=spec.yErrCols[String(yIdx)];
    const yCol=profile.columns[yIdx],errCol=Number.isInteger(errIdx)?profile.columns[errIdx]:null;
    if(!yCol||!errCol||errCol.type!=='number')continue;
    const maxErr=Math.max(Number.isFinite(errCol.max)?Math.abs(errCol.max):0,Number.isFinite(errCol.min)?Math.abs(errCol.min):0);
    if(maxErr>0){lo=Math.min(lo,yCol.min-maxErr);hi=Math.max(hi,yCol.max+maxErr);}
   }
  }
  const frequency=x&&['line','line_symbol','scatter'].includes(spec.kind)&&/freq|频率|hz\b/i.test(cols[0].name);
  const scale=reference[x?'xScale':'yScale'];
  const log=axis.scale==='log10'||(scale==='log10'&&hi/lo>=10)||(!scale&&frequency&&hi/lo>=1000);
  if(log&&lo>0&&hi>lo&&!['column','bar'].includes(spec.kind)){
   const first=Math.floor(Math.log10(lo)),last=Math.ceil(Math.log10(hi));
   const min=10**first,max=10**last;
   if(min>0&&Number.isFinite(max)&&max>min){
    Object.assign(axis,{scale:'log10',min:Math.min(lo,min),max:Math.max(hi,max),step:Math.max(1,Math.ceil((last-first)/(x?Math.max(2,Math.floor(spec.widthCm/1.7)):5))),format:'scientific',decimals:0});
    continue;
   }
  }
  if(axis.scale!=='linear')continue;
  const baseline=(x&&spec.kind==='bar')||(!x&&spec.kind==='column');
  const intervals=x?clamp(Math.floor(spec.widthCm/1.8),2,6):clamp(Math.round(spec.heightCm/1.4),3,6);
  const from=baseline?Math.min(0,lo):lo,to=baseline?Math.max(0,hi):hi;
  Object.assign(axis,linearLimits(from===to?axis.min:from,from===to?axis.max:to,intervals));
 }
 return spec;
}

// Only trust a closed frame with four long, continuous sides. Text and page borders are excluded.
export function frameRatio({width,height,data}){
 const rows=new Uint32Array(height),cols=new Uint32Array(width),runs=new Uint32Array(width);
 let run=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=4*(y*width+x);
  if(!x)run=0;
  if(data[i]+data[i+1]+data[i+2]<525){
   rows[y]=Math.max(rows[y],++run);cols[x]=Math.max(cols[x],++runs[x]);
  }else{run=0;runs[x]=0;}
 }
 function edges(counts,span){
  const lines=[];
  for(let i=2;i<counts.length-2;i++){
   if(counts[i]<span*.4)continue;
   if(!lines.length||i-lines.at(-1)>4)lines.push(i);
   else if(counts[i]>counts[lines.at(-1)])lines[lines.length-1]=i;
  }
  return lines;
 }
 const xs=edges(cols,height),ys=edges(rows,width);
 if(xs.length!==2||ys.length!==2)return;
 const [l,r]=xs,[t,b]=ys;
 if(r-l<width*.4||b-t<height*.4)return;
 const dark=(x,y)=>{const i=4*(y*width+x);return data[i]+data[i+1]+data[i+2]<525;};
 for(const y of ys){
  let n=0;for(let x=l;x<=r;x++)if(dark(x,y))n++;
  if(n<(r-l)*.9)return;
 }
 for(const x of xs){
  let n=0;for(let y=t;y<=b;y++)if(dark(x,y))n++;
  if(n<(b-t)*.9)return;
 }
 return (r-l)/(b-t);
}

export function repairDraft(spec,report){
 if(!report)return spec;
 let next=spec;
 if(report.status==='detected'){
  next={...spec};
  for(const key of ['xAxis','yAxis']){
   const axis=next[key]={...spec[key]};
   axis.tickSize=Math.max(6,Math.floor((axis.tickSize??spec.fontSize)*.8));
   if(axis.step&&Number.isFinite(axis.step*2)&&(axis.max-axis.min)/axis.step>=4){
    if(axis.scale!=='log10'||Math.log10(axis.max)-Math.log10(axis.min)>=4*axis.step)axis.step*=2;
   }
  }
 }
 if(report.legendSuggestion)next={...next,...report.legendSuggestion};
 return next;
}
