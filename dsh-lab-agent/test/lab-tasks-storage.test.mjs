import assert from 'node:assert/strict';
import { mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { installLabTasksStorage, serializeLabTasks, writeJsonAtomic } from '../lib/core/lab-tasks-storage.js';

const permissionError = () => Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
const descriptor = { name: 'lab_tasks', version: 0, tables: ['project_sessions'], hasGlobal: false };
const snapshot = () => ({ tables: { project_sessions: {} }, global: null });

async function workspace(t) {
	const dir = await mkdtemp(join(tmpdir(), 'lab-tasks-storage-'));
	t.after(() => rm(dir, { recursive: true, force: true }));
	return dir;
}

test('retries rename on the same temp file instead of publishing a new one', async t => {
	const dir = await workspace(t), file = join(dir, 'lab_tasks.json'), attempts = [];
	await writeJsonAtomic(file, 'payload', {
		wait: async () => {},
		renameFile: async (from, to) => {
			attempts.push(from);
			if (attempts.length < 3) throw permissionError();
			return rename(from, to);
		}
	});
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
			remove: async () => { throw Object.assign(new Error('EBUSY: cleanup failed'), { code: 'EBUSY' }); }
		}),
		error => error === original
	);
});

test('serializes a single-layout unit exactly like the host json backend', () => {
	const tables = new Map([['project_sessions', new Map([['proj', { projectId: 'proj' }]])]]);
	assert.equal(
		serializeLabTasks('lab_tasks', 0, null, tables),
		'{\n  "unit": {\n    "name": "lab_tasks",\n    "version": 0\n  },\n  "global": null,\n  "tables": {\n    "project_sessions": {\n      "proj": {\n        "projectId": "proj"\n      }\n    }\n  }\n}\n'
	);
});

test('routes only lab_tasks through the retrying unit and restores the backend afterwards', async t => {
	const dir = await workspace(t);
	const delegated = [];
	const originalOpen = async unit => {
		delegated.push(unit.name);
		return { loadAll: async () => snapshot(), close: async () => {} };
	};
	const backend = { root: dir, kv: { open: originalOpen } };
	const ctx = { storage: { backend: { get: name => name === 'json' ? backend : undefined } } };
	const patch = installLabTasksStorage(ctx);
	assert.ok(patch);

	const unit = await backend.kv.open(descriptor);
	assert.deepEqual(await unit.loadAll(), snapshot());
	await unit.putRecord('project_sessions', 'proj', { projectId: 'proj', workspaceId: 'w', sessionIds: ['s'], createdAt: '2026-01-01T00:00:00.000Z' });
	const document = JSON.parse(await readFile(join(dir, 'lab_tasks.json'), 'utf8'));
	assert.deepEqual(document.unit, { name: 'lab_tasks', version: 0 });
	assert.deepEqual(document.tables.project_sessions.proj.sessionIds, ['s']);
	await unit.close();

	await backend.kv.open({ name: 'lab_other', version: 0, tables: [] });
	assert.deepEqual(delegated, ['lab_tasks', 'lab_other']);

	patch.restore();
	assert.equal(backend.kv.open, originalOpen);
});
