import { Service } from "@deepseek-ai/cordis";
import { ReagentsBackend } from "./service.js";
import { GenericReagentCatalog } from "./generic-catalog.js";
import { LabCloudProvider, LAB_CLOUD_PROTOCOL_SPEC } from "./lab-cloud-provider.js";

export { ReagentsBackend, GenericReagentCatalog, LabCloudProvider, LAB_CLOUD_PROTOCOL_SPEC };

export class LabReagentsService extends Service {
	static name = "labReagents";

	constructor(ctx, config = {}) {
		super(ctx, "labReagents", true);
		this._backend = new ReagentsBackend(ctx, config);
	}

	catalog() {
		return this._backend.catalog();
	}

	cloud() {
		return this._backend.cloud();
	}

	resolveCurrentIdentity() {
		return this._backend.resolveCurrentIdentity();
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
