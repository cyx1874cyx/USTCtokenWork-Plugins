function formatRecordLine(row, index) {
	const badges = (row.badges || []).map(b => (b.label ? `${b.label}: ${b.value}` : b.value));
	const parts = [
		`${index + 1}. ${row.title || row.name || "未命名条目"}`,
		row.subtitle || "",
		...badges,
		row.location ? `位置: ${row.location}` : "",
		row.statusText ? `状态/数量: ${row.statusText}` : "",
		row.sourceLabel ? `[${row.sourceLabel}]` : ""
	].filter(Boolean);
	return parts.join(" | ");
}

export function formatReagentSearchSummary(result, request = {}) {
	const sources = Array.isArray(result?.sources) ? result.sources : [];
	if (result?.mode !== "cloud" && sources.length === 0) {
		return "尚未导入任何本地试剂清单。请先在「试剂管理」面板拖入或点击导入任意 Excel（.xlsx）清单。";
	}
	const records = Array.isArray(result?.records) ? result.records : [];
	const lines = [
		`检索来源：${result?.mode === "cloud" ? (result.labName || "实验室云端库存") : "本地试剂清单"}`,
		`检索条件：${request.query ? `关键词="${request.query}"` : "全部"}`,
		`共匹配 ${result?.total ?? records.length} 条（当前返回 ${records.length} 条，偏移 ${result?.offset ?? 0}）：`
	];
	if (records.length === 0) {
		lines.push("未找到匹配的条目。");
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
		description: "检索实验室本地导入的任意 Excel 试剂/物料清单（以及已匹配的实验室云端库存），支持关键词与动态字段筛选。",
		parameters: {
			query: { type: "string", description: "检索关键词：名称、CAS、货号、品牌、位置或任意单元格文本" },
			sourceId: { type: "string", description: "可选：限定某份本地清单的 ID，默认 all" },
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
					sourceId: typeof args.sourceId === "string" ? args.sourceId : "all",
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
