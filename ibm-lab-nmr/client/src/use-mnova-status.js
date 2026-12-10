import { useCallback, useEffect, useState } from "react";
import { MNOVA_STATUS_URL, mnovaUiState } from "./mnova-state.js";

async function readStatus(deep, force, signal) {
	const params = [];
	if (deep) params.push("deep=1");
	if (force) params.push("force=1");
	const url = params.length ? `${MNOVA_STATUS_URL}?${params.join("&")}` : MNOVA_STATUS_URL;
	const response = await fetch(url, { cache: "no-store", signal });
	const data = await response.json().catch(() => null);
	if (!response.ok) throw new Error(data?.error || `检测接口返回 ${response.status}`);
	return data;
}

/** 进入面板自动检测；deep=true 执行一次 mnova_status 与 probe_runtime 检查。 */
export function useMnovaStatus() {
	const [report, setReport] = useState(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);
	const [testing, setTesting] = useState(false);
	const [latencyMs, setLatencyMs] = useState(null);

	const run = useCallback(async (deep = false, force = false) => {
		deep ? setTesting(true) : setLoading(true);
		setError("");
		const started = Date.now();
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), deep ? 45000 : 20000);
		try {
			setReport(await readStatus(deep, force, controller.signal));
			setLatencyMs(Date.now() - started);
		} catch (reason) {
			// 刷新失败时不能沿用旧报告：degraded 的旧快照会持续禁用动作，
			// 使用户修好环境后也无法重试；清空后按 unknown 失败开放处理。
			setReport(null);
			setLatencyMs(Date.now() - started);
			setError(reason?.name === "AbortError" ? "Mnova 状态检测超时" : reason.message);
		} finally {
			clearTimeout(timer);
			setLoading(false);
			setTesting(false);
		}
	}, []);

	useEffect(() => {
		void run(false);
	}, [run]);

	const state = mnovaUiState(report, error);
	return {
		...state,
		report,
		error,
		loading,
		testing,
		latencyMs,
		refresh: () => run(false, true),
		testBridge: () => run(true, true)
	};
}
