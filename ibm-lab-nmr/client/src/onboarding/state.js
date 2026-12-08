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

function phaseSecondStep(phase) {
	if (phase === "ready") {
		return {
			tone: "ok",
			body: "显示本机 Mnova 连接状态，点击可测试桥接或重新检测。"
		};
	}
	if (phase === "partial") {
		return {
			tone: "warning",
			body: "显示本机 Mnova 连接状态（当前部分能力受限），点击可查看详情或重新检测。"
		};
	}
	if (phase === "degraded") {
		return {
			tone: "warning",
			body: "当前未检测到 Mnova 或桥接，点击可查看诊断并跳转到安装配置指引。"
		};
	}
	return {
		tone: "info",
		body: "显示本机 Mnova 连接状态，点击可查看诊断、测试桥接或重新检测。"
	};
}

/** 四步按钮指引；第二步根据 D4 环境状态动态变化。 */
export function onboardingSteps({ phase = "unknown" } = {}) {
	const second = phaseSecondStep(phase);
	return [
		{
			key: "import",
			target: '[data-nmr-guide="new"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "bottom",
			title: "新建核磁条目",
			tone: "info",
			body: "点击上传 FID / .mnova 与分子结构式，或直接拖拽文件到列表即可创建条目。"
		},
		{
			key: "process",
			target: '[data-nmr-guide="mnova"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "bottom",
			title: "Mnova 连接与诊断",
			tone: second.tone,
			body: second.body
		},
		{
			key: "simulation",
			target: '[data-nmr-guide="detail"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "left",
			title: "核磁详情与预览",
			tone: "info",
			body: "选中条目后在此查看结构预览、标峰谱图与任务进度，右上角可一键打开本地文件夹。"
		},
		{
			key: "journal",
			target: '[data-nmr-guide="actions"]',
			fallbackTarget: '[data-nmr-guide="catalog"]',
			placement: "left",
			title: "快捷操作",
			tone: "info",
			body: "一键用 Mnova 打开原始/标峰文件、生成模拟谱、预览标峰报告或复制期刊格式文本。"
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
