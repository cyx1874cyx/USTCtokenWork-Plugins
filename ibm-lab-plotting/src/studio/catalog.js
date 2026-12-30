// Shared by the workbench, command validator and Python render adapter.
export const formats = ['png', 'pdf', 'svg', 'tiff'];
function chart(label, line, points, errorY, limit = 50000) {
  return { label, line, points, errorY, limit, exports: formats };
}
export const charts = {
  line: chart('折线', true, false, true),
  scatter: chart('散点', false, true, true),
  linePoints: chart('点线', true, true, true),
  step: chart('阶梯', true, false, false),
  area: chart('面积', true, false, false),
  bar: chart('分组柱状', false, false, true, 500),
};
export const strokes = { solid: '实线', dashed: '虚线', dotted: '点线', dashdot: '点划线' };
export const palettes = {
  classic: { name: '经典', colors: ['#176b8a', '#dc6330', '#258368', '#7952b3', '#c44574', '#8d700f'] },
  accessible: {
    name: '蓝橙对比',
    colors: ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#222222'],
  },
  cool: { name: '蓝绿渐变', colors: ['#183653', '#145580', '#11768c', '#198876', '#59a367', '#85b45c'] },
  gray: { name: '灰阶', colors: ['#181818', '#565656', '#939393', '#303030', '#737373', '#adadad'] },
};
export const templates = {
  standard: { name: '常规', mm: [203.2, 127], title: 12, font: 10, tick: 10, line: 1.6, point: 4 },
  single: { name: '期刊单栏', mm: [85, 60], title: 9, font: 8, tick: 7, line: 1, point: 3 },
  double: { name: '期刊双栏', mm: [180, 110], title: 11, font: 9, tick: 8, line: 1.3, point: 4 },
};
export function errorColumns(series) {
  return new Set(series.map((s) => s.errorY).filter((n) => n != null));
}
export function visible(series) {
  const errors = errorColumns(series);
  return series.filter((s) => !errors.has(s.y));
}
export function applyTemplate(spec, template) {
  const t = templates[template];
  return {
    ...spec,
    template,
    titleSize: t.title,
    xlabelSize: t.font,
    ylabelSize: t.font,
    legendSize: t.font,
    series: spec.series.map((s) => ({ ...s, width: t.line, size: t.point })),
  };
}
export function applyPalette(spec, palette) {
  const { colors } = palettes[palette];
  const errors = errorColumns(spec.series);
  let i = 0;
  return {
    ...spec,
    series: spec.series.map((s) => (errors.has(s.y) ? s : { ...s, color: colors[i++ % colors.length] })),
  };
}
export function renderSpec(spec, rows, format) {
  const series = visible(spec.series);
  for (const s of series) {
    const chart = charts[s.kind];
    if (rows > chart.limit) throw Error(chart.label + '图每系列最多 ' + chart.limit + ' 行，请减少数据量');
    if (format !== 'preview' && !chart.exports.includes(format)) throw Error('该图型不支持所选格式');
  }
  const paper = templates[spec.template ?? 'standard'];
  return { ...spec, series, mm: paper.mm, tickSize: paper.tick };
}
