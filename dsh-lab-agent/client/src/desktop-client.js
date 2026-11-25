const key = Symbol.for("ibm.lab.desktop-client");
function host() { return globalThis[key]; }

export function installDesktopClient(call, sessionId = () => undefined) {
 const runtime = { call, sessionId, project: null };
 globalThis[key] = runtime;
 return () => { if (host() === runtime) delete globalThis[key]; };
}
export function setDesktopProject(id) { if (host()) host().project = id; }
export function currentDesktopSessionId(sessions) {
 const snapshot=sessions?.list.getSnapshot();
 return snapshot?.current??Object.values(snapshot?.byId??{}).find(row=>(row.retainedBy?.mainView??0)>0)?.id;
}
export async function nativeDesktopAvailable() { const runtime = host(); return runtime ? Boolean((await runtime.call("desktop_status")).available) : false; }
export async function nativeArtifact(action, input) {
 if (!await nativeDesktopAvailable()) return null;
 return await host().call("desktop_artifact", { request: { action, ...input } });
}
export async function nativeBrowser(action, input = {}) {
 if (!await nativeDesktopAvailable()) return null;
 const projectId = input.projectId ?? host()?.project;
 if (!projectId) throw new Error("请先选择一个课题，再打开科研浏览器");
 const sessionId = input.sessionId ?? host()?.sessionId();
 return await host().call("desktop_browser", { request: { action, projectId, ...(sessionId ? { sessionId } : {}), ...input } });
}
