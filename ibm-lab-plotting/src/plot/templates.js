import {z} from 'zod';
import {JOURNAL_PRESETS} from './presets.js';
import {plotStylePatchSchema} from './workspace.js';

const exportSettingsSchema=z.object({
 dpi:z.union([z.literal(150),z.literal(300),z.literal(600)]),
 formats:z.array(z.enum(['png','svg','pdf','tiff','opju'])).min(1).max(5)
}).strict();

export const plotTemplateSchema=z.object({
 id:z.string().regex(/^[a-z0-9][a-z0-9-]{1,60}$/),
 name:z.string().min(1).max(80),
 source:z.enum(['group','journal']),
 description:z.string().min(1).max(240),
 specPatch:plotStylePatchSchema,
 exportSettings:exportSettingsSchema
}).strict();

const GROUP_TEMPLATE=plotTemplateSchema.parse({
 id:'ibm-standard',
 name:'课题组标准（9×8）',
 source:'group',
 description:'课题组规范：9×8 cm、Arial、轴标题 36 / 数字 32、轴线 3 pt、刻度向内、Tight 页面，多系列用深色区分线型。',
 specPatch:{
  widthCm:9,heightCm:8,fontFamily:'Arial',fontSize:32,titleSize:36,pageFit:'tight',
  palette:'classic',lineStyle:'distinct',lineWidth:3,
  xAxis:{ticks:'in',lineWidth:3,grid:'none',tickSize:32,tickFont:'Arial'},
  yAxis:{ticks:'in',lineWidth:3,grid:'none',tickSize:32,tickFont:'Arial'}
 },
 exportSettings:{dpi:600,formats:['png','pdf','opju']}
});

const journalTemplate=preset=>plotTemplateSchema.parse({
 id:preset.id,
 name:preset.name,
 source:'journal',
 description:preset.description,
 specPatch:{
  widthCm:preset.widthCm,heightCm:preset.heightCm,fontFamily:preset.fontFamily,
  fontSize:preset.fontSize,titleSize:preset.titleSize,
  pageFit:preset.marginMm>0?'border':'tight',
  xAxis:{tickSize:preset.fontSize,tickFont:preset.fontFamily},
  yAxis:{tickSize:preset.fontSize,tickFont:preset.fontFamily}
 },
 exportSettings:{dpi:preset.exportDpi,formats:[...preset.exportFormats]}
});

export const PLOT_TEMPLATES=Object.freeze([GROUP_TEMPLATE,...JOURNAL_PRESETS.map(journalTemplate)].map(row=>Object.freeze(row)));
export const DEFAULT_TEMPLATE_ID=GROUP_TEMPLATE.id;

export function plotTemplateById(id){
 return PLOT_TEMPLATES.find(row=>row.id===id)??null;
}

export function plotTemplateCatalog(){
 return PLOT_TEMPLATES.map(({id,name,source,description,specPatch,exportSettings})=>({id,name,source,description,specPatch,exportSettings}));
}
