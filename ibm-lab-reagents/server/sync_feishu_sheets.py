#!/usr/bin/env python3
"""Sync Feishu online spreadsheets (Sheets / Wiki Sheets) into iBM Lab reagents inventory JSON.

Standard-library only. Supports:
- User OAuth v2 (`user_oauth`, default) with rolling `refresh_token` auto-renewal
  so any collaborator with read access to the spreadsheet can sync without
  requiring the document owner to add a document app.
- App tenant token (`tenant`) as an optional alternative.
- Multiple spreadsheets, Wiki node resolution, rich-text cell flattening,
  header row auto-detection, empty-result protection, and atomic replacement
  (`os.replace`) for hot-reload by `app.py`.
"""

import argparse
import hashlib
import json
import os
import re
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, urlencode, urlsplit
from urllib.request import Request as UrlRequest, urlopen

try:
    import fcntl
except ImportError:  # pragma: no cover - Windows
    fcntl = None

FEISHU_API_BASE = "https://open.feishu.cn/open-apis"
FEISHU_AUTH_BASE = "https://accounts.feishu.cn/open-apis/authen/v1/authorize"
DEFAULT_REDIRECT_URI = "http://127.0.0.1:18765/callback"
DEFAULT_SCOPES = "sheets:spreadsheet:readonly wiki:wiki:readonly offline_access"
DEFAULT_TIMEOUT_SEC = 20
REFRESH_BUFFER_SEC = 600
MAX_HEADER_SCAN_ROWS = 6
KNOWN_HEADERS = frozenset({
    "名称", "品名", "试剂名称", "试剂", "试剂名", "药品名称", "物品名称", "化合物", "name", "title", "标题", "item",
    "id", "编号", "试剂编号", "货号", "目录号", "catalog", "sku",
    "cas", "cas号", "cas no.", "cas no", "casno",
    "规格", "包装", "规格型号", "规格/包装", "spec", "package", "size",
    "数量", "库存", "库存数量", "余量", "剩余", "存量", "状态", "用完", "是否用完", "qty", "quantity", "stock", "remain", "count", "status", "used",
    "位置", "存放位置", "库位", "存储位置", "储位", "location",
    "品牌", "厂商", "厂家", "供应商", "brand", "vendor", "supplier",
    "类别", "分类", "类型", "category", "type",
    "单位", "单价", "单价/元", "金额", "购买人", "领用人", "负责人", "日期", "购买日期", "入库日期", "备注", "用途", "种属", "纯度", "notes", "remark",
})


class FeishuSyncError(RuntimeError):
    pass


def _clean(value):
    return " ".join(str(value if value is not None else "").split())


def _extract_raw_cell(value):
    """Extract raw cell text without collapsing internal whitespace or inserting separators between rich-text runs."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "是" if value else "否"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return f"{value:.10g}"
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "".join(_extract_raw_cell(item) for item in value)
    if isinstance(value, dict):
        if "text" in value and value["text"] not in (None, ""):
            return _extract_raw_cell(value["text"])
        if "value" in value and value["value"] not in (None, ""):
            return _extract_raw_cell(value["value"])
        if "link" in value and value["link"] not in (None, ""):
            return str(value["link"])
        if "name" in value and value["name"] not in (None, ""):
            return str(value["name"])
        return ""
    return str(value)


def flatten_cell(value):
    """Flatten Feishu Sheets v2 cell values (plain scalars, rich-text lists, link dicts)."""
    return _clean(_extract_raw_cell(value))


def parse_feishu_reference(entry):
    """Parse a spreadsheet config item into (kind, token) where kind is 'sheet' or 'wiki'."""
    if isinstance(entry, str):
        raw = entry.strip()
        kind_hint = ""
    elif isinstance(entry, dict):
        raw = str(entry.get("url") or entry.get("token") or entry.get("spreadsheetToken") or entry.get("wikiToken") or "").strip()
        kind_hint = str(entry.get("type") or "").strip().lower()
        if not kind_hint and entry.get("wikiToken"):
            kind_hint = "wiki"
        elif not kind_hint and entry.get("spreadsheetToken"):
            kind_hint = "sheet"
    else:
        raise FeishuSyncError("无效的飞书表格配置项")

    if not raw:
        raise FeishuSyncError("飞书表格配置缺少 url 或 token")

    if raw.startswith("http://") or raw.startswith("https://"):
        parsed = urlsplit(raw)
        path = parsed.path.rstrip("/")
        match = re.search(r"/(sheets|wiki)/([A-Za-z0-9_-]+)", path)
        if not match:
            raise FeishuSyncError(f"无法从链接解析飞书表格 token：{raw}")
        kind = "wiki" if match.group(1) == "wiki" else "sheet"
        return kind, match.group(2)

    if not re.fullmatch(r"[A-Za-z0-9_-]{8,128}", raw):
        raise FeishuSyncError(f"无效的飞书 token：{raw}")
    return ("wiki" if kind_hint == "wiki" else "sheet"), raw


def extract_auth_code(raw_input):
    """Accept either a bare authorization code or the full callback URL."""
    text = str(raw_input or "").strip()
    if not text:
        raise FeishuSyncError("授权 code 不能为空")
    if "://" in text or "code=" in text:
        parsed = urlsplit(text if "://" in text else "http://dummy/?" + text.lstrip("?"))
        codes = parse_qs(parsed.query).get("code") or []
        if codes and codes[0].strip():
            return codes[0].strip()
        raise FeishuSyncError("未在回调链接中找到 code 参数")
    return text


def build_authorize_url(app_id, redirect_uri=DEFAULT_REDIRECT_URI, scopes=DEFAULT_SCOPES, state="ibm-reagents"):
    params = {
        "client_id": app_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": scopes,
        "state": state,
    }
    return f"{FEISHU_AUTH_BASE}?{urlencode(params)}"


def atomic_write_bytes(path, payload, mode=None):
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(f"{target.name}.{os.getpid()}.tmp")
    tmp.write_bytes(payload)
    if mode is not None:
        try:
            os.chmod(tmp, mode)
        except OSError:
            pass
    try:
        stat = target.stat()
        if hasattr(os, "chown"):
            os.chown(tmp, stat.st_uid, stat.st_gid)
    except (FileNotFoundError, PermissionError, OSError):
        pass
    os.replace(tmp, target)


def atomic_write_json(path, data, mode=0o600):
    payload = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write_bytes(path, payload, mode=mode)


@contextmanager
def file_lock(lock_path):
    lock_file = Path(lock_path)
    lock_file.parent.mkdir(parents=True, exist_ok=True)
    handle = open(lock_file, "a+", encoding="utf-8")
    try:
        if fcntl is not None:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        yield
    finally:
        try:
            if fcntl is not None:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        finally:
            handle.close()


class FeishuClient:
    def __init__(self, app_id, app_secret, timeout=DEFAULT_TIMEOUT_SEC, urlopen_impl=urlopen):
        self.app_id = str(app_id or "").strip()
        self.app_secret = str(app_secret or "").strip()
        if not self.app_id or not self.app_secret:
            raise FeishuSyncError("配置缺少 appId 或 appSecret")
        self.timeout = timeout
        self._urlopen = urlopen_impl

    def _request_json(self, method, url, payload=None, bearer=None, retries=2):
        headers = {"Accept": "application/json"}
        body = None
        if payload is not None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json; charset=utf-8"
        if bearer:
            headers["Authorization"] = f"Bearer {bearer}"

        last_error = None
        for attempt in range(retries + 1):
            req = UrlRequest(url, data=body, headers=headers, method=method)
            try:
                with self._urlopen(req, timeout=self.timeout) as resp:
                    raw = resp.read().decode("utf-8")
                data = json.loads(raw)
                if not isinstance(data, dict):
                    raise FeishuSyncError(f"飞书接口返回非 JSON 对象：{url}")
                code = data.get("code", 0)
                if code not in (0, None):
                    msg = data.get("msg") or data.get("error_description") or data.get("error") or f"code={code}"
                    raise FeishuSyncError(f"飞书 API 错误 ({code}): {msg}")
                return data
            except HTTPError as error:
                detail = ""
                try:
                    detail = error.read().decode("utf-8", errors="replace")[:400]
                except Exception:
                    pass
                last_error = FeishuSyncError(f"飞书 HTTP {error.code}: {detail or error.reason}")
                if error.code < 500 and error.code != 429:
                    raise last_error from error
            except (URLError, TimeoutError, OSError) as error:
                last_error = FeishuSyncError(f"飞书网络请求失败：{error}")
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
        raise last_error

    def exchange_user_code(self, code, redirect_uri=DEFAULT_REDIRECT_URI):
        url = f"{FEISHU_API_BASE}/authen/v2/oauth/token"
        data = self._request_json(
            "POST",
            url,
            payload={
                "grant_type": "authorization_code",
                "client_id": self.app_id,
                "client_secret": self.app_secret,
                "code": code,
                "redirect_uri": redirect_uri,
            },
            retries=0,
        )
        return self._normalize_oauth_token(data)

    def refresh_user_token(self, refresh_token):
        url = f"{FEISHU_API_BASE}/authen/v2/oauth/token"
        data = self._request_json(
            "POST",
            url,
            payload={
                "grant_type": "refresh_token",
                "client_id": self.app_id,
                "client_secret": self.app_secret,
                "refresh_token": refresh_token,
            },
            retries=0,
        )
        return self._normalize_oauth_token(data)

    @staticmethod
    def _normalize_oauth_token(data):
        now = int(time.time())
        payload = data.get("data") if isinstance(data.get("data"), dict) else data
        access_token = str(payload.get("access_token") or "").strip()
        refresh_token = str(payload.get("refresh_token") or "").strip()
        if not access_token:
            raise FeishuSyncError("飞书未返回 access_token，请检查应用权限与授权码")
        expires_in = int(payload.get("expires_in") or 7200)
        refresh_expires_in = int(payload.get("refresh_token_expires_in") or payload.get("refresh_expires_in") or 2592000)
        return {
            "access_token": access_token,
            "expires_at": now + max(60, expires_in),
            "refresh_token": refresh_token,
            "refresh_expires_at": now + max(60, refresh_expires_in) if refresh_token else 0,
            "scope": str(payload.get("scope") or ""),
            "updated_at": now,
        }

    def get_tenant_access_token(self):
        url = f"{FEISHU_API_BASE}/auth/v3/tenant_access_token/internal"
        data = self._request_json(
            "POST",
            url,
            payload={"app_id": self.app_id, "app_secret": self.app_secret},
        )
        token = str(data.get("tenant_access_token") or "").strip()
        if not token:
            raise FeishuSyncError("飞书未返回 tenant_access_token")
        return token

    def resolve_wiki_node(self, wiki_token, access_token):
        url = f"{FEISHU_API_BASE}/wiki/v2/spaces/get_node?token={quote(wiki_token, safe='')}"
        data = self._request_json("GET", url, bearer=access_token)
        node = (data.get("data") or {}).get("node") or {}
        obj_type = str(node.get("obj_type") or "").lower()
        obj_token = str(node.get("obj_token") or "").strip()
        title = _clean(node.get("title") or "")
        if obj_type != "sheet" or not obj_token:
            raise FeishuSyncError(f"Wiki 节点 {wiki_token} 不是电子表格（obj_type={obj_type or 'unknown'}）")
        return obj_token, title

    def list_sheets(self, spreadsheet_token, access_token):
        url = f"{FEISHU_API_BASE}/sheets/v3/spreadsheets/{quote(spreadsheet_token, safe='')}/sheets/query"
        data = self._request_json("GET", url, bearer=access_token)
        sheets = (data.get("data") or {}).get("sheets") or []
        return [
            {
                "sheet_id": str(item.get("sheet_id") or ""),
                "title": _clean(item.get("title") or ""),
                "hidden": bool(item.get("hidden")),
                "index": int(item.get("index") or 0),
            }
            for item in sheets
            if item.get("sheet_id")
        ]

    def read_sheet_values(self, spreadsheet_token, sheet_id, access_token):
        range_part = quote(str(sheet_id), safe="")
        url = (
            f"{FEISHU_API_BASE}/sheets/v2/spreadsheets/{quote(spreadsheet_token, safe='')}"
            f"/values/{range_part}?valueRenderOption=FormattedValue&dateTimeRenderOption=FormattedString"
        )
        data = self._request_json("GET", url, bearer=access_token)
        value_range = (data.get("data") or {}).get("valueRange") or {}
        values = value_range.get("values")
        return values if isinstance(values, list) else []


def detect_header_row(matrix, explicit_header_row=None):
    """Return 0-based header row index and normalized column names."""
    if not matrix:
        return None, []
    if explicit_header_row is not None:
        idx = max(0, int(explicit_header_row) - 1)
        if idx >= len(matrix):
            return None, []
        return idx, _dedup_headers([flatten_cell(c) for c in matrix[idx]])

    best_idx = None
    best_score = (-1, -1, -1)
    scanned = 0
    for idx, row in enumerate(matrix):
        if not isinstance(row, list):
            continue
        cells = [flatten_cell(c) for c in row]
        non_empty = [c for c in cells if c]
        if not non_empty:
            continue
        scanned += 1
        distinct = len(set(non_empty))
        if distinct >= 2:
            exact_hits = sum(1 for c in non_empty if c.lower() in KNOWN_HEADERS)
            score = (exact_hits, distinct, -idx)
            if score > best_score:
                best_score = score
                best_idx = idx
        if scanned >= MAX_HEADER_SCAN_ROWS:
            break
    if best_idx is None:
        return None, []
    return best_idx, _dedup_headers([flatten_cell(c) for c in matrix[best_idx]])


def _dedup_headers(raw_headers):
    seen = {}
    headers = []
    for col in raw_headers:
        name = _clean(col)
        if not name:
            headers.append("")
            continue
        count = seen.get(name, 0) + 1
        seen[name] = count
        headers.append(name if count == 1 else f"{name}_{count}")
    return headers


def sheet_matrix_to_records(matrix, file_label, category, sheet_title, explicit_header_row=None):
    header_idx, headers = detect_header_row(matrix, explicit_header_row=explicit_header_row)
    if header_idx is None or not any(headers):
        return []
    header_signature = tuple(h for h in headers if h)
    records = []
    for row in matrix[header_idx + 1 :]:
        if not isinstance(row, list):
            continue
        record = {
            "_file": file_label,
            "_category": category,
            "_sheet": sheet_title,
        }
        row_values = []
        for col_idx, header in enumerate(headers):
            if not header:
                continue
            cell = flatten_cell(row[col_idx]) if col_idx < len(row) else ""
            if cell:
                record[header] = cell
                row_values.append(cell)
        if not row_values:
            continue
        # Skip repeated header rows inside the sheet.
        if tuple(row_values) == header_signature:
            continue
        # When a workbook splits storage locations into separate sheets (e.g. 溶剂 / 大冰箱 / 药品柜)
        # and has no explicit location column, preserve the sheet title as 存放位置.
        if not any(k in record for k in ("存放位置", "位置", "库位", "存储位置", "location")):
            if sheet_title and not re.search(r"(?:^sheet\d*$|清单|列表|总表|云端库存)", sheet_title, re.IGNORECASE):
                record["存放位置"] = sheet_title
        records.append(record)
    return records


def ensure_user_access_token(client, token_path, now_fn=time.time):
    token_file = Path(token_path)
    if not token_file.exists():
        raise FeishuSyncError(
            f"未找到用户授权令牌文件：{token_file}。请先运行 `auth-url` 获取授权链接，再用 `exchange --code ...` 完成一次性授权。"
        )
    try:
        token_data = json.loads(token_file.read_text(encoding="utf-8"))
    except Exception as error:
        raise FeishuSyncError(f"无法读取令牌文件 {token_file}：{error}") from error

    now = int(now_fn())
    access_token = str(token_data.get("access_token") or "").strip()
    expires_at = int(token_data.get("expires_at") or 0)
    if access_token and expires_at - now > REFRESH_BUFFER_SEC:
        return access_token

    refresh_token = str(token_data.get("refresh_token") or "").strip()
    if not refresh_token:
        raise FeishuSyncError(
            "access_token 已过期且缺少 refresh_token（请确认飞书应用已开通 offline_access 权限并重新执行 exchange）"
        )
    refreshed = client.refresh_user_token(refresh_token)
    if not refreshed.get("refresh_token"):
        refreshed["refresh_token"] = refresh_token
        refreshed["refresh_expires_at"] = int(token_data.get("refresh_expires_at") or 0)
    atomic_write_json(token_file, refreshed, mode=0o600)
    return refreshed["access_token"]


def load_sync_config(config_path):
    path = Path(config_path).resolve()
    try:
        raw = json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception as error:
        raise FeishuSyncError(f"无法读取同步配置 {path}：{error}") from error
    if not isinstance(raw, dict):
        raise FeishuSyncError("同步配置必须是 JSON 对象")
    root = path.parent

    def _resolve(rel, default_name):
        target = Path(str(raw.get(rel) or default_name))
        return target if target.is_absolute() else (root / target)

    return {
        "root": root,
        "authMode": str(raw.get("authMode") or "user_oauth").strip().lower(),
        "appId": str(raw.get("appId") or "").strip(),
        "appSecret": str(raw.get("appSecret") or "").strip(),
        "redirectUri": str(raw.get("redirectUri") or DEFAULT_REDIRECT_URI).strip(),
        "scopes": str(raw.get("scopes") or DEFAULT_SCOPES).strip(),
        "tokenFile": _resolve("tokenFile", "state/feishu-token.json"),
        "outputFile": _resolve("outputFile", "data/inventory.json"),
        "minRows": max(1, int(raw.get("minRows") or 1)),
        "includeHiddenSheets": bool(raw.get("includeHiddenSheets", False)),
        "spreadsheets": raw.get("spreadsheets") if isinstance(raw.get("spreadsheets"), list) else [],
    }


def run_sync(config, client=None, dry_run=False):
    if not config["spreadsheets"]:
        raise FeishuSyncError("配置 spreadsheets 为空，请至少添加一个飞书电子表格链接或 token")
    client = client or FeishuClient(config["appId"], config["appSecret"])
    lock_path = Path(str(config["tokenFile"]) + ".lock")

    with file_lock(lock_path):
        if config["authMode"] == "tenant":
            access_token = client.get_tenant_access_token()
        else:
            access_token = ensure_user_access_token(client, config["tokenFile"])

        all_records = []
        sheet_summary = []
        for item in config["spreadsheets"]:
            kind, token = parse_feishu_reference(item)
            entry_cfg = item if isinstance(item, dict) else {}
            wiki_title = ""
            if kind == "wiki":
                token, wiki_title = client.resolve_wiki_node(token, access_token)
            file_label = _clean(entry_cfg.get("label") or wiki_title or token)
            include_sheets = set(entry_cfg.get("includeSheets") or [])
            exclude_sheets = set(entry_cfg.get("excludeSheets") or [])
            header_row_map = entry_cfg.get("sheetHeaderRows") if isinstance(entry_cfg.get("sheetHeaderRows"), dict) else {}
            default_header_row = entry_cfg.get("headerRow")
            category_override = _clean(entry_cfg.get("category") or "")

            sheets = client.list_sheets(token, access_token)
            for sheet in sorted(sheets, key=lambda s: s["index"]):
                title = sheet["title"] or sheet["sheet_id"]
                if sheet["hidden"] and not config["includeHiddenSheets"]:
                    continue
                if include_sheets and title not in include_sheets and sheet["sheet_id"] not in include_sheets:
                    continue
                if title in exclude_sheets or sheet["sheet_id"] in exclude_sheets:
                    continue
                matrix = client.read_sheet_values(token, sheet["sheet_id"], access_token)
                explicit_header = header_row_map.get(title, header_row_map.get(sheet["sheet_id"], default_header_row))
                category = category_override or title or file_label
                records = sheet_matrix_to_records(
                    matrix,
                    file_label=file_label,
                    category=category,
                    sheet_title=title,
                    explicit_header_row=explicit_header,
                )
                all_records.extend(records)
                sheet_summary.append({"file": file_label, "sheet": title, "rows": len(records)})

        if len(all_records) < config["minRows"]:
            raise FeishuSyncError(
                f"同步结果仅 {len(all_records)} 条，低于保护阈值 minRows={config['minRows']}，已取消覆盖现有库存文件"
            )

        payload = (json.dumps(all_records, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        output_file = Path(config["outputFile"])
        new_hash = hashlib.sha256(payload).hexdigest()
        old_hash = None
        if output_file.exists():
            try:
                old_hash = hashlib.sha256(output_file.read_bytes()).hexdigest()
            except OSError:
                old_hash = None

        changed = new_hash != old_hash
        if changed and not dry_run:
            atomic_write_bytes(output_file, payload, mode=0o640)

        return {
            "totalRows": len(all_records),
            "changed": changed,
            "dryRun": dry_run,
            "outputFile": str(output_file),
            "sheets": sheet_summary,
        }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Sync Feishu Sheets into iBM Lab reagents inventory JSON")
    parser.add_argument("--config", default="feishu-sync.json", help="Path to feishu-sync.json")
    sub = parser.add_subparsers(dest="command")

    sub.add_parser("auth-url", help="Print the Feishu OAuth authorization URL to open in a browser")

    ex = sub.add_parser("exchange", help="Exchange one-time OAuth code (or full callback URL) for tokens")
    ex.add_argument("--code", required=True, help="Authorization code or full callback URL")

    sy = sub.add_parser("sync", help="Fetch all configured Feishu Sheets and atomically update inventory JSON")
    sy.add_argument("--dry-run", action="store_true", help="Fetch and parse without overwriting outputFile")

    args = parser.parse_args(argv)
    command = args.command or "sync"
    config = load_sync_config(args.config)

    if command == "auth-url":
        url = build_authorize_url(config["appId"], config["redirectUri"], config["scopes"])
        print("请在浏览器打开以下链接并点击「同意授权」：\n")
        print(url)
        print("\n跳转后即使页面无法打开，也请直接复制浏览器地址栏完整 URL，然后执行：")
        print(f"python3 sync_feishu_sheets.py --config {args.config} exchange --code '<完整URL或code>'")
        return 0

    if command == "exchange":
        code = extract_auth_code(args.code)
        client = FeishuClient(config["appId"], config["appSecret"])
        lock_path = Path(str(config["tokenFile"]) + ".lock")
        with file_lock(lock_path):
            token_data = client.exchange_user_code(code, config["redirectUri"])
            atomic_write_json(config["tokenFile"], token_data, mode=0o600)
        has_refresh = bool(token_data.get("refresh_token"))
        print(f"授权成功！令牌已保存到 {config['tokenFile']}（refresh_token={'已获取，支持自动续期' if has_refresh else '未返回，请检查 offline_access 权限'}）")
        return 0

    if command == "sync":
        result = run_sync(config, dry_run=bool(getattr(args, "dry_run", False)))
        status = "已更新" if result["changed"] and not result["dryRun"] else ("无变更" if not result["changed"] else "预演完成")
        print(f"[feishu-sync] {status}：共 {result['totalRows']} 条记录，{len(result['sheets'])} 个工作表 -> {result['outputFile']}")
        for row in result["sheets"]:
            print(f"  - {row['file']} / {row['sheet']}: {row['rows']} 条")
        return 0

    parser.print_help()
    return 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except FeishuSyncError as error:
        print(f"[feishu-sync] 失败：{error}", file=sys.stderr)
        raise SystemExit(2)
