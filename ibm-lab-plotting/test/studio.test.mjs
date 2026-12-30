import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { studio } from '../lib/studio/service.js';
import { suggest } from '../lib/studio/host.js';

const cmd = (op, revision, extra = {}) => ({ op, revision, requestId: randomUUID(), ...extra });
const confirm = (p) => cmd('confirm', p.revision, { proposalId: p.proposalId });
const edit = (revision, title) => cmd('edit', revision, { patch: { chart: { title } } });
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
  const start = () => studio({ ...opts, ask: (input) => opts.ask(input) });
  let execute = start();
  const run = (request) => execute({ projectId: 'p', id, ...request });
  const first = await run({ op: 'upload', name: '实验.csv', text: 'x,a,b\n1,34567,6\n2,5,7' });
  return {
    run,
    first,
    opts,
    id,
    restart: () => {
      execute = start();
    },
  };
}

test('AI 选列，手动精修后定向修改仅影响选中系列，重开和重试保持版本', async (t) => {
  const { run, opts } = await fixture(t);
  opts.ask = async ({ text }) => {
    assert.ok(!text.includes('34567'));
    return { x: 1, series: [{ y: 2 }, { y: 0, kind: 'scatter' }] };
  };
  const ai = { op: 'propose', instruction: '画散点', revision: 1, requestId: randomUUID() };
  const proposal = await run(ai);
  assert.equal((await run({ op: 'read' })).revision, 1);
  const second = await run(confirm(proposal));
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
  const accept = confirm(await run(local));
  const fourth = await run(accept);
  assert.equal(fourth.spec.title, '手动');
  assert.deepEqual(fourth.spec.series[1], third.spec.series[1]);
  assert.equal(fourth.spec.series[0].color, '#dd1122');
  assert.equal((await run(accept)).replayed, true);
  assert.deepEqual(await run({ op: 'read' }), fourth);
  await assert.rejects(run({ ...local, requestId: randomUUID() }), /REVISION_CONFLICT/);
  await assert.rejects(run({ op: 'export', revision: 3, format: 'png' }), /REVISION_CONFLICT/);
});
test('非法模型输出、越权、模型离线和渲染失败均不污染项目', async (t) => {
  const { run, opts, first } = await fixture(t);
  const base = { revision: 1, requestId: randomUUID() };
  const ai = { ...base, op: 'propose', target: 's1', instruction: '改色' };
  await assert.rejects(run({ ...ai, op: 'ai' }), /请求参数无效/);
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

test('多次撤销重做可跨进程，新编辑只清除重做路径，恢复可撤销', async (t) => {
  const { run, first, restart } = await fixture(t);
  await run(edit(1, '二'));
  await run(edit(2, '三'));
  const undo = cmd('undo', 3);
  assert.equal((await run(undo)).spec.title, '二');
  restart();
  assert.equal((await run(undo)).replayed, true);
  const base = await run(cmd('undo', 4));
  assert.deepEqual(base.spec, first.spec);
  assert.ok(base.canPlan && !base.canUndo && base.canRedo);
  await assert.rejects(run(cmd('undo', 5)), /没有可撤销/);
  assert.equal((await run(cmd('redo', 5))).spec.title, '二');
  restart();
  const again = await run(cmd('redo', 6));
  assert.equal(again.spec.title, '三');
  assert.equal(again.canRedo, false);
  await run(cmd('undo', 7));
  const branch = await run(edit(8, '分支'));
  assert.equal(branch.canRedo, false);
  await assert.rejects(run(cmd('redo', 9)), /没有可重做/);
  const old = await run({ op: 'inspect', revision: 9, source: 3 });
  assert.equal(old.spec.title, '三');
  await assert.rejects(run(cmd('restore', 9, { source: 3, previewHash: '0'.repeat(64) })), /失效/);
  const restored = await run(cmd('restore', 9, { source: 3, previewHash: old.previewHash }));
  assert.equal(restored.spec.title, '三');
  assert.equal((await run(cmd('undo', 10))).spec.title, '分支');
  assert.equal((await run(cmd('undo', 11))).spec.title, '二');
  const page = await run({ op: 'history', revision: 12 });
  assert.equal(page.entries.length, 12);
  assert.equal(page.entries[2].kind, 'restore');
  assert.equal(page.entries[2].source, 3);
});
test('预览去重、放弃、过期和跨图稿确认不会写入版本，确认无需再次请求模型', async (t) => {
  const { run, opts, restart } = await fixture(t);
  let calls = 0;
  opts.ask = async () => {
    calls++;
    return { chart: { title: 'AI' } };
  };
  const req = () => cmd('propose', 1, { instruction: '改标题', target: 'title' });
  const ai = req();
  const [p, q] = await Promise.all([run(ai), run(ai)]);
  assert.deepEqual(p, q);
  assert.equal(calls, 1);
  await assert.rejects(run({ ...ai, instruction: '另一条指令' }), /已使用/);
  const other = randomUUID();
  await run({ id: other, op: 'upload', name: '另一个.csv', text: 'x,y\n1,2\n2,3' });
  await assert.rejects(run({ ...confirm(p), id: other }), /失效/);
  await run({ op: 'discard', proposalId: p.proposalId, revision: 1 });
  await assert.rejects(run(confirm(p)), /失效/);
  const regenerated = await run(ai);
  assert.notEqual(regenerated.proposalId, p.proposalId);
  await assert.rejects(run(confirm(p)), /失效/);
  const expired = await run(req());
  restart();
  await assert.rejects(run(confirm(expired)), /失效/);
  const final = await run(req());
  const accept = confirm(final);
  assert.equal((await run(accept)).spec.title, 'AI');
  restart();
  assert.equal((await run(accept)).replayed, true);
  assert.equal(calls, 4);
  assert.equal((await run({ op: 'read' })).revision, 2);
});
test('生成中和待确认时的并发编辑均使 AI 提案失效', async (t) => {
  const { run, opts } = await fixture(t);
  const request = () => cmd('propose', 1, { target: 'title', instruction: '改标题' });
  opts.ask = async () => ({ chart: { title: 'AI' } });
  const proposal = await run(request());
  opts.ask = async () => {
    await run(edit(1, '人工优先'));
    return { chart: { title: '另一版' } };
  };
  await assert.rejects(run(request()), /REVISION_CONFLICT/);
  await assert.rejects(run(confirm(proposal)), /REVISION_CONFLICT/);
  await assert.rejects(run(cmd('undo', 1)), /REVISION_CONFLICT/);
  assert.equal((await run({ op: 'read' })).spec.title, '人工优先');
});
test('历史分页不重复，绑定当前版本，越界读取失败', async (t) => {
  const { run } = await fixture(t);
  for (let n = 1; n <= 21; n++) await run(edit(n, '第' + n + '次'));
  const page = await run({ op: 'history', revision: 22 });
  assert.ok(page.more);
  assert.equal(page.entries.length, 20);
  const tail = await run({ op: 'history', revision: 22, before: page.entries.at(-1).revision });
  assert.deepEqual(
    tail.entries.map((e) => e.revision),
    [2, 1],
  );
  assert.equal(tail.more, false);
  await assert.rejects(run({ op: 'inspect', revision: 22, source: 23 }));
  await assert.rejects(run({ op: 'history', revision: 21 }), /REVISION_CONFLICT/);
});

test('确认时渲染结果漂移会阻止写入，不重新调用模型', async (t) => {
  const { run, opts, first } = await fixture(t);
  opts.ask = async () => ({ chart: { title: '新标题' } });
  const p = await run(cmd('propose', 1, { target: 'title', instruction: '改标题' }));
  opts.ask = async () => {
    throw Error('不应调用模型');
  };
  const original = opts.worker.execute;
  opts.worker.execute = async () => ({ base64: 'changed image' });
  await assert.rejects(run(confirm(p)), /失效/);
  opts.worker.execute = original;
  assert.deepEqual(await run({ op: 'read' }), first);
});
