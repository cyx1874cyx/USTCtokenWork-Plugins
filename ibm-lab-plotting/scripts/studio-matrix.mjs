import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { RenderWorker } from '../lib/studio/worker.js';
import { createSpec } from '../lib/studio/domain.js';
import { charts, templates, renderSpec } from '../src/studio/catalog.js';

const exe = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
const worker = new RenderWorker(() => exe);
const header = ['时间', 'A', 'B', 'SD'];
const columns = [
  [0, 1, 2, 3],
  [4, 2, 5, 1],
  [1, -2, 3, 2],
  [0.5, 0.2, 0.3, 0.4],
];
const draw = (spec, format, values = columns) =>
  worker.execute({ op: 'draw', spec: renderSpec(spec, values[0].length, format), columns: values, format });
const magic = { png: '89504e47', svg: '3c3f786d', pdf: '25504446', tiff: '49492a00' };
let count = 0;
try {
  for (const [template, t] of Object.entries(templates)) {
    for (const [kind, chart] of Object.entries(charts)) {
      const spec = createSpec(header, '实验', {
        template,
        x: 0,
        palette: 'accessible',
        reverse: true,
        series: [
          { y: 1, kind, stroke: 'dashed', ...(chart.errorY ? { errorY: 3 } : {}) },
          { y: 2, kind },
        ],
      });
      const preview = await draw(spec, 'preview');
      const { hits } = preview;
      assert.ok(Math.abs(hits.width - 880) <= 1);
      const png = Buffer.from(preview.base64, 'base64');
      assert.equal(hits.width, png.readUInt32BE(16));
      assert.equal(hits.height, png.readUInt32BE(20));
      for (const key of ['s1', 's2']) assert.ok(Buffer.from(hits.masks[key], 'base64').some((v) => v));
      assert.ok(hits.boxes.legend);
      for (const fmt of chart.exports) {
        const data = Buffer.from((await draw(spec, fmt)).base64, 'base64');
        assert.equal(data.toString('hex', 0, 4), magic[fmt]);
        if (fmt === 'png') {
          for (const [i, mm] of t.mm.entries())
            assert.ok(Math.abs(data.readUInt32BE(16 + i * 4) - (mm * 300) / 25.4) < 1);
        }
        if (fmt === 'svg') {
          const svg = data.toString();
          assert.match(svg, /id="s1"/);
          assert.match(svg, /id="s2"/);
          if (chart.errorY) assert.match(svg, /id="s1-1"/);
          if (chart.line) assert.match(svg, /stroke-dasharray/);
          const size = svg.match(/width="([\d.]+)pt" height="([\d.]+)pt"/);
          for (const [i, mm] of t.mm.entries())
            assert.ok(Math.abs((Number(size[i + 1]) * 25.4) / 72 - mm) < 0.001);
        }
        count++;
      }
      console.log(template, kind, count);
    }
  }
  const spec = createSpec(header, '试验', { x: 0, series: [{ y: 1, kind: 'bar', errorY: 3 }] });
  await assert.rejects(draw(spec, 'preview', [[0, 1, 1, 2], ...columns.slice(1)]), /唯一/);
  await assert.rejects(draw(spec, 'preview', [...columns.slice(0, 3), [1, -1, 0, 0]]), /负数/);
  const area = createSpec(header, '试验', { x: 0, series: [{ y: 1, kind: 'area' }] });
  await assert.rejects(draw(area, 'preview', [[0, 2, 1, 3], ...columns.slice(1)]), /行序/);
  console.log('OK', count, 'exports');
} finally {
  worker.dispose();
}
