import { useEffect, useMemo, useState } from 'react';
import { h } from 'dsh-lab-agent/client-sdk';
import { formatPlotProgress, normalizePlotProgress } from '../../src/plot/progress.js';

/**
 * 绘图进度组件。
 *
 * 默认消费 `workflow.plotProgress` 快照；也可以传入 `source` 或让
 * `progress` 直接携带 `{read, subscribe}`，从而替换为 SSE、WebSocket 或
 * 宿主事件总线。组件只认识稳定的 `plot-progress` 结构，不依赖 RPC 名称。
 */
export function PlotStageProgress({ progress = null, source = null, compact = false, className = '' }) {
	const resolvedSource = source ?? (typeof progress?.read === 'function' && typeof progress?.subscribe === 'function' ? progress : null);
	const [sourceSnapshot, setSourceSnapshot] = useState(() => resolvedSource ? normalizePlotProgress(resolvedSource.read()) : null);
	useEffect(() => {
		if (!resolvedSource) return undefined;
		const update = () => setSourceSnapshot(normalizePlotProgress(resolvedSource.read()));
		update();
		return typeof resolvedSource.subscribe === 'function' ? resolvedSource.subscribe(update) : undefined;
	}, [resolvedSource]);
	const snapshot = resolvedSource ? sourceSnapshot : normalizePlotProgress(progress);
	if (!snapshot) return null;
	const percent = Math.round(snapshot.progress * 100);
	const active = snapshot.stages.find((stage) => stage.status === 'running') ?? snapshot.stages.find((stage) => stage.status === 'failed');
	const label = snapshot.status === 'failed' ? '绘图失败' : snapshot.status === 'done' ? '绘图完成' : active?.label ?? '绘图任务';
	return h('section', {
		className: `ib-plot-progress-card ${className}`.trim(),
		'data-compact': compact ? 'true' : undefined,
		'data-status': snapshot.status,
		'aria-label': '绘图阶段进度',
		'aria-live': 'polite'
	},
		h('div', { className: 'ib-plot-progress-head' },
			h('b', null, label),
			h('span', null, `${percent}%`)),
		h('div', { className: 'ib-plot-progress-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent }, h('i', { style: { width: `${percent}%` } })),
		!compact && snapshot.message ? h('div', { className: 'ib-plot-progress-message' }, snapshot.message) : null,
		!compact && snapshot.error ? h('div', { className: 'ib-plot-progress-message', role: 'alert' }, snapshot.error) : null,
		h('ol', { className: 'ib-plot-progress-stages' }, ...snapshot.stages.map((stage) => h('li', { key: stage.id, className: 'ib-plot-progress-stage', 'data-status': stage.status },
			h('i', { 'aria-hidden': true }, stage.status === 'done' ? '✓' : stage.status === 'failed' ? '!' : ''),
			h('b', null, stage.label),
			h('span', { title: stage.message }, stage.message || (stage.status === 'idle' ? '等待' : stage.status === 'running' ? '进行中' : stage.status === 'done' ? '已完成' : stage.error || '失败')),
			h('small', null, stage.status === 'idle' ? '' : `${Math.round((stage.status === 'done' ? 1 : stage.progress) * 100)}%`)))));
}

/**
 * 轮询适配器：优先读取 `plot_workspace_progress`，失败时回退到父组件提供的
 * workflow / record 快照。替换数据源时，只要实现 `{read, subscribe}` 即可。
 */
export function createPollingPlotProgressSource({
	call,
	projectId,
	recordId,
	getFallback = () => null,
	intervalMs = 900,
	setIntervalImpl = globalThis.setInterval,
	clearIntervalImpl = globalThis.clearInterval
} = {}) {
	let snapshot = normalizePlotProgress(getFallback());
	let remoteAvailable = typeof call === 'function';
	let timer = null;
	let inFlight = false;
	const listeners = new Set();
	const notify = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* 一个订阅者失败不影响其它订阅者 */ } } };
	const applyFallback = () => {
		const next = normalizePlotProgress(getFallback());
		if (next) {
			const changed = JSON.stringify(next) !== JSON.stringify(snapshot);
			snapshot = next;
			if (changed) notify();
		}
		return snapshot;
	};
	const refresh = async () => {
		if (inFlight || !remoteAvailable) { return applyFallback(); }
		inFlight = true;
		try {
			const result = await call('plot_workspace_progress', { request: { projectId, id: recordId } });
			const next = normalizePlotProgress(result?.progress);
			if (next) {
				const changed = JSON.stringify(next) !== JSON.stringify(snapshot);
				snapshot = next;
				if (changed) notify();
				return snapshot;
			}
		} catch {
			// 宿主尚未暴露该 RPC 时静默回退到 workflow 快照，不能阻断绘图页面。
			remoteAvailable = false;
		} finally {
			inFlight = false;
		}
		return applyFallback();
	};
	const stop = () => {
		if (timer !== null && typeof clearIntervalImpl === 'function') clearIntervalImpl(timer);
		timer = null;
	};
	const subscribe = (listener) => {
		if (typeof listener !== 'function') throw new TypeError('listener 必须是函数');
		listeners.add(listener);
		if (timer === null && listeners.size > 0) {
			void refresh();
			if (typeof setIntervalImpl === 'function') timer = setIntervalImpl(() => { void refresh(); }, intervalMs);
		}
		return () => {
			listeners.delete(listener);
			if (!listeners.size) stop();
		};
	};
	return { read: () => snapshot, subscribe, refresh, stop };
}

export function plotProgressText(progress) {
	return formatPlotProgress(progress);
}

/** 测试/诊断辅助：从记录中挑选 workflow 或版面进度。 */
export function plotProgressFromRecord(record) {
	const normalized = normalizePlotProgress(record?.workflow?.plotProgress ?? record?.plotProgress);
	return normalized ? { progress: normalized, text: formatPlotProgress(normalized) } : null;
}

export function usePlotProgress(progress) {
	return useMemo(() => normalizePlotProgress(progress), [progress]);
}
