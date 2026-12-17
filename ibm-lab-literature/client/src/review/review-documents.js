import { outlineMarkdown, requirementRows } from "./review-display.js";

export function reviewDocument(kind, title, requirements, sections) {
	if (kind === "requirements") return "# 综述需求\n\n" + requirementRows(requirements)
		.map(([label, value]) => "## " + label + "\n\n" + value + "\n").join("\n");
	if (kind === "outline") return "# " + title + "\n\n" + outlineMarkdown(sections);
	return mindMap(title, sections);
}

// Allocate each branch the height of its children or its wrapped label, whichever is larger.
function mindMap(title, sections) {
	const escape = text => text.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
	let width = 0;
	const links = [], nodes = [];
	function layout(node, level) {
		const chars = Array.from(String(node.title || "未命名").replace(/[\u0000-\u001f]/g, " "));
		const lines = [];
		for (let i = 0; i < chars.length; i += 14) lines.push(escape(chars.slice(i, i + 14).join("")));
		const children = (node.children ?? []).map(child => layout(child, level + 1));
		const span = children.reduce((sum, child) => sum + child.height, 0);
		const box = lines.length * 22 + 20;
		return { lines, level, box, children, span, height: Math.max(box + 14, span) };
	}
	function draw(row, top) {
		const x = 20 + row.level * 314, y = top + row.height / 2;
		width = Math.max(width, x + 284);
		let cursor = top + (row.height - row.span) / 2;
		for (const child of row.children) {
			const end = cursor + child.height / 2;
			links.push(`<path d="M${x+264} ${y} C${x+289} ${y} ${x+289} ${end} ${x+314} ${end}"/>`);
			draw(child, cursor);
			cursor += child.height;
		}
		nodes.push(`<g transform="translate(${x},${y-row.box/2})"><rect width="264" height="${row.box}" rx="9" fill="${row.level ? "#edf3ff" : "#2859c5"}"/>`,
			...row.lines.map((line, i) => `<text x="14" y="${27+i*22}" fill="${row.level ? "#183562" : "#fff"}">${line}</text>`), "</g>");
	}
	const root = layout({ title, children: sections }, 0);
	draw(root, 10);
	const height = root.height + 20;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif" font-size="16"><rect width="100%" height="100%" fill="white"/><g stroke="#8ea9db" stroke-width="2" fill="none">${links.join("")}</g>${nodes.join("")}</svg>`;
}
