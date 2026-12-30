import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pick, planes, covered } from '../client/src/studio/geometry.js';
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
  const ai = { op: 'propose', instruction: '画前两条曲线', revision: 1, requestId: randomUUID() };
  answer = { x: 0, series: [{ y: 1 }, { y: 2, kind: 'scatter' }] };
  async function accept(request) {
    const proposal = await call(request);
    const read = await call({ op: 'read' });
    assert.equal(read.revision, request.revision);
    const saved = await call({
      op: 'confirm',
      proposalId: proposal.proposalId,
      revision: request.revision,
      requestId: randomUUID(),
    });
    assert.deepEqual(saved.spec, proposal.spec);
    assert.ok(saved.preview.base64 === proposal.preview.base64);
    return saved;
  }
  const initial = await accept(ai);
  assert.equal(initial.spec.series.length, 2);
  const manual = await call({
    op: 'edit',
    revision: 2,
    requestId: randomUUID(),
    patch: { chart: { reverse: true, title: '光谱对比' }, series: [{ id: 's1', width: 3 }] },
  });
  answer = { series: [{ id: 's2', color: '#ee6633' }] };
  const local = await accept({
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
  const { hits } = local.preview;
  const masks = planes(hits);
  for (const [id, mask] of masks) {
    let index = 0;
    while (index < hits.width * hits.height && !covered(mask, index)) index++;
    assert.ok(index < hits.width * hits.height, id);
    const uv = [
      ((index % hits.width) + 0.5) / hits.width,
      (Math.floor(index / hits.width) + 0.5) / hits.height,
    ];
    for (const scale of [0.5, 1, 2]) {
      assert.equal(pick(uv, { width: hits.width * scale, height: hits.height * scale }, hits, masks), id);
    }
  }
  const patch = {
    titleX: 24,
    titleY: 16,
    xlabelX: 12,
    xlabelY: -16,
    ylabel: '吸光度',
    ylabelX: 18,
    ylabelY: 12,
    legendSize: 12,
    lx: 0.6,
    ly: 0.4,
  };
  const shifted = await call({ op: 'edit', requestId: randomUUID(), revision: 4, patch: { chart: patch } });
  const moved = shifted.preview.hits.boxes;
  const [left, top, width, height] = shifted.preview.box;
  assert.ok(Math.abs((moved.legend[0] + moved.legend[2] - left) / width - 0.6) < 0.001);
  assert.ok(Math.abs((moved.legend[1] - top) / height - 0.4) < 0.001);
  async function svgPosition(revision) {
    const svg = Buffer.from(
      (await call({ op: 'export', revision, format: 'svg' })).base64,
      'base64',
    ).toString();
    const pos = {};
    for (const id of ['title', 'xlabel', 'ylabel']) {
      const group = svg.split('<g id="' + id + '">')[1]?.split('</g>')[0];
      const match = group?.match(/translate\(([-\d.]+) ([-\d.]+)\)/);
      assert.ok(match, id);
      pos[id] = match.slice(1).map(Number);
    }
    return pos;
  }
  const svgMoved = await svgPosition(5);
  const reset = await call({
    op: 'edit',
    requestId: randomUUID(),
    revision: 5,
    patch: { chart: { titleX: 0, titleY: 0, xlabelX: 0, xlabelY: 0, ylabelX: 0, ylabelY: 0 } },
  });
  const svgReset = await svgPosition(6);
  for (const id of ['title', 'xlabel', 'ylabel']) {
    const original = reset.preview.hits.boxes[id];
    const delta = [(moved[id][0] - original[0]) * 576, (moved[id][1] - original[1]) * 360];
    const svgDelta = svgMoved[id].map((n, i) => n - svgReset[id][i]);
    console.log(id, { delta, svgDelta });
    assert.ok(svgDelta.every((n, i) => Math.abs(n - delta[i]) < 0.1));
    assert.ok(Math.abs(delta[0] - patch[id + 'X']) < 0.1 && Math.abs(delta[1] - patch[id + 'Y']) < 0.1);
  }
  answer = { chart: { titleSize: 14 } };
  const title = await accept({
    ...ai,
    requestId: randomUUID(),
    instruction: '标题 14 pt',
    target: 'title',
    revision: 6,
  });
  assert.deepEqual(title.spec, { ...reset.spec, titleSize: 14 });
  const undo = await call({ op: 'undo', revision: 7, requestId: randomUUID() });
  assert.deepEqual(undo.spec, reset.spec);
  const redo = await call({ op: 'redo', revision: 8, requestId: randomUUID() });
  assert.deepEqual(redo.spec, title.spec);
  const old = await call({ op: 'inspect', source: 3, revision: 9 });
  const restore = await call({
    op: 'restore',
    revision: 9,
    source: 3,
    previewHash: old.previewHash,
    requestId: randomUUID(),
  });
  assert.deepEqual(restore.spec, manual.spec);
  assert.ok(restore.preview.base64 === manual.preview.base64);
  console.log('OK · 10 revisions ·', first.preview.warning || 'CJK font detected');
} finally {
  dispose();
  await rm(root, { recursive: true, force: true });
}
