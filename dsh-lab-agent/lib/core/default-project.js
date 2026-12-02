import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const DEFAULT_PROJECT_ID_PREFIX = "project-default-";
export const DEFAULT_PROJECT_NAME = "默认项目空间";
export const DEFAULT_PROJECT_MARKER = ".default-project-seeded";

const DEFAULT_PROJECT_MEMORY = [
	`# ${DEFAULT_PROJECT_NAME}`,
	"",
	"## 空间说明",
	"这是系统为你自动创建的默认项目空间，可直接用于体验文献阅读、检索记录、文献综述及科研助手协作，也可作为日常研究工作区使用。",
	"",
	"## 快速上手",
	"- 左侧「文献阅读」中已为精读文献、检索记录与文献综述分别预置了范例条目，点击即可了解对应工作流程（可随时右键删除）。",
	"- 需要为新课题建立独立目录时，点击左上角「iBM Lab」返回课题概览，点击「新建课题」即可创建专属 .ibmproject 工程。",
].join("\n");

export function readDefaultProjectMarker(projectsRoot) {
	if (!projectsRoot) return null;
	const markerPath = join(projectsRoot, DEFAULT_PROJECT_MARKER);
	if (!existsSync(markerPath)) return null;
	try {
		const parsed = JSON.parse(readFileSync(markerPath, "utf8"));
		return parsed && typeof parsed.projectId === "string" && parsed.projectId ? parsed : null;
	} catch {
		return null;
	}
}

/**
 * 首次启动且尚无任何课题时，自动创建「默认项目空间」，并用标记文件保证
 * 用户手动删除后不会在下次启动时重复重建。
 * 每次初始化均分配独立随机 projectId，避免跨机器迁移默认空间时与目标机器的
 * 默认空间发生 projectId/projectUid 冲突。
 */
export async function ensureDefaultProject(core) {
	if (!core || typeof core.listProjects !== "function" || typeof core.createProject !== "function") {
		return { created: false, reason: "invalid-core" };
	}
	const projectsRoot = core.projectsRoot;
	const existingMarker = readDefaultProjectMarker(projectsRoot);
	if (existingMarker?.projectId && !core.defaultProjectId) {
		core.defaultProjectId = existingMarker.projectId;
	}
	if (core.listProjects().length > 0) {
		return { created: false, reason: "projects-exist" };
	}
	if (!projectsRoot) return { created: false, reason: "missing-root" };
	const markerPath = join(projectsRoot, DEFAULT_PROJECT_MARKER);
	if (existsSync(markerPath)) {
		return { created: false, reason: "already-seeded" };
	}

	await mkdir(projectsRoot, { recursive: true });
	const projectId = `${DEFAULT_PROJECT_ID_PREFIX}${randomUUID().slice(0, 12)}`;
	const project = await core.createProject({
		id: projectId,
		name: DEFAULT_PROJECT_NAME,
		coreMarkdown: DEFAULT_PROJECT_MEMORY,
		memoryChangeNote: "初始化默认项目空间",
	});
	core.defaultProjectId = project.id;

	await writeFile(
		markerPath,
		JSON.stringify({ projectId: project.id, seededAt: new Date().toISOString() }, null, 2),
		"utf8",
	);
	return { created: true, project };
}
