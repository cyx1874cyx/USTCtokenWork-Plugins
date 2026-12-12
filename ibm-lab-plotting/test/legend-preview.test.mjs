import assert from "node:assert/strict";
import test from "node:test";
import {installHostStubs} from "./helpers/host-stubs.mjs";
installHostStubs();
const {originHitGeometry,seriesAtPixel}=await import("../client/src/plot-native-scene.js");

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
test("series picking uses visible pixels and panel identity",()=>{
 assert.equal(seriesAtPixel([0,0,255,255],spec,0),2);
 assert.equal(seriesAtPixel([0,0,255,255],{...spec,layout:{mode:"panels"}},0),undefined);
 assert.equal(seriesAtPixel([0,0,0,255],{...spec,series:[{column:1,visible:false}]},0),undefined);
});
