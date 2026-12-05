// 试剂管理子插件新手指引状态与聚光灯定位纯逻辑（无 DOM/React 依赖，便于测试）。

export const REAGENTS_ONBOARDING_STORAGE_KEY = "ibm-reagents-onboarding:v1";
const MEMORY_STATE_KEY = Symbol.for("ibm.lab.reagents:onboarding-state");
const DIRTY_STORAGES_KEY = Symbol.for("ibm.lab.reagents:onboarding-dirty-storages");

export const REAGENTS_ONBOARDING_STAGE = Object.freeze({
	id: "main",
	badge: "试剂管理指引",
	steps: Object.freeze([
		Object.freeze({
			id: "import",
			target: '[data-reagents-guide="import"]',
			fallbackTarget: '[data-reagents-guide="empty-import"]',
			title: "导入任意 Excel 清单",
			body: "拖入或点击导入任意结构的 .xlsx 文件。无需固定表头或化学/生物/细胞分类，系统会先启发式解析，再交由 Agent 优化字段卡片。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "cloud",
			target: '[data-reagents-guide="cloud"]',
			fallbackTarget: '[data-reagents-guide="sources"]',
			title: "实验室云端库存",
			body: "在词元工坊登录科大账号后，会自动匹配实验室成员权限，并按原始 Excel 文件展示云端清单；未匹配时请先登录账号。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "sources",
			target: '[data-reagents-guide="sources"]',
			fallbackTarget: '[data-reagents-guide="search"]',
			title: "按文件来源切换清单",
			body: "每个本地文件或云端文件都是一个独立来源；选择「全部清单」可跨文件检索，修改原 Excel 保存后会自动同步。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "search",
			target: '[data-reagents-guide="search"]',
			fallbackTarget: '[data-reagents-guide="sources"]',
			title: "关键词检索任意单元格",
			body: "输入名称、CAS、货号、品牌、存放位置或任意单元格文本即可检索；支持所有关键词同时命中，并按标题/标识匹配度排序。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "filters",
			target: '[data-reagents-guide="filters"]',
			fallbackTarget: '[data-reagents-guide="search"]',
			title: "库存状态与字段筛选",
			body: "可按低库存、已用完、有库存、未识别筛选，也可使用解析出的分类/位置下拉框；筛选与关键词可以叠加。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "favorites",
			target: '[data-reagents-guide="favorites"]',
			fallbackTarget: '[data-reagents-guide="sources"]',
			title: "收藏本课题常用试剂",
			body: "点击条目左侧星标即可收藏到当前课题；收藏按内容稳定键保存，Excel 增删行或盘点更新库存后仍能命中。",
			placement: "bottom"
		}),
		Object.freeze({
			id: "mapping",
			target: '[data-reagents-guide="mapping"]',
			fallbackTarget: '[data-reagents-guide="search"]',
			title: "Agent 与手动字段映射",
			body: "导入后会自动调用 Agent 优化主标题、标签、位置与筛选项；也可点击「字段映射」手动指定列名，保存后立即生效。",
			placement: "bottom"
		})
	])
});

function defaultState() {
	return { main: false };
}

function normalizeState(raw) {
	return { main: raw?.main === true };
}

function resolveStorage(storage) {
	if (storage !== undefined) return storage;
	try {
		return globalThis.localStorage ?? null;
	} catch {
		return null;
	}
}

function dirtyStorages() {
	if (!(globalThis[DIRTY_STORAGES_KEY] instanceof WeakSet)) {
		globalThis[DIRTY_STORAGES_KEY] = new WeakSet();
	}
	return globalThis[DIRTY_STORAGES_KEY];
}

function readMemoryState() {
	return normalizeState(globalThis[MEMORY_STATE_KEY]);
}

function writeMemoryState(state) {
	globalThis[MEMORY_STATE_KEY] = normalizeState(state);
}

export function readReagentsOnboardingState(storage) {
	const store = resolveStorage(storage);
	if (store && !dirtyStorages().has(store)) {
		try {
			const raw = store.getItem(REAGENTS_ONBOARDING_STORAGE_KEY);
			if (raw) {
				const parsed = normalizeState(JSON.parse(raw));
				writeMemoryState(parsed);
				return parsed;
			}
		} catch { /* 存储不可用或数据损坏时回退内存态 */ }
	}
	return readMemoryState();
}

export function writeReagentsOnboardingState(nextState, storage) {
	const normalized = normalizeState(nextState);
	writeMemoryState(normalized);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.setItem(REAGENTS_ONBOARDING_STORAGE_KEY, JSON.stringify(normalized));
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return normalized;
}

export function markReagentsOnboardingDone(storage) {
	return writeReagentsOnboardingState({ main: true }, storage);
}

export function resetReagentsOnboardingState(storage) {
	const fresh = defaultState();
	writeMemoryState(fresh);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.removeItem(REAGENTS_ONBOARDING_STORAGE_KEY);
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return fresh;
}

export function shouldAutoStartReagentsGuide(storage) {
	return readReagentsOnboardingState(storage).main !== true;
}

export function resolveReagentsVisibleSteps(isTargetVisible) {
	const steps = REAGENTS_ONBOARDING_STAGE.steps;
	if (typeof isTargetVisible !== "function") return [...steps];
	const visible = steps.filter(step =>
		isTargetVisible(step.target) || (step.fallbackTarget ? isTargetVisible(step.fallbackTarget) : false)
	);
	return visible.length > 0 ? visible : [...steps];
}

export function computeReagentsPopoverLayout(targetRect, viewport, popover, preferred = "bottom") {
	const vw = Math.max(320, Number(viewport?.width) || 1280);
	const vh = Math.max(240, Number(viewport?.height) || 800);
	const pw = Math.min(vw - 24, Math.max(220, Number(popover?.width) || 340));
	const ph = Math.min(vh - 24, Math.max(140, Number(popover?.height) || 220));
	const margin = 16;
	const gap = 14;

	if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
		return {
			top: Math.round(Math.max(margin, (vh - ph) / 2)),
			left: Math.round(Math.max(margin, (vw - pw) / 2)),
			placement: "center"
		};
	}

	const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
	const rectRight = targetRect.left + targetRect.width;
	const rectBottom = targetRect.top + targetRect.height;
	const candidates = {
		bottom: {
			fits: rectBottom + gap + ph + margin <= vh,
			top: rectBottom + gap,
			left: targetRect.left + (targetRect.width - pw) / 2
		},
		top: {
			fits: targetRect.top - gap - ph - margin >= 0,
			top: targetRect.top - gap - ph,
			left: targetRect.left + (targetRect.width - pw) / 2
		},
		right: {
			fits: rectRight + gap + pw + margin <= vw,
			top: targetRect.top + (targetRect.height - ph) / 2,
			left: rectRight + gap
		},
		left: {
			fits: targetRect.left - gap - pw - margin >= 0,
			top: targetRect.top + (targetRect.height - ph) / 2,
			left: targetRect.left - gap - pw
		}
	};
	const order = [preferred, "bottom", "top", "right", "left"].filter(
		(item, index, list) => item in candidates && list.indexOf(item) === index
	);
	const chosen = order.find(key => candidates[key].fits) ?? order[0];
	const pos = candidates[chosen];
	return {
		top: Math.round(clamp(pos.top, margin, Math.max(margin, vh - ph - margin))),
		left: Math.round(clamp(pos.left, margin, Math.max(margin, vw - pw - margin))),
		placement: chosen
	};
}
