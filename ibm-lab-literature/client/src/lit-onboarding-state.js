// 文献阅读子插件新手指引状态管理、步骤定义与气泡定位纯逻辑（无 DOM/React 依赖）。

export const LIT_ONBOARDING_STORAGE_KEY = 'ib-lit-onboarding:v1';
const MEMORY_STATE_KEY = Symbol.for('ibm.lab.literature:onboarding-state');
const DIRTY_STORAGES_KEY = Symbol.for('ibm.lab.literature:onboarding-dirty-storages');

export const LIT_ONBOARDING_STAGES = Object.freeze({
	catalog: Object.freeze({
		id: 'catalog',
		badge: '文献阅读指引 · 文献管理',
		steps: Object.freeze([
			Object.freeze({
				id: 'lit-upload',
				target: '[data-lit-guide="upload"]',
				title: '多种方式导入文献',
				body: '点击「+ 上传文献」可从本地导入 PDF/DOCX 或粘贴 DOI、出版商/公众号链接；也可直接把 PDF/DOCX 拖入下方列表，或点击「上传 RIS」批量导入题录。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-tabs',
				target: '[data-lit-guide="tabs"]',
				title: '精读、检索与综述三大工作区',
				body: '在「精读文献」阅读与归档单篇文献；切换到「检索记录」发起多轮 AI 文献检索与筛选；切换到「文献综述」基于已归档文献规划并撰写综述。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-search-flow',
				target: '[data-lit-guide="tab-search"]',
				fallbackTarget: '[data-lit-guide="tabs"]',
				title: '检索任务创建与执行流程',
				body: '进入「检索记录」新建任务并填写标题与研究需求后，系统会自动打开科研助手对话：先帮你细化研究对象、材料方法、时间范围与排除条件，再转成英文检索式执行多源检索并回写中文摘要、匹配理由与推荐级别；勾选或拖拽候选条目即可批量加入「精读文献」。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-database',
				target: '[data-lit-guide="database"]',
				title: '数据库管理与检索降级链路',
				body: '在「数据库管理」中可配置 API Key 并测试连通性。执行检索时系统按「Web of Science → Scopus → 开放库（OpenAlex / Semantic Scholar / CORE / PubMed / Crossref / arXiv）→ 网页搜索」顺序自动降级；未配商业库密钥也能免费用开放库，配置后可获更全权威题录覆盖。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-templates',
				target: '[data-lit-guide="templates"]',
				title: '模板管理与对应生成文件格式',
				body: '在「模板管理」中可自定义格式并设为默认：① 精读模板 → 单篇精读报告（.docx / .md）；② 综述申请书模板 → 综述立项/申请书文稿（.docx / .md）；③ 综述骨架参考 → 综述章节大纲结构；④ 综述最终格式模板（规划中）；⑤ PPT 模板 → 文献汇报幻灯片（.pptx）。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-folders',
				target: '[data-lit-guide="folders"]',
				title: '按主题分组与批量捕获正文',
				body: '点击「+」新建分组并拖拽文献归类；右键分组或选中文献条目，支持批量通过浏览器扩展从出版商页面捕获正文 PDF 与补充材料（SI）。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-detail',
				target: '[data-lit-guide="detail"]',
				fallbackTarget: '[data-lit-guide="catalog-list"]',
				title: '选中条目查看详情与一键产出',
				body: '点击任意文献即可在右侧管理原文/SI 文件、启动全文翻译、打开阅读器，并按已选模板一键生成精读报告（.docx）与汇报 PPT（.pptx）。',
				placement: 'left',
			}),
		]),
	}),
	reader: Object.freeze({
		id: 'reader',
		badge: '文献阅读指引 · 阅读器',
		steps: Object.freeze([
			Object.freeze({
				id: 'reader-tabs',
				target: '[data-lit-guide="reader-tabs"]',
				fallbackTarget: '[data-lit-guide="reader-controls"]',
				title: '原文、译文与报告自由切换',
				body: '在「原文 / 中文 / SI / 精读 / PPT」之间快速切换；点击「双栏对照」可全屏并排阅读并支持同步滚动。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'reader-tools',
				target: '[data-lit-guide="reader-tools"]',
				title: '抓手浏览、选字与框选提问',
				body: '默认抓手模式流畅拖动；切换到选字模式可复制文本；点击「框选提问」可在 PDF 上拉框截图直接向科研助手提问。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'reader-anno',
				target: '[data-lit-guide="reader-anno"]',
				title: '批注开关与全文检索',
				body: '开启「批注」可在页边查看与追问文献批注；左侧搜索框支持在当前 PDF 内快速定位关键词。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'reader-pages',
				target: '[data-lit-guide="reader-pages"]',
				title: '快捷翻页、缩放与下载',
				body: '支持按钮或 Ctrl+滚轮缩放、输入页码直达，以及一键下载当前查看的原文、译文或精读报告。',
				placement: 'bottom',
			}),
		]),
	}),
});

function defaultState() {
	return { catalog: false, reader: false };
}

function normalizeState(raw) {
	if (!raw || typeof raw !== 'object') return defaultState();
	return {
		catalog: raw.catalog === true,
		reader: raw.reader === true,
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

export function readLitOnboardingState(storage) {
	const store = resolveStorage(storage);
	if (store && !dirtyStorages().has(store)) {
		try {
			const raw = store.getItem(LIT_ONBOARDING_STORAGE_KEY);
			if (raw) {
				const parsed = normalizeState(JSON.parse(raw));
				writeMemoryState(parsed);
				return parsed;
			}
		} catch { /* 存储不可用或数据损坏时回退内存态 */ }
	}
	return readMemoryState();
}

export function writeLitOnboardingState(nextState, storage) {
	const normalized = normalizeState(nextState);
	writeMemoryState(normalized);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.setItem(LIT_ONBOARDING_STORAGE_KEY, JSON.stringify(normalized));
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return normalized;
}

export function markLitOnboardingStageDone(stage, storage) {
	if (!(stage in LIT_ONBOARDING_STAGES)) return readLitOnboardingState(storage);
	const current = readLitOnboardingState(storage);
	return writeLitOnboardingState({ ...current, [stage]: true }, storage);
}

export function resetLitOnboardingState(storage) {
	const fresh = defaultState();
	writeMemoryState(fresh);
	const store = resolveStorage(storage);
	if (store) {
		try {
			store.removeItem(LIT_ONBOARDING_STORAGE_KEY);
			dirtyStorages().delete(store);
		} catch {
			dirtyStorages().add(store);
		}
	}
	return fresh;
}

export function shouldAutoStartLitStage(stage, storage) {
	if (!(stage in LIT_ONBOARDING_STAGES)) return false;
	return readLitOnboardingState(storage)[stage] !== true;
}

export function resolveLitVisibleSteps(stage, isTargetVisible) {
	const config = LIT_ONBOARDING_STAGES[stage];
	if (!config) return [];
	if (typeof isTargetVisible !== 'function') return [...config.steps];
	const visible = config.steps.filter(step =>
		isTargetVisible(step.target) || (step.fallbackTarget ? isTargetVisible(step.fallbackTarget) : false)
	);
	return visible.length > 0 ? visible : [...config.steps];
}

export function computeLitPopoverLayout(targetRect, viewport, popover, preferred = 'bottom') {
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
