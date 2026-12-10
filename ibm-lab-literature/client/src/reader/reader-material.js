import React,{useEffect,useMemo,useRef,useState} from 'react';
import {h} from 'dsh-lab-agent/client-sdk';
import {readerRuntime,loadPdf,pdfTypes,pdfResources,makeRange} from './reader-tab.js';
import {PdfFlow} from './reader-pdf-flow.js';
const decode=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));

// Office belongs to DSH's renderer slot: conversion, caching, cancellation,
// pagination and text selection stay owned by the shipped document preview.
export function OfficeMaterial({material,request,sessionId,useTabInfo,renderFactorySlot,side='sidebar'}){
 const [result,setResult]=useState(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const controller=useMemo(()=>new AbortController(),[material.id,side]);
 const parent=useTabInfo();
 const info=useMemo(()=>({...parent,tab:{...parent.tab,id:parent.tab.id+':'+side+':'+material.id,signal:controller.signal}}),[parent,controller,side,material.id]);
 const hook=useMemo(()=>()=>info,[info]);
 useEffect(()=>()=>controller.abort(),[controller]);
 useEffect(()=>{let alive=true;setResult(null);setError('');void readerRuntime().call('tasks_reader_materials',{request:{...request,select:material.id}}).then(value=>{if(alive)setResult(value.material);}).catch(error=>{if(alive)setError(error.message);});return()=>{alive=false;};},[material.id,revision]);
 const content=useMemo(()=>({kind:'renderer',revision,loaded:()=>{},failed:()=>{},reload:()=>setRevision(n=>n+1)}),[revision]);
 if(error)return h('div',{className:'ib-reader-error',role:'alert'},error,h('button',{onClick:()=>setRevision(n=>n+1)},'重试'));
 if(!result)return h('div',{className:'ib-reader-loading',role:'status'},h('span',{className:'ib-reader-spinner'}),'正在加载'+material.label+'…');
 if(!sessionId||!renderFactorySlot)return h('div',{className:'ib-reader-error',role:'alert'},'DSH 文档预览尚未就绪，请重新打开文献。');
 const encode=segment=>encodeURIComponent(segment).replace(/%3A/gi,':');
 const address='dsh-resource://file/session/'+encode(sessionId)+'/'+result.path.replaceAll('\\','/').split('/').map(encode).join('/');
 return h('div',{className:'ib-office-material','data-office-material':material.format},renderFactorySlot('ibm.office.preview',{
  resourceAddress:address,content,wrap:false,scrollportRef:()=>{},addResource:()=>{},setResources:()=>{},useTabInfo:hook
 }));
}

export function PdfMaterial({material,request,onDocument,...props}){
 const [doc,setDoc]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let alive=true,opened,range,task;const runtime=readerRuntime(),identity={...request,kind:material.kind??request.kind,translationId:material.translationId,materialId:material.officeKind?material.id:undefined};
  setDoc(null);setError('');onDocument(props.side,null);props.onLoading(props.side,true);
  void(async()=>{
   await loadPdf();opened=await runtime.call('tasks_reader_open',{request:identity});if(!alive)return;
   if(opened.format!=='pdf')throw Error('该材料无法作为 PDF 预览');
   range=makeRange(identity,opened,runtime.call);range.onError=error=>{if(alive){setError(error.message);props.onLoading(props.side,false);void task?.destroy();}};
   task=pdfTypes().getDocument({range,rangeChunkSize:262144,disableAutoFetch:true,disableStream:true,...pdfResources((method,args)=>runtime.call(method,{request:args}))});
   const pdf=await task.promise;if(alive){setDoc(pdf);onDocument(props.side,pdf);}else await pdf.destroy();
  })().catch(error=>{if(alive){setError(error.message);props.onLoading(props.side,false);}}).finally(()=>{if(!alive&&opened?.lease)void runtime.call('tasks_reader_close',{request:{...identity,lease:opened.lease}}).catch(()=>{});});
  return()=>{alive=false;range?.abort();void task?.destroy();if(opened?.lease)void runtime.call('tasks_reader_close',{request:{...identity,lease:opened.lease}}).catch(()=>{});};
 },[material.id,attempt]);
 return error?h('div',{className:'ib-reader-error',role:'alert'},error,h('button',{onClick:()=>setAttempt(n=>n+1)},'重试')):h(PdfFlow,{...props,doc});
}

export function ZipMaterial({material,request,onDocument,...props}){
 const [entries,setEntries]=useState([]),[entry,setEntry]=useState(null),[doc,setDoc]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const docs=useRef(new Set()),currentDoc=useRef(null),mounted=useRef(true),requestSeq=useRef(0);
 const drop=pdf=>{if(!pdf)return;docs.current.delete(pdf);if(currentDoc.current===pdf)currentDoc.current=null;void pdf.destroy().catch(()=>{});};
 const show=pdf=>{drop(currentDoc.current);currentDoc.current=pdf;docs.current.add(pdf);setDoc(pdf);};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>()=>{for(const pdf of docs.current)void pdf.destroy().catch(()=>{});docs.current.clear();currentDoc.current=null;},[]);
 useEffect(()=>{
  let alive=true,opened,task;const runtime=readerRuntime(),identity={...request,kind:material.kind??request.kind},token=++requestSeq.current;
  const current=()=>alive&&mounted.current&&token===requestSeq.current;
  setEntries([]);setEntry(null);setDoc(null);setError('');onDocument(props.side,null,'');props.onLoading(props.side,true);
  void(async()=>{
   await loadPdf();opened=await runtime.call('tasks_reader_open',{request:identity});if(!current())return;
   if(opened.format!=='zip')throw Error('该材料不是 SI 压缩包');
   const list=(opened.entries??[]).filter(row=>row.pdf);if(!list.length)throw Error('SI 压缩包中没有可预览的 PDF 文件');setEntries(list);
   const file=await runtime.call('tasks_reader_zip_pdf',{request:{...identity,index:list[0].index}});if(!current())return;
   task=pdfTypes().getDocument({data:decode(file.base64),...pdfResources((method,args)=>runtime.call(method,{request:args}))});
   const pdf=await task.promise;if(!current()){void pdf.destroy().catch(()=>{});return;}
   show(pdf);setEntry(list[0].index);onDocument(props.side,pdf,'si-zip:'+list[0].index);
  })().catch(reason=>{if(current())setError(reason.message??String(reason));}).finally(()=>{if(current())props.onLoading(props.side,false);});
  return()=>{alive=false;if(task)void task.destroy().catch(()=>{});if(opened?.lease)void runtime.call('tasks_reader_close',{request:{...identity,lease:opened.lease}}).catch(()=>{});};
 },[material.id,attempt]);
 const choose=async index=>{
  const token=++requestSeq.current,runtime=readerRuntime();props.onLoading(props.side,true);setError('');
  const current=()=>mounted.current&&token===requestSeq.current;
  try{const identity={...request,kind:material.kind??request.kind};const file=await runtime.call('tasks_reader_zip_pdf',{request:{...identity,index}});if(!current())return;const pdf=await pdfTypes().getDocument({data:decode(file.base64),...pdfResources((method,args)=>runtime.call(method,{request:args}))}).promise;if(!current()){void pdf.destroy().catch(()=>{});return;}show(pdf);setEntry(index);onDocument(props.side,pdf,'si-zip:'+index);}catch(reason){if(current())setError(reason.message??String(reason));}finally{if(current())props.onLoading(props.side,false);}
 };
 return h('div',{className:'ib-pane-zip'},
  entries.length>1?h('div',{className:'ib-pane-zip-bar'},h('select',{className:'ib-pane-zip-select','aria-label':'SI 文件',value:entry??'',onChange:event=>void choose(Number(event.target.value))},entries.map(row=>h('option',{key:row.index,value:row.index},row.name)))):null,
  error?h('div',{className:'ib-reader-error',role:'alert'},error,h('button',{onClick:()=>setAttempt(n=>n+1)},'重试')):h(PdfFlow,{...props,doc}));
}
