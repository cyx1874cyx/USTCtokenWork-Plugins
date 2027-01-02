import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { studio } from '../lib/studio/service.js';

async function fixture(t, baseline = 0, companions = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'origin-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const calls = [],
    plots = [],
    recalculated = [];
  const capabilities = { native: ['line'], snapshot: [], unsupported: [] };
  const layer = { plots };
  const integrity = { recalculated, errors: 0, errorChecks: [], bands: 0, appended: [] };
  const data = {
    header: ['Time', 'Y', 'Other'],
    columns: [
      [1, 1, 2],
      [baseline + 2, baseline + 2, baseline + 4],
      [4, 3, 4],
    ],
  };
  const worker = {
    execute: async (input) => {
      if (input.op === 'parse') return data;
      if (input.op === 'originPlan')
        return {
          capabilities,
          layout: { mm: input.spec.mm, layers: [layer] },
          analysis: {},
          base64: 'reference',
        };
      return { analysis: {}, base64: 'normal' };
    },
  };
  const origin = {
    execute: async (input) => {
      calls.push(input);
      return input.op === 'probe' ? { problem: '' } : { base64: 'file', integrity, ...companions };
    },
  };
  const run = studio({ workspace: async () => dir, worker, origin });
  const id = randomUUID();
  const call = (req) => run({ projectId: 'm7', id, ...req });
  const lines = data.columns[0].map((_, i) => data.columns.map((col) => col[i]).join(','));
  await call({ op: 'upload', name: 'a.csv', text: [data.header.join(','), ...lines].join('\n') });
  return { call, calls, capabilities, data, worker, plots, recalculated, layer, integrity };
}
const build = { op: 'origin', revision: 1, includeSource: true, allowSnapshot: false };
test('OPJU 按需启动，预检只向适配器发送探测请求，导出从已保存版本读取全部列与重复行', async (t) => {
  const { call, calls, data } = await fixture(t);
  await call({ op: 'export', revision: 1, format: 'pdf' });
  assert.equal(calls.length, 0);
  const check = await call({ op: 'originCheck', revision: 1 });
  assert.deepEqual(check.native, ['line']);
  assert.deepEqual(calls, [{ op: 'probe' }]);
  const result = await call(build);
  assert.equal(result.format, 'opju');
  assert.equal(result.revision, 1);
  assert.deepEqual(calls[1].tables, [data.columns]);
  assert.deepEqual(calls[1].headers, [data.header]);
  assert.equal(calls[1].base64, 'reference');
});
test('无法绕过版本、数据授权、快照及能力检查，也不能传入脚本或自定义图形', async (t) => {
  const { call, calls, capabilities } = await fixture(t);
  for (const patch of [
    { includeSource: false },
    { allowSnapshot: undefined },
    { script: 'custom' },
    { layout: {} },
    { revision: 2 },
  ]) {
    await assert.rejects(call({ ...build, ...patch }));
  }
  capabilities.snapshot.push('fit');
  await assert.rejects(call(build), /快照/);
  capabilities.unsupported.push('band');
  await assert.rejects(call({ ...build, allowSnapshot: true }), /band/);
  assert.equal(calls.length, 0);
  capabilities.unsupported = [];
  await call({ ...build, allowSnapshot: true });
  assert.equal(calls[0].op, 'build');
});
test('科学计数和偏移量仅作用于轴显示，适配器接收已保存的原始数值', async (t) => {
  const { call, calls, layer, capabilities } = await fixture(t, 1e9);
  const y = { limits: [1e9, 1e9 + 6], offset: 1e9, scale: 1, digits: 0, step: 2, pt: 10 };
  layer.y = { ...y };
  layer.labels = [{ text: '+1e9', rotation: 0, pos: [12, 8], pt: 10, font: 'DejaVu Sans' }];
  capabilities.native.push('y 轴刻度公式及偏移标记');
  const report = await call({ op: 'originCheck', revision: 1 });
  assert.deepEqual(report.native, capabilities.native);
  await call(build);
  const file = calls.at(-1);
  assert.deepEqual(file.layout.layers[0].y, y);
  assert.equal(file.layout.layers[0].labels[0].text, '+1e9');
  assert.deepEqual(file.tables[0][1], [1000000002, 1000000002, 1000000004]);
});

test('显示校正、补充 Unicode、原生、转轮廓 PDF 和工程分别返回', async (t) => {
  const outputs = { pdf: 'raw', searchable: 'unicode', outline: 'paths', display: 'corrected' };
  const { call } = await fixture(t, 0, outputs);
  const result = await call(build);
  assert.equal(result.base64, 'file');
  for (const [key, value] of Object.entries(outputs)) assert.equal(result[key], value);
});

test('显示校正副本可以同时带中文映射，保留原始回读指标', async (t) => {
  const visual = { unreadableGlyphs: 2, spacingRatio: 3.161, displayMapped: true, displaySpacingRatio: 1 };
  const { call } = await fixture(t, 0, { pdf: 'raw', display: 'combined', visual });
  const result = await call(build);
  assert.deepEqual(result.visual, visual);
  assert.equal(result.pdf, 'raw');
  assert.equal(result.display, 'combined');
  assert.equal(result.searchable, undefined);
});

test('虚线副本与原生结果独立返回，不覆盖原生轮廓诊断', async (t) => {
  const visual = { dashPaths: 6, contourMaxMm: 0.583, pageError: 0.015, displayError: 0.004 };
  const { call } = await fixture(t, 0, { pdf: 'raw', display: 'strokes', visual });
  const result = await call(build);
  assert.equal(result.base64, 'file');
  assert.equal(result.pdf, 'raw');
  assert.equal(result.display, 'strokes');
  assert.deepEqual(result.visual, visual);
});

test('误差棒与页面校正仅用于显示副本并保留原始诊断', async (t) => {
  const visual = { errorStems: 36, deviceFactors: [0.99997, 1.00008], pageError: 0.014, displayError: 0.003 };
  const { call } = await fixture(t, 0, { pdf: 'raw', display: 'caps', visual });
  const result = await call(build);
  assert.equal(result.base64, 'file');
  assert.equal(result.pdf, 'raw');
  assert.equal(result.display, 'caps');
  assert.deepEqual(result.visual, visual);
});

test('重算结果变化时拒绝生成工程', async (t) => {
  const { call, calls, worker } = await fixture(t);
  worker.execute = async () => ({ analysis: { s1: { slope: 1 } }, base64: 'normal' });
  await call({ op: 'edit', revision: 1, requestId: randomUUID(), patch: { chart: { title: 'edited' } } });
  worker.execute = async () => ({ analysis: { s1: { slope: 2 } } });
  await assert.rejects(call({ ...build, revision: 2 }), /计算结果/);
  assert.equal(calls.length, 0);
});

test('原生公式无需接受快照，每条计算曲线均需返回对应且有效的验证结果', async (t) => {
  const { call, plots, recalculated } = await fixture(t);
  plots.push({ rule: { mode: 'quadratic' } }, { rule: { mode: 'mean' } });
  await assert.rejects(call(build), /重算验证/);
  recalculated.push({ method: 'mean', maxAbsError: 0 }, { method: 'linear', maxAbsError: 1e-14 });
  await assert.rejects(call(build), /重算验证/);
  recalculated[1].method = 'quadratic';
  recalculated[1].maxAbsError = Infinity;
  await assert.rejects(call(build), /重算验证/);
  recalculated[1].maxAbsError = 1e-14;
  const result = await call(build);
  assert.deepEqual(result.integrity.recalculated, recalculated);
});

test('误差列索引为零、置信带和可追加面板都需分别验证', async (t) => {
  const { call, plots, layer, integrity } = await fixture(t);
  layer.append = true;
  plots.push({ error: 0 }, { rule: { mode: 'linear', band: true }, band: true });
  await assert.rejects(call(build), /追加行/);
  integrity.errors = 1;
  integrity.errorChecks.push({ changedPixels: 312 });
  integrity.bands = 1;
  await assert.rejects(call(build), /追加行/);
  integrity.appended.push({ changedPixels: 534 });
  integrity.recalculated.push({ method: 'linear', maxAbsError: 1e-7 });
  await assert.rejects(call(build), /自动重算/);
  integrity.recalculated[0].band = true;
  assert.deepEqual((await call(build)).integrity, integrity);
  integrity.appended[0].changedPixels = -1;
  await assert.rejects(call(build), /追加行/);
});

test('页面尺寸校正和虚线末端相位不替换原生字距与导出', async t => {
  const visual = { mediaTrimPt: [0.244, 0.63], phasePaths: 3, spacingRatio: 3.163, displaySpacingRatio: 1 };
  const { call } = await fixture(t, 0, { pdf: 'raw', display: 'aligned', visual });
  const result = await call(build);
  assert.deepEqual(result.visual, visual);
  assert.equal(result.pdf, 'raw');
  assert.equal(result.display, 'aligned');
  assert.equal(result.base64, 'file');
});
