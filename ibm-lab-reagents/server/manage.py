#!/usr/bin/env python3
"""Admin CLI for the iBM Lab reagents cloud API."""

import argparse
import json
import os
import secrets
import sys
from pathlib import Path

DEFAULT_DIR = Path(__file__).resolve().parent
CONFIG_NAME = "config.json"
ALLOWLIST_NAME = "allowlist.json"
DATABASE_KEYS_NAME = "database-keys.json"
DATABASE_KEY_IDS = ("scopus", "wos", "openalex", "semanticscholar", "core", "pubmed", "crossref", "arxiv")


def config_path(directory):
    return Path(directory).resolve() / CONFIG_NAME


def allowlist_path(directory):
    directory = Path(directory).resolve()
    config = read_json(config_path(directory), {})
    relative = str(config.get("allowlistFile") or ALLOWLIST_NAME)
    path = Path(relative)
    return path if path.is_absolute() else (directory / path)


def database_keys_path(directory):
    directory = Path(directory).resolve()
    config = read_json(config_path(directory), {})
    relative = str(config.get("databaseKeysFile") or DATABASE_KEYS_NAME)
    path = Path(relative)
    return path if path.is_absolute() else (directory / path)


def _mask_key(value):
    text = str(value or "").strip()
    if len(text) <= 6:
        return "*" * len(text)
    return text[:3] + "..." + text[-3:]


def write_json(path, data):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.chmod(tmp, 0o600)
    try:
        stat = path.stat()
        os.chown(tmp, stat.st_uid, stat.st_gid)
    except (FileNotFoundError, PermissionError, AttributeError):
        pass
    os.replace(tmp, path)


def read_json(path, fallback):
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return fallback
    except json.JSONDecodeError as error:
        raise SystemExit("%s 不是合法 JSON：%s" % (path, error))


def cmd_init(args):
    directory = Path(args.dir).resolve()
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "data").mkdir(exist_ok=True)
    path = config_path(directory)
    if path.exists() and not args.force:
        raise SystemExit("配置已存在：%s（使用 --force 覆盖，会重置 sessionSecret）" % path)
    config = {
        "labName": args.lab_name,
        "bind": "127.0.0.1",
        "port": args.port,
        "sessionTtlSeconds": 1800,
        "sessionSecret": secrets.token_urlsafe(48),
        "staticToken": "",
        "allowOrigins": ["*"],
        "rateLimitPerMinute": 60,
        "lowStockThreshold": 1,
        "allowlistFile": ALLOWLIST_NAME,
        "inventoryFile": "data/inventory.csv",
        "databaseKeysFile": DATABASE_KEYS_NAME,
        "oidcIssuer": "https://id.ustc.edu.cn/oidc",
        "oidcJwksUri": "https://id.ustc.edu.cn/oidc/jwks",
        "oidcAudience": [],
    }
    write_json(path, config)
    allow = allowlist_path(directory)
    if not allow.exists():
        write_json(allow, {"members": []})
    db_keys = database_keys_path(directory)
    if not db_keys.exists():
        write_json(db_keys, {"keys": {}})
    example = directory / "data" / "inventory.example.csv"
    if not example.exists():
        example.write_text(
            "名称,规格,CAS,数量,存放位置\n无水乙醇,AR 500mL,64-17-5,3 瓶,防爆柜-1层\n",
            encoding="utf-8-sig",
        )
    print("已初始化：%s" % path)


def cmd_members(args):
    path = allowlist_path(args.dir)
    data = read_json(path, {"members": []})
    if not isinstance(data, dict) or not isinstance(data.get("members"), list):
        raise SystemExit("allowlist.json 格式错误")
    members = data["members"]
    if args.action == "list":
        if not members:
            print("成员名单为空")
            return
        for member in members:
            print(
                "%-10s %-28s %-24s %s"
                % (
                    member.get("name", ""),
                    member.get("email", ""),
                    member.get("sub", ""),
                    member.get("role", "member"),
                )
            )
        return
    if args.action == "add":
        if not any([args.name, args.email, args.sub]):
            raise SystemExit("至少提供 name / email / sub 之一")
        entry = {
            "name": (args.name or "").strip(),
            "email": (args.email or "").strip().lower(),
            "sub": (args.sub or "").strip(),
            "role": (args.role or "member").strip(),
        }
        for index, member in enumerate(members):
            same = (
                (entry["sub"] and entry["sub"] == member.get("sub"))
                or (entry["email"] and entry["email"] == member.get("email"))
            )
            if same:
                members[index] = entry
                write_json(path, data)
                print("已更新成员：%s" % (entry["name"] or entry["email"] or entry["sub"]))
                return
        members.append(entry)
        write_json(path, data)
        print("已添加成员：%s" % (entry["name"] or entry["email"] or entry["sub"]))
        return
    if args.action == "remove":
        if not any([args.name, args.email, args.sub]):
            raise SystemExit("至少提供 name / email / sub 之一用于删除")
        kept = []
        removed = 0
        for member in members:
            same = (
                (args.sub and args.sub == member.get("sub"))
                or (args.email and args.email.lower() == member.get("email"))
                or (args.name and args.name == member.get("name"))
            )
            if same:
                removed += 1
            else:
                kept.append(member)
        data["members"] = kept
        write_json(path, data)
        print("已删除 %d 个成员" % removed)
        return
    raise SystemExit("未知操作：%s" % args.action)


def cmd_db_keys(args):
    import datetime

    path = database_keys_path(args.dir)
    data = read_json(path, {"keys": {}})
    if not isinstance(data, dict):
        raise SystemExit("database-keys.json 格式错误")
    keys = data.get("keys")
    if not isinstance(keys, dict):
        keys = {}
        data["keys"] = keys
    if args.action == "list":
        configured = [(db_id, str(keys.get(db_id) or "").strip()) for db_id in DATABASE_KEY_IDS if str(keys.get(db_id) or "").strip()]
        if not configured:
            print("尚未配置任何数据库 API Key")
            return
        for db_id, val in configured:
            print("%-18s %s" % (db_id, _mask_key(val)))
        return
    db_id = str(args.database or "").strip().lower()
    if db_id not in DATABASE_KEY_IDS:
        raise SystemExit("未知数据库：%s（可选：%s）" % (db_id, ", ".join(DATABASE_KEY_IDS)))
    if args.action == "set":
        val = str(args.key or "").strip()
        if not val:
            raise SystemExit("请提供非空的 --key")
        keys[db_id] = val
        data["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
        write_json(path, data)
        print("已保存数据库 Key：%s (%s)" % (db_id, _mask_key(val)))
        return
    if args.action == "remove":
        if db_id in keys:
            keys.pop(db_id, None)
            data["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
            write_json(path, data)
            print("已移除数据库 Key：%s" % db_id)
        else:
            print("未配置该数据库 Key：%s" % db_id)
        return
    raise SystemExit("未知操作：%s" % args.action)


def cmd_check(args):
    sys.path.insert(0, str(DEFAULT_DIR))
    from app import Config, DatabaseKeysStore, Inventory  # noqa: E402

    config = Config(config_path(args.dir))
    allow = read_json(allowlist_path(args.dir), {"members": []})
    inventory = Inventory(config.inventory_file)
    records, filters, sources = inventory.load()
    db_keys, _ = DatabaseKeysStore(config.database_keys_file).load()
    print("配置文件：%s" % config.path)
    print("成员数量：%d" % len(allow.get("members", [])))
    print("库存文件：%s" % config.inventory_file)
    print("库存条目：%d" % len(records))
    print("筛选字段：%s" % (", ".join(item["column"] for item in filters) or "无"))
    print("文件来源：%s" % (", ".join("%s(%d)" % (item["label"], item["count"]) for item in sources) or "无"))
    print("数据库 Key：%s" % (", ".join(sorted(db_keys.keys())) or "无"))
    print("OIDC Audience：%s" % (", ".join(config.oidc_audiences) or "未配置（/database-keys 将拒绝访问）"))


def main(argv=None):
    parser = argparse.ArgumentParser(description="iBM Lab reagents cloud API admin")
    parser.add_argument("--dir", default=str(DEFAULT_DIR), help="service directory (default: alongside this script)")
    sub = parser.add_subparsers(dest="command", required=True)

    init = sub.add_parser("init", help="create config.json, allowlist.json and data directory")
    init.add_argument("--force", action="store_true")
    init.add_argument("--lab-name", default="实验室云端库存")
    init.add_argument("--port", type=int, default=18760)
    init.set_defaults(func=cmd_init)

    members = sub.add_parser("members", help="manage the allowlist")
    members.add_argument("action", choices=["list", "add", "remove"])
    members.add_argument("--name")
    members.add_argument("--email")
    members.add_argument("--sub")
    members.add_argument("--role", default="member")
    members.set_defaults(func=cmd_members)

    db_keys = sub.add_parser("db-keys", help="manage shared database API keys")
    db_keys.add_argument("action", choices=["list", "set", "remove"])
    db_keys.add_argument("--database", choices=list(DATABASE_KEY_IDS))
    db_keys.add_argument("--key")
    db_keys.set_defaults(func=cmd_db_keys)

    check = sub.add_parser("check", help="validate config, allowlist and inventory")
    check.set_defaults(func=cmd_check)

    args = parser.parse_args(argv)
    args.func(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
