import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { RenderWorker } from '../lib/studio/worker.js';
import { studio } from '../lib/studio/service.js';
import { grid } from '../src/studio/layout.js';
const python = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
const root = await mkdtemp(join(tmpdir(), 'plot-origin-'));
const worker = new RenderWorker(() => python);
const origin = new RenderWorker(() => process.env.DSH_PLOT_ORIGIN_PYTHON || python, 180000, true);
const run = studio({ workspace: async () => root, worker, origin });
const call = (req) => run({ projectId: 'm7', ...req });
const sources = [];
async function exportDoc(doc, name, snapshot = false) {
  const current = { id: doc.id, revision: doc.revision };
  const plan = await call({ ...current, op: 'originCheck' });
  console.log(name, plan);
  assert.equal(plan.problem, '');
  assert.deepEqual(plan.unsupported, []);
  const file = await call({ ...current, op: 'origin', includeSource: true, allowSnapshot: snapshot });
  console.log(file.integrity, file.visual);
  if (process.argv[3]) {
    await mkdir(process.argv[3], { recursive: true });
    const ref = await call({ ...current, op: 'export', format: 'pdf' });
    for (const [suffix, data] of [
      ['.opju', file.base64],
      ['.pdf', file.pdf],
      ['-python.pdf', ref.base64],
    ])
      await writeFile(join(process.argv[3], name + suffix), Buffer.from(data, 'base64'));
  }
  assert.ok(file.integrity.linked);
  assert.equal(
    file.integrity.recalculated.length,
    { scatter: 1, sheet: 1, step: 1, dynamic: 2 }[name] ?? 0,
  );
  assert.equal(
    file.integrity.bindings.some((b) => b.snapshot),
    snapshot,
  );
  assert.equal(file.integrity.rows[0], ['step', 'dynamic', 'excluded'].includes(name) ? 4 : 6);
  assert.ok(file.visual.contourRmseMm !== null && file.visual.contourRmseMm < 0.3);
  assert.equal(file.visual.unmeasuredColors, 0);
}
try {
  for (const kind of ['line', 'scatter']) {
    const id = randomUUID();
    await call({
      op: 'upload',
      id,
      text: 'Time,强度,Control\n0,1,3\n1,4,2\n1,4,2\n2,5,4\n3,2,1\n4,6,2',
      name: kind + '.csv',
    });
    const doc = await call({
      op: 'edit',
      id,
      revision: 1,
      requestId: randomUUID(),
      patch: {
        chart: { title: '测量 ' + kind, reverse: kind === 'scatter' },
        series: [
          {
            id: 's1',
            kind,
            ...(kind === 'scatter' ? { analysis: { degree: 1, version: 1, band: false } } : {}),
          },
        ],
      },
    });
    sources.push({ id, revision: doc.revision });
    await exportDoc(doc, kind);
  }
  const sheet = await call({ op: 'compose', id: randomUUID(), spec: grid(sources), name: '组图' });
  await exportDoc(sheet, 'sheet');
  const id = randomUUID();
  await call({ op: 'upload', id, text: 'x,y\n0,0\n1,2\n2,1\n3,3', name: 'step.csv' });
  const edit = (kind, revision) =>
    call({ op: 'edit', id, revision, requestId: randomUUID(), patch: { series: [{ id: 's1', kind }] } });
  const bad = await edit('area', 1);
  const check = await call({ op: 'originCheck', id, revision: bad.revision });
  assert.ok(check.unsupported.length);
  await assert.rejects(
    call({ op: 'origin', id, revision: bad.revision, includeSource: true, allowSnapshot: true }),
    /面积/,
  );
  const step = await edit('step', 2);
  await exportDoc(step, 'step');
  const analyse = (revision, extra) =>
    call({
      op: 'edit',
      id,
      revision,
      requestId: randomUUID(),
      patch: {
        series: [
          { id: 's1', kind: 'line', analysis: { version: 1, band: false, degree: 2, window: 3, ...extra } },
        ],
      },
    });
  const dynamic = await analyse(3, {});
  await exportDoc(dynamic, 'dynamic');
  const excluded = await analyse(4, { degree: 1, window: 0, exclude: [2], reason: 'outlier' });
  await assert.rejects(
    call({ op: 'origin', id, revision: excluded.revision, includeSource: true, allowSnapshot: false }),
    /快照/,
  );
  await exportDoc(excluded, 'excluded', true);
} finally {
  origin.dispose();
  worker.dispose();
  await rm(root, { recursive: true, force: true });
}
