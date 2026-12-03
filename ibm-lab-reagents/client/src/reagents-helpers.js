export const REAGENT_KIND_LABELS = Object.freeze({
	chemical: "化学试剂",
	biological: "生物试剂",
	cells: "细胞"
});

const FAVORITES_PREFIX = "ibm-lab:reagents-favorites:";

function normalizedPart(value) {
	return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
}

export function reagentFavoriteKey(row) {
	if (!row || typeof row !== "object") return "";
	if (typeof row.stableKey === "string" && row.stableKey.length > 0) return row.stableKey;
	return [row.kind, row.name, row.cas, row.catalogNumber, row.spec, row.brand, row.location].map(normalizedPart).join("\u001f");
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
	const quantity = row.quantity
		? `${row.quantity}${row.unit && !String(row.quantity).includes(row.unit) ? ` ${row.unit}` : ""}`
		: "";
	const parts = [
		row.name ? `名称：${row.name}` : "",
		row.cas ? `CAS：${row.cas}${row.casAsDate ? "（原表为日期格式）" : ""}` : "",
		row.catalogNumber ? `货号：${row.catalogNumber}` : "",
		row.spec ? `规格：${row.spec}` : "",
		row.brand ? `品牌：${row.brand}` : "",
		row.location ? `存放位置：${row.location}` : "",
		quantity ? `数量：${quantity}` : "",
		row.used ? "状态：已标记用完" : ""
	].filter(Boolean);
	return parts.join(" | ");
}

export function formatSourceTime(value) {
	if (!value) return "";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { hour12: false });
}
