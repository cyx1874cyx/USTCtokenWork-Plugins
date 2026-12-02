import test from "node:test";
import assert from "node:assert/strict";
import {
	LIT_ONBOARDING_STAGES,
	LIT_ONBOARDING_STORAGE_KEY,
	computeLitPopoverLayout,
	markLitOnboardingStageDone,
	readLitOnboardingState,
	resetLitOnboardingState,
	resolveLitVisibleSteps,
	shouldAutoStartLitStage,
} from "../client/src/lit-onboarding-state.js";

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

test("literature onboarding stages persist independently and reset cleanly", () => {
	const storage = createMemoryStorage();
	resetLitOnboardingState(storage);

	assert.equal(shouldAutoStartLitStage("catalog", storage), true);
	assert.equal(shouldAutoStartLitStage("search", storage), true);
	assert.equal(shouldAutoStartLitStage("review", storage), true);
	assert.equal(shouldAutoStartLitStage("reader", storage), true);
	assert.equal(shouldAutoStartLitStage("unknown", storage), false);

	markLitOnboardingStageDone("catalog", storage);
	assert.deepEqual(readLitOnboardingState(storage), { catalog: true, search: false, review: false, reader: false });
	assert.equal(shouldAutoStartLitStage("catalog", storage), false);
	assert.equal(shouldAutoStartLitStage("search", storage), true);
	assert.equal(shouldAutoStartLitStage("review", storage), true);
	assert.equal(shouldAutoStartLitStage("reader", storage), true);

	markLitOnboardingStageDone("search", storage);
	assert.deepEqual(readLitOnboardingState(storage), { catalog: true, search: true, review: false, reader: false });
	assert.equal(shouldAutoStartLitStage("search", storage), false);
	assert.equal(shouldAutoStartLitStage("review", storage), true);

	markLitOnboardingStageDone("review", storage);
	markLitOnboardingStageDone("reader", storage);
	assert.deepEqual(readLitOnboardingState(storage), { catalog: true, search: true, review: true, reader: true });
	assert.equal(shouldAutoStartLitStage("review", storage), false);
	assert.equal(shouldAutoStartLitStage("reader", storage), false);

	resetLitOnboardingState(storage);
	assert.equal(storage.getItem(LIT_ONBOARDING_STORAGE_KEY), null);
	assert.deepEqual(readLitOnboardingState(storage), { catalog: false, search: false, review: false, reader: false });
});

test("literature onboarding preserves in-memory completion when setItem fails over stale storage", () => {
	const backing = createMemoryStorage({
		[LIT_ONBOARDING_STORAGE_KEY]: JSON.stringify({ catalog: true, search: false, review: false, reader: false }),
	});
	let failWrites = true;
	const quotaStorage = {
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

	assert.equal(shouldAutoStartLitStage("reader", quotaStorage), true);
	markLitOnboardingStageDone("reader", quotaStorage);
	assert.deepEqual(readLitOnboardingState(quotaStorage), { catalog: true, search: false, review: false, reader: true });
	assert.equal(shouldAutoStartLitStage("reader", quotaStorage), false);

	failWrites = false;
	resetLitOnboardingState(quotaStorage);
	assert.equal(backing.getItem(LIT_ONBOARDING_STORAGE_KEY), null);
	assert.equal(shouldAutoStartLitStage("catalog", quotaStorage), true);
});

test("literature onboarding handles broken storage and invalid JSON safely", () => {
	const brokenStorage = {
		getItem() { throw new Error("denied"); },
		setItem() { throw new Error("denied"); },
		removeItem() { throw new Error("denied"); },
	};
	resetLitOnboardingState(brokenStorage);
	markLitOnboardingStageDone("catalog", brokenStorage);
	assert.deepEqual(readLitOnboardingState(brokenStorage), { catalog: true, search: false, review: false, reader: false });

	const corrupted = createMemoryStorage({ [LIT_ONBOARDING_STORAGE_KEY]: "{bad-json" });
	assert.deepEqual(readLitOnboardingState(corrupted), { catalog: true, search: false, review: false, reader: false });

	resetLitOnboardingState(brokenStorage);
});

test("resolveLitVisibleSteps honors fallbackTarget and degrades gracefully when none match", () => {
	const dualControlsOnly = resolveLitVisibleSteps(
		"reader",
		selector => selector === '[data-lit-guide="reader-controls"]'
	);
	assert.deepEqual(dualControlsOnly.map(step => step.id), ["reader-tabs"]);

	const catalogFallback = resolveLitVisibleSteps(
		"catalog",
		selector => selector === '[data-lit-guide="catalog-list"]'
	);
	assert.deepEqual(catalogFallback.map(step => step.id), ["lit-detail"]);

	const noneVisible = resolveLitVisibleSteps("catalog", () => false);
	assert.equal(noneVisible.length, LIT_ONBOARDING_STAGES.catalog.steps.length);
});

test("computeLitPopoverLayout keeps card inside viewport and flips on overflow", () => {
	const centered = computeLitPopoverLayout(null, { width: 1200, height: 800 }, { width: 360, height: 220 });
	assert.equal(centered.placement, "center");
	assert.equal(centered.left, 420);
	assert.equal(centered.top, 290);

	const flipped = computeLitPopoverLayout(
		{ top: 720, left: 400, width: 200, height: 50 },
		{ width: 1200, height: 800 },
		{ width: 360, height: 200 },
		"bottom"
	);
	assert.equal(flipped.placement, "top");
	assert.ok(flipped.top >= 16 && flipped.top + 200 <= 784);
});

test("onboarding splits deep reading, search tasks, and review workflows into dedicated stages", () => {
	const catalogIds = new Set(LIT_ONBOARDING_STAGES.catalog.steps.map(step => step.id));
	assert.ok(catalogIds.has("lit-upload"));
	assert.ok(catalogIds.has("lit-folders"));
	assert.ok(catalogIds.has("lit-templates"));
	assert.ok(catalogIds.has("lit-detail"));
	assert.equal(catalogIds.has("lit-search-flow"), false);
	assert.equal(catalogIds.has("lit-database"), false);

	const searchById = new Map(LIT_ONBOARDING_STAGES.search.steps.map(step => [step.id, step]));
	assert.ok(searchById.has("search-create"));
	assert.ok(searchById.has("search-database"));
	assert.ok(searchById.has("search-candidates"));
	assert.ok(searchById.has("search-to-reading"));
	assert.match(searchById.get("search-create").body, /新建检索任务/);
	assert.match(searchById.get("search-database").body, /Web of Science.*Scopus.*开放库/);

	const reviewById = new Map(LIT_ONBOARDING_STAGES.review.steps.map(step => [step.id, step]));
	assert.ok(reviewById.has("review-create"));
	assert.ok(reviewById.has("review-templates"));
	assert.ok(reviewById.has("review-workflow"));
	assert.match(reviewById.get("review-create").body, /新建综述/);
	assert.match(reviewById.get("review-templates").body, /\.docx/);
});
