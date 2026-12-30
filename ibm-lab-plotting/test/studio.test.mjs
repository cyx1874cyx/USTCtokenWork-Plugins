import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { studio } from '../lib/studio/service.js';
import { suggest } from '../lib/studio/host.js';

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'studio-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const opts = {
    workspace: async () => dir,
    worker: {
      execute: async ({ op, spec }) => {
        if (spec?.title === 'fail') throw Error('render fail');
        return op === 'parse'
          ? {
              header: ['x', 'a', 'b'],
              columns: [
                [1, 2],
                [34567, 5],
                [6, 7],
              ],
            }
          : { base64: 'image' };
      },
    },
    ask: async () => {
      throw Error('offline');
    },
  };
  const id = randomUUID();
  const run = (request) => studio(opts)({ projectId: 'p', id, ...request });
  const first = await run({ op: 'upload', name: '实验.csv', text: 'x,a,b\n1,34567,6\n2,5,7' });
  return { run, first, opts, id };
}

test('AI 选列，手动精修后定向修改仅影响选中系列，重开和重试保持版本', async (t) => {
  const { run, opts } = await fixture(t);
  opts.ask = async ({ text }) => {
    assert.ok(!text.includes('34567'));
    return { x: 1, series: [{ y: 2 }, { y: 0, kind: 'scatter' }] };
  };
  const ai = { op: 'ai', instruction: '画散点', revision: 1, requestId: randomUUID() };
  const second = await run(ai);
  assert.equal(second.spec.x, 1);
  assert.deepEqual(
    second.spec.series.map((s) => s.id),
    ['s2', 's0'],
  );
  const third = await run({
    op: 'edit',
    revision: 2,
    requestId: randomUUID(),
    patch: { chart: { title: '手动' }, series: [{ id: 's0', width: 4 }] },
  });
  opts.ask = async () => ({ series: [{ id: 's2', color: '#dd1122' }] });
  const local = { ...ai, requestId: randomUUID(), revision: 3, target: 's2' };
  const fourth = await run(local);
  assert.equal(fourth.spec.title, '手动');
  assert.deepEqual(fourth.spec.series[1], third.spec.series[1]);
  assert.equal(fourth.spec.series[0].color, '#dd1122');
  assert.equal((await run(local)).replayed, true);
  assert.deepEqual(await run({ op: 'read' }), fourth);
  await assert.rejects(run({ ...local, requestId: randomUUID() }), /REVISION_CONFLICT/);
  await assert.rejects(run({ op: 'export', revision: 3, format: 'png' }), /REVISION_CONFLICT/);
});
test('非法模型输出、越权、模型离线和渲染失败均不污染项目', async (t) => {
  const { run, opts, first } = await fixture(t);
  const base = { revision: 1, requestId: randomUUID() };
  const ai = { ...base, op: 'ai', target: 's1', instruction: '改色' };
  await assert.rejects(run(ai), /offline/);
  for (const value of [
    { series: [{ id: 's2', width: 4 }] },
    { chart: { grid: true } },
    { series: [{ id: 's1', y: 2 }] },
    { code: 'x' },
  ]) {
    opts.ask = async () => value;
    await assert.rejects(run(ai), /AI/);
  }
  await assert.rejects(run({ ...base, op: 'edit', patch: { chart: { title: 'fail' } } }), /render fail/);
  await assert.rejects(run({ op: 'read', id: '../' }));
  await assert.rejects(run({ op: 'read', projectId: 'other' }));
  assert.deepEqual(await run({ op: 'read' }), first);
  await assert.rejects(suggest({ get: () => null }, {}), /默认模型/);
});
test('并发修改同一版本仅允许一次提交', async (t) => {
  const { run } = await fixture(t);
  const results = await Promise.allSettled(
    ['A', 'B'].map((title) =>
      run({ op: 'edit', revision: 1, requestId: randomUUID(), patch: { chart: { title } } }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.match(results.find((r) => r.status === 'rejected').reason.message, /REVISION_CONFLICT/);
  assert.equal((await run({ op: 'read' })).revision, 2);
});
