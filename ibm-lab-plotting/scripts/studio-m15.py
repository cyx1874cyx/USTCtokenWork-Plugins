"""M15 station holdout and separate scoring of the display download."""

import re
import runpy
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
prev = runpy.run_path(str(HERE / "studio-m14.py"))
B, load, src = prev["B"], prev["load"], prev["src"]


def roster(previous):
    pool = load(previous / "roster.json")
    manifest = previous / "inputs.json"
    old = load(manifest)
    if (len(old) != 192 or len(pool["stations"]) != 384
            or B["digest"](manifest) != (previous / "inputs.sha").read_text().strip()):
        raise ValueError("Expected the M14 manifest")
    index = (src / "gsod.html").read_text(encoding="utf8")
    sampling = prev["prev"]["prev"]
    ranked = sorted(set(re.findall(r'href="(\d{11}\.csv)"', index)), key=sampling["rank"])
    names = ranked[480:800]
    if len(names) != 320 or set(names).intersection(pool["files"]):
        raise ValueError("Expected the fourth and fifth blocks of GSOD candidates")
    files = names
    B["dump"](Path("roster.json"), {
        "old": sorted(set(pool["old"]).union(r["digest"] for r in old)),
        "stations": sorted(set(pool["stations"]).union(r["key"].split("/")[-1] for r in old)),
        "files": {name: B["digest"](src / name) for name in files},
    })


def draw():
    pool = load("roster.json")
    files = pool["files"]
    sampling = prev["prev"]["prev"]
    for name, digest in files.items():
        if Path(name).name != name or B["digest"](src / name) != digest:
            raise ValueError("Station cache changed")
    names = sorted(files, key=sampling["rank"])
    seen = set(pool["old"])
    groups = []
    for start in (0, 160):
        block = {k: files[k] for k in names[start:start+160]}
        groups.extend(sampling["noaa"](block, seen))
    rows = [groups[(j + cycle) % 4].pop() for cycle in range(12) for j in range(16)]
    stations = {r["key"].split("/")[-1] for r in rows}
    if len(stations) != 192 or stations.intersection(pool["stations"]):
        raise ValueError("Station overlap")
    B["dump"](Path("inputs.json"), rows)
    Path("inputs.sha").write_text(B["digest"](Path("inputs.json")), encoding="ascii")


def lock():
    values = prev["lock"]()
    for path in [Path(__file__), HERE / "studio-m15.md"]:
        values[path.name] = B["digest"](path)
    return values


def copies(start, stop):
    """Replay only the PDF postprocessor. Never replace a primary score."""
    inputs = load("inputs.json")
    if B["digest"](Path("inputs.json")) != Path("inputs.sha").read_text().strip():
        raise ValueError("Input changed")
    metrics = runpy.run_path(str(B["LIB"] / "origin_metrics.py"))
    render = runpy.run_path(str(B["LIB"] / "renderer.py"))["execute"]
    for i in range(start, stop):
        folder = Path(f"run{i:02}")
        entry = load(folder / "result.json")
        if "displayError" not in entry.get("metrics", {}) or not entry.get("panels"):
            continue
        ref = (folder / "reference.pdf").read_bytes()
        raw = (folder / "reopened.pdf").read_bytes()
        outline = (folder / "outlined.pdf").read_bytes() if entry["panels"][0]["portable"] else None
        budget = 16 * 1024**2 - (folder / "original.opju").stat().st_size - len(raw) - len(outline or b"")
        visual = entry["metrics"]
        info = {"pageError": visual["pageError"], "unreadableGlyphs": visual["unreadableGlyphs"]}
        if info["unreadableGlyphs"]:
            budget -= len(metrics["searchable_pdf"](raw, budget) or b"")
        pdf = metrics["readable_display"](raw, ref, budget, info)
        samples = [np.asarray(r["data"]) for r in inputs[4*i:4*i+4]]
        req = B["CASES"]["figure"](samples, 4*i)
        layers = render(req)["layout"]["layers"]
        if visual.get("dashPaths"):
            solid = (folder / "solid.pdf").read_bytes()
            pdf = metrics["dash_display"](raw, solid, layers, ref, budget, info)
        if not pdf or any(info.get(k) != visual.get(k)
                          for k in ("displayError", "displayMapped", "dashPaths")):
            raise ValueError(f"Copy did not reproduce for {i}")
        scores = B["SCORE"]["assess"](ref, pdf, outline, req["spec"], layers)
        with (folder / "display.pdf").open("xb") as out:
            out.write(pdf)
        B["dump"](folder / "display.json", scores)


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "roster":
        roster(Path(sys.argv[2]))
    elif action == "freeze":
        B["dump"](Path("freeze.json"), B["lock"]())
        B["dump"](Path("m15-freeze.json"), lock())
        print(B["digest"](Path("m15-freeze.json")))
    elif lock() != load("m15-freeze.json"):
        raise ValueError("M15 lock mismatch")
    elif action == "draw":
        draw()
    elif action == "run":
        B["run"](*map(int, sys.argv[2:]))
    elif action == "readers":
        prev["prev"]["prev"]["M11"]["readers"]()
    elif action == "copies":
        copies(*map(int, sys.argv[2:]))
    else:
        raise ValueError(action)
