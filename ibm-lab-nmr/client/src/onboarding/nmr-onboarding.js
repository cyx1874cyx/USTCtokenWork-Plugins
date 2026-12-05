import { useState } from "react";
import { h, SpinSvg } from "dsh-lab-agent/client-sdk";
import { clampOnboardingIndex, onboardingSteps } from "./state.js";

const PHASE_LABEL = {
	ready: "Mnova 已就绪",
	partial: "Mnova 部分可用",
	degraded: "Mnova 未就绪",
	loading: "正在检测环境",
	unknown: "环境状态未知"
};

/**
 * 分步新手指引：四步、可跳过、可从帮助入口再次打开。
 * 第二步直接消费 D4 的 Mnova 状态与定位提示，不自行探测环境。
 */
export function NmrOnboarding({ projectId, mnova, help = false, onClose }) {
	const steps = onboardingSteps({
		phase: mnova?.phase,
		guidance: mnova?.guidance
	});
	const [index, setIndex] = useState(0);
	const safeIndex = clampOnboardingIndex(index, steps.length);
	const step = steps[safeIndex];
	const last = safeIndex >= steps.length - 1;
	const phase = mnova?.phase || "unknown";
	const degraded = phase === "degraded" || phase === "partial";
	return h("div", { className: "ib-overlay ib-nmr-modal-backdrop" },
		h("section", {
			className: "ib-nmr-form ib-nmr-onboarding",
			role: "dialog",
			"aria-modal": true,
			"aria-label": "核磁解析新手指引",
			"data-ibm-nmr-onboarding": true,
			"data-phase": phase,
			"data-step": step.key
		},
			h("header", { className: "ib-nmr-onboarding-head" },
				h("div", null,
					h("h3", null, "核磁解析新手指引"),
					h("p", { className: "ib-muted" }, projectId ? `课题：${projectId}` : "第一步：从导入开始")),
				help ? h("button", { className: "ib-act", type: "button", onClick: () => onClose?.() }, "关闭") : null),
			h("div", { className: "ib-nmr-onboarding-progress", "aria-hidden": true },
				steps.map((item, position) => h("span", {
					key: item.key,
					"data-active": position === safeIndex ? "true" : "false",
					"data-done": position < safeIndex ? "true" : "false"
				}))),
			h("div", { className: "ib-nmr-onboarding-step", "data-tone": step.tone },
				degraded && step.key === "process" ? h("div", { className: "ib-nmr-onboarding-warning", role: "status" },
					h("span", { className: "ib-nmr-onboarding-dot", "aria-hidden": true }),
					h("b", null, mnova?.banner || PHASE_LABEL[phase]),
					h("span", null, mnova?.detail || "Mnova 环境不完整，已完成数据仍可查看。")) : null,
				h("h4", null, `${safeIndex + 1}. ${step.title}`),
				h("p", null, step.body),
				step.hint ? h("small", { className: "ib-muted" }, step.hint) : null,
				phase === "loading" && step.key === "process" ? h("div", { className: "ib-nmr-onboarding-loading" }, h(SpinSvg, null), "正在检测环境…") : null),
			h("footer", { className: "ib-nmr-onboarding-foot" },
				h("span", { className: "ib-muted" }, `第 ${safeIndex + 1} / ${steps.length} 步`),
				h("button", { className: "ib-act", type: "button", onClick: () => onClose?.("skipped") }, "跳过指引"),
				safeIndex > 0 ? h("button", { className: "ib-act", type: "button", onClick: () => setIndex(safeIndex - 1) }, "上一步") : null,
				h("button", {
					className: "ib-act",
					type: "button",
					"data-kind": "accent",
					onClick: () => last ? onClose?.("read") : setIndex(safeIndex + 1)
				}, last ? "完成并关闭" : "下一步"))));
}
