import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionBinder } from '../lib/core/session-bindings.js';

function harness(initial) {
	const rows = new Map(initial === undefined ? [] : [['p1', initial]]);
	const writes = [];
	const table = {
		get: key => rows.get(key),
		put: async (key, value) => { writes.push(structuredClone(value)); rows.set(key, value); }
	};
	let tail = Promise.resolve();
	const serial = work => {
		const next = tail.catch(() => {}).then(work);
		tail = next;
		return next;
	};
	const bind = createSessionBinder(serial, () => table);
	return { bind, rows, writes };
}

const row = (workspaceId, sessionIds = ['A']) => ({ projectId: 'p1', workspaceId, sessionIds, createdAt: '2026-01-01T00:00:00.000Z' });
const setWorkspace = workspaceId => existing => ({ ...structuredClone(existing), workspaceId });
const add = sessionId => existing => {
	const next = structuredClone(existing);
	if (!next.sessionIds.includes(sessionId)) next.sessionIds = [...next.sessionIds, sessionId];
	return next;
};

test('serializes read, compare and write so the last binding wins', async () => {
	const { bind, rows, writes } = harness(row('A'));
	const bindingB = bind('p1', setWorkspace('B'));
	const bindingA = bind('p1', setWorkspace('A'));
	await Promise.all([bindingB, bindingA]);
	assert.equal(rows.get('p1').workspaceId, 'A');
	assert.deepEqual(writes.map(value => value.workspaceId), ['B', 'A']);
});

test('concurrent bindings accumulate instead of overwriting each other', async () => {
	const { bind, rows } = harness(row('w'));
	await Promise.all([bind('p1', add('B')), bind('p1', add('C')), bind('p1', add('D'))]);
	assert.deepEqual(rows.get('p1').sessionIds, ['A', 'B', 'C', 'D']);
});

test('an unchanged binding is skipped inside the serial queue', async () => {
	const { bind, rows, writes } = harness(row('A'));
	const result = await bind('p1', add('A'));
	assert.equal(writes.length, 0);
	assert.equal(result, rows.get('p1'));
});
