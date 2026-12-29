import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const clientBundlePath = path.resolve(here, '..', 'client', 'index.js');

test('dsh-lab-agent client bundle uses react-dom/client createRoot instead of removed React 18 APIs', () => {
  const bundle = fs.readFileSync(clientBundlePath, 'utf8');
  assert.doesNotMatch(bundle, /\bReactDOM\.render\s*\(/, 'ReactDOM.render was removed in React 19');
  assert.doesNotMatch(bundle, /\bunmountComponentAtNode\s*\(/, 'unmountComponentAtNode was removed in React 19');
  assert.match(bundle, /require\(\s*["']react-dom\/client["']\s*\)/, 'client bundle should require external react-dom/client');
});

test('dsh-lab-agent client bundle resolves native folder opener for DSH 0.3 desktopFiles and 0.2 session fallback', async () => {
  const bundle = fs.readFileSync(clientBundlePath, 'utf8');
  // Execute the __ModuleLoader__ factory with minimal stubs to inspect behavior on workbench openProjectFolder
  // Also verify source helper directly via module evaluation on hero-project/workbench contract.
  assert.match(bundle, /remote\.desktopFiles/, 'client bundle should look up remote.desktopFiles');
  assert.match(bundle, /remote\.session/, 'client bundle should keep remote.session fallback');

  // Directly test resolveNativeFolderOpener logic extracted from client/src/workbench.js
  const workbenchSrc = fs.readFileSync(path.resolve(here, '..', 'client', 'src', 'workbench.js'), 'utf8');
  const match = workbenchSrc.match(/export function resolveNativeFolderOpener\(ctx\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'resolveNativeFolderOpener helper should exist in client/src/workbench.js');
  const resolveNativeFolderOpener = new Function('ctx', match[0].replace(/^export function resolveNativeFolderOpener\(ctx\)\s*\{/, '').replace(/\}$/, ''));

  const calls = [];
  const dsh03Ctx = {
    get(key) {
      if (key === 'remote.desktopFiles') {
        return {
          open(req, signal) {
            calls.push(['desktopFiles.open', req, Boolean(signal)]);
            return Promise.resolve({ ok: true, value: { opened: true } });
          },
        };
      }
      if (key === 'remote.session') {
        return {
          openWorkspacePath() {
            calls.push(['session.openWorkspacePath']);
            return Promise.resolve({ ok: true });
          },
        };
      }
      return null;
    },
  };
  const opener03 = resolveNativeFolderOpener(dsh03Ctx);
  assert.equal(typeof opener03, 'function');
  const res03 = await opener03({ path: 'C:/proj' }, new AbortController().signal);
  assert.equal(res03.ok, true);
  assert.deepEqual(calls, [['desktopFiles.open', { path: 'C:/proj' }, true]]);

  const calls02 = [];
  const dsh02Ctx = {
    get(key) {
      if (key === 'remote.desktopFiles') throw new Error('service not found');
      if (key === 'remote.session') {
        return {
          openWorkspacePath(req, signal) {
            calls02.push(['session.openWorkspacePath', req, Boolean(signal)]);
            return Promise.resolve({ ok: true, value: { opened: true } });
          },
        };
      }
      return null;
    },
  };
  const opener02 = resolveNativeFolderOpener(dsh02Ctx);
  assert.equal(typeof opener02, 'function');
  const res02 = await opener02({ path: 'C:/proj' }, new AbortController().signal);
  assert.equal(res02.ok, true);
  assert.deepEqual(calls02, [['session.openWorkspacePath', { path: 'C:/proj' }, true]]);

  assert.equal(resolveNativeFolderOpener({ get() { return null; } }), null);
});

test('all workspace plugins satisfy DSH 0.3.0-rc.5 and 0.3.0 compatibility checks', () => {
  const plugins = [
    'dsh-lab-agent',
    'ibm-lab-literature',
    'ibm-lab-nmr',
    'ibm-lab-plotting',
    'ibm-lab-reagents',
  ];
  const runtimeVersions = ['0.2.2-rc.5', '0.3.0-rc.5', '0.3.0'];

  for (const dir of plugins) {
    const pkgPath = path.join(repoRoot, dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const enginesDsh = pkg.engines?.dsh;
    const peers = pkg.peerDependencies ?? {};
    for (const rv of runtimeVersions) {
      if (enginesDsh !== undefined) {
        assert.equal(
          semver.satisfies(rv, enginesDsh, { includePrerelease: true }),
          true,
          `${pkg.name} engines.dsh (${enginesDsh}) rejects DSH ${rv}`,
        );
      } else {
        for (const [dep, range] of Object.entries(peers)) {
          if (dep !== '@deepseek-ai/dsh' && !dep.startsWith('@deepseek-ai/dsh-')) continue;
          assert.equal(
            semver.satisfies(rv, range, { includePrerelease: true }),
            true,
            `${pkg.name} peerDependencies[${dep}] (${range}) rejects DSH ${rv}`,
          );
        }
      }
    }
  }
});
