/**
 * 子智能体对话宿主运行时：把可续接的模块子会话打开到主工作区或右侧栏。
 * 子智能体对话由文献插件消费；母包只保留打开对话的桥。
 *
 * 运行时必须放在全局 Symbol 槽：母包与插件是两个独立 bundle，
 * 各自打包一份本模块，模块级变量不共享；宿主要写、插件要读。
 */
const HOST_KEY = Symbol.for('ibm.lab.subagent-host');

function state() {
	if (globalThis[HOST_KEY] === undefined) globalThis[HOST_KEY] = { runtime: null };
	return globalThis[HOST_KEY];
}

export function setSubagentRuntime(value) { state().runtime = value; }
export function subagentRuntime() { return state().runtime; }
export async function openSubagentChat(address, options = {}) {
	const runtime = state().runtime;
	if (!runtime) throw Error('子智能体对话尚未就绪');
	await runtime.open(address, options);
}