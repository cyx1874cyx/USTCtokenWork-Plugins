"""M17 station holdout and separate scoring of the display download."""

import re
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
prev = runpy.run_path(str(HERE / "studio-m16.py"))
B, load, src = prev["B"], prev["load"], prev["src"]


def roster(previous):
    pool = load(previous / "roster.json")
    manifest = previous / "inputs.json"
    old = load(manifest)
    if (len(old) != 192 or len(pool["stations"]) != 768
            or B["digest"](manifest) != (previous / "inputs.sha").read_text().strip()):
        raise ValueError("Expected the M16 manifest")
    index = (src / "gsod.html").read_text(encoding="utf8")
    sampling = prev["prev"]["prev"]["prev"]["prev"]
    ranked = sorted(set(re.findall(r'href="(\d{11}\.csv)"', index)), key=sampling["rank"])
    names = ranked[1120:1440]
    if len(names) != 320 or set(names).intersection(pool["files"]):
        raise ValueError("Expected the eighth and ninth blocks of GSOD candidates")
    files = names
    B["dump"](Path("roster.json"), {
        "old": sorted(set(pool["old"]).union(r["digest"] for r in old)),
        "stations": sorted(set(pool["stations"]).union(r["key"].split("/")[-1] for r in old)),
        "files": {name: B["digest"](src / name) for name in files},
    })


def lock():
    values = prev["lock"]()
    for path in [Path(__file__), HERE / "studio-m17.md"]:
        values[path.name] = B["digest"](path)
    return values


copies = prev["copies"]


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "roster":
        roster(Path(sys.argv[2]))
    elif action == "freeze":
        B["dump"](Path("freeze.json"), B["lock"]())
        B["dump"](Path("m17-freeze.json"), lock())
        print(B["digest"](Path("m17-freeze.json")))
    elif lock() != load("m17-freeze.json"):
        raise ValueError("M17 lock mismatch")
    elif action == "draw":
        prev["prev"]["draw"]()
    elif action == "run":
        B["run"](*map(int, sys.argv[2:]))
    elif action == "readers":
        prev["prev"]["prev"]["prev"]["prev"]["M11"]["readers"]()
    elif action == "copies":
        copies(*map(int, sys.argv[2:]))
    else:
        raise ValueError(action)
