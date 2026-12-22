import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {OfficePreviewRenderer} from 'dsh-lab-agent/office-preview';
import {labAgentRoot,resolveDshHome} from 'dsh-lab-agent/paths';
import {inspectOfficePackage} from 'dsh-lab-agent/office-package';
import {atomicWrite} from './shared.js';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const validPdf=bytes=>bytes.length>=8&&bytes.subarray(0,5).toString('ascii')==='%PDF-';

// officeToPdf is an optional host capability: when the host lacks it, preview
// generation falls back to the bundled/local LibreOffice renderer instead of
// failing archive flows. A service provided outside this plugin's realm is only
// visible from the root context, hence the fallback lookup.
export function resolveOfficePdf(service){
 let local,root;
 try{local=service.ctx?.get?.('officeToPdf');}catch{}
 try{const rootCtx=service.ctx?.root;root=rootCtx&&rootCtx!==service.ctx?rootCtx.get?.('officeToPdf'):undefined;}catch{}
 const converter=local??root;
 return {converter,available:typeof converter?.convert==='function',source:local?'service.ctx':root?'root':undefined};
}

function unavailable(source,detail){
 const parts=[];
 if(source)parts.push(`已从 ${source} 查找`);
 if(detail)parts.push(detail);
 const reason=parts.length?`（${parts.join('；')}）`:'';
 const error=Error(`PDF 预览服务（officeToPdf）在当前宿主不可用${reason}：Word/PPT 已保存，预览可稍后重试，无需重新生成；可运行 lab_runtime_env 查看「PDF 预览」状态。`);
 error.code='office-pdf-unavailable';
 return error;
}

function localOfficeRenderer(service){
 if(service?.officePdfRenderer)return service.officePdfRenderer;
 const renderer=new OfficePreviewRenderer({
  cacheDir:service?.config?.previewDir??join(labAgentRoot(resolveDshHome()),'previews'),
  sofficePath:service?.config?.sofficePath,
  timeoutMs:service?.config?.timeoutMs
 });
 if(service)service.officePdfRenderer=renderer;
 return renderer;
}

// The archived PDF is tied to the exact Office bytes. Reopening it never invokes
// the converter; old artifacts and changed sources regenerate once, on demand.
export async function officePdf(service,tableName,id){
 service.officePdfJobs??=new Map();const key=tableName+':'+id;
 if(service.officePdfJobs.has(key))return service.officePdfJobs.get(key);
 const job=generate(service,tableName,id).finally(()=>service.officePdfJobs.delete(key));
 service.officePdfJobs.set(key,job);return job;
}

async function generate(service,tableName,id){
 const table=service.table(tableName),row=table.get(id);
 if(!row)throw Error('精读或 PPT 记录不存在');
 const kind=tableName==='reports'?'docx':'pptx',sourcePath=row[kind==='docx'?'docxPath':'pptxPath'];
 if(!sourcePath)throw Error('尚未生成 Word 或 PPT 文件');
 const source=await readFile(sourcePath),sourceSha256=hash(source);
 if(row.previewSourceSha256===sourceSha256&&row.previewPdfPath&&row.previewPdfSha256){
  try{const buffer=await readFile(row.previewPdfPath);if(validPdf(buffer)&&hash(buffer)===row.previewPdfSha256)return {buffer,path:row.previewPdfPath,sha256:row.previewPdfSha256,sourceSha256};}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 await inspectOfficePackage(source,kind);
 const {converter,available,source:lookup}=resolveOfficePdf(service);
 let buffer;
 if(available){
  const result=await converter.convert({extension:kind,priority:'foreground',source:{
   key:JSON.stringify(['ibm-archive',row.projectId,sourcePath]),version:sourceSha256,bytes:source.length,
   read:async(_signal,maxBytes)=>{if(source.length>maxBytes)throw Error('Word/PPT 文件超过转换容量');return {bytes:source,version:sourceSha256};}
  }},AbortSignal.timeout(120000));
  buffer=Buffer.from(result.pdf);
 }else{
  try{
   const rendered=await localOfficeRenderer(service).render({buffer:source,kind,sha256:sourceSha256});
   buffer=Buffer.from(rendered.buffer);
  }catch(error){
   service.ctx?.logger?.warn?.(`officeToPdf.convert unavailable for ${tableName}:${id} (lookup=${lookup??'none'}); local renderer failed: ${error.message}`);
   throw unavailable(lookup,error.message);
  }
 }
 if(!validPdf(buffer))throw Error('PDF 生成结果无效');
 // Never attach an outdated conversion after replacement/deletion of its source.
 const current=table.get(id);
 if(!current||current[kind==='docx'?'docxPath':'pptxPath']!==sourcePath||hash(await readFile(sourcePath))!==sourceSha256)throw Error('Word/PPT 已更新，请重试生成 PDF');
 const path=sourcePath.replace(/\.(docx|pptx)$/i,'.pdf');
 if(path===sourcePath)throw Error('Word/PPT 文件扩展名无效');
 await atomicWrite(path,buffer);const sha256=hash(buffer);
 await table.put(id,{...table.get(id),previewPdfPath:path,previewPdfSha256:sha256,previewSourceSha256:sourceSha256,previewError:undefined});
 return {buffer,path,sha256,sourceSha256};
}