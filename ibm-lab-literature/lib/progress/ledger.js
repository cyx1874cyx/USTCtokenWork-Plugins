/**
 * 项目级进度事件账本。
 *
 * 任务行本身是事实来源；账本只做两件事：
 *   1. 对比前后快照，生成 task.* 事件；
 *   2. 维护 revision 与长轮询 waiter。
 *
 * 账本不持久化业务状态；进程重启后 revision epoch 改变，客户端会重新拉取任务。
 */

import { randomUUID } from "node:crypto";
import { taskProgressEvent } from "./model.js";

const MAX_EVENTS_PER_PROJECT = 500;

function stateEventType(state) {
	if (state === "queued") return "task.queued";
	if (state === "running") return "task.started";
	if (state === "waiting") return "task.waiting";
	if (state === "succeeded") return "task.succeeded";
	if (state === "failed") return "task.failed";
	if (state === "cancelled") return "task.cancelled";
	return "task.updated";
}

function signature(task) {
	return JSON.stringify([
		task.state,
		task.stage?.key ?? "",
		task.progress?.percent ?? null,
		task.progress?.completed ?? null,
		task.error?.message ?? "",
		task.waiting?.reason ?? ""
	]);
}

export class ProgressLedger {
	constructor({ now = () => Date.now() } = {}) {
		this.epoch = randomUUID();
		this.now = now;
		this.sequence = 0;
		this.revisions = new Map();
		this.events = new Map();
		this.waiters = new Map();
		this.snapshots = new Map();
	}

	revision(projectId) {
		return `${this.epoch}:${this.revisions.get(projectId) ?? 0}`;
	}

	_publish(projectId) {
		this.revisions.set(projectId, (this.revisions.get(projectId) ?? 0) + 1);
		for (const finish of [...(this.waiters.get(projectId) ?? [])]) finish(true);
	}

	_append(projectId, type, task, extra = {}) {
		const list = this.events.get(projectId) ?? [];
		const event = {
			...taskProgressEvent(type, task, extra),
			sequence: ++this.sequence,
			projectId
		};
		list.push(event);
		if (list.length > MAX_EVENTS_PER_PROJECT) list.splice(0, list.length - MAX_EVENTS_PER_PROJECT);
		this.events.set(projectId, list);
		return event;
	}

	/** 对比快照并记录事件；只在 state/stage/progress/error/waiting/liveness 变化时写事件。 */
	record(projectId, tasks = [], { now = this.now() } = {}) {
		if (!projectId) return this.revision("");
		const previous = this.snapshots.get(projectId) ?? new Map();
		const next = new Map();
		const events = [];
		const at = new Date(now).toISOString();

		for (const task of tasks) {
			if (!task?.id) continue;
			next.set(task.id, task);
			const before = previous.get(task.id);
			if (!before) {
				events.push(this._append(projectId, stateEventType(task.state), task, { at }));
				continue;
			}
			if (before.state !== task.state) {
				events.push(this._append(projectId, stateEventType(task.state), task, { from: before.state, at }));
			}
			if ((before.stage?.key ?? "") !== (task.stage?.key ?? "") || (before.stage?.label ?? "") !== (task.stage?.label ?? "")) {
				events.push(this._append(projectId, "task.stage_changed", task, { from: before.stage, at }));
			}
			const oldPercent = before.progress?.percent;
			const newPercent = task.progress?.percent;
			const oldCompleted = before.progress?.completed;
			const newCompleted = task.progress?.completed;
			const progressChanged = (oldPercent !== newPercent && (oldPercent === undefined || newPercent === undefined || Math.abs(newPercent - oldPercent) >= 5))
				|| (oldCompleted !== newCompleted && Number(newCompleted) !== Number(oldCompleted));
			if (progressChanged) {
				events.push(this._append(projectId, "task.progress", task, { at, progress: task.progress }));
			}
			if (before.liveness?.state !== task.liveness?.state) {
				events.push(this._append(projectId, "task.liveness_changed", task, { from: before.liveness?.state, at }));
			}
			if (signature(before) === signature(task) && before.liveness?.state === task.liveness?.state) {
				// 心跳/updatedAt 变化不产生事件，避免每 2 秒刷一条日志。
			}
		}
		this.snapshots.set(projectId, next);
		if (events.length) this._publish(projectId);
		return { revision: this.revision(projectId), events };
	}

	eventsAfter(projectId, afterSequence = 0) {
		const list = this.events.get(projectId) ?? [];
		return {
			events: list.filter((row) => row.sequence > Number(afterSequence || 0)),
			latestSequence: this.sequence
		};
	}

	watch(projectId, revision, waitMs = 10_000) {
		const current = this.revision(projectId);
		if (revision !== current) return Promise.resolve({ revision: current, changed: true });
		return new Promise((resolve) => {
			let timer;
			const finish = (changed) => {
				clearTimeout(timer);
				const set = this.waiters.get(projectId);
				set?.delete(finish);
				if (!set?.size) this.waiters.delete(projectId);
				resolve({ revision: this.revision(projectId), changed });
			};
			if (!this.waiters.has(projectId)) this.waiters.set(projectId, new Set());
			this.waiters.get(projectId).add(finish);
			timer = setTimeout(() => finish(false), Math.max(1, Math.min(10_000, Number(waitMs) || 10_000)));
			timer.unref?.();
		});
	}

	clear(projectId) {
		for (const finish of [...(this.waiters.get(projectId) ?? [])]) finish(false);
		this.waiters.delete(projectId);
		this.snapshots.delete(projectId);
		this.events.delete(projectId);
		this.revisions.delete(projectId);
	}
}
