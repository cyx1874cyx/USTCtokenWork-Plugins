import contextlib
import io
import json
import sys
import tempfile
import threading
import types
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import app  # noqa: E402
import manage  # noqa: E402


def write_json(path, data):
    Path(path).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


class ServerHarness:
    def __init__(self, root, allowlist=None, inventory=None, static_token="", inventory_name="inventory.csv", jwks_fetcher=None, oidc_audience=None, allow_match_db_keys=None, db_keys_access_code=None):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        (self.root / "data").mkdir(exist_ok=True)
        cfg = {
            "labName": "测试库存",
            "bind": "127.0.0.1",
            "port": 0,
            "sessionTtlSeconds": 600,
            "sessionSecret": "x" * 48,
            "staticToken": static_token,
            "allowOrigins": ["*"],
            "rateLimitPerMinute": 1000,
            "allowlistFile": "allowlist.json",
            "inventoryFile": "data/" + inventory_name,
        }
        if oidc_audience is not None:
            cfg["oidcAudience"] = oidc_audience
        if allow_match_db_keys is not None:
            cfg["allowMatchTokenForDatabaseKeys"] = allow_match_db_keys
        if db_keys_access_code is not None:
            cfg["databaseKeysAccessCode"] = db_keys_access_code
        write_json(self.root / "config.json", cfg)
        write_json(self.root / "allowlist.json", {"members": allowlist or []})
        (self.root / "data" / inventory_name).write_text(
            inventory
            or "名称,规格,CAS,数量,存放位置\n无水乙醇,AR 500mL,64-17-5,3 瓶,防爆柜-1层\n丙酮,HPLC 1L,67-64-1,1 瓶,通风柜-A\n",
            encoding="utf-8-sig",
        )
        self.config = app.Config(self.root / "config.json")
        self.httpd = app.build_server(self.config, jwks_fetcher=jwks_fetcher)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def url(self, path):
        return "http://127.0.0.1:%d%s" % (self.port, path)

    def request(self, method, path, body=None, headers=None):
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(self.url(path), data=data, method=method, headers=headers or {})
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                raw = response.read().decode("utf-8")
                return response.status, (json.loads(raw) if raw else {}), dict(response.headers)
        except urllib.error.HTTPError as error:
            raw = error.read().decode("utf-8")
            return error.code, (json.loads(raw) if raw else {}), dict(error.headers)

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class CloudApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.harness = ServerHarness(self.tmp.name, allowlist=[
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang", "role": "admin"},
            {"name": "李四", "email": "lisi@mail.ustc.edu.cn", "sub": "sub-li", "role": "member"},
        ])

    def tearDown(self):
        self.harness.close()
        self.tmp.cleanup()

    def test_healthz(self):
        status, payload, _ = self.harness.request("GET", "/healthz")
        self.assertEqual(status, 200)
        self.assertTrue(payload["ok"])

    def test_match_and_search(self):
        status, payload, _ = self.harness.request("POST", "/auth/match", {"provider": "ustc", "email": "ZhangSan@mail.ustc.edu.cn"})
        self.assertEqual(status, 200)
        self.assertTrue(payload["matched"])
        self.assertEqual(payload["role"], "admin")
        token = payload["accessToken"]
        self.assertTrue(token)

        headers = {"Authorization": "Bearer " + token}
        status, result, _ = self.harness.request("POST", "/search", {"query": "乙醇"}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["records"][0]["title"], "无水乙醇")
        self.assertEqual(result["records"][0]["location"], "防爆柜-1层")
        self.assertEqual(result["records"][0]["badges"], [{"label": "CAS", "value": "64-17-5"}])

        status, result, _ = self.harness.request("POST", "/search", {"filters": {"存放位置": "通风柜-A"}}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["records"][0]["title"], "丙酮")

        status, result, _ = self.harness.request("POST", "/search", {"offset": 1, "limit": 1}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 2)
        self.assertEqual(len(result["records"]), 1)
        self.assertEqual(len(result["records"][0]["fields"]), 5)

    def test_stock_level_semantics_and_filter(self):
        inventory = (
            "名称,数量,用完,存放位置\n"
            "A,0 瓶,,柜A\n"
            "B,1 瓶,,柜B\n"
            "C,5 瓶,,柜C\n"
            "D,充足,,柜D\n"
            "E,已用完,,柜E\n"
            "F,1,,柜F\n"
            "G,3,1,柜G\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            harness = ServerHarness(tmp, allowlist=[{"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"}], inventory=inventory)
            try:
                status, payload, _ = harness.request("POST", "/auth/match", {"provider": "ustc", "email": "zhangsan@mail.ustc.edu.cn"})
                self.assertEqual(status, 200)
                headers = {"Authorization": "Bearer " + payload["accessToken"]}
                status, result, _ = harness.request("POST", "/search", {}, headers)
                self.assertEqual(status, 200)
                levels = {row["title"]: row["stockLevel"] for row in result["records"]}
                self.assertEqual(levels, {
                    "A": "empty", "B": "low", "C": "normal", "D": "unknown", "E": "empty", "F": "low", "G": "empty"
                })
                status, empty, _ = harness.request("POST", "/search", {"stockLevel": "empty"}, headers)
                self.assertEqual(status, 200)
                self.assertEqual({row["title"] for row in empty["records"]}, {"A", "E", "G"})
                status, low, _ = harness.request("POST", "/search", {"stockLevel": "low"}, headers)
                self.assertEqual({row["title"] for row in low["records"]}, {"B", "F"})
            finally:
                harness.close()

    def test_stock_level_distinguishes_spec_and_boolean_flags(self):
        inventory = (
            "名称,规格,数量,已用完,存放位置\n"
            "H,500mL,0,,柜H\n"
            "I,500mL,,,柜I\n"
            "J,1mL,1,,柜J\n"
            "K,5mL,5,0,柜K\n"
            "L,,5,1,柜L\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            harness = ServerHarness(tmp, allowlist=[{"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"}], inventory=inventory)
            try:
                _, payload, _ = harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
                headers = {"Authorization": "Bearer " + payload["accessToken"]}
                status, result, _ = harness.request("POST", "/search", {}, headers)
                self.assertEqual(status, 200)
                levels = {row["title"]: row["stockLevel"] for row in result["records"]}
                self.assertEqual(levels, {
                    "H": "empty", "I": "unknown", "J": "low", "K": "normal", "L": "empty"
                })
                status, empty, _ = harness.request("POST", "/search", {"stockLevel": "empty"}, headers)
                self.assertEqual({row["title"] for row in empty["records"]}, {"H", "L"})
                status, low, _ = harness.request("POST", "/search", {"stockLevel": "low"}, headers)
                self.assertEqual({row["title"] for row in low["records"]}, {"J"})
            finally:
                harness.close()

    def test_search_requires_token(self):
        status, payload, _ = self.harness.request("POST", "/search", {})
        self.assertEqual(status, 401)

    def test_tampered_token_rejected(self):
        _, match, _ = self.harness.request("POST", "/auth/match", {"userName": "张三"})
        token = match["accessToken"]
        head, body, signature = token.split(".")
        forged = ".".join([head, body, signature[:-2] + ("AA" if signature[-2:] != "AA" else "BB")])
        status, _, _ = self.harness.request("POST", "/search", {}, {"Authorization": "Bearer " + forged})
        self.assertEqual(status, 401)

    def test_unknown_identity_denied(self):
        status, payload, _ = self.harness.request("POST", "/auth/match", {"email": "stranger@mail.ustc.edu.cn"})
        self.assertEqual(status, 200)
        self.assertFalse(payload["matched"])
        self.assertIn("名单", payload["message"])

    def test_name_match_requires_unique(self):
        harness = ServerHarness(Path(self.tmp.name) / "dup", allowlist=[
            {"name": "王五", "email": "w1@mail.ustc.edu.cn"},
            {"name": "王五", "email": "w2@mail.ustc.edu.cn"},
        ])
        try:
            status, payload, _ = harness.request("POST", "/auth/match", {"userName": "王五"})
            self.assertEqual(status, 200)
            self.assertFalse(payload["matched"])
            status, payload, _ = harness.request("POST", "/auth/match", {"email": "w2@mail.ustc.edu.cn"})
            self.assertTrue(payload["matched"])
        finally:
            harness.close()

    def test_empty_allowlist_message(self):
        harness = ServerHarness(Path(self.tmp.name) / "empty", allowlist=[])
        try:
            status, payload, _ = harness.request("POST", "/auth/match", {"userName": "张三"})
            self.assertEqual(status, 200)
            self.assertFalse(payload["matched"])
            self.assertIn("尚未配置", payload["message"])
        finally:
            harness.close()

    def test_static_token_requirement(self):
        harness = ServerHarness(Path(self.tmp.name) / "static", allowlist=[
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"},
        ], static_token="shared-secret-123456")
        try:
            status, payload, _ = harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
            self.assertEqual(status, 200)
            self.assertFalse(payload["matched"])
            status, payload, _ = harness.request(
                "POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"},
                {"Authorization": "Bearer shared-secret-123456"},
            )
            self.assertTrue(payload["matched"])
            status, _, _ = harness.request(
                "POST", "/search", {"userName": "张三", "email": "zhangsan@mail.ustc.edu.cn"},
                {"Authorization": "Bearer shared-secret-123456"},
            )
            self.assertEqual(status, 200)
        finally:
            harness.close()

    def test_revoked_member_token_rejected(self):
        _, match, _ = self.harness.request("POST", "/auth/match", {"email": "lisi@mail.ustc.edu.cn"})
        token = match["accessToken"]
        write_json(self.harness.root / "allowlist.json", {"members": [
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang", "role": "admin"},
        ]})
        status, _, _ = self.harness.request("POST", "/search", {}, {"Authorization": "Bearer " + token})
        self.assertEqual(status, 403)

    def test_allowlist_failure_fails_closed(self):
        _, match, _ = self.harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
        token = match["accessToken"]
        (self.harness.root / "allowlist.json").unlink()
        status, payload, _ = self.harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
        self.assertEqual(status, 200)
        self.assertFalse(payload["matched"])
        status, _, _ = self.harness.request("POST", "/search", {}, {"Authorization": "Bearer " + token})
        self.assertEqual(status, 403)

    def test_ids_accept_stable_keys_and_empty_list(self):
        _, match, _ = self.harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
        headers = {"Authorization": "Bearer " + match["accessToken"]}
        status, all_records, _ = self.harness.request("POST", "/search", {}, headers)
        ethanol = next(record for record in all_records["records"] if record["title"] == "无水乙醇")
        self.assertTrue(ethanol["stableKey"].startswith("cloud:"))
        self.assertNotIn("row-", ethanol["stableKey"])
        status, result, _ = self.harness.request("POST", "/search", {"ids": [ethanol["stableKey"]]}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["records"][0]["title"], "无水乙醇")
        self.assertTrue(ethanol["legacyStableKey"].startswith("cloud:"))
        status, result, _ = self.harness.request("POST", "/search", {"ids": [ethanol["legacyStableKey"]]}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 1)
        self.assertEqual(result["records"][0]["title"], "无水乙醇")
        status, result, _ = self.harness.request("POST", "/search", {"ids": []}, headers)
        self.assertEqual(status, 200)
        self.assertEqual(result["total"], 0)

    def test_stable_key_survives_row_reorder(self):
        _, match, _ = self.harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
        headers = {"Authorization": "Bearer " + match["accessToken"]}
        _, before, _ = self.harness.request("POST", "/search", {"query": "乙醇"}, headers)
        key_before = before["records"][0]["stableKey"]
        self.harness.config.inventory_file.write_text(
            "名称,规格,CAS,数量,存放位置\n甲醇,HPLC 1L,67-56-1,2 瓶,通风柜-B\n"
            "无水乙醇,AR 500mL,64-17-5,3 瓶,防爆柜-1层\n丙酮,HPLC 1L,67-64-1,1 瓶,通风柜-A\n",
            encoding="utf-8-sig",
        )
        _, after, _ = self.harness.request("POST", "/search", {"query": "乙醇"}, headers)
        self.assertEqual(after["records"][0]["stableKey"], key_before)

    def test_removed_member_not_revived_by_shared_name(self):
        harness = ServerHarness(Path(self.tmp.name) / "shared-name", allowlist=[
            {"name": "王五", "email": "w1@mail.ustc.edu.cn"},
            {"name": "王五", "email": "w2@mail.ustc.edu.cn"},
        ])
        try:
            _, match, _ = harness.request("POST", "/auth/match", {"email": "w1@mail.ustc.edu.cn"})
            token = match["accessToken"]
            write_json(harness.root / "allowlist.json", {"members": [
                {"name": "王五", "email": "w2@mail.ustc.edu.cn"},
            ]})
            status, _, _ = harness.request("POST", "/search", {}, {"Authorization": "Bearer " + token})
            self.assertEqual(status, 403)
        finally:
            harness.close()

    def test_gid_is_not_a_credential(self):
        harness = ServerHarness(Path(self.tmp.name) / "gid", allowlist=[
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"},
        ])
        try:
            status, payload, _ = harness.request("POST", "/auth/match", {"gid": "PB21000002"})
            self.assertEqual(status, 200)
            self.assertFalse(payload["matched"])
        finally:
            harness.close()

    def test_filter_columns_skip_high_cardinality(self):
        root = Path(self.tmp.name) / "filters"
        root.mkdir()
        records = [
            {
                "名称": "试剂%d" % i,
                "编号": "id-%d" % i,
                "类别": "化学试剂" if i % 2 else "生物试剂",
                "存放位置": "柜A" if i < 30 else "柜B",
                "品牌": "品牌A" if i % 2 else "品牌B",
                "规格": "%dml" % i,
            }
            for i in range(60)
        ]
        write_json(root / "inventory.json", {"records": records})
        _, filters, _ = app.Inventory(root / "inventory.json").load()
        self.assertEqual([item["column"] for item in filters], ["类别", "存放位置", "品牌"])

    def test_session_ttl_never_shorter_than_client_cache(self):
        root = Path(self.tmp.name) / "ttl"
        root.mkdir()
        write_json(root / "config.json", {
            "sessionSecret": "y" * 48,
            "sessionTtlSeconds": 60,
            "allowlistFile": "allowlist.json",
            "inventoryFile": "data/inventory.csv",
        })
        self.assertEqual(app.Config(root / "config.json").session_ttl, 360)

    def test_manage_uses_configured_allowlist(self):
        root = Path(self.tmp.name) / "managed"
        root.mkdir()
        write_json(root / "config.json", {"allowlistFile": "members/actual.json"})
        self.assertEqual(manage.allowlist_path(root), root / "members" / "actual.json")

    def test_manage_check_reports_source_files(self):
        root = Path(self.tmp.name) / "check"
        (root / "data").mkdir(parents=True)
        write_json(root / "config.json", {
            "sessionSecret": "x" * 48,
            "allowlistFile": "allowlist.json",
            "inventoryFile": "data/inventory.json",
        })
        write_json(root / "allowlist.json", {"members": []})
        write_json(root / "data" / "inventory.json", {"records": [
            {"_file": "化学清单.xlsx", "_category": "化学试剂", "名称": "乙醇"},
            {"_file": "细胞清单.xlsx", "_category": "细胞", "名称": "A375"},
        ]})
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            manage.cmd_check(types.SimpleNamespace(dir=str(root)))
        text = output.getvalue()
        self.assertIn("库存条目：2", text)
        self.assertIn("化学清单.xlsx(1)", text)
        self.assertIn("细胞清单.xlsx(1)", text)

    def test_cors_preflight(self):
        status, _, headers = self.harness.request("OPTIONS", "/auth/match", headers={"Origin": "http://localhost"})
        self.assertEqual(status, 204)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "*")
        self.assertIn("Authorization", headers.get("Access-Control-Allow-Headers", ""))

    def test_search_groups_records_by_source_file(self):
        harness = ServerHarness(Path(self.tmp.name) / "sources", allowlist=[
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"},
        ], inventory=json.dumps([
            {"_file": "化学清单.xlsx", "_category": "化学试剂", "名称": "乙醇", "CAS": "64-17-5"},
            {"_file": "化学清单.xlsx", "_category": "化学试剂", "名称": "丙酮", "CAS": "67-64-1"},
            {"_file": "细胞清单.xlsx", "_category": "细胞", "名称": "A375", "存放位置": "液氮罐"},
        ], ensure_ascii=False), inventory_name="inventory.json")
        try:
            _, match, _ = harness.request("POST", "/auth/match", {"userName": "张三"})
            headers = {"Authorization": "Bearer " + match["accessToken"]}
            status, result, _ = harness.request("POST", "/search", {}, headers)
            self.assertEqual(status, 200)
            self.assertEqual(
                [{"label": item["label"], "count": item["count"]} for item in result["sources"]],
                [{"label": "化学清单.xlsx", "count": 2}, {"label": "细胞清单.xlsx", "count": 1}]
            )
            self.assertEqual(result["records"][0]["fileName"], "化学清单.xlsx")
            self.assertEqual(result["records"][0]["sourceLabel"], "化学试剂")
            self.assertNotIn("_file", result["records"][0]["values"])
            self.assertNotIn("_category", result["records"][0]["values"])

            cell_source = result["sources"][1]["id"]
            status, filtered, _ = harness.request("POST", "/search", {"sourceId": cell_source}, headers)
            self.assertEqual(status, 200)
            self.assertEqual(filtered["total"], 1)
            self.assertEqual(filtered["records"][0]["title"], "A375")
            self.assertEqual(filtered["records"][0]["sourceId"], cell_source)
            self.assertNotIn("CAS", [item["column"] for item in filtered["availableFilters"]])
        finally:
            harness.close()

    def test_inventory_reloads_and_supports_json(self):
        harness = ServerHarness(Path(self.tmp.name) / "json", allowlist=[
            {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn"},
        ], inventory=json.dumps([
            {"名称": "乙醚", "CAS": "60-29-7", "数量": "2 瓶", "存放位置": "防爆柜-2层"},
        ], ensure_ascii=False), inventory_name="inventory.json")
        try:
            _, match, _ = harness.request("POST", "/auth/match", {"userName": "张三"})
            status, result, _ = harness.request(
                "POST", "/search", {"query": "乙醚"}, {"Authorization": "Bearer " + match["accessToken"]}
            )
            self.assertEqual(status, 200)
            self.assertEqual(result["total"], 1)
            self.assertEqual(result["records"][0]["badges"], [{"label": "CAS", "value": "60-29-7"}])
        finally:
            harness.close()

    def test_database_keys_requires_allowlist_and_reloads(self):
        import hashlib
        import secrets
        import time

        def is_prime(num, rounds=16):
            if num < 2:
                return False
            for small in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
                if num == small:
                    return True
                if num % small == 0:
                    return False
            d, s = num - 1, 0
            while d % 2 == 0:
                d //= 2
                s += 1
            for _ in range(rounds):
                a = secrets.randbelow(num - 3) + 2
                x = pow(a, d, num)
                if x in (1, num - 1):
                    continue
                for _ in range(s - 1):
                    x = pow(x, 2, num)
                    if x == num - 1:
                        break
                else:
                    return False
            return True

        def gen_prime(bits):
            while True:
                cand = secrets.randbits(bits) | (1 << (bits - 1)) | 1
                if is_prime(cand):
                    return cand

        p, q = gen_prime(1024), gen_prime(1024)
        n, e = p * q, 65537
        d = pow(e, -1, (p - 1) * (q - 1))
        k = (n.bit_length() + 7) // 8
        jwk = {
            "kty": "RSA",
            "use": "sig",
            "alg": "RS256",
            "kid": "test-kid-1",
            "n": app._b64encode(n.to_bytes(k, "big")),
            "e": app._b64encode(e.to_bytes((e.bit_length() + 7) // 8, "big")),
        }

        def sign_oidc(payload, alg="RS256", kid="test-kid-1"):
            header_b64 = app._b64encode(json.dumps({"alg": alg, "typ": "JWT", "kid": kid}, separators=(",", ":")).encode("utf-8"))
            payload_b64 = app._b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
            signing_input = (header_b64 + "." + payload_b64).encode("ascii")
            t = app.DIGEST_INFO_SHA256 + hashlib.sha256(signing_input).digest()
            em = b"\x00\x01" + (b"\xff" * (k - len(t) - 3)) + b"\x00" + t
            sig = pow(int.from_bytes(em, "big"), d, n).to_bytes(k, "big")
            return header_b64 + "." + payload_b64 + "." + app._b64encode(sig)

        # 未配置 oidcAudience 时必须 fail-closed 返回 503
        unconfigured = ServerHarness(
            Path(self.tmp.name) / "dbkeys-no-aud",
            allowlist=[{"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang"}],
            jwks_fetcher=lambda _uri: {"keys": [jwk]},
        )
        try:
            now = int(time.time())
            any_jwt = sign_oidc({"iss": app.DEFAULT_OIDC_ISSUER, "aud": "tokenworks-ustc", "sub": "sub-zhang", "email": "zhangsan@mail.ustc.edu.cn", "iat": now - 10, "exp": now + 600})
            status, _, _ = unconfigured.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + any_jwt})
            self.assertEqual(status, 503)
        finally:
            unconfigured.close()

        harness = ServerHarness(
            Path(self.tmp.name) / "dbkeys",
            allowlist=[
                {"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang", "role": "admin"},
                {"name": "李四", "email": "lisi@mail.ustc.edu.cn", "sub": "sub-li", "role": "member"},
            ],
            jwks_fetcher=lambda _uri: {"keys": [jwk]},
            oidc_audience=["tokenworks-ustc"],
        )
        try:
            # 1. 未带令牌拒绝
            status, _, _ = harness.request("POST", "/database-keys", {})
            self.assertEqual(status, 401)

            # 2. /auth/match 签发的未验签会话令牌不能访问 /database-keys
            _, match, _ = harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
            self.assertTrue(match["matched"])
            status, _, _ = harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + match["accessToken"]})
            self.assertEqual(status, 401)

            # 3. 缺少 aud、错误 aud、过期或篡改的 OIDC JWT 全部拒绝
            now = int(time.time())
            missing_aud_jwt = sign_oidc({"iss": app.DEFAULT_OIDC_ISSUER, "sub": "sub-zhang", "email": "zhangsan@mail.ustc.edu.cn", "iat": now - 10, "exp": now + 600})
            status, _, _ = harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + missing_aud_jwt})
            self.assertEqual(status, 401)

            wrong_aud_jwt = sign_oidc({"iss": app.DEFAULT_OIDC_ISSUER, "aud": "other-ustc-app", "sub": "sub-zhang", "email": "zhangsan@mail.ustc.edu.cn", "iat": now - 10, "exp": now + 600})
            status, _, _ = harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + wrong_aud_jwt})
            self.assertEqual(status, 401)

            expired_jwt = sign_oidc({"iss": app.DEFAULT_OIDC_ISSUER, "aud": "tokenworks-ustc", "sub": "sub-zhang", "email": "zhangsan@mail.ustc.edu.cn", "iat": now - 600, "exp": now - 10})
            status, _, _ = harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + expired_jwt})
            self.assertEqual(status, 401)

            valid_jwt = sign_oidc({"iss": app.DEFAULT_OIDC_ISSUER, "aud": "tokenworks-ustc", "sub": "sub-zhang", "email": "zhangsan@mail.ustc.edu.cn", "iat": now - 10, "exp": now + 600})
            tampered_jwt = valid_jwt[:-4] + ("AAAA" if not valid_jwt.endswith("AAAA") else "BBBB")
            status, _, _ = harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + tampered_jwt})
            self.assertEqual(status, 401)

            # 4. 合法 RS256 OIDC JWT + 白名单成员可拉取，初始为空
            headers = {"Authorization": "Bearer " + valid_jwt}
            status, empty_res, _ = harness.request("POST", "/database-keys", {}, headers)
            self.assertEqual(status, 200)
            self.assertEqual(empty_res["keys"], {})

            # 5. 通过 manage.py 写入共享数据库 Key 后热加载生效，且 list 输出脱敏
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                manage.main(["--dir", str(harness.root), "db-keys", "set", "--database", "scopus", "--key", "secret-scopus-123456"])
                manage.main(["--dir", str(harness.root), "db-keys", "set", "--database", "wos", "--key", "secret-wos-654321"])
                manage.main(["--dir", str(harness.root), "db-keys", "list"])
            output = buf.getvalue()
            self.assertIn("sec...456", output)
            self.assertNotIn("secret-scopus-123456", output)

            status, populated, _ = harness.request("POST", "/database-keys", {}, headers)
            self.assertEqual(status, 200)
            self.assertEqual(populated["keys"], {"scopus": "secret-scopus-123456", "wos": "secret-wos-654321"})

            # 6. 移出白名单后即使 OIDC JWT 仍有效也立刻 403 拒绝
            write_json(harness.root / "allowlist.json", {"members": [{"name": "李四", "email": "lisi@mail.ustc.edu.cn", "sub": "sub-li"}]})
            status, _, _ = harness.request("POST", "/database-keys", {}, headers)
            self.assertEqual(status, 403)

            # 7. manage.py remove 可移除单个 Key
            with contextlib.redirect_stdout(io.StringIO()):
                manage.main(["--dir", str(harness.root), "db-keys", "remove", "--database", "wos"])
            remaining, _ = app.DatabaseKeysStore(harness.root / "database-keys.json").load()
            self.assertEqual(remaining, {"scopus": "secret-scopus-123456"})
        finally:
            harness.close()

        # 8. 开启 allowMatchTokenForDatabaseKeys 且未配置额外授权码时，直接使用与试剂库一致的 /auth/match 白名单令牌授权
        match_plain = ServerHarness(
            Path(self.tmp.name) / "dbkeys-match-plain",
            allowlist=[{"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang"}],
            allow_match_db_keys=True,
        )
        try:
            write_json(match_plain.root / "database-keys.json", {"keys": {"scopus": "lab-scopus-plain"}})
            _, match, _ = match_plain.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
            self.assertTrue(match["matched"])
            status, payload, _ = match_plain.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + match["accessToken"]})
            self.assertEqual(status, 200)
            self.assertEqual(payload["keys"], {"scopus": "lab-scopus-plain"})

            write_json(match_plain.root / "allowlist.json", {"members": []})
            status, _, _ = match_plain.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + match["accessToken"]})
            self.assertEqual(status, 403)
        finally:
            match_plain.close()

        # 9. 可选配置 databaseKeysAccessCode 时，缺少或错误授权码返回 401，正确授权码 + 白名单令牌返回 200，移出白名单返回 403
        match_harness = ServerHarness(
            Path(self.tmp.name) / "dbkeys-match",
            allowlist=[{"name": "张三", "email": "zhangsan@mail.ustc.edu.cn", "sub": "sub-zhang"}],
            allow_match_db_keys=True,
            db_keys_access_code="lab-access-code-123456",
        )
        try:
            write_json(match_harness.root / "database-keys.json", {"keys": {"scopus": "lab-scopus-key"}})
            _, match, _ = match_harness.request("POST", "/auth/match", {"email": "zhangsan@mail.ustc.edu.cn"})
            self.assertTrue(match["matched"])
            status, _, _ = match_harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + match["accessToken"]})
            self.assertEqual(status, 401)

            status, _, _ = match_harness.request("POST", "/database-keys", {}, {"Authorization": "Bearer " + match["accessToken"], "X-Lab-Access-Code": "wrong-code-00000000"})
            self.assertEqual(status, 401)

            auth_headers = {"Authorization": "Bearer " + match["accessToken"], "X-Lab-Access-Code": "lab-access-code-123456"}
            status, payload, _ = match_harness.request("POST", "/database-keys", {}, auth_headers)
            self.assertEqual(status, 200)
            self.assertEqual(payload["keys"], {"scopus": "lab-scopus-key"})

            write_json(match_harness.root / "allowlist.json", {"members": []})
            status, _, _ = match_harness.request("POST", "/database-keys", {}, auth_headers)
            self.assertEqual(status, 403)
        finally:
            match_harness.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
