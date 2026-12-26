/**
 * iBM Lab 文献综述 — 持久化存储（M00）。
 *
 * 沿用现有存储体系：每课题一个 JSON 文件 <workspace>/review-store.json，
 * 与 search-tasks.json 同样的 per-project 串行锁 + 原子写。所有业务状态与
 * 事件在同一事务内落盘（先状态后事件），崩溃恢复以持久化状态为准。
 * 不迁移数据库；revision 乐观校验由领域服务在 mutate 内执行。
 */

import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { atomicWrite } from "../tasks/shared.js";
import { createReviewEvent } from "./contracts.js";

const STORE_VERSION = 1;
const storeLocks = new Map();
const storeCache = new Map();

const COLLECTIONS = Object.freeze([
	"reviews", "sections", "workPackages", "workerRuns", "steps",
	"searchLinks", "paperLinks", "sectionPaperLinks", "papers",
	"evidence", "gaps", "revisions", "exports", "directionReports", "proposals"
]);

function emptyStore() {
	const store = { version: STORE_VERSION, eventSeq: 0, events: [], updatedAt: null };
	for (const name of COLLECTIONS) store[name] = {};
	return store;
}

function normalizeStore(store) {
	if (!store || typeof store !== "object") store = emptyStore();
	if (!Number.isFinite(store.eventSeq)) store.eventSeq = 0;
	if (!Array.isArray(store.events)) store.events = [];
	for (const name of COLLECTIONS) if (!store[name] || typeof store[name] !== "object") store[name] = {};
	return store;
}

function withStoreLock(projectId, fn) {
	const prev = storeLocks.get(projectId) ?? Promise.resolve();
	const run = prev.then(fn);
	const tail = run.then(() => undefined, () => undefined);
	storeLocks.set(projectId, tail);
	void tail.then(() => { if (storeLocks.get(projectId) === tail) storeLocks.delete(projectId); });
	return run;
}

export class ReviewStore {
	constructor(core) {
		this.core = core;
	}

	async storePath(projectId) {
		const workspace = await this.core.ensureProjectWorkspace(projectId);
		return join(workspace.path, "review-store.json");
	}

	async readRaw(projectId) {
		const path = await this.storePath(projectId);
		let fileStat = null;
		try { fileStat = await stat(path); } catch { /* file does not exist yet */ }
		if (fileStat) {
			const cached = storeCache.get(path);
			if (cached && cached.mtimeMs === fileStat.mtimeMs && cached.size === fileStat.size) {
				return cached.data;
			}
		} else {
			storeCache.delete(path);
			return emptyStore();
		}
		let store;
		try { store = JSON.parse(await readFile(path, "utf8")); } catch { store = emptyStore(); }
		store = normalizeStore(store);
		storeCache.set(path, { mtimeMs: fileStat.mtimeMs, size: fileStat.size, data: store });
		return store;
	}

	/** 只读快照（仍走锁，避免读到半写状态；命中内存缓存时毫秒级返回）。 */
	async snapshot(projectId) {
		return withStoreLock(projectId, () => this.readRaw(projectId));
	}

	/**
	 * 事务变更：锁 → 命中/读取 → fn(store) → 紧凑 JSON 原子写 → 刷新缓存。
	 * 若 fn 抛出异常则失效缓存，确保内存态不残留半修改数据。
	 */
	async mutate(projectId, fn) {
		return withStoreLock(projectId, async () => {
			const path = await this.storePath(projectId);
			const store = await this.readRaw(projectId);
			let result;
			try {
				result = await fn(store);
			} catch (error) {
				storeCache.delete(path);
				throw error;
			}
			store.updatedAt = new Date().toISOString();
			const payload = Buffer.from(JSON.stringify(store), "utf8");
			await atomicWrite(path, payload);
			try {
				const st = await stat(path);
				storeCache.set(path, { mtimeMs: st.mtimeMs, size: st.size, data: store });
			} catch {
				storeCache.delete(path);
			}
			this.core.projectUpdates?.publish?.(projectId);
			return result;
		});
	}

	/** 在事务内追加事件（业务状态已先行修改）。返回事件对象。 */
	appendEvent(store, reviewId, type, detail = {}) {
		store.eventSeq += 1;
		const event = createReviewEvent(reviewId, store.eventSeq, type, detail);
		store.events.push(event);
		return event;
	}

	/** 增量事件补拉：断线重连后按 afterSequence 取回。 */
	async eventsAfter(projectId, reviewId, afterSequence = 0) {
		const store = await this.snapshot(projectId);
		const events = store.events.filter(row => row.reviewId === reviewId && row.sequence > afterSequence);
		return { events, latestSequence: store.eventSeq };
	}
}

/** revision 乐观校验：不匹配抛 REVISION_CONFLICT，由领域服务在 mutate 内调用。
 *  错误信息指明校验对象自身：各接口校验的是该对象（论文/报告/申请书…）的 revision，
 *  不是综述任务或其他对象的 revision。 */
export function expectRevision(row, expectedRevision, label = "记录") {
	if (expectedRevision !== undefined && expectedRevision !== null && row.revision !== expectedRevision) {
		const error = new Error(`「${label}」已被修改（当前 revision ${row.revision}，提交 ${expectedRevision}）。请重新读取该${label}自身的 revision 后重试；注意本接口校验的是${label}的 revision，不是综述任务或其他对象的 revision。`);
		error.code = "REVISION_CONFLICT";
		error.currentRevision = row.revision;
		error.objectLabel = label;
		error.objectId = row.id ?? null;
		throw error;
	}
}

export function bumpRevision(row) {
	row.revision = (row.revision ?? 0) + 1;
	row.updatedAt = new Date().toISOString();
	return row;
}

export { COLLECTIONS as REVIEW_COLLECTIONS };
