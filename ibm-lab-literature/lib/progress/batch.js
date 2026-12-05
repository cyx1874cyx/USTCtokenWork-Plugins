/**
 * 批量入库标识（纯函数）：只接受有限长度的批次号与「第 index/total 篇」。
 * 与存储/上传实现解耦，便于客户端与服务端共用同一套校验。
 */
export function normalizeBatch(batch) {
	if (!batch || typeof batch !== "object") return undefined;
	const id = String(batch.id ?? "").trim();
	const total = Number(batch.total);
	const index = Number(batch.index);
	if (!id || id.length > 64 || !Number.isInteger(total) || total < 1 || total > 200) return undefined;
	if (!Number.isInteger(index) || index < 0 || index >= total) return undefined;
	return { id, total, index, at: new Date().toISOString() };
}
