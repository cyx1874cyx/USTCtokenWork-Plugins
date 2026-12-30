import { link, lstat, mkdir, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { change, createSpec, id, promptFor, requestSchema, validate } from './domain.js';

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
function summary(data, state) {
  return {
    id: data.id,
    name: data.name,
    header: data.header,
    rows: data.rows,
    spec: state.spec,
    revision: state.revision,
  };
}

export function studio({ workspace, worker, ask }) {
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
    function render(spec, columns, format = 'preview') {
      return worker.execute({ op: 'draw', spec, columns, format });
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
      const first = { spec, revision: 1 };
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
    if (
      data.id !== req.id ||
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
    const current = await head(sub);
    const state = current === 1 ? data.first : await version(sub, current);
    if (state.revision !== current) throw Error('工程版本无效');
    const spec = validate(state.spec, data.header);
    if (req.op === 'read') return { ...summary(data, state), preview: await render(spec, data.columns) };
    const fingerprint = digest(req);
    if (req.revision !== current) {
      if (req.requestId && req.revision < current) {
        const saved = await version(sub, req.revision + 1);
        if (saved.requestId === req.requestId && saved.fingerprint === fingerprint) {
          return { ...summary(data, state), preview: await render(spec, data.columns), replayed: true };
        }
      }
      throw Error('REVISION_CONFLICT · 图稿已变化，请重新打开后修改');
    }
    if (req.op === 'export') {
      const result = await render(spec, data.columns, req.format);
      return { revision: current, base64: result.base64, format: req.format };
    }
    let next;
    if (req.op === 'edit') next = change(spec, req.patch, null, data.header);
    else {
      const first = current === 1 && !req.target;
      const suggestion = await ask(promptFor(req, data.header, spec, first));
      if (typeof suggestion?.error === 'string') throw Error(suggestion.error.slice(0, 160));
      try {
        next = first
          ? createSpec(data.header, data.name, suggestion)
          : change(spec, suggestion, req.target, data.header);
      } catch {
        throw Error('AI 返回的修改不符合图表约束，未改变原图。请明确列名、目标和样式。');
      }
    }
    const preview = await render(next, data.columns);
    const saved = { spec: next, revision: current + 1, requestId: req.requestId, fingerprint };
    await commit(sub, versionFile(saved.revision), saved);
    return { ...summary(data, saved), preview };
  };
}
