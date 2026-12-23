import test from "node:test";
import assert from "node:assert/strict";
import { splitChapterWritingUnits } from "../lib/review/evidence-matrix.js";

test("splitChapterWritingUnits splits mega-chapters with multiple depth-2 sub-routes into independent pools", () => {
	const root = { id: "ch3", title: "3. 五条技术路线" };
	const rows = [
		root,
		{ id: "s31", parentId: "ch3", title: "3.1 电阻抗谱" },
		{ id: "s311", parentId: "s31", title: "3.1.1 原理" },
		{ id: "s312", parentId: "s31", title: "3.1.2 临床" },
		{ id: "s32", parentId: "ch3", title: "3.2 医学影像" },
		{ id: "s321", parentId: "s32", title: "3.2.1 CT" },
		{ id: "s322", parentId: "s32", title: "3.2.2 MRI" }
	];
	const members = rows.map((r, i) => ({ sectionId: r.id, key: "S" + (i + 1), title: r.title }));
	const units = splitChapterWritingUnits({ root, rows, members });
	assert.equal(units.length, 2);
	assert.equal(units[0].label, "3.1 电阻抗谱");
	assert.deepEqual(units[0].members.map(m => m.sectionId), ["ch3", "s31", "s311", "s312"]);
	assert.equal(units[1].label, "3.2 医学影像");
	assert.deepEqual(units[1].members.map(m => m.sectionId), ["s32", "s321", "s322"]);
});

test("splitChapterWritingUnits keeps ordinary small chapters intact as a single unit", () => {
	const root = { id: "ch1", title: "1. 概述" };
	const rows = [root, { id: "s11", parentId: "ch1", title: "1.1 背景" }, { id: "s12", parentId: "ch1", title: "1.2 范围" }];
	const members = rows.map((r, i) => ({ sectionId: r.id, key: "S" + (i + 1), title: r.title }));
	const units = splitChapterWritingUnits({ root, rows, members });
	assert.equal(units.length, 1);
	assert.equal(units[0].label, "1. 概述");
	assert.equal(units[0].members.length, 3);
});
