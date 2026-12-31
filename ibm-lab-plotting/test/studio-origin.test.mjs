import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { studio } from '../lib/studio/service.js';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'origin-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const calls = [],
    plots = [],
    recalculated = [];
  const capabilities = { native: ['line'], snapshot: [], unsupported: [] };
  const data = {
    header: ['Time', 'Y', 'Other'],
    columns: [
      [1, 1, 2],
      [2, 2, 4],
      [4, 3, 4],
    ],
  };
  const worker = {
    execute: async (input) => {
      if (input.op === 'parse') return data;
      if (input.op === 'originPlan')
        return {
          capabilities,
          layout: { mm: input.spec.mm, layers: [{ plots }] },
          analysis: {},
          base64: 'reference',
        };
      return { analysis: {}, base64: 'normal' };
    },
  };
  const origin = {
    execute: async (input) => {
      calls.push(input);
      return input.op === 'probe' ? { problem: '' } : { base64: 'file', integrity: { recalculated } };
    },
  };
  const run = studio({ workspace: async () => dir, worker, origin });
  const id = randomUUID();
  const call = (req) => run({ projectId: 'm7', id, ...req });
  await call({ op: 'upload', name: 'a.csv', text: 'Time,Y,Other\n1,2,4\n1,2,3\n2,4,4' });
  return { call, calls, capabilities, data, worker, plots, recalculated };
}
const build = { op: 'origin', revision: 1, includeSource: true, allowSnapshot: false };
test('OPJU 按需启动，预检只向适配器发送探测请求，导出从已保存版本读取全部列与重复行', async (t) => {
  const { call, calls, data } = await fixture(t);
  await call({ op: 'export', revision: 1, format: 'pdf' });
  assert.equal(calls.length, 0);
  const check = await call({ op: 'originCheck', revision: 1 });
  assert.deepEqual(check.native, ['line']);
  assert.deepEqual(calls, [{ op: 'probe' }]);
  const result = await call(build);
  assert.equal(result.format, 'opju');
  assert.equal(result.revision, 1);
  assert.deepEqual(calls[1].tables, [data.columns]);
  assert.deepEqual(calls[1].headers, [data.header]);
  assert.equal(calls[1].base64, 'reference');
});
test('无法绕过版本、数据授权、快照及能力检查，也不能传入脚本或自定义图形', async (t) => {
  const { call, calls, capabilities } = await fixture(t);
  for (const patch of [
    { includeSource: false },
    { allowSnapshot: undefined },
    { script: 'custom' },
    { layout: {} },
    { revision: 2 },
  ]) {
    await assert.rejects(call({ ...build, ...patch }));
  }
  capabilities.snapshot.push('fit');
  await assert.rejects(call(build), /快照/);
  capabilities.unsupported.push('band');
  await assert.rejects(call({ ...build, allowSnapshot: true }), /band/);
  assert.equal(calls.length, 0);
  capabilities.unsupported = [];
  await call({ ...build, allowSnapshot: true });
  assert.equal(calls[0].op, 'build');
});
test('重算结果变化时拒绝生成工程', async (t) => {
  const { call, calls, worker } = await fixture(t);
  worker.execute = async () => ({ analysis: { s1: { slope: 1 } }, base64: 'normal' });
  await call({ op: 'edit', revision: 1, requestId: randomUUID(), patch: { chart: { title: 'edited' } } });
  worker.execute = async () => ({ analysis: { s1: { slope: 2 } } });
  await assert.rejects(call({ ...build, revision: 2 }), /计算结果/);
  assert.equal(calls.length, 0);
});

test('原生公式无需接受快照，每条计算曲线均需返回对应且有效的验证结果', async (t) => {
  const { call, plots, recalculated } = await fixture(t);
  plots.push({ rule: { mode: 'quadratic' } }, { rule: { mode: 'mean' } });
  await assert.rejects(call(build), /重算验证/);
  recalculated.push({ method: 'mean', maxAbsError: 0 }, { method: 'linear', maxAbsError: 1e-14 });
  await assert.rejects(call(build), /重算验证/);
  recalculated[1].method = 'quadratic';
  recalculated[1].maxAbsError = Infinity;
  await assert.rejects(call(build), /重算验证/);
  recalculated[1].maxAbsError = 1e-14;
  const result = await call(build);
  assert.deepEqual(result.integrity.recalculated, recalculated);
});
