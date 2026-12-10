import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installVCRuntime, VCRT_PTH_CONTENT, VCRT_PTH_NAME } from "../lib/python-env.js";

test("installVCRuntime copies DLLs into Scripts, onnxruntime/capi, and pymupdf and writes _ibm_vcrt.pth", async () => {
	const root = await mkdtemp(join(tmpdir(), "ibm-vcrt-test-"));
	try {
		const vcrtDir = join(root, "vcrt");
		const venvDir = join(root, "venv");
		const scriptsDir = join(venvDir, "Scripts");
		const sitePackages = join(venvDir, "Lib", "site-packages");
		const ortDir = join(sitePackages, "onnxruntime", "capi");
		const pymupdfDir = join(sitePackages, "pymupdf");
		await mkdir(vcrtDir, { recursive: true });
		await mkdir(scriptsDir, { recursive: true });
		await mkdir(ortDir, { recursive: true });
		await mkdir(pymupdfDir, { recursive: true });

		await writeFile(join(vcrtDir, "msvcp140.dll"), "v14.4x-msvcp", "utf8");
		await writeFile(join(vcrtDir, "vcruntime140_1.dll"), "v14.4x-vcrt1", "utf8");

		await installVCRuntime(venvDir, { vcrtDir, platform: "win32" });

		for (const dir of [scriptsDir, ortDir, pymupdfDir]) {
			assert.equal(await readFile(join(dir, "msvcp140.dll"), "utf8"), "v14.4x-msvcp");
			assert.equal(await readFile(join(dir, "vcruntime140_1.dll"), "utf8"), "v14.4x-vcrt1");
		}
		const pthPath = join(sitePackages, VCRT_PTH_NAME);
		assert.equal(await readFile(pthPath, "utf8"), VCRT_PTH_CONTENT);

		// Idempotent: without force, existing DLLs are kept; with force, they are overwritten.
		await writeFile(join(pymupdfDir, "msvcp140.dll"), "old", "utf8");
		await installVCRuntime(venvDir, { vcrtDir, platform: "win32", force: false });
		assert.equal(await readFile(join(pymupdfDir, "msvcp140.dll"), "utf8"), "old");

		await installVCRuntime(venvDir, { vcrtDir, platform: "win32", force: true });
		assert.equal(await readFile(join(pymupdfDir, "msvcp140.dll"), "utf8"), "v14.4x-msvcp");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("installVCRuntime is a no-op on non-win32 platforms", async () => {
	const root = await mkdtemp(join(tmpdir(), "ibm-vcrt-linux-"));
	try {
		const vcrtDir = join(root, "vcrt");
		const venvDir = join(root, "venv");
		const sitePackages = join(venvDir, "Lib", "site-packages");
		await mkdir(vcrtDir, { recursive: true });
		await mkdir(join(sitePackages, "pymupdf"), { recursive: true });
		await writeFile(join(vcrtDir, "msvcp140.dll"), "x", "utf8");

		await installVCRuntime(venvDir, { vcrtDir, platform: "linux" });
		assert.equal(existsSync(join(sitePackages, "pymupdf", "msvcp140.dll")), false);
		assert.equal(existsSync(join(sitePackages, VCRT_PTH_NAME)), false);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
