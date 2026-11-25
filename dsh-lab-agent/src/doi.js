export const DOI_RE = /10\.\d{4,9}\/[-._;()/:a-z0-9]+/i;

export function normalizeDoi(value) {
	if (!value) return undefined;
	const match = String(value).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").match(DOI_RE);
	return match?.[0].replace(/[.,;:)\]]+$/, "").toLowerCase();
}
