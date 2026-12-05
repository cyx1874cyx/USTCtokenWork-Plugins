import { useCallback, useEffect, useRef, useState } from "react";
import { cancelNmrRequest, NMR_PROGRESS_URL } from "./state.js";

/** 只取消选中的任务或模拟谱，不连带同一行的另一种活动操作。 */
export async function cancelNmrProgress(projectId, entry, attempt) {
	const response = await fetch(`${NMR_PROGRESS_URL}/cancel`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(cancelNmrRequest(entry, projectId, attempt))
	});
	const data = await response.json().catch(() => null);
	if (!response.ok) throw new Error(data?.error || `取消接口返回 ${response.status}`);
	return data?.task;
}

export async function readNmrProgress(projectId, { after, signal } = {}) {
	const params = new URLSearchParams({ projectId });
	if (after !== undefined) params.set("after", String(after));
	const response = await fetch(`${NMR_PROGRESS_URL}?${params}`, { cache: "no-store", signal });
	const data = await response.json().catch(() => null);
	if (!response.ok) throw new Error(data?.error || `进度接口返回 ${response.status}`);
	return data;
}

/**
 * 自包含轮询 hook；A4/A5 若接入统一任务中心，可直接复用 readNmrProgress 或替换本 hook。
 * 每 1.5 秒拉取一次完整快照；服务端只保存最近操作，历史由任务行恢复。
 */
export function useNmrProgress(projectId) {
	const [snapshot, setSnapshot] = useState(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);
	const generation = useRef(0);
	const controller = useRef(null);
	const snapshotRef = useRef(null);

	const load = useCallback(async () => {
		if (!projectId) return;
		const current = ++generation.current;
		controller.current?.abort();
		const next = new AbortController();
		controller.current = next;
		if (!snapshotRef.current) setLoading(true);
		try {
			const data = await readNmrProgress(projectId, { signal: next.signal });
			if (current !== generation.current) return;
			snapshotRef.current = data;
			setSnapshot(data);
			setError("");
		} catch (reason) {
			if (current !== generation.current || reason?.name === "AbortError") return;
			setError(reason.message);
		} finally {
			if (current === generation.current) setLoading(false);
		}
	}, [projectId]);

	useEffect(() => {
		snapshotRef.current = null;
		setSnapshot(null);
		setError("");
		let disposed = false;
		let timer;
		const poll = async () => {
			await load();
			if (!disposed) timer = setTimeout(poll, 1500);
		};
		void poll();
		return () => {
			disposed = true;
			clearTimeout(timer);
			generation.current += 1;
			controller.current?.abort();
		};
	}, [load]);

	return {
		snapshot,
		tasks: snapshot?.tasks ?? [],
		error,
		loading,
		refresh: load
	};
}
