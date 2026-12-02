// 新手指引状态管理、步骤配置与气泡定位纯逻辑（无 DOM/React 依赖，便于单元测试）。

export const ONBOARDING_STORAGE_KEY = 'ib-onboarding:v1';
const MEMORY_STATE_KEY = Symbol.for('ibm.lab:onboarding-state');
const DIRTY_STORAGES_KEY = Symbol.for('ibm.lab:onboarding-dirty-storages');

export const ONBOARDING_STAGES = Object.freeze({
	overview: Object.freeze({
		id: 'overview',
		badge: '新手指引 · 课题概览',
		steps: Object.freeze([
			Object.freeze({
				id: 'overview-project-actions',
				target: '[data-onboarding-target="overview-project-actions"]',
				title: '第一步：新建或打开课题',
				body: '点击「新建课题」创建独立课题目录，或点击「选择课题」打开已有的 .ibmproject 文件。每个课题都会自动绑定专属工作区与核心记忆。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'overview-tools',
				target: '[data-onboarding-target="overview-tools"]',
				title: '按需扩展科研工具',
				body: '文献阅读、RAG 知识库、试剂管理、核磁解析与科研绘图均可按需安装或更新，只保留当前研究真正需要的模块。',
				placement: 'top',
			}),
			Object.freeze({
				id: 'overview-org',
				target: '[data-onboarding-target="overview-org"]',
				title: '一课题一文件夹，资料不散乱',
				body: '通过 .ibmproject 入口文件统一组织文献、实验数据、分析结果与跨会话共享的「项目记忆.md」，随时可一键打开本地目录。',
				placement: 'left',
			}),
			Object.freeze({
				id: 'overview-diag',
				target: '[data-onboarding-target="overview-diag"]',
				title: '环境自检与版本更新',
				body: '遇到环境依赖异常或有新版本发布时，点击「诊断与更新」即可一键检查 Python/组件状态并更新母插件与子插件。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'overview-mode-switch',
				target: '[data-onboarding-target="mode-switch"]',
				title: '随时切回普通模式',
				body: '点击左下角「普通模式」可随时返回词元工坊默认界面，当前课题与对话进度都会完整保留。',
				placement: 'right',
			}),
		]),
	}),
	workspace: Object.freeze({
		id: 'workspace',
		badge: '新手指引 · 课题工作台',
		steps: Object.freeze([
			Object.freeze({
				id: 'workspace-nav',
				target: '[data-onboarding-target="workspace-nav"]',
				title: '切换与管理研究工具',
				body: '在左侧导航栏切换已安装的科研工具；点击底部「+ 添加可选功能」可随时启用、停用或拖拽调整工具顺序。',
				placement: 'right',
			}),
			Object.freeze({
				id: 'workspace-chat',
				target: '[data-onboarding-target="workspace-chat"]',
				fallbackTarget: '[data-onboarding-target="workspace-chat-toggle"]',
				title: '科研助手与课题深度联动',
				body: '对话栏已自动关联当前课题工作区与「项目记忆.md」，支持直接拖入文件提问；也可通过顶栏按钮或分隔条展开、收起与调宽。',
				placement: 'left',
			}),
			Object.freeze({
				id: 'workspace-brand',
				target: '[data-onboarding-target="workspace-brand"]',
				title: '随时返回课题概览',
				body: '需要切换课题、查看目录结构或安装新工具时，点击左上角「iBM Lab」即可回到课题概览页。',
				placement: 'bottom',
			}),
		]),
	}),
});

function defaultState() {
	return { overview: false, workspace: false };
}

function normalizeState(raw) {
	if (!raw || typeof raw !== 'object') return defaultState();
	return {
		overview: raw.overview === true,
		workspace: raw.workspace === true,
	};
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

export function readOnboardingState(storage) {
	const store = resolveStorage(storage);
	if (store && !dirtyStorages().has(store)) {
		try {
			const raw = store.getItem(ONBOARDING_STORAGE_KEY);
			if (raw) {
				const parsed = normalizeState(JSON.parse(raw));
				writeMemoryState(parsed);
				return parsed;
			}
		} catch { /* 存储不可用或数据损坏时回退内存态 */ }
	}
	return readMemoryState();
}

export function writeOnboardingState(nextState, storage) {
	const normalized = normalizeState(nextState);
	writeMemoryState(normalized);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(normalized));
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return normalized;
}

export function markOnboardingStageDone(stage, storage) {
	if (!(stage in ONBOARDING_STAGES)) return readOnboardingState(storage);
	const current = readOnboardingState(storage);
	return writeOnboardingState({ ...current, [stage]: true }, storage);
}

export function resetOnboardingState(storage) {
	const fresh = defaultState();
	writeMemoryState(fresh);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.removeItem(ONBOARDING_STORAGE_KEY);
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return fresh;
}

export function shouldAutoStartStage(stage, storage) {
	if (!(stage in ONBOARDING_STAGES)) return false;
	const state = readOnboardingState(storage);
	return state[stage] !== true;
}

/**
 * 过滤出当前可见的步骤：当传入 `isTargetVisible` 检查器时，自动跳过
 * 目标元素和兜底元素都不可见的步骤；若全部不可见则保留原步骤（居中降级展示）。
 */
export function resolveVisibleSteps(stage, isTargetVisible) {
	const config = ONBOARDING_STAGES[stage];
	if (!config) return [];
	if (typeof isTargetVisible !== 'function') return [...config.steps];
	const visible = config.steps.filter(step =>
		isTargetVisible(step.target) || (step.fallbackTarget ? isTargetVisible(step.fallbackTarget) : false)
	);
	return visible.length > 0 ? visible : [...config.steps];
}

/**
 * 计算聚光灯气泡卡片的安全定位，确保卡片不超出视口边界且尽量不遮挡高亮目标。
 *
 * @param {{ top: number, left: number, width: number, height: number } | null} targetRect
 * @param {{ width: number, height: number }} viewport
 * @param {{ width: number, height: number }} popover
 * @param {'top' | 'bottom' | 'left' | 'right'} [preferred='bottom']
 * @returns {{ top: number, left: number, placement: 'top' | 'bottom' | 'left' | 'right' | 'center' }}
 */
export function computePopoverLayout(targetRect, viewport, popover, preferred = 'bottom') {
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
			placement: 'center',
		};
	}

	const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
	const rectRight = targetRect.left + targetRect.width;
	const rectBottom = targetRect.top + targetRect.height;

	const candidates = {
		bottom: {
			fits: rectBottom + gap + ph + margin <= vh,
			top: rectBottom + gap,
			left: targetRect.left + (targetRect.width - pw) / 2,
		},
		top: {
			fits: targetRect.top - gap - ph - margin >= 0,
			top: targetRect.top - gap - ph,
			left: targetRect.left + (targetRect.width - pw) / 2,
		},
		right: {
			fits: rectRight + gap + pw + margin <= vw,
			top: targetRect.top + (targetRect.height - ph) / 2,
			left: rectRight + gap,
		},
		left: {
			fits: targetRect.left - gap - pw - margin >= 0,
			top: targetRect.top + (targetRect.height - ph) / 2,
			left: targetRect.left - gap - pw,
		},
	};

	const order = [preferred, 'bottom', 'top', 'right', 'left'].filter(
		(item, index, list) => item in candidates && list.indexOf(item) === index
	);
	const chosen = order.find(key => candidates[key].fits) ?? order[0];
	const pos = candidates[chosen];

	return {
		top: Math.round(clamp(pos.top, margin, Math.max(margin, vh - ph - margin))),
		left: Math.round(clamp(pos.left, margin, Math.max(margin, vw - pw - margin))),
		placement: chosen,
	};
}
