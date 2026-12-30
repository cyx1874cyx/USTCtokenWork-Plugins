import { charts, templates, strokes } from '../../../src/studio/catalog.js';
import { analysisText, Results } from './analysis.js';
import { h } from 'dsh-lab-agent/client-sdk';

const operations = new Map(
  Object.entries({
    compose: '新建组图',
    layout: '组合排版',
    upload: '导入数据',
    edit: '人工精修',
    ai: 'AI 绘图',
    undo: '撤销',
    redo: '重做',
    restore: '恢复',
    legacy: '早期版本',
  }),
);
const attributes = {
  template: '版式',
  stroke: '线型',
  errorY: '± Y 误差列',
  title: '标题',
  xlabel: 'X 轴',
  ylabel: 'Y 轴',
  legend: '图例',
  grid: '网格',
  reverse: '反转 X 轴',
  lx: '图例 X',
  ly: '图例 Y',
  color: '颜色',
  kind: '图型',
  size: '点径',
  width: '线宽',
  label: '系列名',
};
for (const key of ['title', 'xlabel', 'ylabel', 'legend']) {
  for (const [suffix, label] of [
    ['Size', '字号'],
    ['X', '右移'],
    ['Y', '下移'],
  ])
    attributes[key + suffix] = attributes[key] + ' ' + label + ' (pt)';
}
function format(value) {
  if (typeof value === 'number') return String(+value.toFixed(4));
  if (typeof value === 'boolean') return value ? '开' : '关';
  if (value === undefined) return '默认';
  return value || '空';
}
export function differences(before, after, header) {
  const lines = [];
  if (after.kind === 'sheet') {
    if (before.width !== after.width || before.height !== after.height)
      lines.push('画布尺寸 · ' + after.width + ' × ' + after.height + ' mm');
    after.panels.forEach((p, i) => {
      const prior = before.panels[i];
      if (JSON.stringify(prior) !== JSON.stringify(p))
        lines.push(
          '面板 ' +
            (i + 1) +
            ' · ' +
            p.label +
            ' · ' +
            (prior?.id !== p.id ? '换源 · ' : '') +
            'v' +
            p.revision +
            ' · 位置 ' +
            p.x +
            ', ' +
            p.y +
            ' · ' +
            p.w +
            ' × ' +
            p.h +
            ' mm',
        );
    });
    return lines;
  }
  function display(key, value) {
    if (key === 'errorY') return value == null ? '无' : header[value];
    if (key === 'template') return templates[value ?? 'standard'].name;
    if (key === 'kind') return charts[value].label;
    if (key === 'stroke') return strokes[value ?? 'solid'];
    return format(value);
  }
  function compare(a, b, prefix = '') {
    for (const [key, name] of Object.entries(attributes)) {
      if (a[key] !== b[key])
        lines.push(prefix + name + ' · ' + display(key, a[key]) + ' → ' + display(key, b[key]));
    }
  }
  compare(before, after);
  if (before.x !== after.x) lines.push('X 数据 · ' + header[before.x] + ' → ' + header[after.x]);
  const order = (s) => s.series.map((row) => row.id).join(',');
  if (order(before) !== order(after))
    lines.push('Y 数据 · ' + after.series.map((s) => header[s.y]).join('、'));
  for (const s of after.series) {
    const old = before.series.find((row) => row.id === s.id);
    if (analysisText(old?.analysis) !== analysisText(s.analysis))
      lines.push(
        header[s.y] + ' / 分析 · ' + analysisText(old?.analysis) + ' → ' + analysisText(s.analysis),
      );
    if (old) compare(old, s, header[s.y] + ' / ');
    else {
      lines.push('新增系列 · ' + s.label);
      if (s.errorY != null) lines.push(s.label + ' / ± Y 误差列 · ' + header[s.errorY]);
    }
  }
  for (const s of before.series)
    if (!after.series.some((row) => s.id === row.id)) lines.push('移除系列 · ' + s.label);
  return lines;
}
export function Review({ doc, candidate, btn, accept, cancel }) {
  const ai = !!candidate.proposalId;
  const changes = differences(doc.spec, candidate.spec, doc.header);
  function picture(title, img) {
    return h(
      'div',
      null,
      h('strong', null, title),
      h('img', { alt: title, src: 'data:image/png;base64,' + img.base64 }),
    );
  }
  return h(
    'section',
    { className: 'review' },
    h(
      'div',
      { className: 'pair' },
      picture('当前 · v' + doc.revision, doc.preview),
      picture(ai ? 'AI 预览 · 未保存' : '历史版本 · v' + candidate.source, candidate.preview),
    ),
    candidate.spec.kind !== 'sheet' && h(Results, { spec: candidate.spec, preview: candidate.preview }),
    candidate.preview.warning && h('p', { className: 'err' }, candidate.preview.warning),
    h('strong', null, changes.length ? '改动明细' : '图表设置相同'),
    h('ul', null, ...changes.map((line, i) => h('li', { key: i }, line))),
    h(
      'div',
      { className: 'bar' },
      btn(ai ? '放弃预览' : '返回历史', cancel),
      btn(ai ? '确认应用' : '恢复为新版本', accept, false, true),
      h('small', null, '将保存为 v' + (doc.revision + 1) + '，保留已有版本。'),
    ),
  );
}
export function Versions({ doc, page, btn, inspect, more, close }) {
  return h(
    'section',
    { className: 'review' },
    h('div', { className: 'bar' }, h('strong', null, '版本历史'), btn('返回画布', close)),
    ...page.entries.map((e) =>
      h(
        'div',
        { className: 'revision', key: e.revision },
        h('strong', null, 'v' + e.revision),
        h('span', null, (operations.get(e.kind) || '图稿') + (e.source ? ' · v' + e.source : '')),
        h('small', null, e.time ? new Date(e.time).toLocaleString() : ''),
        e.revision === doc.revision
          ? h('small', null, '当前版本')
          : btn('查看 v' + e.revision, () => inspect(e.revision)),
      ),
    ),
    page.more && btn('加载更早版本', more),
  );
}
