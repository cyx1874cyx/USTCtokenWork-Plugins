import assert from "node:assert/strict";
import { test } from "node:test";
import { officePdfService } from "../lib/runtime-tool.js";

test("PDF 预览状态优先报告宿主 officeToPdf", () => {
	const service = officePdfService({ convert() {} }, { command: "kit", kind: "kit" });
	assert.deepEqual(service, { available: true, name: "officeToPdf", hint: "" });
});

test("宿主 officeToPdf 缺失时认可本地 LibreOffice 渲染器", () => {
	assert.deepEqual(
		officePdfService(undefined, { command: "kit.js", kind: "kit", source: "dsh-kit" }),
		{ available: true, name: "libreoffice-kit", hint: "" }
	);
	assert.deepEqual(
		officePdfService(undefined, { command: "soffice", kind: "soffice", source: "paths" }),
		{ available: true, name: "soffice", hint: "" }
	);
	const missing = officePdfService(undefined, { command: null, kind: "soffice", source: "unavailable" });
	assert.equal(missing.available, false);
	assert.equal(missing.name, "");
	assert.match(missing.hint, /Word\/PPT/);
});
