/**
 * Literature search tasks: persisted task/round/candidate store plus the
 * WoS → Scopus → open-library → web-search fallback chain. This is intentionally
 * independent from labLiteratureTasks so the workspace panel keeps working when
 * the optional literature service is not active in a given deployment.
 */
import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

import { projectRegisteredSearches } from "./search-registration-projection.js";
import { DEFAULT_SOURCES, normalizeDoi, searchAcademicLiterature, attemptedSources, allAttemptedSourcesFailed } from "./literature/search-engine.js";
import { userAgent } from "./literature/user-agent.js";
import { discardResponseBody } from "./http-body.js";
import { tokenizeRisLenient } from "./literature/ris-tokenize.js";
import { stampTaskProgress } from "./progress/model.js";
import { buildSearchChain } from "./progress/scenarios.js";
import { labAgentRoot, resolveDshHome } from "dsh-lab-agent/paths";
import { resolveCloudDatabaseKeys } from "./lab-cloud-keys.js";

const SCOPUS_SEARCH = "https://api.elsevier.com/content/search/scopus";
const responseCache = new Map();
// 宿主与插件会各自加载本模块的一份副本；锁必须进程级共享，否则两份副本
// 的读改写互相覆盖（曾导致综述检索任务整行丢失）。
const storeLocks = (globalThis[Symbol.for("ibm-lab.search-tasks.storeLocks")] ??= new Map());

/** Serialize every read-modify-write of a project's store so concurrent Agent
 *  patches and UI saves cannot clobber each other. The chain never rejects, so
 *  one failed transaction does not poison the queue for the next caller. */
function withStoreLock(projectId, fn) {
	const prev = storeLocks.get(projectId) ?? Promise.resolve();
	const run = prev.then(fn);
	const tail = run.then(() => undefined, () => undefined);
	storeLocks.set(projectId, tail);
	void tail.then(() => { if (storeLocks.get(projectId) === tail) storeLocks.delete(projectId); });
	return run;
}

const STOP_WORDS = new Set(["the","and","for","with","from","that","this","are","was","were","into","using","based","study","paper","research","review","文献","研究","方法","以及","用于","通过","不同","相关"]);
const ZH_QUERY_TERMS = {
	"糖尿病足":"diabetic foot", "水凝胶":"hydrogel", "贴片":"patch", "血栓":"thrombus", "体外":"in vitro",
	"模型":"model", "纳米":"nanoparticle", "药物递送":"drug delivery", "缺血":"ischemia", "卒中":"stroke",
	"肿瘤":"tumor", "免疫":"immune", "炎症":"inflammation", "支架":"stent", "传感器":"sensor",
	"组织工程":"tissue engineering", "伤口愈合":"wound healing", "抗菌":"antibacterial", "抗氧化":"antioxidant",
	"可注射":"injectable", "自愈合":"self-healing", "微针":"microneedle", "生物材料":"biomaterial",
	"制备":"fabrication", "表征":"characterization", "临床":"clinical", "治疗":"treatment", "诊断":"diagnosis",
	"靶向":"targeted", "释放":"release", "细胞":"cell", "蛋白":"protein", "基因":"gene", "影像":"imaging"
};
function translateKnownChinese(text) {
	let value = text;
	for (const [zh, en] of Object.entries(ZH_QUERY_TERMS)) value = value.split(zh).join(` ${en} `);
	return value;
}
function toScopusQuery(raw) {
	let text = safeText(raw);
	if (/[\u3400-\u9fff]/.test(text)) {
		text = translateKnownChinese(text);
		text = text.replace(/[检索查询相关文献研究进展综述方面的论文文章建议优先保留排除条件内容]/g, " ");
		if (/[\u3400-\u9fff]/.test(text)) {
			throw Object.assign(new Error("Scopus 需要英文关键词；当前需求仍包含无法识别的中文术语，请补充英文检索词或使用英文研究需求。"), { code: "query-language" });
		}
	}
	if (!text) return "";
	if (/\b(?:TITLE-ABS-KEY|TITLE|ABS|KEY|AUTH|DOI|SRCTITLE|ALL)\s*\(/i.test(text) || /\b(?:AND|OR|NOT)\b/.test(text)) return text;
	const terms = [...new Set(text.replace(/[，。；;、]/g, " ").split(/\s+/).map((term) => term.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter((term) => term.length >= 3 && !STOP_WORDS.has(term.toLowerCase())).slice(0, 8))];
	if (!terms.length) return text;
	return `TITLE-ABS-KEY(${terms.map((term) => `"${term}"`).join(" AND ")})`;
}

const STRUCTURED_QUERY_RE = /^\s*(?:TITLE-ABS-KEY|TS|TI|ABS|KEY|ALL|AU|DO|SO|PY)\s*(?:=\s*)?\(([\s\S]*)\)\s*$/i;
const DOI_IN_TEXT_RE = /10\.\d{4,9}\/[^\s"'<>]+/i;
const ARXIV_IN_TEXT_RE = /(?:arxiv\.org\/(?:abs|pdf)\/|arxiv\s*:\s*)((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z-]+)?\/\d{7})(?:v\d+)?)/i;

/** 检索式 → 开放库自然语言查询：去掉字段包装、布尔运算符和 PubMed 标签。 */
export function toOpenLibraryQuery(raw) {
	let text = safeText(raw);
	const wrapped = text.match(STRUCTURED_QUERY_RE);
	if (wrapped) text = wrapped[1];
	text = text.replace(/\[[^\]]*\]/g, " ").replace(/["'()]/g, " ").replace(/\b(?:AND|OR|NOT)\b/gi, " ");
	if (/[\u3400-\u9fff]/.test(text)) {
		text = translateKnownChinese(text);
		text = text.replace(/[检索查询相关文献研究进展综述方面的论文文章建议优先保留排除条件内容]/g, " ");
	}
	return text.replace(/[，。；;、]/g, " ").replace(/\s+/g, " ").trim();
}

/** 检索式 → 网页搜索自然语言查询：保留中文原文，只去结构化语法。 */
export function toWebQuery(raw) {
	let text = safeText(raw);
	const wrapped = text.match(STRUCTURED_QUERY_RE);
	if (wrapped) text = wrapped[1];
	text = text.replace(/\[[^\]]*\]/g, " ").replace(/["'()]/g, " ").replace(/\b(?:AND|OR|NOT)\b/gi, " ");
	return text.replace(/[；;]/g, " ").replace(/\s+/g, " ").trim() || safeText(raw);
}

export function doiFromText(value) {
	const match = String(value ?? "").match(DOI_IN_TEXT_RE);
	if (!match) return "";
	return normalizeDoi(match[0].replace(/[)\]}>.,;:'"，。；、]+$/g, "")) ?? "";
}

function httpUrl(value) {
	try {
		const url = new URL(String(value));
		return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
	} catch { return undefined; }
}
function now() { return new Date().toISOString(); }

async function markTaskProgress(core, projectId, taskId, patch) {
	if (!taskId) return;
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === taskId);
		if (!task) return;
		stampTaskProgress(task, patch, now());
		task.updatedAt = now();
		return task;
	});
}

/** 把 WoS → Scopus → 开放库 → 网页搜索的实际走向写进任务，供进度面板可视化。 */
async function recordSearchChain(core, projectId, taskId, state) {
	if (!taskId) return;
	const searchChain = buildSearchChain(state);
	await markTaskProgress(core, projectId, taskId, { meta: { searchChain } }).catch(() => {});
}
function safeText(value) { return String(value ?? "").replace(/\s+/g, " ").trim(); }
// Review searches share the project's credentials and provider implementations, but
// never project ordinary registrations or change the ordinary panel's active task.
const reviewStore = Symbol("reviewSearch");
export function reviewSearchCore(core) {
	return {
		[reviewStore]: true,
		ensureProjectWorkspace: id => core.ensureProjectWorkspace(id),
		get projectsRoot() { return core.projectsRoot; },
		get projectUpdates() { return core.projectUpdates; },
		get ctx() { return core.ctx; }
	};
}
function projectStorePath(workspace, core) {
	return join(workspace, core[reviewStore] ? "review-search-tasks.json" : "search-tasks.json");
}
function newSearchId(core) {
	return core[reviewStore] ? "review-search-" + randomUUID() : "search-" + Date.now().toString(36);
}
function scopusConfigPath(workspace) { return join(workspace, "search-tasks.config.json"); }

// API key 是机器级凭据，所有课题共用，切换课题不得清空。旧版本按课题存放
// 的配置只补齐全局尚未设置过的槽位；显式清空的 "" 不会被旧值复活。
const CONFIG_LOCK = "__search-tasks-config__";
function globalConfigPath(core) {
	const projectsRoot = core.projectsRoot ?? join(labAgentRoot(resolveDshHome()), "projects");
	return join(dirname(projectsRoot), "search-tasks.config.json");
}
function legacyKeyValue(config, id) {
	const keys = config.keys || {};
	if (id === "scopus") return String(keys.scopus || config.scopusApiKey || config.apiKey || "");
	if (id === "wos") return String(keys.wos || config.wosApiKey || "");
	return String(keys[id] || "");
}
async function readKeysConfig(core, projectId) {
	return withStoreLock(CONFIG_LOCK, async () => {
		const path = globalConfigPath(core);
		const config = await readJson(path, {});
		const keys = { ...(config.keys || {}) };
		let legacy = {};
		try {
			const workspace = (await core.ensureProjectWorkspace(projectId)).path;
			legacy = await readJson(scopusConfigPath(workspace), {});
		} catch { /* 课题工作区不可用时仅读全局 */ }
		let migrated = false;
		for (const id of DATABASE_IDS) {
			if (keys[id] !== undefined) continue;
			const value = legacyKeyValue(legacy, id);
			if (!value) continue;
			keys[id] = value;
			migrated = true;
		}
		if (migrated) await writeJson(path, { ...config, keys, updatedAt: now() });
		return { ...config, keys };
	});
}
async function saveKeysConfig(core, mutate) {
	return withStoreLock(CONFIG_LOCK, async () => {
		const path = globalConfigPath(core);
		const next = mutate(await readJson(path, {}));
		await writeJson(path, next);
		return next;
	});
}

async function readJson(path, fallback) {
	try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}

async function writeJson(path, value) {
	await mkdir(dirname(path), { recursive: true });
	// 原子写：直接 writeFile 会让并发读到半截 JSON，readJson 回退空存储后
	// 投影写回只剩登记任务，抹掉新建检索任务。
	const tmpPath = `${path}.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
	await writeFile(tmpPath, JSON.stringify(value, null, 2), "utf8");
	try { await rename(tmpPath, path); } catch { await rm(path, { force: true }); await rename(tmpPath, path); }
}

async function readStoreRaw(core, projectId) {
	const workspace = (await core.ensureProjectWorkspace(projectId)).path;
	const store = await readJson(projectStorePath(workspace, core), { version: 1, activeTaskId: "", tasks: [] });
	if (!Array.isArray(store.tasks)) store.tasks = [];
	return store;
}

// Read only linked legacy rows. No ordinary registration or active-task change.
export function readLegacySearches(core, projectId, ids) {
	return withStoreLock(projectId, async () => {
		const store = await readStoreRaw(core, projectId);
		return store.tasks.filter(task => ids.has(task.id));
	});
}

export async function readSearchTaskStore(core, projectId) {
	return withStoreLock(projectId, async () => {
		const store = await readStoreRaw(core, projectId);
		if (!core[reviewStore] && projectRegisteredSearches(core, projectId, store)) await saveSearchTaskStore(core, projectId, store);
		return store;
	});
}

/** Transactional mutation: lock -> fresh read -> project legacy -> apply -> write -> publish.
 *  fn receives the live store and may mutate it in place; its return value is passed through.
 *  Network I/O belongs outside fn so the lock is held only for the fast disk commit. */
export async function mutateSearchTaskStore(core, projectId, fn) {
	return withStoreLock(projectId, async () => {
		const store = await readStoreRaw(core, projectId);
		if (!core[reviewStore]) projectRegisteredSearches(core, projectId, store);
		const result = await fn(store);
		await saveSearchTaskStore(core, projectId, store);
		return result;
	});
}

export async function saveSearchTaskStore(core, projectId, store) {
	const workspace = (await core.ensureProjectWorkspace(projectId)).path;
	store.updatedAt = now();
	await writeJson(projectStorePath(workspace, core), store);
	core.projectUpdates?.publish(projectId);
	return store;
}

export async function resolveScopusKey(core, projectId) {
	if (process.env.SCOPUS_API_KEY) return process.env.SCOPUS_API_KEY.trim();
	if (process.env.ELSEVIER_API_KEY) return process.env.ELSEVIER_API_KEY.trim();
	const { keys } = await getDatabaseKeys(core, projectId);
	return keys.scopus;
}

export const DATABASE_IDS = ["scopus", "wos", "openalex", "semanticscholar", "core", "pubmed", "crossref", "arxiv"];
export async function saveCloudAccessCode(core, accessCode) {
	const value = String(accessCode || "").trim();
	await saveKeysConfig(core, (config) => ({ ...config, cloudAccessCode: value, updatedAt: now() }));
	return { saved: true };
}
export async function getDatabaseKeys(core, projectId, options = {}) {
	const config = await readKeysConfig(core, projectId);
	const rawLocal = config.keys || {};
	const localKeys = Object.fromEntries(DATABASE_IDS.map((id) => [id, String(rawLocal[id] || "")]));
	const cloudCtx = options.ctx ?? core?.ctx;
	const accessCode = String(options.accessCode ?? config.cloudAccessCode ?? "").trim();
	const cloud = (cloudCtx || options.cloudClient)
		? await resolveCloudDatabaseKeys(cloudCtx, { forceRefresh: Boolean(options.forceRefresh), cloudClient: options.cloudClient, accessCode })
		: { status: "unavailable", matched: false, labName: "", message: "", keys: {}, authorizedIds: [] };
	const keys = Object.fromEntries(DATABASE_IDS.map((id) => [id, localKeys[id] || String(cloud.keys?.[id] || "")]));
	return {
		keys,
		localKeys,
		cloudAuthorized: cloud.authorizedIds || [],
		cloud: {
			status: cloud.status,
			matched: Boolean(cloud.matched),
			labName: cloud.labName || "",
			message: cloud.message || "",
			authorizedIds: cloud.authorizedIds || []
		}
	};
}
/** 面向前端 UI 的数据库 Key 视图：仅返回用户本地保存的 Key，服务端白名单授权 Key 仅以状态标记呈现、不下发原文。 */
export async function getDatabaseKeysPublic(core, projectId, options = {}) {
	const { localKeys, cloudAuthorized, cloud } = await getDatabaseKeys(core, projectId, options);
	return { keys: localKeys, cloudAuthorized, cloud };
}
export async function saveDatabaseKey(core, projectId, database, apiKey) {
	const id = String(database || "").trim();
	if (!DATABASE_IDS.includes(id)) throw new Error("未知数据库");
	const value = String(apiKey || "").trim();
	await saveKeysConfig(core, (config) => {
		const keys = { ...(config.keys || {}), [id]: value };
		const next = { ...config, keys, updatedAt: now() };
		if (id === "scopus") { next.apiKey = value; next.scopusApiKey = value; }
		if (id === "wos") next.wosApiKey = value;
		return next;
	});
	return { saved: true, database: id };
}
async function probeDatabase(id, key) {
	const timeout = AbortSignal.timeout(15000);
	const check = async (url, options = {}) => {
		try {
			const response = await fetch(url, { ...options, signal: timeout });
			const result = { ok: response.ok, message: response.ok ? "可用" : `HTTP ${response.status}` };
			await discardResponseBody(response);
			return result;
		} catch (error) { return { ok: false, message: error.message }; }
	};
	if (id === "scopus") {
		if (!key) return { ok: false, message: "未配置 Key" };
		return check(`https://api.elsevier.com/content/search/scopus?query=${encodeURIComponent("all(science)")}&count=1`, { headers: { "X-ELS-APIKey": key, Accept: "application/json" } });
	}
	if (id === "wos") {
		if (!key) return { ok: false, message: "未配置 Key" };
		return check(`https://api.clarivate.com/apis/wos-starter/v1/documents?q=${encodeURIComponent("TS=(science)")}&limit=1`, { headers: { "X-ApiKey": key, Accept: "application/json" } });
	}
	if (id === "openalex") {
		const suffix = key ? `&api_key=${encodeURIComponent(key)}` : "";
		return check(`https://api.openalex.org/works?search=science&per-page=1${suffix}`, { headers: { Accept: "application/json" } });
	}
	if (id === "semanticscholar") {
		return check("https://api.semanticscholar.org/graph/v1/paper/search?query=science&limit=1", { headers: key ? { "x-api-key": key, Accept: "application/json" } : { Accept: "application/json" } });
	}
	if (id === "core") {
		if (!key) return { ok: false, message: "未配置 Key" };
		return check("https://api.core.ac.uk/v3/search/works?q=science&limit=1", { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" } });
	}
	if (id === "pubmed") {
		const suffix = key ? `&api_key=${encodeURIComponent(key)}` : "";
		return check(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=science&retmode=json&retmax=1${suffix}`);
	}
	if (id === "crossref") {
		return check("https://api.crossref.org/works?query=science&rows=1", { headers: { "user-agent": userAgent("(mailto:ibm-lab@example.org)") } });
	}
	if (id === "arxiv") return check("https://export.arxiv.org/api/query?search_query=all:science&max_results=1");
	return { ok: false, message: "未知数据库" };
}
export async function testDatabases(core, projectId, options = {}) {
	const { keys, localKeys, cloudAuthorized, cloud } = await getDatabaseKeys(core, projectId, options);
	const results = [];
	for (const id of DATABASE_IDS) results.push({ id, ...(await probeDatabase(id, keys[id])) });
	return { keys: localKeys, cloudAuthorized, cloud, results };
}
export async function getSearchKeys(core, projectId, options = {}) {
	const { localKeys } = await getDatabaseKeys(core, projectId, options);
	return { scopusApiKey: localKeys.scopus, wosApiKey: localKeys.wos };
}
export async function saveScopusKey(core, projectId, apiKey) {
	const value = String(apiKey || "").trim();
	await saveKeysConfig(core, (config) => ({ ...config, keys: { ...(config.keys || {}), scopus: value }, apiKey: value, scopusApiKey: value, updatedAt: now() }));
}

function scopusError(status) {
	if (status === 401) return Object.assign(new Error("Scopus API Key 无效或已过期"), { code: "invalid-key" });
	if (status === 403) return Object.assign(new Error("当前机构/Key 没有 Scopus 接口权限"), { code: "forbidden" });
	if (status === 429) return Object.assign(new Error("Scopus 请求额度已耗尽或被限流"), { code: "quota" });
	return Object.assign(new Error(`Scopus 请求失败（HTTP ${status}）`), { code: "http" });
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Shared resilience wrapper: bounded retry with backoff on 429/5xx/network,
 *  fatal auth/quota errors propagate immediately, optional 15-min LRU response cache.
 *  WoS and Scopus share one policy so neither adapter is silently more fragile. */
async function resilientJsonRequest(url, { headers, timeoutMs, retries = 3, cacheKey, errorForStatus, isFatal, networkMessage }) {
	if (cacheKey) {
		const cached = responseCache.get(cacheKey);
		if (cached && Date.now() - cached.at < 15 * 60 * 1000) return cached.value;
	}
	let lastError;
	for (let attempt = 0; attempt < retries; attempt += 1) {
		try {
			const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
			if (response.status === 429 || response.status >= 500) {
				await discardResponseBody(response);
				lastError = errorForStatus(response.status);
				if (attempt < retries - 1) { await delay(800 * (attempt + 1)); continue; }
				throw lastError;
			}
			if (!response.ok) {
				const body = await response.text().catch(() => "");
				const base = errorForStatus(response.status);
				throw Object.assign(base, { responseBody: body.slice(0, 1200), message: `${base.message}${body ? `：${body.slice(0, 500)}` : ""}` });
			}
			const value = await response.json();
			if (cacheKey) {
				responseCache.set(cacheKey, { at: Date.now(), value });
				while (responseCache.size > 200) responseCache.delete(responseCache.keys().next().value);
			}
			return value;
		} catch (error) {
			lastError = error;
			if (isFatal(error)) throw error;
			if (attempt === retries - 1) throw Object.assign(new Error(`${networkMessage}：${error.message}`), { code: "network" });
			await delay(800 * (attempt + 1));
		}
	}
	throw lastError;
}

export async function scopusRequest(path, { apiKey, params = {}, timeoutMs = 25000 } = {}) {
	const query = new URLSearchParams(params).toString();
	const url = path + (query ? `?${query}` : "");
	const key = String(apiKey || "").trim();
	if (!key) throw Object.assign(new Error("未配置 Scopus API Key"), { code: "missing-key" });
	return resilientJsonRequest(url, {
		headers: { "X-ELS-APIKey": key, Accept: "application/json" },
		timeoutMs,
		cacheKey: url,
		errorForStatus: scopusError,
		isFatal: (error) => Boolean(error?.code && error.code !== "http"),
		networkMessage: "Scopus 网络请求失败"
	});
}

export async function scopusTest(core, projectId) {
	const apiKey = await resolveScopusKey(core, projectId);
	if (!apiKey) return { ok: false, code: "missing-key", message: "未配置 Scopus API Key" };
	try {
		const value = await scopusRequest(SCOPUS_SEARCH, { apiKey, params: { query: "all(science)", count: 1 } });
		return { ok: true, total: Number(value?.["search-results"]?.["opensearch:totalResults"] || 0), message: "Scopus 连接正常" };
	} catch (error) {
		return { ok: false, code: error.code || "error", message: error.message };
	}
}

function findAbstract(value, depth = 0) {
	if (!value || depth > 5) return "";
	if (typeof value === "string") return value.length > 120 && /[.!?。]/.test(value) ? value : "";
	if (Array.isArray(value)) { for (const item of value) { const found = findAbstract(item, depth + 1); if (found) return found; } return ""; }
	if (typeof value === "object") {
		for (const key of ["dc:description", "abstract", "description"]) {
			if (typeof value[key] === "string" && value[key].trim()) return value[key].trim();
		}
		for (const item of Object.values(value)) { const found = findAbstract(item, depth + 1); if (found) return found; }
	}
	return "";
}
const ABSTRACT_TIMEOUT_MS = 4000;
const ABSTRACT_CONCURRENCY = 6;

async function mapLimit(items, limit, worker) {
	let index = 0;
	const width = Math.min(Math.max(1, limit), items.length);
	await Promise.all(Array.from({ length: width }, async () => {
		while (index < items.length) {
			const current = index;
			index += 1;
			await worker(items[current], current);
		}
	}));
}

async function openLibraryAbstract(doi, timeoutMs = ABSTRACT_TIMEOUT_MS) {
	const [openAlex, pmc] = await Promise.all([
		openAlexAbstract(doi, timeoutMs),
		europePmcAbstract(doi, timeoutMs)
	]);
	if (openAlex) return { text: openAlex, source: "openalex" };
	if (pmc) return { text: pmc, source: "europepmc" };
	return null;
}

// One parallel wave per page. No model invocation or per-paper serial retries.
async function enrichScreeningPage(papers) {
	const candidates = papers.filter(p => p.doi && !p.abstract && !/meeting|abstract|conference|proceedings|retract/i.test(p.type ?? ""));
	await enrichPapersWithAbstracts(candidates.slice(0, ABSTRACT_CONCURRENCY), 1800);
}

async function enrichPapersWithAbstracts(papers, timeoutMs = ABSTRACT_TIMEOUT_MS, concurrency = ABSTRACT_CONCURRENCY) {
	await mapLimit(papers, concurrency, async paper => {
		if (paper.abstract) return;
		if (!paper.doi) { paper.abstractStatus = "missing"; return; }
		const found = await openLibraryAbstract(paper.doi, timeoutMs);
		if (found) {
			paper.abstract = found.text;
			paper.abstractStatus = "available";
			paper.reasonBasis = "abstract";
			paper.abstractSource = found.source;
		} else {
			paper.abstractStatus = "missing";
		}
	});
}

async function openAlexAbstract(doi, timeoutMs = 12000) {
	try {
		const response = await fetch(`https://api.openalex.org/works/https://doi.org/${doi}?mailto=ibm-lab@example.org`, { signal: AbortSignal.timeout(timeoutMs) });
		if (!response.ok) { await discardResponseBody(response); return ""; }
		const work = await response.json();
		const index = work?.abstract_inverted_index;
		if (!index || typeof index !== "object") return "";
		const words = [];
		for (const [word, positions] of Object.entries(index)) for (const position of positions || []) words[position] = word;
		return words.filter(Boolean).join(" ").trim();
	} catch { return ""; }
}
async function semanticScholarAbstract(doi, timeoutMs = 12000) {
	try {
		const response = await fetch(`https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(doi)}?fields=abstract,tldr`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
		if (!response.ok) { await discardResponseBody(response); return ""; }
		const value = await response.json();
		return String(value?.abstract || value?.tldr?.text || "").trim();
	} catch { return ""; }
}
async function crossrefAbstract(doi, timeoutMs = 12000) {
	try {
		const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { headers: { "user-agent": userAgent("(mailto:ibm-lab@example.org)"), Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
		if (!response.ok) { await discardResponseBody(response); return ""; }
		const value = await response.json();
		return String(value?.message?.abstract || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
	} catch { return ""; }
}
export async function abstractForDoi(doi, { timeoutMs = 12000 } = {}) {
	const value = String(doi || "").trim();
	if (!value) return null;
	const openAlex = await openAlexAbstract(value, timeoutMs);
	if (openAlex) return { text: openAlex, source: "openalex" };
	const pmc = await europePmcAbstract(value, timeoutMs);
	if (pmc) return { text: pmc, source: "europepmc" };
	const semantic = await semanticScholarAbstract(value, timeoutMs);
	if (semantic) return { text: semantic, source: "semanticscholar" };
	const crossref = await crossrefAbstract(value, timeoutMs);
	if (crossref) return { text: crossref, source: "crossref" };
	return null;
}
export async function enrichTaskAbstracts(core, projectId, request = {}) {
	const snapshot = await readSearchTaskStore(core, projectId);
	const snapshotTask = snapshot.tasks.find((row) => row.id === request.taskId) || snapshot.tasks[0];
	if (!snapshotTask) throw new Error("检索任务不存在");
	const wanted = Array.isArray(request.candidateIds) ? new Set(request.candidateIds) : null;
	const targets = (snapshotTask.candidates || []).filter((paper) => !paper.abstract && paper.doi && (!wanted || wanted.has(paper.id)));
	const patches = [];
	await mapLimit(targets, ABSTRACT_CONCURRENCY, async (paper) => {
		const found = await abstractForDoi(paper.doi, { timeoutMs: ABSTRACT_TIMEOUT_MS });
		if (found) patches.push({ id: paper.id, abstract: found.text, abstractStatus: "available", reasonBasis: "abstract", abstractSource: found.source });
		else patches.push({ id: paper.id, abstractStatus: "missing" });
	});
	const checked = targets.length;
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === snapshotTask.id);
		if (!task) throw new Error("检索任务不存在");
		let filled = 0;
		for (const patch of patches) {
			const candidate = (task.candidates || []).find((row) => row.id === patch.id);
			if (!candidate) continue;
			Object.assign(candidate, patch);
			if (patch.abstract) filled += 1;
		}
		task.updatedAt = now();
		return { taskId: task.id, checked, filled, missing: checked - filled, total: (task.candidates || []).length };
	});
}
async function europePmcAbstract(doi, timeoutMs = 12000) {
	try {
		const response = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:${encodeURIComponent(doi)}&format=json&resultType=core`, { signal: AbortSignal.timeout(timeoutMs) });
		if (!response.ok) { await discardResponseBody(response); return ""; }
		const value = await response.json();
		const abstract = value?.resultList?.result?.[0]?.abstractText;
		return typeof abstract === "string" ? abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
	} catch { return ""; }
}
function scopusEntry(entry) {
	const doi = safeText(entry["prism:doi"]).replace(/^https?:\/\/doi\.org\//i, "");
	const eid = safeText(entry.eid || entry["dc:identifier"]);
	const authors = Array.isArray(entry.author)
		? entry.author.map((author) => safeText(author["authname"] || author.preferredName || author.name)).filter(Boolean)
		: [safeText(entry["dc:creator"])].filter(Boolean);
	const title = safeText(entry["dc:title"]);
	const journal = safeText(entry["prism:publicationName"] || entry["prism:aggregationType"]);
	const year = Number(String(entry["prism:coverDate"] || "").slice(0, 4)) || undefined;
	const abstract = safeText(entry["dc:description"] || entry.abstract);
	return {
		id: eid || doi || `scopus-${randomUUID()}`,
		source: "scopus",
		type: safeText(entry.subtypeDescription || entry["prism:aggregationType"]) || undefined,
		eid: eid || undefined,
		doi: doi || undefined,
		title,
		authors,
		journal,
		year,
		volume: safeText(entry["prism:volume"]) || undefined,
		issue: safeText(entry["prism:issueIdentifier"]) || undefined,
		pages: safeText(entry["prism:pageRange"]) || undefined,
		abstract: abstract || undefined,
		citedBy: Number(entry["citedby-count"] || 0) || 0,
		sourceUrl: doi ? `https://doi.org/${doi}` : (safeText(entry.link?.find?.((item) => item["@rel"] === "self")?.["@href"]) || undefined),
		abstractStatus: abstract ? "available" : "missing"
	};
}

function validPaper(paper) {
	return Boolean(paper && (paper.title || paper.doi || paper.eid));
}

function mergeCandidate(existing, incoming, roundId, source) {
	const incomingSources = Array.isArray(source) ? source : [source || incoming.source || "scopus"];
	const sources = [...new Set([...(existing.sources || []), ...incomingSources].filter(Boolean))];
	return {
		...existing,
		...Object.fromEntries(Object.entries(incoming).filter(([, value]) => value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0))),
		id: existing.id || incoming.id,
		sources,
		firstRound: existing.firstRound || roundId,
		feedback: existing.feedback || "",
		selected: Boolean(existing.selected)
	};
}

function sameTitle(a, b) {
	const title = safeText(a?.title).toLowerCase();
	return Boolean(title) && title === safeText(b?.title).toLowerCase();
}

function normalizedIdentifier(value) {
	return safeText(value).toLowerCase();
}

function normalizedArxiv(value) {
	return safeText(value).replace(/v\d+$/i, "").toLowerCase();
}

/** 两个候选明确携带不同标识符时不得仅凭标题合并（网页结果尤其容易误撞）。 */
function identifierConflict(a, b) {
	if (a.doi && b.doi) return normalizedIdentifier(a.doi) !== normalizedIdentifier(b.doi);
	if (a.pmid && b.pmid) return normalizedIdentifier(a.pmid) !== normalizedIdentifier(b.pmid);
	if (a.arxivId && b.arxivId) return normalizedArxiv(a.arxivId) !== normalizedArxiv(b.arxivId);
	if (a.eid && b.eid) return normalizedIdentifier(a.eid) !== normalizedIdentifier(b.eid);
	if (a.wosUid && b.wosUid) return normalizedIdentifier(a.wosUid) !== normalizedIdentifier(b.wosUid);
	return false;
}

const LOCAL_STORE_ERROR_CODES = new Set(["EACCES", "EPERM", "ENOSPC", "EROFS", "EBUSY", "EMFILE", "ENFILE", "ENOTDIR", "EISDIR", "EEXIST", "ENOENT"]);

/** 本地存储/权限错误必须直接上报，不能被当成“来源不可用”触发网页兜底。 */
function isLocalStoreError(error) {
	return Boolean(error && typeof error.code === "string" && LOCAL_STORE_ERROR_CODES.has(error.code));
}

function samePaper(a, b) {
	if (identifierConflict(a, b)) return false;
	if (a.doi && b.doi) return true;
	if (a.pmid && b.pmid) return true;
	if (a.arxivId && b.arxivId) return true;
	if (a.eid && b.eid) return true;
	if (a.wosUid && b.wosUid) return true;
	return safeText(a.title).toLowerCase() === safeText(b.title).toLowerCase() && (a.year || 0) === (b.year || 0);
}

export async function runScopusSearch(core, projectId, request = {}) {
	const snapshot = await readSearchTaskStore(core, projectId);
	const snapshotTask = snapshot.tasks.find((row) => row.id === request.taskId) || snapshot.tasks[0];
	if (!snapshotTask) throw new Error("检索任务不存在");
	const apiKey = await resolveScopusKey(core, projectId);
	if (!apiKey) throw Object.assign(new Error("未配置 Scopus API Key"), { code: "missing-key" });
	const query = toScopusQuery(request.query || snapshotTask.requirement || snapshotTask.title);
	if (!query) throw new Error("检索式不能为空");
	const limit = Math.max(1, Math.min(100, Number(request.limit) || 25));
	const page = Math.max(1, Number(request.page) || 1);
	const roundId = `round-${Date.now().toString(36)}`;
	await markTaskProgress(core, projectId, snapshotTask.id, {
		state: "running",
		stage: { key: "querying:scopus", label: "正在检索 Scopus" },
		startedAt: snapshotTask.taskProgress?.startedAt
	});
	let value;
	try { value = await scopusRequest(SCOPUS_SEARCH, { apiKey, params: { query, count: limit, start: (page - 1) * limit } }); }
	catch (error) {
		await mutateSearchTaskStore(core, projectId, (store) => {
			const task = store.tasks.find((row) => row.id === snapshotTask.id);
			if (!task) return;
			const failed = { id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`, query, queries: [query], source: "scopus", page, limit, fetched: 0, createdAt: now(), status: "failed", error: error.message, candidateIds: [] };
			task.rounds = [...(task.rounds || []), failed];
			task.messages = [...(task.messages || []), { role: "assistant", text: `Scopus 本轮失败：${error.message}`, at: now() }];
			task.updatedAt = now();
			stampTaskProgress(task, {
				state: "failed",
				stage: { key: "failed", label: "Scopus 检索失败" },
				error: { code: error.code || "scopus-failed", message: error.message, retryable: true, at: task.updatedAt }
			}, task.updatedAt);
		});
		throw error;
	}
	const entries = value?.["search-results"]?.entry;
	const papers = (Array.isArray(entries) ? entries : entries ? [entries] : []).map(scopusEntry).filter(validPaper);
	if (request.screening) await enrichScreeningPage(papers);
	else await mapLimit(papers, 4, async paper => {
		if (paper.abstract) return;
		if (!paper.doi) { paper.abstractStatus = "missing"; return; }
		try {
			const detail = await scopusRequest(`https://api.elsevier.com/content/abstract/doi/${encodeURIComponent(paper.doi)}`, { apiKey, timeoutMs: ABSTRACT_TIMEOUT_MS });
			const abstract = findAbstract(detail);
			if (abstract) { paper.abstract = abstract; paper.abstractStatus = "available"; paper.reasonBasis = "abstract"; paper.abstractSource = "scopus"; }
		} catch { /* open libraries below */ }
		if (paper.abstract) return;
		const found = await openLibraryAbstract(paper.doi);
		if (found) {
			paper.abstract = found.text;
			paper.abstractStatus = "available";
			paper.reasonBasis = "abstract";
			paper.abstractSource = found.source;
		} else {
			paper.abstractStatus = "missing";
		}
	});
	const totalAvailable = Number(value?.["search-results"]?.["opensearch:totalResults"] || 0);
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === snapshotTask.id);
		if (!task) throw new Error("检索任务不存在");
		const round = {
			id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`,
			query, queries: [query], source: "scopus", page, limit,
			totalAvailable, fetched: papers.length, createdAt: now(), status: "succeeded", candidateIds: []
		};
		let added = 0;
		for (const paper of papers) {
			const existing = (task.candidates || []).find((row) => samePaper(row, paper));
			if (existing) {
				Object.assign(existing, mergeCandidate(existing, paper, roundId, "scopus"));
			} else {
				task.candidates = task.candidates || [];
				task.candidates.push({
					...paper, firstRound: roundId, sources: ["scopus"], feedback: "", selected: false,
					recommendation: "", matchReason: "", reasonBasis: paper.abstract ? "abstract" : "title"
				});
				added += 1;
			}
			round.candidateIds.push((existing || task.candidates[task.candidates.length - 1]).id);
		}
		round.newCount = added;
		round.totalAfter = task.candidates.length;
		task.rounds = [...(task.rounds || []), round];
		task.messages = [...(task.messages || []), {
			role: "assistant",
			text: `本轮从 Scopus 获取 ${papers.length} 篇，新增 ${added} 篇，去重后候选 ${task.candidates.length} 篇。`,
			at: now()
		}];
		task.updatedAt = now();
		task.status = "ready";
		stampTaskProgress(task, {
			state: "succeeded",
			stage: { key: "done", label: "Scopus 检索完成" },
			error: undefined
		}, task.updatedAt);
		return { task, round, hasMore: page * limit < totalAvailable, total: round.totalAvailable, fetched: papers.length, added };
	});
}

const WOS_SEARCH = "https://api.clarivate.com/apis/wos-starter/v1/documents";
export async function resolveWosKey(core, projectId) {
	if (process.env.WOS_API_KEY) return process.env.WOS_API_KEY.trim();
	if (process.env.WOS_STARTER_API_KEY) return process.env.WOS_STARTER_API_KEY.trim();
	const { keys } = await getDatabaseKeys(core, projectId);
	return keys.wos;
}
export async function saveWosKey(core, projectId, apiKey) {
	const value = String(apiKey || "").trim();
	await saveKeysConfig(core, (config) => ({ ...config, keys: { ...(config.keys || {}), wos: value }, wosApiKey: value, updatedAt: now() }));
}
export function toWosQuery(raw, timeRange = null) {
	const text = safeText(raw);
	let base;
	if (/^\s*\(*\s*(TS|TI|AB|AK|KP|AU|DO|PY|SO)\s*=/i.test(text)) {
		base = text;
	} else {
		const scopus = toScopusQuery(text);
		const inner = scopus.match(/^TITLE-ABS-KEY\((.*)\)$/i)?.[1] || scopus;
		base = `TS=(${inner})`;
	}
	if (timeRange && !/\b(?:PY\s*[=(]|PUBYEAR\b)/i.test(base)) {
		const fromYear = Number(timeRange.from);
		const toYear = Number(timeRange.to);
		const hasFrom = Number.isInteger(fromYear) && fromYear >= 1900 && fromYear <= 2100;
		const hasTo = Number.isInteger(toYear) && toYear >= 1900 && toYear <= 2100;
		if (hasFrom || hasTo) {
			const startY = hasFrom ? fromYear : 1900;
			const endY = hasTo ? toYear : (new Date().getFullYear() + 1);
			if (startY <= endY) return `(${base}) AND PY=(${startY}-${endY})`;
		}
	}
	return base;
}
function wosEntry(hit) {
	const doi = hit?.identifiers?.doi;
	const pages = hit?.source?.pages?.range;
	return {
		id: doi ? `doi:${String(doi).toLowerCase()}` : `wos:${hit?.uid || randomUUID()}`,
		wosUid: hit?.uid,
		doi: doi || undefined,
		title: hit?.title || "",
		authors: (hit?.names?.authors || []).map((row) => row.displayName).filter(Boolean),
		journal: hit?.source?.sourceTitle || "",
		year: Number(hit?.source?.publishYear) || undefined,
		volume: hit?.source?.volume || undefined,
		issue: hit?.source?.issue || undefined,
		pages: pages || undefined,
		citedBy: hit?.citations?.[0]?.count ?? undefined,
		type: hit?.types?.[0] || undefined,
		sourceUrl: hit?.links?.record || (doi ? `https://doi.org/${doi}` : undefined),
		abstractStatus: "missing"
	};
}
export async function wosTest(core, projectId) {
	const apiKey = await resolveWosKey(core, projectId);
	if (!apiKey) return { ok: false, message: "未配置 WoS Starter API Key" };
	const started = Date.now();
	try {
		const response = await fetch(`${WOS_SEARCH}?q=${encodeURIComponent("TS=(science)")}&limit=1`, { headers: { "X-ApiKey": apiKey, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
		if (!response.ok) {
			const message = response.status === 401 ? "WoS API Key 无效" : `WoS 请求失败（HTTP ${response.status}）`;
			await discardResponseBody(response);
			return { ok: false, message };
		}
		const value = await response.json();
		return { ok: true, message: `WoS 可用（命中 ${value?.metadata?.total ?? 0} 条）`, ms: Date.now() - started };
	} catch (error) { return { ok: false, message: error.message }; }
}
function wosError(status) {
	if (status === 401) return Object.assign(new Error("WoS API Key 无效或已过期"), { code: "invalid-key" });
	if (status === 403) return Object.assign(new Error("当前机构/Key 没有 WoS 接口权限"), { code: "forbidden" });
	if (status === 429) return Object.assign(new Error("WoS 请求额度已耗尽或被限流"), { code: "quota" });
	return Object.assign(new Error(`WoS 请求失败（HTTP ${status}）`), { code: "http" });
}
export async function runWosSearch(core, projectId, request = {}) {
	const snapshot = await readSearchTaskStore(core, projectId);
	const snapshotTask = snapshot.tasks.find((row) => row.id === request.taskId) || snapshot.tasks[0];
	if (!snapshotTask) throw new Error("检索任务不存在");
	const apiKey = await resolveWosKey(core, projectId);
	if (!apiKey) throw Object.assign(new Error("未配置 WoS Starter API Key"), { code: "missing-key" });
	const query = toWosQuery(request.query || snapshotTask.requirement || snapshotTask.title, request.timeRange);
	const limit = Math.max(1, Math.min(50, Number(request.limit) || 25));
	const page = Math.max(1, Number(request.page) || 1);
	const roundId = `round-${Date.now().toString(36)}`;
	await markTaskProgress(core, projectId, snapshotTask.id, {
		state: "running",
		stage: { key: "querying:wos", label: "正在检索 Web of Science" },
		startedAt: snapshotTask.taskProgress?.startedAt
	});
	const hits = [];
	let lastPage = page;
	let totalAvailable;
	const seenUids = new Set();
	try {
		while (true) {
			const value = await resilientJsonRequest(`${WOS_SEARCH}?q=${encodeURIComponent(query)}&limit=${limit}&page=${lastPage}`, {
				headers: { "X-ApiKey": apiKey, Accept: "application/json" },
				timeoutMs: 30000,
				cacheKey: `wos:${query}:${limit}:${lastPage}`,
				errorForStatus: wosError,
				isFatal: (error) => Boolean(error?.code && error.code !== "http"),
				networkMessage: "WoS 网络请求失败"
			});
			const batch = value?.hits;
			const total = Number(value?.metadata?.total);
			if (!Array.isArray(batch) || value?.metadata?.total == null || !Number.isSafeInteger(total) || total < 0) throw new Error("WoS 返回的分页信息无效");
			totalAvailable ??= total;
			const remaining = totalAvailable - (lastPage - 1) * limit;
			if (batch.length < Math.min(limit, remaining)) throw new Error(`WoS 第 ${lastPage} 页结果不完整`);
			for (const hit of batch) {
				if (hit.uid && seenUids.has(hit.uid)) throw new Error("WoS 返回重复记录，无法确认覆盖范围");
				if (hit.uid) seenUids.add(hit.uid);
				hits.push(hit);
			}
			if (request.page != null || lastPage * limit >= totalAvailable) break;
			lastPage++;
		}
	} catch (error) {
		await mutateSearchTaskStore(core, projectId, (store) => {
			const task = store.tasks.find((row) => row.id === snapshotTask.id);
			if (!task) return;
			const failed = { id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`, query, queries: [query], source: "wos", page, limit, fetched: 0, createdAt: now(), status: "failed", error: error.message, candidateIds: [] };
			task.rounds = [...(task.rounds || []), failed];
			task.updatedAt = now();
			stampTaskProgress(task, {
				state: "failed",
				stage: { key: "failed", label: "Web of Science 检索失败" },
				error: { code: error.code || "wos-failed", message: error.message, retryable: true, at: task.updatedAt }
			}, task.updatedAt);
		});
		throw error;
	}
	const papers = hits.map(wosEntry).filter(validPaper);
	if (!request.screening) await enrichPapersWithAbstracts(papers);
	else await enrichScreeningPage(papers);
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === snapshotTask.id);
		if (!task) throw new Error("检索任务不存在");
		const round = {
			id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`,
			query, queries: [query], source: "wos", page, limit,
			lastPage, retrieved: hits.length, totalAvailable, fetched: papers.length, createdAt: now(), status: "succeeded", candidateIds: []
		};
		let added = 0;
		for (const paper of papers) {
			const existing = (task.candidates || []).find((row) => samePaper(row, paper));
			if (existing) Object.assign(existing, mergeCandidate(existing, paper, roundId, "wos"));
			else {
				task.candidates = task.candidates || [];
				task.candidates.push({ ...paper, firstRound: roundId, sources: ["wos"], feedback: "", selected: false, recommendation: "", matchReason: "", reasonBasis: paper.abstract ? "abstract" : "title" });
				added += 1;
			}
			round.candidateIds.push((existing || task.candidates[task.candidates.length - 1]).id);
		}
		round.newCount = added;
		round.totalAfter = task.candidates.length;
		task.rounds = [...(task.rounds || []), round];
		task.messages = [...(task.messages || []), { role: "assistant", text: `本轮从 Web of Science 获取 ${papers.length} 篇，新增 ${added} 篇，去重后候选 ${task.candidates.length} 篇。`, at: now() }];
		task.updatedAt = now();
		task.status = "ready";
		stampTaskProgress(task, {
			state: "succeeded",
			stage: { key: "done", label: "Web of Science 检索完成" },
			error: undefined
		}, task.updatedAt);
		return { task, round, hasMore: lastPage * limit < totalAvailable, total: round.totalAvailable, fetched: papers.length, added };
	});
}
function openLibraryEntry(paper) {
	const abstract = safeText(paper.abstract) || undefined;
	const doi = safeText(paper.doi) || undefined;
	const sources = [...new Set((paper.sources || []).filter(Boolean).map(String))];
	const source = sources[0] || "open";
	const landingUrl = httpUrl(paper.landingUrl);
	return {
		id: safeText(paper.id) || (doi ? `doi:${doi.toLowerCase()}` : `open-${randomUUID()}`),
		source, sources: sources.length ? sources : ["open"],
		doi, pmid: safeText(paper.pmid) || undefined, arxivId: safeText(paper.arxivId) || undefined,
		title: safeText(paper.title) || "untitled",
		authors: Array.isArray(paper.authors) ? paper.authors.filter(Boolean) : [],
		year: Number.isInteger(paper.year) ? paper.year : undefined,
		publicationDate: safeText(paper.publicationDate) || undefined,
		journal: safeText(paper.journal) || undefined,
		volume: safeText(paper.volume) || undefined, issue: safeText(paper.issue) || undefined, pages: safeText(paper.pages) || undefined,
		abstract, citedBy: Number(paper.citations) || 0, type: safeText(paper.type) || undefined,
		isOa: paper.isOa, oaStatus: safeText(paper.oaStatus) || undefined,
		pdfUrl: httpUrl(paper.pdfUrl), sourceUrl: landingUrl || (doi ? `https://doi.org/${doi}` : undefined),
		abstractStatus: abstract ? "available" : "missing"
	};
}

function webEntry(source) {
	const url = httpUrl(source?.url);
	const title = safeText(source?.title) || url || "未命名网页结果";
	const snippet = safeText(source?.snippet) || undefined;
	// 只从链接识别 DOI：摘要片段里出现的 DOI 可能指向被引论文，不能作为本条身份。
	const doi = doiFromText(url);
	const snippetDoi = doiFromText(snippet);
	const arxivId = String(url ?? "").match(ARXIV_IN_TEXT_RE)?.[1];
	const publishedAt = safeText(source?.publishedAt) || undefined;
	const year = Number(String(publishedAt ?? "").slice(0, 4)) || undefined;
	return {
		id: doi ? `doi:${doi.toLowerCase()}` : (arxivId ? `arxiv:${arxivId}` : `web:${url || title}`),
		source: "web", sources: ["web"],
		doi: doi || undefined, arxivId: arxivId || undefined,
		snippetDoi: snippetDoi && snippetDoi !== doi ? snippetDoi : undefined,
		title, authors: [], year, publicationDate: publishedAt,
		snippet, snippetSource: snippet ? "web" : undefined,
		sourceUrl: url, webPublishedAt: publishedAt,
		abstractStatus: "missing"
	};
}

async function commitSearchRound(core, projectId, taskId, { roundId, source, query, queries, papers, page, limit, totalAvailable, extra = {}, messageText }) {
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === taskId);
		if (!task) throw new Error("检索任务不存在");
		task.candidates = task.candidates || [];
		const round = { id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`, query, queries, source, page, limit, totalAvailable, createdAt: now(), status: "succeeded", candidateIds: [], ...extra };
		let added = 0;
		for (const paper of papers) {
			const existing = task.candidates.find((row) => samePaper(row, paper) || (source === "web" && sameTitle(row, paper) && !identifierConflict(row, paper)));
			if (existing) Object.assign(existing, mergeCandidate(existing, paper, roundId, paper.sources?.length ? paper.sources : source));
			else {
				task.candidates.push({ ...paper, firstRound: roundId, sources: paper.sources?.length ? paper.sources : [source], feedback: "", selected: false, recommendation: "", matchReason: "", reasonBasis: paper.abstract ? "abstract" : "title" });
				added += 1;
			}
			round.candidateIds.push((existing || task.candidates[task.candidates.length - 1]).id);
		}
		round.newCount = added;
		round.totalAfter = task.candidates.length;
		task.rounds = [...(task.rounds || []), round];
		task.messages = [...(task.messages || []), { role: "assistant", text: messageText({ fetched: papers.length, added, total: task.candidates.length }), at: now() }];
		task.updatedAt = now();
		task.status = "ready";
		stampTaskProgress(task, {
			state: "succeeded",
			stage: { key: "done", label: `第 ${round.index} 轮完成` },
			error: undefined
		}, task.updatedAt);
		return { task, round, total: totalAvailable ?? task.candidates.length, fetched: papers.length, added };
	});
}

async function appendFailedRound(core, projectId, taskId, { roundId, source, query, page, limit, error }) {
	await mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === taskId);
		if (!task) return;
		const failed = { id: roundId, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`, query, queries: [query], source, page, limit, fetched: 0, createdAt: now(), status: "failed", error: error?.message || String(error), candidateIds: [] };
		task.rounds = [...(task.rounds || []), failed];
		task.updatedAt = now();
		stampTaskProgress(task, {
			state: "failed",
			stage: { key: "failed", label: "检索失败" },
			error: { code: error?.code || "search-failed", message: error?.message || String(error), retryable: true, at: task.updatedAt }
		}, task.updatedAt);
	});
}

/** 开放库降级：OpenAlex → Crossref → PubMed → arXiv 并行检索，结果并入同一任务。 */
export async function runOpenLibrarySearch(core, projectId, request = {}) {
	const snapshot = await readSearchTaskStore(core, projectId);
	const snapshotTask = snapshot.tasks.find((row) => row.id === request.taskId) || snapshot.tasks[0];
	if (!snapshotTask) throw new Error("检索任务不存在");
	const query = toOpenLibraryQuery(request.query || snapshotTask.requirement || snapshotTask.title).slice(0, 500);
	if (!query) throw new Error("检索式不能为空");
	const limit = Math.max(1, Math.min(100, Number(request.limit) || 25));
	const sources = request.sources?.length ? request.sources : DEFAULT_SOURCES;
	const roundId = `round-${Date.now().toString(36)}`;
	await markTaskProgress(core, projectId, snapshotTask.id, {
		state: "running",
		stage: { key: "querying:open", label: "正在检索开放库" },
		startedAt: snapshotTask.taskProgress?.startedAt
	});
	let results;
	try {
		results = await searchAcademicLiterature(query, {
			sources, limit, sort: request.sort || "relevance_score",
			oaOnly: request.oaOnly === true,
			fetchImpl: request.fetchImpl || globalThis.fetch
		});
	} catch (error) {
		await appendFailedRound(core, projectId, snapshotTask.id, { roundId, source: "open", query, limit, error });
		throw Object.assign(error, { code: error.code || "open-library-failed" });
	}
	const meta = results.meta ?? {};
	const selected = attemptedSources(meta, sources);
	const failures = Array.isArray(meta.failures) ? meta.failures : [];
	if (allAttemptedSourcesFailed(results, meta, sources)) {
		const detail = failures.map((row) => `${row.source}: ${row.message}`).join("；");
		const error = Object.assign(new Error(`开放库均不可用（${detail}）`), { code: "open-library-unavailable", failures });
		await appendFailedRound(core, projectId, snapshotTask.id, { roundId, source: "open", query, limit, error });
		throw error;
	}
	const entries = results.map(openLibraryEntry).filter(validPaper);
	const papers = request.screening ? entries.slice(0, limit) : entries;
	const providers = selected.filter((id) => !failures.some((row) => row.source === id));
	const extra = { providers, identifier: meta.identifier ?? undefined };
	if (failures.length) extra.failures = failures;
	return commitSearchRound(core, projectId, snapshotTask.id, {
		roundId, source: "open", query, queries: [query], papers, page: 1, limit, extra,
		messageText: ({ fetched, added, total }) => `本轮从开放库（${providers.join(" / ") || "OpenAlex / Crossref / PubMed / arXiv"}）获取 ${fetched} 篇，新增 ${added} 篇，去重后候选 ${total} 篇。`
	});
}

/** 网页搜索降级：仅在开放库连接全部失败后调用；结果为标题/链接/摘要片段，没有题录摘要。 */
export async function runWebSearchTask(core, projectId, request = {}) {
	const snapshot = await readSearchTaskStore(core, projectId);
	const snapshotTask = snapshot.tasks.find((row) => row.id === request.taskId) || snapshot.tasks[0];
	if (!snapshotTask) throw new Error("检索任务不存在");
	const query = toWebQuery(request.query || snapshotTask.requirement || snapshotTask.title).slice(0, 300);
	if (!query) throw new Error("检索式不能为空");
	const roundId = `round-${Date.now().toString(36)}`;
	const limit = Math.max(1, Math.min(20, Number(request.limit) || 10));
	await markTaskProgress(core, projectId, snapshotTask.id, {
		state: "running",
		stage: { key: "querying:web", label: "正在网页搜索" },
		startedAt: snapshotTask.taskProgress?.startedAt
	});
	if (typeof request.web?.search !== "function") {
		const error = Object.assign(new Error("当前部署未提供网页搜索服务"), { code: "web-unavailable" });
		await appendFailedRound(core, projectId, snapshotTask.id, { roundId, source: "web", query, limit, error });
		throw error;
	}
	let result;
	try {
		result = await request.web.search({ query, maxResults: limit });
	} catch (error) {
		const wrapped = Object.assign(new Error(`网页搜索失败：${error.message}`), { code: error.code || "web-search-failed" });
		await appendFailedRound(core, projectId, snapshotTask.id, { roundId, source: "web", query, limit, error: wrapped });
		throw wrapped;
	}
	const sources = Array.isArray(result?.sources) ? result.sources : [];
	const papers = sources.map(webEntry).filter(validPaper);
	return commitSearchRound(core, projectId, snapshotTask.id, {
		roundId, source: "web", query, queries: [query], papers, page: 1, limit, extra: { providers: ["web"] },
		messageText: ({ fetched, added, total }) => fetched
			? `网页搜索返回 ${fetched} 条线索，新增 ${added} 篇，去重后候选 ${total} 篇。网页结果只有标题、链接与摘要片段，请核对后再引用。`
			: `网页搜索未返回可用结果，当前候选 ${total} 篇。`
	});
}

/**
 * 检索任务统一降级链：WoS → Scopus → 开放库 → 网页搜索。
 * 未配置或无权访问的数据库直接跳过，并把每次失败原因写入 attempts 供界面/助手说明。
 */
export async function runSearchTaskWithFallback(core, projectId, request = {}) {
	const attempts = [];
	const base = { ...request };
	delete base.web;
	if (request.taskId) {
		await markTaskProgress(core, projectId, request.taskId, {
			state: "running",
			stage: { key: "checking-keys", label: "正在检查数据库配置" }
		});
	}
	const reason = () => attempts.map((row) => `${row.channel}: ${row.message}`).join("；");
	const hasKey = async (resolve, channel, missing) => {
		try {
			if (await resolve(core, projectId)) return true;
			attempts.push({ channel, code: "missing-key", message: missing });
		} catch (error) {
			attempts.push({ channel, code: "config-error", message: error.message });
		}
		return false;
	};
	if (await hasKey(resolveWosKey, "wos", "未配置 WoS API Key")) {
		await recordSearchChain(core, projectId, request.taskId, { attempts, active: "wos" });
		try {
			const result = await runWosSearch(core, projectId, base);
			await recordSearchChain(core, projectId, request.taskId, { attempts, result: { ...result, channel: "wos" } });
			return { ...result, database: "wos", channel: "wos", primary: "wos", attempts };
		} catch (error) {
			if (isLocalStoreError(error)) throw error;
			attempts.push({ channel: "wos", code: error.code || "error", message: error.message });
			await recordSearchChain(core, projectId, request.taskId, { attempts, active: "scopus" });
		}
	} else {
		await recordSearchChain(core, projectId, request.taskId, { attempts, active: "scopus" });
	}
	if (await hasKey(resolveScopusKey, "scopus", "未配置 Scopus API Key")) {
		await recordSearchChain(core, projectId, request.taskId, { attempts, active: "scopus" });
		try {
			const result = await runScopusSearch(core, projectId, base);
			await recordSearchChain(core, projectId, request.taskId, { attempts, result: { ...result, channel: "scopus" } });
			return { ...result, database: "scopus", channel: "scopus", primary: "wos-failed", fallbackReason: reason(), attempts };
		} catch (error) {
			if (isLocalStoreError(error)) throw error;
			attempts.push({ channel: "scopus", code: error.code || "error", message: error.message });
			await recordSearchChain(core, projectId, request.taskId, { attempts, active: "open" });
		}
	} else {
		await recordSearchChain(core, projectId, request.taskId, { attempts, active: "open" });
	}
	try {
		const result = await runOpenLibrarySearch(core, projectId, base);
		await recordSearchChain(core, projectId, request.taskId, { attempts, result: { ...result, channel: "open" } });
		return { ...result, database: "open", channel: "open", primary: "wos-failed", fallbackReason: reason(), attempts };
	}
	catch (error) {
		if (isLocalStoreError(error)) throw error;
		// 只有开放库来源不可用才进入网页兜底；任务不存在、空检索式、落盘失败等必须直接上报。
		if (!["open-library-unavailable", "open-library-failed"].includes(error.code)) throw error;
		attempts.push({ channel: "open", code: error.code, message: error.message });
		await recordSearchChain(core, projectId, request.taskId, { attempts, active: "web" });
	}
	try {
		const result = await runWebSearchTask(core, projectId, { ...base, web: request.web });
		await recordSearchChain(core, projectId, request.taskId, { attempts, result: { ...result, channel: "web" } });
		return { ...result, database: "web", channel: "web", primary: "wos-failed", fallbackReason: reason(), attempts };
	}
	catch (error) {
		if (isLocalStoreError(error)) throw error;
		attempts.push({ channel: "web", code: error.code || "error", message: error.message });
	}
	const unavailable = Object.assign(new Error(`所有检索通道均不可用（${reason()}）。请配置 WoS/Scopus Key，或检查网络后重试。`), { code: "search-unavailable", attempts });
	if (request.taskId) {
		await markTaskProgress(core, projectId, request.taskId, {
			state: "failed",
			stage: { key: "failed", label: "所有检索通道均不可用" },
			error: { code: unavailable.code, message: unavailable.message, retryable: true, at: now() },
			meta: { searchChain: buildSearchChain({ attempts }) }
		}).catch(() => {});
	}
	throw unavailable;
}

export function parseRis(text) {
	return tokenizeRisLenient(text).map((fields) => {
		const first = (key) => fields[key]?.[0] || "";
		if (!fields.TY && !first("TI")) return null;
		const doi = first("DO") || (first("UR").match(/10\.\d{4,9}\/\S+/)?.[0] || "");
		return {
			id: doi ? `doi:${doi.toLowerCase()}` : `ris-${randomUUID()}`,
			source: "ris", doi: doi || undefined, title: first("TI") || first("T1"),
			authors: [...(fields.AU || []), ...(fields.A1 || [])].filter(Boolean),
			journal: first("JO") || first("JF") || first("T2") || first("JA"),
			year: Number(String(first("PY") || first("Y1") || "").slice(0, 4)) || undefined,
			volume: first("VL") || undefined, issue: first("IS") || undefined, pages: first("SP") || undefined,
			abstract: first("AB") || first("N2") || undefined,
			sourceUrl: first("UR") || (doi ? `https://doi.org/${doi}` : undefined),
			abstractStatus: first("AB") ? "available" : "missing"
		};
	}).filter(Boolean);
}

export async function importRisTask(core, projectId, request = {}) {
	const parsed = parseRis(request.text);
	return mutateSearchTaskStore(core, projectId, (store) => {
		let task = request.taskId ? store.tasks.find((row) => row.id === request.taskId) : null;
		if (!task) {
			task = { id: newSearchId(core), title: safeText(request.title || request.fileName || "RIS 导入"), requirement: "", rounds: [], candidates: [], messages: [], createdAt: now(), updatedAt: now(), status: "ready" };
			store.tasks.unshift(task);
		}
		const round = { id: `round-${Date.now().toString(36)}`, index: (task.rounds?.length || 0) + 1, label: `第${(task.rounds?.length || 0) + 1}轮`, query: "RIS 导入", queries: [], source: "ris", createdAt: now(), status: "succeeded", fetched: parsed.length, candidateIds: [], totalAvailable: parsed.length };
		let added = 0, duplicate = 0;
		for (const record of parsed) {
			const existing = (task.candidates || []).find((row) => samePaper(row, record));
			if (existing) { duplicate += 1; round.candidateIds.push(existing.id); continue; }
			task.candidates = task.candidates || [];
			task.candidates.push({ ...record, firstRound: round.id, sources: ["ris"], feedback: "", selected: false, recommendation: "", matchReason: "", reasonBasis: record.abstract ? "abstract" : "title" });
			added += 1;
			round.candidateIds.push(task.candidates[task.candidates.length - 1].id);
		}
		round.newCount = added;
		task.rounds = [...(task.rounds || []), round];
		task.updatedAt = now();
		store.activeTaskId = task.id;
		return { task, imported: parsed.length, added, duplicate, failed: 0 };
	});
}

export function taskRis(task, candidateIds = []) {
	const wanted = new Set(candidateIds);
	const candidates = (task.candidates || []).filter((row) => wanted.size === 0 || wanted.has(row.id));
	const lines = [];
	for (const paper of candidates) {
		lines.push("TY  - JOUR");
		for (const author of paper.authors || []) lines.push(`AU  - ${author}`);
		if (paper.title) lines.push(`TI  - ${paper.title}`);
		if (paper.journal) lines.push(`JO  - ${paper.journal}`);
		if (paper.year) lines.push(`PY  - ${paper.year}`);
		if (paper.volume) lines.push(`VL  - ${paper.volume}`);
		if (paper.issue) lines.push(`IS  - ${paper.issue}`);
		if (paper.pages) lines.push(`SP  - ${paper.pages}`);
		if (paper.doi) lines.push(`DO  - ${paper.doi}`);
		if (paper.abstract) lines.push(`AB  - ${paper.abstract}`);
		if (paper.sourceUrl) lines.push(`UR  - ${paper.sourceUrl}`);
		lines.push("ER  -", "");
	}
	return lines.join("\n");
}

export async function publicSourcesTest() {
	const checks = [
		["openalex", "https://api.openalex.org/works?search=science&per-page=1"],
		["crossref", "https://api.crossref.org/works?query=science&rows=1"],
		["pubmed", "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=science&retmode=json&retmax=1"],
		["arxiv", "https://export.arxiv.org/api/query?search_query=all:science&max_results=1"]
	];
	const publicSources = await Promise.all(checks.map(async ([id, url]) => {
		const started = Date.now();
		try {
			const response = await fetch(url, { headers: { "user-agent": userAgent() }, signal: AbortSignal.timeout(8000) });
			const result = { id, ok: response.ok, status: response.status, ms: Date.now() - started, message: response.ok ? "可用" : `HTTP ${response.status}` };
			await discardResponseBody(response);
			return result;
		} catch (error) {
			return { id, ok: false, status: 0, ms: Date.now() - started, message: error.message };
		}
	}));
	return { scopus: null, publicSources };
}
export async function diagnoseSearch(core, projectId) {
	const workspace = (await core.ensureProjectWorkspace(projectId)).path;
	const store = await readSearchTaskStore(core, projectId);
	let legacy = [];
	try {
		if (typeof core.table === "function") {
			const table = core.table("searches");
			for (const id of table.keys()) {
				const row = table.get(id);
				if (row?.projectId === projectId) legacy.push(row);
			}
		}
	} catch (error) { legacy = []; }
	const tasks = (store.tasks || []).map((task) => ({
		id: task.id, title: task.title, legacySearchKey: task.legacySearchKey || "",
		candidates: (task.candidates || []).length, rounds: (task.rounds || []).length
	}));
	const legacyKeys = legacy.map((row) => row.sessionId ? `session:${row.sessionId}` : `run:${row.id}`);
	const taskKeys = new Set(tasks.map((row) => row.legacySearchKey).filter(Boolean));
	const unmatched = legacyKeys.filter((key) => !taskKeys.has(key));
	const checks = [
		{ name: "legacy-runs", ok: legacy.length > 0, detail: `${legacy.length} 条旧登记` },
		{ name: "visible-tasks", ok: tasks.length > 0, detail: `${tasks.length} 条可见任务` },
		{ name: "legacy-projected", ok: legacy.length === 0 || unmatched.length === 0, detail: unmatched.length ? `未投影：${unmatched.join(", ")}` : "旧登记均已投影" },
		{ name: "project-revision", ok: Boolean(core.projectUpdates?.revision?.(projectId)), detail: `revision=${core.projectUpdates?.revision?.(projectId) || "none"}` }
	];
	return { projectId, workspace, revision: core.projectUpdates?.revision?.(projectId) || 0, legacyCount: legacy.length, legacyKeys, taskCount: tasks.length, tasks, unmatchedLegacyKeys: unmatched, checks };
}
export async function listSearchTasks(core, projectId) {
	const store = await readSearchTaskStore(core, projectId);
	let diagnostics = null;
	try { diagnostics = await diagnoseSearch(core, projectId); } catch { diagnostics = null; }
	return { tasks: store.tasks, activeTaskId: store.activeTaskId || "", diagnostics };
}

export async function upsertSearchTask(core, projectId, task) {
	return mutateSearchTaskStore(core, projectId, (store) => {
		const index = store.tasks.findIndex((row) => row.id === task.id);
		const existing = index >= 0 ? store.tasks[index] : undefined;
		// 前端保存整条任务时不携带对话绑定/进度字段，避免覆盖服务端已绑定的会话与心跳。
		const clean = {
			...task,
			taskProgress: task.taskProgress ?? existing?.taskProgress,
			sessionId: task.sessionId ?? existing?.sessionId ?? null,
			id: task.id || newSearchId(core),
			createdAt: task.createdAt || now(),
			updatedAt: now()
		};
		if (index >= 0) store.tasks[index] = clean; else store.tasks.unshift(clean);
		store.activeTaskId = clean.id;
		return clean;
	});
}

export async function bindSearchTaskSession(core, projectId, { taskId, sessionId } = {}) {
	if (!sessionId) throw new Error("缺少对话标识");
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === taskId);
		if (!task) throw new Error("检索任务不存在");
		task.sessionId = sessionId;
		task.updatedAt = now();
		return { taskId, sessionId };
	});
}

export async function deleteSearchTask(core, projectId, taskId) {
	return mutateSearchTaskStore(core, projectId, (store) => {
		const removed = store.tasks.find(row => row.id === taskId);
		if (removed?.legacySearchKey) store.dismissedRegistrationKeys = [...new Set([...(store.dismissedRegistrationKeys || []), removed.legacySearchKey])];
		store.tasks = store.tasks.filter((row) => row.id !== taskId);
		if (store.activeTaskId === taskId) store.activeTaskId = store.tasks[0]?.id || "";
		return { deleted: taskId };
	});
}

export async function patchTaskCandidate(core, projectId, { taskId, candidateId, patch = {} } = {}) {
	return mutateSearchTaskStore(core, projectId, (store) => {
		const task = store.tasks.find((row) => row.id === taskId);
		if (!task) throw new Error("检索任务不存在");
		const candidate = (task.candidates || []).find((row) => row.id === candidateId);
		if (!candidate) throw new Error("候选文献不存在");
		Object.assign(candidate, patch, { updatedAt: now() });
		task.updatedAt = now();
		return { task, candidate };
	});
}
