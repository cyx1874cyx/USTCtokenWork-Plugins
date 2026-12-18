import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { OfficePreviewRenderer, resolveOfficePreviewRenderer } from "../lib/office-preview.js";
import { resolveOfficeKit } from "../lib/libreoffice-kit.js";

const FAKE_KIT_SOURCE = String.raw`import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const log = new URL("./calls.log", import.meta.url);

if (args[0] === "capabilities") {
	appendFileSync(log, "capabilities\n");
	console.log(JSON.stringify({
		runtime: { version: "0.2.3", backend: "native" },
		conversions: [{ inputs: ["docx"], outputs: ["pdf"] }]
	}));
} else if (args[0] === "convert") {
	const input = args[args.indexOf("--input") + 1];
	const output = args[args.indexOf("--output") + 1];
	appendFileSync(log, "convert " + input + " -> " + output + "\n");
	if (!readFileSync(input, "utf8").includes("FAKE-OFFICE-SOURCE")) {
		console.error("unexpected source");
		process.exitCode = 1;
	} else {
		writeFileSync(output, "%PDF-1.4\nfake kit pdf\n%%EOF", "utf8");
		console.log(JSON.stringify({ backend: "native", missingFonts: [], pageCount: 1, outputPath: output }));
	}
} else {
	console.error("unknown command");
	process.exitCode = 1;
}
`;

async function fakeKit(t) {
	const root = await mkdtemp(join(tmpdir(), "office-kit-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const kitPath = join(root, "fake-kit.mjs");
	await writeFile(kitPath, FAKE_KIT_SOURCE, "utf8");
	return { root, kitPath, logPath: join(root, "calls.log") };
}

test("Office 预览优先使用 DSH 自带 LibreOffice kit", async (t) => {
	const { kitPath } = await fakeKit(t);
	const resolved = await resolveOfficePreviewRenderer({
		env: { IBM_LAB_AGENT_OFFICE_KIT: kitPath },
		platform: "win32"
	});
	assert.equal(resolved.kind, "kit");
	assert.equal(resolved.command, kitPath);
	assert.equal(resolved.source, "dsh-kit");
	assert.equal(resolved.version, "libreoffice-kit 0.2.3");
	assert.equal(resolved.backend, "native");
});

test("Office 预览通过自带 kit 生成 PDF 并复用缓存", async (t) => {
	const { root, kitPath, logPath } = await fakeKit(t);
	const source = Buffer.from("FAKE-OFFICE-SOURCE");
	const sourceSha256 = createHash("sha256").update(source).digest("hex");
	const renderer = new OfficePreviewRenderer({
		cacheDir: join(root, "cache"),
		env: { IBM_LAB_AGENT_OFFICE_KIT: kitPath },
		timeoutMs: 30000
	});
	const status = await renderer.preflight();
	assert.equal(status.source, "dsh-kit");
	assert.equal(status.renderer, kitPath);

	const first = await renderer.render({ buffer: source, kind: "docx" });
	assert.equal(first.mime, "application/pdf");
	assert.match(first.buffer.toString("utf8"), /^%PDF-/);
	assert.equal(first.byteLength, first.buffer.length);
	assert.equal(first.sha256, createHash("sha256").update(first.buffer).digest("hex"));
	assert.equal(first.sourceSha256, sourceSha256);

	const second = await renderer.render({ buffer: source, kind: "docx" });
	assert.equal(second.sha256, first.sha256);
	const log = await readFile(logPath, "utf8");
	assert.equal((log.match(/^convert /gm) ?? []).length, 1);
	assert.match(log, /source\.docx -> .*source\.pdf/);
});

test("kit 不可用时回退到宿主 soffice", async () => {
	let kitCalls = 0;
	let sofficeCalls = 0;
	const resolved = await resolveOfficePreviewRenderer({
		env: {},
		platform: "linux",
		kitResolver: async () => {
			kitCalls += 1;
			return { cliPath: null, source: "unavailable", backend: undefined };
		},
		sofficeResolver: async ({ explicit, platform }) => {
			sofficeCalls += 1;
			assert.equal(explicit, undefined);
			assert.equal(platform, "linux");
			return { command: "/usr/bin/soffice", source: "paths", version: "LibreOffice test", detail: "/usr/bin/soffice", hint: "ok" };
		}
	});
	assert.equal(kitCalls, 1);
	assert.equal(sofficeCalls, 1);
	assert.equal(resolved.kind, "soffice");
	assert.equal(resolved.command, "/usr/bin/soffice");
	assert.equal(resolved.source, "paths");
});

test("模块解析不到时通过 DSH_HARNESS_NODE_MODULES 发现自带 kit", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "office-kit-harness-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const packageDir = join(root, "@deepseek-ai", "libreoffice-kit");
	await mkdir(join(packageDir, "lib"), { recursive: true });
	await writeFile(join(packageDir, "package.json"), JSON.stringify({ name: "@deepseek-ai/libreoffice-kit", version: "0.2.3" }), "utf8");
	const kitPath = join(packageDir, "lib", "cli.js");
	await writeFile(kitPath, FAKE_KIT_SOURCE, "utf8");

	const resolved = await resolveOfficeKit({
		env: { DSH_HARNESS_NODE_MODULES: root },
		importKit: async () => {
			throw new Error("module not resolvable");
		}
	});
	assert.equal(resolved.cliPath, kitPath);
	assert.equal(resolved.source, "path");
	assert.equal(resolved.backend, "native");
	assert.equal(resolved.version, "libreoffice-kit 0.2.3");
});

test("app.asar 内的 kit 候选优先映射到 app.asar.unpacked", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "office-kit-asar-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const asarNodeModules = join(root, "resources", "app.asar", "dsh", "node_modules");
	const asarKitDir = join(asarNodeModules, "@deepseek-ai", "libreoffice-kit");
	const unpackedKitDir = join(root, "resources", "app.asar.unpacked", "dsh", "node_modules", "@deepseek-ai", "libreoffice-kit");
	for (const dir of [asarKitDir, unpackedKitDir]) {
		await mkdir(join(dir, "lib"), { recursive: true });
		await writeFile(join(dir, "package.json"), JSON.stringify({ name: "@deepseek-ai/libreoffice-kit", version: "0.2.3" }), "utf8");
		await writeFile(join(dir, "lib", "cli.js"), FAKE_KIT_SOURCE, "utf8");
	}
	const unpackedCli = join(unpackedKitDir, "lib", "cli.js");

	const fromPath = await resolveOfficeKit({
		env: { DSH_HARNESS_NODE_MODULES: asarNodeModules },
		importKit: async () => {
			throw new Error("module not resolvable");
		}
	});
	assert.equal(fromPath.cliPath, unpackedCli);
	assert.equal(fromPath.source, "path");

	const fromModule = await resolveOfficeKit({
		env: {},
		importKit: async () => ({ cliPath: join(asarKitDir, "lib", "cli.js") })
	});
	assert.equal(fromModule.cliPath, unpackedCli);
	assert.equal(fromModule.source, "module");
});

test("显式 soffice 路径仍可覆盖自带 kit，关闭开关生效", async (t) => {	const { root, kitPath } = await fakeKit(t);
	const explicit = join(root, "missing-soffice.com");
	let kitCalls = 0;
	const resolved = await resolveOfficePreviewRenderer({
		explicit,
		env: { IBM_LAB_AGENT_OFFICE_KIT: kitPath },
		kitResolver: async () => {
			kitCalls += 1;
			return { cliPath: kitPath, source: "env", backend: "native" };
		},
		sofficeResolver: async ({ explicit: value }) => ({
			command: null,
			source: "explicit-missing",
			version: null,
			detail: `missing ${value}`,
			hint: "fix"
		})
	});
	assert.equal(kitCalls, 0);
	assert.equal(resolved.kind, "soffice");
	assert.equal(resolved.source, "explicit-missing");

	const disabled = await resolveOfficeKit({ env: { IBM_LAB_AGENT_OFFICE_KIT: "off" } });
	assert.equal(disabled.cliPath, null);
	assert.equal(disabled.source, "disabled");
});
