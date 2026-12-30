import { useEffect, useState, useRef } from 'react';
import { AnalysisEditor, Results, prepareSeries } from './analysis.js';
import { NewSheet, SheetEditor, Quality } from './panels.js';
import { Review, Versions } from './review.js';
import {
  charts,
  strokes,
  palettes,
  templates,
  formats,
  applyPalette,
  applyTemplate,
  errorColumns,
} from '../../../src/studio/catalog.js';
import { OriginExport } from './origin.js';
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
  const [candidate, review] = useState(null),
    [page, versions] = useState(null);
  const [includeSource, authorize] = useState(false);
  const retry = useRef(null);
  const locked = useRef(false),
    picker = useRef(null);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(doc.spec);
  const rpc = (request) => call('plot_studio', { request: { ...request, projectId } });
  const [creating, createMode] = useState(false);
  const sources = list.filter((s) => s.kind !== 'sheet');
  const blocked = dirty || !!candidate || !!page || creating;
  function create(name, spec) {
    run('绘制组图', async () => {
      const result = await rpc({ op: 'compose', id: crypto.randomUUID(), name, spec });
      createMode(false);
      show(result, true);
    });
  }
  function layout() {
    run('应用排版', async () => show(await command({ ...current, op: 'layout', spec: draft })));
  }
  // Reuse the same command ID on a retry after an interrupted response.
  async function command(request) {
    const key = JSON.stringify(request);
    if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() };
    const result = await rpc({ ...request, requestId: retry.current.id });
    retry.current = null;
    return result;
  }
  const current = { id: doc?.id, revision: doc?.revision };
  const selected = draft?.series?.find((s) => s.id === target);
  const errors = errorColumns(draft?.series ?? []);
  const chart = selected && charts[selected.kind];
  const usedFor = selected ? draft.series.filter((s) => s.errorY === selected.y) : [];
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
    authorize(false);
    if (!reset && target && !names.has(target) && !next.spec.series?.some((s) => s.id === target))
      select('');
    review(null);
    versions(null);
    retry.current = null;
    update({ doc: next, draft: next.spec });
    if (reset) {
      select('');
      type('');
    }
    setList((items) =>
      [next, ...items.filter((x) => x.id !== next.id)].map(({ id, name, revision, kind }) => ({
        kind,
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
      series: series.map(prepareSeries),
    };
    for (const { analysis: a } of patch.series) {
      if (
        a?.exclude?.length &&
        (!a.reason?.trim() ||
          a.exclude.some((i) => i < 1 || i > doc.rows) ||
          a.exclude.length > 100 ||
          new Set(a.exclude).size !== a.exclude.length)
      ) {
        warn('请填写排除理由和有效数据行号，以逗号分隔，最多 100 条且不能重复。');
        return;
      }
      if (a?.window && (!(a.window % 2 === 1) || a.window < 3 || a.window > 501)) {
        warn('平滑窗口应为 0 或 3–501 的奇数');
        return;
      }
    }
    run('应用精修', async () => show(await command({ ...current, op: 'edit', patch })));
  }
  function ai() {
    run('AI 正在生成预览', async () =>
      review(
        await command({ ...current, op: 'propose', instruction: prompt, ...(target ? { target } : {}) }),
      ),
    );
  }
  function accept() {
    const request = candidate.proposalId
      ? { op: 'confirm', proposalId: candidate.proposalId }
      : { op: 'restore', source: candidate.source, previewHash: candidate.previewHash };
    run('正在保存', async () => {
      show(await command({ ...current, ...request }));
      type('');
    });
  }
  function cancel() {
    if (candidate.proposalId) {
      rpc({ ...current, op: 'discard', proposalId: candidate.proposalId }).catch(() => {});
    }
    review(null);
    warn('');
  }
  function navigate(op) {
    run(op === 'undo' ? '正在撤销' : '正在重做', async () => show(await command({ ...current, op })));
  }
  function history() {
    run('读取版本历史', async () => {
      const result = await rpc({
        ...current,
        op: 'history',
        ...(page ? { before: page.entries.at(-1).revision } : {}),
      });
      versions({ ...result, entries: [...(page?.entries ?? []), ...result.entries] });
    });
  }
  function inspect(source) {
    run('正在读取历史图稿', async () => review(await rpc({ ...current, op: 'inspect', source })));
  }
  const btn = (label, onClick, disabled = false, active = false) =>
    h(
      'button',
      { type: 'button', onClick, disabled: !!busy || disabled, className: active ? 'accent' : '' },
      label,
    );
  const options = (items) => items.map(([value, label]) => h('option', { key: value, value }, label));
  function field(name, key, kind = 'text', extra = {}) {
    const local = ['label', 'kind', 'color', 'width', 'size', 'stroke'].includes(key);
    const value =
      (local ? selected : draft)[key] ??
      (key === 'stroke' ? 'solid' : undefined) ??
      (key.endsWith('Size') ? (key === 'titleSize' ? 12 : 10) : 0);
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
            options(
              key === 'stroke'
                ? Object.entries(strokes)
                : Object.entries(charts)
                    .filter(
                      ([kind, v]) =>
                        (selected.errorY == null || v.errorY) &&
                        !(kind === 'bar' && (selected.analysis?.degree || selected.analysis?.window)),
                    )
                    .map(([id, v]) => [id, v.label]),
            ),
          )
        : h('input', { type: kind, ...attrs }),
    );
  }
  const objectName = names.get(target) || selected?.label;
  function errorField() {
    const choices = doc.header
      .map((name, i) => [i, name])
      .filter(
        ([i]) =>
          i !== draft.x && i !== selected.y && !draft.series.some((s) => s.y === i && s.errorY != null),
      );
    if (!choices.length) return null;
    return h(
      'label',
      null,
      '± Y 误差',
      h(
        'select',
        {
          value: selected.errorY ?? '',
          onChange: (e) => {
            const errorY = e.target.value === '' ? null : Number(e.target.value);
            setDraft({
              ...draft,
              series: draft.series.map((s) => (s === selected ? { ...s, errorY } : s)),
            });
          },
        },
        options([['', '无'], ...choices]),
      ),
    );
  }
  function themes() {
    const id = draft.template ?? 'standard',
      paper = templates[id];
    return h(
      'div',
      { className: 'themes' },
      h(
        'label',
        null,
        '版式',
        h(
          'select',
          { value: id, onChange: (e) => setDraft(applyTemplate(draft, e.target.value)) },
          options(Object.entries(templates).map(([id, t]) => [id, t.name])),
        ),
      ),
      h('small', null, paper.mm.join(' × ') + ' mm · 切换会调整字号、线宽与点径'),
      h('strong', null, '系列配色'),
      ...Object.entries(palettes).map(([id, p]) =>
        h(
          'button',
          { key: id, type: 'button', onClick: () => setDraft(applyPalette(draft, id)) },
          p.name,
          h('span', null, ...p.colors.map((c) => h('i', { key: c, style: { background: c } }))),
        ),
      ),
      h('small', null, '按系列顺序应用，颜色不足时循环。'),
    );
  }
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
      btn(
        '新建组图',
        () =>
          run('读取项目单图', async () => {
            setList((await rpc({ op: 'list' })).figures);
            createMode(true);
          }),
        blocked || !projectId,
      ),
      btn('＋ 上传 CSV', () => picker.current.click(), blocked || !projectId, true),
    ),
    h(
      'div',
      { className: 'bar' },
      h(
        'select',
        {
          'aria-label': '打开图稿',
          value: doc?.id || '',
          disabled: blocked || !!busy,
          onChange: (e) => {
            const id = e.target.value;
            run('打开图稿', async () => show(await rpc({ op: 'read', id }), true));
          },
        },
        h('option', { value: '', disabled: true }, '项目图稿 · ' + list.length),
        options(
          list.map((f) => [f.id, (f.kind === 'sheet' ? '[组图] ' : '') + f.name + ' · v' + f.revision]),
        ),
      ),
      doc &&
        btn(
          '重新打开',
          () =>
            run('打开图稿', async () => {
              setList((await rpc({ op: 'list' })).figures);
              show(await rpc({ op: 'read', id: doc.id }), true);
            }),
          dirty || creating,
        ),
      doc && !creating && !page && !candidate && btn('撤销', () => navigate('undo'), dirty || !doc.canUndo),
      doc && !creating && !page && !candidate && btn('重做', () => navigate('redo'), dirty || !doc.canRedo),
      doc && !creating && !page && !candidate && btn('版本历史', history, dirty),
      doc &&
        h(
          'small',
          null,
          doc.kind === 'sheet'
            ? doc.spec.panels.length + ' 个面板'
            : doc.rows + ' 行 · ' + doc.header.length + ' 列',
        ),
      h('span', { style: { flex: 1 } }),
      doc &&
        h(
          'select',
          {
            'aria-label': '导出格式',
            'data-plot-guide': 'panel-export',
            value: fmt,
            disabled: !!busy,
            onChange: (e) => {
              authorize(false);
              format(e.target.value);
            },
          },
          options([
            ...formats.map((v) => [v, v.toUpperCase()]),
            ['zip', '可复现工程 ZIP'],
            ['opju', 'Origin 工程 OPJU'],
          ]),
        ),
      doc &&
        fmt !== 'opju' &&
        btn(
          '导出 v' + doc.revision,
          () =>
            run('生成导出文件', async () => {
              const file = await rpc(
                fmt === 'zip'
                  ? { ...current, op: 'bundle', includeSource }
                  : { ...current, op: 'export', format: fmt },
              );
              download(file, doc.name);
              authorize(false);
            }),
          blocked || (fmt === 'zip' && !includeSource),
          true,
        ),
    ),
    doc &&
      fmt === 'opju' &&
      !blocked &&
      h(OriginExport, {
        key: doc.id + ':' + doc.revision,
        current,
        name: doc.name,
        rpc,
        run,
        btn,
        download,
        busy,
      }),
    doc && fmt === 'opju' && blocked && h('small', null, '请先完成编辑并返回已保存图稿'),
    doc &&
      fmt === 'zip' &&
      !blocked &&
      h(
        'label',
        { className: 'bundle' },
        h('input', {
          type: 'checkbox',
          disabled: !!busy,
          checked: includeSource,
          onChange: (e) => authorize(e.target.checked),
        }),
        '确认导出 v' +
          doc.revision +
          ' 的完整 CSV（含隐藏列和排除行）、排除理由、分析表、图稿、环境清单及复现脚本。外发前请核对分享范围。',
      ),
    h(
      'div',
      { 'aria-live': 'polite', className: error ? 'err' : 'note' },
      error ||
        busy ||
        (dirty ? '精修尚未应用，画布显示已保存版本。请应用或取消后再继续。' : doc?.preview.warning),
    ),
    creating
      ? h(NewSheet, {
          sources,
          busy: !!busy,
          create,
          cancel: () => {
            createMode(false);
            warn('');
          },
        })
      : candidate
        ? h(Review, { doc, candidate, btn, accept, cancel })
        : page
          ? h(Versions, {
              doc,
              page,
              btn,
              inspect,
              more: history,
              close: () => {
                warn('');
                versions(null);
              },
            })
          : !doc
            ? h(
                'div',
                { className: 'empty', 'data-plot-guide': 'panel-empty' },
                h('strong', null, projectId ? '从实验数据开始' : '请先选择项目'),
                h('p', null, 'UTF-8 CSV · 首行为列名 · 2–13 列纯数字 · 最大 2 MiB'),
                h('p', null, '默认用首列作 X，其余列作 Y。上传后可让 AI 重新选列、设定图型与配色。'),
                btn('选择数据文件', () => picker.current.click(), !projectId, true),
              )
            : doc.kind === 'sheet'
              ? h(SheetEditor, {
                  key: doc.id,
                  doc,
                  draft,
                  setDraft,
                  sources,
                  save: layout,
                  busy: !!busy,
                  dirty,
                  btn,
                  cancel: () => {
                    setDraft(doc.spec);
                    warn('');
                  },
                })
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
                        errors.has(s.y) ? s.label + ' · 误差列' : s.label,
                      ),
                    ),
                  ),
                  h(
                    'section',
                    null,
                    h(PlotCanvas, {
                      key: doc.id + ':' + doc.revision,
                      doc,
                      draft,
                      setDraft,
                      target,
                      select,
                      busy,
                    }),
                    h(Quality, { preview: doc.preview }),
                    h(Results, { spec: doc.spec, preview: doc.preview }),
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
                            : doc.canPlan
                              ? '例如，以 ' +
                                doc.header[0] +
                                ' 为 X，仅画 ' +
                                doc.header[1] +
                                '，使用蓝色点线图'
                              : '例如，反转 X 轴并隐藏网格',
                      }),
                      h(
                        'div',
                        { className: 'bar' },
                        h(
                          'small',
                          null,
                          '先预览，确认后保存。模型接收指令、列名与图表设置，不上传数据行。',
                        ),
                        btn(
                          target ? 'AI 局部修改' : doc.canPlan ? 'AI 绘图' : 'AI 修改',
                          ai,
                          dirty || !!usedFor.length || !prompt.trim(),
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
                      : usedFor.length
                        ? [
                            h(
                              'small',
                              null,
                              '该列用作 ' +
                                usedFor.map((s) => s.label).join('、') +
                                ' 的对称误差，不单独绘制。请在对应系列中解除绑定。',
                            ),
                          ]
                        : selected
                          ? [
                              field('系列名', 'label'),
                              field('图型', 'kind', 'select'),
                              field('颜色', 'color', 'color'),
                              chart.line && field('线型', 'stroke', 'select'),
                              chart.line &&
                                field('线宽 pt', 'width', 'number', { min: 0.25, max: 8, step: 0.25 }),
                              chart.errorY && errorField(),
                              chart.errorY && h('small', null, '误差列按非负数读取，绑定后不再单独绘制。'),
                              selected.kind === 'bar' &&
                                h('small', null, '相同 X 的多个柱系列自动分组，每系列最多 500 行。'),
                              chart.points && field('点径 pt', 'size', 'number', { min: 1, max: 18 }),
                              h(AnalysisEditor, {
                                series: selected,
                                update: (analysis) =>
                                  setDraft({
                                    ...draft,
                                    series: draft.series.map((s) =>
                                      s === selected ? { ...s, analysis } : s,
                                    ),
                                  }),
                              }),
                            ]
                          : [
                              themes(),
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
