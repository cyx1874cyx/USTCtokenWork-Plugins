import { z } from "zod";
import { PROFILE_ID_RE } from "../goal-profile.js";

/**
 * 绘图登记（0.4.0）：母包侧归档持久化壳校验。
 * workflow / image / layout 内部结构由 @ibm-lab/plotting 子插件独立演进与严格校验，
 * 母包保持宽松透传，避免子插件新增图型或字段时要求同步发母包。
 */
export const plotRecordSchema = z.object({
	id: z.string().regex(PROFILE_ID_RE),
	projectId: z.string().regex(PROFILE_ID_RE).optional(),
	/** 主题：默认可从文件/任务推导，允许手工修改。 */
	topic: z.string().min(1),
	/** 日期：默认本地创建日期，允许修改为实验或成图日期（YYYY-MM-DD）。 */
	date: z.string().min(1),
	artifactPath: z.string().optional(),
	taskId: z.string().optional(),
	conversationSessionId: z.string().min(1).optional(),
	source: z.string().default("manual"),
	notes: z.string().optional(),
	workflow: z.record(z.string(), z.unknown()).optional(),
	image: z.record(z.string(), z.unknown()).optional(),
	layout: z.record(z.string(), z.unknown()).optional(),
	createdAt: z.string(),
	updatedAt: z.string()
}).passthrough();

export function todayLocal() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
