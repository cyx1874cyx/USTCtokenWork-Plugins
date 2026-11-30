import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	DEFAULT_EXTENSION_ID,
	HOST_NAME,
	bridgeLayout,
	captureBridgeStatus,
	extensionId,
	installCaptureBridge,
	renderLauncher,
	renderManifest,
	renderWrapper
} from "../lib/capture-bridge.js";

const ENV = {
	DSH_DESKTOP_NODE_EXECUTABLE: "C:\\Program Files\\iBM Lab\\node.exe",
	IBM_LAB_EXTENSION_ID: DEFAULT_EXTENSION_ID
};

function fixture() {
	const home = mkdtempSync(join(tmpdir(), "ibm-capture-bridge-"));
	const hostScript = join(home, "host.js");
	writeFileSync(hostScript, "// host\n");
	return { home, hostScript, layout: bridgeLayout(home) };
}

function fakeRegistry() {
	const values = new Map();
	const run = (args) => {
		if (args[0] === "add") {
			const value = args[args.indexOf("/d") + 1];
			values.set(`${args[1]}|${args.at(-1)}`, `HKEY_CURRENT_USER\\${args[1]}\n    (Default)    REG_SZ    ${value}\n`);
			return "";
		}
		if (args[0] === "query") {
			const value = values.get(`${args[1]}|${args[3]}`);
			if (!value) throw new Error("registry value missing");
			return value;
		}
		throw new Error(`unexpected reg call: ${args.join(" ")}`);
	};
	return { values, run };
}

test("extension id falls back to the fixed key id", () => {
	assert.equal(extensionId({ IBM_LAB_EXTENSION_ID: "not-an-id" }), DEFAULT_EXTENSION_ID);
	assert.equal(extensionId({ IBM_LAB_EXTENSION_ID: "abcdefghijklmnopabcdefghijklmnop" }), "abcdefghijklmnopabcdefghijklmnop");
});

test("wrapper stays ASCII and launcher binds the bundled node and fixed origin", () => {
	const home = join(tmpdir(), "iBM Lab", "capture");
	const nodeExe = join(home, "node.exe");
	const hostScript = join(home, "host.js");
	const layout = bridgeLayout(home);
	const wrapper = renderWrapper();
	assert.match(wrapper, /powershell .*bridge\.ps1/);
	assert.match(wrapper, /^[\x00-\x7F\r\n]*$/);
	const launcher = renderLauncher(nodeExe, hostScript, layout.state);
	assert.match(launcher, /ELECTRON_RUN_AS_NODE/);
	assert.ok(launcher.includes(`& '${nodeExe}' '${hostScript}'\r\n`));
	assert.ok(launcher.includes(`$env:IBM_LAB_CAPTURE_STATE = '${layout.state}'\r\n`));
	assert.ok(launcher.startsWith("\uFEFF"));
	const manifest = JSON.parse(renderManifest(layout.wrapper, DEFAULT_EXTENSION_ID));
	assert.equal(manifest.name, HOST_NAME);
	assert.equal(manifest.type, "stdio");
	assert.equal(manifest.path, layout.wrapper);
	assert.deepEqual(manifest.allowed_origins, [`chrome-extension://${DEFAULT_EXTENSION_ID}/`]);
});

function writeBridgeFiles(layout, hostScript) {
	mkdirSync(layout.dir, { recursive: true });
	writeFileSync(layout.wrapper, renderWrapper());
	writeFileSync(layout.launcher, renderLauncher(ENV.DSH_DESKTOP_NODE_EXECUTABLE, hostScript, layout.state));
	writeFileSync(layout.manifest, renderManifest(layout.wrapper, DEFAULT_EXTENSION_ID));
}

test("status reports missing registry, install registers both browsers and views", () => {
	const { home, hostScript, layout } = fixture();
	writeBridgeFiles(layout, hostScript);
	const registry = fakeRegistry();
	const before = captureBridgeStatus({ home, hostScript, env: ENV, platform: "win32", exists: () => true, run: registry.run });
	assert.equal(before.ready, false);
	assert.equal(before.reason, "registry-missing");

	const installed = installCaptureBridge({
		home, hostScript, env: ENV, platform: "win32", exists: () => true, run: registry.run
	});
	assert.equal(installed.ready, true, installed.reason);
	assert.deepEqual(installed.browsers, { Chrome: true, Edge: true });
	assert.equal(registry.values.size, 4);
	assert.match(readFileSync(layout.manifest, "utf8"), new RegExp(DEFAULT_EXTENSION_ID));
});

test("status flags a launcher pointing at another runtime", () => {
	const { home, hostScript, layout } = fixture();
	writeBridgeFiles(layout, hostScript);
	writeFileSync(layout.launcher, renderLauncher("C:\\old\\node.exe", hostScript, layout.state));
	const registry = fakeRegistry();
	const status = captureBridgeStatus({ home, hostScript, env: ENV, platform: "win32", exists: () => true, run: registry.run });
	assert.equal(status.ready, false);
	assert.equal(status.reason, "launcher-stale");
});

test("status rejects manifests pointing at another origin or platform", () => {
	const { home, hostScript, layout } = fixture();
	writeBridgeFiles(layout, hostScript);
	writeFileSync(layout.manifest, JSON.stringify({ name: HOST_NAME, path: layout.wrapper, type: "stdio", allowed_origins: ["chrome-extension://other/"] }));
	const registry = fakeRegistry();
	const status = captureBridgeStatus({ home, hostScript, env: ENV, platform: "win32", exists: () => true, run: registry.run });
	assert.equal(status.ready, false);
	assert.equal(status.reason, "manifest-invalid");

	const linux = captureBridgeStatus({ home, hostScript, env: ENV, platform: "linux", exists: () => true, run: registry.run });
	assert.equal(linux.reason, "unsupported-platform");
});
