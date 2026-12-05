/**
 * 合并多个 AbortSignal（Node >=20.3 有 AbortSignal.any，这里保留兼容实现）。
 * 取消任一来源都会中止子进程；已中止的信号立即返回。
 */
export function combineSignals(...signals) {
	const list = signals.filter(Boolean);
	if (!list.length) return undefined;
	if (list.length === 1) return list[0];
	if (typeof AbortSignal.any === "function") return AbortSignal.any(list);
	const controller = new AbortController();
	const listeners = [];
	const cleanup = () => {
		for (const [signal, listener] of listeners) signal.removeEventListener("abort", listener);
		listeners.length = 0;
	};
	const abort = (signal) => {
		cleanup();
		controller.abort(signal.reason);
	};
	for (const signal of list) {
		if (signal.aborted) {
			abort(signal);
			break;
		}
		const listener = () => abort(signal);
		signal.addEventListener("abort", listener, { once: true });
		listeners.push([signal, listener]);
	}
	return controller.signal;
}
