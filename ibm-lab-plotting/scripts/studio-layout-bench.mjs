import { execFileSync } from 'node:child_process';
import { RenderWorker } from '../lib/studio/worker.js';
import { createSpec } from '../lib/studio/domain.js';
import { renderSpec } from '../src/studio/catalog.js';
import { grid } from '../src/studio/layout.js';
const python = execFileSync(process.argv[2] || 'python', ['-c', 'import sys;print(sys.executable)'], {
  encoding: 'utf8',
}).trim();
const worker = new RenderWorker(() => python);
const plan = renderSpec(
  createSpec(['X', 'Y'], 'Spectrum', { x: 0, series: [{ y: 1 }], template: 'single' }),
  100,
  'preview',
);
const table = (n) => {
  const x = Array.from({ length: n }, (_, i) => (10 * i) / n);
  return [x, x.map((v) => Math.sin(v) * Math.cos(v * 4))];
};
const single = { spec: plan, columns: table(100) };
const layout = grid([{}, {}, {}, {}]);
const four = {
  spec: { ...layout, panels: layout.panels.map((p) => ({ ...p, plan })) },
  columns: Array.from({ length: 4 }, () => table(100)),
};
async function bench(label, request) {
  const timings = [];
  for (let i = 0; i <= 30; i++) {
    const start = performance.now();
    const preview = await worker.execute({ op: 'draw', format: 'preview', ...request });
    const ms = performance.now() - start;
    if (i === 0) console.log(label, 'first', Math.round(ms), 'ms', preview.issues.length, 'flags');
    else timings.push(ms);
  }
  timings.sort((a, b) => a - b);
  console.log(label, 'n=30 p50', Math.round(timings[14]), 'p95', Math.round(timings[28]), 'ms');
}
try {
  await bench('xy100', single);
  await bench('spectrum50000', { spec: plan, columns: table(50000) });
  await bench('four100', four);
} finally {
  worker.dispose();
}
