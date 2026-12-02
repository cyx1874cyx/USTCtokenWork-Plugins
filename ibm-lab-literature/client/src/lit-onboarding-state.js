// 文献阅读子插件新手指引状态管理、步骤定义与气泡定位纯逻辑（无 DOM/React 依赖）。

export const LIT_ONBOARDING_STORAGE_KEY = 'ib-lit-onboarding:v1';
const MEMORY_STATE_KEY = Symbol.for('ibm.lab.literature:onboarding-state');
const DIRTY_STORAGES_KEY = Symbol.for('ibm.lab.literature:onboarding-dirty-storages');

export const LIT_ONBOARDING_STAGES = Object.freeze({
	catalog: Object.freeze({
		id: 'catalog',
		badge: '文献阅读指引 · 精读文献',
		steps: Object.freeze([
			Object.freeze({
				id: 'lit-upload',
				target: '[data-lit-guide="upload"]',
				title: '多种方式导入精读文献',
				body: '点击「+ 上传文献」可从本地导入 PDF/DOCX 或粘贴 DOI、出版商/公众号链接；也可直接把 PDF/DOCX 拖入下方列表，或点击「上传 RIS」批量导入题录。',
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
				id: 'lit-templates',
				target: '[data-lit-guide="templates"]',
				title: '精读与汇报模板管理',
				body: '在「模板管理」中可自定义精读笔记模板（生成 .docx / .md 精读报告）与 PPT 模板（生成 .pptx 汇报幻灯片），并设为默认模板。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'lit-detail',
				target: '[data-lit-guide="detail"]',
				fallbackTarget: '[data-lit-guide="catalog-list"]',
				title: '选中条目查看详情与一键产出',
				body: '点击任意文献（可先查看预置范例条目）即可在右侧管理原文/SI 文件、启动全文翻译、打开阅读器，并按模板一键生成精读报告（.docx）与汇报 PPT（.pptx）。',
				placement: 'left',
			}),
		]),
	}),
	search: Object.freeze({
		id: 'search',
		badge: '文献阅读指引 · 检索记录',
		steps: Object.freeze([
			Object.freeze({
				id: 'search-create',
				target: '[data-lit-guide="search-new"]',
				fallbackTarget: '[data-lit-guide="search-tasks"]',
				title: '新建检索任务并由助手细化需求',
				body: '点击「+」新建检索任务并填写标题与研究需求，系统会自动打开科研助手对话：先帮你细化研究对象、材料方法、时间范围与排除条件，再转成英文检索式执行多轮多源检索。',
				placement: 'right',
			}),
			Object.freeze({
				id: 'search-database',
				target: '[data-lit-guide="database"]',
				title: '数据库管理与检索降级链路',
				body: '在「数据库管理」中可配置 API Key 并测试连通性。执行检索时系统按「Web of Science → Scopus → 开放库（OpenAlex / Semantic Scholar / CORE / PubMed / Crossref / arXiv）→ 网页搜索」顺序自动降级；未配商业库密钥也能免费使用开放库。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'search-candidates',
				target: '[data-lit-guide="search-candidates"]',
				fallbackTarget: '[data-lit-guide="search-main"]',
				title: '多轮筛选候选文献与核对策略',
				body: '中间列表展示去重后的候选文献、中文标题、匹配理由、推荐级别与期刊指标，支持按轮次、优先阅读及相关性/年份/IF 排序；点击条目在右侧查看中英文摘要，点击「检索策略」可核对各轮检索式。',
				placement: 'top',
			}),
			Object.freeze({
				id: 'search-to-reading',
				target: '[data-lit-guide="search-batch"]',
				fallbackTarget: '[data-lit-guide="search-main"]',
				title: '批量加入精读与导出 RIS',
				body: '勾选候选文献后，可选择目标精读文件夹一键「加入精读」或「导出 RIS」；也可直接把选中的候选文献拖向左上方「精读文献」标签快速归档。',
				placement: 'top',
			}),
		]),
	}),
	review: Object.freeze({
		id: 'review',
		badge: '文献阅读指引 · 文献综述',
		steps: Object.freeze([
			Object.freeze({
				id: 'review-create',
				target: '[data-lit-guide="review-create"]',
				fallbackTarget: '[data-lit-guide="review-head"]',
				title: '新建综述并启动科研助手澄清需求',
				body: '点击「＋ 新建综述」创建综述任务并自动打开科研助手对话：先与你明确研究主题、目标读者、时间范围与写作边界，再进入立项申请书或全文综述流程。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'review-templates',
				target: '[data-lit-guide="templates"]',
				title: '配置综述申请书与骨架模板',
				body: '在「模板管理」中可配置「综述申请书模板」（生成 .docx / .md 综述立项/申请书）与「综述骨架参考」（约定综述章节大纲结构），让成稿贴合课题组或期刊规范。',
				placement: 'bottom',
			}),
			Object.freeze({
				id: 'review-workflow',
				target: '[data-lit-guide="review-list"]',
				fallbackTarget: '[data-lit-guide="review-root"]',
				title: '从大纲、文献池到分章撰写与导出',
				body: '点击综述卡片（可先打开预置范例条目体验）进入工作台：按「需求澄清 → 多方向检索与入池 → 章节大纲规划 → 证据提炼与分章撰写 → 整合导出」协同推进，随时预览各章节正文与待获取文献。',
				placement: 'top',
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
	return { catalog: false, search: false, review: false, reader: false };
}

function normalizeState(raw) {
	if (!raw || typeof raw !== 'object') return defaultState();
	return {
		catalog: raw.catalog === true,
		search: raw.search === true,
		review: raw.review === true,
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
