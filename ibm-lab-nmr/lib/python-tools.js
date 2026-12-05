/**
 * 本地 Python 解析（不深引母包 src/python-env.js）。
 *
 * 解析顺序与母包一致：受管 venv → 桌面捆绑 Python（隔离边界）→ 宿主 Office
 * Python → 平台 Python。桌面形态下 bundled Python 存在时不允许静默回退到
 * 任意系统 Python。
 */

import { existsSync } from "node:fs";

export function bundledPythonFromEnv(env = process.env) {
	return env.IBM_LAB_AGENT_BUNDLED_PYTHON || undefined;
}

export function officePythonFromEnv(env = process.env) {
	return env.DSH_OFFICE_PYTHON || undefined;
}

export function pythonCandidates({ venvPython, bundledPython, officePython, platform = process.platform, allowSystemFallback } = {}) {
	const candidates = [];
	if (venvPython && existsSync(venvPython)) candidates.push({ command: [venvPython], source: "venv" });
	if (bundledPython) {
		if (existsSync(bundledPython)) candidates.push({ command: [bundledPython], source: "bundled" });
		if (allowSystemFallback !== true) return candidates;
	}
	if (officePython && existsSync(officePython)) candidates.push({ command: [officePython], source: "office" });
	if (platform === "win32") {
		candidates.push({ command: ["py", "-3.12"], source: "py" });
		candidates.push({ command: ["py", "-3"], source: "py" });
		candidates.push({ command: ["python"], source: "python" });
	} else {
		candidates.push({ command: ["python3"], source: "python3" });
	}
	return candidates;
}
