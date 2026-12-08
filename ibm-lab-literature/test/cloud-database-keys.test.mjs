import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LabCloudDatabaseKeysClient } from "../lib/lab-cloud-keys.js";
import {
	getDatabaseKeys,
	getDatabaseKeysPublic,
	resolveScopusKey,
	resolveWosKey,
	saveDatabaseKey
} from "../lib/search-tasks-core.js";

function makeFakeCtx({ account = { state: "connected", userName: "张三" }, claims = { sub: "sub-1", email: "zhangsan@mail.ustc.edu.cn" } } = {}) {
	const listeners = new Map();
	let currentAccount = account;
	let currentClaims = claims;
	return {
		ctx: {
			get(name) {
				if (name !== "oidcAccounts") return null;
				return {
					async status() { return currentAccount; },
					async identityToken() {
						if (!currentClaims) return null;
						const payload = Buffer.from(JSON.stringify(currentClaims)).toString("base64url");
						return { token: `hdr.${payload}.sig` };
					}
				};
			},
			on(event, fn) {
				const list = listeners.get(event) || [];
				list.push(fn);
				listeners.set(event, list);
				return () => {};
			}
		},
		setAccount(nextAccount, nextClaims) {
			currentAccount = nextAccount;
			currentClaims = nextClaims;
			for (const fn of listeners.get("oidc/accounts-changed") || []) fn({ profileID: "ustc" });
		}
	};
}

test("云端数据库 Key 自动授权：白名单命中、内存缓存、账号切换失效", async () => {
	const { ctx, setAccount } = makeFakeCtx();
	const requests = [];
	const fetchImpl = async (url, init) => {
		requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
		if (url.endsWith("/auth/match")) {
			const body = JSON.parse(init.body);
			if (body.email === "zhangsan@mail.ustc.edu.cn") {
				return {
					ok: true,
					status: 200,
					text: async () => JSON.stringify({ matched: true, labName: "测试实验室", role: "member", accessToken: "v1.tok.sig" })
				};
			}
			return {
				ok: true,
				status: 200,
				text: async () => JSON.stringify({ matched: false, labName: "测试实验室", message: "当前账号不在白名单" })
			};
		}
		if (url.endsWith("/database-keys")) {
			assert.equal(init.headers.Authorization, "Bearer v1.tok.sig");
			return {
				ok: true,
				status: 200,
				text: async () => JSON.stringify({
					labName: "测试实验室",
					keys: { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret", unknown_db: "ignored" }
				})
			};
		}
		throw new Error(`unexpected url: ${url}`);
	};

	const client = new LabCloudDatabaseKeysClient(ctx, { endpoint: "http://127.0.0.1:18760", fetchImpl });
	const first = await client.fetchAuthorizedKeys();
	assert.equal(first.status, "authorized");
	assert.equal(first.matched, true);
	assert.deepEqual(first.keys, { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret" });
	assert.deepEqual(first.authorizedIds, ["scopus", "wos"]);
	assert.equal(requests.length, 2);

	// 命中缓存不再发请求
	const second = await client.fetchAuthorizedKeys();
	assert.deepEqual(second.keys, first.keys);
	assert.equal(requests.length, 2);

	// 切换为未授权账号立即清空缓存
	setAccount({ state: "connected", userName: "路人" }, { sub: "sub-2", email: "other@mail.ustc.edu.cn" });
	const third = await client.fetchAuthorizedKeys();
	assert.equal(third.status, "not-matched");
	assert.equal(third.matched, false);
	assert.deepEqual(third.keys, {});

	// 退出登录返回未登录
	setAccount({ state: "disconnected" }, null);
	const fourth = await client.fetchAuthorizedKeys();
	assert.equal(fourth.status, "unauthenticated");
	assert.deepEqual(fourth.keys, {});
});

test("本地手动 Key 优先于云端授权 Key，且 getDatabaseKeysPublic 不泄露云端 Key 原文", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-lit-cloud-keys-"));
	try {
		const { ctx } = makeFakeCtx();
		const cloudClient = new LabCloudDatabaseKeysClient(ctx, {
			endpoint: "http://127.0.0.1:18760",
			fetchImpl: async (url) => ({
				ok: true,
				status: 200,
				text: async () => JSON.stringify(
					url.endsWith("/auth/match")
						? { matched: true, labName: "iBM Lab", accessToken: "v1.tok.sig" }
						: { labName: "iBM Lab", keys: { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret" } }
				)
			})
		});
		const core = {
			projectsRoot: join(dir, "projects"),
			ctx,
			async ensureProjectWorkspace(id) { return { path: join(dir, "projects", id) }; }
		};

		// 默认自动生效云端 Key，但 public 视图不暴露原文
		const merged1 = await getDatabaseKeys(core, "proj-1", { cloudClient });
		assert.equal(merged1.keys.scopus, "cloud-scopus-secret");
		assert.equal(merged1.keys.wos, "cloud-wos-secret");
		assert.deepEqual(merged1.cloudAuthorized, ["scopus", "wos"]);

		const pub1 = await getDatabaseKeysPublic(core, "proj-1", { cloudClient });
		assert.equal(pub1.keys.scopus, "");
		assert.equal(pub1.keys.wos, "");
		assert.deepEqual(pub1.cloudAuthorized, ["scopus", "wos"]);
		assert.equal(pub1.cloud.matched, true);

		// 本地保存个人 Key 后覆盖对应数据库，其余继续使用云端授权
		await saveDatabaseKey(core, "proj-1", "scopus", "personal-scopus-key");
		const merged2 = await getDatabaseKeys(core, "proj-1", { cloudClient });
		assert.equal(merged2.keys.scopus, "personal-scopus-key");
		assert.equal(merged2.keys.wos, "cloud-wos-secret");

		const pub2 = await getDatabaseKeysPublic(core, "proj-1", { cloudClient });
		assert.equal(pub2.keys.scopus, "personal-scopus-key");
		assert.equal(pub2.keys.wos, "");

		// 清空个人 Key 后自动回退到云端授权 Key
		await saveDatabaseKey(core, "proj-1", "scopus", "");
		const merged3 = await getDatabaseKeys(core, "proj-1", { cloudClient });
		assert.equal(merged3.keys.scopus, "cloud-scopus-secret");

		// 确认 resolveScopusKey / resolveWosKey 不依赖环境变量时也正常工作（用空 ctx 验无回归）
		const offlineCore = {
			projectsRoot: join(dir, "projects"),
			async ensureProjectWorkspace(id) { return { path: join(dir, "projects", id) }; }
		};
		assert.equal(await resolveScopusKey(offlineCore, "proj-1"), "");
		assert.equal(await resolveWosKey(offlineCore, "proj-1"), "");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
