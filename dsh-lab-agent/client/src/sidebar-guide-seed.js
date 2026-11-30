// 科研模式下把右侧栏的默认页固定为「文件」。
//
// 宿主自带的浏览器 / 终端扩展也会注册 guide 条目；DSH 的默认页规则是「恰好一个
// 入口 → 直接打开它；零个或多个 → 打开『选择类型』开始页」。这些内置入口不在本仓库
// 的注册控制范围内，因此这里在读取入口列表时只保留文件入口，让空侧栏首次展开直接
// 打开文件，而不是开始页。普通模式不做任何收窄。
import { currentMode } from "./mode.js";

const FILES_KIND = "files";
const PATCHED = Symbol.for("ibm.lab:research-guide-seed");

/**
 * 安装科研模式的 guide 收窄。
 *
 * `guide()` 被默认页生成与开始页正文共同读取；返回值按「源数组 + 模式」缓存，
 * 保持引用稳定，避免 useSyncExternalStore 反复重渲染。
 *
 * @param ctx - Cordis 装配面，负责卸载时恢复。
 * @param tabs - `ctx.sidebarRightTabs` 注册表。
 * @returns 恢复函数。
 */
export function installResearchGuideSeed(ctx, tabs) {
	if (typeof tabs?.guide !== "function" || tabs[PATCHED] !== undefined) return () => {};
	const original = tabs.guide;
	let source;
	let mode;
	let result;
	const guide = () => {
		const nextSource = original.call(tabs);
		const nextMode = currentMode();
		if (nextSource === source && nextMode === mode) return result;
		source = nextSource;
		mode = nextMode;
		if (nextMode !== "research" || !Array.isArray(nextSource)) {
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
