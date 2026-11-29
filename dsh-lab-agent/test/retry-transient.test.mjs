import assert from 'node:assert/strict';
import test from 'node:test';
import { isTransientWindowsError, retryTransientWindows } from '../lib/core/retry-transient.js';

const permissionError = () => Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });

test('retries transient Windows rename failures until the write succeeds', async () => {
	let calls = 0;
	const waits = [];
	const result = await retryTransientWindows(async () => {
		if (++calls < 3) throw permissionError();
		return 'saved';
	}, { platform: 'win32', initialDelayMs: 1, maxDelayMs: 4, wait: async delay => { waits.push(delay); } });
	assert.equal(result, 'saved');
	assert.equal(calls, 3);
	assert.equal(waits.length, 2);
});

test('gives up after the retry budget and rethrows the permission error', async () => {
	let calls = 0;
	await assert.rejects(
		retryTransientWindows(async () => { calls += 1; throw permissionError(); }, { platform: 'win32', retries: 2, wait: async () => {} }),
		/EPERM/
	);
	assert.equal(calls, 3);
});

test('does not retry non-transient errors or other platforms', async () => {
	let calls = 0;
	await assert.rejects(
		retryTransientWindows(async () => { calls += 1; throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); }, { platform: 'win32', wait: async () => {} }),
		/no space/
	);
	assert.equal(calls, 1);
	await assert.rejects(
		retryTransientWindows(async () => { calls += 1; throw permissionError(); }, { platform: 'linux' }),
		/EPERM/
	);
	assert.equal(calls, 2);
});

test('recognises only the Windows transient rename codes', () => {
	for (const code of ['EACCES', 'EBUSY', 'EPERM']) assert.equal(isTransientWindowsError({ code }), true);
	for (const code of ['ENOENT', 'ENOSPC', undefined]) assert.equal(isTransientWindowsError({ code }), false);
});
