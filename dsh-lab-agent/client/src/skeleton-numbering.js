/** 骨架预览的层级编号：按 level 生成 1 / 1.1 / 1.1.1。 */
export function skeletonNumbering(nodes) {
	const counters = [];
	let previous = 0;
	return (nodes ?? []).map((node) => {
		const raw = Math.min(3, Math.max(1, Number(node?.level) || 1));
		// 层级跳跃（如 1 → 3）按上一级 +1 处理，避免出现 1.0.1。
		const level = Math.min(raw, previous + 1);
		previous = level;
		while (counters.length < level) counters.push(0);
		counters.length = level;
		counters[level - 1] += 1;
		return counters.join(".");
	});
}