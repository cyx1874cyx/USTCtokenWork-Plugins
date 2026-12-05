/** 本地日期（YYYY-MM-DD），不依赖母包 src/plot/models.js 内部实现。 */
export function todayLocal(date = new Date()) {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}
