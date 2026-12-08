export const calls = {
	styles: [],
	workbench: [],
	projectPanels: []
};

export function injectStyle(id, css) {
	calls.styles.push({ id, css });
	return () => {};
}

export function registerWorkbenchModule(module) {
	calls.workbench.push(module);
	return () => {};
}

export function registerProjectPanel(panel) {
	calls.projectPanels.push(panel);
	return () => {};
}

export function h() {
	return null;
}

export function fileToBase64() {
	return Promise.resolve("");
}

export function downloadVerifiedBinary() {
	return Promise.resolve();
}

export function revealSavedPathViaDesktop() {
	return Promise.resolve({ ok: true });
}

export function openOfficeArtifact() {
	return Promise.resolve();
}

export function openExternalUrl() {
	return Promise.resolve();
}

export function ReadingContextMenu() {
	return null;
}
