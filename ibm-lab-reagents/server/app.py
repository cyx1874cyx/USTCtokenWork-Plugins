#!/usr/bin/env python3
"""iBM Lab reagents cloud API: POST /auth/match + POST /search.

Standard-library only. Identity is matched against a local allowlist and a
short-lived HMAC session token is issued for subsequent searches.
"""

import argparse
import base64
import csv
import hashlib
import hmac
import io
import json
import re
import secrets
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request as UrlRequest, urlopen

DEFAULT_OIDC_ISSUER = "https://id.ustc.edu.cn/oidc"
DIGEST_INFO_SHA256 = bytes.fromhex("3031300d060960864801650304020105000420")

MAX_BODY_BYTES = 256 * 1024
MAX_INVENTORY_ROWS = 50000
MAX_VALUES_PER_RECORD = 60
MAX_VALUE_CHARS = 2000
MAX_FILTER_OPTIONS = 150
MAX_FILTERS = 6
FILTER_EXCLUDE = frozenset({
    "名称", "药品", "药品名称", "试剂名称", "试剂名", "溶剂名称", "抗体名称", "细胞名称", "产品名称",
    "编号", "id", "ID", "货号", "CAS", "规格", "日期", "备注",
    "购买链接", "单价/元", "金额", "共计", "总", "总计", "结构式", "细胞图片",
    "数量", "库存", "库存数量", "余量", "用完", "状态", "靶点",
    "推荐稀释比例/10^6 cells/100uL", "推荐用量/10^6 cells/100uL", "推荐传代比例", "胰酶消化时间",
})
FILTER_EXCLUDE_RE = re.compile(r"(?:用完|名称$|日期|链接|单价|金额|比例|用量|消化时间|_\d+$)", re.IGNORECASE)
FILTER_PREFERRED = (
    "类别", "存放位置", "位置", "品牌", "单位", "购买人", "用途", "种属",
    "抗体类型（流式/WB/ELISA/IF）", "标记染料", "细胞形态", "生长特性", "生长培养基",
)
META_KEYS = frozenset({"_file", "_category", "_sheet", "fileName", "sheet", "sourceId", "sourceLabel"})
TOKEN_VERSION = "v1"
DATABASE_KEY_IDS = ("scopus", "wos", "openalex", "semanticscholar", "core", "pubmed", "crossref", "arxiv")
TITLE_KEYS = ("名称", "药品名称", "药品", "溶剂名称", "抗体名称", "细胞名称", "品名", "试剂名称", "试剂名", "试剂", "产品名称", "name", "title", "标题", "item")
ID_KEYS = ("id", "ID", "编号", "试剂编号", "货号")
LOCATION_KEYS = ("位置", "存放位置", "库位", "location", "存储位置")
STATUS_KEYS = ("数量", "库存", "库存数量", "status", "quantity", "余量")
CAS_KEYS = ("CAS", "CAS号", "cas", "CAS No.", "CASNo")
SPEC_KEYS = ("规格", "包装", "规格型号", "规格/包装", "spec", "package", "size")


def _now():
    return int(time.time())


def _b64encode(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64decode(text):
    padding = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + padding)


def _clean(value):
    return " ".join(str(value if value is not None else "").split())


USED_MARK = re.compile(r"^(?:[√✓✔☑]|true|是|1)$", re.IGNORECASE)
USED_TEXT = re.compile(r"(?:已?用完|没了|没有了|耗尽|缺货)")


def _used_text(value, allow_boolean=False):
    text = _clean(value)
    if not text:
        return False
    if "未用完" in text or "没用完" in text:
        return False
    if USED_TEXT.search(text):
        return True
    return bool(allow_boolean and USED_MARK.match(text))


def _norm_email(value):
    return _clean(value).lower()


def _pick(mapping, keys):
    lowered = {str(k).strip().lower(): k for k in mapping}
    for key in keys:
        original = lowered.get(key.lower())
        if original is not None:
            value = _clean(mapping.get(original))
            if value:
                return value
    return ""


class ConfigError(RuntimeError):
    pass


class Config:
    def __init__(self, path):
        self.path = Path(path).resolve()
        self.root = self.path.parent
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8-sig"))
        except FileNotFoundError as error:
            raise ConfigError("配置文件不存在：" + str(self.path)) from error
        except json.JSONDecodeError as error:
            raise ConfigError("配置文件不是合法 JSON：" + str(error)) from error
        if not isinstance(raw, dict):
            raise ConfigError("配置文件必须是 JSON 对象")

        self.lab_name = _clean(raw.get("labName")) or "实验室云端库存"
        self.bind = _clean(raw.get("bind")) or "127.0.0.1"
        try:
            self.port = int(raw.get("port", 18760))
        except (TypeError, ValueError) as error:
            raise ConfigError("port 必须是整数") from error
        if not 0 <= self.port <= 65535:
            raise ConfigError("port 超出范围")

        self.session_secret = str(raw.get("sessionSecret") or "")
        if len(self.session_secret) < 32:
            raise ConfigError("sessionSecret 至少 32 个字符（可用 manage.py init 生成）")
        try:
            self.session_ttl = int(raw.get("sessionTtlSeconds", 1800))
        except (TypeError, ValueError) as error:
            raise ConfigError("sessionTtlSeconds 必须是整数") from error
        self.session_ttl = max(360, min(86400, self.session_ttl))

        self.static_token = str(raw.get("staticToken") or "")
        if self.static_token and len(self.static_token) < 16:
            raise ConfigError("staticToken 至少 16 个字符")

        try:
            self.rate_limit = int(raw.get("rateLimitPerMinute", 60))
        except (TypeError, ValueError) as error:
            raise ConfigError("rateLimitPerMinute 必须是整数") from error
        self.rate_limit = max(5, min(6000, self.rate_limit))

        try:
            self.low_stock_threshold = float(raw.get("lowStockThreshold", 1))
        except (TypeError, ValueError) as error:
            raise ConfigError("lowStockThreshold 必须是数字") from error
        if not 0 <= self.low_stock_threshold <= 1000000:
            raise ConfigError("lowStockThreshold 超出范围")

        self.allow_origins = raw.get("allowOrigins") or ["*"]
        if not isinstance(self.allow_origins, list) or not all(isinstance(item, str) for item in self.allow_origins):
            raise ConfigError("allowOrigins 必须是字符串数组")

        self.allowlist_file = self._resolve(raw.get("allowlistFile", "allowlist.json"))
        self.inventory_file = self._resolve(raw.get("inventoryFile", "data/inventory.csv"))
        self.database_keys_file = self._resolve(raw.get("databaseKeysFile", "database-keys.json"))
        self.oidc_issuer = _clean(raw.get("oidcIssuer")) or DEFAULT_OIDC_ISSUER
        self.oidc_jwks_uri = _clean(raw.get("oidcJwksUri")) or (self.oidc_issuer.rstrip("/") + "/jwks")
        self.allow_match_token_for_db_keys = bool(raw.get("allowMatchTokenForDatabaseKeys", False))
        self.database_keys_access_code = str(raw.get("databaseKeysAccessCode") or "")
        if self.database_keys_access_code and len(self.database_keys_access_code) < 16:
            raise ConfigError("databaseKeysAccessCode 至少 16 个字符")
        raw_aud = raw.get("oidcAudience")
        if isinstance(raw_aud, str):
            self.oidc_audiences = [_clean(raw_aud)] if _clean(raw_aud) else []
        elif isinstance(raw_aud, list) and all(isinstance(item, str) for item in raw_aud):
            self.oidc_audiences = [_clean(item) for item in raw_aud if _clean(item)]
        else:
            self.oidc_audiences = []

    def _resolve(self, value):
        path = Path(str(value))
        return path if path.is_absolute() else (self.root / path)


class AllowList:
    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._stamp = None
        self._by_sub = {}
        self._by_email = {}
        self._by_name = {}

    def _reset(self):
        self._by_sub = {}
        self._by_email = {}
        self._by_name = {}

    def _ensure(self):
        try:
            stat = self.path.stat()
        except OSError:
            self._stamp = None
            self._reset()
            return
        stamp = (stat.st_mtime_ns, stat.st_size)
        if stamp == self._stamp:
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8-sig"))
        except (OSError, json.JSONDecodeError) as error:
            print("allowlist load failed, denying all matches: %s" % error, file=sys.stderr, flush=True)
            self._stamp = stamp
            self._reset()
            return
        members = raw.get("members") if isinstance(raw, dict) else raw
        if not isinstance(members, list):
            print("allowlist invalid, denying all matches: members must be an array", file=sys.stderr, flush=True)
            self._stamp = stamp
            self._reset()
            return

        by_sub, by_email = {}, {}
        by_name = {}
        for entry in members:
            if not isinstance(entry, dict):
                continue
            member = {
                "name": _clean(entry.get("name")),
                "email": _norm_email(entry.get("email")),
                "sub": _clean(entry.get("sub")),
                "role": _clean(entry.get("role")) or "member",
            }
            if not any(member[key] for key in ("name", "email", "sub")):
                continue
            for key, index in (("sub", by_sub), ("email", by_email)):
                if member[key]:
                    index.setdefault(member[key], member)
            if member["name"]:
                by_name.setdefault(member["name"], []).append(member)
        self._by_sub, self._by_email, self._by_name = by_sub, by_email, by_name
        self._stamp = stamp

    def match(self, identity, allow_name=True):
        sub = _clean(identity.get("sub") or identity.get("userId"))
        email = _norm_email(identity.get("email"))
        name = _clean(identity.get("userName") or identity.get("name"))
        with self._lock:
            self._ensure()
            if sub and sub in self._by_sub:
                return self._by_sub[sub], "sub"
            if email and email in self._by_email:
                return self._by_email[email], "email"
            if allow_name and name and name in self._by_name:
                candidates = self._by_name[name]
                if len(candidates) == 1:
                    return candidates[0], "name"
        return None, ""

    def is_empty(self):
        with self._lock:
            self._ensure()
            return not (self._by_sub or self._by_email or self._by_name)


class Inventory:
    def __init__(self, path, low_stock_threshold=1):
        self.path = Path(path)
        self.low_stock_threshold = float(low_stock_threshold)
        self._lock = threading.Lock()
        self._stamp = None
        self._records = []
        self._filters = []
        self._sources = []
        self._source_filters = {}

    def _read_text(self):
        raw = self.path.read_bytes()
        for encoding in ("utf-8-sig", "gb18030", "utf-8"):
            try:
                return raw.decode(encoding)
            except UnicodeDecodeError:
                continue
        return raw.decode("utf-8", errors="replace")

    def _rows(self):
        text = self._read_text()
        if self.path.suffix.lower() == ".json":
            data = json.loads(text)
            if isinstance(data, dict):
                data = data.get("records") or data.get("rows") or []
            if not isinstance(data, list):
                raise ValueError("库存 JSON 必须是数组或 {records: []}")
            return [row for row in data if isinstance(row, dict)]
        sample = text[:4096]
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
        except csv.Error:
            dialect = csv.excel
        reader = csv.DictReader(io.StringIO(text), dialect=dialect)
        return [dict(row) for row in reader]

    def _normalize(self, row, index):
        file_name = _clean(row.get("_file")) or self.path.name
        category = _clean(row.get("_category")) or file_name
        sheet_name = _clean(row.get("_sheet")) or "云端库存"
        source_id = "cloud-file-" + hashlib.sha256(file_name.encode("utf-8")).hexdigest()[:12]
        values = {}
        for key, value in row.items():
            if key is None or str(key).strip() in META_KEYS:
                continue
            label = _clean(key)
            text = _clean(value)
            if not label or not text:
                continue
            if len(values) >= MAX_VALUES_PER_RECORD:
                break
            values[label] = text[:MAX_VALUE_CHARS]
        if not values:
            return None
        title = _pick(values, TITLE_KEYS) or next(iter(values.values()))
        explicit_id = _pick(values, ID_KEYS)
        cas = _pick(values, CAS_KEYS)
        spec = _pick(values, SPEC_KEYS)
        location = _pick(values, LOCATION_KEYS)
        brand = _pick(values, ("品牌", "厂家", "brand", "Brand", "供应商"))
        lot = _pick(values, ("批号", "lot", "Lot", "batch", "Batch"))
        disc_stem = "\u0001".join((source_id, sheet_name, title, location, cas, spec, brand, lot))
        if explicit_id:
            legacy_stable_key = "cloud:" + explicit_id
            disc = hashlib.sha256(disc_stem.encode("utf-8")).hexdigest()[:8]
            record_id = f"{explicit_id}-{disc}"
            stable_key = "cloud:" + record_id
        else:
            legacy_stem = "\u0001".join((title, cas, spec))
            legacy_digest = hashlib.sha256(legacy_stem.encode("utf-8")).hexdigest()[:16]
            legacy_stable_key = "cloud:" + legacy_digest
            digest = hashlib.sha256(disc_stem.encode("utf-8")).hexdigest()[:16]
            record_id = digest
            stable_key = "cloud:" + digest
        status = _pick(values, STATUS_KEYS)
        stock_level, stock_value, stock_unit = self._stock_level(values)
        badges = [{"label": "CAS", "value": cas}] if cas else []
        fields = [{"label": label, "value": value} for label, value in values.items()]
        return {
            "id": record_id,
            "stableKey": stable_key,
            "legacyStableKey": legacy_stable_key,
            "sourceId": source_id,
            "sourceLabel": category,
            "fileName": file_name,
            "sheet": sheet_name,
            "row": index + 1,
            "title": title,
            "badges": badges,
            "location": location,
            "statusText": status,
            "stockLevel": stock_level,
            "stockValue": stock_value,
            "stockUnit": stock_unit,
            "fields": fields,
            "values": values,
        }

    def _stock_level(self, values):
        stock_keys = ("数量", "库存", "库存数量", "余量", "剩余", "存量", "qty", "quantity", "stock", "remain", "count")
        status_keys = ("状态", "用完", "used", "status")
        status_candidates = []
        quantity_candidates = []
        for key, value in values.items():
            label = _clean(key)
            text = _clean(value)
            if not text:
                continue
            if ("用完" in label) or ("used" in label.lower()):
                status_candidates.append((text, True))
            elif any(token.lower() in label.lower() for token in stock_keys):
                quantity_candidates.append(text)
            elif any(token.lower() in label.lower() for token in status_keys):
                status_candidates.append((text, False))
        for text, allow_boolean in status_candidates:
            if _used_text(text, allow_boolean):
                return "empty", 0, ""
        for text in quantity_candidates:
            if _used_text(text, False):
                return "empty", 0, ""
            match = re.search(r"(-?\d+(?:\.\d+)?)", text.replace(",", ""))
            if not match:
                continue
            number = float(match.group(1))
            unit_match = re.search(
                r"(瓶|盒|支|包|管|袋|个|桶|罐|片|板|块|套|卷|毫升|升|mL|ml|L|kg|g|mg|μg|ug|µL|uL|μL|次)",
                text,
                re.IGNORECASE,
            )
            unit = unit_match.group(1) if unit_match else ""
            if number <= 0:
                return "empty", number, unit
            if number <= self.low_stock_threshold:
                return "low", number, unit
            return "normal", number, unit
        return "unknown", None, ""

    def _build_filters(self, records):
        labels = []
        seen = set()
        for record in records:
            for label in record["values"]:
                if label in seen or label in FILTER_EXCLUDE or FILTER_EXCLUDE_RE.search(label):
                    continue
                seen.add(label)
                labels.append(label)
        min_coverage = max(2, int(len(records) * 0.03))
        candidates = []
        for label in labels:
            options = []
            lower = set()
            covered = 0
            overflow = False
            for record in records:
                value = record["values"].get(label)
                if not value:
                    continue
                covered += 1
                key = value.lower()
                if key in lower:
                    continue
                lower.add(key)
                if len(options) >= MAX_FILTER_OPTIONS:
                    overflow = True
                    break
                options.append(value)
            if overflow or len(options) < 2 or covered < min_coverage:
                continue
            candidates.append({"column": label, "options": options})

        def rank(item):
            label = item["column"]
            index = FILTER_PREFERRED.index(label) if label in FILTER_PREFERRED else len(FILTER_PREFERRED)
            return (index, len(item["options"]))

        candidates.sort(key=rank)
        return candidates[:MAX_FILTERS]

    def _build_sources(self, records):
        counts = {}
        labels = {}
        for record in records:
            source_id = record["sourceId"]
            counts[source_id] = counts.get(source_id, 0) + 1
            labels.setdefault(source_id, record["fileName"])
        ordered = sorted(counts, key=lambda source_id: (-counts[source_id], labels[source_id]))
        return [{"id": source_id, "label": labels[source_id], "count": counts[source_id]} for source_id in ordered]

    def filters_for(self, source_id):
        if not source_id or source_id == "all":
            return self._filters
        return self._source_filters.get(source_id, [])

    def load(self):
        with self._lock:
            try:
                stat = self.path.stat()
            except FileNotFoundError:
                self._stamp = None
                self._records = []
                self._filters = []
                self._sources = []
                self._source_filters = {}
                return self._records, self._filters, self._sources
            if stat.st_size > 20 * 1024 * 1024:
                raise ValueError("库存文件超过 20MB，请拆分或改用 JSON")
            stamp = (stat.st_mtime_ns, stat.st_size)
            if stamp == self._stamp:
                return self._records, self._filters, self._sources
            rows = self._rows()[:MAX_INVENTORY_ROWS]
            records = []
            seen_ids = {}
            for index, row in enumerate(rows):
                record = self._normalize(row, index)
                if record is not None:
                    base_id = record["id"]
                    count = seen_ids.get(base_id, 0) + 1
                    seen_ids[base_id] = count
                    if count > 1:
                        record["id"] = f"{base_id}#{count}"
                        record["stableKey"] = f"{record['stableKey']}#{count}"
                    records.append(record)
            self._records = records
            self._filters = self._build_filters(records)
            self._sources = self._build_sources(records)
            groups = {}
            for record in records:
                groups.setdefault(record["sourceId"], []).append(record)
            self._source_filters = {
                source_id: self._build_filters(group) for source_id, group in groups.items()
            }
            self._stamp = stamp
            return self._records, self._filters, self._sources


class RateLimiter:
    def __init__(self, limit, window_seconds=60):
        self.limit = limit
        self.window = window_seconds
        self._lock = threading.Lock()
        self._hits = {}

    def allow(self, key):
        now = time.monotonic()
        with self._lock:
            bucket = self._hits.get(key)
            if bucket is None:
                bucket = deque()
                self._hits[key] = bucket
            while bucket and now - bucket[0] > self.window:
                bucket.popleft()
            if len(bucket) >= self.limit:
                return False
            bucket.append(now)
            if len(self._hits) > 4096:
                stale = [k for k, v in self._hits.items() if not v or now - v[-1] > self.window]
                for item in stale[:1024]:
                    self._hits.pop(item, None)
            return True


def _verify_rs256(signing_input, signature_bytes, jwk):
    if not isinstance(jwk, dict) or jwk.get("kty") != "RSA":
        return False
    if jwk.get("use") not in (None, "sig"):
        return False
    if jwk.get("alg") not in (None, "RS256"):
        return False
    try:
        n_bytes = _b64decode(str(jwk["n"]))
        e_bytes = _b64decode(str(jwk["e"]))
    except Exception:
        return False
    n = int.from_bytes(n_bytes, "big")
    e = int.from_bytes(e_bytes, "big")
    k = (n.bit_length() + 7) // 8
    if k < 256 or e < 3 or len(signature_bytes) != k:
        return False
    sig_int = int.from_bytes(signature_bytes, "big")
    if sig_int >= n:
        return False
    em = pow(sig_int, e, n).to_bytes(k, "big")
    t = DIGEST_INFO_SHA256 + hashlib.sha256(signing_input).digest()
    ps_len = k - len(t) - 3
    if ps_len < 8:
        return False
    expected = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + t
    return hmac.compare_digest(em, expected)


class OidcVerifier:
    def __init__(self, issuer, jwks_uri, audiences=None, jwks_fetcher=None):
        self.issuer = str(issuer or DEFAULT_OIDC_ISSUER).rstrip("/")
        self.jwks_uri = str(jwks_uri or (self.issuer + "/jwks"))
        self.audiences = list(audiences or [])
        self._fetcher = jwks_fetcher
        self._lock = threading.Lock()
        self._keys = []
        self._fetched_at = 0.0

    def _fetch_jwks(self):
        if self._fetcher is not None:
            data = self._fetcher(self.jwks_uri)
        else:
            req = UrlRequest(self.jwks_uri, headers={"Accept": "application/json", "User-Agent": "IBMLabReagentsCloud/1.0"})
            with urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read(256 * 1024).decode("utf-8"))
        keys = data.get("keys") if isinstance(data, dict) else None
        return keys if isinstance(keys, list) else []

    def _get_keys(self, kid=None):
        now = time.time()
        with self._lock:
            need_refresh = (not self._keys) or (now - self._fetched_at > 3600)
            if not need_refresh and kid is not None:
                if not any(k.get("kid") == kid for k in self._keys if isinstance(k, dict)) and (now - self._fetched_at > 30):
                    need_refresh = True
            if need_refresh:
                try:
                    fetched = self._fetch_jwks()
                    if fetched:
                        self._keys = fetched
                        self._fetched_at = now
                except Exception as error:
                    print("oidc jwks fetch failed: %s" % error, file=sys.stderr, flush=True)
            keys = list(self._keys)
        if kid is not None:
            matched = [k for k in keys if isinstance(k, dict) and k.get("kid") == kid]
            return matched if matched else keys
        return keys

    def verify_id_token(self, token):
        if not token or not isinstance(token, str):
            return None
        parts = token.split(".")
        if len(parts) != 3 or not all(parts):
            return None
        header_b64, payload_b64, sig_b64 = parts
        try:
            header = json.loads(_b64decode(header_b64).decode("utf-8"))
            payload = json.loads(_b64decode(payload_b64).decode("utf-8"))
            sig_bytes = _b64decode(sig_b64)
        except Exception:
            return None
        if not isinstance(header, dict) or not isinstance(payload, dict):
            return None
        if header.get("alg") != "RS256":
            return None
        iss = str(payload.get("iss") or "").rstrip("/")
        if iss != self.issuer:
            return None
        now = _now()
        exp = payload.get("exp")
        if not isinstance(exp, (int, float)) or exp <= now:
            return None
        iat = payload.get("iat")
        if iat is not None and (not isinstance(iat, (int, float)) or iat > now + 60):
            return None
        nbf = payload.get("nbf")
        if nbf is not None and (not isinstance(nbf, (int, float)) or nbf > now + 60):
            return None
        if not self.audiences:
            return None
        aud = payload.get("aud")
        if isinstance(aud, str):
            aud_list = [aud]
        elif isinstance(aud, list) and all(isinstance(item, str) for item in aud):
            aud_list = aud
        else:
            return None
        if not any(item in self.audiences for item in aud_list):
            return None
        if len(aud_list) > 1:
            azp = payload.get("azp")
            if not isinstance(azp, str) or azp not in self.audiences:
                return None
        signing_input = (header_b64 + "." + payload_b64).encode("ascii")
        candidates = self._get_keys(header.get("kid"))
        if not any(_verify_rs256(signing_input, sig_bytes, jwk) for jwk in candidates):
            return None
        sub = _clean(payload.get("sub"))
        email = "" if payload.get("email_verified") is False else _norm_email(payload.get("email"))
        name = _clean(payload.get("name") or payload.get("preferred_username"))
        if not (sub or email):
            return None
        return {"sub": sub, "email": email, "name": name}


class DatabaseKeysStore:
    def __init__(self, path):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._stamp = None
        self._keys = {}
        self._updated_at = ""

    def load(self):
        with self._lock:
            try:
                stat = self.path.stat()
            except OSError:
                self._stamp = None
                self._keys = {}
                self._updated_at = ""
                return {}, ""
            stamp = (stat.st_mtime_ns, stat.st_size)
            if stamp == self._stamp:
                return dict(self._keys), self._updated_at
            try:
                raw = json.loads(self.path.read_text(encoding="utf-8-sig"))
            except (OSError, json.JSONDecodeError) as error:
                print("database keys load failed: %s" % error, file=sys.stderr, flush=True)
                self._stamp = stamp
                self._keys = {}
                self._updated_at = ""
                return {}, ""
            source = raw.get("keys") if isinstance(raw, dict) and isinstance(raw.get("keys"), dict) else (raw if isinstance(raw, dict) else {})
            keys = {}
            for db_id in DATABASE_KEY_IDS:
                val = str(source.get(db_id) or "").strip()
                if val:
                    keys[db_id] = val
            updated_at = str(raw.get("updatedAt") or "") if isinstance(raw, dict) else ""
            self._keys = keys
            self._updated_at = updated_at
            self._stamp = stamp
            return dict(self._keys), self._updated_at


class Service:
    def __init__(self, config, jwks_fetcher=None):
        self.config = config
        self.allowlist = AllowList(config.allowlist_file)
        self.inventory = Inventory(config.inventory_file, config.low_stock_threshold)
        self.database_keys = DatabaseKeysStore(config.database_keys_file)
        self.oidc = OidcVerifier(
            config.oidc_issuer,
            config.oidc_jwks_uri,
            config.oidc_audiences,
            jwks_fetcher=jwks_fetcher,
        )
        self.limiter = RateLimiter(config.rate_limit)

    def issue_token(self, member):
        issued = _now()
        payload = {
            "v": 1,
            "sub": member["sub"],
            "name": member["name"],
            "email": member["email"],
            "role": member["role"],
            "lab": self.config.lab_name,
            "iat": issued,
            "exp": issued + self.config.session_ttl,
            "jti": secrets.token_hex(8),
        }
        body = _b64encode(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        signing_input = (TOKEN_VERSION + "." + body).encode("ascii")
        signature = hmac.new(self.config.session_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        return TOKEN_VERSION + "." + body + "." + _b64encode(signature)

    def verify_token(self, token):
        try:
            version, body, signature = str(token).split(".")
        except ValueError:
            return None
        if version != TOKEN_VERSION:
            return None
        try:
            expected = hmac.new(
                self.config.session_secret.encode("utf-8"),
                (version + "." + body).encode("ascii"),
                hashlib.sha256,
            ).digest()
            provided = _b64decode(signature)
        except Exception:
            return None
        if not hmac.compare_digest(expected, provided):
            return None
        try:
            payload = json.loads(_b64decode(body).decode("utf-8"))
        except Exception:
            return None
        if not isinstance(payload, dict) or payload.get("v") != 1:
            return None
        now = _now()
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= now:
            return None
        if not isinstance(payload.get("iat"), int) or payload["iat"] > now + 60:
            return None
        if payload.get("lab") != self.config.lab_name:
            return None
        return payload

    def matches_static_token(self, token):
        return bool(self.config.static_token) and hmac.compare_digest(str(token), self.config.static_token)

    def matches_db_keys_access_code(self, code):
        expected = self.config.database_keys_access_code or self.config.static_token
        return bool(expected) and bool(code) and hmac.compare_digest(str(code), expected)

    def match(self, identity):
        member, field = self.allowlist.match(identity)
        if member is None:
            return None
        return {
            "matched": True,
            "labName": self.config.lab_name,
            "role": member["role"],
            "accessToken": self.issue_token(member),
            "_field": field,
        }

    def get_database_keys(self):
        keys, updated_at = self.database_keys.load()
        return {
            "labName": self.config.lab_name,
            "keys": keys,
            "updatedAt": updated_at,
        }

    def search(self, identity, request):
        records, filters, sources = self.inventory.load()
        source_id = _clean(request.get("sourceId"))
        if source_id and source_id != "all":
            records = [record for record in records if record["sourceId"] == source_id]
            filters = self.inventory.filters_for(source_id)
        query = _clean(request.get("query")).lower()[:300]
        raw_filters = request.get("filters")
        filters_in = raw_filters if isinstance(raw_filters, dict) else {}
        raw_ids = request.get("ids")
        id_set = {_clean(item) for item in raw_ids} if isinstance(raw_ids, list) else None
        stock_filter = _clean(request.get("stockLevel")).lower()

        def matches_filters(record):
            if id_set is not None:
                legacy_key = record.get("legacyStableKey") or ""
                legacy_id = legacy_key[6:] if legacy_key.startswith("cloud:") else legacy_key
                if (
                    record["id"] not in id_set
                    and record["stableKey"] not in id_set
                    and (not legacy_key or (legacy_key not in id_set and legacy_id not in id_set))
                ):
                    return False
            if stock_filter and record.get("stockLevel") != stock_filter:
                return False
            if query:
                haystack = " ".join(record["values"].values()).lower()
                if query not in haystack:
                    return False
            for column, expected in filters_in.items():
                if not isinstance(expected, str) or not expected.strip():
                    continue
                actual = record["values"].get(_clean(column))
                if actual is None:
                    return False
                wanted = expected.strip().lower()
                if actual.lower() != wanted and wanted not in actual.lower():
                    return False
            return True

        matched = [record for record in records if matches_filters(record)]
        try:
            offset = max(0, int(request.get("offset", 0)))
        except (TypeError, ValueError):
            offset = 0
        try:
            limit = int(request.get("limit", 50))
        except (TypeError, ValueError):
            limit = 50
        limit = max(1, min(100, limit))
        page = matched[offset:offset + limit]
        return {
            "total": len(matched),
            "offset": offset,
            "limit": limit,
            "labName": self.config.lab_name,
            "availableFilters": filters,
            "sources": sources,
            "records": page,
        }


class Handler(BaseHTTPRequestHandler):
    server_version = "IBMLabReagentsCloud/1.0"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    service = None

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))
        sys.stderr.flush()

    def _cors_origin(self):
        origin = self.headers.get("Origin")
        allowed = self.service.config.allow_origins
        if "*" in allowed:
            return "*"
        if origin and origin in allowed:
            return origin
        return None

    def _common_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        origin = self._cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

    def _send_json(self, status, payload, extra_headers=None):
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self._common_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status, message):
        self._send_json(status, {"error": message})

    def do_OPTIONS(self):
        self.send_response(204)
        self._common_headers()
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Lab-User-Name, X-Lab-Access-Code")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlsplit(self.path).path.rstrip("/")
        if path == "/healthz":
            self._send_json(200, {"ok": True, "labName": self.service.config.lab_name})
            return
        self._error(404, "not found")

    def do_POST(self):
        path = urlsplit(self.path).path.rstrip("/")
        if path not in ("/auth/match", "/search", "/database-keys"):
            self._error(404, "not found")
            return
        client_ip = self.headers.get("X-Real-IP") or self.client_address[0]
        if not self.service.limiter.allow(client_ip):
            self._send_json(429, {"error": "请求过于频繁，请稍后再试"}, {"Retry-After": "60"})
            return
        try:
            request = self._read_json()
        except ValueError as error:
            self._error(getattr(error, "status", 400), str(error))
            return
        if path == "/auth/match":
            self._handle_match(request)
        elif path == "/database-keys":
            self._handle_database_keys(request)
        else:
            self._handle_search(request)

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            raise ValueError("请求体不能为空")
        if length > MAX_BODY_BYTES:
            error = ValueError("请求体过大")
            error.status = 413
            raise error
        self.connection.settimeout(15)
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError("请求体必须是 UTF-8 JSON")
        if not isinstance(data, dict):
            raise ValueError("请求体必须是 JSON 对象")
        return data

    def _bearer_token(self):
        header = self.headers.get("Authorization", "")
        if not header.lower().startswith("bearer "):
            return ""
        return header[7:].strip()

    def _handle_match(self, request):
        identity = {
            "userName": request.get("userName"),
            "sub": request.get("sub") or request.get("userId"),
            "email": request.get("email"),
            "affiliation": request.get("affiliation"),
        }
        if self.service.config.static_token:
            token = self._bearer_token()
            if not token or not self.service.matches_static_token(token):
                self._send_json(200, {"matched": False, "labName": self.service.config.lab_name, "message": "访问令牌无效"})
                return
        if not any(_clean(value) for value in identity.values()):
            self._send_json(200, {"matched": False, "labName": self.service.config.lab_name, "message": "缺少登录身份信息"})
            return
        result = self.service.match(identity)
        if result is None:
            message = "当前账号不在实验室成员名单中" if not self.service.allowlist.is_empty() else "成员名单尚未配置，请联系管理员"
            self._send_json(200, {"matched": False, "labName": self.service.config.lab_name, "message": message})
            return
        field = result.pop("_field")
        self._send_json(200, result)
        self.log_message("match ok field=%s", field)

    def _authorize_member(self, request):
        token = self._bearer_token()
        payload = self.service.verify_token(token) if token else None
        if payload is None and token and self.service.matches_static_token(token):
            member, field = self.service.allowlist.match({
                "userName": request.get("userName"),
                "sub": request.get("sub"),
                "email": request.get("email"),
            })
            if member is None:
                self._error(403, "当前账号不在实验室成员名单中")
                return None
            payload = {"name": member["name"], "role": member["role"], "static": True, "field": field}
        if payload is None:
            self._error(401, "未授权：请先完成 /auth/match 获取访问令牌")
            return None
        if not payload.get("static"):
            has_strong_identity = any(_clean(payload.get(key)) for key in ("sub", "email"))
            member, _ = self.service.allowlist.match(payload, allow_name=not has_strong_identity)
            if member is None:
                self._error(403, "当前账号不在实验室成员名单中")
                return None
            payload["role"] = member["role"]
        return payload

    def _handle_search(self, request):
        payload = self._authorize_member(request)
        if payload is None:
            return
        try:
            result = self.service.search(payload, request)
        except Exception as error:
            self.log_message("search failed: %s", type(error).__name__)
            self._error(500, "库存数据加载失败，请联系管理员")
            return
        self._send_json(200, result)

    def _handle_database_keys(self, request):
        has_oidc = bool(self.service.config.oidc_audiences)
        allow_match = bool(self.service.config.allow_match_token_for_db_keys)
        if not has_oidc and not allow_match:
            self._error(503, "服务端尚未启用数据库 Key 自动授权")
            return
        token = self._bearer_token()
        if has_oidc and token:
            verified = self.service.oidc.verify_id_token(token)
            if verified is not None:
                member, field = self.service.allowlist.match(verified, allow_name=False)
                if member is None:
                    self._error(403, "当前账号不在实验室成员名单中")
                    return
                result = self.service.get_database_keys()
                self._send_json(200, result)
                self.log_message("database-keys ok mode=oidc field=%s count=%d", field, len(result["keys"]))
                return
        if allow_match:
            if self.service.config.database_keys_access_code:
                access_code = self.headers.get("X-Lab-Access-Code", "").strip()
                if not self.service.matches_db_keys_access_code(access_code):
                    self._error(401, "未授权：需要有效的实验室授权码（X-Lab-Access-Code）")
                    return
            payload = self._authorize_member(request)
            if payload is None:
                return
            result = self.service.get_database_keys()
            self._send_json(200, result)
            self.log_message("database-keys ok mode=match count=%d", len(result["keys"]))
            return
        self._error(401, "未授权：需要有效的科大 OIDC 身份令牌")


def build_server(config, jwks_fetcher=None):
    service = Service(config, jwks_fetcher=jwks_fetcher)
    handler = type("BoundHandler", (Handler,), {"service": service})
    httpd = ThreadingHTTPServer((config.bind, config.port), handler)
    httpd.daemon_threads = True
    return httpd


def main(argv=None):
    parser = argparse.ArgumentParser(description="iBM Lab reagents cloud API")
    parser.add_argument("--config", default="config.json", help="path to config.json")
    args = parser.parse_args(argv)
    try:
        config = Config(args.config)
    except ConfigError as error:
        print("配置错误：%s" % error, file=sys.stderr)
        return 2
    httpd = build_server(config)
    print("listening on %s:%d (lab=%s)" % (config.bind, config.port, config.lab_name), file=sys.stderr, flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
