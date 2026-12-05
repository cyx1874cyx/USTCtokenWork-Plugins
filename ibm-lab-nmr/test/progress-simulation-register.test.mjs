import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { registerSimulationMnova } from "../lib/nmr-simulation.js";

let root;
before(async () => { root = await mkdtemp(join(tmpdir(), "nmr-register-")); });
after(async () => { await rm(root, { recursive: true, force: true }); });

function fakeService(row) {
	const state = { row: row ? { ...row } : undefined, puts: 0 };
	return {
		state,
		serial: async (_id, fn) => fn(),
		get: (_id, _projectId) => {
			if (!state.row) throw new Error("任务不存在");
			return state.row;
		},
		filePath: async (_projectId, path) => path,
		table: {
			put: async (_id, next) => { state.puts += 1; state.row = next; }
		}
	};
}

test("注册模拟产物前校验 jobId 与取消信号", async () => {
	const file = join(root, "synthetic.mnova");
	await writeFile(file, "mnova-bytes");
	const running = { id: "task-1", projectId: "proj-1", kind: "nmr", simulationJob: { id: "job-1", status: "running" } };
	const result = { id: "sim-1" };

	const aborted = new AbortController();
	aborted.abort(new Error("用户已停止模拟谱"));
	const cancelled = fakeService(running);
	await assert.rejects(
		registerSimulationMnova(cancelled, "proj-1", "task-1", result, file, { jobId: "job-1", signal: aborted.signal }),
		/停止模拟谱/
	);
	assert.equal(cancelled.state.puts, 0);

	const stale = fakeService(running);
	await assert.rejects(
		registerSimulationMnova(stale, "proj-1", "task-1", result, file, { jobId: "job-old" }),
		/已取消或过期/
	);
	assert.equal(stale.state.puts, 0);

	const ok = fakeService(running);
	const artifact = await registerSimulationMnova(ok, "proj-1", "task-1", result, file, { jobId: "job-1" });
	assert.equal(ok.state.puts, 1);
	assert.equal(artifact.fileName, "synthetic.mnova");
	assert.equal(ok.state.row.simulationId, "sim-1");
});
