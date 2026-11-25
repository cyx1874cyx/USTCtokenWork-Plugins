export const name = 'lab-ppt-build-tool'

export const inject = ['tools', 'labTemplates']

export function apply(ctx) {
	ctx.inject(["labLiteratureTasks"], agent => agent.labLiteratureTasks.registerPresentationTools(agent));
}
