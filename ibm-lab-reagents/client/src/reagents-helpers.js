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

export function formatReagentClipboardText(row) {
	if (!row || typeof row !== "object") return "";
	const badges = (row.badges || []).map(b => (b.label ? `${b.label}：${b.value}` : b.value));
	const parts = [
		row.title || row.name ? `名称：${row.title || row.name}` : "",
		row.subtitle ? `说明：${row.subtitle}` : "",
		...badges,
		row.location ? `存放位置：${row.location}` : "",
		row.statusText ? `库存/状态：${row.statusText}` : ""
	].filter(Boolean);
	if (parts.length > 0) return parts.join(" | ");
	return (row.fields || []).map(f => `${f.label}：${f.value}`).join(" | ");
}

export function formatSourceTime(value) {
	if (!value) return "";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { hour12: false });
}
