/**
 * 核磁新手指引状态与步骤（D7）。
 *
 * 只使用浏览器 localStorage，不依赖宿主新接口；状态按课题隔离：
 *   key = ibm-lab-nmr:onboarding:v1:<projectId>
 *   value = { version: 1, status: "read" | "skipped", updatedAt: ISO }
 */

export const ONBOARDING_VERSION = 1;
export const ONBOARDING_KEY_PREFIX = "ibm-lab-nmr:onboarding:v1";
export const ONBOARDING_STATUSES = Object.freeze(["read", "skipped"]);

let fallbackStorage;

export function createMemoryStorage() {
	const values = new Map();
	return {
		getItem: (key) => (values.has(key) ? values.get(key) : null),
		setItem: (key, value) => { values.set(key, String(value)); },
		removeItem: (key) => { values.delete(key); }
	};
}

/** localStorage 不可用（隐私模式、非浏览器测试）时退回会话内内存存储。 */
export function browserStorage() {
	try {
		const storage = globalThis.localStorage;
		const probe = "__ibm_lab_nmr_onboarding_probe__";
		storage.setItem(probe, "1");
		storage.removeItem(probe);
		return storage;
	} catch {
		fallbackStorage ||= createMemoryStorage();
		return fallbackStorage;
	}
}

export function onboardingKey(projectId) {
	return `${ONBOARDING_KEY_PREFIX}:${String(projectId || "default")}`;
}

/** 无法解析、版本不符或状态非法时按“未读”处理，不删除坏数据。 */
export function readOnboardingState(storage, projectId) {
	try {
		const raw = storage?.getItem?.(onboardingKey(projectId));
		if (!raw) return { status: "unseen", version: ONBOARDING_VERSION };
		const parsed = JSON.parse(raw);
		if (parsed?.version !== ONBOARDING_VERSION || !ONBOARDING_STATUSES.includes(parsed?.status)) {
			return { status: "unseen", version: ONBOARDING_VERSION };
		}
		return parsed;
	} catch {
		return { status: "unseen", version: ONBOARDING_VERSION };
	}
}

export function shouldShowOnboarding(state) {
	return !state || state.status !== "read" && state.status !== "skipped";
}

export function writeOnboardingState(storage, projectId, status, updatedAt = new Date().toISOString()) {
	if (!ONBOARDING_STATUSES.includes(status)) throw new Error("指引状态只能是 read 或 skipped");
	try {
		storage?.setItem?.(onboardingKey(projectId), JSON.stringify({
			version: ONBOARDING_VERSION,
			status,
			updatedAt
		}));
		return true;
	} catch {
		return false;
	}
}

export function clearOnboardingState(storage, projectId) {
	try {
		storage?.removeItem?.(onboardingKey(projectId));
		return true;
	} catch {
		return false;
	}
}

function phaseSecondStep(phase, guidance = []) {
	const notes = Array.isArray(guidance) ? guidance.filter(Boolean).slice(0, 3) : [];
	const suffix = notes.length ? `\n定位提示：${notes.join("；")}` : "";
	if (phase === "ready") {
		return {
			tone: "ok",
			body: `Mnova 与桥接已就绪：启动分析后，科研助手会调用 Mnova 完成基线/相位处理、峰位识别和标峰；进度、取消与重试显示在面板顶部。${suffix}`
		};
	}
	if (phase === "partial") {
		return {
			tone: "warning",
			body: `Mnova 可用，但桥接能力部分受限：已有数据仍可处理；自动标峰或合成 FID 可能需要先修复桥接。${suffix}`
		};
	}
	if (phase === "degraded") {
		return {
			tone: "warning",
			body: `当前未检测到可用的 Mnova 或 Python 桥接。已有条目仍可查看，模拟设置也能调整；实际处理、合成 FID 与自动标峰需要先按面板提示安装/配置。${suffix}`
		};
	}
	return {
		tone: "info",
		body: `正在检测本机 Mnova 与 Python 桥接。检测失败时面板会保留已有数据并给出降级提示，不会阻止查看或调整模拟设置。${suffix}`
	};
}

/** 四步按钮指引；第二步根据 D4 环境状态动态变化。 */
export function onboardingSteps({ phase = "unknown", guidance = [] } = {}) {
	const second = phaseSecondStep(phase, guidance);
	return [
		{
			key: "import",
			target: '[data-nmr-guide="new"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "bottom",
			title: "新建核磁条目",
			tone: "info",
			body: "点击「＋ 新建条目」，或直接将 FID 文件夹/ZIP、.mnova、JCAMP 与分子结构文件（MOL/SDF/CDX 或手绘）拖入页面，系统会自动识别谱核、溶剂与日期。",
			hint: "支持直接拖拽文件到列表区域创建或补全条目。"
		},
		{
			key: "process",
			target: '[data-nmr-guide="mnova"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "bottom",
			title: "Mnova 连接与诊断",
			tone: second.tone,
			body: second.body,
			hint: "点击此按钮可随时查看本机 Mnova 与桥接诊断、测试桥接或重新检测；有异常时会自动弹窗提示。"
		},
		{
			key: "simulation",
			target: '[data-nmr-guide="detail"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "left",
			title: "核磁详情与预览",
			tone: "info",
			body: "点击左侧任意条目，在右侧「核磁详情」中直接查看分子结构预览、标峰后谱图预览与任务进度；右上角文件夹按钮可一键打开该条目的本地目录。",
			hint: "点击预览图可放大查看。"
		},
		{
			key: "journal",
			target: '[data-nmr-guide="actions"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "left",
			title: "快捷操作与文件打开",
			tone: "info",
			body: "在详情底部的「操作」区可一键生成 Mnova 模拟谱、打开原始或标峰后的 .mnova 文件、预览标峰报告或复制该条目的期刊格式文本；右键条目还可打开历史对话或删除。",
			hint: "操作按钮会按当前条目的文件就绪状态自动高亮。"
		}
	];
}

export function computeNmrGuideLayout(targetRect, viewport = { width: 1280, height: 800 }, popover = { width: 368, height: 220 }, preferred = "bottom") {
	const margin = 16;
	const gap = 14;
	const vw = Math.max(320, Number(viewport?.width) || 1280);
	const vh = Math.max(320, Number(viewport?.height) || 800);
	const pw = Math.min(Number(popover?.width) || 368, vw - margin * 2);
	const ph = Math.min(Number(popover?.height) || 220, vh - margin * 2);
	const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
	if (!targetRect) {
		return { centered: true, top: Math.round((vh - ph) / 2), left: Math.round((vw - pw) / 2) };
	}
	const candidates = {
		bottom: { top: targetRect.top + targetRect.height + gap, left: targetRect.left + (targetRect.width - pw) / 2, fits: targetRect.top + targetRect.height + gap + ph + margin <= vh },
		top: { top: targetRect.top - gap - ph, left: targetRect.left + (targetRect.width - pw) / 2, fits: targetRect.top - gap - ph >= margin },
		left: { top: targetRect.top + (targetRect.height - ph) / 2, left: targetRect.left - gap - pw, fits: targetRect.left - gap - pw >= margin },
		right: { top: targetRect.top + (targetRect.height - ph) / 2, left: targetRect.left + targetRect.width + gap, fits: targetRect.left + targetRect.width + gap + pw + margin <= vw }
	};
	const order = [preferred, "bottom", "left", "top", "right"].filter((k, i, a) => candidates[k] && a.indexOf(k) === i);
	const chosen = order.map((k) => candidates[k]).find((item) => item.fits) || candidates[order[0]];
	return {
		centered: false,
		top: Math.round(clamp(chosen.top, margin, vh - ph - margin)),
		left: Math.round(clamp(chosen.left, margin, vw - pw - margin))
	};
}

export function clampOnboardingIndex(index, total) {
	if (!Number.isFinite(index) || total <= 0) return 0;
	return Math.max(0, Math.min(Math.trunc(index), total - 1));
}
