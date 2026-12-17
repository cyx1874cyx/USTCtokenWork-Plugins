import assert from "node:assert/strict";
import { test } from "node:test";
import { NMR_STRUCTURE_ACCEPT, isNmrStructure } from "../client/src/nmr-files.js";

test("分子结构式输入接受常见图片格式", () => {
	const accepted = NMR_STRUCTURE_ACCEPT.split(",");
	for (const extension of [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".svg"]) {
		assert.ok(accepted.includes(extension), `accept 缺少 ${extension}`);
	}
	for (const name of ["structure.png", "PHOTO.JPG", "scan.jpeg", "drawing.webp", "chart.bmp", "shot.gif", "formula.svg", "ethanol.mol"]) {
		assert.equal(isNmrStructure(name), true, `${name} 应识别为结构文件`);
	}
	assert.equal(isNmrStructure("notes.txt"), false);
});
