import { useEffect, useState, useRef } from 'react';
import { PlotCanvas } from './canvas.js';
import { names } from './geometry.js';
import { h } from 'dsh-lab-agent/client-sdk';

function download(file, name) {
  const url = URL.createObjectURL(
    new Blob([Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))], {
      type: 'application/octet-stream',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download =
    name.replace(/\.csv$/i, '').replace(/[\\/:*?"<>|]/g, '_') + '-v' + file.revision + '.' + file.format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function PlottingPanel({ projectId, call }) {
  return h(Studio, { key: projectId, projectId, call });
}

export function Studio({ projectId, call }) {
  const [list, setList] = useState([]);
  const [{ doc, draft }, update] = useState({ doc: null, draft: null });
  const setDraft = (draft) => update({ doc, draft });
  const [target, select] = useState(''),
    [prompt, type] = useState(''),
    [fmt, format] = useState('png');
  const [busy, status] = useState(''),
    [error, warn] = useState('');
  const locked = useRef(false),
    picker = useRef(null);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(doc.spec);
  const rpc = (request) => call('plot_studio', { request: { ...request, projectId } });
  const current = { id: doc?.id, revision: doc?.revision };
  const selected = draft?.series.find((s) => s.id === target);
  async function run(label, work) {
    if (locked.current) return;
    locked.current = true;
    status(label);
    warn('');
    try {
      await work();
    } catch (e) {
      warn(String(e.message || e).slice(0, 350));
    } finally {
      locked.current = false;
      status('');
    }
  }
  useEffect(() => {
    if (projectId) run('读取图稿', async () => setList((await rpc({ op: 'list' })).figures));
  }, [projectId]);
  function show(next, reset = false) {
    if (!reset && target && !names.has(target) && !next.spec.series.some((s) => s.id === target))
      select('');
    update({ doc: next, draft: next.spec });
    if (reset) {
      select('');
      type('');
    }
    setList((items) =>
      [next, ...items.filter((x) => x.id !== next.id)].map(({ id, name, revision }) => ({
        id,
        name,
        revision,
      })),
    );
  }
  function upload(file) {
    if (!file) return;
    run('解析数据并绘制预览', async () => {
      if (file.size > 2097152) throw Error('文件超过 2 MiB');
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      } catch {
        throw Error('无法读取文件，请使用 UTF-8 CSV');
      }
      show(await rpc({ op: 'upload', id: crypto.randomUUID(), name: file.name, text }), true);
    });
  }
  function save() {
    const { schemaVersion, x, series, ...chart } = draft;
    const patch = {
      chart,
      series: series.map(({ y, ...s }) => ({ ...s, width: Number(s.width), size: Number(s.size) })),
    };
    run('应用精修', async () =>
      show(await rpc({ ...current, op: 'edit', patch, requestId: crypto.randomUUID() })),
    );
  }
  function ai() {
    run('AI 正在绘图', async () => {
      show(
        await rpc({
          ...current,
          op: 'ai',
          instruction: prompt,
          ...(target ? { target } : {}),
          requestId: crypto.randomUUID(),
        }),
      );
      type('');
    });
  }
  const btn = (label, onClick, disabled = false, active = false) =>
    h(
      'button',
      { type: 'button', onClick, disabled: !!busy || disabled, className: active ? 'accent' : '' },
      label,
    );
  const options = (items) => items.map(([value, label]) => h('option', { key: value, value }, label));
  function field(name, key, kind = 'text', extra = {}) {
    const local = ['label', 'kind', 'color', 'width', 'size'].includes(key);
    const value =
      (local ? selected : draft)[key] ?? (key.endsWith('Size') ? (key === 'titleSize' ? 12 : 10) : 0);
    const attrs = {
      ...extra,
      ...(kind === 'checkbox' ? { checked: value } : { value }),
      onChange: (e) => {
        const change = {
          [key]:
            kind === 'checkbox'
              ? e.target.checked
              : kind === 'number' && e.target.value !== ''
                ? Number(e.target.value)
                : e.target.value,
        };
        setDraft({
          ...draft,
          ...(local
            ? { series: draft.series.map((s) => (s === selected ? { ...s, ...change } : s)) }
            : change),
        });
      },
    };
    return h(
      'label',
      { key },
      name,
      kind === 'select'
        ? h(
            'select',
            attrs,
            options([
              ['line', '折线'],
              ['scatter', '散点'],
              ['linePoints', '点线'],
            ]),
          )
        : h('input', { type: kind, ...attrs }),
    );
  }
  const objectName = names.get(target) || selected?.label;
  function objectFields() {
    const size = field('字号 pt', target + 'Size', 'number', { min: 6, max: 36 });
    if (target === 'legend')
      return [
        field('显示图例', 'legend', 'checkbox'),
        size,
        field('右端 X', 'lx', 'number', { min: 0, max: 1, step: 0.01 }),
        field('上端 Y', 'ly', 'number', { min: 0, max: 1, step: 0.01 }),
        btn('重置位置', () => setDraft({ ...draft, lx: 0.98, ly: 0.04 })),
        h('small', null, '拖动图例框定位。坐标为轴框比例，左上角为零。'),
      ];
    return [
      field('文字', target),
      size,
      field('右移 pt', target + 'X', 'number', { min: -576, max: 576, step: 0.5 }),
      field('下移 pt', target + 'Y', 'number', { min: -360, max: 360, step: 0.5 }),
      target === 'xlabel' && field('反转 X 轴', 'reverse', 'checkbox'),
      btn('重置位置', () => setDraft({ ...draft, [target + 'X']: 0, [target + 'Y']: 0 })),
      h('small', null, '拖动文字框调整位置，负数向左或向上。'),
    ];
  }
  return h(
    'div',
    { className: 'pym1' },
    h(
      'header',
      { 'data-plot-guide': 'panel-new' },
      h('strong', null, '科研绘图'),
      h('small', null, 'Python · Matplotlib'),
      h('span', { style: { flex: 1 } }),
      h('input', {
        ref: picker,
        type: 'file',
        hidden: true,
        accept: '.csv,text/csv',
        onChange: (e) => {
          upload(e.target.files[0]);
          e.target.value = '';
        },
      }),
      btn('＋ 上传 CSV', () => picker.current.click(), dirty || !projectId, true),
    ),
    h(
      'div',
      { className: 'bar' },
      h(
        'select',
        {
          'aria-label': '打开图稿',
          value: doc?.id || '',
          disabled: dirty || !!busy,
          onChange: (e) => {
            const id = e.target.value;
            run('打开图稿', async () => show(await rpc({ op: 'read', id }), true));
          },
        },
        h('option', { value: '', disabled: true }, '项目图稿 · ' + list.length),
        options(list.map((f) => [f.id, f.name + ' · v' + f.revision])),
      ),
      doc &&
        btn(
          '重新打开',
          () => run('打开图稿', async () => show(await rpc({ op: 'read', id: doc.id }), true)),
          dirty,
        ),
      doc && h('small', null, doc.rows + ' 行 · ' + doc.header.length + ' 列'),
      h('span', { style: { flex: 1 } }),
      doc &&
        h(
          'select',
          {
            'aria-label': '导出格式',
            'data-plot-guide': 'panel-export',
            value: fmt,
            onChange: (e) => format(e.target.value),
          },
          options(['png', 'pdf', 'svg', 'tiff'].map((v) => [v, v.toUpperCase()])),
        ),
      doc &&
        btn(
          '导出 v' + doc.revision,
          () =>
            run('生成导出文件', async () =>
              download(await rpc({ ...current, op: 'export', format: fmt }), doc.name),
            ),
          dirty,
          true,
        ),
    ),
    h(
      'div',
      { 'aria-live': 'polite', className: error ? 'err' : 'note' },
      error ||
        busy ||
        (dirty ? '精修尚未应用，画布显示已保存版本。请应用或取消后再继续。' : doc?.preview.warning),
    ),
    !doc
      ? h(
          'div',
          { className: 'empty', 'data-plot-guide': 'panel-empty' },
          h('strong', null, projectId ? '从实验数据开始' : '请先选择项目'),
          h('p', null, 'UTF-8 CSV · 首行为列名 · 2–13 列纯数字 · 最大 2 MiB'),
          h('p', null, '默认用首列作 X，其余列作 Y。上传后可让 AI 重新选列、设定图型与配色。'),
          btn('选择数据文件', () => picker.current.click(), !projectId, true),
        )
      : h(
          'div',
          { className: 'layout' },
          h(
            'nav',
            { className: 'objects', 'aria-label': '图形对象' },
            h('strong', null, '图形对象'),
            btn('整张图', () => select(''), false, !target),
            h('small', null, '文字与图例'),
            ...Array.from(names, ([key, label]) =>
              h(
                'button',
                {
                  key,
                  type: 'button',
                  disabled: !!busy,
                  'aria-pressed': target === key,
                  className: target === key ? 'accent' : '',
                  onClick: () => select(key),
                },
                label,
              ),
            ),
            h('small', null, '数据系列 · ' + draft.series.length),
            ...draft.series.map((s) =>
              h(
                'button',
                {
                  key: s.id,
                  type: 'button',
                  disabled: !!busy,
                  'aria-pressed': target === s.id,
                  onClick: () => select(s.id),
                  className: target === s.id ? 'accent' : '',
                  title: 'Y · ' + doc.header[s.y],
                },
                h('i', { style: { background: s.color } }),
                s.label,
              ),
            ),
          ),
          h(
            'section',
            null,
            h(PlotCanvas, { key: doc.id + ':' + doc.revision, doc, draft, setDraft, target, select, busy }),
            h(
              'div',
              { className: 'ai', 'data-plot-guide': 'panel-ai' },
              h('strong', null, target ? '仅修改 · ' + objectName : 'AI · 整张图'),
              h('textarea', {
                value: prompt,
                disabled: !!busy,
                maxLength: 1200,
                onChange: (e) => type(e.target.value),
                placeholder: names.has(target)
                  ? '例如，字号改为 12 pt'
                  : selected
                    ? '例如，改成橙色散点，点径 5 pt'
                    : doc.revision === 1
                      ? '例如，以 ' + doc.header[0] + ' 为 X，仅画 ' + doc.header[1] + '，使用蓝色点线图'
                      : '例如，反转 X 轴并隐藏网格',
              }),
              h(
                'div',
                { className: 'bar' },
                h('small', null, '默认模型接收指令、列名与图表设置，不上传数据行。'),
                btn(
                  target ? 'AI 局部修改' : doc.revision === 1 ? 'AI 绘图' : 'AI 修改',
                  ai,
                  dirty || !prompt.trim(),
                  true,
                ),
              ),
            ),
          ),
          h(
            'fieldset',
            { disabled: !!busy },
            h('strong', null, '精修 · ' + (objectName || '整张图')),
            selected
              ? h('small', null, 'Y · ' + doc.header[selected.y])
              : !target && h('small', null, 'X · ' + doc.header[draft.x]),
            ...(names.has(target)
              ? objectFields()
              : selected
                ? [
                    field('系列名', 'label'),
                    field('图型', 'kind', 'select'),
                    field('颜色', 'color', 'color'),
                    selected.kind !== 'scatter' &&
                      field('线宽 pt', 'width', 'number', { min: 0.25, max: 8, step: 0.25 }),
                    selected.kind !== 'line' && field('点径 pt', 'size', 'number', { min: 1, max: 18 }),
                  ]
                : [
                    field('标题', 'title'),
                    field('X 轴', 'xlabel'),
                    field('Y 轴', 'ylabel'),
                    field('显示网格', 'grid', 'checkbox'),
                    field('反转 X 轴', 'reverse', 'checkbox'),
                    field('显示图例', 'legend', 'checkbox'),
                    draft.legend && h('small', null, '拖动画布中的图例或文字，应用后更新。'),
                  ]),
            h(
              'div',
              { className: 'bar' },
              btn(
                '取消',
                () => {
                  setDraft(doc.spec);
                  warn('');
                },
                !dirty,
              ),
              btn('应用精修', save, !dirty, true),
            ),
            h('small', null, '点击画布或对象列表选择。重叠时可按系列名选取。'),
          ),
        ),
  );
}
