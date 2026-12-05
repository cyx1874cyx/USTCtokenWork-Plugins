import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { basename, extname, isAbsolute, join } from "node:path";
import { parseGenericWorkbook } from "./generic-workbook.js";
import { STOCK_LEVELS, classifyStock } from "./stock.js";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const AGENT_TIMEOUT_MS = 25000;

const normalized = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();

function assertXlsxPath(filePath) {
	if (typeof filePath !== "string" || !isAbsolute(filePath) || extname(filePath).toLowerCase() !== ".xlsx") {
		throw new Error("请选择本机 .xlsx 清单文件");
	}
	return filePath;
}

// 数量、库存、状态、日期等随盘点变化的列不参与收藏身份，避免日常更新库存后收藏失效。
const MUTABLE_COLUMN = /(?:数量|库存|余量|剩余|状态|用完|净重|冻存|日期|时间|备注|qty|quantity|stock|status|remain|date|time|note)/i;
const LEGACY_SOURCE_LABELS = Object.freeze({ chemical: "化学试剂", biological: "生物试剂", cells: "细胞" });
const USED_MARK = /^(?:[√✓✔☑]|true|是|1)$/i;
const USED_TEXT = /(?:已?用完|没了|没有了|耗尽|缺货)/;

function matchesUsedText(text, allowBooleanMark) {
	const raw = String(text ?? "").trim();
	if (!raw) return false;
	if (/未用完|没用完/.test(raw)) return false;
	if (USED_TEXT.test(raw)) return true;
	return allowBooleanMark && USED_MARK.test(raw);
}

/**
 * 旧版 `status=used/unmarked` 与旧面板共用“用完”判定。
 * 布尔式标记（√/true/是/1）只允许出现在明确的“用完/used”列；
 * 数量/库存列里的数字 1 不能被误判为“已用完”。
 */
export function recordUsedStatus(values = {}, statusText = "", statusColumn = "") {
	if (matchesUsedText(statusText, /用完|used/i.test(String(statusColumn || "")))) return true;
	return Object.entries(values || {}).some(([key, value]) => {
		const label = String(key || "");
		if (!/(?:用完|used|库存|数量|余量|剩余|存量|状态)/i.test(label)) return false;
		return matchesUsedText(value, /用完|used/i.test(label));
	});
}

export function genericRecordStableKey(row) {
	const entries = Object.entries(row?.values || {});
	const identifying = entries.filter(([k]) => !MUTABLE_COLUMN.test(k));
	const core = (identifying.length ? identifying : entries)
		.sort(([a], [b]) => a.localeCompare(b, "zh-CN"))
		.map(([k, v]) => `${normalized(k)}=${normalized(v)}`)
		.join("\u001f");
	const logicalName = normalized(row?.sourceLabel || row?.fileName);
	const sheetName = normalized(row?.sheet);
	const digest = createHash("sha256").update(`${logicalName}|${sheetName}|${core}`).digest("hex").slice(0, 24);
	return `rec:${digest}`;
}

export function inferHeuristicSchema(columns = [], records = []) {
	const cols = [...new Set((columns || []).filter(col => typeof col === "string" && col.trim()))];
	const pickFirst = pattern => cols.find(col => pattern.test(col)) || "";

	const titleColumn = pickFirst(/^(?:药品名称|试剂名称|名称|品名|物料名称|样品名称|细胞名称|抗体名称|中文名|英文名|name|title|item|compound|reagent)$/i)
		|| pickFirst(/(?:名称|品名|name|title|reagent|compound)/i)
		|| cols[0]
		|| "";

	const subtitleColumn = cols.find(col => col !== titleColumn && /(?:英文名|别名|化学式|分子式|描述|备注|说明|alias|formula|desc)/i.test(col)) || "";
	const locationColumn = cols.find(col => col !== titleColumn && /(?:位置|存放|存储|储存|柜|冰箱|层|架|库位|分区|location|storage|shelf|room)/i.test(col)) || "";
	const statusColumn = cols.find(col => col !== titleColumn && /(?:数量|库存|余量|状态|用完|净重|规格|qty|quantity|stock|status)/i.test(col)) || "";

	const used = new Set([titleColumn, subtitleColumn, locationColumn, statusColumn].filter(Boolean));
	const preferredBadges = cols.filter(col => !used.has(col) && /(?:cas|货号|编号|型号|品牌|厂家|生产商|规格|纯度|批次|类别|分类|cat|brand|spec|purity|lot|type)/i.test(col));
	const fallbackBadges = cols.filter(col => !used.has(col) && !preferredBadges.includes(col));
	const badgeColumns = [...preferredBadges, ...fallbackBadges].slice(0, 3);

	// 低基数列（2~30 个不同值）适合作为筛选下拉框
	const filterColumns = [];
	const sample = records.slice(0, 500);
	const candidateFilters = [locationColumn, ...cols.filter(col => col !== titleColumn && col !== locationColumn)];
	for (const col of candidateFilters) {
		if (!col || filterColumns.includes(col)) continue;
		const distinct = new Set(sample.map(row => row.values?.[col]).filter(Boolean));
		if (distinct.size >= 2 && distinct.size <= 30) {
			filterColumns.push(col);
			if (filterColumns.length >= 2) break;
		}
	}

	return {
		mode: "heuristic",
		summary: `已识别 ${cols.length} 个字段，以「${titleColumn || "首列"}」为主标题展示`,
		titleColumn,
		subtitleColumn,
		badgeColumns,
		locationColumn,
		statusColumn,
		filterColumns
	};
}

export function validateSchema(candidate, columns = [], fallback) {
	const colSet = new Set(columns);
	const base = fallback || inferHeuristicSchema(columns, []);
	if (!candidate || typeof candidate !== "object") return base;
	const validCol = name => (typeof name === "string" && colSet.has(name) ? name : "");
	const validList = (list, max, exclude = new Set()) => {
		if (!Array.isArray(list)) return [];
		const out = [];
		for (const item of list) {
			if (typeof item === "string" && colSet.has(item) && !exclude.has(item) && !out.includes(item)) {
				out.push(item);
				if (out.length >= max) break;
			}
		}
		return out;
	};
	const titleColumn = validCol(candidate.titleColumn) || base.titleColumn;
	const exclude = new Set([titleColumn].filter(Boolean));
	const subtitleColumn = validCol(candidate.subtitleColumn);
	if (subtitleColumn && !exclude.has(subtitleColumn)) exclude.add(subtitleColumn);
	const locationColumn = validCol(candidate.locationColumn);
	if (locationColumn && !exclude.has(locationColumn)) exclude.add(locationColumn);
	const statusColumn = validCol(candidate.statusColumn);
	if (statusColumn && !exclude.has(statusColumn)) exclude.add(statusColumn);

	const badgeColumns = validList(candidate.badgeColumns, 3, exclude);
	const filterColumns = validList(candidate.filterColumns, 2, new Set([titleColumn]));
	const manual = candidate.mode === "manual";
	// 手动映射里显式清空 badge/filter 数组是用户意图；Agent 缺字段时才回退启发式默认值。
	const explicitBadges = manual && Array.isArray(candidate.badgeColumns);
	const explicitFilters = manual && Array.isArray(candidate.filterColumns);
	return {
		mode: candidate.mode === "agent" || manual ? candidate.mode : base.mode,
		summary: typeof candidate.summary === "string" && candidate.summary.trim()
			? candidate.summary.trim().slice(0, 120)
			: base.summary,
		titleColumn,
		subtitleColumn: subtitleColumn === titleColumn ? "" : subtitleColumn,
		badgeColumns: explicitBadges ? badgeColumns : (badgeColumns.length ? badgeColumns : base.badgeColumns),
		locationColumn: locationColumn === titleColumn ? "" : locationColumn,
		statusColumn: statusColumn === titleColumn ? "" : statusColumn,
		filterColumns: explicitFilters ? filterColumns : (filterColumns.length ? filterColumns : base.filterColumns)
	};
}

function extractJsonObject(text) {
	const raw = String(text ?? "").trim();
	const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
	const body = fenced ? fenced[1].trim() : raw;
	const start = body.indexOf("{");
	const end = body.lastIndexOf("}");
	if (start < 0 || end <= start) throw new Error("未找到有效 JSON 对象");
	return JSON.parse(body.slice(start, end + 1));
}

export async function exploreSchemaWithAgent(ctx, { label, fileName, columns, sheets, heuristicSchema }) {
	const agents = ctx?.get?.("agents");
	const selection = ctx?.get?.("agentDefaultModel")?.currentSelection?.();
	if (!agents || typeof agents.create !== "function" || !selection?.provider || !selection?.model) {
		return { schema: heuristicSchema, upgraded: false, reason: "no-model" };
	}

	let createUserMessage;
	try {
		({ createUserMessage } = await import("@deepseek-ai/dsh-llm"));
	} catch {
		return { schema: heuristicSchema, upgraded: false, reason: "no-llm-sdk" };
	}

	const sampleSummary = (sheets || []).slice(0, 3).map(sheet => ({
		sheet: sheet.name,
		count: sheet.count,
		columns: sheet.columns,
		samples: (sheet.sampleRows || []).slice(0, 3)
	}));

	const prompt = [
		"你是科研试剂/物料清单结构探索助手。请分析以下 Excel 清单的列名与样本行，输出一个 JSON 对象描述最适合前端卡片展示的字段映射。",
		"严格要求：",
		"1. 所有列名必须完全精确地取自给定的 columns 列表，严禁编造不存在的列名；不适用时填 \"\" 或 []。",
		"2. JSON 字段：summary（不超过40字的中文清单概括）、titleColumn（主标题列，必填）、subtitleColumn（可选副标题列）、badgeColumns（最多3个关键标签列，如CAS/货号/品牌/规格/类别）、locationColumn（存放位置列）、statusColumn（库存/数量/状态列）、filterColumns（最多2个适合下拉筛选的分类/位置列）。",
		"3. 仅返回 JSON 对象，不要输出任何额外文字。",
		`清单名称：${label || fileName}`,
		`columns: ${JSON.stringify(columns)}`,
		`样本：${JSON.stringify(sampleSummary)}`
	].join("\n");

	let handle;
	let timer;
	try {
		handle = await agents.create({
			sessionId: `reagents-explore-${randomUUID()}`,
			agentOptions: { ...selection, maxTokens: 1024 },
			setup: subCtx => {
				subCtx.tools?.restrict?.({ allow: [] });
				subCtx.tools?.presentAs?.("native");
				subCtx.systemPrompt?.section?.({
					name: "reagents:schema-explorer",
					order: subCtx.systemPrompt?.getSectionOrder?.("DEPLOYMENT_PERSONA_PREFIX") ?? 0,
					text: "你是实验室库存表格结构分析助手，只输出严格 JSON。"
				});
			}
		});
		const start = handle.agent.session.snapshotEvents().length;
		const deadline = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error("Agent 探索超时")), AGENT_TIMEOUT_MS);
		});
		handle.agent.followup(createUserMessage({ content: [{ type: "text", text: prompt }], source: { kind: "user" } }));
		await Promise.race([handle.agent.whenIdle(), deadline]);
		const events = handle.agent.session.snapshotEvents().slice(start);
		const text = events
			.filter(e => e.type === "assistant/message")
			.flatMap(e => (e.data?.message?.content || []).filter(c => c.type === "text").map(c => c.text))
			.join("\n");
		const parsed = extractJsonObject(text);
		const schema = validateSchema({ ...parsed, mode: "agent" }, columns, heuristicSchema);
		return { schema, upgraded: true, reason: "ok" };
	} catch (error) {
		return { schema: heuristicSchema, upgraded: false, reason: error?.message || "agent-failed" };
	} finally {
		if (timer) clearTimeout(timer);
		if (handle?.dispose) await handle.dispose().catch(() => {});
	}
}

export function legacyReagentStableKey(row) {
	const values = row?.values || {};
	const pick = pattern => {
		const entries = Object.entries(values).filter(([k, v]) => v && pattern.test(k));
		return entries.map(([, v]) => v).join(" / ");
	};
	const kind = ["chemical", "biological", "cells"].includes(row?.sourceId) ? row.sourceId : "";
	if (!kind) return "";
	const name = pick(/^(?:药品名称|药品|名称|试剂名称|抗体名称|细胞名称|中文名|英文名)$/) || "未填写名称";
	const cas = pick(/^CAS(?:号)?$/i);
	const catalogNumber = pick(/^(?:货号|产品编号|编号)$/);
	const spec = pick(/^规格$/);
	const brand = pick(/^(?:品牌|厂家|生产商)$/);
	const explicitLocation = pick(/^(?:位置|存放位置|存储位置|储存位置)$/);
	const location = explicitLocation || [row?.sheet, values["分区"]].filter(Boolean).join(" · ");
	return [kind, name, cas, catalogNumber, spec, brand, location].map(normalized).join("\u001f");
}

export function projectGenericRecord(row, schema, options = {}) {
	const values = row.values || {};
	const title = (schema.titleColumn && values[schema.titleColumn])
		|| row.fields?.[0]?.value
		|| "未命名条目";
	const subtitle = schema.subtitleColumn && values[schema.subtitleColumn] && values[schema.subtitleColumn] !== title
		? values[schema.subtitleColumn]
		: "";
	const badges = (schema.badgeColumns || [])
		.map(col => (values[col] ? { label: col, value: values[col] } : null))
		.filter(Boolean);
	const location = schema.locationColumn ? (values[schema.locationColumn] || "") : "";
	const statusText = schema.statusColumn ? (values[schema.statusColumn] || "") : "";
	const used = recordUsedStatus(values, statusText, schema.statusColumn);
	const stock = classifyStock({
		statusText,
		values,
		statusColumn: schema.statusColumn,
		threshold: options.lowStockThreshold
	});
	return {
		id: row.id,
		stableKey: row.stableKey,
		...(row.legacyStableKey ? { legacyStableKey: row.legacyStableKey } : {}),
		sourceId: row.sourceId,
		sourceLabel: row.sourceLabel,
		fileName: row.fileName,
		sheet: row.sheet,
		row: row.row,
		title,
		subtitle,
		badges,
		location,
		statusText,
		used,
		stockLevel: stock.level,
		stockValue: stock.value,
		stockUnit: stock.unit,
		...(row.casAsDate ? { casAsDate: true } : {}),
		fields: row.fields || [],
		values
	};
}

export class GenericReagentCatalog {
	constructor(root, { explorer, lowStockThreshold = 1 } = {}) {
		this.root = root;
		this.configPath = join(root, "generic-sources.json");
		this.legacyConfigPath = join(root, "sources.json");
		this.cache = new Map();
		this.explorer = explorer || exploreSchemaWithAgent;
		this.lowStockThreshold = Number.isFinite(Number(lowStockThreshold)) && Number(lowStockThreshold) >= 0
			? Number(lowStockThreshold)
			: 1;
		this._lockTail = Promise.resolve();
	}

	/** 串行化对清单配置的读-改-写，避免并发导入/移除/探索互相覆盖。 */
	#withLock(task) {
		const run = this._lockTail.then(task, task);
		this._lockTail = run.then(() => undefined, () => undefined);
		return run;
	}

	async loadSources() {
		try {
			const data = JSON.parse(await readFile(this.configPath, "utf8"));
			if (Array.isArray(data?.sources)) {
				return data.sources.filter(item => item && typeof item.id === "string" && typeof item.path === "string");
			}
		} catch (error) {
			if (error.code !== "ENOENT") throw error;
		}
		// 兼容迁移旧版固定三分类 sources.json
		try {
			const legacy = JSON.parse(await readFile(this.legacyConfigPath, "utf8"));
			if (Array.isArray(legacy?.sources) && legacy.sources.length > 0) {
				const labels = { chemical: "化学试剂", biological: "生物试剂", cells: "细胞" };
				const migrated = legacy.sources
					.filter(item => item && typeof item.path === "string")
					.map(item => ({
						id: String(item.id || `src-${randomUUID().slice(0, 8)}`),
						label: labels[item.id] || basename(item.path, ".xlsx"),
						path: item.path,
						addedAt: new Date().toISOString()
					}));
				if (migrated.length > 0) {
					await this.saveSources(migrated);
					return migrated;
				}
			}
		} catch {
			// 无旧版配置，返回空清单
		}
		return [];
	}

	async saveSources(sources) {
		await mkdir(this.root, { recursive: true });
		const temporary = join(this.root, `generic-sources-${randomUUID()}.tmp`);
		await writeFile(temporary, JSON.stringify({ version: 2, sources }, null, 2) + "\n", "utf8");
		await rename(temporary, this.configPath);
	}

	async readSource(source, force = false) {
		const info = await stat(source.path);
		if (!info.isFile() || !info.size || info.size > MAX_FILE_BYTES) {
			throw new Error("清单为空或超过 25 MB");
		}
		const fingerprint = `${source.path}:${info.mtimeMs}:${info.size}`;
		const cached = this.cache.get(source.id);
		if (!force && cached?.fingerprint === fingerprint) return cached;

		const parsed = await parseGenericWorkbook(await readFile(source.path), {
			id: source.id,
			label: source.label || basename(source.path, ".xlsx"),
			fileName: basename(source.path)
		});
		const records = parsed.records.map(row => {
			const stableKey = genericRecordStableKey(row);
			const legacyStableKey = legacyReagentStableKey(row);
			const search = normalized([
				row.sourceLabel,
				row.fileName,
				row.sheet,
				...row.fields.map(field => `${field.label} ${field.value}`)
			].join(" "));
			return { ...row, stableKey, ...(legacyStableKey ? { legacyStableKey } : {}), search };
		});
		const heuristic = inferHeuristicSchema(parsed.columns, records);
		const schema = source.schema && source.schemaFingerprint === parsed.columns.join("\u001f")
			? validateSchema(source.schema, parsed.columns, heuristic)
			: heuristic;

		const next = {
			...parsed,
			records,
			schema,
			heuristicSchema: heuristic,
			columnsFingerprint: parsed.columns.join("\u001f"),
			fingerprint,
			path: source.path,
			modifiedAt: info.mtime.toISOString(),
			loadedAt: new Date().toISOString()
		};
		this.cache.set(source.id, next);
		return next;
	}

	async addOrUpdateSource(input) {
		return this.#withLock(() => this.#addOrUpdateSourceLocked(input));
	}

	async #addOrUpdateSourceLocked({ id, label, path: filePath }) {
		assertXlsxPath(filePath);
		const sources = await this.loadSources();
		const requestedId = typeof id === "string" && id.trim() ? id.trim() : "";
		const existing = requestedId ? sources.find(item => item.id === requestedId) : sources.find(item => item.path.toLowerCase() === filePath.toLowerCase());
		const sourceId = existing?.id || requestedId || `src-${randomUUID().slice(0, 8)}`;
		// 旧版三分类 id 在没有既有标签时使用固定中文名，兼容旧面板 choose_source(id=chemical/biological/cells)。
		const displayLabel = String(label || existing?.label || LEGACY_SOURCE_LABELS[sourceId] || basename(filePath, ".xlsx")).trim();
		const candidate = {
			...(existing || {}),
			id: sourceId,
			label: displayLabel,
			path: filePath,
			addedAt: existing?.addedAt || new Date().toISOString()
		};
		const loaded = await this.readSource(candidate, true);
		candidate.schema = loaded.schema;
		candidate.schemaFingerprint = loaded.columnsFingerprint;
		candidate.schemaUpdatedAt = new Date().toISOString();

		const nextSources = [...sources.filter(item => item.id !== sourceId), candidate];
		await this.saveSources(nextSources);
		return {
			configured: true,
			sourceId,
			label: displayLabel,
			fileName: basename(filePath),
			count: loaded.records.length,
			columns: loaded.columns,
			schema: loaded.schema,
			warnings: loaded.warnings || []
		};
	}

	async removeSource(id) {
		return this.#withLock(async () => {
			const sources = await this.loadSources();
			const next = sources.filter(item => item.id !== id);
			if (next.length === sources.length) throw new Error("未找到指定清单");
			await this.saveSources(next);
			this.cache.delete(id);
			return { removed: true, id };
		});
	}

	async source(id) {
		const sources = await this.loadSources();
		const found = sources.find(item => item.id === id);
		if (!found) throw new Error("尚未关联该清单");
		await stat(found.path);
		return found;
	}

	async exploreSchema(ctx, id) {
		// Agent 探索耗时较长，期间用户可能继续导入/移除清单：此处只读取目标，
		// 保存时在锁内重新读取最新配置并仅合并目标条目。
		const snapshot = (await this.loadSources()).find(item => item.id === id);
		if (!snapshot) throw new Error("未找到指定清单");
		const loaded = await this.readSource(snapshot, false);
		const result = await this.explorer(ctx, {
			label: snapshot.label,
			fileName: basename(snapshot.path),
			columns: loaded.columns,
			sheets: loaded.sheets,
			heuristicSchema: loaded.heuristicSchema
		});
		const validated = validateSchema(result.schema, loaded.columns, loaded.heuristicSchema);

		return this.#withLock(async () => {
			const latest = await this.loadSources();
			const current = latest.find(item => item.id === id);
			if (!current || current.path !== snapshot.path) {
				// 清单已被移除或替换，丢弃过期的探索结果，不写回配置。
				return { sourceId: id, schema: loaded.schema, upgraded: false, reason: "source-changed" };
			}
			if (current.schemaUpdatedAt !== snapshot.schemaUpdatedAt) {
				// 探索期间用户已手动保存字段映射，Agent 结果不得覆盖更新的手动 schema。
				return { sourceId: id, schema: current.schema || loaded.schema, upgraded: false, reason: "schema-changed" };
			}
			const cached = this.cache.get(id);
			if (cached) cached.schema = validated;
			await this.saveSources(latest.map(item => (item.id === id
				? { ...item, schema: validated, schemaFingerprint: loaded.columnsFingerprint, schemaUpdatedAt: new Date().toISOString() }
				: item)));
			return {
				sourceId: id,
				schema: validated,
				upgraded: result.upgraded === true,
				reason: result.reason || "ok"
			};
		});
	}

	/** 保存用户在界面上手动选择的字段映射；列名必须来自当前工作表。 */
	async updateSchema(id, candidate) {
		return this.#withLock(async () => {
			const sources = await this.loadSources();
			const source = sources.find(item => item.id === id);
			if (!source) throw new Error("未找到指定清单");
			const loaded = await this.readSource(source, false);
			const validated = validateSchema(
				{ ...(candidate || {}), mode: candidate?.mode === "agent" ? "agent" : "manual" },
				loaded.columns,
				loaded.heuristicSchema
			);
			const nextSources = sources.map(item => (item.id === id
				? { ...item, schema: validated, schemaFingerprint: loaded.columnsFingerprint, schemaUpdatedAt: new Date().toISOString() }
				: item));
			await this.saveSources(nextSources);
			const cached = this.cache.get(id);
			if (cached) cached.schema = validated;
			return { sourceId: id, schema: validated, updated: true, reason: "manual" };
		});
	}

	async search(request = {}) {
		const configured = await this.loadSources();
		const allProjected = [];
		const counts = { all: 0 };
		const sources = [];
		const filterOptionsMap = new Map();

		for (const source of configured) {
			let data;
			let error;
			try {
				data = await this.readSource(source, request.refresh === true);
			} catch (reason) {
				error = reason.code === "ENOENT"
					? "清单文件不存在，请重新导入"
					: reason.code === "EACCES"
						? "无权读取清单，请检查文件权限"
						: reason.message;
				const cached = this.cache.get(source.id);
				if (cached?.path === source.path) data = cached;
			}
			const schema = data?.schema || source.schema || inferHeuristicSchema([], []);
			counts[source.id] = counts[source.id] || 0;
			if (data) {
				for (const row of data.records) {
					allProjected.push({ projected: projectGenericRecord(row, schema, { lowStockThreshold: this.lowStockThreshold }), search: row.search });
					counts.all += 1;
					counts[source.id] = (counts[source.id] || 0) + 1;
				}
				if (!request.sourceId || request.sourceId === "all" || request.sourceId === source.id) {
					for (const col of schema.filterColumns || []) {
						if (!filterOptionsMap.has(col)) filterOptionsMap.set(col, new Set());
						const bucket = filterOptionsMap.get(col);
						for (const row of data.records) {
							const val = row.values?.[col];
							if (val) bucket.add(val);
						}
					}
				}
			}
			sources.push({
				id: source.id,
				label: source.label || basename(source.path, ".xlsx"),
				configured: true,
				fileName: basename(source.path),
				path: source.path,
				count: data?.records.length || 0,
				columns: data?.columns || [],
				schema,
				modifiedAt: data?.modifiedAt,
				loadedAt: data?.loadedAt,
				sheets: (data?.sheets || []).map(sheet => ({ name: sheet.name, count: sheet.count })),
				warnings: data?.warnings || [],
				error,
				stale: Boolean(error && data)
			});
		}

		const activeSourceId = request.sourceId && request.sourceId !== "all" ? String(request.sourceId) : "all";
		const inSource = activeSourceId === "all"
			? allProjected
			: allProjected.filter(item => item.projected.sourceId === activeSourceId);

		const idSet = Array.isArray(request.ids) ? new Set(request.ids.map(v => String(v))) : null;
		const filters = request.filters && typeof request.filters === "object" ? request.filters : {};
		const filterEntries = Object.entries(filters).filter(([, val]) => typeof val === "string" && val.trim().length > 0);
		const tokens = normalized(String(request.query || "").slice(0, 300)).split(" ").filter(Boolean);
		// 旧版参数兼容：kind 映射为来源 id，location 按展示位置精确匹配，status=used/unmarked 按“用完”语义过滤。
		const legacyKind = typeof request.kind === "string" && request.kind && request.kind !== "all" ? request.kind : "";
		const legacyLocation = typeof request.location === "string" ? request.location.trim() : "";
		const legacyStatus = request.status === "used" || request.status === "unmarked" ? request.status : "";
		const stockFilter = STOCK_LEVELS.includes(request.stockLevel) ? request.stockLevel : "";
		const locations = [...new Set(inSource.map(({ projected }) => projected.location).filter(Boolean))]
			.sort((a, b) => a.localeCompare(b, "zh-CN"));

		let matches = inSource.filter(({ projected, search }) => {
			if (idSet && !idSet.has(projected.stableKey) && !(projected.legacyStableKey && idSet.has(projected.legacyStableKey)) && !idSet.has(projected.id)) return false;
			if (legacyKind && projected.sourceId !== legacyKind) return false;
			if (legacyLocation && projected.location !== legacyLocation) return false;
			if (legacyStatus === "used" && !projected.used) return false;
			if (legacyStatus === "unmarked" && projected.used) return false;
			if (stockFilter && projected.stockLevel !== stockFilter) return false;
			for (const [col, expected] of filterEntries) {
				if (projected.values?.[col] !== expected) return false;
			}
			return tokens.every(token => search.includes(token) || search.replaceAll(" ", "").includes(token));
		});

		if (tokens.length > 0) {
			const q = normalized(request.query);
			const score = ({ projected }) => {
				const titleNorm = normalized(projected.title);
				if (titleNorm === q) return 4;
				if ((projected.badges || []).some(b => normalized(b.value) === q)) return 3;
				if (titleNorm.includes(q)) return 2;
				return 1;
			};
			matches.sort((a, b) => score(b) - score(a));
		}

		const limit = Math.max(1, Math.min(100, Number(request.limit) || 50));
		const requested = Math.max(0, Math.floor(Number(request.offset) || 0));
		const offset = matches.length ? Math.min(requested, Math.floor((matches.length - 1) / limit) * limit) : 0;

		const availableFilters = [...filterOptionsMap.entries()]
			.map(([column, valuesSet]) => ({
				column,
				options: [...valuesSet].sort((a, b) => a.localeCompare(b, "zh-CN"))
			}))
			.filter(item => item.options.length > 0)
			.slice(0, 3);

		return {
			mode: "generic",
			total: matches.length,
			offset,
			limit,
			records: matches.slice(offset, offset + limit).map(item => item.projected),
			sources,
			counts,
			locations,
			availableFilters,
			totalAll: allProjected.length,
			checkedAt: new Date().toISOString()
		};
	}
}
