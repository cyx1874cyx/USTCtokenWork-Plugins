// 科研模式下让空侧栏的默认页落到「文件」。
//
// 宿主自带的浏览器 / 终端扩展也会注册 guide 条目；DSH 的默认页规则是「恰好一个
// 入口 → 直接打开它；零个或多个 → 打开『选择类型』开始页」。这些内置入口不在本仓库
// 的注册控制范围内，因此播种默认页时只保留文件入口。
//
// 但开始页正文与默认页共用 guide()：不能全局收窄，否则手动「+」打开的选择页也只剩
// 文件。播种发生在标签写入布局之前，此时活动停靠栏还没有活动标签；手动打开的指南页
// 在正文渲染时已经是停靠栏的活动标签。用这一点区分两者——`commandTarget(null)` 只读
// 活动停靠栏，不会把浮窗里的指南页算进来。
import { currentMode } from "./mode.js";

const FILES_KIND = "files";
const PATCHED = Symbol.for("ibm.lab:research-guide-seed");

/**
 * 安装科研模式的 guide 播种收窄。
 *
 * `guide()` 被默认页生成与开始页正文共同读取；返回值按「源数组 + 模式 + 活动停靠栏
 * 是否已有标签」缓存，保持引用稳定，避免 useSyncExternalStore 反复重渲染。
 *
 * @param ctx - Cordis 装配面，负责卸载时恢复。
 * @param tabs - `ctx.sidebarRightTabs` 注册表。
 * @param sidebarRight - 右侧栏控制器，用于区分播种与手动打开。
 * @returns 恢复函数。
 */
export function installResearchGuideSeed(ctx, tabs, sidebarRight) {
	if (typeof tabs?.guide !== "function" || tabs[PATCHED] !== undefined) return () => {};
	const original = tabs.guide;
	let source;
	let mode;
	let dockTabOpen;
	let result;
	const dockHasTab = () => {
		try {
			const target = sidebarRight?.commandTarget?.(null);
			if (target === undefined) return false;
			return target.tabId !== undefined;
		} catch {
			return true;
		}
	};
	const guide = () => {
		const nextSource = original.call(tabs);
		const nextMode = currentMode();
		const nextDockTabOpen = dockHasTab();
		if (nextSource === source && nextMode === mode && nextDockTabOpen === dockTabOpen) return result;
		source = nextSource;
		mode = nextMode;
		dockTabOpen = nextDockTabOpen;
		if (nextMode !== "research" || nextDockTabOpen || !Array.isArray(nextSource)) {
			result = nextSource;
		} else {
			const files = nextSource.filter(entry => entry?.kind === FILES_KIND);
			result = files.length === 1 ? files : nextSource;
		}
		return result;
	};
	try {
		Object.defineProperty(tabs, "guide", { configurable: true, writable: true, value: guide });
	} catch {
		return () => {};
	}
	const restore = () => {
		if (tabs.guide === guide) delete tabs.guide;
		if (tabs[PATCHED] === restore) delete tabs[PATCHED];
	};
	Object.defineProperty(tabs, PATCHED, { configurable: true, value: restore });
	ctx.effect(() => restore, "iBM research sidebar guide seed");
	return restore;
}
