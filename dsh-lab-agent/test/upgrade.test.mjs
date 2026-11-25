import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SubpluginInstaller } from "../lib/subplugin-installer.js";
import { IbmCoreService } from "../lib/core/index.js";

test("independent catalog upgrades an installed plugin and leaves a newer version in place", async t => {
 const root = await mkdtemp(join(tmpdir(), "lab-catalog-"));
 const previous = process.env.IBM_LAB_SUBPLUGIN_CATALOG;
 const path = join(root, "catalog.json");
 process.env.IBM_LAB_SUBPLUGIN_CATALOG = path;
 t.after(async () => {
  if (previous === undefined) delete process.env.IBM_LAB_SUBPLUGIN_CATALOG;
  else process.env.IBM_LAB_SUBPLUGIN_CATALOG = previous;
  await rm(root, { recursive: true, force: true });
 });
 const name = "@ibm-lab/literature";
 let current = "0.2.0";
 const calls = [];
 const manager = {
  listBundles: async () => [{ name, version: current, installed: true, enabled: true }],
  installBundle: async (source, options) => {
   calls.push(source);
   assert.equal(options.expected.name, name);
   current = options.expected.version;
   return { application: "restart-required" };
  }
 };
 const installer = new SubpluginInstaller({ get: () => manager });
 const catalog = version => writeFile(path, JSON.stringify({ schema: 1, plugins: {
  literature: { package: name, version, sources: [{ url: "./child.tgz" }] }
 } }));
 await catalog("0.2.1");
 const { requestId } = await installer.install({ id: "literature" });
 assert.equal((await installer.status({ requestId })).restartRequired, true);
 assert.deepEqual(calls, [join(root, "child.tgz")]);
 await catalog("0.2.0");
 assert.equal((await installer.install({ id: "literature" })).status, "already-installed");
 assert.equal(calls.length, 1);
});

test("legacy project session migration preserves bindings and is idempotent", async () => {
 const rows = new Map([["project", { projectId: "project", sessionId: "old-session", workspaceId: "existing" }]]);
 let writes = 0;
 const core = { table: () => ({ keys: () => rows.keys(), get: id => rows.get(id), put: (id, row) => { writes++; rows.set(id, row); } }) };
 await IbmCoreService.prototype.migrateLegacySessionBindings.call(core);
 await IbmCoreService.prototype.migrateLegacySessionBindings.call(core);
 assert.equal(writes, 1);
 assert.deepEqual(rows.get("project").sessionIds, ["old-session"]);
 assert.equal(rows.get("project").workspaceId, "existing");
});

test("a new profile installs from its versioned catalog and sees subsequent child updates", async t => {
 const home = await mkdtemp(join(tmpdir(), "lab-official-catalog-"));
 const prior = { home: process.env.DSH_HOME, catalog: process.env.IBM_LAB_SUBPLUGIN_CATALOG };
 process.env.DSH_HOME = home;
 delete process.env.IBM_LAB_SUBPLUGIN_CATALOG;
 t.after(async () => {
  for (const [key, value] of [["DSH_HOME", prior.home], ["IBM_LAB_SUBPLUGIN_CATALOG", prior.catalog]]) {
   if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  await rm(home, { recursive: true, force: true });
 });
 const {version: parent} = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
 let child = "0.2.1", installed;
 t.mock.method(globalThis, "fetch", async url => {
  assert.ok(url.endsWith("/catalogs/" + parent + ".json"));
  if (url.startsWith("https://git.ustc.edu.cn/")) return new Response("", { status: 503 });
  return Response.json({schema: 1, plugins: {literature: {package: "@ibm-lab/literature", version: child,
   sources: [{url: "https://example.org/literature-" + child + ".tgz"}]}}});
 });
 const manager = {
  listBundles: async () => installed ? [{name: "@ibm-lab/literature", installed: true, enabled: true, version: installed}] : [],
  installBundle: async (url, {expected}) => {
   assert.equal(url, "https://example.org/literature-" + child + ".tgz");
   installed = expected.version;
   return {application: "restart-required"};
  }
 };
 const installer = new SubpluginInstaller({get: () => manager});
 for (const version of ["0.2.1", "0.2.2"]) {
  child = version;
  const {requestId} = await installer.install({id: "literature"});
  assert.equal((await installer.status({requestId})).status, "done");
  assert.equal(installed, child);
 }
});
