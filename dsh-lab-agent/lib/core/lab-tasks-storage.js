/**
 * lab_tasks 的 JSON 持久化：复用宿主 json 后端的单元格式，但把原子替换
 * 收归本插件。宿主的 writeAtomic 在 rename 失败后清理临时文件就放弃，而
 * Windows 上杀毒/索引器常短暂占用刚写出的 .tmp——这里改为在同一个 .tmp
 * 上重试 rename，且清理失败不覆盖原始错误。
 */
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { retryTransientWindows } from './retry-transient.js';

const LAB_TASKS = 'lab_tasks';
const PATCH = Symbol.for('ibm.lab.lab-tasks-storage');

/** 单文件单元格式与宿主的 dsh-storage-json 保持一致：unit 头 + global + tables。 */
export function serializeLabTasks(name, version, global, tables) {
	const document = {
		unit: { name, version },
		global,
		tables: Object.fromEntries([...tables].map(([table, records]) => [table, Object.fromEntries(records)]))
	};
	return `${JSON.stringify(document, null, 2)}\n`;
}

export async function writeJsonAtomic(path, text, { platform, wait, renameFile = rename, remove = rm, syncDirectory = fsyncDirectory } = {}) {
	await mkdir(dirname(path), { recursive: true });
	const temporary = join(dirname(path), `.${randomUUID()}.tmp`);
	try {
		const handle = await open(temporary, 'wx', 0o600);
		try { await handle.writeFile(text, 'utf8'); await handle.sync(); } finally { await handle.close(); }
	} catch (error) {
		await remove(temporary, { force: true }).catch(() => {});
		throw error;
	}
	try {
		await retryTransientWindows(() => renameFile(temporary, path), { platform, wait });
		await syncDirectory(dirname(path));
	} catch (error) {
		await remove(temporary, { force: true }).catch(() => {});
		throw error;
	}
}

/** POSIX 上同步父目录，让已报告成功的替换在掉电后仍然存在；Windows 不支持目录 fsync。 */
export async function fsyncDirectory(path) {
	if (process.platform === 'win32') return;
	const handle = await open(path, 'r');
	try { await handle.sync(); } finally { await handle.close(); }
}

export class RetryingSingleUnit {
	constructor(descriptor, path, snapshot, release, write = writeJsonAtomic) {
		this.descriptor = descriptor;
		this.path = path;
		this.closed = false;
		this.disposal = null;
		this.inFlight = new Set();
		this.release = release;
		this.write = write;
		this.global = snapshot?.global ?? null;
		this.tables = new Map(descriptor.tables.map(table => [table, new Map(Object.entries(snapshot?.tables?.[table] ?? {}))]));
	}
	assertOpen() {
		if (this.closed) throw Object.assign(new Error(`unit '${this.descriptor.name}' is closed`), { code: 'closed' });
	}
	async loadAll() {
		this.assertOpen();
		const tables = {};
		for (const [table, records] of this.tables) tables[table] = Object.fromEntries(records);
		return { tables, global: this.global };
	}
	async putRecord(table, key, value) {
		this.assertOpen();
		const records = this.records(table), hadKey = records.has(key), previous = records.get(key);
		records.set(key, value);
		try { await this.publish(); }
		catch (error) {
			if (hadKey) records.set(key, previous); else records.delete(key);
			throw error;
		}
	}
	deleteRecord(table, key) { return this.deleteRecords(table, [key]); }
	async deleteRecords(table, keys) {
		this.assertOpen();
		const records = this.records(table), removed = new Map();
		for (const key of new Set(keys)) {
			if (!records.has(key)) continue;
			removed.set(key, records.get(key));
			records.delete(key);
		}
		if (removed.size === 0) return;
		try { await this.publish(); }
		catch (error) {
			for (const [key, value] of removed) records.set(key, value);
			throw error;
		}
	}
	async setGlobal(value) {
		this.assertOpen();
		if (this.descriptor.hasGlobal !== true) throw new Error(`unit '${this.descriptor.name}' does not declare a global slot`);
		const previous = this.global;
		this.global = value;
		try { await this.publish(); }
		catch (error) { this.global = previous; throw error; }
	}
	/** 所有关闭调用共用同一个 Promise，避免后一次关闭在在途写入完成前释放独占登记。 */
	close() {
		this.disposal ??= (async () => {
			this.closed = true;
			await Promise.allSettled(this.inFlight);
			await this.release();
		})();
		return this.disposal;
	}
	publish() {
		const write = this.write(this.path, serializeLabTasks(this.descriptor.name, this.descriptor.version, this.global, this.tables));
		this.inFlight.add(write);
		write.catch(() => {}).finally(() => this.inFlight.delete(write));
		return write;
	}
	records(table) {
		const records = this.tables.get(table);
		if (!records) throw new Error(`unit '${this.descriptor.name}' does not declare table '${table}'`);
		return records;
	}
}

async function openRetryingUnit(descriptor, root, openBase) {
	if (descriptor.layout !== undefined && descriptor.layout !== 'single') throw new Error(`unit '${descriptor.name}': unsupported layout '${descriptor.layout}'`);
	const base = await openBase();
	const baseClose = base.close.bind(base);
	let released = false, unit;
	const release = async () => {
		if (released) return;
		released = true;
		await baseClose();
	};
	// 读取快照前就接管关闭：宿主可能在任一 await 之间关闭原句柄。此时尚未建好
	// 替代句柄，直接释放并让本次打开失败，绝不返回仍可写入的句柄。
	base.close = () => unit ? unit.close() : release();
	try {
		const snapshot = await base.loadAll();
		if (released) throw Object.assign(new Error(`unit '${descriptor.name}' is closed`), { code: 'closed' });
		unit = new RetryingSingleUnit(descriptor, join(root, `${descriptor.name}.json`), snapshot, release);
		return unit;
	} catch (error) {
		await release().catch(() => {});
		throw error;
	}
}

function jsonBackend(ctx) {
	try {
		const backend = ctx.storage?.backend?.get('json');
		return backend && typeof backend.root === 'string' && backend.kv && typeof backend.kv.open === 'function' ? backend : null;
	} catch { return null; }
}

/**
 * 把 lab_tasks 的写入劫持到本插件的原子替换：其他域仍走宿主 json 后端。
 * @returns 还原句柄；宿主没有可用的 json 后端时返回 null。
 */
export function installLabTasksStorage(ctx) {
	const backend = jsonBackend(ctx);
	if (!backend) return null;
	if (backend[PATCH]) return backend[PATCH];
	const originalOpen = backend.kv.open;
	const wrapped = function open(descriptor) {
		if (descriptor?.name !== LAB_TASKS) return originalOpen.call(backend.kv, descriptor);
		return openRetryingUnit(descriptor, backend.root, () => originalOpen.call(backend.kv, descriptor));
	};
	backend.kv.open = wrapped;
	const handle = {
		restore() {
			if (backend.kv.open === wrapped) backend.kv.open = originalOpen;
			delete backend[PATCH];
		}
	};
	backend[PATCH] = handle;
	return handle;
}
