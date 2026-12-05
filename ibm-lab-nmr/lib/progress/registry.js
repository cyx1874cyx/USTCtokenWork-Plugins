/**
 * 进程内进度操作账本（D5）。
 *
 * 只保存「正在运行/刚结束」的操作，不持久化；进程重启后客户端会重新拉取
 * 任务行，旧操作自然消失。任务行仍是状态事实来源。
 */

import { randomUUID } from "node:crypto";
import {
	advanceOperation,
	createOperation,
	isTerminalState,
	operationEntry,
	settleOperation,
	sortProgress,
	stagePlan
} from "./model.js";

const MAX_EVENTS_PER_PROJECT = 500;

function stateEvent(state) {
	if (state === "running") return "operation.started";
	if (state === "succeeded") return "operation.succeeded";
	if (state === "failed") return "operation.failed";
	if (state === "cancelled") return "operation.cancelled";
	return "operation.updated";
}

export class NmrProgressRegistry {
	constructor({ now = () => Date.now(), idFactory = () => randomUUID(), epoch = randomUUID() } = {}) {
		this.now = now;
		this.idFactory = idFactory;
		this.epoch = epoch;
		this.sequence = 0;
		this.operations = new Map();
		this.controllers = new Map();
		this.revisions = new Map();
		this.events = new Map();
		this.sessions = new Map();
	}

	sessionKey(projectId, sessionId) {
		return `${projectId}\0${sessionId}`;
	}

	associateSession(projectId, sessionId, taskId) {
		if (!projectId || !sessionId || !taskId) return;
		this.sessions.set(this.sessionKey(projectId, sessionId), String(taskId));
	}

	taskForSession(projectId, sessionId) {
		return this.sessions.get(this.sessionKey(projectId, sessionId));
	}

	_publish(projectId) {
		this.revisions.set(projectId, (this.revisions.get(projectId) ?? 0) + 1);
	}

	_event(projectId, type, operation, extra = {}) {
		const list = this.events.get(projectId) ?? [];
		const event = {
			type,
			projectId,
			operationId: operation.id,
			taskId: operation.taskId,
			kind: operation.kind,
			state: operation.state,
			stageKey: operation.stageKey,
			at: operation.updatedAt,
			sequence: ++this.sequence,
			...extra
		};
		list.push(event);
		if (list.length > MAX_EVENTS_PER_PROJECT) list.splice(0, list.length - MAX_EVENTS_PER_PROJECT);
		this.events.set(projectId, list);
		return event;
	}

	begin({ projectId, taskId, kind, title, stages, attempt, at = new Date(this.now()).toISOString() } = {}) {
		if (!projectId || !kind) throw new Error("进度操作缺少 projectId 或 kind");
		const operation = createOperation({
			id: this.idFactory(),
			projectId,
			taskId,
			kind,
			title,
			stages: stages ?? stagePlan(kind),
			attempt,
			startedAt: at
		});
		this.operations.set(operation.id, operation);
		this.controllers.set(operation.id, new AbortController());
		this._event(projectId, "operation.started", operation);
		this._publish(projectId);
		return operation;
	}

	advance(projectId, id, stageKey, { at = new Date(this.now()).toISOString() } = {}) {
		const operation = this.operations.get(id);
		if (!operation || operation.projectId !== projectId || operation.state !== "running") return operation;
		const next = advanceOperation(operation, stageKey, at);
		if (next === operation) return operation;
		this.operations.set(id, next);
		this._event(projectId, "operation.stage", next, { from: operation.stageKey });
		this._publish(projectId);
		return next;
	}

	_settle(projectId, id, state, { error, at = new Date(this.now()).toISOString() } = {}) {
		const operation = this.operations.get(id);
		if (!operation || operation.projectId !== projectId || isTerminalState(operation.state)) return operation;
		const next = settleOperation(operation, state, { error, at });
		this.operations.set(id, next);
		const controller = this.controllers.get(id);
		if (state === "cancelled") controller?.abort(error instanceof Error ? error : new Error(String(error || "操作已取消")));
		this._event(projectId, stateEvent(state), next);
		this._publish(projectId);
		return next;
	}

	succeed(projectId, id, options) {
		return this._settle(projectId, id, "succeeded", options);
	}

	fail(projectId, id, error, options = {}) {
		return this._settle(projectId, id, "failed", { ...options, error });
	}

	cancel(projectId, id, reason = "操作已取消") {
		return this._settle(projectId, id, "cancelled", { error: reason });
	}

	/** 取消某个任务/模拟任务下所有活动操作；返回被取消的操作 id。 */
	cancelTask(projectId, { taskId, kinds, reason = "任务已取消" } = {}) {
		const wanted = kinds ? new Set(kinds) : undefined;
		const cancelled = [];
		for (const operation of this.operations.values()) {
			if (operation.projectId !== projectId || operation.taskId !== taskId) continue;
			if (wanted && !wanted.has(operation.kind)) continue;
			if (operation.state !== "running" && operation.state !== "queued") continue;
			this.cancel(projectId, operation.id, reason);
			cancelled.push(operation.id);
		}
		return cancelled;
	}

	signalFor(projectId, id) {
		const operation = this.operations.get(id);
		if (!operation || operation.projectId !== projectId) return undefined;
		return this.controllers.get(id)?.signal;
	}

	get(projectId, id) {
		const operation = this.operations.get(id);
		return operation?.projectId === projectId ? operation : undefined;
	}

	list(projectId, { now = this.now(), includeHidden = false } = {}) {
		this._prune(now);
		const entries = [];
		for (const operation of this.operations.values()) {
			if (operation.projectId !== projectId) continue;
			const entry = operationEntry(operation, now);
			if (includeHidden || entry.visible) entries.push(entry);
		}
		return sortProgress(entries);
	}

	/** 给任务投影找到匹配的最新操作；activeOnly 用于任务行运行时的阶段覆盖。 */
	activeFor(projectId, taskId, kinds, { activeOnly = false } = {}) {
		const wanted = kinds ? new Set(kinds) : undefined;
		let found;
		for (const operation of this.operations.values()) {
			if (operation.projectId !== projectId || operation.taskId !== taskId) continue;
			if (wanted && !wanted.has(operation.kind)) continue;
			if (activeOnly && !["running", "queued"].includes(operation.state)) continue;
			if (!found || operation.updatedAt > found.updatedAt) found = operation;
		}
		return found;
	}

	_prune(now) {
		for (const [id, operation] of this.operations) {
			const entry = operationEntry(operation, now);
			if (!entry.visible) {
				this.operations.delete(id);
				this.controllers.delete(id);
			}
		}
	}

	revision(projectId) {
		return `${this.epoch}:${this.revisions.get(projectId) ?? 0}`;
	}

	eventsAfter(projectId, afterSequence = 0) {
		const list = this.events.get(projectId) ?? [];
		return {
			events: list.filter((event) => event.sequence > Number(afterSequence || 0)),
			latestSequence: this.sequence
		};
	}

	clear(projectId) {
		for (const [id, operation] of this.operations) {
			if (operation.projectId === projectId) {
				this.operations.delete(id);
				this.controllers.get(id)?.abort(new Error("进度账本已清理"));
				this.controllers.delete(id);
			}
		}
		this.events.delete(projectId);
		this.revisions.delete(projectId);
		for (const [key, taskId] of this.sessions) if (key.startsWith(`${projectId}\0`)) this.sessions.delete(key);
	}
}

export default NmrProgressRegistry;
