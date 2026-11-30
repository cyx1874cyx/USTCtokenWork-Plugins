import assert from 'node:assert/strict';
import { mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installLabTasksStorage, RetryingSingleUnit, serializeLabTasks, writeJsonAtomic } from '../lib/core/lab-tasks-storage.js';

const permissionError = () => Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
const descriptor = { name: 'lab_tasks', version: 0, tables: ['project_sessions'], hasGlobal: false };
const snapshot = () => ({ tables: { project_sessions: {} }, global: null });
const row = { projectId: 'proj', workspaceId: 'w', sessionIds: ['s'], createdAt: '2026-01-01T00:00:00.000Z' };

async function workspace(t) {
	const dir = await mkdtemp(join(tmpdir(), 'lab-tasks-storage-'));
	t.after(() => rm(dir, { recursive: true, force: true }));
	return dir;
}

/** 模拟宿主 json 后端：同名单元独占，句柄关闭后释放登记。 */
function fakeBackend(root, { duringLoad } = {}) {
	const delegated = [], bases = new Map(), closes = [];
	const originalOpen = async unit => {
		if (bases.has(unit.name)) throw new Error(`unit '${unit.name}' is already open; a unit has exactly one live handle`);
		delegated.push(unit.name);
		let closed = false;
		const base = {
			loadAll: async () => { await duringLoad?.(unit.name, base); return snapshot(); },
			close: async () => { if (closed) return; closed = true; bases.delete(unit.name); closes.push(unit.name); }
		};
		bases.set(unit.name, base);
		return base;
	};
	const backend = { root, kv: { open: originalOpen } };
	const ctx = { storage: { backend: { get: name => name === 'json' ? backend : undefined } } };
	return { backend, ctx, originalOpen, delegated, bases, closes };
}

test('retries rename on the same temp file instead of publishing a new one', async t => {
	const dir = await workspace(t), file = join(dir, 'lab_tasks.json'), attempts = [];
	await writeJsonAtomic(file, 'payload', {
		platform: 'win32',
		wait: async () => {},
		renameFile: async (from, to) => {
			attempts.push(from);
			if (attempts.length < 3) throw permissionError();
			return rename(from, to);
		},
		syncDirectory: async () => {}
	});
	assert.equal(attempts.length, 3);
	assert.equal(new Set(attempts).size, 1, 'every rename retry must reuse the same temp path');
	assert.match(attempts[0], /[\\/]\.[0-9a-f-]+\.tmp$/);
	assert.equal(await readFile(file, 'utf8'), 'payload');
});

test('a failing temp cleanup never masks the original rename error', async t => {
	const dir = await workspace(t), original = permissionError();
	await assert.rejects(
		writeJsonAtomic(join(dir, 'lab_tasks.json'), 'payload', {
			wait: async () => {},
			renameFile: async () => { throw original; },
			remove: async () => { throw Object.assign(new Error('EBUSY: cleanup failed'), { code: 'EBUSY' }); },
			syncDirectory: async () => {}
		}),
		error => error === original
	);
});

test('syncs the parent directory after a successful replacement', async t => {
	const dir = await workspace(t), synced = [];
	await writeJsonAtomic(join(dir, 'lab_tasks.json'), 'payload', { wait: async () => {}, syncDirectory: async path => { synced.push(path); } });
	assert.deepEqual(synced, [dir]);
});

test('serializes a single-layout unit exactly like the host json backend', () => {
	const tables = new Map([['project_sessions', new Map([['proj', { projectId: 'proj' }]])]]);
	assert.equal(
		serializeLabTasks('lab_tasks', 0, null, tables),
		'{\n  "unit": {\n    "name": "lab_tasks",\n    "version": 0\n  },\n  "global": null,\n  "tables": {\n    "project_sessions": {\n      "proj": {\n        "projectId": "proj"\n      }\n    }\n  }\n}\n'
	);
});

test('routes only lab_tasks and keeps the host unit registered while the handle is live', async t => {
	const dir = await workspace(t);
	const { backend, ctx, originalOpen, delegated, bases, closes } = fakeBackend(dir);
	const patch = installLabTasksStorage(ctx);
	assert.ok(patch);

	const unit = await backend.kv.open(descriptor);
	assert.equal(bases.size, 1, 'the host unit must stay open so the backend keeps its exclusive registration');
	await assert.rejects(backend.kv.open(descriptor), /already open/);
	assert.deepEqual(await unit.loadAll(), snapshot());
	await unit.putRecord('project_sessions', 'proj', row);
	const document = JSON.parse(await readFile(join(dir, 'lab_tasks.json'), 'utf8'));
	assert.deepEqual(document.unit, { name: 'lab_tasks', version: 0 });
	assert.deepEqual(document.tables.project_sessions.proj.sessionIds, ['s']);

	await unit.close();
	assert.equal(bases.size, 0, 'closing the handle releases the host registration');
	assert.deepEqual(closes, ['lab_tasks']);
	await backend.kv.open(descriptor);
	assert.equal(bases.size, 1);

	await backend.kv.open({ name: 'lab_other', version: 0, tables: [] });
	assert.deepEqual(delegated, ['lab_tasks', 'lab_tasks', 'lab_other']);

	patch.restore();
	assert.equal(backend.kv.open, originalOpen);
});

test('concurrent closes share one promise and release only after in-flight writes finish', async () => {
	let finishWrite;
	const gate = new Promise(resolve => { finishWrite = resolve; });
	let writes = 0, releases = 0;
	const unit = new RetryingSingleUnit(descriptor, 'unused', snapshot(), async () => { releases += 1; }, async () => { writes += 1; await gate; });
	const put = unit.putRecord('project_sessions', 'proj', row);
	const first = unit.close(), second = unit.close();
	assert.equal(first, second, 'close calls must share one promise');
	assert.equal(releases, 0, 'release must wait for the in-flight write');
	finishWrite();
	await Promise.all([put, first, second]);
	assert.equal(writes, 1);
	assert.equal(releases, 1);
});

test('fails the open when the host closes the unit while its snapshot is loading', async t => {
	const dir = await workspace(t);
	let interleaved = false;
	const fake = fakeBackend(dir, {
		duringLoad: async (name, base) => {
			if (name !== 'lab_tasks' || interleaved) return;
			interleaved = true;
			await base.close();
		}
	});
	const patch = installLabTasksStorage(fake.ctx);
	t.after(() => patch.restore());

	await assert.rejects(fake.backend.kv.open(descriptor), /closed/);
	assert.equal(fake.bases.size, 0, 'the host unit must be released instead of leaking a writable handle');

	const reopened = await fake.backend.kv.open(descriptor);
	await reopened.putRecord('project_sessions', 'proj', row);
	await reopened.close();
});

test('stops accepting writes once the host backend closes the unit', async t => {
	const dir = await workspace(t);
	const { backend, ctx, bases } = fakeBackend(dir);
	const patch = installLabTasksStorage(ctx);
	t.after(() => patch.restore());

	const unit = await backend.kv.open(descriptor);
	await bases.get('lab_tasks').close();
	await assert.rejects(unit.putRecord('project_sessions', 'proj', row), /closed/);
	await unit.close();
	assert.equal(bases.size, 0);
});
