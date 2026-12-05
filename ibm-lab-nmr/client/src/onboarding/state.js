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

/** 四步指引；第二步根据 D4 环境状态动态变化。 */
export function onboardingSteps({ phase = "unknown", guidance = [] } = {}) {
	const second = phaseSecondStep(phase, guidance);
	return [
		{
			key: "import",
			title: "导入核磁数据与结构",
			tone: "info",
			body: "把 FID 文件夹/ZIP、.mnova 或 JCAMP 拖入核磁面板，并同时提供 MOL、SDF、CDX 等机器可读结构文件；面板会自动读取谱核、溶剂和采集日期。",
			hint: "入口：面板“新建条目”，或直接把文件拖到面板空白处。"
		},
		{
			key: "process",
			title: "处理与标峰",
			tone: second.tone,
			body: second.body,
			hint: "入口：条目上的“开始分析”；环境有问题时可点击 Mnova 状态条的“重新检测/测试桥接”。"
		},
		{
			key: "simulation",
			title: "结构式模拟谱",
			tone: "info",
			body: "在条目上打开模拟谱设置，选择谱核、氘代溶剂和频率，由科研助手按带依据的峰模型生成合成 FID 与标峰文件。模拟谱会标记 SYNTHETIC，不能当作实测数据。",
			hint: "入口：条目上的“模拟谱 · Mnova”图标。"
		},
		{
			key: "journal",
			title: "期刊导出与助手联动",
			tone: "info",
			body: "已登记峰表的条目可从操作栏复制期刊格式文本，也可汇总整个数据集；异常峰位/归属疑问可发到该条目已绑定的科研助手对话。",
			hint: "入口：条目“期刊格式文本”“异常峰位问科研助手”；面板标题栏“期刊格式 · 全部”。"
		}
	];
}

export function clampOnboardingIndex(index, total) {
	if (!Number.isFinite(index) || total <= 0) return 0;
	return Math.max(0, Math.min(Math.trunc(index), total - 1));
}
