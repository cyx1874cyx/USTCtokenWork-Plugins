export function draftKey(projectId, reviewId) {
	return "ib-review-notes:" + JSON.stringify([projectId, reviewId]);
}

export function loadDrafts(key) {
	for (const name of ["localStorage", "sessionStorage"]) {
		try {
			const data = JSON.parse(window[name].getItem(key));
			if (!data || typeof data !== "object") continue;
			const valid = Object.entries(data).filter(([, rows]) => Array.isArray(rows) && rows.length &&
				rows.every(row => row?.target?.kind && typeof row.quote === "string" && typeof row.note === "string" && Number.isInteger(row.offset)));
			if (valid.length) return Object.fromEntries(valid);
		} catch { /* Storage may be disabled. */ }
	}
	return {};
}

export function saveDrafts(key, batches) {
	const value = Object.values(batches).some(rows => rows.length) ? JSON.stringify(batches) : null;
	try {
		if (value) window.localStorage.setItem(key, value);
		else window.localStorage.removeItem(key);
	} catch {
		try {
			if (value) window.sessionStorage.setItem(key, value);
			else window.sessionStorage.removeItem(key);
		} catch { /* In-memory drafts remain usable. */ }
		return false;
	}
	try { window.sessionStorage.removeItem(key); } catch { /* Migrated from the previous client. */ }
	return true;
}
