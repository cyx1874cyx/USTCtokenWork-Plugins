// 词元工坊宿主适配（宿主半，已并入母插件）：workspace（文件夹）与 iBM 课题的双向映射。
// 只在宿主提供 tokenworksBootstrap 服务时安装；独立 iBM 桌面端不注册该服务。
import { basename, join, resolve } from 'node:path'

function normalize(path) {
	return resolve(path).replaceAll('\\', '/').toLowerCase()
}

export const inject = ['ibmCore']

export function apply(ctx) {
	const install = () => {
		if (ctx.get('ibmAdapter')) return
		const core = ctx.ibmCore
		const api = {
			async ensureProjectForWorkspace({ workspacePath, name } = {}) {
				if (typeof workspacePath !== 'string' || workspacePath.trim() === '') throw new Error('workspacePath is required')
				const path = resolve(workspacePath)
				const found = core.getProjectByCwd(path)
				if (found) return { project: found.project, created: false }
				const project = await core.createProject({
					name: name ?? basename(path),
					projectFilePath: join(path, `${basename(path)}.ibmproject`),
				})
				return { project, created: true }
			},

			projectForWorkspacePath(workspacePath) {
				return core.getProjectByCwd(resolve(workspacePath))?.project ?? null
			},

			workspacePathForProject(projectId) {
				const project = core.requireProject(projectId)
				return project.workspacePath ?? null
			},

			/** 同一 workspace 只对应一个课题；重复映射返回既有的。 */
			async workspaceProject(workspaceId) {
				const workspace = registry()?.get(workspaceId)
				if (!workspace) throw new Error(`workspace '${workspaceId}' not found`)
				return await api.ensureProjectForWorkspace({ workspacePath: workspace.path, name: workspace.title })
			},

			normalize,
		}

		let workspaceRegistry
		const registry = () => workspaceRegistry
		ctx.provide('ibmAdapter', api)

		// 工作区注册表属于宿主可选能力：缺失时只保留按路径映射。
		ctx.inject(['workspaceRegistry'], registryCtx => {
			workspaceRegistry = registryCtx.workspaceRegistry
			api.resolveWorkspaceByPath = async path => (await workspaceRegistry.resolveByPath(resolve(path))) ?? null
		})
	}
	if (ctx.get('tokenworksBootstrap')) install()
	else ctx.inject(['tokenworksBootstrap'], install)
}