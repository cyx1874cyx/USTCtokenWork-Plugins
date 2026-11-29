/** 忽略时间戳的结构比较：绑定只有内容变化才需要落盘。 */
export const contentOf = value => Array.isArray(value) ? value.map(contentOf) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().filter(key => !['createdAt', 'updatedAt'].includes(key)).map(key => [key, contentOf(value[key])])) : value;
export const sameContent = (a, b) => JSON.stringify(contentOf(a)) === JSON.stringify(contentOf(b));

/**
 * 会话绑定的读-改-写全部放进调用方提供的串行链：后一次绑定读到的一定是
 * 前一次已落盘的值，不会用旧值覆盖并发中的新绑定。
 * @param serial - 串行执行器，与所有存储写入共用同一条链。
 * @param table - 惰性取 project_sessions 表。
 */
export function createSessionBinder(serial, table) {
	return (projectId, update) => serial(async () => {
		const target = table();
		const previous = target.get(projectId), next = update(previous);
		if (previous !== undefined && sameContent(previous, next)) return previous;
		await target.put(projectId, next);
		return next;
	});
}
