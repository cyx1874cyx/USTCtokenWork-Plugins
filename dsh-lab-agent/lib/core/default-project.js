import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const DEFAULT_PROJECT_ID = "project-default-workspace";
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

/**
 * 首次启动且尚无任何课题时，自动创建「默认项目空间」，并用标记文件保证
 * 用户手动删除后不会在下次启动时重复重建。
 */
export async function ensureDefaultProject(core) {
	if (!core || typeof core.listProjects !== "function" || typeof core.createProject !== "function") {
		return { created: false, reason: "invalid-core" };
	}
	if (core.listProjects().length > 0) {
		return { created: false, reason: "projects-exist" };
	}
	const projectsRoot = core.projectsRoot;
	if (!projectsRoot) return { created: false, reason: "missing-root" };
	const markerPath = join(projectsRoot, DEFAULT_PROJECT_MARKER);
	if (existsSync(markerPath)) {
		return { created: false, reason: "already-seeded" };
	}

	await mkdir(projectsRoot, { recursive: true });
	const existingFile = join(projectsRoot, DEFAULT_PROJECT_ID, `${DEFAULT_PROJECT_ID}.ibmproject`);
	let project;
	if (existsSync(existingFile) && typeof core.projectFiles?.open === "function") {
		const opened = await core.projectFiles.open(existingFile);
		project = opened?.project ?? core.getProject?.(DEFAULT_PROJECT_ID) ?? null;
	} else {
		project = await core.createProject({
			id: DEFAULT_PROJECT_ID,
			name: DEFAULT_PROJECT_NAME,
			coreMarkdown: DEFAULT_PROJECT_MEMORY,
			memoryChangeNote: "初始化默认项目空间",
		});
	}

	await writeFile(
		markerPath,
		JSON.stringify({ projectId: project?.id ?? DEFAULT_PROJECT_ID, seededAt: new Date().toISOString() }, null, 2),
		"utf8",
	);
	return { created: true, project };
}
