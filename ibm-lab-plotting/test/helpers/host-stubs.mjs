import { registerHooks } from "node:module";

const STUBS = new Map([
	["@deepseek-ai/cordis", new URL("./stubs/cordis.mjs", import.meta.url).href],
	["@deepseek-ai/dsh-llm", new URL("./stubs/dsh-llm.mjs", import.meta.url).href],
	["@deepseek-ai/dsh-mcp-client", new URL("./stubs/dsh-mcp-client.mjs", import.meta.url).href],
	["@deepseek-ai/dsh-storage-domain", new URL("./stubs/dsh-storage-domain.mjs", import.meta.url).href],
	["@deepseek-ai/dsh-tools", new URL("./stubs/dsh-tools.mjs", import.meta.url).href],
	["react", new URL("./stubs/react.mjs", import.meta.url).href],
	["react-dom", new URL("./stubs/react-dom.mjs", import.meta.url).href],
	["dsh-lab-agent/client-sdk", new URL("./stubs/client-sdk.mjs", import.meta.url).href]
]);

// 客户端 SDK 会拉入母包完整的 UI 套件和宿主 primitives，单元测试只验证
// 本插件注册契约，因此始终使用最小替身；真实导出由构建/check:client 覆盖。
const FORCED_STUBS = new Set(["dsh-lab-agent/client-sdk"]);

let installed = false;

/**
 * 本地没有安装 DSH 宿主包时，为单元测试提供最小模块替身。
 * CI 中若真实包存在，resolve 会优先使用真实包；替身只覆盖宿主包缺失的场景。
 */
export function installHostStubs() {
	if (installed) return;
	installed = true;
	registerHooks({
		resolve(specifier, context, nextResolve) {
			const stub = STUBS.get(specifier);
			if (!stub) return nextResolve(specifier, context);
			if (FORCED_STUBS.has(specifier)) return { url: stub, format: "module", shortCircuit: true };
			try {
				return nextResolve(specifier, context);
			} catch (error) {
				if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
				return { url: stub, format: "module", shortCircuit: true };
			}
		}
	});
}
