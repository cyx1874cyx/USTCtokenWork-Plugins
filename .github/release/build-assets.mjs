import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GITLAB_PROJECT_ID = '10060';
export const GITLAB_ARTIFACT_BASE = `https://git.ustc.edu.cn/api/v4/projects/${GITLAB_PROJECT_ID}/packages/generic/ibm-lab-tokenworks-plugins`;
export const GITHUB_ARTIFACT_BASE = 'https://github.com/cyx1874cyx/ibm-lab-tokenworks-plugins/releases/download';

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
  } = options;

  const expect = (file, name) => {
    if (basename(file) !== name) throw new Error(`产物 ${file} 应为 ${name}`);
  };
  const meta = (file) => ({ size: readFileSync(file).length, sha256: sha256File(file) });

  // 模式 A：仅子插件独立发布（与母插件版本解耦）
  if (!mother) {
    if (!literature || !literatureFile) throw new Error('子插件独立发布需要提供 literature 与 literatureFile');
    const literatureName = `ibm-lab-literature-${literature}.tgz`;
    expect(literatureFile, literatureName);
    const literatureMeta = meta(literatureFile);
    const packageKey = `literature-${literature}`;
    const releaseTag = tag || `literature-v${literature}-tokenworks`;
    const { section } = resolveNotes(notesMarkdown, `literature-${literature}`, {
      allowDefault: true,
      defaultHeading: `@ibm-lab/literature ${literature}`,
      defaultSummary: `文献阅读子插件 @ibm-lab/literature 独立更新至 ${literature}。`,
    });

    const nextLiteratureEntry = {
      package: '@ibm-lab/literature',
      version: literature,
      sources: artifactUrls(packageKey, releaseTag, literatureName),
    };
    const latestCatalog = {
      schema: 1,
      plugins: {
        ...(existingCatalog?.plugins ?? {}),
        literature: mergeLatestPluginEntry(existingCatalog?.plugins?.literature, nextLiteratureEntry),
      },
    };
    const subpluginsCatalog = {
      schema: 1,
      plugins: {
        literature: {
          package: '@ibm-lab/literature',
          version: literature,
          sources: [{ id: 'release', url: `./${literatureName}` }],
        },
      },
    };
    const subpluginsContent = `${JSON.stringify(subpluginsCatalog, null, 2)}\n`;
    const checksums = [
      [literatureName, literatureMeta.sha256],
      ['subplugins.catalog.json', createHash('sha256').update(subpluginsContent).digest('hex')],
    ].sort(([a], [b]) => a.localeCompare(b)).map(([name, hash]) => `${hash}  ${name}`).join('\n');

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

  if (literature && literatureFile) {
    const literatureName = `ibm-lab-literature-${literature}.tgz`;
    expect(literatureFile, literatureName);
    const literatureMeta = meta(literatureFile);

    const nextLiteratureEntry = {
      package: '@ibm-lab/literature',
      version: literature,
      sources: artifactUrls(mother, tag, literatureName),
    };
    const catalog = {
      schema: 1,
      plugins: {
        ...(existingCatalog?.plugins ?? {}),
        literature: nextLiteratureEntry,
      },
    };
    const latestCatalog = {
      schema: 1,
      plugins: {
        ...(existingCatalog?.plugins ?? {}),
        literature: mergeLatestPluginEntry(existingCatalog?.plugins?.literature, nextLiteratureEntry),
      },
    };
    const subpluginsCatalog = {
      schema: 1,
      plugins: {
        literature: {
          package: '@ibm-lab/literature',
          version: literature,
          sources: [{ id: 'release', url: `./${literatureName}` }],
        },
      },
    };
    const subpluginsContent = `${JSON.stringify(subpluginsCatalog, null, 2)}\n`;
    checksumPairs.push(
      [literatureName, literatureMeta.sha256],
      ['subplugins.catalog.json', createHash('sha256').update(subpluginsContent).digest('hex')],
    );
    outputs['catalogs/latest.json'] = `${JSON.stringify(latestCatalog, null, 2)}\n`;
    outputs[`catalogs/${mother}.json`] = `${JSON.stringify(catalog, null, 2)}\n`;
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

  if (mode === 'subplugins') {
    for (const name of ['literature', 'literature-file', 'tag', 'out']) {
      if (!args[name]) throw new Error(`缺少参数 --${name}`);
    }
    const assets = buildAssets({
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
