import { link, lstat, mkdir, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { renderSpec } from '../../src/studio/catalog.js';
import { sheet, change, changeAI, createSpec, id, promptFor, requestSchema, validate } from './domain.js';

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function directory(base, name) {
  const dir = join(base, name);
  await mkdir(dir, { recursive: false }).catch((e) => {
    if (e.code !== 'EEXIST') throw e;
  });
  const stat = await lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('图稿存储目录异常');
  return dir;
}
async function load(file, limit) {
  const stat = await lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw Error('工程文件异常');
  return JSON.parse(await readFile(file, 'utf8'));
}
// A completed file becomes visible atomically. A competing writer cannot overwrite it.
async function commit(dir, file, value) {
  const tmp = join(dir, randomUUID() + '.tmp');
  await writeFile(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  try {
    await link(tmp, join(dir, file));
  } catch (e) {
    if (e.code === 'EEXIST') throw Error('REVISION_CONFLICT · 图稿已变化，请重新打开后修改');
    throw e;
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
function checkSource(data, figureId) {
  if (
    data.id !== figureId ||
    typeof data.name !== 'string' ||
    data.name.length > 100 ||
    !Array.isArray(data.header) ||
    data.header.length < 2 ||
    data.header.length > 13 ||
    !data.header.every((h) => typeof h === 'string' && h.length <= 160) ||
    !Number.isInteger(data.rows) ||
    data.rows < 2 ||
    data.rows > 50000 ||
    !Array.isArray(data.columns) ||
    data.columns.length !== data.header.length ||
    !data.columns.every((c) => Array.isArray(c) && c.length === data.rows && c.every(Number.isFinite))
  )
    throw Error('工程标识或数据无效');
}
const versionFile = (n) => 'r' + n + '.json';
async function head(dir) {
  let latest = 1;
  for (const f of await readdir(dir)) {
    if (/^r[1-9]\d{0,8}\.json$/.test(f)) latest = Math.max(latest, Number(f.slice(1, -5)));
  }
  return latest;
}
async function version(dir, n) {
  if (n === 1) return (await load(join(dir, 'source.json'), 16 * 1024 ** 2)).first;
  return load(join(dir, versionFile(n)), 65536);
}
// A cursor points to the edit being displayed. A redo link points to the
// immutable state before an undo, which also holds the rest of the redo chain.
const cursor = (state) => state.cursor ?? state.revision;
function summary(data, state) {
  return {
    id: data.id,
    name: data.name,
    kind: data.kind ?? 'single',
    header: data.header ?? [],
    rows: data.rows ?? 0,
    spec: state.spec,
    revision: state.revision,
    canUndo: cursor(state) > 1,
    canRedo: !!state.redo,
    canPlan: cursor(state) === 1 || state.canPlan === true,
  };
}

const conflict = () => Error('REVISION_CONFLICT · 图稿已变化，请重新打开后修改');
const previewHash = (spec, preview) => digest([spec, preview.base64, preview.analysis]);
const expired = () => Error('预览已失效，请重新生成后确认');
export function studio({ workspace, worker, ask, origin }) {
  // Retain only validated settings, never raw model messages or image buffers.
  const proposals = new Map();
  const inflight = new Map();
  return async (input) => {
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) throw Error('请求参数无效，请检查文件大小、颜色、数值和文本');
    const req = parsed.data;
    const root = await realpath(await workspace(req.projectId));
    const dir = await directory(await directory(root, '.ibm-figures-v1'), digest(req.projectId));
    if (req.op === 'list') {
      const figures = [];
      for (const f of await readdir(dir, { withFileTypes: true })) {
        if (!f.isDirectory() || !id.safeParse(f.name).success) continue;
        const sub = join(dir, f.name);
        try {
          const meta = await load(join(sub, 'meta.json'), 2048);
          figures.push({
            id: f.name,
            kind: meta.kind === 'sheet' ? 'sheet' : 'single',
            name: String(meta.name).slice(0, 100),
            created: Number(meta.created) || 0,
            revision: await head(sub),
          });
        } catch (e) {
          if (e.code !== 'ENOENT') throw e;
        }
      }
      return { figures: figures.sort((a, b) => b.created - a.created) };
    }
    const sub = join(dir, req.id);
    async function sheetInput(layout, format, withData = false) {
      const panels = [],
        columns = [],
        sources = [];
      let cells = 0;
      for (const ref of layout.panels) {
        const folder = join(dir, ref.id);
        const stat = await lstat(folder);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('无效面板来源');
        const source = await load(join(folder, 'source.json'), 16 * 1024 ** 2);
        if (source.kind === 'sheet') throw Error('不能嵌套组图');
        checkSource(source, ref.id);
        cells += source.rows * source.header.length;
        if (cells > 1800000) throw Error('组图总数据量超过 180 万个数值，请减少面板或数据量');
        const pinned = ref.revision === 1 ? source.first : await version(folder, ref.revision);
        if (pinned.revision !== ref.revision) throw Error('来源版本不匹配');
        const item = validate(pinned.spec, source.header);
        panels.push({
          ...ref,
          plan: renderSpec(item, source.rows, format),
          name: source.name,
          analysisHash: pinned.analysisHash,
        });
        columns.push(source.columns);
        if (withData) sources.push({ text: source.text, header: source.header });
      }
      return { spec: { ...layout, panels }, columns, ...(withData ? { sources } : {}) };
    }
    async function render(spec, columns, format = 'preview') {
      if (spec.kind === 'sheet') {
        const input = await sheetInput(spec, format);
        const result = await worker.execute({ op: 'draw', ...input, format });
        input.spec.panels.forEach((panel, i) => {
          if (!panel.analysisHash) return;
          const prefix = 'p' + (i + 1) + '-';
          const report = Object.fromEntries(
            Object.entries(result.analysis)
              .filter(([key]) => key.startsWith(prefix))
              .map(([key, value]) => [key.slice(prefix.length), value]),
          );
          if (digest(report) !== panel.analysisHash)
            throw Error('面板 ' + (i + 1) + ' 的分析结果与来源版本不一致，请核对分析环境');
        });
        return result;
      }
      return worker.execute({
        op: 'draw',
        spec: renderSpec(spec, columns[0].length, format),
        columns,
        format,
      });
    }
    if (req.op === 'compose') {
      const preview = await render(req.spec);
      const first = {
        revision: 1,
        spec: req.spec,
        kind: 'compose',
        time: Date.now(),
        analysisHash: digest(preview.analysis ?? {}),
      };
      const data = { id: req.id, kind: 'sheet', name: req.name, first };
      await mkdir(sub);
      await commit(sub, 'source.json', data);
      await commit(sub, 'meta.json', { name: req.name, created: first.time, kind: 'sheet' });
      return { ...summary(data, first), preview };
    }
    if (req.op === 'upload') {
      if (Buffer.byteLength(req.text) > 2 * 1024 ** 2) throw Error('CSV 上限 2 MiB');
      const { header, columns } = await worker.execute({ op: 'parse', text: req.text });
      const spec = createSpec(header, req.name);
      let preview;
      try {
        preview = await render(spec, columns);
      } catch (error) {
        if (!error.message.startsWith('图例过大')) throw error;
        spec.legend = false;
        preview = await render(spec, columns);
        preview.warning = '图例过大已隐藏，请缩短系列名再显示。';
      }
      await mkdir(sub);
      const first = { spec, revision: 1, time: Date.now() };
      const data = {
        id: req.id,
        name: req.name,
        rows: columns[0].length,
        header,
        columns,
        text: req.text,
        first,
      };
      await commit(sub, 'source.json', data);
      await commit(sub, 'meta.json', { name: req.name, created: Date.now() });
      return { ...summary(data, first), preview };
    }
    const stat = await lstat(sub);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('无法访问该图稿');
    const data = await load(join(sub, 'source.json'), 16 * 1024 ** 2);
    const group = data.kind === 'sheet';
    if (group) {
      if (data.id !== req.id || typeof data.name !== 'string') throw Error('组图文件无效');
      if (['edit', 'confirm', 'propose'].includes(req.op)) throw Error('请在源图稿中修改单图');
    } else {
      checkSource(data, req.id);
      if (req.op === 'layout') throw Error('请选择组图');
    }
    const validateState = (value) => (group ? sheet.parse(value) : validate(value, data.header));
    const current = await head(sub);
    const state = current === 1 ? data.first : await version(sub, current);
    if (state.revision !== current) throw Error('工程版本无效');
    const spec = validateState(state.spec);
    async function currentView() {
      const preview = await render(spec, data.columns);
      if (state.analysisHash && state.analysisHash !== digest(preview.analysis)) {
        preview.warning = '重算结果与已保存版本不同，请核对分析环境。当前图稿暂不可导出。';
      }
      return { ...summary(data, state), preview };
    }
    if (req.op === 'read') return currentView();
    const fingerprint = digest(req);
    const scoped = (token) => digest([sub, req.revision, token]);
    // The user approves an individual rendering, not a reusable generation request.
    const proposalKey =
      req.proposalId && [...proposals].find(([, p]) => p.scope === scoped(req.proposalId))?.[0];
    if (req.op === 'discard') {
      proposals.delete(proposalKey);
      return { discarded: true };
    }
    async function snapshot(n) {
      if (!Number.isSafeInteger(n) || n < 1 || n > current) throw Error('无效历史版本');
      const item = n === 1 ? data.first : await version(sub, n);
      if (item.revision !== n) throw Error('工程版本无效');
      return item;
    }
    if (req.revision !== current) {
      if (req.requestId && req.revision < current) {
        const saved = await version(sub, req.revision + 1);
        if (saved.requestId === req.requestId && saved.fingerprint === fingerprint) {
          return { ...(await currentView()), replayed: true };
        }
      }
      throw Error('REVISION_CONFLICT · 图稿已变化，请重新打开后修改');
    }
    if (req.op === 'originCheck' || req.op === 'origin') {
      const input = group ? await sheetInput(spec, 'pdf', true) : null;
      const tables = input?.columns ?? [data.columns];
      const headers = input?.sources.map((s) => s.header) ?? [data.header];
      const { analysis, capabilities, layout, base64 } = await worker.execute({
        op: 'originPlan',
        spec: input?.spec ?? renderSpec(spec, data.rows, 'pdf'),
        columns: input?.columns ?? data.columns,
        headers,
      });
      if (state.analysisHash && state.analysisHash !== digest(analysis))
        throw Error('计算结果与已保存版本不一致，无法导出工程');
      if (req.op === 'originCheck') {
        const { problem } = await origin.execute({ op: 'probe' });
        return { revision: current, ...capabilities, problem };
      }
      if (capabilities.unsupported.length) throw Error(capabilities.unsupported.join('；'));
      if (capabilities.snapshot.length && !req.allowSnapshot) throw Error('请确认接受静态快照');
      const file = await origin.execute({ op: 'build', layout, tables, headers, base64 });
      const expected = layout.layers.flatMap((layer) =>
        layer.plots.filter((p) => p.rule).map((p) => p.rule.mode),
      );
      const { recalculated: checked, errors, errorChecks, bands, appended } = file.integrity;
      const plots = layout.layers.flatMap((layer) => layer.plots);
      if (
        errors !== plots.filter((p) => p.error != null).length ||
        errorChecks?.length !== errors ||
        bands !== plots.filter((p) => p.band).length ||
        appended?.length !== layout.layers.filter((layer) => layer.append).length ||
        [...errorChecks, ...appended].some(
          (item) => !Number.isSafeInteger(item.changedPixels) || item.changedPixels < 0,
        )
      )
        throw Error('误差棒、置信带或追加行验证报告不完整，请重新导出');
      if (
        checked.length !== expected.length ||
        checked.filter((item) => item.band).length !== plots.filter((p) => p.rule?.band).length ||
        checked.some((item) => !Number.isFinite(item.maxAbsError) || item.maxAbsError < 0) ||
        digest(checked.map((item) => item.method).sort()) !== digest(expected.sort())
      )
        throw Error('自动重算验证报告不完整，请重新导出');
      return { revision: current, format: 'opju', ...file, capabilities };
    }
    if (req.op === 'bundle') {
      const result = await worker.execute({
        op: 'bundle',
        ...(group
          ? await sheetInput(spec, 'png', true)
          : {
              spec: renderSpec(spec, data.rows, 'png'),
              columns: data.columns,
              header: data.header,
              text: data.text,
            }),
        document: spec,
        revision: current,
      });
      if (state.analysisHash && state.analysisHash !== digest(result.analysis))
        throw Error('计算结果与已保存版本不一致，无法导出工程');
      return { revision: current, format: 'zip', base64: result.base64 };
    }
    if (req.op === 'export') {
      const result = await render(spec, data.columns, req.format);
      if (state.analysisHash && state.analysisHash !== digest(result.analysis))
        throw Error('计算结果与已保存版本不一致，请核对分析环境');
      return { revision: current, base64: result.base64, format: req.format };
    }
    if (req.op === 'history') {
      const end = Math.min(current, (req.before ?? current + 1) - 1);
      const entries = [];
      for (let n = end; n > 0 && n > end - 20; n--) {
        const s = await snapshot(n);
        entries.push({
          revision: n,
          kind: s.kind ?? (n === 1 ? 'upload' : 'legacy'),
          time: s.time ?? null,
          source: s.source ?? null,
        });
      }
      return { entries, more: end > 20 };
    }
    if (req.op === 'inspect' || req.op === 'restore') {
      if (req.source >= current) throw Error('请选择较早版本');
    }
    if (req.op === 'propose') {
      const key = scoped(req.requestId);
      async function propose() {
        let entry = proposals.get(key);
        if (entry && entry.expires <= Date.now()) {
          proposals.delete(key);
          entry = null;
        }
        if (entry && entry.fingerprint !== fingerprint) throw Error('预览请求标识已使用');
        let next = entry?.spec;
        if (!entry) {
          const first = summary(data, state).canPlan && !req.target;
          const suggestion = await ask(promptFor(req, data.header, spec, first));
          if (typeof suggestion?.error === 'string') throw Error(suggestion.error.slice(0, 160));
          try {
            next = first
              ? createSpec(data.header, data.name, suggestion)
              : changeAI(spec, suggestion, req.target, data.header);
          } catch {
            throw Error('AI 返回的修改不符合图表约束，未改变原图。请明确列名、目标和样式。');
          }
        }
        const preview = await render(next, data.columns);
        if ((await head(sub)) !== current) throw conflict();
        const hash = previewHash(next, preview);
        if (entry && entry.hash !== hash) throw expired();
        if (!entry) {
          while (proposals.size >= 64) proposals.delete(proposals.keys().next().value);
          const proposalId = randomUUID();
          entry = {
            proposalId,
            scope: scoped(proposalId),
            fingerprint,
            hash,
            spec: next,
            expires: Date.now() + 15 * 60 * 1000,
          };
          proposals.set(key, entry);
        }
        return { proposalId: entry.proposalId, revision: current, spec: next, preview };
      }
      const running = inflight.get(key);
      if (running) {
        if (running.fingerprint !== fingerprint) throw Error('预览请求标识已使用');
        return running.task;
      }
      const task = propose().finally(() => inflight.delete(key));
      inflight.set(key, { fingerprint, task });
      return task;
    }
    let next, expected;
    const meta = { parent: cursor(state), kind: req.op, time: Date.now() };
    if (req.op === 'layout') {
      if (req.spec.panels.length !== spec.panels.length) throw Error('改变面板数量请新建组图');
      if (digest(req.spec) === digest(spec)) throw Error('版式没有变化');
      next = req.spec;
    } else if (req.op === 'edit') next = change(spec, req.patch, null, data.header);
    else if (req.op === 'confirm') {
      const proposal = proposals.get(proposalKey);
      if (!proposal || proposal.expires <= Date.now()) throw expired();
      next = validate(proposal.spec, data.header);
      expected = proposal.hash;
      meta.kind = 'ai';
    } else {
      let source;
      if (req.op === 'undo') {
        if (cursor(state) <= 1) throw Error('没有可撤销的操作');
        const edit = await snapshot(cursor(state));
        source = await snapshot(edit.parent ?? edit.revision - 1);
        meta.redo = current;
      } else if (req.op === 'redo') {
        if (!state.redo) throw Error('没有可重做的操作');
        source = await snapshot(state.redo);
        if (source.redo) meta.redo = source.redo;
      } else {
        source = await snapshot(req.source);
        expected = req.previewHash;
      }
      next = validateState(source.spec);
      if (req.op === 'inspect') {
        const preview = await render(next, data.columns);
        return {
          source: req.source,
          revision: current,
          spec: next,
          preview,
          previewHash: previewHash(next, preview),
        };
      }
      meta.source = source.revision;
      if (req.op !== 'restore') meta.cursor = cursor(source);
      meta.canPlan = summary(data, source).canPlan;
    }
    const preview = await render(next, data.columns);
    if (expected && expected !== previewHash(next, preview)) throw expired();
    if (req.op === 'confirm' && proposals.get(proposalKey)?.proposalId !== req.proposalId) throw expired();
    const saved = { ...meta, spec: next, revision: current + 1, requestId: req.requestId, fingerprint };
    if (preview.analysis && Object.keys(preview.analysis).length)
      saved.analysisHash = digest(preview.analysis);
    await commit(sub, versionFile(saved.revision), saved);
    if (req.op === 'confirm') proposals.delete(proposalKey);
    return { ...summary(data, saved), preview };
  };
}
