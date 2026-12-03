import { join } from "node:path";
import { ReagentCatalog, REAGENT_KINDS } from "dsh-lab-agent/reagents/catalog";
import { cleanJson } from "dsh-lab-agent/json-boundary";
import { labAgentRoot } from "dsh-lab-agent/paths";

export { ReagentCatalog, REAGENT_KINDS };

export class ReagentsBackend {
	constructor(ctx, config = {}) {
		this.ctx = ctx;
		this.config = config ?? {};
		this._catalog = null;
	}

	catalog() {
		const root = this.config.reagentsRoot || join(labAgentRoot(), "reagents");
		if (!this._catalog) this._catalog = new ReagentCatalog(root);
		return this._catalog;
	}

	#requireBroker() {
		const desktop = this.ctx?.get?.("ibmScientificDesktop");
		if (!desktop || typeof desktop.requireBroker !== "function") {
			throw new Error("当前运行环境未启用桌面文件桥接服务，无法调用本机文件选择器或打开清单");
		}
		return desktop.requireBroker();
	}

	async search(request = {}) {
		return cleanJson(await this.catalog().search(request));
	}

	async chooseSource(request = {}) {
		if (!Object.hasOwn(REAGENT_KINDS, request?.id)) {
			throw new Error("未知清单类型");
		}
		const selected = await this.#requireBroker().call("chooseReagentSource", {}, 300000);
		if (selected?.cancelled) return { cancelled: true };
		return cleanJson(await this.catalog().setSource(request.id, selected.path));
	}

	async openSource(request = {}) {
		const source = await this.catalog().source(request?.id);
		return cleanJson(await this.#requireBroker().call("openReagentSource", { path: source.path }));
	}
}
