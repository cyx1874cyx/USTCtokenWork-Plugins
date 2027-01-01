"""M12. Work in a fresh directory. The station archive cache is local only."""

import csv
import hashlib
import io
import json
import math
import re
import runpy
import sys
import zipfile
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
M11 = runpy.run_path(str(HERE / "studio-m11.py"))
B = M11["blind"]
SRC = Path("sources")
SEED = "M12-EB38447"
CODES = ("44201", "42401", "42602", "42101")


def rank(key):
    return hashlib.sha256((SEED + key).encode()).hexdigest()


def load(file):
    return json.loads(Path(file).read_text(encoding="utf8"))


def roster(prior):
    older = [r for file in prior for r in load(file)]
    if len(prior) != 2 or len(older) != 384:
        raise ValueError("Supply both M10 and M11 inputs.json")
    index = (SRC / "gsod.html").read_text(encoding="utf8")
    names = sorted(set(re.findall(r'href="(\d{11}\.csv)"', index)), key=rank)[:160]
    if len(names) != 160:
        raise ValueError("GSOD index incomplete")
    required = [f"{code}.zip" for code in CODES]
    missing = [name for name in names if not (SRC / name).is_file()]
    B["dump"](
        Path("roster.json"),
        {
            "seed": SEED,
            "old": sorted({r["digest"] for r in older}),
            "missing": missing,
            "files": {
                name: B["digest"](SRC / name)
                for name in required + names
                if name not in missing
            },
        },
    )


def lock():
    values = M11["lock"]()
    for file in (Path(__file__), HERE / "studio-m12.md"):
        values[file.name] = B["digest"](file)
    return values


def sample(key, title, url, source, columns, points, seen):
    rows = sorted(points.items())
    if len(rows) < 36:
        return None
    take = [rows[i] for i in np.linspace(0, len(rows) - 1, 36, dtype=int)]
    pair = np.array([[x, y] for _, (_, x, y) in take], dtype="<f8").T
    if min(len(np.unique(col)) for col in pair) < 5:
        return None
    digest = hashlib.sha256(pair.tobytes()).hexdigest()
    if digest in seen:
        return None
    seen.add(digest)
    return {
        "key": key,
        "title": title,
        "url": url,
        "sha": source,
        "columns": columns,
        "rows": [n for _, (n, _, _) in take],
        "dates": [d for d, _ in take],
        "data": pair.tolist(),
        "digest": digest,
    }


def epa(code, digest, used, seen):
    columns = ["Arithmetic Mean", "1st Max Value"]
    groups = {}
    with zipfile.ZipFile(SRC / f"{code}.zip") as z:
        item = z.getinfo(f"daily_{code}_2024.csv")
        if item.file_size > 300_000_000:
            raise ValueError("Oversized EPA table")
        with z.open(item) as f:
            for n, r in enumerate(
                csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig")), 1
            ):
                site = "-".join(r[k] for k in ["State Code", "County Code", "Site Num"])
                if site in used or r["Parameter Code"] != code:
                    continue
                key = (
                    site,
                    r["POC"],
                    r["Sample Duration"],
                    r["Pollutant Standard"],
                    r["Units of Measure"],
                    r["Event Type"],
                )
                try:
                    x, y = map(float, (r[k] for k in columns))
                except ValueError:
                    continue
                if math.isfinite(x) and math.isfinite(y):
                    groups.setdefault(key, {}).setdefault(r["Date Local"], (n, x, y))
    selected = []
    for key in sorted(groups, key=lambda k: rank(code + "|".join(k))):
        if key[0] in used:
            continue
        row = sample(
            "EPA/" + code + "/" + key[0],
            " · ".join(key),
            f"https://aqs.epa.gov/aqsweb/airdata/daily_{code}_2024.zip",
            digest,
            columns,
            groups[key],
            seen,
        )
        if row:
            used.add(key[0])
            selected.append(row)
            if len(selected) == 24:
                return selected
    raise ValueError(f"Not enough EPA sites for {code}")


def noaa(files, seen):
    groups = [[], []]
    pairs = [["TEMP", "DEWP"], ["WDSP", "MXSPD"]]
    for name in sorted((k for k in files if k.endswith(".csv")), key=rank):
        if not re.fullmatch(r"\d{11}\.csv", name):
            raise ValueError("Invalid station file")
        with (SRC / name).open(encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        index = int(len(groups[0]) > len(groups[1]))
        points = {}
        for n, r in enumerate(rows, 1):
            if r["STATION"] != name[:-4] or not r["DATE"].startswith("2024-"):
                continue
            try:
                x, y = map(float, (r[k] for k in pairs[index]))
            except ValueError:
                continue
            if all(math.isfinite(v) and -200 < v < 900 for v in (x, y)):
                points.setdefault(r["DATE"], (n, x, y))
        if not points:
            continue
        row = sample(
            "NOAA/" + name[:-4],
            rows[0]["NAME"],
            "https://noaa-gsod-pds.s3.amazonaws.com/2024/" + name,
            files[name],
            pairs[index],
            points,
            seen,
        )
        if row:
            groups[index].append(row)
        if all(len(group) == 48 for group in groups):
            return groups
    raise ValueError("Not enough independent GSOD stations")


def draw():
    pool = load("roster.json")
    for name, digest in pool["files"].items():
        if Path(name).name != name or B["digest"](SRC / name) != digest:
            raise ValueError("Station cache changed")
    used, seen = set(), set(pool["old"])
    us = [epa(c, pool["files"][c + ".zip"], used, seen) for c in CODES]
    weather = noaa(pool["files"], seen)
    # Every stratum sees six EPA and six NOAA stations. Rotate variable pairs.
    result = []
    for cycle in range(12):
        for j in range(16):
            group = weather if (j + cycle) % 2 else us
            result.append(group[(j // 2 + cycle // 2) % len(group)].pop())
    B["dump"](Path("inputs.json"), result)
    Path("inputs.sha").write_text(B["digest"](Path("inputs.json")), encoding="ascii")


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "roster":
        roster(sys.argv[2:])
    elif action == "freeze":
        B["dump"](Path("freeze.json"), B["lock"]())
        B["dump"](Path("m12-freeze.json"), lock())
        print(B["digest"](Path("m12-freeze.json")))
    else:
        if lock() != load("m12-freeze.json"):
            raise ValueError("M12 lock mismatch")
        if action == "draw":
            draw()
        elif action == "run":
            B["run"](*map(int, sys.argv[2:]))
        elif action == "readers":
            M11["readers"]()
        else:
            raise ValueError(action)
