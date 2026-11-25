export const name = 'lab-literature-tools'

export const inject = ['tools', 'ibmCore', 'systemPrompt']

export function apply(ctx) {
	ctx.inject(["labLiteratureTasks","labNoteTemplates"], agent => agent.labLiteratureTasks.registerLiteratureTools(agent));
}
