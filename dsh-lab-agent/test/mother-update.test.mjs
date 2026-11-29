import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { lstat, mkdtemp, readFile, rm, symlink, unlink, writeFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import JSZip from "jszip";
import {
	ensureBundleSelected,
	evaluateUpdate,
	loadMotherCatalog,
	normalizeCatalog,
	stableStringify,
	signatureBody,
	verifyArtifactFile,
	verifyCatalogSignature
} from "../src/mother-update/catalog.js";
import { activateBundle, installMotherCommand, installMotherPackage } from "../src/mother-update/dsh-cli.js";
import { acquireLock, lockActive, readPublicKey, releaseLock, resolveCatalogLocation, resolveDshCli } from "../src/mother-update/host.js";
import { downloadArtifact } from "../src/mother-update/download.js";
import { MotherUpdater } from "../lib/mother-updater.js";
import { assertExtensionTarget, extensionKeyHash } from "../src/mother-update/extension.js";
import { restoreProfile, snapshotProfile } from "../src/mother-update/profile.js";
import { findFreeLoopbackPort, startProgressServer } from "../src/mother-update/progress-server.js";
import { withResultLock } from "../src/mother-update/result.js";
import { extractZipTo } from "../src/mother-update/zip.js";

const artifact = (overrides = {}) => ({ id: "release", url: "./dsh-lab-agent.tgz", size: 3, sha256: "a".repeat(64), ...overrides });

test("mother catalog compares prerelease versions and host range", () => {
	const catalog = {
		package: "dsh-lab-agent",
		version: "0.8.0-rc.21",
		host: { min: "0.2.1-rc.1", max: "0.2.2" },
		modes: { profile: { artifacts: [artifact()] }, desktop: { artifacts: [artifact()] } }
	};
	const compatible = evaluateUpdate({ catalog, currentVersion: "0.8.0-rc.20", hostVersion: "0.2.1-rc.4", mode: "profile" });
	assert.equal(compatible.hasNewer, true);
	assert.equal(compatible.hostCompatible, true);
	assert.equal(compatible.updateAvailable, true);
	assert.equal(compatible.availableVersion, "0.8.0-rc.21");
	const oldHost = evaluateUpdate({ catalog, currentVersion: "0.8.0-rc.20", hostVersion: "0.2.0-rc.2", mode: "profile" });
	assert.equal(oldHost.updateAvailable, false);
	assert.equal(oldHost.reason, "host-incompatible");
	const latest = evaluateUpdate({ catalog, currentVersion: "0.8.0-rc.21", hostVersion: "0.2.1-rc.4", mode: "profile" });
	assert.equal(latest.updateAvailable, false);
	assert.equal(latest.reason, "latest");
	const desktopMissing = evaluateUpdate({ catalog: { ...catalog, modes: { profile: { artifacts: [artifact()] } } }, currentVersion: "0.8.0-rc.20", hostVersion: "0.2.1-rc.4", mode: "desktop" });
	assert.equal(desktopMissing.reason, "artifact-missing");
});

test("catalog normalizes relative and remote artifact URLs", async () => {
	const local = normalizeCatalog({ schema: 1, package: "dsh-lab-agent", version: "0.8.0-rc.21", modes: { profile: { artifacts: [artifact()] } } }, "H:/repo/mother/rc.json", false);
	assert.match(local.modes.profile.artifacts[0].url, /mother[\\/]dsh-lab-agent\.tgz$/);
	const remote = normalizeCatalog({ schema: 1, package: "dsh-lab-agent", version: "0.8.0-rc.21", modes: { profile: { artifacts: [artifact()] } } }, "https://example.org/mother/rc.json", true);
	assert.equal(remote.modes.profile.artifacts[0].url, "https://example.org/mother/dsh-lab-agent.tgz");
	assert.throws(() => normalizeCatalog({ schema: 1, package: "dsh-lab-agent", version: "0.8.0-rc.21", modes: { profile: { artifacts: [artifact({ url: "http://example.org/a.tgz" })] } } }, "https://example.org/mother/rc.json", true), /HTTPS/);
	assert.throws(() => normalizeCatalog({ schema: 1, package: "dsh-lab-agent", version: "not-a-version", modes: {} }, "rc.json", false), /版本/);
});

test("artifact verification checks both size and SHA-256", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-artifact-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const file = join(root, "artifact.tgz");
	const bytes = Buffer.from("hello");
	await writeFile(file, bytes);
	const sha256 = createHash("sha256").update(bytes).digest("hex");
	await verifyArtifactFile(file, { size: bytes.length, sha256 });
	await assert.rejects(() => verifyArtifactFile(file, { size: bytes.length + 1, sha256 }), /大小/);
	await assert.rejects(() => verifyArtifactFile(file, { size: bytes.length, sha256: "b".repeat(64) }), /SHA-256/);
});

test("bundle activation adds the package once", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-profile-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const manifest = { name: "p", dsh: { profile: { bundles: ["@deepseek-ai/dsh-base"] } } };
	const first = ensureBundleSelected(manifest, "dsh-lab-agent");
	assert.equal(first.changed, true);
	assert.deepEqual(first.manifest.dsh.profile.bundles, ["@deepseek-ai/dsh-base", "dsh-lab-agent"]);
	const second = ensureBundleSelected(first.manifest, "dsh-lab-agent");
	assert.equal(second.changed, false);
	await writeFile(join(root, "package.json"), JSON.stringify(manifest));
	assert.equal(await activateBundle(root, "dsh-lab-agent"), true);
	const written = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
	assert.ok(written.dsh.profile.bundles.includes("dsh-lab-agent"));
});

test("ed25519 catalog signatures cover the catalog body", () => {
	const { publicKey, privateKey } = generateKeyPairSync("ed25519");
	const catalog = { schema: 1, package: "dsh-lab-agent", version: "0.8.0-rc.21", signatureAlgorithm: "ed25519" };
	const signature = sign(null, Buffer.from(stableStringify(signatureBody(catalog)), "utf8"), privateKey).toString("base64");
	const signed = { ...catalog, signature };
	assert.deepEqual(verifyCatalogSignature(signed, publicKey.export({ type: "spki", format: "pem" })), { signed: true, algorithm: "ed25519" });
	assert.throws(() => verifyCatalogSignature({ ...signed, version: "0.8.0-rc.22" }, publicKey.export({ type: "spki", format: "pem" })), /签名/);
	assert.throws(() => verifyCatalogSignature(signed, undefined), /公钥/);
	assert.throws(() => verifyCatalogSignature(catalog, publicKey.export({ type: "spki", format: "pem" })), /未签名/);
});

test("signed catalogs are verified before relative URLs are normalized", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-signed-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const { publicKey, privateKey } = generateKeyPairSync("ed25519");
	const raw = {
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "0.8.0-rc.21",
		modes: { profile: { artifacts: [{ id: "release", url: "./dsh-lab-agent.tgz", size: 3, sha256: "a".repeat(64) }] } }
	};
	raw.signatureAlgorithm = "ed25519";
	raw.signature = sign(null, Buffer.from(stableStringify(signatureBody(raw)), "utf8"), privateKey).toString("base64");
	const file = join(root, "mother.json");
	await writeFile(file, JSON.stringify(raw));
	const loaded = await loadMotherCatalog(file, fetch, publicKey.export({ type: "spki", format: "pem" }));
	assert.match(loaded.modes.profile.artifacts[0].url, /dsh-lab-agent\.tgz$/);
	await assert.rejects(() => loadMotherCatalog(file, fetch, generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" })), /签名/);
});

test("dsh CLI discovery ignores the setup script and accepts dsh entry points", () => {
	const exists = path => /dsh\.cmd$/i.test(path) || /@deepseek-ai[\\/]dsh[\\/]bin[\\/]dsh\.js$/i.test(path);
	const fromArgs = resolveDshCli({ execPath: "C:/node/node.exe", argv: ["node", "H:/app/@deepseek-ai/dsh/bin/dsh.js"], resourcesPath: undefined, env: {}, platform: "win32", exists });
	assert.equal(fromArgs.kind, "node");
	assert.match(fromArgs.args[0], /dsh\.js$/);
	const setup = resolveDshCli({ execPath: "C:/node/node.exe", argv: ["node", "H:/pkg/scripts/mother-setup.mjs"], resourcesPath: undefined, env: {}, platform: "linux", exists: () => true });
	assert.equal(setup, null);
	const cmd = resolveDshCli({ execPath: "C:/node/node.exe", argv: ["node", "x.js"], resourcesPath: "C:/DSH", env: {}, platform: "win32", exists });
	assert.equal(cmd.kind, "cmd");
	assert.match(cmd.target, /dsh\.cmd$/);
});

test("extension zips extract without traversal", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-zip-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const zip = new JSZip();
	zip.file("manifest.json", JSON.stringify({ manifest_version: 3, version: "0.11.0" }));
	zip.file("assets/app.js", "console.log(1)");
	const buffer = await zip.generateAsync({ type: "nodebuffer" });
	await extractZipTo(buffer, root);
	assert.equal(JSON.parse(await readFile(join(root, "manifest.json"), "utf8")).version, "0.11.0");
	assert.equal(await readFile(join(root, "assets", "app.js"), "utf8"), "console.log(1)");
	await mkdir(join(root, "nested"), { recursive: true });
});

test("cmd CLI keeps cmd.exe switches outside the DSH command", () => {
	const cmd = { kind: "cmd", command: "cmd.exe", args: ["/d", "/s", "/c"], target: "C:\\DSH\\dsh.cmd" };
	const windows = installMotherCommand(cmd, "ibm-lab", "C:\\tmp\\pkg.tgz");
	assert.equal(windows.command, "cmd.exe");
	assert.deepEqual(windows.args.slice(0, 3), ["/d", "/s", "/c"]);
	assert.match(windows.args[3], /^"C:\\DSH\\dsh\.cmd plugin --profile ibm-lab add C:\\tmp\\pkg\.tgz"$/);

	const node = installMotherCommand({ kind: "node", command: "node.exe", args: ["dsh.js"] }, "ibm-lab", "pkg.tgz");
	assert.deepEqual(node.args, ["dsh.js", "plugin", "--profile", "ibm-lab", "add", "pkg.tgz"]);
});

test("cmd install reaches dsh.cmd with plugin arguments", { skip: process.platform !== "win32" }, async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-cmd-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const profileDir = join(root, "profile dir");
	await mkdir(profileDir, { recursive: true });
	const output = join(root, "args.txt");
	const script = join(root, "fake dsh.cmd");
	await writeFile(script, "@echo off\r\n> \"%FAKE_OUT%\" echo %*\r\n");
	const tarball = join(root, "pkg file.tgz");
	await installMotherPackage({
		cli: { kind: "cmd", command: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c"], target: script },
		profile: "ibm-lab",
		profileDir,
		tarball,
		env: { ...process.env, FAKE_OUT: output },
		timeoutMs: 15000
	});
	const text = await readFile(output, "utf8");
	assert.match(text, /plugin --profile ibm-lab add/);
	assert.match(text, /pkg file\.tgz/);
	assert.doesNotMatch(text, /\/d\s/);
});

test("update locks are exclusive and owner-scoped", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-lock-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const path = join(root, "lock.json");
	const lock = nonce => ({ nonce, pid: process.pid, startedAt: new Date().toISOString() });
	assert.equal(await acquireLock(path, lock("a")), true);
	assert.equal(await acquireLock(path, lock("b")), false);
	assert.equal(await releaseLock(path, "b"), false);
	assert.equal(await releaseLock(path, "a"), true);
	assert.equal(await acquireLock(path, lock("b")), true);
	assert.equal(lockActive(lock("b")), true);
	assert.equal(lockActive({ nonce: "old", startedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString() }), false);
});

test("early updater exit releases the lock for this nonce", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-early-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const updater = new MotherUpdater(null, { home: root });
	await mkdir(updater.stateDir, { recursive: true });
	const nonce = "early-exit-nonce";
	await writeFile(updater.resultPath, JSON.stringify({ schema: 1, nonce: "old", status: "success" }));
	assert.equal(await acquireLock(updater.lockPath, { pid: process.pid, nonce, startedAt: new Date().toISOString() }), true);
	const planPath = join(updater.stateDir, "bad-plan.json");
	await writeFile(planPath, "{}");
	await updater.launch(planPath, nonce);
	const deadline = Date.now() + 10000;
	let result = null;
	while (Date.now() < deadline) {
		try { result = JSON.parse(await readFile(updater.resultPath, "utf8")); } catch {}
		if (result?.nonce === nonce) break;
		await new Promise(resolvePromise => setTimeout(resolvePromise, 100));
	}
	assert.equal(result?.nonce, nonce);
	assert.equal(result?.status, "failed");
	await assert.rejects(() => readFile(updater.lockPath, "utf8"), /ENOENT/);
});

test("a late updater exit does not overwrite a newer result", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-late-exit-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const updater = new MotherUpdater(null, { home: root });
	await mkdir(updater.stateDir, { recursive: true });
	const newer = { schema: 1, nonce: "newer", status: "success", finishedAt: new Date().toISOString() };
	await writeFile(updater.resultPath, JSON.stringify(newer));
	await updater.writeFallbackFailure("older", Date.now() - 60000, "更新器异常退出");
	assert.deepEqual(JSON.parse(await readFile(updater.resultPath, "utf8")), newer);
	const older = { schema: 1, nonce: "previous", status: "success", finishedAt: new Date(Date.now() - 120000).toISOString() };
	await writeFile(updater.resultPath, JSON.stringify(older));
	await updater.writeFallbackFailure("older", Date.now() - 60000, "更新器异常退出");
	const written = JSON.parse(await readFile(updater.resultPath, "utf8"));
	assert.equal(written.nonce, "older");
	assert.equal(written.status, "failed");
	assert.equal(written.message, "更新器异常退出");
});

test("result writes are serialized across late writers", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-result-lock-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const path = join(root, "result.json");
	const order = [];
	let release = () => {};
	const held = new Promise(resolvePromise => { release = resolvePromise; });
	const first = withResultLock(path, async lock => {
		order.push("first-start");
		await held;
		await lock.write({ writer: "first" });
		order.push("first-end");
	});
	while (!order.includes("first-start")) await new Promise(resolvePromise => setTimeout(resolvePromise, 20));
	let secondStarted = false;
	const second = withResultLock(path, async lock => {
		secondStarted = true;
		await lock.write({ writer: "second" });
	});
	await new Promise(resolvePromise => setTimeout(resolvePromise, 150));
	assert.equal(secondStarted, false, "a second writer waits for the lock");
	release();
	await Promise.all([first, second]);
	assert.equal(secondStarted, true);
	assert.deepEqual(JSON.parse(await readFile(path, "utf8")), { writer: "second" });
	assert.deepEqual(order, ["first-start", "first-end"]);
});

test("a taken-over writer cannot commit over its successor", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-result-takeover-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const path = join(root, "result.json");
	const sleep = ms => new Promise(resolvePromise => setTimeout(resolvePromise, ms));
	let releaseFirst = () => {};
	const firstHeld = new Promise(resolvePromise => { releaseFirst = resolvePromise; });
	let firstStarted = false;
	let firstWrite = null;
	const first = withResultLock(path, async lock => {
		firstStarted = true;
		await firstHeld;
		firstWrite = await lock.write({ writer: "first" });
	}, { staleMs: 100, timeoutMs: 5000, heartbeat: false });
	while (!firstStarted) await sleep(20);
	await sleep(200);
	let releaseSecond = () => {};
	const secondHeld = new Promise(resolvePromise => { releaseSecond = resolvePromise; });
	let secondStarted = false;
	const second = withResultLock(path, async lock => {
		secondStarted = true;
		await lock.write({ writer: "second" });
		await secondHeld;
	}, { staleMs: 100, timeoutMs: 5000 });
	while (!secondStarted) await sleep(20);
	releaseFirst();
	await first;
	assert.equal(firstWrite, false, "a taken-over writer must not commit");
	assert.deepEqual(JSON.parse(await readFile(path, "utf8")), { writer: "second" });
	let thirdStarted = false;
	const third = withResultLock(path, async () => { thirdStarted = true; }, { staleMs: 100, timeoutMs: 5000 });
	await sleep(200);
	assert.equal(thirdStarted, false, "the slow writer must not remove its successor's lock");
	releaseSecond();
	await Promise.all([second, third]);
	assert.equal(thirdStarted, true);
});

test("status exposes updater progress and only tails the finished update log", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-progress-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const updater = new MotherUpdater(null, { home: root });
	const logs = join(updater.stateDir, "logs");
	await mkdir(logs, { recursive: true });
	const resultLog = join(logs, "update-result.log");
	const progressLog = join(logs, "update-current.log");
	await writeFile(resultLog, "result-line-1\nresult-line-2\n");
	await writeFile(progressLog, "progress-line\n");
	await writeFile(updater.progressPath, JSON.stringify({ schema: 1, nonce: "n1", stage: "download-mother", percent: 42, log: progressLog }));
	await writeFile(updater.pendingPath, JSON.stringify({ schema: 1, nonce: "n1", fromVersion: "0.8.0-rc.23", toVersion: "0.8.0-rc.24" }));
	await writeFile(updater.resultPath, JSON.stringify({ schema: 1, nonce: "n0", status: "success", log: resultLog }));
	const status = await updater.status();
	assert.equal(status.progress.stage, "download-mother");
	assert.equal(status.progress.percent, 42);
	assert.equal(status.running, false, "a pending file without a live lock is not running");
	assert.match(status.logTail, /result-line-2/);
	assert.doesNotMatch(status.logTail, /progress-line/);
	await writeFile(updater.lockPath, JSON.stringify({ pid: process.pid, nonce: "n1", startedAt: new Date().toISOString() }));
	assert.equal((await updater.status()).running, true);
	const outside = join(root, "secret.log");
	await writeFile(outside, "secret\n");
	await writeFile(updater.resultPath, JSON.stringify({ schema: 1, nonce: "n0", status: "success", log: outside }));
	assert.equal((await updater.status()).logTail, null);
});

test("progress server serves updater state only for its nonce on loopback", async t => {
	const port = await findFreeLoopbackPort();
	assert.ok(Number.isInteger(port) && port > 0);
	const server = await startProgressServer({
		port,
		nonce: "nonce-test",
		getState: () => ({
			progress: { schema: 1, nonce: "nonce-test", stage: "install-mother", percent: 50, port: 45678, log: "C:/secret.log" },
			result: { schema: 1, nonce: "nonce-test", status: "success", log: "C:/secret.log" }
		})
	});
	assert.ok(server, "progress server should listen");
	t.after(() => server.close());
	assert.equal(server.delivered, false);
	const base = "http://127.0.0.1:" + port;
	const response = await fetch(base + "/progress/nonce-test");
	assert.equal(response.status, 200);
	assert.equal(response.headers.get("access-control-allow-origin"), "*");
	const state = await response.json();
	assert.equal(state.progress.stage, "install-mother");
	assert.equal(state.progress.percent, 50);
	assert.equal(state.progress.port, 45678);
	assert.equal(state.progress.log, undefined, "log paths stay off the loopback endpoint");
	assert.equal(state.result.log, undefined);
	assert.equal(server.delivered, false, "serving a response is not proof that the client read it");
	assert.equal((await fetch(base + "/progress/other-nonce")).status, 404);
	assert.equal((await fetch(base + "/progress/nonce-test", { method: "OPTIONS" })).status, 204);
	const ackPort = await findFreeLoopbackPort();
	const ackServer = await startProgressServer({ port: ackPort, nonce: "nonce-ack", getState: () => ({ progress: null, result: null }) });
	t.after(() => ackServer.close());
	assert.equal(ackServer.delivered, false);
	assert.equal((await fetch("http://127.0.0.1:" + ackPort + "/progress/nonce-ack/ack")).status, 200);
	assert.equal(ackServer.delivered, true, "an explicit ack counts as delivery");
});

test("artifact downloads report progress for local files", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-download-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const source = join(root, "artifact.bin");
	await writeFile(source, "abc");
	const artifact = { url: pathToFileURL(source).href, size: 3, sha256: createHash("sha256").update("abc").digest("hex") };
	const seen = [];
	await downloadArtifact(artifact, join(root, "copy.bin"), { onProgress: (received, total) => seen.push([received, total]) });
	assert.deepEqual(seen.at(-1), [3, 3]);
});

test("public key files written by setup are used by later updates", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-key-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const file = join(root, "public.pem");
	await writeFile(file, "test-public-key");
	assert.equal(await readPublicKey({ publicKeyFile: file }), "test-public-key");
	assert.equal(await readPublicKey({ publicKey: "inline-key", publicKeyFile: file }), "inline-key");
	const previous = process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
	delete process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
	try {
		assert.equal(await readPublicKey({}), undefined);
	} finally {
		if (previous === undefined) delete process.env.IBM_LAB_MOTHER_PUBLIC_KEY;
		else process.env.IBM_LAB_MOTHER_PUBLIC_KEY = previous;
	}
});

test("extension targets must be empty or a previous extension install", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-ext-target-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const missing = join(root, "missing");
	assertExtensionTarget(missing);
	const empty = join(root, "empty");
	await mkdir(empty);
	assertExtensionTarget(empty);
	const manifest = { manifest_version: 3, version: "0.11.0", key: "test-extension-key" };
	const keyHash = extensionKeyHash(manifest);
	const installed = join(root, "installed");
	await mkdir(installed);
	await writeFile(join(installed, "manifest.json"), JSON.stringify(manifest));
	await writeFile(join(installed, "extension.json"), JSON.stringify({ schema: 1, version: "0.11.0" }));
	assertExtensionTarget(installed, { keyHash });
	const legacy = join(root, "legacy");
	await mkdir(legacy);
	await writeFile(join(legacy, "manifest.json"), JSON.stringify(manifest));
	assertExtensionTarget(legacy, { keyHash });
	const fakeMarker = join(root, "fake-marker");
	await mkdir(fakeMarker);
	await writeFile(join(fakeMarker, "notes.txt"), "keep me");
	await writeFile(join(fakeMarker, "extension.json"), JSON.stringify({ schema: 1 }));
	assert.throws(() => assertExtensionTarget(fakeMarker, { keyHash }), /缺少可识别的 manifest/);
	const unrelated = join(root, "unrelated");
	await mkdir(unrelated);
	await writeFile(join(unrelated, "notes.txt"), "keep me");
	await writeFile(join(unrelated, "manifest.json"), JSON.stringify({ manifest_version: 3, key: "other-key" }));
	assert.throws(() => assertExtensionTarget(unrelated, { keyHash }), /不是本扩展/);
	await writeFile(join(root, "file"), "x");
	assert.throws(() => assertExtensionTarget(join(root, "file"), { keyHash }), /不是目录/);
});

test("local catalog paths are persisted as absolute paths", () => {
	assert.equal(resolveCatalogLocation("release/mother.catalog.json"), resolve("release/mother.catalog.json"));
	assert.equal(resolveCatalogLocation("https://example.com/mother/rc.json"), "https://example.com/mother/rc.json");
	assert.equal(resolveCatalogLocation(undefined), undefined);
});

test("profile restore reloads pnpm dependencies after old versions are pruned", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-profile-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const profileDir = join(root, "profile");
	const modules = join(profileDir, "node_modules");
	const virtual = join(modules, ".pnpm");
	const containers = {
		mother: join(virtual, "dsh-lab-agent@old", "node_modules"),
		dep: join(virtual, "fixture-dep@1", "node_modules"),
		nested: join(virtual, "nested-dep@1", "node_modules"),
		scoped: join(virtual, "@scope+scoped-dep@1", "node_modules")
	};
	const backup = join(root, "backup");
	await writePackage(join(containers.mother, "dsh-lab-agent"), { name: "dsh-lab-agent", version: "0.8.0-rc.19", main: "index.js", dependencies: { "fixture-dep": "1.0.0", "@scope/scoped-dep": "1.0.0" } }, "module.exports = require('fixture-dep') + '-' + require('@scope/scoped-dep');\n");
	await writePackage(join(containers.dep, "fixture-dep"), { name: "fixture-dep", version: "1.0.0", main: "index.js", dependencies: { "nested-dep": "1.0.0" } }, "module.exports = require('nested-dep');\n");
	await writePackage(join(containers.nested, "nested-dep"), { name: "nested-dep", version: "1.0.0", main: "index.js" }, "module.exports = 'dep-ok';\n");
	await writePackage(join(containers.scoped, "@scope/scoped-dep"), { name: "@scope/scoped-dep", version: "1.0.0", main: "index.js" }, "module.exports = 'scoped-ok';\n");
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab" }));
	const linkType = process.platform === "win32" ? "junction" : "dir";
	await symlink(join(containers.dep, "fixture-dep"), join(containers.mother, "fixture-dep"), linkType);
	await symlink(join(containers.nested, "nested-dep"), join(containers.dep, "nested-dep"), linkType);
	await mkdir(join(containers.mother, "@scope"), { recursive: true });
	await symlink(join(containers.scoped, "@scope/scoped-dep"), join(containers.mother, "@scope", "scoped-dep"), linkType);
	await symlink(join(containers.mother, "dsh-lab-agent"), join(modules, "dsh-lab-agent"), linkType);
	const entry = join(modules, "dsh-lab-agent", "index.js");
	assert.equal(loadInNewProcess(entry), "dep-ok-scoped-ok");

	const plan = { profileDir };
	await snapshotProfile(plan, backup);
	for (const name of ["dsh-lab-agent@old", "fixture-dep@1", "nested-dep@1", "@scope+scoped-dep@1"]) await rm(join(virtual, name), { recursive: true, force: true });
	await unlink(join(modules, "dsh-lab-agent")).catch(() => {});
	await restoreProfile(plan, backup);
	assert.equal(loadInNewProcess(entry), "dep-ok-scoped-ok");
	assert.equal((await lstat(join(modules, "dsh-lab-agent"))).isSymbolicLink(), true);
});

test("profile restore supports an external pnpm virtual store", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-external-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const profileDir = join(root, "profile");
	const modules = join(profileDir, "node_modules");
	const store = join(root, "virtual-store");
	const container = join(store, "dsh-lab-agent@old", "node_modules");
	const packageDir = join(container, "dsh-lab-agent");
	const backup = join(root, "backup");
	await mkdir(modules, { recursive: true });
	await writePackage(packageDir, { name: "dsh-lab-agent", version: "0.8.0-rc.19", main: "index.js" }, "module.exports = 'external-ok';\n");
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab" }));
	const linkType = process.platform === "win32" ? "junction" : "dir";
	await symlink(packageDir, join(modules, "dsh-lab-agent"), linkType);
	const entry = join(modules, "dsh-lab-agent", "index.js");
	assert.equal(loadInNewProcess(entry), "external-ok");

	const plan = { profileDir };
	await snapshotProfile(plan, backup);
	await rm(store, { recursive: true, force: true });
	await unlink(join(modules, "dsh-lab-agent")).catch(() => {});
	await restoreProfile(plan, backup);
	assert.equal(loadInNewProcess(entry), "external-ok");
	assert.equal((await lstat(join(modules, "dsh-lab-agent"))).isSymbolicLink(), true);
});

async function writePackage(directory, manifest, source) {
	await mkdir(directory, { recursive: true });
	await writeFile(join(directory, "package.json"), JSON.stringify(manifest));
	await writeFile(join(directory, "index.js"), source);
}

function loadInNewProcess(entry) {
	const url = pathToFileURL(entry).href;
	const code = "import(" + JSON.stringify(url) + ").then(module => process.stdout.write(String(module.default)))";
	return execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" }).trim();
}

test("updater reads the signed catalog and public key from updater.json", async t => {
	const root = await mkdtemp(join(tmpdir(), "lab-mother-config-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	await mkdir(join(home, "lab-agent"), { recursive: true });
	const { privateKey, publicKey } = generateKeyPairSync("ed25519");
	const keyFile = join(root, "public.pem");
	await writeFile(keyFile, publicKey.export({ type: "spki", format: "pem" }));
	const raw = {
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "0.8.0-rc.21",
		host: { min: "0.2.0-rc.1" },
		modes: { profile: { package: "dsh-lab-agent", artifacts: [artifact()] } }
	};
	raw.signatureAlgorithm = "ed25519";
	raw.signature = sign(null, Buffer.from(stableStringify(signatureBody(raw)), "utf8"), privateKey).toString("base64");
	const catalogFile = join(root, "mother.json");
	await writeFile(catalogFile, JSON.stringify(raw));
	await writeFile(join(home, "lab-agent", "updater.json"), JSON.stringify({ catalog: catalogFile, publicKeyFile: keyFile }));
	const updater = new MotherUpdater(null, { home });
	assert.equal((await updater.catalog()).version, "0.8.0-rc.21");
});