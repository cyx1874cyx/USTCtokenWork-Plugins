import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { getCloudKeysClient, LabCloudDatabaseKeysClient } from "../lib/lab-cloud-keys.js";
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

test("云端数据库 Key 自动授权：直传 OIDC ID Token、内存缓存、账号切换失效", async () => {
	const { ctx, setAccount } = makeFakeCtx();
	const requests = [];
	const fetchImpl = async (url, init) => {
		requests.push({ url, headers: init.headers });
		assert.ok(url.endsWith("/database-keys"), "应直接携带 OIDC ID Token 请求 /database-keys");
		const authHeader = String(init.headers.Authorization || "");
		assert.ok(authHeader.startsWith("Bearer hdr."));
		const claims = JSON.parse(Buffer.from(authHeader.slice(7).split(".")[1], "base64url").toString("utf8"));
		if (claims.email === "zhangsan@mail.ustc.edu.cn") {
			return {
				ok: true,
				status: 200,
				text: async () => JSON.stringify({
					labName: "测试实验室",
					keys: { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret", unknown_db: "ignored" }
				})
			};
		}
		return {
			ok: false,
			status: 403,
			text: async () => JSON.stringify({ error: "当前账号不在实验室成员名单中" })
		};
	};

	const client = new LabCloudDatabaseKeysClient(ctx, { endpoint: "http://127.0.0.1:18760", fetchImpl });
	const first = await client.fetchAuthorizedKeys();
	assert.equal(first.status, "authorized");
	assert.equal(first.matched, true);
	assert.deepEqual(first.keys, { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret" });
	assert.deepEqual(first.authorizedIds, ["scopus", "wos"]);
	assert.equal(requests.length, 1);

	// 命中缓存不再发请求
	const second = await client.fetchAuthorizedKeys();
	assert.deepEqual(second.keys, first.keys);
	assert.equal(requests.length, 1);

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

test("宿主未暴露 identityToken 时自动经 authorizedFetch UserInfo + /auth/match 获取授权 Key", async () => {
	const ctx = {
		get(name) {
			if (name !== "oidcAccounts") return null;
			return {
				async status() { return { state: "connected", userName: "张三" }; },
				async identityToken() { throw Object.assign(new Error("unavailable"), { code: "oidc_identity_token_unavailable" }); },
				async authorizedFetch() {
					return { ok: true, async json() { return { sub: "sub-zhang", email: "zhangsan@mail.ustc.edu.cn", name: "张三" }; } };
				}
			};
		},
		on() { return () => {}; }
	};
	const called = [];
	const client = new LabCloudDatabaseKeysClient(ctx, {
		endpoint: "http://127.0.0.1:18760",
		fetchImpl: async (url, init) => {
			called.push(url);
			if (url.endsWith("/auth/match")) {
				const body = JSON.parse(init.body);
				assert.equal(body.email, "zhangsan@mail.ustc.edu.cn");
				return { ok: true, status: 200, text: async () => JSON.stringify({ matched: true, labName: "iBM Lab", accessToken: "v1.match.tok" }) };
			}
			if (url.endsWith("/database-keys")) {
				assert.equal(init.headers.Authorization, "Bearer v1.match.tok");
				return { ok: true, status: 200, text: async () => JSON.stringify({ labName: "iBM Lab", keys: { scopus: "match-scopus-key" } }) };
			}
			throw new Error("unexpected " + url);
		}
	});
	const res = await client.fetchAuthorizedKeys();
	assert.equal(res.status, "authorized");
	assert.equal(res.matched, true);
	assert.deepEqual(res.keys, { scopus: "match-scopus-key" });
	assert.equal(called.length, 2);
});

test("并发调用 fetchAuthorizedKeys 与子 ctx 复用同一个实例，避免请求风暴触发 429", async () => {
	let statusCalls = 0;
	const rootCtx = {
		get(name) {
			if (name !== "oidcAccounts") return null;
			return {
				async status() {
					statusCalls += 1;
					await new Promise((r) => setTimeout(r, 25));
					return { state: "connected", userName: "张三" };
				},
				async identityToken() { throw new Error("unavailable"); },
				async authorizedFetch() {
					await new Promise((r) => setTimeout(r, 25));
					return { ok: true, async json() { return { sub: "sub-zhang", email: "zhangsan@mail.ustc.edu.cn", name: "张三" }; } };
				}
			};
		},
		on() { return () => {}; }
	};
	const childA = { root: rootCtx, get: rootCtx.get, on: rootCtx.on };
	const childB = { root: rootCtx, get: rootCtx.get, on: rootCtx.on };
	assert.equal(getCloudKeysClient(childA), getCloudKeysClient(childB));

	let httpCalls = 0;
	const client = new LabCloudDatabaseKeysClient(rootCtx, {
		endpoint: "http://127.0.0.1:18760",
		fetchImpl: async (url) => {
			httpCalls += 1;
			await new Promise((r) => setTimeout(r, 15));
			if (url.endsWith("/auth/match")) {
				return { ok: true, status: 200, text: async () => JSON.stringify({ matched: true, labName: "iBM Lab", accessToken: "v1.tok" }) };
			}
			return { ok: true, status: 200, text: async () => JSON.stringify({ labName: "iBM Lab", keys: { scopus: "k1" } }) };
		}
	});
	const results = await Promise.all(Array.from({ length: 20 }, () => client.fetchAuthorizedKeys()));
	assert.equal(results.length, 20);
	for (const r of results) {
		assert.equal(r.status, "authorized");
		assert.equal(r.keys.scopus, "k1");
	}
	assert.equal(statusCalls, 1, "20 次并发只应查询一次 OIDC 状态");
	assert.equal(httpCalls, 2, "20 次并发只应发送一次 /auth/match + 一次 /database-keys");
});

test("本地手动 Key 优先于云端授权 Key，且 getDatabaseKeysPublic 不泄露云端 Key 原文", async () => {
	const dir = mkdtempSync(join(tmpdir(), "ibm-lit-cloud-keys-"));
	try {
		const { ctx } = makeFakeCtx();
		const cloudClient = new LabCloudDatabaseKeysClient(ctx, {
			endpoint: "http://127.0.0.1:18760",
			fetchImpl: async () => ({
				ok: true,
				status: 200,
				text: async () => JSON.stringify({ labName: "iBM Lab", keys: { scopus: "cloud-scopus-secret", wos: "cloud-wos-secret" } })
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
