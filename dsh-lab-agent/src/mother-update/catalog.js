/**
 * 母插件更新目录（mother catalog）的读取、校验与版本判断。
 *
 * 与子插件目录不同，母插件目录不能按当前母插件版本命名：
 * 更新前必须能读到一个稳定入口，因此使用 channel 命名，
 * 例如 mother/rc.json。目录、产物都支持 SHA-256；签名可选，
 * 配置公钥后强制校验 Ed25519 签名。
 */
import { createHash, verify as verifySignature } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import semver from "semver";

export const MOTHER_PACKAGE = "dsh-lab-agent";
export const MOTHER_CATALOG_SCHEMA = 1;
export const MOTHER_CHANNELS = Object.freeze(["rc", "preview"]);

const DEFAULT_CHANNEL = "rc";

export function normalizeMotherChannel(channel, fallback = DEFAULT_CHANNEL) {
	if (channel === "preview") return "preview";
	if (channel === "rc") return "rc";
	return fallback === "preview" ? "preview" : DEFAULT_CHANNEL;
}

export function inferMotherChannel(version, fallback = DEFAULT_CHANNEL) {
	const valid = semver.valid(version);
	if (!valid) return normalizeMotherChannel(fallback);
	const pre = semver.prerelease(valid) ?? [];
	for (const part of pre) {
		if (String(part).toLowerCase().startsWith("preview")) return "preview";
	}
	return "rc";
}

function compareCoreVersion(left, right) {
	const ma = semver.major(left) - semver.major(right);
	if (ma !== 0) return ma;
	const mi = semver.minor(left) - semver.minor(right);
	if (mi !== 0) return mi;
	return semver.patch(left) - semver.patch(right);
}

const RELEASE_CATALOGS = channel => [
	"https://git.ustc.edu.cn/qbdeng2025/ibm-lab-tokenworks-plugins/-/raw/main/mother/" + channel + ".json",
	"https://raw.githubusercontent.com/cyx1874cyx/ibm-lab-tokenworks-plugins/main/mother/" + channel + ".json"
];

/** Stable JSON for signing: object keys are sorted at every level. */
export function stableStringify(value) {
	if (value === null || typeof value !== "object") return JSON.stringify(value);
	if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
	return "{" + Object.keys(value).sort()
		.map(key => JSON.stringify(key) + ":" + stableStringify(value[key]))
		.join(",") + "}";
}

/** The signed body excludes signature metadata itself. */
export function signatureBody(catalog) {
	const { signature, signatureAlgorithm, ...body } = catalog ?? {};
	return body;
}

/** Verify an optional Ed25519 catalog signature. A configured public key makes signing mandatory. */
export function verifyCatalogSignature(catalog, publicKey) {
	const signature = typeof catalog?.signature === "string" ? catalog.signature.trim() : "";
	if (!signature) {
		if (typeof publicKey === "string" && publicKey.trim()) throw new Error("已配置更新目录公钥，但目录未签名");
		return { signed: false, algorithm: null };
	}
	if (typeof publicKey !== "string" || !publicKey.trim()) throw new Error("更新目录带有签名，但未配置公钥");
	const algorithm = catalog.signatureAlgorithm ?? "ed25519";
	if (algorithm !== "ed25519") throw new Error("不支持的更新目录签名算法：" + algorithm);
	const ok = verifySignature(null, Buffer.from(stableStringify(signatureBody(catalog)), "utf8"), publicKey, Buffer.from(signature, "base64"));
	if (!ok) throw new Error("更新目录签名校验失败");
	return { signed: true, algorithm };
}

export function catalogLocations({ home, channel = DEFAULT_CHANNEL, explicitChannel = false } = {}) {
	const configured = process.env.IBM_LAB_MOTHER_CATALOG;
	if (configured && !explicitChannel) return [configured];
	const resolvedChannel = !explicitChannel && process.env.IBM_LAB_MOTHER_CATALOG_CHANNEL
		? normalizeMotherChannel(process.env.IBM_LAB_MOTHER_CATALOG_CHANNEL)
		: normalizeMotherChannel(channel);
	const locations = [];
	if (home) {
		locations.push(resolve(home, "lab-agent", `mother.${resolvedChannel}.catalog.json`));
		if (!explicitChannel) locations.push(resolve(home, "lab-agent", "mother.catalog.json"));
	}
	locations.push(...RELEASE_CATALOGS(resolvedChannel));
	return locations;
}

export async function readMotherCatalog({ home, channel = DEFAULT_CHANNEL, explicitChannel = false, publicKey, catalog, fetchImpl = fetch } = {}) {
	const failures = [];
	const locations = catalog ? [catalog] : catalogLocations({ home, channel, explicitChannel });
	for (const location of locations) {
		try {
			return await loadMotherCatalog(location, fetchImpl, publicKey);
		} catch (error) {
			failures.push(location + " (" + (error?.message ?? String(error)) + ")");
		}
	}
	throw new Error("无法读取母插件更新目录：" + failures.join("；"));
}

export async function loadMotherCatalog(location, fetchImpl = fetch, publicKey) {
	const remote = /^https:\/\//i.test(location);
	let body;
	if (remote) {
		const response = await fetchImpl(location, { cache: "no-store", signal: AbortSignal.timeout(8000) });
		if (!response.ok) throw new Error("HTTP " + response.status);
		body = await response.text();
	} else {
		if (/^https?:\/\//i.test(location)) throw new Error("远程更新目录必须使用 HTTPS");
		body = await readFile(location, "utf8");
	}
	const raw = JSON.parse(body.replace(/^\uFEFF/, ""));
	// The signature covers the catalog as written, before relative URLs are made absolute.
	verifyCatalogSignature(raw, publicKey);
	return normalizeCatalog(raw, location, remote);
}

export function normalizeCatalog(catalog, location, remote = /^https:\/\//i.test(location)) {
	if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) throw new Error("无效的母插件目录");
	if (catalog.schema !== MOTHER_CATALOG_SCHEMA) throw new Error("不支持的母插件目录版本");
	if (catalog.package !== MOTHER_PACKAGE) throw new Error("母插件包名不匹配");
	if (!semver.valid(catalog.version)) throw new Error("无效的母插件版本");
	if (catalog.host !== undefined) {
		if (!catalog.host || typeof catalog.host !== "object") throw new Error("无效的宿主兼容范围");
		for (const key of ["min", "max"]) if (catalog.host[key] !== undefined && !semver.valid(catalog.host[key])) throw new Error("无效的宿主兼容版本：" + key);
	}
	if (catalog.modes !== undefined) {
		if (!catalog.modes || typeof catalog.modes !== "object" || Array.isArray(catalog.modes)) throw new Error("无效的安装形态列表");
		for (const [mode, value] of Object.entries(catalog.modes)) {
			if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("无效的安装形态：" + mode);
			value.artifacts = normalizeArtifacts(value.artifacts, location, remote, mode);
		}
	}
	if (catalog.extension !== undefined) {
		if (!semver.valid(catalog.extension.version)) throw new Error("无效的浏览器扩展版本");
		catalog.extension.artifacts = normalizeArtifacts(catalog.extension.artifacts, location, remote, "extension");
	}
	if (!catalog.modes?.profile?.artifacts?.length && !catalog.modes?.desktop?.artifacts?.length && !catalog.extension?.artifacts?.length) throw new Error("母插件目录没有可下载的产物");
	if (catalog.rollbackTo !== undefined && !semver.valid(catalog.rollbackTo)) throw new Error("无效的回滚版本");
	if (catalog.baseRc !== undefined && !semver.valid(catalog.baseRc)) throw new Error("无效的基准 RC 版本");
	return catalog;
}

function normalizeArtifacts(artifacts, location, remote, label) {
	if (!Array.isArray(artifacts) || !artifacts.length) throw new Error(label + " 缺少下载产物");
	return artifacts.map((entry, index) => {
		if (!entry || typeof entry !== "object") throw new Error(label + " 产物格式无效");
		if (typeof entry.url !== "string" || !entry.url.trim()) throw new Error(label + " 产物地址为空");
		const target = remote
			? new URL(entry.url, location).href
			: /^https?:\/\//i.test(entry.url) ? entry.url : resolve(dirname(location), entry.url);
		if (remote && !target.startsWith("https://")) throw new Error(label + " 远程产物必须使用 HTTPS");
		if (typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(entry.sha256)) throw new Error(label + " 产物缺少 SHA-256");
		if (!Number.isSafeInteger(entry.size) || entry.size <= 0) throw new Error(label + " 产物缺少有效大小");
		return { ...entry, id: entry.id ?? label + "-" + (index + 1), url: target, sha256: entry.sha256.toLowerCase() };
	});
}

export function selectArtifact(catalog, mode) {
	return catalog?.modes?.[mode]?.artifacts?.[0] ?? null;
}

/** Decide whether the catalog offers a newer, compatible artifact for this installation mode. */
export function evaluateUpdate({ catalog, currentVersion, hostVersion, mode = "profile", baseRcVersion = null }) {
	const current = semver.valid(currentVersion);
	const available = semver.valid(catalog?.version);
	const catalogChannel = normalizeMotherChannel(catalog?.channel, inferMotherChannel(available));
	const currentChannel = inferMotherChannel(current, catalogChannel);
	let hasNewer = false;
	if (current && available && available !== current) {
		if (currentChannel === catalogChannel) {
			hasNewer = semver.gt(available, current);
		} else {
			const coreCmp = compareCoreVersion(available, current);
			if (coreCmp > 0) {
				hasNewer = true;
			} else if (coreCmp === 0) {
				const availablePre = semver.prerelease(available) ?? [];
				const currentPre = semver.prerelease(current) ?? [];
				if (availablePre.length === 0 && currentPre.length > 0) {
					hasNewer = true;
				} else if (currentChannel === "rc" && catalogChannel === "preview") {
					const baseRc = semver.valid(catalog?.baseRc);
					hasNewer = Boolean(baseRc && semver.gte(baseRc, current));
				} else if (currentChannel === "preview" && catalogChannel === "rc") {
					const baseRc = semver.valid(baseRcVersion);
					hasNewer = Boolean(baseRc && semver.gt(available, baseRc));
				}
			}
		}
	}
	const hostCompatible = hostVersion && catalog?.host
		? (!catalog.host.min || semver.gte(hostVersion, catalog.host.min)) && (!catalog.host.max || semver.lte(hostVersion, catalog.host.max))
		: null;
	const artifact = selectArtifact(catalog, mode);
	const updateAvailable = Boolean(hasNewer && hostCompatible !== false && artifact);
	const switchable = Boolean(current && available && available !== current && currentChannel !== catalogChannel && hostCompatible !== false && artifact);
	const reason = !hasNewer ? "latest" : hostCompatible === false ? "host-incompatible" : !artifact ? "artifact-missing" : "available";
	return {
		currentVersion: currentVersion ?? null,
		availableVersion: catalog?.version ?? null,
		hasNewer,
		hostCompatible,
		artifact,
		updateAvailable,
		switchable,
		reason,
		mandatory: catalog?.mandatory === true,
		channel: catalogChannel,
		baseRc: semver.valid(catalog?.baseRc) ?? null,
		notes: typeof catalog?.notes === "string" ? catalog.notes : null,
		publishedAt: typeof catalog?.publishedAt === "string" ? catalog.publishedAt : null
	};
}

export async function hashFile(path) {
	const hash = createHash("sha256");
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest("hex");
}

/** Verify a downloaded artifact before it is extracted or executed. */
export async function verifyArtifactFile(path, artifact) {
	const info = await stat(path);
	if (!info.isFile()) throw new Error("更新产物不是文件");
	if (artifact.size !== undefined && info.size !== artifact.size) throw new Error("更新产物大小不匹配");
	const digest = await hashFile(path);
	if (artifact.sha256 && digest !== artifact.sha256.toLowerCase()) throw new Error("更新产物 SHA-256 不匹配");
	return { size: info.size, sha256: digest };
}

export async function readPackageManifest(directory) {
	const manifest = JSON.parse(await readFile(resolve(directory, "package.json"), "utf8"));
	if (typeof manifest.name !== "string" || typeof manifest.version !== "string") throw new Error("package.json 缺少 name/version");
	return manifest;
}

/** Add the bundle to dsh.profile.bundles so DSH activates it on the next start. */
export function ensureBundleSelected(manifest, packageName = MOTHER_PACKAGE) {
	const next = structuredClone(manifest);
	next.dsh ??= {};
	next.dsh.profile ??= {};
	const bundles = Array.isArray(next.dsh.profile.bundles) ? [...next.dsh.profile.bundles] : [];
	const changed = !bundles.includes(packageName);
	if (changed) bundles.push(packageName);
	next.dsh.profile.bundles = bundles;
	return { manifest: next, changed };
}