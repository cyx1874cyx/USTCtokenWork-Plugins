import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { RenderWorker } from '../lib/studio/worker.js';
import { studio } from '../lib/studio/service.js';
import { grid, adjust } from '../src/studio/layout.js';
const python = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
const root = await mkdtemp(join(tmpdir(), 'plot-sheet-'));
const worker = new RenderWorker(() => python);
const id = randomUUID();
const run = studio({ workspace: async () => root, worker });
const call = (req) => run({ id, projectId: 'm6', ...req });
try {
  const sources = [];
  for (const kind of ['line', 'scatter', 'bar', 'step']) {
    const source = randomUUID();
    await call({ op: 'upload', id: source, text: 'X,Y\n0,1\n1,4\n2,5\n3,2\n4,6', name: kind + '.csv' });
    const doc = await call({
      op: 'edit',
      id: source,
      revision: 1,
      requestId: randomUUID(),
      patch: {
        chart: { title: kind, legend: false },
        series: [
          {
            id: 's1',
            kind,
            stroke: 'dashed',
            ...(kind === 'scatter' ? { analysis: { degree: 1, version: 1 } } : {}),
          },
        ],
      },
    });
    sources.push({ id: source, revision: doc.revision });
  }
  const spec = grid(sources);
  const first = await call({ op: 'compose', spec, name: '四联图' });
  console.log('sheet QC', first.preview.issues);
  assert.equal(first.preview.issues.length, 0);
  const [a, b, c, d] = first.preview.axes;
  assert.equal(a[0], c[0]);
  assert.equal(b[0], d[0]);
  assert.equal(a[1], b[1]);
  assert.equal(c[1], d[1]);
  assert.ok(first.preview.analysis['p2-s1']);
  await call({
    op: 'edit',
    id: sources[0].id,
    revision: 2,
    requestId: randomUUID(),
    patch: { chart: { title: '新版' } },
  });
  const read = await call({ op: 'read' });
  assert.ok(first.preview.base64 === read.preview.base64);
  const moved = await call({
    op: 'layout',
    revision: 1,
    spec: adjust(spec, 1, { x: 40 }),
    requestId: randomUUID(),
  });
  assert.ok(moved.preview.issues.some((i) => i.code === 'panels'));
  const undo = await call({ op: 'undo', revision: 2, requestId: randomUUID() });
  assert.ok(first.preview.base64 === undo.preview.base64);
  for (const format of ['svg', 'png', 'pdf', 'tiff']) {
    const file = await call({ op: 'export', format, revision: 3 });
    const bytes = Buffer.from(file.base64, 'base64');
    if (format === 'svg') {
      const svg = bytes.toString();
      for (let i = 1; i <= 4; i++) assert.ok(svg.includes('id="p' + i + '-s1"'));
      assert.ok(!svg.includes('<image'));
      assert.match(svg, /p2-s1-fit/);
    }
    console.log(format, bytes.length);
  }
  const file = await call({ op: 'bundle', revision: 3, includeSource: true });
  const archive = join(root, 'sheet.zip'),
    cwd = join(root, 'replay');
  await mkdir(cwd);
  await writeFile(archive, Buffer.from(file.base64, 'base64'));
  execFileSync(python, ['-I', '-m', 'zipfile', '-e', archive, cwd]);
  const replay = JSON.parse(
    execFileSync(python, ['-I', '-X', 'utf8', 'renderer.py', '--replay'], { cwd, encoding: 'utf8' }),
  );
  assert.deepEqual(replay, { analysisMatch: true, pngMatch: true, revision: 3 });
  assert.equal((await readFile(join(cwd, 'p4.csv'), 'utf8')).split('\n').length, 6);
  console.log(replay);
} finally {
  worker.dispose();
  await rm(root, { recursive: true, force: true });
}
