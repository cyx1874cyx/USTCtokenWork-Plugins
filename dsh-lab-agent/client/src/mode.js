// 普通模式 / 科研模式的共享状态：宿主按钮与工作台按钮都写同一份 localStorage，
// 再靠 window 事件同步给已经挂载的另一侧。
export const MODE_STORAGE_KEY = 'ibm.lab:mode';
const MODE_EVENT = 'ibm-lab:mode';
// 母包与各子插件各自打包一份本模块，模块级变量不共享；会话值必须放全局槽，
// 否则存储不可用时晚挂载的插件读不到母包已切换的模式。
const STATE_KEY = Symbol.for('ibm.lab:mode-state');

function state() {
 if (globalThis[STATE_KEY] === undefined) globalThis[STATE_KEY] = { sessionMode: undefined };
 return globalThis[STATE_KEY];
}

export function currentMode() {
 const sessionMode = state().sessionMode;
 if (sessionMode) return sessionMode;
 try { return localStorage.getItem(MODE_STORAGE_KEY) === 'normal' ? 'normal' : 'research'; } catch { return 'research'; }
}

export function setMode(mode) {
 const value = mode === 'normal' ? 'normal' : 'research';
 state().sessionMode = value;
 try { localStorage.setItem(MODE_STORAGE_KEY, value); } catch { /* Storage is optional; the switch still works for this run. */ }
 if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: { mode: value } }));
}

export function enterNormalMode() { setMode('normal'); }

export function enterResearchMode() { setMode('research'); }

export function subscribeMode(listener) {
 if (typeof window === 'undefined') return () => {};
 const handler = event => listener(event.detail?.mode === 'normal' ? 'normal' : 'research');
 window.addEventListener(MODE_EVENT, handler);
 return () => window.removeEventListener(MODE_EVENT, handler);
}
