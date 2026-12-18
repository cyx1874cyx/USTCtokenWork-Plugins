import { ReviewError } from "./contracts.js";

export const TASK_LIMIT = 450000;
const RESERVE = 24000; // Output plus system instructions and tool definitions.
export const INPUT_BYTES = TASK_LIMIT - RESERVE;

// UTF-8 bytes provide a conservative fallback for text without a model tokenizer.
export function splitInput(text, size = INPUT_BYTES) {
	if (!(size >= 4)) throw new ReviewError("INVALID_ARGUMENT", "任务输入已占满上下文，请拆分任务");
	const bytes = Buffer.from(text);
	const chunks = [];
	for (let start = 0; start < bytes.length;) {
		let end = Math.min(start + size, bytes.length);
		while (end < bytes.length && (bytes[end] & 192) === 128) end--;
		chunks.push(bytes.toString("utf8", start, end));
		start = end;
	}
	return chunks;
}

export function guardReviewTasks(ctx) {
	const tracked = new WeakSet();
	ctx.on?.("agent/pre-step", async ({ agent, signal }, next) => {
		const decision = await next();
		if (decision.kind === "reject" || signal?.aborted) return decision;
		const messages = decision.messages;
		const id = agent.session.id ?? agent.session.header?.id ?? "";
		if (!tracked.has(agent)) {
			if (!id.startsWith("session-review-") && !messages.some(m =>
				Array.isArray(m.content) && m.content.some(block => block.text?.startsWith("【综述任务 ")))) return decision;
			tracked.add(agent);
		}
		const meter = ctx.get("tokenMeter");
		const extra = messages.reduce((sum, m) => sum + (meter?.estimateMessage?.(m) ?? Buffer.byteLength(JSON.stringify(m))), 0);
		const occupied = meter?.measure?.(agent.session)?.totalTokens ??
			Buffer.byteLength(JSON.stringify(agent.session.snapshotEvents().filter(e =>
				["user/message", "assistant/message", "tool/result"].includes(e.type))));
		const capacity = meter?.contextPressure?.(agent.session)?.contextWindow;
		const ceiling = capacity > RESERVE ? Math.min(TASK_LIMIT, capacity) - RESERVE : INPUT_BYTES;
		if (occupied + extra > ceiling)
			throw new ReviewError("INVALID_ARGUMENT", "综述任务达到当前模型上下文预算（最高 450K），请从已保存的产物开启新会话继续");
		return decision;
	}, { global: true });
}
