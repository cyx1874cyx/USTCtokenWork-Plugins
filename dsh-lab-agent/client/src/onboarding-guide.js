import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { h } from './h.js';
import {
	ONBOARDING_STAGES,
	computePopoverLayout,
	resolveVisibleSteps,
} from './onboarding-state.js';

function findVisibleElement(selector) {
	if (!selector || typeof document?.querySelector !== 'function') return null;
	const element = document.querySelector(selector);
	if (!element || typeof element.getBoundingClientRect !== 'function') return null;
	const style = typeof getComputedStyle === 'function' ? getComputedStyle(element) : null;
	if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) return null;
	const rect = element.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return null;
	return element;
}

function measureStepRect(step) {
	if (!step) return null;
	const element = findVisibleElement(step.target) || (step.fallbackTarget ? findVisibleElement(step.fallbackTarget) : null);
	if (!element) return null;
	const rect = element.getBoundingClientRect();
	const pad = 6;
	return {
		element,
		rect: {
			top: Math.max(4, rect.top - pad),
			left: Math.max(4, rect.left - pad),
			width: rect.width + pad * 2,
			height: rect.height + pad * 2,
		},
	};
}

/**
 * 两段式聚光灯新手指引组件。
 * 支持上一步 / 下一步 / 跳过 / Esc 退出，并在窗口缩放或滚动时自动跟随高亮区域。
 */
export function OnboardingGuide({ stage, active, onFinish, onSkip }) {
	const stageConfig = stage ? ONBOARDING_STAGES[stage] : null;
	const [index, setIndex] = useState(0);
	const [targetRect, setTargetRect] = useState(null);
	const [popoverSize, setPopoverSize] = useState({ width: 368, height: 220 });
	const [viewport, setViewport] = useState(() => ({
		width: typeof window !== 'undefined' ? window.innerWidth : 1280,
		height: typeof window !== 'undefined' ? window.innerHeight : 800,
	}));
	const cardRef = useRef(null);

	const steps = useMemo(() => {
		if (!active || !stageConfig) return [];
		return resolveVisibleSteps(stage, selector => Boolean(findVisibleElement(selector)));
	}, [active, stage, stageConfig]);

	useEffect(() => {
		if (active) setIndex(0);
	}, [active, stage]);

	const safeIndex = Math.min(index, Math.max(0, steps.length - 1));
	const step = steps[safeIndex] ?? null;

	const syncPosition = useCallback((shouldScroll = false) => {
		if (!active || !step) return;
		const measured = measureStepRect(step);
		if (shouldScroll && measured?.element && typeof measured.element.scrollIntoView === 'function') {
			try {
				measured.element.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
			} catch {
				measured.element.scrollIntoView();
			}
		}
		const after = shouldScroll ? measureStepRect(step) : measured;
		setTargetRect(after ? after.rect : null);
		if (typeof window !== 'undefined') {
			setViewport({ width: window.innerWidth, height: window.innerHeight });
		}
		if (cardRef.current) {
			const box = cardRef.current.getBoundingClientRect();
			if (box.width > 0 && box.height > 0) {
				setPopoverSize({ width: box.width, height: box.height });
			}
		}
	}, [active, step]);

	useEffect(() => {
		if (!active || !step) return;
		syncPosition(true);
		let raf = 0;
		const schedule = () => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(() => syncPosition(false));
		};
		const settle = setTimeout(() => syncPosition(false), 260);
		window.addEventListener('resize', schedule);
		window.addEventListener('scroll', schedule, true);
		return () => {
			cancelAnimationFrame(raf);
			clearTimeout(settle);
			window.removeEventListener('resize', schedule);
			window.removeEventListener('scroll', schedule, true);
		};
	}, [active, step, syncPosition]);

	const handleNext = useCallback(() => {
		if (safeIndex + 1 >= steps.length) {
			onFinish?.(stage);
			return;
		}
		setIndex(prev => Math.min(steps.length - 1, prev + 1));
	}, [safeIndex, steps.length, onFinish, stage]);

	const handlePrev = useCallback(() => {
		setIndex(prev => Math.max(0, prev - 1));
	}, []);

	const handleSkip = useCallback(() => {
		onSkip?.(stage);
	}, [onSkip, stage]);

	useEffect(() => {
		if (!active || !step) return;
		const onKeyDown = event => {
			if (event.key === 'Escape') {
				event.preventDefault();
				handleSkip();
			} else if (event.key === 'ArrowRight') {
				event.preventDefault();
				handleNext();
			} else if (event.key === 'ArrowLeft' && safeIndex > 0) {
				event.preventDefault();
				handlePrev();
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, [active, step, safeIndex, handleNext, handlePrev, handleSkip]);

	if (!active || !stageConfig || !step) return null;

	const layout = computePopoverLayout(targetRect, viewport, popoverSize, step.placement);
	const isLast = safeIndex + 1 >= steps.length;

	return h('div', {
		className: 'ib-guide-layer',
		'data-onboarding-stage': stage,
		'data-onboarding-step': step.id,
		onClick: event => {
			if (event.target === event.currentTarget) handleSkip();
		},
	},
		targetRect
			? h('div', {
				className: 'ib-guide-spotlight',
				'aria-hidden': true,
				style: {
					top: `${targetRect.top}px`,
					left: `${targetRect.left}px`,
					width: `${targetRect.width}px`,
					height: `${targetRect.height}px`,
				},
			})
			: h('div', { className: 'ib-guide-backdrop', 'aria-hidden': true }),
		h('section', {
			ref: cardRef,
			className: 'ib-guide-card',
			role: 'dialog',
			'aria-modal': 'true',
			'aria-label': `${stageConfig.badge}：${step.title}`,
			'data-placement': layout.placement,
			style: { top: `${layout.top}px`, left: `${layout.left}px` },
		},
			h('div', { className: 'ib-guide-head' },
				h('span', { className: 'ib-guide-badge' }, stageConfig.badge),
				h('div', { className: 'ib-guide-head-right' },
					h('span', { className: 'ib-guide-count' }, `${safeIndex + 1} / ${steps.length}`),
					h('button', {
						type: 'button',
						className: 'ib-guide-close',
						title: '关闭指引',
						'aria-label': '关闭指引',
						onClick: handleSkip,
					}, '×'))),
			h('h3', { className: 'ib-guide-title' }, step.title),
			h('p', { className: 'ib-guide-body' }, step.body),
			h('div', { className: 'ib-guide-dots', 'aria-hidden': true },
				steps.map((item, idx) => h('span', {
					key: item.id,
					className: 'ib-guide-dot',
					'data-active': idx === safeIndex ? 'true' : undefined,
				}))),
			h('div', { className: 'ib-guide-foot' },
				h('button', {
					type: 'button',
					className: 'ib-guide-skip',
					'data-onboarding-skip': true,
					onClick: handleSkip,
				}, '跳过指引'),
				h('div', { className: 'ib-guide-actions' },
					safeIndex > 0 ? h('button', {
						type: 'button',
						className: 'ib-guide-btn',
						'data-onboarding-prev': true,
						onClick: handlePrev,
					}, '上一步') : null,
					h('button', {
						type: 'button',
						className: 'ib-guide-btn',
						'data-primary': 'true',
						'data-onboarding-next': true,
						onClick: handleNext,
					}, isLast ? '完成' : '下一步')))));
}
