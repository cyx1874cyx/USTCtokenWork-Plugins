import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { change, changeAI, createSpec, requestSchema, promptFor } from '../lib/studio/domain.js';
import { installHostStubs } from './helpers/host-stubs.mjs';
installHostStubs();
const header = ['X', 'A', 'B'];
const spec = createSpec(header, '实验');
const config = { version: 1, degree: 1, window: 3, exclude: [3], reason: '仪器重启' };
const patch = (analysis) => ({ series: [{ id: 's1', analysis }] });
const edit = (analysis) => change(spec, patch(analysis), null, header);

test('分析参数只允许已知算法、奇数平滑窗口、有理由的唯一排除行', () => {
  assert.deepEqual(edit(config).series[0].analysis, config);
  for (const delta of [
    { degree: 3 },
    { window: 2 },
    { version: 2 },
    { exclude: [3, 3] },
    { reason: '' },
    { exclude: [0] },
    { code: 'run' },
  ]) {
    assert.throws(() => edit({ ...config, ...delta }));
  }
  assert.throws(() =>
    change(spec, { series: [{ id: 's1', analysis: config, kind: 'bar' }] }, null, header),
  );
  assert.throws(() =>
    change(
      spec,
      {
        series: [
          { id: 's1', analysis: config },
          { id: 's2', errorY: 1 },
        ],
      },
      null,
      header,
    ),
  );
});
test('AI 无法排除点或重置人工掩码，发给模型的图表不含排除理由和行号', () => {
  assert.throws(() => changeAI(spec, patch(config), 's1', header));
  assert.throws(() => createSpec(header, '实验', { x: 0, series: [{ y: 1, analysis: config }] }));
  const old = edit(config);
  const { text } = promptFor({ target: 's1', instruction: '改二次拟合' }, header, old, false);
  assert.doesNotMatch(text, /exclude|reason|仪器重启/);
  const result = changeAI(old, patch({ version: 1, degree: 2 }), 's1', header);
  assert.deepEqual(result.series[0].analysis.exclude, [3]);
  assert.equal(result.series[0].analysis.reason, config.reason);
  assert.equal(result.series[0].analysis.degree, 2);
  assert.throws(() => changeAI(old, patch(null), 's1', header));
  assert.deepEqual(old.series[1], result.series[1]);
});
test('工程包单独授权，普通图片导出不能指定 ZIP', () => {
  const base = { id: randomUUID(), revision: 3, projectId: 'p' };
  assert.ok(requestSchema.safeParse({ ...base, op: 'bundle', includeSource: true }).success);
  for (const req of [
    { op: 'bundle' },
    { op: 'bundle', includeSource: false },
    { op: 'export', format: 'zip' },
  ]) {
    assert.equal(requestSchema.safeParse({ ...base, ...req }).success, false);
  }
});
test('编辑器解析中文逗号，保存前保留无效输入供拦截，对比页展示排除说明', async () => {
  const { prepareSeries } = await import('../client/src/studio/analysis.js');
  const { differences } = await import('../client/src/studio/review.js');
  const convert = (exclude) =>
    prepareSeries({ ...spec.series[0], analysis: { ...config, exclude } }).analysis;
  assert.deepEqual(convert('2， 4,5').exclude, [2, 4, 5]);
  assert.deepEqual(convert('1, ,x').exclude, [1, 0, 0]);
  assert.equal(convert('').reason, '');
  assert.match(differences(spec, edit(config), header).join(' '), /线性拟合.*排除行 3.*仪器重启/);
});
