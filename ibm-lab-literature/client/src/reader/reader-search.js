// 查找结果只对发起时的材料有效：PDF 实例或阅读模式变化后，旧结果与旧错误都必须丢弃。
export async function searchPdf({pdf,from=1,query,isCurrent=()=>true}){
 const needle=String(query??'').trim().toLowerCase();if(!pdf||!needle)return null;
 try{
  for(let i=0;i<pdf.numPages;i++){
   const page=(from+i-1)%pdf.numPages+1,content=await(await pdf.getPage(page)).getTextContent();
   if(!isCurrent())return null;
   if(content.items.map(item=>item.str??'').join(' ').toLowerCase().includes(needle))return page;
  }
  return 0;
 }catch(error){if(isCurrent())throw error;return null;}
}

// 返回与应用之间还隔着任务队列：跳页或提示前必须再校验一次，异常处理也一样。
export async function runPdfSearch({pdf,from=1,query,isCurrent=()=>true,onFound,onMissing}){
 try{
  const found=await searchPdf({pdf,from,query,isCurrent});
  if(found===null||!isCurrent())return;
  found?onFound?.(found):onMissing?.();
 }catch(error){if(isCurrent())throw error;}
}
