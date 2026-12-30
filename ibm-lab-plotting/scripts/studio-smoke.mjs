import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { apply } from '../lib/index.js';

const root = await mkdtemp(join(tmpdir(), 'studio-'));
const exe = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
let dispose, answer;
const services = {
  ibmRuntime: { python: () => exe },
  ibmCore: {
    requireProject: (id) => assert.equal(id, 'p'),
    ensureProjectWorkspace: async () => ({ path: root }),
  },
  agentDefaultModel: { currentSelection: () => ({ provider: 'fixture', model: 'fixture' }) },
  llm: {
    prepareCall: async () => ({
      async *stream({ messages }) {
        assert.ok(!JSON.stringify(messages).includes('45678'));
        yield { type: 'text-delta', index: 0, text: JSON.stringify(answer) };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    }),
  },
};
apply({
  provide: (key, value) => (services[key] = value),
  get: (key) => services[key],
  effect: (fn) => {
    dispose = fn();
  },
});
const id = randomUUID();
const call = (req) => services.labPlotStudio.execute({ projectId: 'p', id, ...req });
try {
  const upload = { op: 'upload', name: '光谱.csv' };
  for (const text of ['x,y\n0,NaN\n1,2', 'x,x\n0,1\n1,2', 'x,y\n1,2\n2']) {
    await assert.rejects(call({ ...upload, text }));
  }
  const first = await call({ ...upload, text: '波长,A,B,C\n400,2,4,45678\n450,3,6,2\n500,5,1,6' });
  assert.equal(first.rows, 3);
  assert.equal(first.preview.box.length, 4);
  const ai = { op: 'ai', instruction: '画前两条曲线', revision: 1, requestId: randomUUID() };
  answer = { x: 0, series: [{ y: 1 }, { y: 2, kind: 'scatter' }] };
  const initial = await call(ai);
  assert.equal(initial.spec.series.length, 2);
  const manual = await call({
    op: 'edit',
    revision: 2,
    requestId: randomUUID(),
    patch: { chart: { reverse: true, title: '光谱对比' }, series: [{ id: 's1', width: 3 }] },
  });
  answer = { series: [{ id: 's2', color: '#ee6633' }] };
  const local = await call({
    ...ai,
    instruction: '只改为橙色',
    revision: 3,
    target: 's2',
    requestId: randomUUID(),
  });
  assert.deepEqual(local.spec.series[0], manual.spec.series[0]);
  assert.equal(local.spec.reverse, true);
  assert.notEqual(local.preview.base64, manual.preview.base64);
  assert.deepEqual((await call({ op: 'read' })).spec, local.spec);
  for (const [format, signature] of Object.entries({
    png: '89504e47',
    svg: '3c3f786d6c',
    pdf: '25504446',
    tiff: '49492a00',
  })) {
    const bytes = Buffer.from((await call({ op: 'export', revision: 4, format })).base64, 'base64');
    assert.ok(bytes.toString('hex', 0, 5).startsWith(signature));
    if (format === 'svg') assert.match(bytes.toString(), /#ee6633/);
    console.log(format, bytes.length);
  }
  console.log('OK · 4 revisions ·', first.preview.warning || 'CJK font detected');
} finally {
  dispose();
  await rm(root, { recursive: true, force: true });
}
