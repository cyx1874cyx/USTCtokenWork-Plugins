import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { evaluateUpdate, inferMotherChannel, normalizeMotherChannel } from "../src/mother-update/catalog.js";
import { MotherUpdater } from "../lib/mother-updater.js";
import {
	OVERVIEW_RC_BLINK_MS,
	describeChannelSlot,
	shouldBlinkDiagnosticsButton,
} from "../client/src/update-channel-state.js";
import {
	isSubpluginCompatible,
	readCatalog,
	subpluginCatalogLocations,
} from "../lib/subplugin-catalog.js";

const sampleArtifact = () => ({ id: "github", url: "https://example.org/dsh-lab-agent.tgz", size: 12, sha256: "a".repeat(64) });

test("inferMotherChannel and cross-channel evaluateUpdate handle rc and preview accurately", () => {
	assert.equal(inferMotherChannel("0.8.0-rc.30"), "rc");
	assert.equal(inferMotherChannel("0.8.0-preview.5"), "preview");
	assert.equal(normalizeMotherChannel("preview"), "preview");
	assert.equal(normalizeMotherChannel("unknown", "rc"), "rc");

	// Installed preview (0.8.0-preview.5, cut from baseRc 0.8.0-rc.30) vs rc catalog still at 0.8.0-rc.30:
	// must NOT falsely treat 0.8.0-rc.30 as a newer update despite lexical 'rc' > 'preview'.
	const rcCatalogSameBase = {
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "0.8.0-rc.30",
		modes: { profile: { artifacts: [sampleArtifact()] } },
	};
	const noFalseRc = evaluateUpdate({
		catalog: rcCatalogSameBase,
		currentVersion: "0.8.0-preview.5",
		hostVersion: "0.2.2-rc.5",
		mode: "profile",
		baseRcVersion: "0.8.0-rc.30",
	});
	assert.equal(noFalseRc.hasNewer, false);
	assert.equal(noFalseRc.updateAvailable, false);
	assert.equal(noFalseRc.switchable, true);

	// Once 0.8.0-rc.31 is published, even a preview user sees the new milestone RC update.
	const rcCatalogNewer = { ...rcCatalogSameBase, version: "0.8.0-rc.31" };
	const newerRc = evaluateUpdate({
		catalog: rcCatalogNewer,
		currentVersion: "0.8.0-preview.5",
		hostVersion: "0.2.2-rc.5",
		mode: "profile",
		baseRcVersion: "0.8.0-rc.30",
	});
	assert.equal(newerRc.hasNewer, true);
	assert.equal(newerRc.updateAvailable, true);

	// Installed rc (0.8.0-rc.30) vs preview (0.8.0-preview.1 with baseRc 0.8.0-rc.30): preview is newer.
	const previewCatalog = {
		schema: 1,
		channel: "preview",
		package: "dsh-lab-agent",
		version: "0.8.0-preview.1",
		baseRc: "0.8.0-rc.30",
		modes: { profile: { artifacts: [sampleArtifact()] } },
	};
	const newerPreview = evaluateUpdate({
		catalog: previewCatalog,
		currentVersion: "0.8.0-rc.30",
		hostVersion: "0.2.2-rc.5",
		mode: "profile",
	});
	assert.equal(newerPreview.hasNewer, true);
	assert.equal(newerPreview.updateAvailable, true);
});

test("MotherUpdater.check probes rc and preview in parallel and only flags rcBlinkEligible on rc updates", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-parallel-channels-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	const profileDir = join(home, "profiles", "ibm-lab");
	await mkdir(profileDir, { recursive: true });
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab", dependencies: { "dsh-lab-agent": "0.8.0-rc.30" } }));

	const pkgVersion = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).version;
	const rcFile = join(root, "rc.json");
	const previewFile = join(root, "preview.json");

	// Case 1: Only preview has an update; RC is at current version -> NO blink!
	await writeFile(rcFile, JSON.stringify({
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: pkgVersion,
		modes: { profile: { artifacts: [sampleArtifact()] } },
	}));
	await writeFile(previewFile, JSON.stringify({
		schema: 1,
		channel: "preview",
		package: "dsh-lab-agent",
		version: "99.0.0-preview.1",
		baseRc: pkgVersion,
		modes: { profile: { artifacts: [sampleArtifact()] } },
	}));

	const updaterPreviewOnly = new MotherUpdater(null, {
		home,
		profileDir,
		catalogs: { rc: rcFile, preview: previewFile },
	});
	const checkPreviewOnly = await updaterPreviewOnly.check();
	assert.equal(checkPreviewOnly.channels.rc.update.updateAvailable, false);
	assert.equal(checkPreviewOnly.channels.preview.update.updateAvailable, true);
	assert.equal(checkPreviewOnly.rcBlinkEligible, false);
	assert.equal(shouldBlinkDiagnosticsButton(checkPreviewOnly), false);
	assert.equal(OVERVIEW_RC_BLINK_MS, 3000);

	const previewDesc = describeChannelSlot(checkPreviewOnly, "preview");
	assert.equal(previewDesc.badge, "可更新");
	assert.equal(previewDesc.action.channel, "preview");
	const rcDesc = describeChannelSlot(checkPreviewOnly, "rc");
	assert.equal(rcDesc.badge, "当前版本");
	assert.equal(rcDesc.action, null);

	// Case 2: RC has an update -> rcBlinkEligible is true (3-second blink on overview)!
	await writeFile(rcFile, JSON.stringify({
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "99.0.0-rc.1",
		modes: { profile: { artifacts: [sampleArtifact()] } },
	}));
	const checkRcUpdate = await updaterPreviewOnly.check();
	assert.equal(checkRcUpdate.channels.rc.update.updateAvailable, true);
	assert.equal(checkRcUpdate.rcBlinkEligible, true);
	assert.equal(shouldBlinkDiagnosticsButton(checkRcUpdate), true);
});

test("workbench CSS defines 3-second blink animation for overview diagnostics button", async () => {
	const cssSource = await readFile(new URL("../client/src/workbench.css.js", import.meta.url), "utf8");
	assert.match(cssSource, /\.ib-overview-diag\[data-rc-blink="true"\][^}]*animation:ib-overview-diag-blink \.6s ease-in-out 5/);
	assert.match(cssSource, /@keyframes ib-overview-diag-blink/);
});

test("subplugin catalog reads decoupled catalogs/latest.json first and falls back to legacy mother-version catalog", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-subplugin-decouple-"));
	t.after(() => rm(root, { recursive: true, force: true }));

	const locations = subpluginCatalogLocations({ motherVersion: "0.8.0-preview.7" });
	assert.match(locations[0], /catalogs\/latest\.json$/);
	assert.match(locations[1], /catalogs\/latest\.json$/);
	assert.match(locations[2], /catalogs\/0\.8\.0-preview\.7\.json$/);

	const requested = [];
	const mockFetch = async (url) => {
		requested.push(url);
		if (url.endsWith("/catalogs/latest.json")) {
			return {
				ok: true,
				status: 200,
				async text() {
					return JSON.stringify({
						schema: 1,
						plugins: {
							literature: {
								package: "@ibm-lab/literature",
								version: "0.2.15",
								sources: [{ id: "github", url: "https://example.org/lit-0.2.15.tgz" }],
							},
						},
					});
				},
			};
		}
		return { ok: false, status: 404, async text() { return ""; } };
	};

	const previousEnv = process.env.IBM_LAB_SUBPLUGIN_CATALOG;
	delete process.env.IBM_LAB_SUBPLUGIN_CATALOG;
	try {
		const loaded = await readCatalog({
			fetchImpl: mockFetch,
			localPath: join(root, "non-existent.json"),
			motherVersion: "0.8.0-preview.99",
		});
		assert.equal(loaded.plugins.literature.version, "0.2.15");
		assert.equal(requested.length, 1);
		assert.match(requested[0], /catalogs\/latest\.json$/);
	} finally {
		if (previousEnv !== undefined) process.env.IBM_LAB_SUBPLUGIN_CATALOG = previousEnv;
	}

	assert.equal(isSubpluginCompatible({ version: "0.2.15" }, "0.8.0-preview.99"), true);
	assert.equal(isSubpluginCompatible({ version: "0.2.15", mother: { min: "0.9.0-rc.1" } }, "0.8.0-rc.30"), false);
	assert.equal(isSubpluginCompatible({ version: "0.2.15", mother: { min: "0.8.0-rc.1" } }, "0.8.0-rc.30"), true);
});

test("MotherUpdater.apply uses the same RC extension catalog that check() advertises on preview channel", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-ext-parity-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	const profileDir = join(home, "profiles", "ibm-lab");
	const extensionDir = join(home, "lab-agent", "extension");
	await mkdir(profileDir, { recursive: true });
	await mkdir(extensionDir, { recursive: true });
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab", dependencies: { "dsh-lab-agent": "0.8.0-preview.2" } }));
	await writeFile(join(extensionDir, "extension.json"), JSON.stringify({ schema: 1, version: "0.11.0" }));

	const rcFile = join(root, "rc.json");
	const previewFile = join(root, "preview.json");
	await writeFile(rcFile, JSON.stringify({
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "0.8.0-rc.30",
		modes: { profile: { artifacts: [sampleArtifact()] } },
		extension: { version: "0.12.0", artifacts: [{ id: "github", url: "https://example.org/ext-0.12.0.zip", size: 24, sha256: "b".repeat(64) }] },
	}));
	await writeFile(previewFile, JSON.stringify({
		schema: 1,
		channel: "preview",
		package: "dsh-lab-agent",
		version: "0.8.0-preview.2",
		baseRc: "0.8.0-rc.30",
		modes: { profile: { artifacts: [sampleArtifact()] } },
		extension: { version: "0.11.0", artifacts: [{ id: "github", url: "https://example.org/ext-0.11.0.zip", size: 20, sha256: "c".repeat(64) }] },
	}));

	let capturedPlan = null;
	const updater = new MotherUpdater(null, {
		home,
		profileDir,
		extensionDir,
		channel: "preview",
		catalogs: { rc: rcFile, preview: previewFile },
	});
	updater.launch = async (planPath) => {
		capturedPlan = JSON.parse(await readFile(planPath, "utf8"));
	};

	const checked = await updater.check();
	assert.equal(checked.extension.availableVersion, "0.12.0");
	assert.equal(checked.canUpdateExtension, true);

	await updater.apply({ actions: ["extension"] });
	assert.equal(capturedPlan?.extension?.version, "0.12.0");
	assert.equal(capturedPlan?.extension?.url, "https://example.org/ext-0.12.0.zip");
});

test("MotherUpdater.check preserves legacy DSH_HOME/lab-agent/mother.catalog.json override", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-legacy-local-catalog-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	const profileDir = join(home, "profiles", "ibm-lab");
	await mkdir(join(home, "lab-agent"), { recursive: true });
	await mkdir(profileDir, { recursive: true });
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab", dependencies: { "dsh-lab-agent": "0.8.0-rc.30" } }));
	await writeFile(join(home, "lab-agent", "mother.catalog.json"), JSON.stringify({
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "99.1.0-rc.1",
		modes: { profile: { artifacts: [sampleArtifact()] } },
	}));

	const updater = new MotherUpdater(null, { home, profileDir });
	const checked = await updater.check();
	assert.equal(checked.catalogVersion, "99.1.0-rc.1");
	assert.equal(checked.channels.rc.available, true);
	assert.equal(checked.channels.rc.catalogVersion, "99.1.0-rc.1");
	assert.equal(checked.channels.preview.available, false);
	assert.equal(checked.rcBlinkEligible, true);
});

test("MotherUpdater.apply rejects same-channel downgrade even when channel is explicitly passed", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-no-downgrade-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	const profileDir = join(home, "profiles", "ibm-lab");
	await mkdir(profileDir, { recursive: true });
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab", dependencies: { "dsh-lab-agent": "0.8.0-rc.30" } }));

	const pkgVersion = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).version;
	const sameChannel = inferMotherChannel(pkgVersion);
	const staleFile = join(root, "stale.json");
	await writeFile(staleFile, JSON.stringify({
		schema: 1,
		channel: sameChannel,
		package: "dsh-lab-agent",
		version: sameChannel === "preview" ? "0.0.1-preview.1" : "0.0.1-rc.1",
		modes: { profile: { artifacts: [sampleArtifact()] } },
	}));

	const updater = new MotherUpdater(null, {
		home,
		profileDir,
		catalogs: { [sameChannel]: staleFile },
	});
	await assert.rejects(
		() => updater.apply({ actions: ["mother"], channel: sameChannel }),
		(err) => err?.code === "latest"
	);
});

test("MotherUpdater.apply allows extension-only update when active preview catalog is unavailable", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "lab-ext-only-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const home = join(root, "home");
	const profileDir = join(home, "profiles", "ibm-lab");
	const extensionDir = join(home, "lab-agent", "extension");
	await mkdir(profileDir, { recursive: true });
	await mkdir(extensionDir, { recursive: true });
	await writeFile(join(profileDir, "package.json"), JSON.stringify({ name: "dsh-profile-ibm-lab", dependencies: { "dsh-lab-agent": "0.8.0-preview.2" } }));
	await writeFile(join(extensionDir, "extension.json"), JSON.stringify({ schema: 1, version: "0.11.0" }));

	const rcFile = join(root, "rc.json");
	await writeFile(rcFile, JSON.stringify({
		schema: 1,
		channel: "rc",
		package: "dsh-lab-agent",
		version: "0.8.0-rc.30",
		modes: { profile: { artifacts: [sampleArtifact()] } },
		extension: { version: "0.12.1", artifacts: [{ id: "github", url: "https://example.org/ext-0.12.1.zip", size: 24, sha256: "d".repeat(64) }] },
	}));

	let capturedPlan = null;
	const updater = new MotherUpdater(null, {
		home,
		profileDir,
		extensionDir,
		channel: "preview",
		catalogs: { rc: rcFile, preview: join(root, "missing-preview.json") },
	});
	updater.launch = async (planPath) => {
		capturedPlan = JSON.parse(await readFile(planPath, "utf8"));
	};

	const checked = await updater.check();
	assert.equal(checked.channels.preview.available, false);
	assert.equal(checked.extension.availableVersion, "0.12.1");

	await updater.apply({ actions: ["extension"] });
	assert.equal(capturedPlan?.extension?.version, "0.12.1");
	assert.equal(capturedPlan?.mother, null);
});
