import { useState, useRef } from 'react';
import { h } from 'dsh-lab-agent/client-sdk';
import { adjust, grid, resize } from '../../../src/studio/layout.js';

export function Quality({ preview }) {
  if (!preview.issues) return null;
  const issues = preview.issues;
  return h(
    'details',
    { className: 'qc', open: !!issues.length },
    h(
      'summary',
      null,
      issues.length ? '图稿检查 · ' + issues.length + ' 项请复核' : '图稿检查 · 未发现异常',
    ),
    ...issues.map((item, i) => h('div', { key: i }, item.message)),
    h('small', null, '按预览检查文字边界、重叠、图例区域、非柱状原始曲线的最高点和线型。提示不阻止导出。'),
  );
}
export function NewSheet({ sources, create, cancel, busy }) {
  const [ids, pick] = useState([]),
    [name, rename] = useState('组合图');
  return h(
    'fieldset',
    { disabled: busy, className: 'new-sheet' },
    h('strong', null, '从项目单图创建组图'),
    h(
      'label',
      null,
      '图稿名',
      h('input', { value: name, maxLength: 100, onChange: (e) => rename(e.target.value) }),
    ),
    h('small', null, '按选择顺序排列 2–6 张图，固定所选版本。后续可更换面板来源。'),
    ...sources.map((item) =>
      h(
        'label',
        { key: item.id },
        h('input', {
          type: 'checkbox',
          checked: ids.includes(item.id),
          disabled: ids.length === 6 && !ids.includes(item.id),
          onChange: (e) => pick(e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id)),
        }),
        ids.includes(item.id) ? ids.indexOf(item.id) + 1 + ' · ' : '',
        item.name + ' · v' + item.revision,
      ),
    ),
    h(
      'div',
      { className: 'bar' },
      h('button', { onClick: cancel }, '取消'),
      h(
        'button',
        {
          className: 'accent',
          disabled: !name.trim() || ids.length < 2,
          onClick: () =>
            create(
              name,
              grid(
                ids.map((id) => sources.find((item) => item.id === id)),
                2,
                180,
                Math.ceil(ids.length / 2) * 70,
              ),
            ),
        },
        '创建组图',
      ),
    ),
  );
}

function Measure({ label, value, apply, min, max }) {
  return h(
    'label',
    null,
    label,
    h('input', {
      type: 'number',
      min,
      max,
      step: 0.1,
      key: value,
      defaultValue: +value.toFixed(2),
      onKeyDown: (e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      },
      onBlur: (e) => {
        const n = e.target.valueAsNumber;
        if (Number.isFinite(n) && n >= min && n <= max && n !== +value.toFixed(2)) apply(n);
        else e.target.value = +value.toFixed(2);
      },
    }),
  );
}

export function SheetEditor({ doc, draft, setDraft, sources, save, busy, dirty, btn, cancel }) {
  const [index, select] = useState(0);
  const sheet = useRef(null),
    gesture = useRef(null);
  const { panels, width, height } = draft,
    p = panels[index];
  const origin = sources.find((s) => s.id === p.id);
  const update = (patch) => setDraft(adjust(draft, index, patch));
  function down(e, i) {
    if (busy || !e.isPrimary || e.button !== 0) return;
    select(i);
    gesture.current = {
      i,
      draft,
      startX: e.clientX,
      startY: e.clientY,
      rect: sheet.current.getBoundingClientRect(),
      resize: e.target.tagName === 'SPAN',
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g = gesture.current;
    if (!g || busy || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = ((e.clientX - g.startX) * width) / g.rect.width,
      dy = ((e.clientY - g.startY) * height) / g.rect.height;
    const start = g.draft.panels[g.i];
    const patch = g.resize
      ? { w: Math.min(width - start.x, start.w + dx), h: Math.min(height - start.y, start.h + dy) }
      : { x: start.x + dx, y: start.y + dy };
    setDraft(adjust(g.draft, g.i, patch));
  }
  function end(e) {
    if (gesture.current && !busy && e.type !== 'pointerup') setDraft(gesture.current.draft);
    gesture.current = null;
  }
  const size = (label, value, apply, min, max) =>
    h(Measure, { key: label + index, label, value, apply, min, max });
  return h(
    'div',
    { className: 'sheet-editor' },
    h(
      'section',
      null,
      h(
        'div',
        { className: 'bar' },
        h('strong', null, '组合排版'),
        ...[1, 2, 3]
          .filter(
            (c) =>
              c <= panels.length && width >= 37 * c + 3 && height >= 35 * Math.ceil(panels.length / c) + 3,
          )
          .map((c) => btn(c + ' 列', () => setDraft(grid(panels, c, width, height)))),
        btn('横排', () =>
          setDraft(grid(panels, Math.min(3, panels.length), 210, Math.ceil(panels.length / 3) * 70)),
        ),
        btn('竖排', () =>
          setDraft(
            grid(
              panels,
              panels.length > 3 ? 2 : 1,
              panels.length > 3 ? 180 : 100,
              Math.min(295, Math.ceil(panels.length / (panels.length > 3 ? 2 : 1)) * 74),
            ),
          ),
        ),
      ),
      h(
        'div',
        { className: 'sheet-paper', ref: sheet, style: { aspectRatio: width + '/' + height } },
        h('img', {
          draggable: false,
          style: { opacity: dirty ? 0.36 : 1 },
          src: 'data:image/png;base64,' + doc.preview.base64,
          alt: '已保存的组图',
        }),
        ...panels.map((v, i) =>
          h(
            'button',
            {
              type: 'button',
              key: i,
              disabled: busy,
              'aria-label': '面板 ' + (i + 1),
              'aria-pressed': i === index,
              className: 'frame' + (i === index ? ' active' : ''),
              style: {
                left: (v.x / width) * 100 + '%',
                top: (v.y / height) * 100 + '%',
                width: (v.w / width) * 100 + '%',
                height: (v.h / height) * 100 + '%',
              },
              onClick: () => select(i),
              onPointerDown: (e) => down(e, i),
              onPointerMove: move,
              onPointerUp: end,
              onPointerCancel: end,
              onLostPointerCapture: end,
            },
            dirty && h('b', null, v.label || i + 1),
            h('span', { title: '拖动调整大小' }),
          ),
        ),
      ),
      h('small', null, '拖动边框移动面板，拖动右下角缩放。应用排版后重绘，边框不会导出。'),
      h(Quality, { preview: doc.preview }),
    ),
    h(
      'fieldset',
      { disabled: busy },
      h('strong', null, '画布 · mm'),
      size('宽度', width, (n) => setDraft(resize(draft, n, height)), 85, 250),
      size('高度', height, (n) => setDraft(resize(draft, width, n)), 55, 300),
      h(
        'label',
        null,
        '选择面板',
        h(
          'select',
          { value: index, onChange: (e) => select(Number(e.target.value)) },
          ...panels.map((v, i) => h('option', { key: i, value: i }, i + 1 + ' · ' + v.label)),
        ),
      ),
      h(
        'label',
        null,
        '来源',
        h(
          'select',
          {
            value: p.id,
            onChange: (e) => {
              const s = sources.find((row) => row.id === e.target.value);
              update({ id: s.id, revision: s.revision });
            },
          },
          ...sources.map((s) => h('option', { key: s.id, value: s.id }, s.name)),
        ),
      ),
      h('small', null, '引用 v' + p.revision + ' · 图稿更新不会自动替换此版本'),
      origin &&
        origin.revision !== p.revision &&
        btn('更新到 v' + origin.revision, () => update({ revision: origin.revision })),
      h(
        'label',
        null,
        '编号',
        h('input', { value: p.label, maxLength: 12, onChange: (e) => update({ label: e.target.value }) }),
      ),
      size('左边距', p.x, (x) => update({ x }), 0, width - p.w + 0.01),
      size('上边距', p.y, (y) => update({ y }), 0, height - p.h + 0.01),
      size('面板宽', p.w, (w) => update({ w }), 34, width),
      size('面板高', p.h, (h) => update({ h }), 32, height),
      h('div', { className: 'bar' }, btn('取消', cancel, !dirty), btn('应用排版', save, !dirty, true)),
    ),
  );
}
