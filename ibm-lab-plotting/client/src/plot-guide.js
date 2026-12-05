import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { h } from "dsh-lab-agent/client-sdk";
import { computePlotGuideLayout, PLOT_GUIDE_STAGES, resolvePlotGuideSteps } from "../../src/plot/onboarding.js";

function findVisibleElement(selector) {
	if (!selector || typeof document?.querySelector !== "function") return null;
	const element = document.querySelector(selector);
	if (!element || typeof element.getBoundingClientRect !== "function") return null;
	const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
	if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return null;
	const rect = element.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return null;
	return element;
}

function measureStep(step) {
	const element = findVisibleElement(step?.target) || (step?.fallbackTarget ? findVisibleElement(step.fallbackTarget) : null);
	if (!element) return null;
	const rect = element.getBoundingClientRect();
	const pad = 6;
	return {
		element,
		rect: { top: Math.max(4, rect.top - pad), left: Math.max(4, rect.left - pad), width: rect.width + pad * 2, height: rect.height + pad * 2 }
	};
}

/**
 * 科研绘图内的聚光灯引导层。挂到 document.body，层级高于绘图弹窗；
 * 目标缺失时居中展示，且不会阻塞原面板操作之外的其他状态。
 */
export function PlotGuide({ context, active, onFinish, onSkip }) {
	const stageConfig = context ? PLOT_GUIDE_STAGES[context] : null;
	const [index, setIndex] = useState(0);
	const [tick, setTick] = useState(0);
	const [targetRect, setTargetRect] = useState(null);
	const [viewport, setViewport] = useState(() => ({ width: typeof window === "undefined" ? 1280 : window.innerWidth, height: typeof window === "undefined" ? 800 : window.innerHeight }));
	const [popoverSize, setPopoverSize] = useState({ width: 368, height: 220 });
	const cardRef = useRef(null);

	useEffect(() => { if (active) setIndex(0); }, [active, context]);
	useEffect(() => {
		if (!active) return;
		const first = setTimeout(() => setTick((value) => value + 1), 120);
		const second = setTimeout(() => setTick((value) => value + 1), 520);
		return () => { clearTimeout(first); clearTimeout(second); };
	}, [active, context]);

	const steps = useMemo(
		() => (active && stageConfig ? resolvePlotGuideSteps(context, (selector) => Boolean(findVisibleElement(selector))) : []),
		[active, context, stageConfig, tick]
	);
	const safeIndex = Math.min(index, Math.max(0, steps.length - 1));
	const step = steps[safeIndex] ?? null;

	const syncPosition = useCallback((shouldScroll = false) => {
		if (!active || !step) return;
		const measured = measureStep(step);
		if (shouldScroll && measured?.element && typeof measured.element.scrollIntoView === "function") {
			try { measured.element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" }); }
			catch { measured.element.scrollIntoView(); }
		}
		const after = shouldScroll ? measureStep(step) : measured;
		setTargetRect(after ? after.rect : null);
		if (typeof window !== "undefined") setViewport({ width: window.innerWidth, height: window.innerHeight });
		if (cardRef.current) {
			const box = cardRef.current.getBoundingClientRect();
			if (box.width > 0 && box.height > 0) setPopoverSize({ width: box.width, height: box.height });
		}
	}, [active, step]);

	useEffect(() => {
		if (!active || !step) return;
		syncPosition(true);
		let frame = 0;
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => syncPosition(false));
		};
		const settle = setTimeout(() => syncPosition(false), 260);
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, true);
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(settle);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
		};
	}, [active, step, syncPosition]);

	const finish = useCallback(() => { onFinish?.(context); }, [onFinish, context]);
	const skip = useCallback(() => { onSkip?.(context); }, [onSkip, context]);
	const next = useCallback(() => {
		if (safeIndex + 1 >= steps.length) finish();
		else setIndex((value) => Math.min(steps.length - 1, value + 1));
	}, [finish, safeIndex, steps.length]);
	const previous = useCallback(() => setIndex((value) => Math.max(0, value - 1)), []);

	useEffect(() => {
		if (!active || !step) return;
		const onKeyDown = (event) => {
			if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); skip(); }
			else if (event.key === "ArrowRight") { event.preventDefault(); event.stopImmediatePropagation(); next(); }
			else if (event.key === "ArrowLeft" && safeIndex > 0) { event.preventDefault(); event.stopImmediatePropagation(); previous(); }
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [active, step, safeIndex, next, previous, skip]);

	useEffect(() => {
		if (active && cardRef.current && typeof cardRef.current.focus === "function") cardRef.current.focus({ preventScroll: true });
	}, [active, safeIndex]);

	if (!active || !stageConfig || !step || typeof document === "undefined") return null;
	const layout = computePlotGuideLayout(targetRect, viewport, popoverSize, step.placement);
	const isLast = safeIndex + 1 >= steps.length;
	const node = h("div", {
		className: "ib-plot-guide-layer",
		"data-plot-guide-context": context,
		"data-plot-guide-step": step.id,
		onClick: (event) => { if (event.target === event.currentTarget) skip(); }
	},
		targetRect
			? h("div", { className: "ib-plot-guide-spotlight", "aria-hidden": true, style: { top: `${targetRect.top}px`, left: `${targetRect.left}px`, width: `${targetRect.width}px`, height: `${targetRect.height}px` } })
			: h("div", { className: "ib-plot-guide-backdrop", "aria-hidden": true }),
		h("section", {
			ref: cardRef,
			className: "ib-plot-guide-card",
			role: "dialog",
			"aria-modal": "true",
			tabIndex: -1,
			"aria-label": `${stageConfig.badge}：${step.title}`,
			"data-placement": layout.placement,
			style: { top: `${layout.top}px`, left: `${layout.left}px` }
		},
			h("div", { className: "ib-plot-guide-head" },
				h("span", { className: "ib-plot-guide-badge" }, stageConfig.badge),
				h("div", { className: "ib-plot-guide-head-right" },
					h("span", { className: "ib-plot-guide-count" }, `${safeIndex + 1} / ${steps.length}`),
					h("button", { type: "button", className: "ib-plot-guide-close", title: "关闭指引", "aria-label": "关闭指引", onClick: skip }, "×"))),
			h("h3", { className: "ib-plot-guide-title" }, step.title),
			h("p", { className: "ib-plot-guide-body" }, step.body),
			h("div", { className: "ib-plot-guide-dots", "aria-hidden": true }, ...steps.map((item, idx) => h("span", { key: item.id, className: "ib-plot-guide-dot", "data-active": idx === safeIndex ? "true" : undefined }))),
			h("div", { className: "ib-plot-guide-foot" },
				h("button", { type: "button", className: "ib-plot-guide-skip", onClick: skip }, "跳过指引"),
				h("div", { className: "ib-plot-guide-actions" },
					safeIndex > 0 ? h("button", { type: "button", className: "ib-plot-guide-btn", onClick: previous }, "上一步") : null,
					h("button", { type: "button", className: "ib-plot-guide-btn", "data-primary": "true", onClick: next }, isLast ? "完成" : "下一步")))));
	return createPortal(node, document.body);
}
