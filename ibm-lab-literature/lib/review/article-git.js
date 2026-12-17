/** iBM Lab 文献综述 — 章节 Markdown 的专用 git 仓库；git 是唯一版本来源，每次保存提交一次。 */

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { atomicWrite } from "../tasks/shared.js";
import { ReviewError } from "./contracts.js";

const execFileAsync = promisify(execFile);

function gitOptions(cwd) {
	return { cwd, windowsHide: true, timeout: 15000, maxBuffer: 8 << 20, encoding: "utf8" };
}

async function execGit(command, args, cwd) {
	try {
		const { stdout } = await execFileAsync(command, args, gitOptions(cwd));
		return stdout;
	} catch (error) {
		const detail = String(error.stderr || error.stdout || error.message || "").trim() || "无诊断输出";
		throw new ReviewError("DEPENDENCY_UNAVAILABLE", `${command} 执行失败：${detail}`);
	}
}

let gitCommandPromise = null;

function resolveGitCommand() {
	if (!gitCommandPromise) {
		gitCommandPromise = probeGitCommand().catch((error) => {
			gitCommandPromise = null; // 失败不缓存：安装 git 后无需重启即可重试
			throw error;
		});
	}
	return gitCommandPromise;
}

async function probeGitCommand() {
	const candidates = [];
	if (process.platform === "win32") {
		if (process.env.ProgramFiles) candidates.push(join(process.env.ProgramFiles, "Git", "cmd", "git.exe"));
		if (process.env.LOCALAPPDATA) candidates.push(join(process.env.LOCALAPPDATA, "Programs", "Git", "cmd", "git.exe"));
	}
	candidates.push("git");
	for (const candidate of candidates) {
		if (candidate !== "git" && !existsSync(candidate)) continue;
		try {
			await execFileAsync(candidate, ["--version"], gitOptions());
		} catch {
			continue;
		}
		if (process.platform === "win32" && candidate === "git") {
			const stdout = await execGit("where", ["git"]);
			return stdout.trim().split(/\r?\n/)[0];
		}
		return candidate;
	}
	throw new ReviewError("DEPENDENCY_UNAVAILABLE", "未检测到可用的 git，请安装 Git 后重试");
}

async function writeIfChanged(filePath, content) {
	let current = null;
	try {
		current = await readFile(filePath, "utf8");
	} catch (error) {
		if (error.code !== "ENOENT") throw error;
	}
	if (current !== content) await writeFile(filePath, content);
}

export async function ensureRepo(dir) {
	await mkdir(dir, { recursive: true });
	if (!existsSync(join(dir, ".git"))) {
		const git = await resolveGitCommand();
		await execGit(git, ["init", "-q"], dir);
	}
	// .tmp-* 是 atomicWrite 的临时文件，忽略以免误提交
	await writeIfChanged(join(dir, ".gitignore"), ".tmp-*\n");
	await writeIfChanged(join(dir, ".gitattributes"), "*.md text eol=lf\n");
}

// 同一仓库的保存串行排队，避免并发争抢 .git/index.lock
const saveQueues = new Map();

export function saveSection(dir, sectionId, text, message) {
	const repoDir = resolve(dir);
	const previous = saveQueues.get(repoDir) ?? Promise.resolve();
	const next = previous.catch(() => {}).then(() => commitSection(repoDir, sectionId, text, message));
	saveQueues.set(repoDir, next);
	return next.finally(() => {
		if (saveQueues.get(repoDir) === next) saveQueues.delete(repoDir);
	});
}

async function commitSection(dir, sectionId, text, message) {
	await ensureRepo(dir);
	const git = await resolveGitCommand();
	const fileName = `${sectionId}.md`;
	await atomicWrite(join(dir, fileName), text);
	await execGit(git, ["add", "--", fileName], dir);
	const status = await execGit(git, ["status", "--porcelain", "--", fileName], dir);
	if (status.trim() !== "") {
		await execGit(git, [
			"-c", "user.name=iBM Lab",
			"-c", "user.email=ibm-lab@localhost",
			"-c", "core.autocrlf=false",
			"commit", "-q", "-m", message, "--", fileName
		], dir);
	}
	const head = await execGit(git, ["rev-parse", "HEAD"], dir);
	return head.trim();
}

// 同一课题的多份综述共用 _integrated.md，须从当前综述对应提交读取。
export async function readIntegratedCommit(dir, hash) {
	if (!/^[0-9a-f]{40,64}$/i.test(hash)) throw new ReviewError("INVALID_ARGUMENT", "全文版本无效");
	return execGit(await resolveGitCommand(), ["show", `${hash}:_integrated.md`], dir);
}

export async function readRevisionBody(dir, sectionId, revision, review) {
	if (!review.restartVersion) return readSection(dir, sectionId);
	if (!revision) return "";
	// A late write from the previous run can still own the working tree.
	if (!/^[0-9a-f]{40,64}$/i.test(revision.commitHash)) throw new ReviewError("INVALID_ARGUMENT", "章节版本无效");
	return execGit(await resolveGitCommand(), ["show", `${revision.commitHash}:${sectionId}.md`], dir);
}

export async function readSection(dir, sectionId) {
	try {
		return await readFile(join(dir, `${sectionId}.md`), "utf8");
	} catch (error) {
		if (error.code === "ENOENT") return "";
		throw error;
	}
}

/** 删除章节 md 并提交一次（与保存共用串行队列）；仓库或文件不存在时静默跳过。 */
export function removeSections(dir, sectionIds, message) {
	const repoDir = resolve(dir);
	const previous = saveQueues.get(repoDir) ?? Promise.resolve();
	const next = previous.catch(() => {}).then(() => commitRemoval(repoDir, sectionIds, message));
	saveQueues.set(repoDir, next);
	return next.finally(() => {
		if (saveQueues.get(repoDir) === next) saveQueues.delete(repoDir);
	});
}

async function commitRemoval(dir, sectionIds, message) {
	if (!existsSync(join(dir, ".git"))) return null;
	const fileNames = [...new Set(sectionIds.map(id => `${id}.md`))];
	let removed = 0;
	for (const name of fileNames) {
		try { await rm(join(dir, name)); removed += 1; } catch (error) { if (error.code !== "ENOENT") throw error; }
	}
	if (removed === 0) return null;
	const git = await resolveGitCommand();
	await execGit(git, ["add", "-A", "--", ...fileNames], dir);
	const status = await execGit(git, ["status", "--porcelain"], dir);
	if (status.trim() !== "") {
		await execGit(git, [
			"-c", "user.name=iBM Lab",
			"-c", "user.email=ibm-lab@localhost",
			"-c", "core.autocrlf=false",
			"commit", "-q", "-m", message
		], dir);
	}
	const head = await execGit(git, ["rev-parse", "HEAD"], dir);
	return head.trim();
}