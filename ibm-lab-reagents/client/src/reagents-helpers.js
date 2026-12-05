const FAVORITES_PREFIX = "ibm-lab:reagents-favorites:";

function normalizedPart(value) {
	return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
}

export function reagentFavoriteKey(row) {
	if (!row || typeof row !== "object") return "";
	if (typeof row.stableKey === "string" && row.stableKey.length > 0) return row.stableKey;
	const entries = Object.entries(row.values || {})
		.sort(([a], [b]) => a.localeCompare(b, "zh-CN"))
		.map(([k, v]) => `${normalizedPart(k)}=${normalizedPart(v)}`)
		.join("\u001f");
	if (entries) return `${normalizedPart(row.fileName)}|${entries}`;
	return [row.sourceId, row.title || row.name, row.location, row.statusText].map(normalizedPart).join("\u001f");
}

export function favoritesStorageKey(projectId) {
	return `${FAVORITES_PREFIX}${projectId || "_global"}`;
}

export function loadFavoriteReagentIds(projectId, storage = globalThis.localStorage) {
	try {
		const raw = storage?.getItem?.(favoritesStorageKey(projectId));
		if (!raw) return new Set();
		const parsed = JSON.parse(raw);
		return new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === "string" && id.length > 0) : []);
	} catch {
		return new Set();
	}
}

export function saveFavoriteReagentIds(projectId, ids, storage = globalThis.localStorage) {
	try {
		const list = [...ids].filter(id => typeof id === "string" && id.length > 0);
		storage?.setItem?.(favoritesStorageKey(projectId), JSON.stringify(list));
	} catch {
		// 存储不可用时仅保留内存状态
	}
}

export function toggleFavoriteId(current, id) {
	const next = new Set(current);
	if (next.has(id)) next.delete(id);
	else next.add(id);
	return next;
}

function findReagentField(row, pattern) {
	const candidates = [];
	for (const [label, value] of Object.entries(row?.values || {})) candidates.push({ label, value });
	for (const badge of row?.badges || []) candidates.push({ label: badge?.label || "", value: badge?.value || "" });
	for (const field of row?.fields || []) candidates.push({ label: field?.label || "", value: field?.value || "" });
	return candidates.find(item => pattern.test(String(item.label).trim()) && String(item.value).trim()) || null;
}

export function formatReagentClipboardText(row) {
	if (!row || typeof row !== "object") return "";
	const cas = findReagentField(row, /^CAS(?:号)?$/i);
	const catalogNumber = findReagentField(row, /^(?:货号|产品编号|编号|试剂编号)$/);
	const location = row.location || findReagentField(row, /^(?:位置|存放位置|存储位置|储存位置|库位)$/)?.value || "";
	const statusText = row.statusText || findReagentField(row, /^(?:数量|库存|库存数量|余量|状态|余量状态)$/)?.value || "";
	const extraBadges = (row.badges || [])
		.filter(badge => !/^CAS(?:号)?$/i.test(String(badge?.label || "")) && !/^(?:货号|产品编号|编号|试剂编号)$/.test(String(badge?.label || "")))
		.map(badge => (badge.label ? `${badge.label}：${badge.value}` : badge.value));
	const parts = [
		row.title || row.name ? `名称：${row.title || row.name}` : "",
		row.subtitle ? `说明：${row.subtitle}` : "",
		cas ? `CAS：${cas.value}` : "",
		catalogNumber ? `${catalogNumber.label}：${catalogNumber.value}` : "",
		location ? `存放位置：${location}` : "",
		statusText ? `库存/状态：${statusText}` : "",
		...extraBadges
	].filter(Boolean);
	if (parts.length > 0) return parts.join(" | ");
	return (row.fields || []).map(f => `${f.label}：${f.value}`).join(" | ");
}

export function formatSourceTime(value) {
	if (!value) return "";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { hour12: false });
}
