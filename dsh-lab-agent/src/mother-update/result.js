import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Each update writes its own result file; readers pick the newest task. */
export function resultsDirOf(stateDir) {
	return join(stateDir, "results");
}

export function taskTimeOf(result) {
	const started = Date.parse(result?.startedAt ?? "");
	if (Number.isFinite(started)) return started;
	const finished = Date.parse(result?.finishedAt ?? "");
	return Number.isFinite(finished) ? finished : 0;
}

export async function writeTaskResult(stateDir, nonce, value) {
	if (!isSafeNonce(nonce)) throw new Error("无效任务标识");
	const dir = resultsDirOf(stateDir);
	await mkdir(dir, { recursive: true });
	const path = join(dir, nonce + ".json");
	const temporary = path + ".tmp-" + randomUUID();
	await writeFile(temporary, JSON.stringify(value, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
	await rename(temporary, path);
	return path;
}

export async function readTaskResult(stateDir, nonce) {
	if (!isSafeNonce(nonce)) return null;
	return readJson(join(resultsDirOf(stateDir), nonce + ".json"));
}

/** Newest by task start, not by write time, so a late crash record never wins. */
export async function readLatestResult(stateDir, legacyPath) {
	let best = null;
	try {
		const dir = resultsDirOf(stateDir);
		for (const entry of await readdir(dir, { withFileTypes: true })) {
			if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
			const value = await readJson(join(dir, entry.name));
			if (value && isNewer(value, best)) best = value;
		}
	} catch { /* No per-task results yet. */ }
	const legacy = await readJson(legacyPath);
	if (legacy && isNewer(legacy, best)) best = legacy;
	return best;
}

function isNewer(candidate, current) {
	if (!current) return true;
	const candidateTime = taskTimeOf(candidate);
	const currentTime = taskTimeOf(current);
	if (candidateTime !== currentTime) return candidateTime > currentTime;
	return Date.parse(candidate?.finishedAt ?? "") > Date.parse(current?.finishedAt ?? "");
}

function isSafeNonce(nonce) {
	return typeof nonce === "string" && /^[A-Za-z0-9._-]+$/.test(nonce) && nonce !== "." && nonce !== "..";
}

async function readJson(path) {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return null;
	}
}
