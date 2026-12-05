#!/usr/bin/env node
/**
 * @ibm-lab/nmr 包结构与边界自检（D1）。
 *
 * 只依赖 Node 内置模块，不 import 母包 / DSH 宿主，因此可以在没有运行时的
 * 环境里执行：`npm run check:structure`。
 *
 * 检查目标：
 *   1. package.json 基线（私有、ESM、版本、engines、scripts、files）
 *   2. exports 指向的文件真实存在，且不越出包目录
 *   3. dsh.bundle.patch / dsh.client 声明合法
 *   4. cordis.patch.yml 用包名装配，不静态登记其他子插件
 *   5. lib/index.js 有默认导出；contracts 常量与 manifest 一致
 *   6. D2 工具清单包含此前缺失的 lab_nmr_simulation_* 与 mnova_*
 *   7. client 产物存在且符合 __ModuleLoader__ 契约
 *   8. test/ 至少一个 *.test.mjs；拆包方案文档存在
 *   9. lib/ 与 client/src/ 不深引用母包内部实现（只允许公开 exports）
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const PACKAGE_ROOT = resolve(here, "..");

export const REQUIRED_EXPORT_KEYS = Object.freeze([
	".",
	"./store",
	"./tasks",
	"./nmr",
	"./mnova-detect",
	"./mnova-status",
	"./characterization-compat",
	"./analysis-compat",
	"./tools",
	"./progress",
	"./journal",
	"./contracts",
	"./cordis.patch.yml",
	"./client",
	"./package.json"
]);

export const REQUIRED_SCRIPTS = Object.freeze([
	"test",
	"check:structure",
	"build:client",
	"check:client",
	"vendor:mnova"
]);

/** D2 必须注册的工具（含当前母包提示词引用但从未注册的两个）。 */
export const REQUIRED_PLANNED_TOOLS = Object.freeze([
	"lab_characterization_submit",
	"lab_characterization_preflight",
	"lab_characterization_update",
	"lab_characterization_complete",
	"lab_characterization_recomplete",
	"lab_nmr_simulation_structure",
	"lab_nmr_simulation_run",
	"mnova_status",
	"mnova_probe_runtime",
	"mnova_process_1d",
	"mnova_prepare_structure_1d",
	"mnova_apply_assignments_1d"
]);

const DOC_PATH = join("docs", "D1-拆包方案.md");
const DOC_PATHS = Object.freeze([
	DOC_PATH,
	join("docs", "D2-迁移与验证.md"),
	join("docs", "D3-前端迁移与注册.md"),
	join("docs", "D4-Mnova检测与降级.md"),
	join("docs", "D5-进度与取消重试.md"),
	join("docs", "D6-期刊格式导出与助手追问.md"),
	join("docs", "D7-新手指引与助手联动.md")
]);

/** D3 必需的前端源码（打包前由 esbuild 合并为单文件 bundle）。 */
export const REQUIRED_CLIENT_FILES = Object.freeze([
	"entry.js",
	"components-nmr.js",
	"nmr-files.js",
	"nmr-input-zone.js",
	"nmr-delete-dialog.js",
	"nmr-simulation-settings.js",
	"nmr.css.js",
	"mnova-state.js",
	"use-mnova-status.js",
	"progress/state.js",
	"progress/use-nmr-progress.js",
	"progress/nmr-progress.js",
	"progress/nmr-progress.css.js",
	"journal/state.js",
	"journal/nmr-journal-dialog.js",
	"onboarding/state.js",
	"onboarding/nmr-onboarding.js"
]);

function readJson(file) {
	return JSON.parse(readFileSync(file, "utf8"));
}

function walkJs(dir, out = []) {
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === "node_modules") continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walkJs(full, out);
		else if (/\.(m?js|cjs)$/.test(entry.name)) out.push(full);
	}
	return out;
}

function importSpecifiers(source) {
	const specs = [];
	for (const match of source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) specs.push(match[1]);
	return specs;
}

function insidePackage(root, target) {
	const normalized = resolve(root, target);
	return normalized === root || normalized.startsWith(root + sep);
}

/**
 * @param {string} root 包根目录
 * @returns {{ok:boolean, failures:string[], warnings:string[], manifest:object|null}}
 */
export function inspectPackage(root = PACKAGE_ROOT) {
	const failures = [];
	const warnings = [];
	const fail = (message) => failures.push(message);
	const warn = (message) => warnings.push(message);

	const manifestPath = join(root, "package.json");
	if (!existsSync(manifestPath)) {
		return { ok: false, failures: ["缺少 package.json"], warnings, manifest: null };
	}
	const manifest = readJson(manifestPath);

	// 1. manifest 基线
	if (manifest.name !== "@ibm-lab/nmr") fail(`包名必须是 @ibm-lab/nmr（当前 ${manifest.name}）`);
	if (manifest.version !== "0.1.0") fail(`版本必须是 0.1.0（当前 ${manifest.version}）`);
	if (manifest.private !== true) fail("package.json 必须 private:true");
	if (manifest.type !== "module") fail('package.json 必须 type:"module"');
	if (manifest.license !== "MIT") fail('license 必须是 "MIT"');
	if (!/^>=?20/.test(String(manifest.engines?.node ?? ""))) fail("engines.node 必须 >=20");
	for (const script of REQUIRED_SCRIPTS) {
		if (typeof manifest.scripts?.[script] !== "string") fail(`package.json 缺少 scripts.${script}`);
	}
	if (!Array.isArray(manifest.files) || !manifest.files.includes("lib")) fail("files 必须包含 lib");
	if (!manifest.files?.includes("src")) fail("files 必须包含 src（lib 运行时依赖 src/）");
	if (!manifest.files?.includes("vendor/mnova-mcp")) fail("files 必须包含 vendor/mnova-mcp（发布前物化）");
	if (!manifest.files?.includes("vendor/mnova-mcp.lock.json")) fail("files 必须包含 vendor/mnova-mcp.lock.json");

	// 2. exports 指向真实文件
	const exportsMap = manifest.exports ?? {};
	for (const key of REQUIRED_EXPORT_KEYS) {
		const target = exportsMap[key];
		if (typeof target !== "string") {
			fail(`exports 缺少 ${key}`);
			continue;
		}
		if (!target.startsWith("./")) fail(`exports["${key}"] 必须以 ./ 开头`);
		if (!insidePackage(root, target)) fail(`exports["${key}"] 越出包目录`);
		if (!existsSync(join(root, target))) fail(`exports["${key}"] 指向的文件不存在：${target}`);
	}

	// 3. dsh 声明
	const patches = manifest.dsh?.bundle?.patch ?? [];
	if (!patches.includes("./cordis.patch.yml")) fail('dsh.bundle.patch 必须包含 "./cordis.patch.yml"');
	if (manifest.dsh?.client?.platform !== "web") fail('dsh.client.platform 必须是 "web"');
	if (!Array.isArray(manifest.dsh?.client?.inject) || manifest.dsh.client.inject.some((x) => typeof x !== "string")) {
		fail("dsh.client.inject 必须是字符串数组");
	}

	// 4. cordis.patch.yml
	const patchPath = join(root, "cordis.patch.yml");
	if (!existsSync(patchPath)) {
		fail("缺少 cordis.patch.yml");
	} else {
		const patch = readFileSync(patchPath, "utf8");
		if (!/^-\s*insert:/m.test(patch)) fail("cordis.patch.yml 缺少 `- insert:` 行");
		if (!patch.includes("'@ibm-lab/nmr'")) fail("cordis.patch.yml 未用包名装配 '@ibm-lab/nmr'");
		if (!patch.includes("'@ibm-lab/nmr/tools'")) fail("cordis.patch.yml 未装配 '@ibm-lab/nmr/tools'");
		for (const other of ["@ibm-lab/literature", "@ibm-lab/reagents", "@ibm-lab/plotting"]) {
			if (patch.includes(other)) fail(`cordis.patch.yml 不应登记其他子插件：${other}`);
		}
	}

	// 5. 入口与 contracts
	const entryPath = join(root, "lib", "index.js");
	if (!existsSync(entryPath)) {
		fail("缺少 lib/index.js");
	} else {
		const entry = readFileSync(entryPath, "utf8");
		if (!/export\s+default/.test(entry)) fail("lib/index.js 未导出默认入口");
		if (!/export\s+(?:async\s+)?function\s+apply/.test(entry)) fail("lib/index.js 未导出 apply");
	}

	const contractsPath = join(root, "lib", "contracts.js");
	if (!existsSync(contractsPath)) {
		fail("缺少 lib/contracts.js");
	} else {
		const contracts = readFileSync(contractsPath, "utf8");
		if (!contracts.includes('SERVICE_NAME = "labNmrTasks"')) fail("contracts.SERVICE_NAME 必须是 labNmrTasks");
		if (!contracts.includes('OVERRIDE_PANEL_ID = "characterization"')) fail("contracts.OVERRIDE_PANEL_ID 必须是 characterization");
		if (!contracts.includes('LEGACY_EXPORTS_CLEANUP_TARGET = "0.10.0-preview.6"')) {
			fail("旧导出清理目标必须是 0.10.0-preview.6");
		}
		if (!contracts.includes(`PLUGIN_VERSION = "${manifest.version}"`)) fail("contracts.PLUGIN_VERSION 与 package.json 不一致");
		if (!contracts.includes(`PACKAGE_NAME = "${manifest.name}"`)) fail("contracts.PACKAGE_NAME 与 package.json 不一致");
	}

	// 6. 工具清单
	const toolsPath = join(root, "lib", "tools.js");
	if (!existsSync(toolsPath)) {
		fail("缺少 lib/tools.js");
	} else {
		const tools = readFileSync(toolsPath, "utf8");
		if (!/inject\s*=\s*\[[^\]]*["']tools["']/.test(tools)) fail("lib/tools.js 的 inject 必须包含 tools");
		for (const tool of REQUIRED_PLANNED_TOOLS) {
			if (!tools.includes(`"${tool}"`)) fail(`lib/tools.js 的 D2 工具清单缺少 ${tool}`);
		}
	}

	// 6b. D2 服务与载荷脚本
	const serviceChecks = [
		["lib/store.js", 'name: "lab_nmr"', "存储域必须使用 lab_nmr"],
		["lib/store.js", "nmr_datasets", "存储域必须包含旧 nmr_datasets 表"],
		["lib/tasks.js", '"labNmrTasks"', "任务服务名必须是 labNmrTasks"],
		["lib/characterization-compat.js", '"labCharacterization"', "兼容壳必须提供 labCharacterization"],
		["lib/analysis-compat.js", '"ibmAnalysis"', "兼容壳必须提供 ibmAnalysis"],
		["lib/mnova-detect.js", 'MNOVA_STATUS_PATH = "/api/lab-nmr-mnova-status"', "Mnova 状态路由常量缺失"],
		["lib/mnova-detect.js", '"IBM_SYNTHETIC_FID_BRIDGE_V1"', "必须检测合成桥标记"],
		["lib/mnova-status.js", '"labNmrEnvironment"', "环境服务名必须是 labNmrEnvironment"],
		["lib/progress/model.js", 'NMR_PROGRESS_PATH = "/api/lab-nmr-progress"', "进度路由常量缺失"],
		["lib/progress/service.js", '"labNmrProgress"', "进度服务名必须是 labNmrProgress"],
		["lib/progress/registry.js", '"cancelled"', "进度账本必须支持取消状态"],
		["src/task-schema.js", "'cancelled'", "模拟任务 schema 必须允许 cancelled"],
		["src/task-schema.js", "journalData", "任务 schema 必须登记期刊格式峰表"],
		["lib/journal.js", "journalDataFromSimulation", "期刊导出层必须支持模拟峰表"],
		["src/journal/format.js", "formatJournalDataset", "期刊格式化必须支持整个数据集"],
		["scripts/fetch-mnova-mcp.mjs", "e015c3424e7165dc9aa518d63d8195f643f4f169", "mnova-mcp 必须锁定 0.3.1 的 commit"],
		["scripts/fetch-mnova-mcp.mjs", '"0.3.1"', "mnova-mcp 版本必须为 0.3.1"]
	];
	for (const [relative, marker, message] of serviceChecks) {
		const file = join(root, relative);
		if (!existsSync(file)) fail(`缺少 ${relative}`);
		else if (!readFileSync(file, "utf8").includes(marker)) fail(`${relative}: ${message}`);
	}
	if (!existsSync(join(root, "scripts", "runtime", "mnova_job.py"))) fail("缺少 scripts/runtime/mnova_job.py");
	const vendorLockPath = join(root, "vendor", "mnova-mcp.lock.json");
	if (!existsSync(vendorLockPath)) {
		fail("缺少 vendor/mnova-mcp.lock.json（运行 npm run vendor:mnova 生成并提交）");
	} else {
		try {
			const lock = JSON.parse(readFileSync(vendorLockPath, "utf8"));
			if (lock.pinnedCommit !== "e015c3424e7165dc9aa518d63d8195f643f4f169") fail("vendor lock 的 commit 与固定版本不一致");
			if (lock.version !== "0.3.1") fail("vendor lock 的版本必须是 0.3.1");
		} catch (error) {
			fail(`vendor/mnova-mcp.lock.json 无法解析：${error.message}`);
		}
	}

	// 6c. 依赖版本
	const dependencies = manifest.dependencies ?? {};
	for (const [name, version] of Object.entries({
		"indigo-ketcher": "1.46.0",
		"openchemlib-extended": "6.0.0",
		"xml2js": "0.6.2"
	})) {
		if (dependencies[name] !== version) fail(`dependencies.${name} 必须是 ${version}`);
	}
	for (const name of ["zod", "jszip"]) {
		if (typeof dependencies[name] !== "string") fail(`dependencies.${name} 缺失`);
	}
	const peerDependencies = manifest.peerDependencies ?? {};
	for (const name of ["@deepseek-ai/cordis", "@deepseek-ai/dsh-storage-domain", "@deepseek-ai/dsh-tools", "@deepseek-ai/dsh-typert-protocol", "dsh-lab-agent"]) {
		if (typeof peerDependencies[name] !== "string") fail(`peerDependencies.${name} 缺失`);
	}

	// 7. 客户端产物
	const clientEntry = join(root, "client", "src", "entry.js");
	const clientBundle = join(root, "client", "index.js");
	if (!existsSync(clientEntry)) {
		fail("缺少 client/src/entry.js");
	}
	for (const name of REQUIRED_CLIENT_FILES) {
		if (!existsSync(join(root, "client", "src", name))) fail(`缺少 client/src/${name}`);
	}
	if (!existsSync(clientBundle)) {
		fail("缺少 client/index.js（先运行 npm run build:client）");
	} else {
		const bundle = readFileSync(clientBundle, "utf8");
		if (!bundle.includes(`id: ${JSON.stringify(manifest.name)}`)) fail("client bundle 的 __ModuleLoader__ id 与包名不一致");
		if (!bundle.includes("exports.apply = apply")) fail("client bundle 未导出 apply");
		if (!bundle.includes("exports.inject = inject")) fail("client bundle 未导出 inject");
		if (!bundle.includes('id: "characterization"')) fail("client bundle 未注册 characterization 面板");
		if (!bundle.includes('pluginId: "nmr"')) fail("client bundle 未把面板绑定到 nmr 插件开关");
		if (!bundle.includes('injectStyle("ib-nmr-plugin-styles"')) fail("client bundle 未注入核磁样式");
		if (!bundle.includes("ib-nmr-mnova-status")) fail("client bundle 未包含 Mnova 状态条");
		if (!bundle.includes("data-ibm-nmr-mnova-status")) fail("client bundle 未标注 Mnova 状态节点");
		if (!bundle.includes("data-ibm-nmr-progress")) fail("client bundle 未包含统一进度托盘");
		if (!bundle.includes("NmrProgressTray")) fail("client bundle 未包含进度组件");
		if (!bundle.includes("/api/lab-nmr-progress")) fail("client bundle 未接入进度接口");
		if (!bundle.includes('injectStyle("ib-nmr-progress-styles"')) fail("client bundle 未注入进度样式");
		if (!bundle.includes("data-ibm-nmr-journal")) fail("client bundle 未包含期刊格式导出入口");
		if (!bundle.includes("NmrJournalDialog")) fail("client bundle 未包含期刊格式对话框");
		if (!bundle.includes("NmrAssistantDialog")) fail("client bundle 未包含科研助手追问对话框");
		if (!bundle.includes("onSubmitTask(prompt, { taskId")) fail("client bundle 未按条目身份提交助手追问");
		if (!bundle.includes("data-ibm-nmr-onboarding")) fail("client bundle 未包含新手指引");
		if (!bundle.includes("NmrOnboarding")) fail("client bundle 未包含新手指引组件");
		if (!bundle.includes("ibm-lab-nmr:onboarding:v1")) fail("client bundle 未使用本地指引状态键");
	}

	// 8. 测试与方案文档
	const testDir = join(root, "test");
	if (!existsSync(testDir) || !statSync(testDir).isDirectory()) {
		fail("缺少 test/ 目录");
	} else if (!readdirSync(testDir).some((name) => name.endsWith(".test.mjs"))) {
		fail("test/ 下没有 *.test.mjs");
	}
	for (const doc of DOC_PATHS) {
		if (!existsSync(join(root, doc))) fail(`缺少 ${doc.replaceAll("\\", "/")}`);
	}

	// 9. 依赖方向：只允许母包公开 exports
	const motherManifestPath = resolve(root, "..", "dsh-lab-agent", "package.json");
	let motherExports = null;
	if (existsSync(motherManifestPath)) {
		motherExports = new Set(Object.keys(readJson(motherManifestPath).exports ?? {}));
		const motherVersion = readJson(motherManifestPath).version;
		const wanted = String(manifest.peerDependencies?.["dsh-lab-agent"] ?? "");
		const min = wanted.match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/)?.[0];
		if (min && motherVersion !== min) {
			warn(`母包当前版本 ${motherVersion} 与目标 ${min} 不一致；D1 不改母包版本，D2/A 系列需 bump`);
		}
	} else {
		warn("未找到 ../dsh-lab-agent/package.json，无法校验母包公开导出面");
	}

	const sourceFiles = [
		...walkJs(join(root, "lib")),
		...walkJs(join(root, "client", "src"))
	];
	for (const file of sourceFiles) {
		const rel = file.slice(root.length + 1).replaceAll("\\", "/");
		for (const spec of importSpecifiers(readFileSync(file, "utf8"))) {
			if (spec.startsWith("@ibm-lab/") && spec !== manifest.name && !spec.startsWith(manifest.name + "/")) {
				fail(`${rel}: 不得 import 其他子插件 ${spec}`);
			}
			if (!spec.startsWith("dsh-lab-agent")) continue;
			const subpath = "." + spec.slice("dsh-lab-agent".length);
			if (motherExports && !motherExports.has(subpath)) {
				fail(`${rel}: 深引用母包内部实现 ${spec}（不在 dsh-lab-agent exports 中）`);
			}
		}
	}

	return { ok: failures.length === 0, failures, warnings, manifest };
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
	const result = inspectPackage();
	for (const warning of result.warnings) console.warn(`[warn] ${warning}`);
	if (!result.ok) {
		console.error(`@ibm-lab/nmr 结构检查失败（${result.failures.length} 项）：`);
		for (const failure of result.failures) console.error(` - ${failure}`);
		process.exit(1);
	}
	console.log(`@ibm-lab/nmr 结构检查通过：${result.manifest.name}@${result.manifest.version}`);
}
