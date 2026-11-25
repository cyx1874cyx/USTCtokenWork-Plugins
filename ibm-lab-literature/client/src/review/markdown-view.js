/** iBM Lab 文献综述 — 复用宿主 MarkdownText 的 Markdown 渲染包装；labels 用模块级常量保持引用稳定（新身份会丢弃渲染缓存）。 */
import { h } from "dsh-lab-agent/client-sdk";
import { MarkdownText } from "@deepseek-ai/dsh-client-ui-primitives";

const MARKDOWN_LABELS = {
	code: {
		copyLabel: "复制",
		copiedLabel: "复制成功",
		toolbarLabels: { codeLabel: "代码块", wrapLabel: "自动换行", unwrapLabel: "取消自动换行" }
	},
	footnotes: "脚注"
};

export function MarkdownView({ text, variant = "body", className = "ib-review-md" }) {
	return h("div", { className },
		h(MarkdownText, { text, streaming: false, labels: MARKDOWN_LABELS, variant }));
}