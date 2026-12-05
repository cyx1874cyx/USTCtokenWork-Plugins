import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const components = readFileSync(new URL("../client/src/components-nmr.js", import.meta.url), "utf8");
const onboarding = readFileSync(new URL("../client/src/onboarding/nmr-onboarding.js", import.meta.url), "utf8");

test("面板接入首次指引与帮助入口", () => {
	assert.match(components, /NmrOnboarding/);
	assert.match(components, /readOnboardingState/);
	assert.match(components, /writeOnboardingState/);
	assert.match(components, /shouldShowOnboarding/);
	assert.match(components, /新手指引/);
});

test("指引组件提供跳过、完成和分步导航，并从 D4 状态取降级信息", () => {
	assert.match(onboarding, /data-ibm-nmr-onboarding/);
	assert.match(onboarding, /onClose\?\.\("skipped"\)/);
	assert.match(onboarding, /onClose\?\.\("read"\)/);
	assert.match(onboarding, /上一步/);
	assert.match(onboarding, /下一步/);
	assert.match(onboarding, /onboardingSteps\(\{/);
	assert.match(onboarding, /mnova\?\.phase/);
	assert.match(onboarding, /mnova\?\.guidance/);
	assert.doesNotMatch(onboarding, /entryIdentity/);
});

test("首次显示只在未读/未跳过时触发", () => {
	assert.match(components, /shouldShowOnboarding\(readOnboardingState\(onboardingStorage,projectId\)\)/);
	assert.match(components, /writeOnboardingState\(onboardingStorage,projectId,status\)/);
});
