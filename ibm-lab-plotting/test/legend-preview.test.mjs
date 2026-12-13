import assert from "node:assert/strict";
import test from "node:test";
import {installHostStubs} from "./helpers/host-stubs.mjs";
installHostStubs();
const {originHitGeometry,seriesAtPixel,seriesCandidates}=await import("../client/src/plot-native-scene.js");

const spec={kind:"column",showLegend:true,layout:{mode:"single"},legendX:.25,legendY:.5,series:[{column:1}],yCols:[1,2]};
const frame={index:0,left:.125,top:.25,width:.5,height:.25};
const targets=(patch={},layer=frame)=>originHitGeometry({layers:[layer]},{...spec,...patch});
const legend=(...args)=>targets(...args).find(t=>t.key==="legend");

test("legend drags track current page fit without reading an SVG",()=>{
 const first=legend({legendX:.5,legendY:.25});
 assert.equal(first.x+first.width/2,.375);
 const moved=legend({legendX:.75},{...frame,left:.25,width:.25});
 assert.equal(moved.x+moved.width/2,.4375);
 assert.equal(legend().x+legend().width/2,.25);
});
test("hidden legends and invalid layers have no stale hit targets",()=>{
 assert.equal(legend({showLegend:false}),undefined);
 assert.equal(legend({}, {...frame,width:0}),undefined);
 assert.deepEqual(originHitGeometry(null,spec),[]);
});
test("restored drafts can use archived layer frames and native measurements override estimates",()=>{
 const measured={...frame,boxes:{legend:{x:.5,y:.5,width:.25,height:.125}}};
 const hit=legend({pageFit:"tight"},measured);
 assert.equal(hit.width,.125);
 assert.equal(hit.x,.3125);
 assert.equal(legend({pageFit:"border"}).width,.2);
});
test("native labels and annotations remain draggable across layers",()=>{
 const notes=[{id:"a",kind:"text",text:"A",x:.4,y:.5}];
 const hits=targets({kind:"bar",xLabel:"x",yLabel:"y",titleText:"t",annotations:notes});
 for(const key of ["title","note:a","legend","axis-title:x","axis-title:y"])assert.ok(hits.some(t=>t.key===key&&t.kind));
 assert.equal(legend({layout:{mode:"panels"}},{...frame,index:1}).layer,1);
});
test("ink refinement only moves the visible axis-title box, not its drag anchor",()=>{
 const boxes={"axis-title:x":{x:.5,y:.5,width:.2,height:.1}};
 const anchored=targets({xLabel:"x"}, {...frame,boxes}).find(t=>t.key==="axis-title:x");
 const refined=targets({xLabel:"x"}, {...frame,boxes,ink:{"axis-title:x":{x:.6,y:.5}}}).find(t=>t.key==="axis-title:x");
 assert.equal(anchored.x+anchored.width/2,.375);
 assert.equal(refined.x+refined.width/2,.425);
 assert.equal(refined.width,.1);
});
test("series picking uses visible pixels and panel identity",()=>{
 assert.equal(seriesAtPixel([0,0,255,255],spec,0),2);
 assert.equal(seriesAtPixel([0,0,255,255],{...spec,layout:{mode:"panels"}},0),undefined);
 assert.equal(seriesAtPixel([0,0,0,255],{...spec,series:[{column:1,visible:false}]},0),undefined);
});

test("every warm and blue Origin color resolves to its own column",()=>{
 const colors={warm:[0,0x800020,0xff0000,0xffa500,0x800080,0x0000ff],blue:[0,0x4169e1,0x0000ff,0x008b8b,0x808000,0x800080]};
 for(const [palette,values] of Object.entries(colors))values.forEach((rgb,index)=>{
  const rgba=[rgb>>16,(rgb>>8)&255,rgb&255,255];
  assert.equal(seriesAtPixel(rgba,{...spec,palette,yCols:[1,2,3,4,5,6]},0),index+1);
 });
});

test("same-color series require explicit column selection",()=>{
 const chart={...spec,kind:"line",yCols:[1,2,3,4,5,6,7]};
 const black=[0,0,0,255];
 assert.deepEqual(seriesCandidates(black,chart,0),[1,7]);
 assert.equal(seriesAtPixel(black,chart,0),undefined);
 assert.deepEqual(seriesCandidates(black,{...spec,series:[{column:2,color:"#000000"}]},0),[1,2]);
 assert.equal(seriesAtPixel(black,{...chart,layout:{mode:"panels"}},6),7);
});
test("series picking accounts for compositing and ignores invisible lines",()=>{
 const chart={...spec,kind:"line",series:[{column:1,opacity:.5}]};
 assert.equal(seriesAtPixel([128,128,128,255],chart,0),1);
 assert.equal(seriesAtPixel([128,64,0,255],{...chart,background:"#ff8000"},0),1);
 assert.equal(seriesAtPixel([255,255,255,255],chart,0),undefined);
 assert.equal(seriesAtPixel([0,0,0,255],{...chart,series:[{column:1,opacity:0}]},0),undefined);
});

test("refresh retains only the matching quick image while invalidating in-flight work",async()=>{
 const {plotWorkspaceMethods}=await import("../lib/plot-workspace.js");
 const state={token:"old",pending:{},current:{specHash:"edited"}};
 const service={...plotWorkspaceMethods,plotPreviews:new Map([["plot",state]])};
 service.plotInvalidatePreview("plot","edited");
 assert.notEqual(state.token,"old");
 assert.equal(state.pending,null);
 assert.equal(state.current.specHash,"edited");
 service.plotInvalidatePreview("plot","other");
 assert.equal(state.current,null);
});
