import { RenderWorker } from './worker.js';
import { studio } from './service.js';

export async function suggest(ctx, { system, text }) {
  const choice = ctx.get('agentDefaultModel')?.currentSelection?.();
  const llm = ctx.get('llm');
  if (!choice?.provider || !choice.model || !llm) throw Error('请先设置默认模型，或使用手动编辑');
  const { BlockAssembler, createUserMessage } = await import('@deepseek-ai/dsh-llm');
  const signal = AbortSignal.timeout(60000);
  const call = await llm.prepareCall({ provider: choice.provider, model: choice.model }, signal);
  const messages = [createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text }] })];
  const response = new BlockAssembler();
  for await (const chunk of call.stream({ ...call.config, system, messages, signal })) {
    signal.throwIfAborted();
    response.push(chunk);
  }
  signal.throwIfAborted();
  if (response.finish?.kind !== 'stop') throw Error('模型未完成绘图，请重试或手动编辑');
  const out = response
    .blocks()
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  try {
    return JSON.parse(out.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw Error('无法解析模型回复，原图未变更');
  }
}

export function mount(ctx) {
  const worker = new RenderWorker(() => ctx.get('ibmRuntime')?.python());
  const origin = new RenderWorker(
    () => process.env.DSH_PLOT_ORIGIN_PYTHON || ctx.get('ibmRuntime')?.python(),
    180000,
    true,
  );
  ctx.effect(() => () => {
    worker.dispose();
    origin.dispose();
  }, 'plotStudio.dispose');
  const execute = studio({
    worker,
    origin,
    ask: (input) => suggest(ctx, input),
    workspace: async (projectId) => {
      const core = ctx.get('ibmCore');
      core.requireProject(projectId);
      return (await core.ensureProjectWorkspace(projectId)).path;
    },
  });
  ctx.provide('labPlotStudio', { execute });
}
