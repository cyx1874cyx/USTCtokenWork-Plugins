import assert from "node:assert/strict";
import { test } from "node:test";
import {
	ONBOARDING_KEY_PREFIX,
	clampOnboardingIndex,
	clearOnboardingState,
	createMemoryStorage,
	onboardingKey,
	onboardingSteps,
	readOnboardingState,
	shouldShowOnboarding,
	writeOnboardingState
} from "../client/src/onboarding/state.js";

const NOW = "2026-12-05T12:00:00.000Z";

test("首次进入没有状态时显示，已读/已跳过都不再自动显示", () => {
	const storage = createMemoryStorage();
	const unseen = readOnboardingState(storage, "proj-1");
	assert.equal(unseen.status, "unseen");
	assert.equal(shouldShowOnboarding(unseen), true);

	assert.equal(writeOnboardingState(storage, "proj-1", "read", NOW), true);
	assert.deepEqual(readOnboardingState(storage, "proj-1"), { status: "read", version: 1, updatedAt: NOW });
	assert.equal(shouldShowOnboarding(readOnboardingState(storage, "proj-1")), false);

	writeOnboardingState(storage, "proj-1", "skipped", NOW);
	assert.equal(readOnboardingState(storage, "proj-1").status, "skipped");
	assert.equal(shouldShowOnboarding(readOnboardingState(storage, "proj-1")), false);
});

test("状态按课题隔离，帮助入口重开不改变已读/已跳过", () => {
	const storage = createMemoryStorage();
	writeOnboardingState(storage, "proj-1", "read", NOW);
	assert.equal(shouldShowOnboarding(readOnboardingState(storage, "proj-2")), true);
	assert.equal(onboardingKey("proj-1"), `${ONBOARDING_KEY_PREFIX}:proj-1`);
	assert.equal(clearOnboardingState(storage, "proj-1"), true);
	assert.equal(readOnboardingState(storage, "proj-1").status, "unseen");
});

test("坏 JSON、旧版本与非法状态回退为未读而不抛错", () => {
	const storage = createMemoryStorage();
	storage.setItem(onboardingKey("p"), "{bad json");
	assert.equal(readOnboardingState(storage, "p").status, "unseen");
	storage.setItem(onboardingKey("p"), JSON.stringify({ version: 0, status: "read" }));
	assert.equal(readOnboardingState(storage, "p").status, "unseen");
	storage.setItem(onboardingKey("p"), JSON.stringify({ version: 1, status: "done" }));
	assert.equal(readOnboardingState(storage, "p").status, "unseen");
	assert.throws(() => writeOnboardingState(storage, "p", "done"), /只能/);
});

test("降级场景与 D4 状态联动，第二步展示警告与定位提示", () => {
	const ready = onboardingSteps({ phase: "ready" });
	assert.equal(ready.length, 4);
	assert.equal(ready[1].tone, "ok");
	assert.match(ready[1].body, /已就绪/);

	const degraded = onboardingSteps({ phase: "degraded", guidance: ["安装 Mnova", "配置 Python 桥接"] });
	assert.equal(degraded[1].tone, "warning");
	assert.match(degraded[1].body, /未检测到可用的 Mnova/);
	assert.match(degraded[1].body, /安装 Mnova/);
	assert.match(degraded[1].body, /配置 Python 桥接/);

	const partial = onboardingSteps({ phase: "partial" });
	assert.equal(partial[1].tone, "warning");
	assert.match(partial[1].body, /部分受限/);
	assert.equal(onboardingSteps({ phase: "unknown" })[1].tone, "info");
});

test("步骤索引被限制在有效范围", () => {
	assert.equal(clampOnboardingIndex(-2, 4), 0);
	assert.equal(clampOnboardingIndex(9, 4), 3);
	assert.equal(clampOnboardingIndex(2, 4), 2);
	assert.equal(clampOnboardingIndex(Number.NaN, 4), 0);
	assert.equal(clampOnboardingIndex(1, 0), 0);
});
