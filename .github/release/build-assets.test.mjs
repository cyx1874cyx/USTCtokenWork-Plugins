import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildAssets, extractReleaseSection, releaseSummary, sha256File } from './build-assets.mjs';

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
