"""Frozen M13 station holdout. Run from an empty experiment directory."""

import re
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
prev = runpy.run_path(str(HERE / "studio-m12.py"))
B, load, src = prev["B"], prev["load"], prev["SRC"]


def roster(previous):
    pool = load(previous / "roster.json")
    old = load(previous / "inputs.json")
    if len(old) != 192 or pool["seed"] != prev["SEED"]:
        raise ValueError("Expected the M12 manifest")
    index = (src / "gsod.html").read_text(encoding="utf8")
    names = sorted(set(re.findall(r'href="(\d{11}\.csv)"', index)), key=prev["rank"])[160:320]
    if len(names) != 160 or set(names).intersection(pool["files"]):
        raise ValueError("Expected the next 160 GSOD candidates")
    files = names + [code + ".zip" for code in prev["CODES"]]
    B["dump"](Path("roster.json"), {
        "old": sorted(set(pool["old"]).union(r["digest"] for r in old)),
        "stations": sorted(r["key"].split("/")[-1] for r in old),
        "files": {name: B["digest"](src / name) for name in files},
    })


def lock():
    values = prev["lock"]()
    for path in [Path(__file__), HERE / "studio-m13.md"]:
        values[path.name] = B["digest"](path)
    return values


def draw():
    pool = load("roster.json")
    files = pool["files"]
    for name, digest in files.items():
        if Path(name).name != name or B["digest"](src / name) != digest:
            raise ValueError("Station cache changed")
    used, seen = set(pool["stations"]), set(pool["old"])
    us = [prev["epa"](c, files[c + ".zip"], used, seen) for c in prev["CODES"]]
    weather = prev["noaa"](files, seen)
    result = []
    for cycle in range(12):
        for j in range(16):
            group = weather if (j + cycle) % 2 else us
            result.append(group[(j // 2 + cycle // 2) % len(group)].pop())
    stations = {r["key"].split("/")[-1] for r in result}
    if len(stations) != 192 or stations.intersection(pool["stations"]):
        raise ValueError("Station overlap")
    B["dump"](Path("inputs.json"), result)
    Path("inputs.sha").write_text(B["digest"](Path("inputs.json")), encoding="ascii")


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "roster":
        roster(Path(sys.argv[2]))
    elif action == "freeze":
        B["dump"](Path("freeze.json"), B["lock"]())
        B["dump"](Path("m13-freeze.json"), lock())
        print(B["digest"](Path("m13-freeze.json")))
    elif lock() != load("m13-freeze.json"):
        raise ValueError("M13 lock mismatch")
    elif action == "draw":
        draw()
    elif action == "run":
        B["run"](*map(int, sys.argv[2:]))
    elif action == "readers":
        prev["M11"]["readers"]()
    else:
        raise ValueError(action)
