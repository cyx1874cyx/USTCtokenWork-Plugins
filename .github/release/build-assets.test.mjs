import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildAssets, extractReleaseSection, inferMotherChannel, releaseSummary, sha256File } from './build-assets.mjs';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'release-assets-'));
  const motherFile = join(dir, 'dsh-lab-agent-0.8.0-rc.28.tgz');
  const literatureFile = join(dir, 'ibm-lab-literature-0.2.8.tgz');
  const extensionFile = join(dir, 'ibm-literature-capture-edge-0.11.0.zip');
  writeFileSync(motherFile, 'mother-package');
  writeFileSync(literatureFile, 'literature-package');
  writeFileSync(extensionFile, 'extension-package');
  const notesMarkdown = [
    '# 发布说明',
    '',
    '安装母包，重启宿主。',
    '',
    '## 0.8.0-rc.28 云端打包与双端发布',
    '',
    '母插件与文献子包仅版本号递增。',
    '',
    '- 由工作流构建。',
    '',
    '## 0.8.0-rc.27 保存与绑定修复',
    '',
    '旧版本说明。',
    '',
  ].join('\n');
  return { dir, motherFile, literatureFile, extensionFile, notesMarkdown };
}

function options(overrides = {}) {
  const data = fixture();
  return {
    mother: '0.8.0-rc.28',
    literature: '0.2.8',
    extension: '0.11.0',
    tag: 'v0.8.0-rc.28-tokenworks',
    previous: '0.8.0-rc.27',
    hostMin: '0.2.0-rc.1',
    publishedAt: '2026-11-30T00:00:00.000Z',
    motherFile: data.motherFile,
    literatureFile: data.literatureFile,
    extensionFile: data.extensionFile,
    notesMarkdown: data.notesMarkdown,
    ...overrides,
  };
}

test('提取版本小节并在下一个二级标题处结束', () => {
  const data = fixture();
  const section = extractReleaseSection(data.notesMarkdown, '0.8.0-rc.28');
  assert.match(section, /^## 0\.8\.0-rc\.28 云端打包与双端发布/);
  assert.match(section, /由工作流构建/);
  assert.doesNotMatch(section, /旧版本说明/);
  assert.throws(() => extractReleaseSection(data.notesMarkdown, '9.9.9'), /未找到版本/);
});

test('摘要取小节标题后的首个段落', () => {
  const data = fixture();
  assert.equal(releaseSummary(extractReleaseSection(data.notesMarkdown, '0.8.0-rc.28')), '母插件与文献子包仅版本号递增。');
});

test('生成双端目录、校验文件与发布正文', () => {
  const data = fixture();
  const assets = buildAssets(options());

  const rc = JSON.parse(assets['mother/rc.json']);
  assert.equal(rc.version, '0.8.0-rc.28');
  assert.equal(rc.rollbackTo, '0.8.0-rc.27');
  assert.equal(rc.notes, '母插件与文献子包仅版本号递增。');
  assert.deepEqual(rc.host, { min: '0.2.0-rc.1' });
  assert.deepEqual(rc.modes.profile.artifacts.map((item) => item.id), ['ustc', 'github']);
  assert.equal(rc.modes.profile.artifacts[0].size, Buffer.byteLength('mother-package'));
  assert.equal(rc.modes.profile.artifacts[0].sha256, sha256File(data.motherFile));
  assert.match(rc.modes.profile.artifacts[1].url, /releases\/download\/v0\.8\.0-rc\.28-tokenworks\/dsh-lab-agent-0\.8\.0-rc\.28\.tgz$/);
  assert.equal(rc.extension.version, '0.11.0');
  assert.match(rc.extension.artifacts[0].url, /packages\/generic\/ibm-lab-tokenworks-plugins\/0\.8\.0-rc\.28\/ibm-literature-capture-edge-0\.11\.0\.zip$/);

  const catalog = JSON.parse(assets['catalogs/0.8.0-rc.28.json']);
  assert.equal(catalog.plugins.literature.version, '0.2.8');
  assert.deepEqual(catalog.plugins.literature.sources.map((item) => item.id), ['ustc', 'github']);
  assert.equal(assets['catalogs/latest.json'], assets['catalogs/0.8.0-rc.28.json']);

  const subplugins = JSON.parse(assets['subplugins.catalog.json']);
  assert.deepEqual(subplugins.plugins.literature.sources, [{ id: 'release', url: './ibm-lab-literature-0.2.8.tgz' }]);

  const sums = assets['SHA256SUMS.txt'].trimEnd().split('\n');
  assert.equal(sums.length, 4);
  assert.deepEqual(sums.map((line) => line.split('  ')[1]), [
    'dsh-lab-agent-0.8.0-rc.28.tgz',
    'ibm-lab-literature-0.2.8.tgz',
    'ibm-literature-capture-edge-0.11.0.zip',
    'subplugins.catalog.json',
  ].sort());

  assert.match(assets['release-body.md'], /^# v0\.8\.0-rc\.28-tokenworks\n\n## 0\.8\.0-rc\.28/);
});

test('产物文件名与版本不符时报错', () => {
  assert.throws(() => buildAssets(options({ motherFile: options().literatureFile })), /dsh-lab-agent-0\.8\.0-rc\.28\.tgz/);
});

test('支持 preview 母插件独立发布（无需重建子插件、自动生成 preview 默认说明）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-preview-'));
  const motherFile = join(dir, 'dsh-lab-agent-0.8.0-preview.3.tgz');
  const extensionFile = join(dir, 'ibm-literature-capture-edge-0.11.0.zip');
  writeFileSync(motherFile, 'mother-preview-package');
  writeFileSync(extensionFile, 'extension-package');

  assert.equal(inferMotherChannel('0.8.0-preview.3'), 'preview');
  assert.equal(inferMotherChannel('0.8.0-rc.30'), 'rc');

  const existingCatalog = {
    schema: 1,
    plugins: {
      literature: {
        package: '@ibm-lab/literature',
        version: '0.2.10',
        sources: [{ id: 'github', url: 'https://example.com/ibm-lab-literature-0.2.10.tgz' }],
      },
    },
  };

  const assets = buildAssets({
    mother: '0.8.0-preview.3',
    baseRc: '0.8.0-rc.30',
    extension: '0.11.0',
    tag: 'v0.8.0-preview.3-tokenworks',
    previous: '0.8.0-preview.2',
    hostMin: '0.2.0-rc.1',
    publishedAt: '2026-12-02T08:00:00.000Z',
    motherFile,
    extensionFile,
    notesMarkdown: '# 发布说明\n',
    existingCatalog,
  });

  assert.equal(assets['mother/rc.json'], undefined);
  const preview = JSON.parse(assets['mother/preview.json']);
  assert.equal(preview.channel, 'preview');
  assert.equal(preview.version, '0.8.0-preview.3');
  assert.equal(preview.baseRc, '0.8.0-rc.30');
  assert.equal(preview.rollbackTo, '0.8.0-preview.2');
  assert.match(preview.notes, /Preview/);
  assert.equal(assets['catalogs/latest.json'], undefined);
  assert.equal(JSON.parse(assets['catalogs/0.8.0-preview.3.json']).plugins.literature.version, '0.2.10');
});

test('支持子插件完全独立发布并更新 catalogs/latest.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-subplugin-'));
  const literatureFile = join(dir, 'ibm-lab-literature-0.2.11.tgz');
  writeFileSync(literatureFile, 'literature-only-package');

  const assets = buildAssets({
    literature: '0.2.11',
    literatureFile,
    tag: 'literature-v0.2.11-tokenworks',
    publishedAt: '2026-12-02T08:00:00.000Z',
    notesMarkdown: '# 发布说明\n',
    existingCatalog: {
      schema: 1,
      plugins: {
        knowledge: {
          package: '@ibm-lab/knowledge',
          version: '0.1.0',
          sources: [{ id: 'github', url: 'https://example.com/knowledge.tgz' }],
        },
      },
    },
  });

  assert.equal(assets['mother/rc.json'], undefined);
  assert.equal(assets['mother/preview.json'], undefined);
  const latest = JSON.parse(assets['catalogs/latest.json']);
  assert.equal(latest.plugins.literature.version, '0.2.11');
  assert.equal(latest.plugins.knowledge.version, '0.1.0');
  assert.match(latest.plugins.literature.sources[0].url, /packages\/generic\/ibm-lab-tokenworks-plugins\/literature-0\.2\.11\/ibm-lab-literature-0\.2\.11\.tgz$/);
  assert.match(latest.plugins.literature.sources[1].url, /releases\/download\/literature-v0\.2\.11-tokenworks\/ibm-lab-literature-0\.2\.11\.tgz$/);
});

test('合并发布时 catalogs/latest.json 不得回退已独立发布的更新版本子插件', () => {
  const assets = buildAssets(options({
    existingCatalog: {
      schema: 1,
      plugins: {
        literature: {
          package: '@ibm-lab/literature',
          version: '0.2.15',
          sources: [{ id: 'github', url: 'https://example.com/ibm-lab-literature-0.2.15.tgz' }],
        },
      },
    },
  }));
  const latest = JSON.parse(assets['catalogs/latest.json']);
  const perMother = JSON.parse(assets['catalogs/0.8.0-rc.28.json']);
  assert.equal(latest.plugins.literature.version, '0.2.15');
  assert.equal(perMother.plugins.literature.version, '0.2.8');
});

test('支持新子插件独立发布（如 @ibm-lab/reagents）并保留目录中其他子插件', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-reagents-'));
  const reagentsFile = join(dir, 'ibm-lab-reagents-0.1.0.tgz');
  writeFileSync(reagentsFile, 'reagents-package');

  const assets = buildAssets({
    subplugins: [{ id: 'reagents', version: '0.1.0', file: reagentsFile }],
    tag: 'reagents-v0.1.0-tokenworks',
    publishedAt: '2026-12-03T08:00:00.000Z',
    notesMarkdown: '# 发布说明\n',
    existingCatalog: {
      schema: 1,
      plugins: {
        literature: {
          package: '@ibm-lab/literature',
          version: '0.2.12',
          sources: [{ id: 'github', url: 'https://example.com/ibm-lab-literature-0.2.12.tgz' }],
        },
      },
    },
  });

  const latest = JSON.parse(assets['catalogs/latest.json']);
  assert.equal(latest.plugins.reagents.package, '@ibm-lab/reagents');
  assert.equal(latest.plugins.reagents.version, '0.1.0');
  assert.equal(latest.plugins.literature.version, '0.2.12');
  assert.match(latest.plugins.reagents.sources[0].url, /packages\/generic\/ibm-lab-tokenworks-plugins\/reagents-0\.1\.0\/ibm-lab-reagents-0\.1\.0\.tgz$/);
  assert.match(latest.plugins.reagents.sources[1].url, /releases\/download\/reagents-v0\.1\.0-tokenworks\/ibm-lab-reagents-0\.1\.0\.tgz$/);
  assert.match(assets['release-body.md'], /@ibm-lab\/reagents 0\.1\.0/);
});

test('支持母包与多个子插件联合发布（如 preview.1 同时发 literature 与 reagents）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-multi-'));
  const motherFile = join(dir, 'dsh-lab-agent-0.10.0-preview.1.tgz');
  const literatureFile = join(dir, 'ibm-lab-literature-0.2.12.tgz');
  const reagentsFile = join(dir, 'ibm-lab-reagents-0.1.0.tgz');
  const extensionFile = join(dir, 'ibm-literature-capture-edge-0.11.0.zip');
  writeFileSync(motherFile, 'mother-0.10.0-preview.1');
  writeFileSync(literatureFile, 'lit-0.2.12');
  writeFileSync(reagentsFile, 'reagents-0.1.0');
  writeFileSync(extensionFile, 'ext-0.11.0');

  const assets = buildAssets({
    mother: '0.10.0-preview.1',
    baseRc: '0.8.0-rc.30',
    extension: '0.11.0',
    tag: 'v0.10.0-preview.1-tokenworks',
    previous: '0.8.0-preview.1',
    hostMin: '0.2.0-rc.1',
    publishedAt: '2026-12-03T08:00:00.000Z',
    motherFile,
    extensionFile,
    subplugins: [
      { id: 'literature', version: '0.2.12', file: literatureFile },
      { id: 'reagents', version: '0.1.0', file: reagentsFile },
    ],
    notesMarkdown: '# 发布说明\n',
  });

  const preview = JSON.parse(assets['mother/preview.json']);
  assert.equal(preview.version, '0.10.0-preview.1');
  assert.equal(preview.channel, 'preview');

  const latest = JSON.parse(assets['catalogs/latest.json']);
  assert.equal(latest.plugins.literature.version, '0.2.12');
  assert.equal(latest.plugins.reagents.version, '0.1.0');

  const subplugins = JSON.parse(assets['subplugins.catalog.json']);
  assert.deepEqual(Object.keys(subplugins.plugins).sort(), ['literature', 'reagents']);

  const sums = assets['SHA256SUMS.txt'].trimEnd().split('\n').map((line) => line.split('  ')[1]);
  assert.deepEqual(sums, [
    'dsh-lab-agent-0.10.0-preview.1.tgz',
    'ibm-lab-literature-0.2.12.tgz',
    'ibm-lab-reagents-0.1.0.tgz',
    'ibm-literature-capture-edge-0.11.0.zip',
    'subplugins.catalog.json',
  ].sort());
});
