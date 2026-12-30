import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSpec, change, changeAI } from '../lib/studio/domain.js';
import {
  charts,
  formats,
  templates,
  palettes,
  applyTemplate,
  applyPalette,
  renderSpec,
} from '../src/studio/catalog.js';
import { drag, shift } from '../client/src/studio/geometry.js';

const header = ['时间', 'A', 'SD', 'B'];
const original = createSpec(header, '数据');
const edit = (series) => change(original, { series }, null, header);
test('六种图型共用导出契约，拒绝未知图型与超量柱状图', () => {
  assert.equal(Object.keys(charts).length, 6);
  for (const [kind, chart] of Object.entries(charts)) {
    const spec = kind === 'line' ? original : edit([{ id: 's1', kind }]);
    for (const fmt of formats) assert.equal(renderSpec(spec, 100, fmt).series[0].kind, kind);
    assert.deepEqual(chart.exports, formats);
    assert.throws(() => renderSpec(spec, chart.limit + 1, 'preview'));
  }
  assert.throws(() => edit([{ id: 's1', kind: 'pie' }]));
  assert.throws(() => renderSpec(original, 2, 'opju'));
});
test('手动绑定误差保留原系列，释放时恢复，禁止循环、X 列和非法绑定', () => {
  const spec = edit([{ id: 's1', kind: 'bar', errorY: 2 }]);
  assert.equal(spec.series.length, 3);
  assert.deepEqual(
    renderSpec(spec, 10, 'svg').series.map((s) => s.id),
    ['s1', 's3'],
  );
  const reset = change(spec, { series: [{ id: 's1', errorY: null }] }, null, header);
  assert.deepEqual(renderSpec(reset, 10, 'preview').series[1], original.series[1]);
  for (const errorY of [0, 1, 4, 12]) assert.throws(() => edit([{ id: 's1', errorY }]));
  assert.throws(() =>
    edit([
      { id: 's1', errorY: 2 },
      { id: 's2', errorY: 3 },
    ]),
  );
  assert.throws(() => edit([{ id: 's1', errorY: 2, kind: 'step' }]));
});
test('整图预设解析为可编辑样式，局部 AI 禁止越权套用或更换误差列', () => {
  const plan = createSpec(header, '实验', {
    x: 0,
    template: 'single',
    palette: 'accessible',
    series: [
      { kind: 'bar', y: 1, errorY: 2 },
      { kind: 'bar', y: 3 },
    ],
  });
  assert.deepEqual(renderSpec(plan, 2, 'png').mm, [85, 60]);
  assert.equal(plan.series[0].color, palettes.accessible.colors[0]);
  const revised = changeAI(plan, { chart: { template: 'double' }, palette: 'gray' }, null, header);
  assert.deepEqual(revised, applyPalette(applyTemplate(plan, 'double'), 'gray'));
  assert.equal(revised.series[0].errorY, 2);
  for (const patch of [
    { palette: 'cool' },
    { chart: { template: 'single' } },
    { series: [{ id: 's1', errorY: null }] },
  ]) {
    assert.throws(() => changeAI(plan, patch, 's1', header));
  }
  assert.throws(() => changeAI(plan, { series: [{ id: 's1', errorY: null }] }, null, header));
  assert.throws(() => createSpec(header, '实验', { x: 0, series: [{ y: 1, errorY: 2 }, { y: 2 }] }));
  assert.equal(original.template, undefined);
});
test('单栏与双栏标题拖动按实际尺寸换算 pt，重定位与拖动互逆', () => {
  for (const t of Object.values(templates)) {
    const points = t.mm.map((n) => (n * 72) / 25.4);
    const preview = { hits: { points, boxes: { title: [0.2, 0.1, 0.2, 0.15] } } };
    const moved = drag('title', preview, {}, {}, 12 / points[0], 7 / points[1]);
    assert.deepEqual(moved, { titleX: 12, titleY: 7 });
    const [x, y] = shift('title', preview, moved, {});
    assert.ok(Math.abs((x - 0.2) * points[0] - 12) < 0.001);
    assert.ok(Math.abs((y - 0.1) * points[1] - 7) < 0.001);
  }
});
