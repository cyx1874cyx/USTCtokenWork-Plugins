import assert from "node:assert/strict";
import test from "node:test";
import {legendPreview,alignPreview,legendDragOnly,legendScene} from "../lib/legend-preview.js";

const spec={kind:"column",showLegend:true,layout:{mode:"single"},legendX:.25,legendY:.5,series:[{column:1}]};
const base={spec,svg:{path:"figure.svg"},scene:{layers:[{index:0,left:.125,top:.25,width:.5,height:.25}]}};

test("legend drags track the original SVG and compensate for quick page fitting",()=>{
 const first=legendPreview(base,{...spec,legendX:.5,legendY:.25});
 assert.deepEqual(first.scene.legendOffset,{dx:.125,dy:-.0625});
 const frame={index:0,left:.25,top:.125,width:.25,height:.5};
 const aligned=alignPreview(first,frame);
 assert.deepEqual(aligned.scene.mapping,{sx:.5,sy:2,x:.1875,y:-.375});
 assert.deepEqual(aligned.scene.layers,[frame]);
 assert.deepEqual(legendPreview(base,{...spec,legendX:.75}).scene.legendOffset,{dx:.25,dy:0});
 assert.equal(base.scene.legendOffset,undefined);
});
test("never borrow geometry after other edits or from incompatible layouts",()=>{
 for(const patch of [{showLegend:false},{series:[]},{widthCm:9},{layout:{mode:"panels"}},{kind:"bar"}])
  assert.equal(legendPreview(base,{...spec,legendX:.75,...patch}),null);
 assert.equal(legendPreview({...base,svg:null},spec),null);
 assert.equal(legendPreview({...base,scene:{}},spec),null);
});

test("restored draft with different margins reuses geometry only on legend moves",()=>{
 const draft={...base,spec:{...spec,pageFit:"border"}};
 const restored={...spec,pageFit:"tight"};
 assert.equal(legendPreview(draft,restored),null);
 assert.ok(legendPreview(draft,{...restored,legendX:.45}));
 assert.equal(legendPreview(draft,{...restored,legendX:.45,xCol:3}),null);
});

test("unsynced local drags use the measured legend without stale SVG targets",()=>{
 assert.ok(legendDragOnly(true,spec));
 assert.equal(legendDragOnly(false,spec),false);
 assert.equal(legendDragOnly(true,{...spec,kind:"bar"}),false);
 assert.equal(legendDragOnly(true,{...spec,layout:{mode:"panels"}}),false);
 const result=legendScene({...base.scene.layers[0],legendWidth:.25,legendHeight:.125},spec);
 assert.deepEqual(result.scene.legendBox,{x:.125,y:.3125,width:.25,height:.125});
 assert.equal(result.svg,undefined);
});
