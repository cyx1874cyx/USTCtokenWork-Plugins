import test from "node:test";
import assert from "node:assert/strict";
import { workbenchCss } from "../client/src/workbench.css.js";
import {
	ONBOARDING_STAGES,
	ONBOARDING_STORAGE_KEY,
	computePopoverLayout,
	markOnboardingStageDone,
	readOnboardingState,
	resetOnboardingState,
	resolveVisibleSteps,
	shouldAutoStartStage,
} from "../client/src/onboarding-state.js";

function createMemoryStorage(initial = {}) {
	const map = new Map(Object.entries(initial));
	return {
		getItem(key) {
			return map.has(key) ? map.get(key) : null;
		},
		setItem(key, value) {
			map.set(key, String(value));
		},
		removeItem(key) {
			map.delete(key);
		},
	};
}

test("onboarding stages persist independently and reset cleanly", () => {
	const storage = createMemoryStorage();
	resetOnboardingState(storage);

	assert.equal(shouldAutoStartStage("overview", storage), true);
	assert.equal(shouldAutoStartStage("workspace", storage), true);
	assert.equal(shouldAutoStartStage("unknown", storage), false);

	markOnboardingStageDone("overview", storage);
	assert.deepEqual(readOnboardingState(storage), { overview: true, workspace: false });
	assert.equal(shouldAutoStartStage("overview", storage), false);
	assert.equal(shouldAutoStartStage("workspace", storage), true);

	markOnboardingStageDone("workspace", storage);
	assert.deepEqual(readOnboardingState(storage), { overview: true, workspace: true });
	assert.equal(shouldAutoStartStage("workspace", storage), false);

	resetOnboardingState(storage);
	assert.equal(storage.getItem(ONBOARDING_STORAGE_KEY), null);
	assert.deepEqual(readOnboardingState(storage), { overview: false, workspace: false });
	assert.equal(shouldAutoStartStage("overview", storage), true);
});

test("onboarding state falls back to memory when storage throws or holds invalid JSON", () => {
	const brokenStorage = {
		getItem() { throw new Error("storage denied"); },
		setItem() { throw new Error("storage denied"); },
		removeItem() { throw new Error("storage denied"); },
	};
	resetOnboardingState(brokenStorage);
	assert.deepEqual(readOnboardingState(brokenStorage), { overview: false, workspace: false });

	markOnboardingStageDone("overview", brokenStorage);
	assert.deepEqual(readOnboardingState(brokenStorage), { overview: true, workspace: false });

	const corrupted = createMemoryStorage({ [ONBOARDING_STORAGE_KEY]: "{not-json" });
	assert.deepEqual(readOnboardingState(corrupted), { overview: true, workspace: false });

	resetOnboardingState(brokenStorage);
});

test("onboarding state preserves in-memory completion when setItem fails over stale storage", () => {
	const backing = createMemoryStorage({
		[ONBOARDING_STORAGE_KEY]: JSON.stringify({ overview: true, workspace: false }),
	});
	let failWrites = true;
	const quotaExhaustedStorage = {
		getItem(key) { return backing.getItem(key); },
		setItem(key, value) {
			if (failWrites) throw new Error("QuotaExceededError");
			backing.setItem(key, value);
		},
		removeItem(key) {
			if (failWrites) throw new Error("QuotaExceededError");
			backing.removeItem(key);
		},
	};

	assert.equal(shouldAutoStartStage("workspace", quotaExhaustedStorage), true);
	markOnboardingStageDone("workspace", quotaExhaustedStorage);
	// Even though storage still contains stale workspace:false, subsequent reads must
	// prefer the newer in-memory state instead of reopening the dismissed guide.
	assert.deepEqual(readOnboardingState(quotaExhaustedStorage), { overview: true, workspace: true });
	assert.equal(shouldAutoStartStage("workspace", quotaExhaustedStorage), false);

	// Once writes recover, reset persists normally again.
	failWrites = false;
	resetOnboardingState(quotaExhaustedStorage);
	assert.equal(backing.getItem(ONBOARDING_STORAGE_KEY), null);
	assert.equal(shouldAutoStartStage("overview", quotaExhaustedStorage), true);
});

test("resolveVisibleSteps skips missing targets, honors fallbackTarget, and degrades gracefully", () => {
	const onlyChatToggle = resolveVisibleSteps(
		"workspace",
		selector => selector === '[data-onboarding-target="workspace-chat-toggle"]'
	);
	assert.deepEqual(onlyChatToggle.map(step => step.id), ["workspace-chat"]);

	const noneVisible = resolveVisibleSteps("overview", () => false);
	assert.equal(noneVisible.length, ONBOARDING_STAGES.overview.steps.length);
});

test("computePopoverLayout keeps card inside viewport, flips on overflow, and centers when target is missing", () => {
	const centered = computePopoverLayout(null, { width: 1200, height: 800 }, { width: 360, height: 220 });
	assert.equal(centered.placement, "center");
	assert.equal(centered.left, 420);
	assert.equal(centered.top, 290);

	// Target near bottom edge: preferred "bottom" overflows and must flip to "top".
	const flipped = computePopoverLayout(
		{ top: 720, left: 400, width: 200, height: 50 },
		{ width: 1200, height: 800 },
		{ width: 360, height: 200 },
		"bottom"
	);
	assert.equal(flipped.placement, "top");
	assert.ok(flipped.top >= 16 && flipped.top + 200 <= 784);

	// Target near left edge: horizontal position must clamp inside safe margin.
	const clamped = computePopoverLayout(
		{ top: 40, left: 10, width: 60, height: 40 },
		{ width: 1200, height: 800 },
		{ width: 360, height: 200 },
		"bottom"
	);
	assert.equal(clamped.placement, "bottom");
	assert.ok(clamped.left >= 16);
});

test("workbench CSS keeps literature header toolbar beside title when right guide opens", () => {
	assert.doesNotMatch(
		workbenchCss,
		/\[data-ib-guide=open\][^\n]*\.ib-lit-head-slot\{[^}]*flex-basis:100%/
	);
	assert.match(
		workbenchCss,
		/\[data-ib-guide=open\][^\n]*\.ib-lit-head-slot\{position:static;flex:1 1 0;min-width:0\}/
	);
	assert.match(
		workbenchCss,
		/\[data-ib-guide=open\][^\n]*\.ib-lit-toolbar\{flex-wrap:wrap;gap:6px;max-width:100%\}/
	);
	assert.doesNotMatch(workbenchCss, /\.ib-lit-head-slot\{[^}]*overflow/);
});
