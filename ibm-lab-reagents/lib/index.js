import { Service } from "@deepseek-ai/cordis";
import { ReagentsBackend, ReagentCatalog, REAGENT_KINDS } from "./service.js";

export { ReagentsBackend, ReagentCatalog, REAGENT_KINDS };

export class LabReagentsService extends Service {
	static name = "labReagents";

	constructor(ctx, config = {}) {
		super(ctx, "labReagents", true);
		this._backend = new ReagentsBackend(ctx, config);
	}

	catalog() {
		return this._backend.catalog();
	}

	search(request = {}) {
		return this._backend.search(request);
	}

	chooseSource(request = {}) {
		return this._backend.chooseSource(request);
	}

	openSource(request = {}) {
		return this._backend.openSource(request);
	}
}

export const name = "labReagents";

export function apply(ctx, config) {
	ctx.plugin(LabReagentsService, config);
}

export default LabReagentsService;
