// Shared by the preview and Word export. Reject ragged rows instead of dropping cells.
export function comparisonTable(lines, start = 0) {
	const cells = line => line.trim().replace(/^\||\|$/g,"").split(/(?<!\\)\|/).map(s=>s.trim().replace(/\\\|/g,"|"));
	if (!lines[start]?.includes("|") || !lines[start+1]?.includes("|")) return null;
	const headers = cells(lines[start]);
	const divider = cells(lines[start+1]);
	if (headers.length < 2 || divider.length !== headers.length || !divider.every(s=>/^:?-+:?$/.test(s))) return null;
	const rows = [];
	for(let i=start+2;lines[i]?.includes("|");i++){
		const row = cells(lines[i]);
		if(row.length!==headers.length) return null;
		rows.push(row);
	}
	return rows.length ? {type:"table",headers,rows} : null;
}
