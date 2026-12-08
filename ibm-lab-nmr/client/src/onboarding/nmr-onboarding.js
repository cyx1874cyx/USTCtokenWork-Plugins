import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { h } from "dsh-lab-agent/client-sdk";
import { clampOnboardingIndex, computeNmrGuideLayout, onboardingSteps } from "./state.js";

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
 * 核磁解析聚光灯按钮指引（对齐科研绘图与文献阅读体验）。
 * 挂到 document.body，高亮对应按钮/区域并弹出气泡解释；支持键盘导航与跳过。
 */
export function NmrOnboarding({ mnova, help = false, onClose }) {
	const steps = useMemo(
		() => onboardingSteps({ phase: mnova?.phase, guidance: mnova?.guidance }),
		[mnova?.phase, mnova?.guidance]
	);
	const [index, setIndex] = useState(0);
	const [targetRect, setTargetRect] = useState(null);
	const [viewport, setViewport] = useState(() => ({
		width: typeof window === "undefined" ? 1280 : window.innerWidth,
		height: typeof window === "undefined" ? 800 : window.innerHeight
	}));
	const [popoverSize, setPopoverSize] = useState({ width: 368, height: 220 });
	const cardRef = useRef(null);

	const current = clampOnboardingIndex(index, steps.length);
	const step = steps[current];
	const isLast = current === steps.length - 1;

	const finish = useCallback(() => { onClose?.("read"); }, [onClose]);
	const skip = useCallback(() => { onClose?.("skipped"); }, [onClose]);
	const next = useCallback(() => {
		if (isLast) finish();
		else setIndex((value) => clampOnboardingIndex(value + 1, steps.length));
	}, [finish, isLast, steps.length]);
	const previous = useCallback(() => {
		setIndex((value) => clampOnboardingIndex(value - 1, steps.length));
	}, [steps.length]);

	const syncPosition = useCallback((shouldScroll = false) => {
		if (!step) return;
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
	}, [step]);

	useEffect(() => {
		syncPosition(true);
		let frame = 0;
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => syncPosition(false));
		};
		const settle = setTimeout(() => syncPosition(false), 220);
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, true);
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(settle);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
		};
	}, [step, syncPosition]);

	useEffect(() => {
		const onKeyDown = (event) => {
			if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); skip(); }
			else if (event.key === "ArrowRight") { event.preventDefault(); event.stopImmediatePropagation(); next(); }
			else if (event.key === "ArrowLeft" && current > 0) { event.preventDefault(); event.stopImmediatePropagation(); previous(); }
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [current, next, previous, skip]);

	useEffect(() => {
		if (cardRef.current && typeof cardRef.current.focus === "function") {
			cardRef.current.focus({ preventScroll: true });
		}
	}, [current]);

	if (!step) return null;
	const layout = computeNmrGuideLayout(targetRect, viewport, popoverSize, step.placement);

	return h("div", {
		className: "ib-nmr-guide-layer",
		"data-ibm-nmr-onboarding": true,
		"data-step": step.key
	},
		targetRect
			? h("div", {
				className: "ib-nmr-guide-spotlight",
				style: { top: `${targetRect.top}px`, left: `${targetRect.left}px`, width: `${targetRect.width}px`, height: `${targetRect.height}px` },
				"aria-hidden": true
			})
			: h("div", { className: "ib-nmr-guide-backdrop", onClick: () => (help ? onClose?.(null) : skip()), "aria-hidden": true }),
		h("section", {
			ref: cardRef,
			className: "ib-nmr-guide-card",
			role: "dialog",
			"aria-modal": true,
			"aria-label": "核磁解析新手指引",
			tabIndex: -1,
			style: { top: `${layout.top}px`, left: `${layout.left}px` }
		},
			h("div", { className: "ib-nmr-guide-head" },
				h("span", { className: "ib-nmr-guide-badge" }, "新手指引 · 核磁解析"),
				h("div", { className: "ib-nmr-guide-head-right" },
					h("span", { className: "ib-nmr-guide-count" }, `${current + 1} / ${steps.length}`),
					h("button", { type: "button", className: "ib-nmr-guide-close", "aria-label": "关闭指引", onClick: () => (help ? onClose?.(null) : skip()) }, "×"))),
			h("h4", { className: "ib-nmr-guide-title" }, step.title),
			h("p", { className: "ib-nmr-guide-body" }, step.body),
			step.hint ? h("p", { className: "ib-nmr-guide-hint" }, step.hint) : null,
			h("div", { className: "ib-nmr-guide-dots", "aria-hidden": true },
				steps.map((item, idx) => h("span", { key: item.key, className: "ib-nmr-guide-dot", "data-active": idx === current ? "true" : undefined }))),
			h("div", { className: "ib-nmr-guide-foot" },
				h("button", { type: "button", className: "ib-nmr-guide-skip", onClick: skip }, "跳过指引"),
				h("div", { className: "ib-nmr-guide-actions" },
					current > 0 ? h("button", { type: "button", className: "ib-nmr-guide-btn", onClick: previous }, "上一步") : null,
					h("button", { type: "button", className: "ib-nmr-guide-btn", "data-primary": "true", onClick: next }, isLast ? "完成" : "下一步")))));
}
