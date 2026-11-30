import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pdfDocumentStatePlugin } from "./pdfjs-document-state.mjs";
import { pdfViewerStylePlugin } from "./pdfjs-viewer-style.mjs";

const pluginDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { name: id } = JSON.parse(await readFile(join(pluginDir, "package.json"), "utf8"));
const checkOnly = process.argv.includes("--check");
const entry = join(pluginDir, "client", "src", "entry.js");
const runtimeEntry = join(pluginDir, "client", "index.js");

const BANNER = `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports; Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });`;
const FOOTER = `exports.apply = apply; exports.inject = inject; return module.exports; } });`;

const esbuild = await import("esbuild").catch((error) => {
	throw new Error(`esbuild 不可用：${error?.message ?? error}`);
});

const built = await esbuild.build({
	absWorkingDir: pluginDir,
	entryPoints: [entry],
	bundle: true,
	format: "cjs",
	platform: "browser",
	external: ["react", "react-dom", "@deepseek-ai/dsh-client-ui-primitives"],
	write: false,
	minify: false,
	charset: "utf8",
	target: ["chrome110"],
	plugins: [pdfDocumentStatePlugin(), pdfViewerStylePlugin(), {
		name: "pdf-worker-source",
		setup(build) {
			build.onLoad({ filter: /pdf\.worker\.mjs$/ }, async args => ({ contents: await readFile(args.path, "utf8"), loader: "text" }));
		}
	}],
	banner: { js: BANNER },
	footer: { js: FOOTER }
});

const body = built.outputFiles?.[0]?.text;
if (!body) throw new Error("esbuild 未返回插件客户端产物");
const registrations = body.match(/__ModuleLoader__\.load\s*\(/g) ?? [];
if (registrations.length !== 1 || !body.includes(`id: ${JSON.stringify(id)}`) || !body.includes("return module.exports")) {
	throw new Error(`插件客户端产物不符合单文件注册契约（registrations=${registrations.length}, id=${id}）`);
}

if (process.env.IB_LAB_BUILD_STDOUT === "1" && !checkOnly) {
	process.stderr.write(`[build-plugin-client] ${id} stdout 模式 → ${body.length} 字节\n`);
	process.stdout.write(body);
} else if (checkOnly) {
	const current = await readFile(runtimeEntry, "utf8");
	// 本地 pnpm 与 CI npm 的 node_modules 布局不同，esbuild 会在产物里写入
	// node_modules/.pnpm/<pkg>/node_modules/ 前缀；比较前抹平该前缀。
	const normalizeLayout = (value) => value.replace(/\r\n/g, "\n")
		.replace(/node_modules[\\/]\.pnpm[\\/][^\\/"']+[\\/]node_modules[\\/]/g, "node_modules/")
		.replace(/(?:\.\.[\\/]|node_modules[\\/])dsh-lab-agent[\\/]/g, "dsh-lab-agent/");
	if (normalizeLayout(current) !== normalizeLayout(body)) {
		throw new Error(`${runtimeEntry} 与 client/src 不一致；请先运行本脚本重建`);
	}
	console.log(`[build-plugin-client] ${id} 一致性检查通过（${body.length} 字节）`);
} else {
	await mkdir(dirname(runtimeEntry), { recursive: true });
	const pending = runtimeEntry + "." + process.pid + ".tmp";
	await writeFile(pending, body, "utf8");
	await rename(pending, runtimeEntry);
	console.log(`[build-plugin-client] ${id} → ${runtimeEntry}（${body.length} 字节）`);
}
