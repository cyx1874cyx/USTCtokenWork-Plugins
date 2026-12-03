import { REAGENT_KINDS } from "dsh-lab-agent/reagents/catalog";

function formatRecordLine(row, index) {
	const parts = [
		`${index + 1}. ${row.name || "未填写名称"}`,
		row.cas ? `CAS: ${row.cas}${row.casAsDate ? "（原表为日期格式）" : ""}` : "",
		row.catalogNumber ? `货号: ${row.catalogNumber}` : "",
		row.spec ? `规格: ${row.spec}` : "",
		row.brand ? `品牌: ${row.brand}` : "",
		row.location ? `位置: ${row.location}` : "",
		row.quantity ? `数量: ${row.quantity}${row.unit && !String(row.quantity).includes(row.unit) ? ` ${row.unit}` : ""}` : "",
		row.used ? "[已标记用完]" : ""
	].filter(Boolean);
	return parts.join(" | ");
}

export function formatReagentSearchSummary(result, request = {}) {
	const sources = Array.isArray(result?.sources) ? result.sources : [];
	const configured = sources.filter(item => item.configured);
	if (configured.length === 0) {
		return "尚未关联任何试剂清单（化学试剂 / 生物试剂 / 细胞）。请先在「试剂管理」面板的数据来源中关联本机 Excel（.xlsx）清单。";
	}
	const records = Array.isArray(result?.records) ? result.records : [];
	const lines = [
		`检索条件：${request.query ? `关键词="${request.query}"` : "全部"}` +
		`${request.kind && request.kind !== "all" ? `，类型=${REAGENT_KINDS[request.kind] || request.kind}` : ""}` +
		`${request.location ? `，位置=${request.location}` : ""}` +
		`${request.status && request.status !== "all" ? `，状态=${request.status === "used" ? "已用完" : "未用完"}` : ""}`,
		`共匹配 ${result?.total ?? records.length} 条（当前返回 ${records.length} 条，偏移 ${result?.offset ?? 0}）：`
	];
	if (records.length === 0) {
		lines.push("未找到匹配的试剂条目。");
	} else {
		records.forEach((row, index) => lines.push(formatRecordLine(row, (result?.offset ?? 0) + index)));
	}
	const warnings = sources.filter(item => item.error);
	if (warnings.length > 0) {
		lines.push("", "清单告警：");
		for (const item of warnings) {
			lines.push(`- ${item.label}：${item.error}${item.stale ? "（已回退上次缓存）" : ""}`);
		}
	}
	return lines.join("\n");
}

export function createReagentSearchToolDefinition(labReagents) {
	return {
		name: "lab_reagents_search",
		description: "检索实验室本地 Excel 试剂清单（化学试剂、生物试剂、细胞），支持按名称、CAS、货号、品牌、存放位置与用完标记筛选。",
		parameters: {
			query: { type: "string", description: "检索关键词：名称、CAS、货号、品牌或存放位置" },
			kind: { type: "string", enum: ["all", "chemical", "biological", "cells"], description: "清单类型，默认 all" },
			location: { type: "string", description: "按存放位置精确筛选" },
			status: { type: "string", enum: ["all", "unmarked", "used"], description: "按用完标记筛选：all（全部）、unmarked（未标记用完）、used（已标记用完）" },
			offset: { type: "number", description: "分页偏移，默认 0" },
			limit: { type: "number", description: "返回条数，默认 20，最大 50" },
			refresh: { type: "boolean", description: "是否强制重新读取 Excel 文件，默认 false" }
		},
		timeoutMs: 30000,
		output: {
			schema: { type: "object", additionalProperties: true },
			render: (_args, value) => [{ type: "text", text: value?.text || JSON.stringify(value) }]
		},
		async execute(args = {}) {
			try {
				const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
				const request = {
					query: typeof args.query === "string" ? args.query : "",
					kind: typeof args.kind === "string" ? args.kind : "all",
					location: typeof args.location === "string" ? args.location : "",
					status: typeof args.status === "string" ? args.status : "all",
					offset: Math.max(0, Math.floor(Number(args.offset) || 0)),
					limit,
					refresh: args.refresh === true
				};
				const result = await labReagents.search(request);
				return {
					ok: true,
					readOnly: true,
					text: formatReagentSearchSummary(result, request),
					data: result
				};
			} catch (error) {
				return {
					ok: false,
					readOnly: true,
					text: `检索试剂清单失败：${error?.message ?? String(error)}`,
					error: error?.message ?? String(error)
				};
			}
		}
	};
}
