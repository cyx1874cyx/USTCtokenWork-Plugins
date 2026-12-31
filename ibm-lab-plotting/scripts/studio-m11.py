"""M11 isolated experiment driver. Run from a new, empty experiment directory."""

import csv
import json
import re
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
M10 = HERE / "m10"
blind = runpy.run_path(str(M10 / "blind.py"))
collect = runpy.run_path(str(M10 / "collect.py"))
SEED = "m11-245e730"
PRIORITY = {
    "agridat",
    "folio",
    "aod",
    "OncoDataSets",
    "asaur",
    "MedDataSets",
    "medicaldata",
    "HSAUR",
    "drc",
    "CardioDataSets",
    "survival",
    "KMsurv",
    "NeuroDataSets",
    "texmex",
    "ratdat",
}


def roster(catalog, history, previous):
    with catalog.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    old = list(history.glob("*/sources/*.csv"))
    prior = json.loads(previous.read_text(encoding="utf8"))
    if not old or len(prior) != 192:
        raise ValueError("Missing prior exclusion sets")
    names = {p.stem.casefold().split("__")[-1] for p in old}
    names.update(r["key"].split("/")[1].casefold() for r in prior)
    titles = {r["Title"].casefold() for r in rows if r["Item"].casefold() in names}
    titles.update(r["title"].casefold() for r in prior)
    excluded = (
        "iris|diabetes|wine|linnerud|breast.?cancer|simulat|synthetic|artificial|mock|"
        "fictitious|fantasy|hypothetic|generat|toy data|invented|example data|made.up|"
        "fictional|imaginary|quartets|pharmaverse|fake|fivethirtyeight|crimedatasets|lahman"
    )
    menu = []
    for row in rows:
        pkg, item, title = row["Package"], row["Item"], row["Title"]
        if item.casefold() in names or title.casefold() in titles:
            continue
        if not (
            16 <= int(row["Rows"]) <= 60000
            and int(row["n_numeric"]) >= 2
            and int(row["Cols"]) <= 150
        ):
            continue
        if re.search(excluded, f"{pkg} {item} {title}", re.IGNORECASE):
            continue
        if not all(re.fullmatch(r"[a-zA-Z0-9_.-]+", s) for s in (pkg, item)):
            continue
        key = pkg + "/" + item
        menu.append(
            (
                int(pkg not in PRIORITY),
                collect["sha"]((SEED + key).encode()),
                key,
                title,
            )
        )
    seen = {collect["sha"](p.read_bytes()) for p in old}
    seen.update(r[k] for r in prior for k in ("sha", "digest"))
    blind["dump"](
        Path("roster.json"), {"seed": SEED, "old": sorted(seen), "menu": sorted(menu)}
    )
    print(len(old), len(menu), sum(x[0] == 0 for x in menu))


def lock():
    values = blind["lock"]()
    for file in [
        Path(__file__),
        HERE / "studio-m11.md",
        HERE / "studio-m10-report.mjs",
    ]:
        values[file.name] = blind["digest"](file)
    return values


def check():
    if lock() != json.loads(Path("m11-freeze.json").read_text(encoding="utf8")):
        raise ValueError("Frozen files changed")


def readers():
    import numpy as np
    import pypdfium2 as pdfium

    score = blind["SCORE"]
    cases = blind["CASES"]
    rows = json.loads(Path("inputs.json").read_text(encoding="utf8"))
    if blind["digest"](Path("inputs.json")) != Path("inputs.sha").read_text().strip():
        raise ValueError("Input changed")
    for i in range(48):
        folder = Path(f"run{i:02}")
        result = json.loads((folder / "result.json").read_text(encoding="utf8"))
        if not result.get("panels"):
            continue
        samples = [np.asarray(r["data"], dtype=float) for r in rows[i * 4 : i * 4 + 4]]
        panels = cases["figure"](samples, 4 * i)["spec"]["panels"]
        output = [{"ordinary": [], "portable": []} for _ in panels]
        for dpi in (96, 144, 216):
            images = {}
            for name in ("reference", "reopened", "outlined"):
                file = folder / (name + ".pdf")
                if name == "outlined" and not result["panels"][0]["portable"]:
                    continue
                with pdfium.PdfDocument(file) as doc:
                    page = doc[0]
                    bitmap = page.render(scale=dpi / 72, rev_byteorder=True)
                    images[name] = bitmap.to_numpy().copy()
                    bitmap.close()
                    page.close()
            for panel, entry in zip(panels, output, strict=True):
                box = [panel[k] for k in ("x", "y", "w", "h")]
                crops = {
                    k: score["crop"](v, box, dpi / 25.4) for k, v in images.items()
                }
                for key, name in (("ordinary", "reopened"), ("portable", "outlined")):
                    if name in crops:
                        entry[key].extend(
                            score["mismatch"]([(crops["reference"], crops[name])])
                        )
        blind["dump"](folder / "pdfium.json", output)


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "roster":
        roster(*map(Path, sys.argv[2:]))
    elif action == "freeze":
        blind["dump"](Path("freeze.json"), blind["lock"]())
        blind["dump"](Path("m11-freeze.json"), lock())
        print(blind["digest"](Path("m11-freeze.json")))
    else:
        check()
        if action == "draw":
            collect["draw"]()
            Path("inputs.sha").write_text(
                blind["digest"](Path("inputs.json")), encoding="ascii"
            )
        elif action == "run":
            blind["run"](*map(int, sys.argv[2:]))
        elif action == "readers":
            readers()
        else:
            raise ValueError(action)
