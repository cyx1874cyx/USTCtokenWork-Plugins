import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, createSpec, promptFor } from '../lib/studio/domain.js';
import { planes, point, pick, shift, drag } from '../client/src/studio/geometry.js';

test('屏幕坐标换算保留离散散点间的空白，重叠时选择顶层，容差按 CSS 像素计算', () => {
  const hits = { width: 8, height: 1, masks: { s1: btoa('\x81'), s2: btoa('\x01') } };
  const masks = planes(hits);
  for (const width of [160, 320, 640]) {
    const rect = { left: 55, top: 42, width, height: width / 8 };
    const hit = (x) =>
      pick(point({ clientX: 55 + x, clientY: 42 + rect.height / 2 }, rect), rect, hits, masks);
    assert.equal(hit(width / 16 + 5), 's1');
    assert.equal(hit(width / 16 + 7), '');
    assert.equal(hit(width / 2), '');
    assert.equal(hit((width * 15) / 16), 's2');
  }
});
test('拖动从已保存位置计算，保留已有偏移量，图例限制在轴框内', () => {
  const preview = {
    box: [0.1, 0.1, 0.8, 0.8],
    hits: { boxes: { legend: [0.7, 0.1, 0.2, 0.1], title: [0.3, 0.2, 0.4, 0.08] } },
  };
  const saved = { titleX: 12, titleY: -5, lx: 1, ly: 0 };
  const next = drag('title', preview, saved, saved, 1 / 8, 1 / 4);
  assert.deepEqual(next, { titleX: 84, titleY: 85 });
  assert.equal(shift('title', preview, { ...saved, ...next }, saved)[1], 0.45);
  const moved = drag('legend', preview, saved, saved, -1, 1);
  assert.equal(moved.lx, 0.25);
  assert.equal(moved.ly, 0.875);
  const [x, y] = shift('legend', preview, { ...saved, ...moved }, saved);
  assert.ok(Math.abs(x - 0.1) < 1e-8 && Math.abs(y - 0.8) < 1e-8);
  assert.equal(saved.titleX, 12);
});
test('旧图稿支持对象精修，AI 不得跨对象、变更绑定或写入非法数值', () => {
  const header = ['x', 'a', 'b'];
  const original = createSpec(header, '实验');
  for (const [id, patch] of [
    ['title', { titleSize: 16, titleX: 12 }],
    ['xlabel', { reverse: true }],
    ['ylabel', { ylabel: '单位' }],
    ['legend', { legendSize: 12, lx: 0.3 }],
  ]) {
    assert.deepEqual(change(original, { chart: patch }, id, header), { ...original, ...patch });
    assert.equal(
      JSON.parse(promptFor({ instruction: '改字号', target: id }, header, original, false).text).selected,
      id,
    );
    assert.throws(() => change(original, { chart: { ...patch, grid: true } }, id, header));
    assert.throws(() => change(original, { chart: patch, series: [{ id: 's1', size: 10 }] }, id, header));
  }
  for (const patch of [
    { titleSize: 37 },
    { titleX: Infinity },
    { titleY: 900 },
    { x: 1 },
    { title: '非法', xlabel: '越界' },
  ]) {
    assert.throws(() => change(original, { chart: patch }, 'title', header));
  }
  assert.throws(() => change(original, { chart: { title: '越界' } }, 's1', header));
  assert.equal(original.title, '实验');
});
