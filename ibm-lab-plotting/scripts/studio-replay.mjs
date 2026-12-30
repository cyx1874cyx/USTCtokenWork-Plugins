import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { RenderWorker } from '../lib/studio/worker.js';
import { studio } from '../lib/studio/service.js';

const python = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
const root = await mkdtemp(join(tmpdir(), 'plot-analysis-'));
const worker = new RenderWorker(() => python);
const id = randomUUID();
const config = {
  version: 1,
  degree: 1,
  window: 3,
  band: true,
  color: '#774411',
  exclude: [4],
  reason: '仪器校准',
};
const execute = studio({
  workspace: async () => root,
  worker,
  ask: async () => ({ series: [{ id: 's1', color: '#123456' }] }),
});
const call = (input) => execute({ id, projectId: 'm5', ...input });
const compare = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, JSON.stringify([a, b]));
const series = (revision, analysis) =>
  call({ op: 'edit', revision, requestId: randomUUID(), patch: { series: [{ id: 's1', analysis }] } });
const source = 'X,响应,二次\n-0,1,3\n1,3,6\n2,5,13\n3,99,24\n4,9,39\n5,11,58\n6,13,81';
try {
  await call({ op: 'upload', name: '实验.csv', text: source });
  await assert.rejects(series(1, { ...config, window: 9 }), /窗口/);
  await assert.rejects(series(1, { ...config, exclude: [20] }), /行号/);
  const data = await call({
    op: 'edit',
    revision: 1,
    requestId: randomUUID(),
    patch: {
      series: [
        { id: 's1', analysis: config },
        { id: 's2', analysis: { version: 1, degree: 2 } },
      ],
    },
  });
  const { s1, s2 } = data.preview.analysis;
  assert.equal(s1.stats.n, 6);
  compare(s1.stats.mean, 7);
  compare(s1.stats.sd, Math.sqrt(22.4));
  s1.fit.coefficients.forEach((v, i) => compare(v, [1, 2][i]));
  s2.fit.coefficients.forEach((v, i) => compare(v, [3, 1, 2][i]));
  compare(s1.fit.r2, 1);
  assert.equal(s1.nodes.at(-1).input, s1.nodes[0].id);
  const changed = await series(2, { ...config, window: 5 });
  const report = changed.preview.analysis.s1;
  assert.equal(report.nodes.at(-1).id, s1.nodes.at(-1).id);
  assert.notEqual(report.nodes[2].id, s1.nodes[2].id);
  const p = await call({
    op: 'propose',
    target: 's1',
    revision: 3,
    requestId: randomUUID(),
    instruction: '改色',
  });
  const current = await call({
    op: 'confirm',
    proposalId: p.proposalId,
    revision: 3,
    requestId: randomUUID(),
  });
  assert.deepEqual(current.preview.analysis, changed.preview.analysis);
  await assert.rejects(call({ op: 'bundle', revision: 4 }));
  await assert.rejects(call({ op: 'bundle', revision: 3, includeSource: true }), /REVISION_CONFLICT/);
  const file = await call({ op: 'bundle', revision: 4, includeSource: true });
  const png = await call({ op: 'export', format: 'png', revision: 4 });
  const svg = await call({ op: 'export', format: 'svg', revision: 4 });
  assert.match(Buffer.from(svg.base64, 'base64').toString(), /id="s1-ci95"/);
  const archive = join(root, 'project.zip'),
    cwd = join(root, '独立回放');
  await mkdir(cwd);
  await writeFile(archive, Buffer.from(file.base64, 'base64'));
  execFileSync(python, ['-I', '-m', 'zipfile', '-e', archive, cwd]);
  assert.equal(await readFile(join(cwd, 'data.csv'), 'utf8'), source);
  assert.deepEqual(
    JSON.parse(await readFile(join(cwd, 'analysis.json'), 'utf8')),
    current.preview.analysis,
  );
  assert.equal((await readFile(join(cwd, 'results/s1-rows.csv'), 'utf8')).trim().split('\n').length, 7);
  const args = ['-I', '-X', 'utf8', 'renderer.py', '--replay'];
  const replay = JSON.parse(execFileSync(python, args, { cwd, encoding: 'utf8' }));
  assert.deepEqual(replay, { analysisMatch: true, pngMatch: true, revision: 4 });
  assert.ok((await readFile(join(cwd, 'replay.png'))).equals(Buffer.from(png.base64, 'base64')));
  await writeFile(join(cwd, 'data.csv'), source.replace('99', '77'));
  const tampered = spawnSync(python, args, { cwd, encoding: 'utf8' });
  assert.notEqual(tampered.status, 0);
  assert.match(tampered.stderr, /File mismatch: data.csv/);
  console.log('ZIP', Buffer.from(file.base64, 'base64').length, 'bytes', replay, 'tamper detected');
} finally {
  worker.dispose();
  await rm(root, { recursive: true, force: true });
}
