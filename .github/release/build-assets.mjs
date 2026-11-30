import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GITLAB_PROJECT_ID = '10060';
export const GITLAB_ARTIFACT_BASE = `https://git.ustc.edu.cn/api/v4/projects/${GITLAB_PROJECT_ID}/packages/generic/ibm-lab-tokenworks-plugins`;
export const GITHUB_ARTIFACT_BASE = 'https://github.com/cyx1874cyx/ibm-lab-tokenworks-plugins/releases/download';

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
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

function artifactUrls(mother, tag, file) {
  return [
    { id: 'ustc', url: `${GITLAB_ARTIFACT_BASE}/${mother}/${file}` },
    { id: 'github', url: `${GITHUB_ARTIFACT_BASE}/${tag}/${file}` },
  ];
}

function artifactEntry(mother, tag, file, meta) {
  return artifactUrls(mother, tag, file).map((source) => ({ ...source, size: meta.size, sha256: meta.sha256 }));
}

export function buildAssets(options) {
  const { mother, literature, extension, tag, previous, hostMin, publishedAt, motherFile, literatureFile, extensionFile, notesMarkdown } = options;

  const expect = (file, name) => {
    if (basename(file) !== name) throw new Error(`产物 ${file} 应为 ${name}`);
  };
  expect(motherFile, `dsh-lab-agent-${mother}.tgz`);
  expect(literatureFile, `ibm-lab-literature-${literature}.tgz`);
  expect(extensionFile, `ibm-literature-capture-edge-${extension}.zip`);

  const section = extractReleaseSection(notesMarkdown, mother);
  const summary = releaseSummary(section);

  const meta = (file) => ({ size: readFileSync(file).length, sha256: sha256File(file) });
  const motherMeta = meta(motherFile);
  const literatureMeta = meta(literatureFile);
  const extensionMeta = meta(extensionFile);

  const motherName = `dsh-lab-agent-${mother}.tgz`;
  const literatureName = `ibm-lab-literature-${literature}.tgz`;
  const extensionName = `ibm-literature-capture-edge-${extension}.zip`;

  const rc = {
    schema: 1,
    channel: 'rc',
    package: 'dsh-lab-agent',
    version: mother,
    publishedAt,
    host: { min: hostMin },
    mandatory: false,
    rollbackTo: previous,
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

  const catalog = {
    schema: 1,
    plugins: {
      literature: {
        package: '@ibm-lab/literature',
        version: literature,
        sources: artifactUrls(mother, tag, literatureName),
      },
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
    [motherName, motherMeta.sha256],
    [literatureName, literatureMeta.sha256],
    [extensionName, extensionMeta.sha256],
    ['subplugins.catalog.json', createHash('sha256').update(subpluginsContent).digest('hex')],
  ].sort(([a], [b]) => a.localeCompare(b)).map(([name, hash]) => `${hash}  ${name}`).join('\n');

  return {
    'mother/rc.json': `${JSON.stringify(rc, null, 2)}\n`,
    [`catalogs/${mother}.json`]: `${JSON.stringify(catalog, null, 2)}\n`,
    'subplugins.catalog.json': subpluginsContent,
    'SHA256SUMS.txt': `${checksums}\n`,
    'release-body.md': `# ${tag}\n\n${section}\n`,
  };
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
  const required = ['mother', 'literature', 'extension', 'tag', 'previous', 'host-min', 'mother-file', 'literature-file', 'extension-file'];
  for (const name of required) {
    if (!args[name]) throw new Error(`缺少参数 --${name}`);
  }
  const assets = buildAssets({
    mother: args.mother,
    literature: args.literature,
    extension: args.extension,
    tag: args.tag,
    previous: args.previous,
    hostMin: args['host-min'],
    publishedAt: new Date(args['published-at'] ?? Date.now()).toISOString(),
    motherFile: args['mother-file'],
    literatureFile: args['literature-file'],
    extensionFile: args['extension-file'],
    notesMarkdown: readFileSync(args.notes, 'utf8'),
  });
  writeAssets(args.out, assets);
  console.log(`已生成: ${Object.keys(assets).join(', ')}`);
}
