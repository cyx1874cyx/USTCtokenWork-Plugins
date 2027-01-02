import { useState } from 'react';
import { h } from 'dsh-lab-agent/client-sdk';

export function OriginExport({ current, name, rpc, run, btn, download, busy }) {
  const [check, setCheck] = useState(null);
  const [file, setFile] = useState(null);
  const [source, consent] = useState(false);
  const [snapshot, accept] = useState(false);
  function inspect() {
    run('正在检查 Origin 环境和图形支持范围', async () => {
      setCheck(null);
      setFile(null);
      consent(false);
      accept(false);
      setCheck(await rpc({ ...current, op: 'originCheck' }));
    });
  }
  function build() {
    run('正在生成 OPJU、重开并验证数据联动', async () => {
      setFile(null);
      const result = await rpc({
        ...current,
        op: 'origin',
        includeSource: source,
        allowSnapshot: snapshot,
      });
      setFile(result);
      consent(false);
      accept(false);
      download(result, name);
    });
  }
  const box = (label, checked, change) =>
    h(
      'label',
      null,
      h('input', {
        type: 'checkbox',
        checked,
        disabled: !!busy,
        onChange: (e) => change(e.target.checked),
      }),
      label,
    );
  const mm = (n) => (n == null ? '未测' : n + ' mm');
  const v = file?.visual,
    p = file?.integrity;
  return h(
    'section',
    { className: 'bundle' },
    h('strong', null, 'Origin 可编辑工程 · v' + current.revision + ' '),
    btn(check ? '重新检查' : '检查兼容性', inspect),
    check &&
      h(
        'div',
        null,
        check.problem && h('p', { className: 'err' }, check.problem),
        ...[
          ['native', '原生'],
          ['snapshot', '快照'],
          ['unsupported', '暂不支持'],
        ].map(
          ([key, title]) =>
            check[key].length > 0 && h('p', { key }, h('b', null, title + '　'), check[key].join('；')),
        ),
        !check.problem &&
          !check.unsupported.length &&
          h(
            'div',
            null,
            h(
              'p',
              null,
              '在源表末尾追加完整行时请保持 X 顺序和柱图间距。轴范围固定，超出范围后需调整坐标轴。',
            ),
            box('确认导出完整数值工作表，含隐藏列和分析排除行。', source, consent),
            check.snapshot.length > 0 &&
              box('接受静态快照，修改源数据后需返回 Python 重新计算。', snapshot, accept),
            btn('生成并下载 OPJU', build, !source || (check.snapshot.length > 0 && !snapshot), true),
          ),
      ),
    file &&
      h(
        'div',
        { 'aria-live': 'polite' },
        h(
          'p',
          null,
          '工程完整性　',
          p.books + ' 张表 · ' + p.plots + ' 条曲线 · 数值和 Y 列绑定已核对 · ',
          p.linked ? '逐列改值和重开验证通过' : '有曲线改值或重开未验证通过，请复核',
          p.appended.length > 0 && ' · ' + p.appended.length + ' 个面板已验证追加一行',
          p.errors > 0 && ' · ' + p.errors + ' 组误差棒',
          p.bands > 0 && ' · ' + p.bands + ' 条置信带',
          p.recalculated.length > 0 &&
            ' · ' +
              p.recalculated.length +
              ' 条计算曲线已核对，最大绝对误差 ' +
              Math.max(...p.recalculated.map((item) => item.maxAbsError)).toExponential(2),
        ),
        h(
          'p',
          null,
          '视觉对照　彩色轮廓 RMSE ' +
            mm(v.contourRmseMm) +
            '，最大 ' +
            mm(v.contourMaxMm) +
            '，未测颜色 ' +
            v.unmeasuredColors +
            ' 组。可匹配字符最大偏差 ' +
            mm(v.glyphMaxMm) +
            '，缺失或多出 ' +
            (v.missingGlyphs + v.extraGlyphs) +
            ' 个字符，无法解码 ' +
            v.unreadableGlyphs +
            ' 个。请对照 PDF 复核。',
        ),
        v.spacingRatio != null &&
          Math.abs(v.spacingRatio - 1) > 0.15 &&
          h(
            'p',
            { className: 'err' },
            'Origin 回读 PDF 字距约为 Python 的 ' +
              v.spacingRatio +
              ' 倍，请核对文字是否越界。建议用 Python PDF 交稿。',
          ),
        file.outline &&
          h(
            'p',
            null,
            '跨设备 PDF 将文字转为矢量轮廓，无法搜索文字。整页像素平均绝对误差（归一化）从 ' +
              v.pageError +
              ' 变为 ' +
              v.outlineError +
              '。' +
              (v.preferOutline ? '此版更接近 Python 原图。' : '建议优先使用原始回读 PDF。'),
          ),
        file.outline &&
          btn('跨设备 PDF', () =>
            download({ ...current, format: 'origin.outline.pdf', base64: file.outline }, name),
          ),
        v.pageScaleCorrection &&
          h('p', { className: 'err' }, '检测到 Origin 整页缩放异常，建议用 Python PDF 交稿。'),
        file.display &&
          h('p', null, '显示校正 PDF 的整页误差从 ' + v.pageError +
            ' 降到 ' + v.displayError + '。' + (v.displayMapped ? '此副本也补充了中文字符映射。' : '') +
            (v.dashPaths ? '使用 Origin 连续路径重新绘制了 ' + v.dashPaths + ' 处虚线（含图例）。' : '') +
            (v.deviceFactors ? '已校正页面比例舍入误差。' : '') +
            (v.mediaTrimPt?.some(n => n > 0) ? '页面尺寸已对齐 Python 原图。' : '') +
            (v.phasePaths ? '已对齐 ' + v.phasePaths + ' 条虚线路径的末端相位。' : '') +
            (v.errorStems ? '已按原端帽位置连接 ' + v.errorStems + ' 条误差棒。' : '') +
            '工程和原生导出保持原样。'),
        file.display &&
          btn(v.displayMapped ? '显示校正 PDF（含中文映射）' : '显示校正 PDF', () =>
            download({ ...current, format: 'origin.display.pdf', base64: file.display }, name),
          ),
        file.searchable &&
          btn('补全中文映射的 PDF', () =>
            download({ ...current, format: 'origin.unicode.pdf', base64: file.searchable }, name),
          ),
        btn('再次下载工程', () => download(file, name)),
        btn('重开后的 PDF', () => download({ ...current, format: 'origin.pdf', base64: file.pdf }, name)),
        btn('验证报告', () =>
          download(
            {
              ...current,
              format: 'origin.json',
              base64: btoa(
                Array.from(
                  new TextEncoder().encode(
                    JSON.stringify(
                      { ...current, capabilities: file.capabilities, visual: v, integrity: p },
                      null,
                      2,
                    ),
                  ),
                  (c) => String.fromCharCode(c),
                ).join(''),
              ),
            },
            name,
          ),
        ),
      ),
  );
}
