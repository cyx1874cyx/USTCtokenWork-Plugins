/**
 * iBM Lab 文献综述 — 双模型分层路由与可用模型枚举。
 *
 * 将综述任务拆分为两个逻辑角色槽位：
 * - architect（强模型）：负责写前总作者蓝图、全文宏观逻辑编辑、独立盲审与定向终修；
 * - worker（普通模型）：负责 PDF 精读、结构化证据矩阵抽取、常规分章初稿与逐章事实核查。
 *
 * 任一槽位未显式配置（null）时自动回退到宿主当前默认模型（agentDefaultModel.currentSelection），
 * 零配置即可平滑运行；也允许用户在综述工作台手动选择任意已配置或自定义 provider/model。
 */

import { ReviewError } from "./contracts.js";

export const REVIEW_MODEL_ROLES = Object.freeze(["architect", "worker"]);
export const REVIEW_PIPELINE_VERSIONS = Object.freeze(["v1", "v2"]);

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 校验并规范化单个模型选择：null/undefined → null；否则 { provider, model }。 */
export function normalizeModelSelection(value, label = "模型配置") {
	if (value === undefined || value === null) return null;
	if (!isPlainObject(value)) throw new ReviewError("INVALID_ARGUMENT", `${label}必须是对象 {provider, model} 或 null`);
	const provider = typeof value.provider === "string" ? value.provider.trim() : "";
	const model = typeof value.model === "string" ? value.model.trim() : "";
	if (!provider && !model) return null;
	if (!provider || !model) throw new ReviewError("INVALID_ARGUMENT", `${label}必须同时包含非空的 provider 和 model`);
	if (provider.length > 120 || model.length > 160) throw new ReviewError("INVALID_ARGUMENT", `${label}标识过长`);
	return { provider, model };
}

/** 校验并规范化双模型路由配置 { architect, worker }。 */
export function normalizeModelRouting(value, base = null) {
	const fallback = {
		architect: base?.architect ? normalizeModelSelection(base.architect, "强模型（architect）") : null,
		worker: base?.worker ? normalizeModelSelection(base.worker, "普通模型（worker）") : null
	};
	if (value === undefined || value === null) return fallback;
	if (!isPlainObject(value)) throw new ReviewError("INVALID_ARGUMENT", "modelRouting 必须是对象 {architect?, worker?}");
	const unknown = Object.keys(value).filter(key => !REVIEW_MODEL_ROLES.includes(key));
	if (unknown.length > 0) {
		throw new ReviewError("INVALID_ARGUMENT", `modelRouting 含不支持的角色：${unknown.join("、")}（仅支持 architect/worker）`);
	}
	return {
		architect: value.architect !== undefined ? normalizeModelSelection(value.architect, "强模型（architect）") : fallback.architect,
		worker: value.worker !== undefined ? normalizeModelSelection(value.worker, "普通模型（worker）") : fallback.worker
	};
}

/** 校验并规范化写作流水线版本（v1 | v2）。 */
export function normalizePipelineVersion(value, fallback = "v1") {
	if (value === undefined || value === null || value === "") return fallback;
	const text = String(value).trim().toLowerCase();
	if (!REVIEW_PIPELINE_VERSIONS.includes(text)) {
		throw new ReviewError("INVALID_ARGUMENT", `pipelineVersion 仅支持 ${REVIEW_PIPELINE_VERSIONS.join("/")}`);
	}
	return text;
}

/**
 * 按角色解析实际调用的 { provider, model, source, role }。
 * 优先级：review.config.modelRouting[role] → 宿主 agentDefaultModel.currentSelection()。
 */
export function resolveModelForRole(ctx, review, role = "worker") {
	const safeRole = REVIEW_MODEL_ROLES.includes(role) ? role : "worker";
	const configured = review?.config?.modelRouting?.[safeRole];
	if (configured?.provider && configured?.model) {
		return { provider: String(configured.provider).trim(), model: String(configured.model).trim(), source: "configured", role: safeRole };
	}
	const fallback = ctx?.get?.("agentDefaultModel")?.currentSelection?.();
	if (fallback?.provider && fallback?.model) {
		return { provider: String(fallback.provider).trim(), model: String(fallback.model).trim(), source: "default", role: safeRole };
	}
	return null;
}

function normalizeProviderModels(providerId, rawModels) {
	if (!rawModels) return [];
	const items = Array.isArray(rawModels)
		? rawModels
		: isPlainObject(rawModels)
			? Object.entries(rawModels).map(([id, meta]) => (isPlainObject(meta) ? { id, ...meta } : { id }))
			: [];
	const seen = new Set();
	const result = [];
	for (const item of items) {
		const id = typeof item === "string" ? item.trim() : String(item?.id ?? item?.model ?? item?.name ?? "").trim();
		if (!id || seen.has(id)) continue;
		seen.add(id);
		const label = typeof item === "object" && item
			? String(item.displayName ?? item.label ?? item.name ?? id).trim() || id
			: id;
		result.push({ id, label, provider: providerId });
	}
	return result;
}

/**
 * 枚举宿主当前可用模型列表，供前端“强模型 / 普通模型”手动配置弹窗展示。
 * 兼容不同宿主版本（listProviders 返回数组或不可用时安全降级）。
 */
export function listAvailableModels(ctx) {
	const rawDefault = ctx?.get?.("agentDefaultModel")?.currentSelection?.() ?? null;
	const defaultSelection = rawDefault?.provider && rawDefault?.model
		? { provider: String(rawDefault.provider).trim(), model: String(rawDefault.model).trim() }
		: null;
	const llm = ctx?.get?.("llm");
	let rawProviders = [];
	try {
		const listed = llm?.listProviders?.();
		if (Array.isArray(listed)) rawProviders = listed;
	} catch { /* 宿主未就绪时降级为空列表 */ }

	const providers = [];
	const flat = [];
	const seenKeys = new Set();

	for (const entry of rawProviders) {
		const id = String(entry?.id ?? entry?.provider ?? entry?.routeId ?? "").trim();
		if (!id) continue;
		const label = String(entry?.displayName ?? entry?.name ?? id).trim() || id;
		const models = normalizeProviderModels(id, entry?.models ?? entry?.modelCatalog ?? entry?.catalog);
		providers.push({ id, label, models });
		for (const m of models) {
			const key = `${id}/${m.id}`;
			if (seenKeys.has(key)) continue;
			seenKeys.add(key);
			flat.push({ key, provider: id, providerLabel: label, model: m.id, modelLabel: m.label, label: `${label} · ${m.label}` });
		}
	}

	if (defaultSelection) {
		const key = `${defaultSelection.provider}/${defaultSelection.model}`;
		if (!seenKeys.has(key)) {
			seenKeys.add(key);
			flat.unshift({
				key,
				provider: defaultSelection.provider,
				providerLabel: defaultSelection.provider,
				model: defaultSelection.model,
				modelLabel: defaultSelection.model,
				label: `${defaultSelection.provider} · ${defaultSelection.model}`
			});
		}
	}

	return { defaultSelection, providers, flat };
}
