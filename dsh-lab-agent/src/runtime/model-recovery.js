/** 工具参数不是合法 JSON 的两种上游报错：DeepSeek 原生流，以及 pi-ai 适配层
 *  `Tool call "<name>": <JSON.parse 报错>\n\nReceived arguments:\n<原文>`。 */
function isMalformedToolArguments(message){
 const text=String(message);
 return text.includes('tool input is invalid JSON')||(text.includes('Tool call "')&&text.includes('Received arguments:'));
}
/** Regenerate one malformed provider response. No guessing or executing broken JSON. */
export function installModelRecovery(ctx) {
 const attempts=new WeakMap();
 return ctx.on('agent/request-error',async(payload,next)=>{
  const {agent,turn,step,provider,failure,signal}=payload;
  if(!agent||signal?.aborted||!String(provider).startsWith('deepseek')||failure?.code!=='MALFORMED_RESPONSE'||!isMalformedToolArguments(failure.message))return next();
  const key=turn+':'+step;
  if(attempts.get(agent)===key)return next();
  attempts.set(agent,key);
  ctx.logger.warn('科研任务：模型返回的工具参数格式无效，重新请求一次；已完成的工具操作不会重放。');
  return {kind:'retry'};
 },{global:true,prepend:true});
}
