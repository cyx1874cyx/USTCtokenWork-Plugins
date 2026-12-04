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


def config_path(directory):
    return Path(directory).resolve() / CONFIG_NAME


def allowlist_path(directory):
    directory = Path(directory).resolve()
    config = read_json(config_path(directory), {})
    relative = str(config.get("allowlistFile") or ALLOWLIST_NAME)
    path = Path(relative)
    return path if path.is_absolute() else (directory / path)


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
        "allowlistFile": ALLOWLIST_NAME,
        "inventoryFile": "data/inventory.csv",
    }
    write_json(path, config)
    allow = allowlist_path(directory)
    if not allow.exists():
        write_json(allow, {"members": []})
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
                "%-10s %-28s %-12s %-24s %s"
                % (
                    member.get("name", ""),
                    member.get("email", ""),
                    member.get("gid", ""),
                    member.get("sub", ""),
                    member.get("role", "member"),
                )
            )
        return
    if args.action == "add":
        if not any([args.name, args.email, args.gid, args.sub]):
            raise SystemExit("至少提供 name / email / gid / sub 之一")
        entry = {
            "name": (args.name or "").strip(),
            "email": (args.email or "").strip().lower(),
            "gid": (args.gid or "").strip(),
            "sub": (args.sub or "").strip(),
            "role": (args.role or "member").strip(),
        }
        for index, member in enumerate(members):
            same = (
                (entry["sub"] and entry["sub"] == member.get("sub"))
                or (entry["email"] and entry["email"] == member.get("email"))
                or (entry["gid"] and entry["gid"] == member.get("gid"))
            )
            if same:
                members[index] = entry
                write_json(path, data)
                print("已更新成员：%s" % (entry["name"] or entry["email"] or entry["gid"] or entry["sub"]))
                return
        members.append(entry)
        write_json(path, data)
        print("已添加成员：%s" % (entry["name"] or entry["email"] or entry["gid"] or entry["sub"]))
        return
    if args.action == "remove":
        if not any([args.name, args.email, args.gid, args.sub]):
            raise SystemExit("至少提供 name / email / gid / sub 之一用于删除")
        kept = []
        removed = 0
        for member in members:
            same = (
                (args.sub and args.sub == member.get("sub"))
                or (args.email and args.email.lower() == member.get("email"))
                or (args.gid and args.gid == member.get("gid"))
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


def cmd_check(args):
    sys.path.insert(0, str(DEFAULT_DIR))
    from app import Config, Inventory  # noqa: E402

    config = Config(config_path(args.dir))
    allow = read_json(allowlist_path(args.dir), {"members": []})
    inventory = Inventory(config.inventory_file)
    records, filters = inventory.load()
    print("配置文件：%s" % config.path)
    print("成员数量：%d" % len(allow.get("members", [])))
    print("库存文件：%s" % config.inventory_file)
    print("库存条目：%d" % len(records))
    print("筛选字段：%s" % (", ".join(item["column"] for item in filters) or "无"))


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
    members.add_argument("--gid")
    members.add_argument("--sub")
    members.add_argument("--role", default="member")
    members.set_defaults(func=cmd_members)

    check = sub.add_parser("check", help="validate config, allowlist and inventory")
    check.set_defaults(func=cmd_check)

    args = parser.parse_args(argv)
    args.func(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
