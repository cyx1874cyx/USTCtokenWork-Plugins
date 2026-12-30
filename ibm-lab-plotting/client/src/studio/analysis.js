import { h } from 'dsh-lab-agent/client-sdk';

const methods = ['描述统计', '线性拟合', '二次拟合'];
const number = (v) => (v == null ? '未定义' : String(Number(v.toPrecision(6))));

export function analysisText(a) {
  if (!a) return '未启用';
  return [
    methods[a.degree],
    a.window ? '移动平均 ' + a.window : '',
    a.degree && a.band !== false ? '95% 均值区间' : '',
    a.exclude?.length ? '排除行 ' + a.exclude.join(',') + ' · ' + a.reason : '',
    a.color,
  ]
    .filter(Boolean)
    .join(' / ');
}

export function prepareSeries({ y, ...series }) {
  const a = series.analysis;
  if (a && typeof a.exclude === 'string') {
    const text = a.exclude.trim();
    const exclude = text ? text.split(/[,，]/).map((n) => (/^\d+$/.test(n.trim()) ? Number(n) : 0)) : [];
    series.analysis = { ...a, exclude, reason: exclude.length ? (a.reason ?? '') : '' };
  }
  return { ...series, width: Number(series.width), size: Number(series.size) };
}

export function AnalysisEditor({ series, update }) {
  const a = series.analysis;
  const edit = (patch) => update({ ...a, ...patch });
  const bar = series.kind === 'bar';
  return h(
    'div',
    { className: 'analysis-fields' },
    h('strong', null, '数据分析'),
    h(
      'label',
      null,
      '方法',
      h(
        'select',
        {
          value: a?.degree ?? '',
          onChange: (e) => {
            const value = e.target.value;
            update(value === '' ? null : { version: 1, ...a, degree: Number(value) });
          },
        },
        h('option', { value: '' }, '不分析'),
        ...methods.slice(0, bar ? 1 : 3).map((name, i) => h('option', { key: i, value: i }, name)),
      ),
    ),
    a &&
      !bar &&
      h(
        'label',
        null,
        '平滑窗口',
        h('input', {
          type: 'number',
          min: 0,
          max: 501,
          value: a.window ?? 0,
          onChange: (e) => edit({ window: Number(e.target.value) }),
        }),
      ),
    a && !bar && h('small', null, '0 关闭，或填 3–501 的奇数。居中移动平均仅用于对照。'),
    !!a?.degree &&
      h(
        'label',
        null,
        '95% 均值区间',
        h('input', {
          type: 'checkbox',
          checked: a.band !== false,
          onChange: (e) => edit({ band: e.target.checked }),
        }),
      ),
    !!(a?.degree || a?.window) &&
      h(
        'label',
        null,
        '分析线色',
        h('input', {
          type: 'color',
          value: a.color ?? series.color,
          onChange: (e) => edit({ color: e.target.value }),
        }),
      ),
    a &&
      h(
        'label',
        null,
        '排除行',
        h('input', {
          type: 'text',
          placeholder: '如 2,5',
          value: Array.isArray(a.exclude) ? a.exclude.join(',') : (a.exclude ?? ''),
          onChange: (e) => edit({ exclude: e.target.value }),
        }),
      ),
    !!a?.exclude?.length &&
      h(
        'label',
        null,
        '理由',
        h('input', {
          type: 'text',
          maxLength: 100,
          required: true,
          value: a.reason ?? '',
          onChange: (e) => edit({ reason: e.target.value }),
        }),
      ),
    a && h('small', null, '首条数据为 1，不计表头和空行。排除仅影响分析，原始点仍会绘制。'),
    !!a?.degree && h('small', null, '拟合使用未平滑的保留点，误差棒不参与加权。'),
  );
}

export function Results({ spec, preview }) {
  const reports = preview.analysis ?? {};
  if (!Object.keys(reports).length) return null;
  return h(
    'div',
    { className: 'results' },
    h('strong', null, '分析结果'),
    ...spec.series
      .filter((s) => reports[s.id])
      .map((s) => {
        const { stats, fit } = reports[s.id];
        const a = s.analysis;
        const [c, b, q] = fit?.coefficients ?? [];
        return h(
          'div',
          { className: 'series-result', key: s.id },
          h('strong', null, s.label + ' · ' + analysisText(a)),
          h(
            'div',
            null,
            'n = ' +
              stats.n +
              '　均值 ' +
              number(stats.mean) +
              '　样本标准差 ' +
              number(stats.sd) +
              '　范围 ' +
              number(stats.minimum) +
              ' 至 ' +
              number(stats.maximum),
          ),
          fit &&
            h(
              'code',
              null,
              'y = ' +
                number(c) +
                ' + (' +
                number(b) +
                ')x' +
                (q != null ? ' + (' + number(q) + ')x²' : ''),
            ),
          fit &&
            h(
              'div',
              null,
              'R² = ' + number(fit.r2) + '　RMSE = ' + number(fit.rmse) + '　残差自由度 ' + fit.df,
            ),
          fit && h('small', null, '未加权最小二乘法 · 系数保留 6 位有效数字，完整结果见工程包。'),
        );
      }),
  );
}
