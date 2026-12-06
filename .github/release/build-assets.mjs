import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GITLAB_PROJECT_ID = '10060';
export const GITLAB_ARTIFACT_BASE = `https://git.ustc.edu.cn/api/v4/projects/${GITLAB_PROJECT_ID}/packages/generic/ibm-lab-tokenworks-plugins`;
export const GITHUB_ARTIFACT_BASE = 'https://github.com/cyx1874cyx/ibm-lab-tokenworks-plugins/releases/download';

export const SUBPLUGIN_REGISTRY = Object.freeze({
  literature: Object.freeze({
    id: 'literature',
    dir: 'ibm-lab-literature',
    package: '@ibm-lab/literature',
    tgzPrefix: 'ibm-lab-literature',
    label: '文献阅读子插件',
    title: 'Literature',
  }),
  reagents: Object.freeze({
    id: 'reagents',
    dir: 'ibm-lab-reagents',
    package: '@ibm-lab/reagents',
    tgzPrefix: 'ibm-lab-reagents',
    label: '试剂管理子插件',
    title: 'Reagents',
  }),
  nmr: Object.freeze({
    id: 'nmr',
    dir: 'ibm-lab-nmr',
    package: '@ibm-lab/nmr',
    tgzPrefix: 'ibm-lab-nmr',
    label: '核磁解析子插件',
    title: 'NMR',
  }),
  plotting: Object.freeze({
    id: 'plotting',
    dir: 'ibm-lab-plotting',
    package: '@ibm-lab/plotting',
    tgzPrefix: 'ibm-lab-plotting',
    label: '科研绘图子插件',
    title: 'Plotting',
  }),
});

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function inferMotherChannel(version) {
  return /(?:^|[-.])preview(?:[-.]|$)/i.test(String(version ?? '')) ? 'preview' : 'rc';
}

export function compareSemver(left, right) {
  const parse = (raw) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(String(raw ?? '').trim());
    if (!match) return null;
    return {
      core: [Number(match[1]), Number(match[2]), Number(match[3])],
      pre: match[4] ? match[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
    };
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return String(left ?? '').localeCompare(String(right ?? ''));
  for (let i = 0; i < 3; i += 1) {
    if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i += 1) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    if (a.pre[i] === b.pre[i]) continue;
    const aNum = typeof a.pre[i] === 'number';
    const bNum = typeof b.pre[i] === 'number';
    if (aNum && bNum) return a.pre[i] - b.pre[i];
    if (aNum) return -1;
    if (bNum) return 1;
    return String(a.pre[i]).localeCompare(String(b.pre[i]));
  }
  return 0;
}

export function parseSubpluginIds(value, registry = SUBPLUGIN_REGISTRY) {
  const ids = [...new Set(String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean))];
  for (const id of ids) {
    if (!registry[id]) throw new Error(`不支持的子插件标识: ${id}`);
  }
  return ids;
}

/**
 * Resolve an optional `dsh-lab-agent` peer range to the inclusive min / max
 * compatibility window written into the subplugin catalogs.
 *
 * `max` is inclusive in the host installer, so `< X` is represented as `X-0`.
 * Union ranges select the branch that contains the current mother version.
 */
export function motherCompatFromPeer(peerRange, motherVersion) {
  const raw = String(peerRange ?? '').trim();
  if (!raw || raw === '*') return undefined;
  for (const branch of raw.split('||').map((item) => item.trim()).filter(Boolean)) {
    if (branch === '*') return undefined;
    let min;
    let minInclusive = true;
    let max;
    let maxInclusive = false;
    for (const token of branch.split(/\s+/).filter(Boolean)) {
      const match = /^(>=|>|<=|<)\s*(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(token);
      if (!match) throw new Error(`不支持的 peer 范围片段: ${token}（${raw}）`);
      const [, operator, version] = match;
      if (operator === '>=' || operator === '>') {
        if (min === undefined || compareSemver(version, min) > 0) {
          min = version;
          minInclusive = operator === '>=';
        }
      } else if (max === undefined || compareSemver(version, max) < 0) {
        max = version;
        maxInclusive = operator === '<=';
      }
    }
    if (min === undefined) throw new Error(`peer 范围缺少下界: ${branch}（${raw}）`);
    const minOk = minInclusive
      ? compareSemver(motherVersion, min) >= 0
      : compareSemver(motherVersion, min) > 0;
    const maxOk = max === undefined
      ? true
      : maxInclusive
        ? compareSemver(motherVersion, max) <= 0
        : compareSemver(motherVersion, max) < 0;
    if (minOk && maxOk) {
      return { min, ...(max === undefined ? {} : { max: maxInclusive ? max : `${max}-0` }) };
    }
  }
  throw new Error(`母包版本 ${motherVersion} 不满足子插件 peer 范围 ${raw}`);
}

function readPeerRange(spec) {
  try {
    const pkg = JSON.parse(readFileSync(join(spec.dir, 'package.json'), 'utf8'));
    return pkg.peerDependencies?.['dsh-lab-agent'];
  } catch {
    return undefined;
  }
}

function mergeLatestPluginEntry(existingEntry, nextEntry) {
  if (existingEntry?.version && compareSemver(existingEntry.version, nextEntry.version) > 0) {
    return existingEntry;
  }
  return nextEntry;
}

export function extractReleaseSection(markdown, version) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => line.startsWith(`## ${version}`));
  if (start === -1) throw new Error(`未找到版本 ${version} 的发布说明小节`);
  const next = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines.slice(start, next === -1 ? lines.length : next).join('\n').trim();
}

export function releaseSummary(section) {
  const paragraphs = section
    .split('\n')
    .slice(1)
    .join('\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) throw new Error('发布说明小节缺少摘要段落');
  return paragraphs[0].replace(/\s+/g, ' ');
}

function resolveNotes(notesMarkdown, version, { allowDefault = false, defaultHeading, defaultSummary } = {}) {
  try {
    const section = extractReleaseSection(notesMarkdown ?? '', version);
    return { section, summary: releaseSummary(section) };
  } catch (error) {
    if (!allowDefault) throw error;
    const summary = defaultSummary || `版本 ${version} 自动构建发布。`;
    const section = `## ${defaultHeading || version}\n\n${summary}`;
    return { section, summary };
  }
}

function artifactUrls(packageVersionKey, tag, file) {
  return [
    { id: 'ustc', url: `${GITLAB_ARTIFACT_BASE}/${packageVersionKey}/${file}` },
    { id: 'github', url: `${GITHUB_ARTIFACT_BASE}/${tag}/${file}` },
  ];
}

function artifactEntry(packageVersionKey, tag, file, meta) {
  return artifactUrls(packageVersionKey, tag, file).map((source) => ({ ...source, size: meta.size, sha256: meta.sha256 }));
}

function normalizeSubpluginItems({ subplugins, literature, literatureFile }) {
  const items = [];
  const seen = new Set();
  for (const raw of Array.isArray(subplugins) ? subplugins : []) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id ?? '').trim();
    const spec = SUBPLUGIN_REGISTRY[id];
    if (!spec) throw new Error(`不支持的子插件标识: ${id}`);
    if (!raw.version || !raw.file) throw new Error(`子插件 ${id} 缺少 version 或 file`);
    if (seen.has(id)) throw new Error(`重复的子插件标识: ${id}`);
    seen.add(id);
    items.push({
      id,
      package: raw.package || spec.package,
      tgzPrefix: spec.tgzPrefix,
      label: spec.label,
      title: spec.title,
      version: String(raw.version),
      file: String(raw.file),
      peerRange: raw.peerRange ? String(raw.peerRange) : readPeerRange(spec),
    });
  }
  if (literature && literatureFile && !seen.has('literature')) {
    const spec = SUBPLUGIN_REGISTRY.literature;
    items.push({
      id: 'literature',
      package: spec.package,
      tgzPrefix: spec.tgzPrefix,
      label: spec.label,
      title: spec.title,
      version: String(literature),
      file: String(literatureFile),
      peerRange: readPeerRange(spec),
    });
  }
  return items;
}

export function buildAssets(options) {
  const {
    mother,
    literature,
    extension,
    tag,
    previous,
    baseRc,
    channel: explicitChannel,
    hostMin,
    publishedAt,
    motherFile,
    literatureFile,
    extensionFile,
    notesMarkdown,
    existingCatalog,
    subplugins,
  } = options;

  const expect = (file, name) => {
    if (basename(file) !== name) throw new Error(`产物 ${file} 应为 ${name}`);
  };
  const meta = (file) => ({ size: readFileSync(file).length, sha256: sha256File(file) });
  const subpluginItems = normalizeSubpluginItems({ subplugins, literature, literatureFile });

  // 模式 A：仅子插件独立发布（与母插件版本解耦）
  if (!mother) {
    if (subpluginItems.length === 0) {
      throw new Error('子插件独立发布至少需要提供一个子插件产物');
    }
    const primary = subpluginItems[0];
    const packageKey = subpluginItems.length === 1
      ? `${primary.id}-${primary.version}`
      : `subplugins-${tag || Date.now()}`;
    const releaseTag = tag || `${primary.id}-v${primary.version}-tokenworks`;
    const notesKey = subpluginItems.length === 1 ? `${primary.id}-${primary.version}` : releaseTag;
    const defaultHeading = subpluginItems.length === 1
      ? `${primary.package} ${primary.version}`
      : `子插件更新 (${subpluginItems.map((item) => `${item.id}@${item.version}`).join(', ')})`;
    const defaultSummary = subpluginItems.length === 1
      ? `${primary.label} ${primary.package} 独立更新至 ${primary.version}。`
      : `子插件独立更新：${subpluginItems.map((item) => `${item.package} ${item.version}`).join('、')}。`;

    const { section } = resolveNotes(notesMarkdown, notesKey, {
      allowDefault: true,
      defaultHeading,
      defaultSummary,
    });

    const latestPlugins = { ...(existingCatalog?.plugins ?? {}) };
    const releasePlugins = {};
    const checksumPairs = [];

    for (const item of subpluginItems) {
      const tgzName = `${item.tgzPrefix}-${item.version}.tgz`;
      expect(item.file, tgzName);
      const itemMeta = meta(item.file);
      const nextEntry = {
        package: item.package,
        version: item.version,
        sources: artifactUrls(packageKey, releaseTag, tgzName),
      };
      latestPlugins[item.id] = mergeLatestPluginEntry(existingCatalog?.plugins?.[item.id], nextEntry);
      releasePlugins[item.id] = {
        package: item.package,
        version: item.version,
        sources: [{ id: 'release', url: `./${tgzName}` }],
      };
      checksumPairs.push([tgzName, itemMeta.sha256]);
    }

    const latestCatalog = { schema: 1, plugins: latestPlugins };
    const subpluginsCatalog = { schema: 1, plugins: releasePlugins };
    const subpluginsContent = `${JSON.stringify(subpluginsCatalog, null, 2)}\n`;
    checksumPairs.push(['subplugins.catalog.json', createHash('sha256').update(subpluginsContent).digest('hex')]);
    const checksums = checksumPairs.sort(([a], [b]) => a.localeCompare(b)).map(([name, hash]) => `${hash}  ${name}`).join('\n');

    return {
      'catalogs/latest.json': `${JSON.stringify(latestCatalog, null, 2)}\n`,
      'subplugins.catalog.json': subpluginsContent,
      'SHA256SUMS.txt': `${checksums}\n`,
      'release-body.md': `# ${releaseTag}\n\n${section}\n`,
    };
  }

  // 模式 B / C：母插件发布（rc 或 preview 通道），子插件可选随发或完全解耦跳过
  const channel = explicitChannel ?? inferMotherChannel(mother);
  if (channel !== 'rc' && channel !== 'preview') throw new Error(`不支持的母插件发布通道: ${channel}`);

  const motherName = `dsh-lab-agent-${mother}.tgz`;
  const extensionName = `ibm-literature-capture-edge-${extension}.zip`;
  expect(motherFile, motherName);
  expect(extensionFile, extensionName);

  const { section, summary } = resolveNotes(notesMarkdown, mother, {
    allowDefault: channel === 'preview',
    defaultHeading: `${mother} Preview 预览更新`,
    defaultSummary: `母插件 Preview 预览通道更新至 ${mother}。`,
  });

  const motherMeta = meta(motherFile);
  const extensionMeta = meta(extensionFile);

  const motherCatalog = {
    schema: 1,
    channel,
    package: 'dsh-lab-agent',
    version: mother,
    publishedAt,
    host: { min: hostMin },
    mandatory: false,
    rollbackTo: previous,
    ...(channel === 'preview' && baseRc ? { baseRc } : {}),
    notes: summary,
    modes: {
      profile: {
        package: 'dsh-lab-agent',
        artifacts: artifactEntry(mother, tag, motherName, motherMeta),
      },
    },
    extension: {
      version: extension,
      artifacts: artifactEntry(mother, tag, extensionName, extensionMeta),
    },
  };

  const checksumPairs = [
    [motherName, motherMeta.sha256],
    [extensionName, extensionMeta.sha256],
  ];
  const outputs = {
    [`mother/${channel}.json`]: `${JSON.stringify(motherCatalog, null, 2)}\n`,
    'release-body.md': `# ${tag}\n\n${section}\n`,
  };

  if (subpluginItems.length > 0) {
    const perMotherPlugins = { ...(existingCatalog?.plugins ?? {}) };
    const latestPlugins = { ...(existingCatalog?.plugins ?? {}) };
    const releasePlugins = {};

    for (const item of subpluginItems) {
      const tgzName = `${item.tgzPrefix}-${item.version}.tgz`;
      expect(item.file, tgzName);
      const itemMeta = meta(item.file);
      const motherCompat = motherCompatFromPeer(item.peerRange, mother);
      if (!motherCompat?.min) {
        throw new Error(`子插件 ${item.id} 缺少可用的 dsh-lab-agent peer 范围，不能写入 mother 兼容断言`);
      }
      const nextEntry = {
        package: item.package,
        version: item.version,
        mother: motherCompat,
        sources: artifactUrls(mother, tag, tgzName),
      };
      perMotherPlugins[item.id] = nextEntry;
      latestPlugins[item.id] = mergeLatestPluginEntry(existingCatalog?.plugins?.[item.id], nextEntry);
      releasePlugins[item.id] = {
        package: item.package,
        version: item.version,
        mother: motherCompat,
        sources: [{ id: 'release', url: `./${tgzName}` }],
      };
      checksumPairs.push([tgzName, itemMeta.sha256]);
    }

    const subpluginsCatalog = { schema: 1, plugins: releasePlugins };
    const subpluginsContent = `${JSON.stringify(subpluginsCatalog, null, 2)}\n`;
    checksumPairs.push(['subplugins.catalog.json', createHash('sha256').update(subpluginsContent).digest('hex')]);
    outputs['catalogs/latest.json'] = `${JSON.stringify({ schema: 1, plugins: latestPlugins }, null, 2)}\n`;
    outputs[`catalogs/${mother}.json`] = `${JSON.stringify({ schema: 1, plugins: perMotherPlugins }, null, 2)}\n`;
    outputs['subplugins.catalog.json'] = subpluginsContent;
  } else if (existingCatalog?.plugins && Object.keys(existingCatalog.plugins).length > 0) {
    outputs[`catalogs/${mother}.json`] = `${JSON.stringify({ schema: 1, plugins: existingCatalog.plugins }, null, 2)}\n`;
  }

  const checksums = checksumPairs.sort(([a], [b]) => a.localeCompare(b)).map(([name, hash]) => `${hash}  ${name}`).join('\n');
  outputs['SHA256SUMS.txt'] = `${checksums}\n`;
  return outputs;
}

export function writeAssets(outDir, assets) {
  for (const [relative, content] of Object.entries(assets)) {
    const target = join(outDir, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    if (!key?.startsWith('--') || argv[index + 1] === undefined) throw new Error(`参数格式错误: ${key}`);
    args[key.slice(2)] = argv[index + 1];
  }
  return args;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.mode || (args.mother ? 'mother' : 'subplugins');
  const existingCatalog = args['existing-catalog'] && existsSync(args['existing-catalog'])
    ? JSON.parse(readFileSync(args['existing-catalog'], 'utf8'))
    : undefined;
  const subplugins = args['subplugins-json'] && existsSync(args['subplugins-json'])
    ? JSON.parse(readFileSync(args['subplugins-json'], 'utf8'))
    : undefined;

  if (mode === 'subplugins') {
    for (const name of ['tag', 'out']) {
      if (!args[name]) throw new Error(`缺少参数 --${name}`);
    }
    if (!subplugins && (!args.literature || !args['literature-file'])) {
      throw new Error('缺少参数 --subplugins-json 或 --literature / --literature-file');
    }
    const assets = buildAssets({
      subplugins,
      literature: args.literature,
      literatureFile: args['literature-file'],
      tag: args.tag,
      publishedAt: new Date(args['published-at'] ?? Date.now()).toISOString(),
      notesMarkdown: args.notes && existsSync(args.notes) ? readFileSync(args.notes, 'utf8') : '',
      existingCatalog,
    });
    writeAssets(args.out, assets);
    console.log(`已生成: ${Object.keys(assets).join(', ')}`);
  } else {
    for (const name of ['mother', 'extension', 'tag', 'previous', 'host-min', 'mother-file', 'extension-file', 'out']) {
      if (!args[name]) throw new Error(`缺少参数 --${name}`);
    }
    const assets = buildAssets({
      mother: args.mother,
      channel: args.channel,
      baseRc: args['base-rc'],
      subplugins,
      literature: args.literature || undefined,
      literatureFile: args['literature-file'] || undefined,
      extension: args.extension,
      tag: args.tag,
      previous: args.previous,
      hostMin: args['host-min'],
      publishedAt: new Date(args['published-at'] ?? Date.now()).toISOString(),
      motherFile: args['mother-file'],
      extensionFile: args['extension-file'],
      notesMarkdown: args.notes && existsSync(args.notes) ? readFileSync(args.notes, 'utf8') : '',
      existingCatalog,
    });
    writeAssets(args.out, assets);
    console.log(`已生成: ${Object.keys(assets).join(', ')}`);
  }
}
