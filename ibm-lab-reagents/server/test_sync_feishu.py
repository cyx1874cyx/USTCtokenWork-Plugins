#!/usr/bin/env python3
"""Unit tests for sync_feishu_sheets.py."""

import json
import tempfile
import time
import unittest
from pathlib import Path

import app as reagents_app
import sync_feishu_sheets as sync_mod


class FakeFeishuClient:
    def __init__(self):
        self.refresh_calls = 0
        self.wiki_calls = []
        self.sheets_by_token = {}
        self.values_by_sheet = {}

    def refresh_user_token(self, refresh_token):
        self.refresh_calls += 1
        now = int(time.time())
        return {
            "access_token": f"u-refreshed-{self.refresh_calls}",
            "expires_at": now + 7200,
            "refresh_token": f"rt-rotated-{self.refresh_calls}",
            "refresh_expires_at": now + 2592000,
            "scope": "sheets:spreadsheet:readonly offline_access",
            "updated_at": now,
        }

    def resolve_wiki_node(self, wiki_token, access_token):
        self.wiki_calls.append((wiki_token, access_token))
        return "shtcnResolved123456", "课题组试剂总表"

    def list_sheets(self, spreadsheet_token, access_token):
        return self.sheets_by_token.get(spreadsheet_token, [])

    def read_sheet_values(self, spreadsheet_token, sheet_id, access_token):
        return self.values_by_sheet.get((spreadsheet_token, sheet_id), [])


class FeishuSyncTests(unittest.TestCase):
    def test_parse_feishu_reference_and_extract_code(self):
        self.assertEqual(
            sync_mod.parse_feishu_reference("https://ustc.feishu.cn/sheets/shtcnAbCdEf12345?from=from_copylink"),
            ("sheet", "shtcnAbCdEf12345"),
        )
        self.assertEqual(
            sync_mod.parse_feishu_reference({"url": "https://ustc.feishu.cn/wiki/wikcnXyZ98765432"}),
            ("wiki", "wikcnXyZ98765432"),
        )
        self.assertEqual(
            sync_mod.extract_auth_code("http://127.0.0.1:18765/callback?code=abc123XYZ&state=ibm-reagents"),
            "abc123XYZ",
        )
        self.assertEqual(sync_mod.extract_auth_code("bareCode999"), "bareCode999")

    def test_flatten_cell_and_header_detection(self):
        matrix = [
            ["实验室常用化学试剂清单（2026）"],
            ["名称", "CAS", "规格", "数量", "存放位置"],
            [
                [{"type": "text", "text": "无水乙醇"}],
                "64-17-5",
                "AR 500mL",
                3.0,
                {"text": "防爆柜-1层", "link": "https://example.com"},
            ],
            ["", "", "", "", ""],
            ["名称", "CAS", "规格", "数量", "存放位置"],
            ["DMF", "68-12-2", "AR 500mL", "已用完", "溶剂柜-2层"],
        ]
        records = sync_mod.sheet_matrix_to_records(matrix, "试剂总表", "有机溶剂", "有机溶剂")
        self.assertEqual(len(records), 2)
        self.assertEqual(records[0]["名称"], "无水乙醇")
        self.assertEqual(records[0]["数量"], "3")
        self.assertEqual(records[0]["存放位置"], "防爆柜-1层")
        self.assertEqual(records[0]["_category"], "有机溶剂")
        self.assertEqual(records[1]["名称"], "DMF")

    def test_rich_text_runs_preserve_contiguous_text_and_exact_header_matching(self):
        # Contiguous rich-text runs must not inject artificial spaces.
        self.assertEqual(
            sync_mod.flatten_cell([{"type": "text", "text": "64-"}, {"type": "text", "text": "17-5"}]),
            "64-17-5",
        )
        self.assertEqual(
            sync_mod.flatten_cell([{"type": "text", "text": "1"}, {"type": "text", "text": "0 瓶"}]),
            "10 瓶",
        )
        # Data rows containing substrings like "试剂柜-A" must not outrank real header rows.
        matrix = [
            ["item", "size", "status", "库位"],
            ["Tris", "100 g", "2", "试剂柜-A"],
            ["NaCl", "500 g", "1", "试剂柜-B"],
        ]
        records = sync_mod.sheet_matrix_to_records(matrix, "常用表", "常规", "Sheet1")
        self.assertEqual(len(records), 2)
        self.assertEqual(records[0]["item"], "Tris")
        self.assertEqual(records[0]["库位"], "试剂柜-A")

    def test_ensure_user_access_token_auto_refreshes_and_rotates(self):
        with tempfile.TemporaryDirectory() as tmp:
            token_file = Path(tmp) / "state" / "feishu-token.json"
            token_file.parent.mkdir(parents=True, exist_ok=True)
            now = int(time.time())
            token_file.write_text(
                json.dumps(
                    {
                        "access_token": "u-expiring",
                        "expires_at": now + 120,
                        "refresh_token": "rt-old",
                        "refresh_expires_at": now + 100000,
                    }
                ),
                encoding="utf-8",
            )
            client = FakeFeishuClient()
            token = sync_mod.ensure_user_access_token(client, token_file)
            self.assertEqual(token, "u-refreshed-1")
            self.assertEqual(client.refresh_calls, 1)
            saved = json.loads(token_file.read_text(encoding="utf-8"))
            self.assertEqual(saved["refresh_token"], "rt-rotated-1")

            # Second call reuses the fresh access_token without refreshing again.
            token2 = sync_mod.ensure_user_access_token(client, token_file)
            self.assertEqual(token2, "u-refreshed-1")
            self.assertEqual(client.refresh_calls, 1)

    def test_run_sync_end_to_end_and_inventory_store_compatibility(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            token_file = root / "state" / "feishu-token.json"
            token_file.parent.mkdir(parents=True, exist_ok=True)
            now = int(time.time())
            token_file.write_text(
                json.dumps(
                    {
                        "access_token": "u-valid",
                        "expires_at": now + 3600,
                        "refresh_token": "rt-valid",
                    }
                ),
                encoding="utf-8",
            )
            output_file = root / "data" / "inventory.json"
            client = FakeFeishuClient()
            client.sheets_by_token["shtcnResolved123456"] = [
                {"sheet_id": "s1", "title": "化学试剂", "hidden": False, "index": 0},
                {"sheet_id": "s2", "title": "说明", "hidden": False, "index": 1},
                {"sheet_id": "s3", "title": "隐藏表", "hidden": True, "index": 2},
            ]
            client.values_by_sheet[("shtcnResolved123456", "s1")] = [
                ["名称", "CAS", "规格", "数量", "存放位置"],
                ["甲醇", "67-56-1", "HPLC 4L", "2 瓶", "防爆柜-A"],
                ["乙腈", "75-05-8", "HPLC 4L", "已用完", "防爆柜-B"],
            ]
            config = {
                "root": root,
                "authMode": "user_oauth",
                "appId": "cli_test",
                "appSecret": "sec_test",
                "redirectUri": sync_mod.DEFAULT_REDIRECT_URI,
                "scopes": sync_mod.DEFAULT_SCOPES,
                "tokenFile": token_file,
                "outputFile": output_file,
                "minRows": 1,
                "includeHiddenSheets": False,
                "spreadsheets": [
                    {
                        "url": "https://ustc.feishu.cn/wiki/wikcnTest12345678",
                        "excludeSheets": ["说明"],
                    }
                ],
            }

            result = sync_mod.run_sync(config, client=client)
            self.assertTrue(result["changed"])
            self.assertEqual(result["totalRows"], 2)
            self.assertEqual(len(result["sheets"]), 1)
            self.assertEqual(result["sheets"][0]["sheet"], "化学试剂")

            # Verify app.py Inventory loads the generated JSON cleanly.
            store = reagents_app.Inventory(output_file, low_stock_threshold=1)
            records, _filters, sources = store.load()
            self.assertEqual(len(records), 2)
            self.assertEqual(records[0]["title"], "甲醇")
            self.assertEqual(records[0]["sourceLabel"], "化学试剂")
            self.assertEqual(records[0]["sheet"], "化学试剂")
            self.assertEqual(records[1]["stockLevel"], "empty")
            self.assertEqual(sources[0]["label"], "课题组试剂总表")

            # Second sync with identical data reports changed=False.
            result2 = sync_mod.run_sync(config, client=client)
            self.assertFalse(result2["changed"])

            # Empty sync must fail and preserve existing inventory.json.
            client.values_by_sheet[("shtcnResolved123456", "s1")] = []
            with self.assertRaises(sync_mod.FeishuSyncError):
                sync_mod.run_sync(config, client=client)
            self.assertEqual(len(json.loads(output_file.read_text(encoding="utf-8"))), 2)

    def test_inventory_disambiguates_duplicate_ids_picks_extended_titles_and_filters_noise(self):
        with tempfile.TemporaryDirectory() as tmp:
            inv_path = Path(tmp) / "inventory.json"
            rows = [
                {"_file": "chem.xlsx", "_sheet": "溶剂", "日期": "261102", "溶剂名称": "石油醚", "品牌": "国药", "存放位置": "溶剂", "数量": "2", "用完✔": "否", "用完✔_2": "否", "duijiai": "x"},
                {"_file": "chem.xlsx", "_sheet": "大冰箱", "日期": "261103", "药品名称": "乙醇", "品牌": "阿拉丁", "存放位置": "大冰箱", "数量": "1", "用完✔": "是"},
                {"_file": "bio.xlsx", "_sheet": "总清单", "货号": "BL601A", "药品名称": "PBS缓冲液", "品牌": "白鲨", "位置": "电泳仪上柜", "数量": "20"},
                {"_file": "bio.xlsx", "_sheet": "总清单", "货号": "BL601A", "药品名称": "PBS缓冲液", "品牌": "白鲨", "位置": "电泳仪上柜", "数量": "25"},
            ]
            # Add enough rows so 1-row typo 'duijiai' falls below 3% coverage threshold
            for i in range(40):
                rows.append({"_file": "chem.xlsx", "_sheet": "大冰箱", "日期": f"2611{i:02d}", "药品名称": f"试剂{i}", "品牌": "国药" if i % 2 == 0 else "阿拉丁", "存放位置": "大冰箱", "数量": "3"})
            inv_path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            store = reagents_app.Inventory(inv_path, low_stock_threshold=1)
            records, _all_filters, sources = store.load()
            chem_records = [r for r in records if r["fileName"] == "chem.xlsx"]
            bio_records = [r for r in records if r["fileName"] == "bio.xlsx"]
            self.assertEqual(chem_records[0]["title"], "石油醚")
            self.assertEqual(chem_records[1]["title"], "乙醇")
            self.assertEqual(bio_records[0]["title"], "PBS缓冲液")
            # Duplicate 货号 must produce distinct record IDs so React keys never collide
            self.assertEqual(len({r["id"] for r in bio_records}), 2)
            chem_sid = next(s["id"] for s in sources if s["label"] == "chem.xlsx")
            chem_filter_cols = [f["column"] for f in store.filters_for(chem_sid)]
            self.assertIn("存放位置", chem_filter_cols)
            self.assertIn("品牌", chem_filter_cols)
            for noisy in ("用完✔", "用完✔_2", "数量", "duijiai"):
                self.assertNotIn(noisy, chem_filter_cols)

    def test_duplicate_catalog_keys_survive_reorder_and_deletion(self):
        with tempfile.TemporaryDirectory() as tmp:
            inv_path = Path(tmp) / "inventory.json"
            row_a = {"_file": "bio.xlsx", "_sheet": "总清单", "货号": "BL601A", "药品名称": "PBS缓冲液", "品牌": "白鲨", "位置": "电泳仪上柜", "数量": "20"}
            row_b = {"_file": "bio.xlsx", "_sheet": "总清单", "货号": "BL601A", "药品名称": "TBST缓冲液", "品牌": "白鲨", "位置": "大冰箱-20", "数量": "10"}

            inv_path.write_text(json.dumps([row_a, row_b], ensure_ascii=False), encoding="utf-8")
            store = reagents_app.Inventory(inv_path, low_stock_threshold=1)
            records_initial, _, _ = store.load()
            keys_initial = {r["title"]: (r["id"], r["stableKey"]) for r in records_initial}
            self.assertEqual(len({v[0] for v in keys_initial.values()}), 2)
            self.assertNotIn("#", keys_initial["TBST缓冲液"][1])

            # Reordering rows must preserve each record's id and stableKey
            inv_path.write_text(json.dumps([row_b, row_a], ensure_ascii=False), encoding="utf-8")
            store_reordered = reagents_app.Inventory(inv_path, low_stock_threshold=1)
            records_reordered, _, _ = store_reordered.load()
            keys_reordered = {r["title"]: (r["id"], r["stableKey"]) for r in records_reordered}
            self.assertEqual(keys_reordered, keys_initial)

            # Deleting the first occurrence must preserve the second occurrence's stableKey
            inv_path.write_text(json.dumps([row_b], ensure_ascii=False), encoding="utf-8")
            store_deleted = reagents_app.Inventory(inv_path, low_stock_threshold=1)
            records_deleted, _, _ = store_deleted.load()
            self.assertEqual((records_deleted[0]["id"], records_deleted[0]["stableKey"]), keys_initial["TBST缓冲液"])


if __name__ == "__main__":
    unittest.main()
