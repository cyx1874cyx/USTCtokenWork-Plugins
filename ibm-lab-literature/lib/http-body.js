/**
 * 结束未读取的响应体：Node 24 内置 undici 在响应体未消费、连接随后以
 * Connection: close 结束时可能触发 Parser.finish 的 assert(!this.paused)
 * 致命异常；提前返回或错误分支必须先取消/排空响应体。
 */
export async function discardResponseBody(response) {
	try {
		await response?.body?.cancel();
	} catch {
		/* 响应体已消费或连接已关闭 */
	}
}
