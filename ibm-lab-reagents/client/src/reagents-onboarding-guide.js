import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { h } from "dsh-lab-agent/client-sdk";
import {
	REAGENTS_ONBOARDING_STAGE,
	computeReagentsPopoverLayout,
	resolveReagentsVisibleSteps
} from "./reagents-onboarding-state.js";

function findVisibleElement(selector, root) {
	const scope = root && typeof root.querySelector === "function" ? root : document;
	if (!selector || typeof scope?.querySelector !== "function") return null;
	const element = scope.querySelector(selector) || (scope !== document && typeof document?.querySelector === "function" ? document.querySelector(selector) : null);
	if (!element || typeof element.getBoundingClientRect !== "function") return null;
	const style = typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
	if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return null;
	const rect = element.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return null;
	return element;
}

function measureStepRect(step, root) {
	if (!step) return null;
	const element = findVisibleElement(step.target, root) || (step.fallbackTarget ? findVisibleElement(step.fallbackTarget, root) : null);
	if (!element) return null;
	const rect = element.getBoundingClientRect();
	const pad = 6;
	return {
		element,
		rect: {
			top: Math.max(4, rect.top - pad),
			left: Math.max(4, rect.left - pad),
			width: rect.width + pad * 2,
			height: rect.height + pad * 2
		}
	};
}

/** 试剂管理子插件聚光灯新手指引：首次打开自动启动，可跳过与重看。 */
export function ReagentsOnboardingGuide({ active, onFinish, onSkip, scopeRef = null }) {
	const [index, setIndex] = useState(0);
	const [targetRect, setTargetRect] = useState(null);
	const [popoverSize, setPopoverSize] = useState({ width: 368, height: 220 });
	const [viewport, setViewport] = useState(() => ({
		width: typeof window !== "undefined" ? window.innerWidth : 1280,
		height: typeof window !== "undefined" ? window.innerHeight : 800
	}));
	const cardRef = useRef(null);

	// 首次自动启动时，面板 DOM 尚未挂载或仍在加载，渲染期无法判断哪些步骤有目标。
	// 这里在挂载后计算，并在面板子节点变化（加载态 → 空态/列表）时重新计算。
	const [steps, setSteps] = useState([]);
	const recomputeSteps = useCallback(() => {
		if (!active) {
			setSteps(prev => (prev.length ? [] : prev));
			return;
		}
		const root = scopeRef?.current ?? null;
		const next = resolveReagentsVisibleSteps(selector => Boolean(findVisibleElement(selector, root)));
		setSteps(prev => {
			const same = prev.length === next.length && prev.every((item, idx) => item.id === next[idx].id);
			return same ? prev : next;
		});
	}, [active, scopeRef]);

	useEffect(() => {
		recomputeSteps();
		if (!active) return undefined;
		const root = scopeRef?.current ?? null;
		if (!root || typeof MutationObserver === "undefined") return undefined;
		let raf = 0;
		const observer = new MutationObserver(() => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(recomputeSteps);
		});
		observer.observe(root, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["data-reagents-guide", "hidden", "style", "class"]
		});
		return () => {
			cancelAnimationFrame(raf);
			observer.disconnect();
		};
	}, [active, recomputeSteps, scopeRef]);

	useEffect(() => {
		if (active) setIndex(0);
	}, [active]);

	const safeIndex = Math.min(index, Math.max(0, steps.length - 1));
	const step = steps[safeIndex] ?? null;

	const syncPosition = useCallback((shouldScroll = false) => {
		if (!active || !step) return;
		const root = scopeRef?.current ?? null;
		const measured = measureStepRect(step, root);
		if (shouldScroll && measured?.element && typeof measured.element.scrollIntoView === "function") {
			try {
				measured.element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
			} catch {
				measured.element.scrollIntoView();
			}
		}
		const after = shouldScroll ? measureStepRect(step, root) : measured;
		setTargetRect(after ? after.rect : null);
		if (typeof window !== "undefined") {
			setViewport({ width: window.innerWidth, height: window.innerHeight });
		}
		if (cardRef.current) {
			const box = cardRef.current.getBoundingClientRect();
			if (box.width > 0 && box.height > 0) setPopoverSize({ width: box.width, height: box.height });
		}
	}, [active, step, scopeRef]);

	useEffect(() => {
		if (!active || !step) return undefined;
		syncPosition(true);
		let raf = 0;
		const schedule = () => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(() => syncPosition(false));
		};
		const settle = setTimeout(() => syncPosition(false), 260);
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, true);
		return () => {
			cancelAnimationFrame(raf);
			clearTimeout(settle);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
		};
	}, [active, step, syncPosition]);

	const handleNext = useCallback(() => {
		if (safeIndex + 1 >= steps.length) {
			onFinish?.();
			return;
		}
		setIndex(prev => Math.min(steps.length - 1, prev + 1));
	}, [safeIndex, steps.length, onFinish]);

	const handlePrev = useCallback(() => {
		setIndex(prev => Math.max(0, prev - 1));
	}, []);

	const handleSkip = useCallback(() => {
		onSkip?.();
	}, [onSkip]);

	useEffect(() => {
		if (!active || !step) return undefined;
		const onKeyDown = event => {
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopImmediatePropagation?.();
				handleSkip();
			} else if (event.key === "ArrowRight") {
				event.preventDefault();
				handleNext();
			} else if (event.key === "ArrowLeft" && safeIndex > 0) {
				event.preventDefault();
				handlePrev();
			}
		};
		document.addEventListener("keydown", onKeyDown, true);
		return () => document.removeEventListener("keydown", onKeyDown, true);
	}, [active, step, safeIndex, handleNext, handlePrev, handleSkip]);

	if (!active || !step || typeof document === "undefined") return null;

	const layout = computeReagentsPopoverLayout(targetRect, viewport, popoverSize, step.placement);
	const isLast = safeIndex + 1 >= steps.length;
	const layer = h("div", {
		className: "ib-reagents-guide-layer",
		"data-reagents-onboarding": REAGENTS_ONBOARDING_STAGE.id,
		"data-reagents-onboarding-step": step.id,
		onClick: event => { if (event.target === event.currentTarget) handleSkip(); }
	},
		targetRect
			? h("div", {
				className: "ib-reagents-guide-spotlight",
				"aria-hidden": true,
				style: {
					top: `${targetRect.top}px`,
					left: `${targetRect.left}px`,
					width: `${targetRect.width}px`,
					height: `${targetRect.height}px`
				}
			})
			: h("div", { className: "ib-reagents-guide-backdrop", "aria-hidden": true }),
		h("section", {
			ref: cardRef,
			className: "ib-reagents-guide-card",
			role: "dialog",
			"aria-modal": "true",
			"aria-label": `${REAGENTS_ONBOARDING_STAGE.badge}：${step.title}`,
			"data-placement": layout.placement,
			style: { top: `${layout.top}px`, left: `${layout.left}px` }
		},
			h("div", { className: "ib-reagents-guide-head" },
				h("span", { className: "ib-reagents-guide-badge" }, REAGENTS_ONBOARDING_STAGE.badge),
				h("div", { className: "ib-reagents-guide-head-right" },
					h("span", { className: "ib-reagents-guide-count" }, `${safeIndex + 1} / ${steps.length}`),
					h("button", {
						type: "button",
						className: "ib-reagents-guide-close",
						title: "关闭指引",
						"aria-label": "关闭指引",
						onClick: handleSkip
					}, "×"))),
			h("h3", { className: "ib-reagents-guide-title" }, step.title),
			h("p", { className: "ib-reagents-guide-body" }, step.body),
			h("div", { className: "ib-reagents-guide-dots", "aria-hidden": true },
				steps.map((item, idx) => h("span", {
					key: item.id,
					className: "ib-reagents-guide-dot",
					"data-active": idx === safeIndex ? "true" : undefined
				}))),
			h("div", { className: "ib-reagents-guide-foot" },
				h("button", {
					type: "button",
					className: "ib-reagents-guide-skip",
					"data-reagents-onboarding-skip": true,
					onClick: handleSkip
				}, "跳过指引"),
				h("div", { className: "ib-reagents-guide-actions" },
					safeIndex > 0 ? h("button", {
						type: "button",
						className: "ib-reagents-guide-btn",
						"data-reagents-onboarding-prev": true,
						onClick: handlePrev
					}, "上一步") : null,
					h("button", {
						type: "button",
						className: "ib-reagents-guide-btn",
						"data-primary": "true",
						"data-reagents-onboarding-next": true,
						onClick: handleNext
					}, isLast ? "完成" : "下一步")))));
	return createPortal(layer, document.body);
}
