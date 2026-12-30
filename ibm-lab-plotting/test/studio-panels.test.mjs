import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sheet } from '../lib/studio/domain.js';
import { studio } from '../lib/studio/service.js';
import { grid, adjust, resize } from '../src/studio/layout.js';

const ref = () => ({ id: randomUUID(), revision: 1 });
test('组图坐标约束、移动与不同纸张尺寸，越界或非法来源拒绝', () => {
  for (let count = 2; count <= 6; count++) {
    const s = grid(Array.from({ length: count }, ref), 2, 180, Math.ceil(count / 2) * 70);
    sheet.parse(s);
    sheet.parse(resize(s, 150, 180));
    const moved = adjust(s, 0, { x: 1000, y: -200 });
    assert.equal(moved.panels[0].x, s.width - s.panels[0].w);
    assert.equal(moved.panels[0].y, 0);
    assert.deepEqual(moved.panels.slice(1), s.panels.slice(1));
    for (const patch of [
      { id: '../escape' },
      { revision: 0 },
      { w: 1 },
      { h: 500 },
      { x: -1 },
      { label: 'a\nb' },
    ]) {
      assert.equal(
        sheet.safeParse({ ...s, panels: [{ ...s.panels[0], ...patch }, ...s.panels.slice(1)] }).success,
        false,
      );
    }
  }
  assert.equal(sheet.safeParse(grid([ref()])).success, false);
});
test('引用源图快照，换源、撤销、历史重放、跨项目隔离及嵌套保护', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'sheet-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const worker = {
    execute: async (r) =>
      r.op === 'parse'
        ? {
            columns: [
              [0, 1],
              [1, 2],
            ],
            header: ['X', 'Y'],
          }
        : { analysis: {}, base64: JSON.stringify(r.spec) },
  };
  const execute = studio({ workspace: async () => root, worker });
  const id = randomUUID(),
    call = (req) => execute({ projectId: 'test', id, ...req });
  const inputs = [ref(), ref()];
  for (const r of inputs) await call({ id: r.id, op: 'upload', name: 'data.csv', text: 'x,y\n0,1\n1,2' });
  const spec = grid(inputs, 2, 180, 70);
  const initial = await call({ op: 'compose', spec, name: '组图' });
  assert.equal(
    (await execute({ projectId: 'test', op: 'list' })).figures.find((i) => i.id === id).kind,
    'sheet',
  );
  await call({
    op: 'edit',
    id: inputs[0].id,
    revision: 1,
    requestId: randomUUID(),
    patch: { chart: { title: 'New' } },
  });
  assert.deepEqual(await call({ op: 'read' }), initial);
  const update = {
    op: 'layout',
    revision: 1,
    requestId: randomUUID(),
    spec: adjust(spec, 0, { revision: 2 }),
  };
  const updated = await call(update);
  assert.match(updated.preview.base64, /New/);
  assert.equal((await call(update)).replayed, true);
  await assert.rejects(call({ ...update, requestId: randomUUID() }), /REVISION_CONFLICT/);
  const undone = await call({ op: 'undo', revision: 2, requestId: randomUUID() });
  assert.equal(undone.preview.base64, initial.preview.base64);
  await assert.rejects(
    call({ op: 'compose', name: 'nested', id: randomUUID(), spec: adjust(spec, 0, { id }) }),
    /嵌套/,
  );
  await assert.rejects(call({ op: 'compose', name: 'other', projectId: 'other', id: randomUUID(), spec }));
  await assert.rejects(
    call({ op: 'edit', revision: 3, requestId: randomUUID(), patch: { chart: { grid: true } } }),
  );
  assert.equal((await call({ op: 'read' })).revision, 3);
});
