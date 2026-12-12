import {isDeepStrictEqual} from 'node:util';

// Always measure from the SVG's original coordinates, even across repeated drags.
export function legendPreview(base, spec) {
 if (!base?.spec || !base.svg?.path || !spec.showLegend || spec.layout.mode==='panels' || spec.kind==='bar') return null;
 const {legendX:x,legendY:y,...before}=base.spec;
 const {legendX,legendY,...after}=spec;
 // Reopened local drafts may have a different page fit. The runtime measures
 // the fitted axes again; page margins alone do not change the data geometry.
 if (legendX!==x || legendY!==y) {
  delete before.pageFit;
  delete after.pageFit;
 }
 const layer=base.scene?.layers?.find(item=>item.index===0);
 if (!layer || !(layer.width>0&&layer.height>0) || ![x,y,legendX,legendY,layer.width,layer.height].every(Number.isFinite) ||
     !isDeepStrictEqual(before,after)) return null;
 const legendOffset={dx:(legendX-x)*layer.width,dy:(legendY-y)*layer.height};
 return {svg:base.svg,scene:{...base.scene,legendOffset},canvas:base.canvas};
}

export function alignPreview(geometry, frame) {
 if (!geometry || !frame) return geometry;
 const {scene}=geometry;
 const old=scene.layers.find(layer=>layer.index===0);
 const sx=frame.width/old.width,sy=frame.height/old.height;
 const mapping={sx,sy,x:frame.left-old.left*sx,y:frame.top-old.top*sy};
 return {...geometry,scene:{...scene,layers:[frame],mapping}};
}
