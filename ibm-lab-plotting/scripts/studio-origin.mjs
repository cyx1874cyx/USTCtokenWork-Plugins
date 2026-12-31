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
const call = (req) => run({ projectId: 'm9', ...req });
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
      ...(file.outline ? [['-outlined.pdf', file.outline]] : []),
      ['-python.pdf', ref.base64],
    ])
      await writeFile(join(process.argv[3], name + suffix), Buffer.from(data, 'base64'));
  }
  assert.ok(file.integrity.linked);
  assert.equal(file.integrity.errorChecks.length, file.integrity.errors);
  assert.ok(file.outline && Number.isFinite(file.visual.outlineError));
  assert.equal(file.integrity.appended.length, snapshot ? 0 : name === 'sheet' ? 2 : 1);
  assert.equal(
    file.integrity.errors,
    ['shared', 'grouped'].includes(name) ? 2 : ['bar', 'linear'].includes(name) ? 1 : 0,
  );
  assert.equal(file.integrity.bands, ['linear', 'band'].includes(name) ? 1 : 0);
  assert.equal(
    file.integrity.recalculated.length,
    { scatter: 1, sheet: 1, dynamic: 2, grouped: 2, shared: 2, band: 2, linear: 1 }[name] ?? 0,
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
  for (const name of ['shared', 'grouped', 'linear', 'band', 'bar']) {
    const id = randomUUID();
    const grouped = ['shared', 'grouped'].includes(name);
    const header =
      name === 'shared'
        ? 'Time,A,B,E'
        : grouped
          ? 'Time,A,B,EA,EB'
          : name === 'band'
            ? 'Time,A'
            : 'Time,A,EA';
    const rows = [1, 4, 2, 6, 3, 5].map((v, i) =>
      [i, v, grouped ? 7 - v : 0.3, 0.3, 0.5].slice(0, header.split(',').length).join(','),
    );
    await call({ op: 'upload', id, name: name + '.csv', text: [header, ...rows].join('\n') });
    const series = grouped
      ? [
          { id: 's1', kind: 'bar', errorY: 3 },
          { id: 's2', kind: 'bar', errorY: name === 'shared' ? 3 : 4 },
        ]
      : [
          {
            id: 's1',
            kind: name === 'bar' ? 'bar' : 'linePoints',
            ...(name !== 'band' ? { errorY: 2 } : {}),
            ...(name !== 'bar'
              ? {
                  analysis: {
                    degree: name === 'linear' ? 1 : 2,
                    version: 1,
                    window: name === 'linear' ? 0 : 3,
                    band: true,
                  },
                }
              : {}),
          },
        ];
    const doc = await call({ op: 'edit', id, revision: 1, requestId: randomUUID(), patch: { series } });
    await exportDoc(doc, name);
  }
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
