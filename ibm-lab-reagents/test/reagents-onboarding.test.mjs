import assert from "node:assert/strict";
import { test } from "node:test";
import {
	REAGENTS_ONBOARDING_STAGE,
	REAGENTS_ONBOARDING_STORAGE_KEY,
	computeReagentsPopoverLayout,
	markReagentsOnboardingDone,
	readReagentsOnboardingState,
	resetReagentsOnboardingState,
	resolveReagentsVisibleSteps,
	shouldAutoStartReagentsGuide
} from "../client/src/reagents-onboarding-state.js";

function createMemoryStorage(initial = {}) {
	const map = new Map(Object.entries(initial));
	return {
		getItem(key) { return map.has(key) ? map.get(key) : null; },
		setItem(key, value) { map.set(key, String(value)); },
		removeItem(key) { map.delete(key); }
	};
}

test("试剂指引完成态可持久化、跳过与重置", () => {
	const storage = createMemoryStorage();
	assert.equal(shouldAutoStartReagentsGuide(storage), true);
	markReagentsOnboardingDone(storage);
	assert.equal(shouldAutoStartReagentsGuide(storage), false);
	assert.deepEqual(readReagentsOnboardingState(storage), { main: true });
	assert.equal(JSON.parse(storage.getItem(REAGENTS_ONBOARDING_STORAGE_KEY)).main, true);
	resetReagentsOnboardingState(storage);
	assert.equal(shouldAutoStartReagentsGuide(storage), true);
});

test("存储不可用时保留内存完成态", () => {
	const broken = {
		getItem() { throw new Error("denied"); },
		setItem() { throw new Error("denied"); },
		removeItem() { throw new Error("denied"); }
	};
	resetReagentsOnboardingState(broken);
	markReagentsOnboardingDone(broken);
	assert.equal(shouldAutoStartReagentsGuide(broken), false);
});

test("可见步骤按目标过滤并保留 fallback", () => {
	const onlyImport = resolveReagentsVisibleSteps(selector => selector === '[data-reagents-guide="import"]');
	assert.deepEqual(onlyImport.map(step => step.id), ["import"]);
	const withFallback = resolveReagentsVisibleSteps(selector => selector === '[data-reagents-guide="sources"]');
	assert.ok(withFallback.some(step => step.id === "sources"));
	assert.ok(withFallback.some(step => step.id === "cloud"));
	assert.ok(withFallback.some(step => step.id === "favorites"));
	assert.equal(REAGENTS_ONBOARDING_STAGE.steps.length, 7);
});

test("聚光灯卡片始终保持在视口内并在溢出时翻转", () => {
	const viewport = { width: 1200, height: 800 };
	const popover = { width: 360, height: 200 };
	const bottom = computeReagentsPopoverLayout({ top: 100, left: 400, width: 200, height: 40 }, viewport, popover, "bottom");
	assert.equal(bottom.placement, "bottom");
	const flipped = computeReagentsPopoverLayout({ top: 700, left: 400, width: 200, height: 80 }, viewport, popover, "bottom");
	assert.notEqual(flipped.placement, "bottom");
	assert.ok(flipped.top >= 16);
	const centered = computeReagentsPopoverLayout(null, viewport, popover);
	assert.equal(centered.placement, "center");
});
