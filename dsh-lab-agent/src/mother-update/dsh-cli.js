import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ensureBundleSelected, readPackageManifest } from "./catalog.js";
import { writeJsonAtomic } from "./host.js";

/**
 * Install a mother tarball through the same dsh CLI that owns the profile.
 * The CLI runs while the host is stopped; installBundle activation is then
 * completed by adding the package to dsh.profile.bundles.
 */
export function installMotherCommand(cli, profile, tarball) {
	const commandArgs = ["plugin", "--profile", profile, "add", tarball];
	if (cli.kind === "cmd") {
		const line = [cli.target, ...commandArgs].map(quoteCmd).join(" ");
		// cmd.exe parses its own command line; Node's CRT-style quote escaping
		// would otherwise turn the quotes into literal backslash sequences.
		return { command: cli.command, args: [...(cli.args ?? []), `"${line}"`] };
	}
	return { command: cli.command, args: [...(cli.args ?? []), ...commandArgs] };
}

export async function installMotherPackage({ cli, profile, profileDir, tarball, env = process.env, timeoutMs = 15 * 60 * 1000, log = () => {} }) {
	const command = installMotherCommand(cli, profile, tarball);
	const childEnv = { ...env };
	if (cli.electronRunAsNode) childEnv.ELECTRON_RUN_AS_NODE = "1";
	return runCommand(command.command, command.args, { cwd: profileDir, env: childEnv, timeoutMs, log, windowsVerbatimArguments: cli.kind === "cmd" });
}

export async function activateBundle(profileDir, packageName, log = () => {}) {
	const file = join(profileDir, "package.json");
	const manifest = JSON.parse(await readFile(file, "utf8"));
	const { manifest: next, changed } = ensureBundleSelected(manifest, packageName);
	if (!changed) return false;
	await writeJsonAtomic(file, next, { mode: 0o644 });
	log("已登记 bundle：" + packageName);
	return true;
}

export async function verifyInstalledVersion(profileDir, version, packageName = "dsh-lab-agent") {
	const manifest = await readPackageManifest(join(profileDir, "node_modules", ...packageName.split("/")));
	if (manifest.version !== version) throw new Error("安装后的版本不匹配：" + manifest.version + "，期望 " + version);
	return manifest;
}

export function quoteCmd(value) {
	const text = String(value);
	if (/^[A-Za-z0-9_./\\:=+-]+$/.test(text)) return text;
	return '"' + text.replaceAll('"', '\\"') + '"';
}

export async function runCommand(command, args, options = {}) {
	return await new Promise((resolvePromise, reject) => {
		const child = spawn(command, args, {
			cwd: options.cwd,
			env: options.env ?? process.env,
			windowsHide: true,
			windowsVerbatimArguments: options.windowsVerbatimArguments === true,
			stdio: ["ignore", "pipe", "pipe"]
		});
		let output = "";
		const append = chunk => {
			const text = String(chunk);
			output += text;
			if (output.length > 200000) output = output.slice(-200000);
			options.log?.(text.trimEnd());
		};
		child.stdout?.on("data", append);
		child.stderr?.on("data", append);
		const timer = options.timeoutMs ? setTimeout(() => {
			try { child.kill("SIGKILL"); } catch {}
			reject(new Error("命令超时：" + command));
		}, options.timeoutMs) : null;
		child.once("error", error => { if (timer) clearTimeout(timer); reject(error); });
		child.once("close", code => {
			if (timer) clearTimeout(timer);
			if (code === 0) resolvePromise({ code, output });
			else reject(new Error("命令失败（退出码 " + code + "）：" + command + "\n" + output.slice(-4000)));
		});
	});
}