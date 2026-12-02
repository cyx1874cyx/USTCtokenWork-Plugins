/**
 * 子插件按需下载安装：只调用宿主现有 pluginManager，不修改 TokenWorks。
 *
 * 安装源来自包内 subplugins.catalog.json，按顺序尝试 GitLab/GitHub；
 * 安装动作在后台执行，前端凭 requestId 轮询结果，避免长调用超时。
 */
import { randomUUID } from "node:crypto";
import { readCatalog, hasUpdate, isSubpluginCompatible } from "./subplugin-catalog.js";
import { PLUGINS } from "./plugin-settings.js";

function sourceUrl(source) {
	return typeof source === "string" ? source : source?.url;
}

function sourceId(source) {
	return typeof source === "string" ? source : source?.id ?? source?.name ?? sourceUrl(source);
}

export class SubpluginInstaller {
	constructor(ctx) {
		this.ctx = ctx;
		this.installs = new Map();
	}

	#manager() {
		const manager = this.ctx.get?.("pluginManager");
		if (manager === undefined) throw new Error("当前宿主未提供 pluginManager，无法安装子插件");
		return manager;
	}

	async #bundles() {
		const manager = this.#manager();
		const rows = await manager.listBundles();
		return Array.isArray(rows) ? rows : [];
	}

	async catalog() {
		const catalog = await readCatalog();
		let bundles = [];
		try { bundles = await this.#bundles(); } catch { /* 宿主未提供清单时只返回目录。 */ }
		const byName = new Map(bundles.map(bundle => [bundle.name, bundle]));
		return Object.entries(catalog.plugins ?? {}).map(([id, entry]) => {
			const bundle = byName.get(entry.package);
			return {
				id,
				package: entry.package,
				version: entry.version,
				installed: bundle?.installed === true,
				enabled: bundle?.enabled === true,
				currentVersion: bundle?.version ?? null,
				sources: (entry.sources ?? []).map(source => ({ id: sourceId(source), url: sourceUrl(source) }))
			};
		});
	}

	async install({ id } = {}) {
		const catalog = await readCatalog();
		const plugin = PLUGINS.find(plugin => plugin.id === id);
		if (!plugin) throw new Error("未知子插件：" + id);
		const entry = catalog.plugins[id];
		if (entry && entry.package !== plugin.package) throw new Error("目录包名不匹配：" + id);
		const manager = this.#manager();
		const current = (await this.#bundles()).find(bundle => bundle.name === plugin.package);
		if (current?.installed && !hasUpdate(current.version, entry?.version)) {
			if (current.enabled === true) {
				return { status: "already-installed", installed: true, enabled: true, restartRequired: false };
			}
			const result = await manager.setBundleEnabled(plugin.package, true);
			return {
				status: "enabled",
				installed: true,
				enabled: true,
				restartRequired: result.application === "restart-required",
				result
			};
		}

		if (!entry) throw new Error("子插件尚未配置安装目录：" + id);
		if (!isSubpluginCompatible(entry)) throw new Error("当前母插件版本不满足该子插件版本的兼容要求，请先更新母插件");
		const sources = entry.sources.filter(source => sourceUrl(source));
		if (!sources.length) throw new Error("子插件缺少下载源：" + id);
		const requestId = randomUUID();
		const promise = this.#installFromSources(manager, entry, sources).then(
			value => ({ ok: true, ...value }),
			error => ({ ok: false, error: error?.message ?? String(error) })
		);
		this.installs.set(requestId, promise);
		return {
			status: "installing",
			requestId,
			package: entry.package,
			version: entry.version,
			sources: sources.map(sourceId)
		};
	}

	async status({ requestId } = {}) {
		const pending = this.installs.get(requestId);
		if (pending === undefined) return { status: "unknown", requestId };
		const settled = await pending;
		this.installs.delete(requestId);
		if (settled.ok !== true) return { status: "failed", error: settled.error };
		return {
			status: "done",
			source: settled.source,
			application: settled.application,
			restartRequired: settled.restartRequired,
			result: settled.result
		};
	}

	async #installFromSources(manager, entry, sources) {
		let lastError;
		for (const source of sources) {
			const url = sourceUrl(source);
			try {
				const result = await manager.installBundle(url, {
					enabled: true,
					saveExact: true,
					expected: { name: entry.package, version: entry.version }
				});
				if (result?.application === "failed" || result?.application === "cancelled") {
					lastError = new Error(result.error?.diagnostic ?? result.error?.code ?? "子插件安装失败");
					continue;
				}
				return {
					source: sourceId(source),
					application: result?.application ?? "applied",
					restartRequired: result?.application === "restart-required",
					result
				};
			} catch (error) {
				lastError = error;
			}
		}
		throw lastError ?? new Error("没有可用的下载源");
	}
}