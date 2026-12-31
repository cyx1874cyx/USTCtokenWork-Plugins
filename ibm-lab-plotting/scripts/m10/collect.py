"""Select unopened tables by catalogue metadata, then draw once using a locked protocol."""

import csv
import hashlib
import io
import json
import re
import subprocess
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

SEED = "m10-50101c8-dec31"
COUNT = 192


def sha(data):
    return hashlib.sha256(data).hexdigest()


def roster(catalog, history):
    entries = list(csv.DictReader(catalog.open(encoding="utf-8-sig")))
    old = list(history.glob("*/sources/*.csv"))
    names = {p.stem.casefold().split("__")[-1] for p in old}
    titles = {r["Title"].casefold() for r in entries if r["Item"].casefold() in names}
    excluded = "iris|diabetes|wine|linnerud|breast.?cancer|simulat|synthetic|artificial|mock|fictitious|fantasy|hypothetic|generat|toy data|invented|example data|made.up|fictional|imaginary|quartets|pharmaverse|fake"
    pool = defaultdict(list)
    for r in entries:
        pkg, item, title = r["Package"], r["Item"], r["Title"]
        if (
            item.casefold() in names
            or title.casefold() in titles
            or re.search(excluded, f"{pkg} {item} {title}", re.IGNORECASE)
        ):
            continue
        if not (18 <= int(r["Rows"]) <= 15000 and int(r["n_numeric"]) >= 2 and int(r["Cols"]) <= 40):
            continue
        if not all(re.fullmatch(r"[a-zA-Z0-9_.-]+", s) for s in (pkg, item)):
            continue
        key = pkg + "/" + item
        pool[pkg].append((sha((SEED + key).encode()), key, title))
    menu = sorted((i, d, k, t) for group in pool.values() for i, (d, k, t) in enumerate(sorted(group)))
    manifest = {"seed": SEED, "old": sorted({sha(p.read_bytes()) for p in old}), "menu": menu}
    Path("roster.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf8")
    print(len(old), len(menu), len(pool))


def fetch(entry):
    _, _, key, title = entry
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", key) or ".." in key:
        raise ValueError(key)
    url = "https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/" + key + ".csv"
    try:
        raw = subprocess.run(
            ["curl.exe", "-fsS", "--max-time", "18", "--retry", "1", "--max-filesize", "8000000", url],
            timeout=42,
            capture_output=True,
            check=True,
        ).stdout
        reader = csv.reader(io.StringIO(raw.decode("utf-8-sig")))
        header = next(reader)
        rows = list(reader)
        cols = []
        for j in range(1, len(header)):
            if re.fullmatch(
                r"id|row|index|subject|patient|identifier|case|year|serial|.*_id",
                header[j],
                re.IGNORECASE,
            ):
                continue
            try:
                x = np.array(
                    [float(row[j]) if row[j] not in ("NA", "NaN", "") else np.nan for row in rows]
                )
            except (ValueError, IndexError):
                continue
            finite = x[np.isfinite(x)]
            if len(finite) >= 16 and len(np.unique(finite)) >= 5 and np.max(abs(finite)) <= 1e9:
                cols.append((j, x))
        for i, (j, x) in enumerate(cols):
            for k, y in cols[i + 1 :]:
                indices = np.flatnonzero(np.isfinite(x) & np.isfinite(y))
                if len(indices) < 16:
                    continue
                take = indices[np.linspace(0, len(indices) - 1, min(36, len(indices)), dtype=int)]
                pair = np.array([x[take], y[take]])
                if any(np.unique(col).size < 5 for col in pair):
                    continue
                if any(np.allclose(col, np.arange(1, len(rows) + 1)[take]) for col in pair):
                    continue
                return {
                    "key": key,
                    "title": title,
                    "sha": sha(raw),
                    "url": url,
                    "columns": [header[j], header[k]],
                    "rows": (take + 1).tolist(),
                    "data": pair.tolist(),
                    "digest": sha(pair.astype("<f8").tobytes()),
                }
        return {"key": key, "reason": "no numeric pair"}
    except (ValueError, StopIteration, subprocess.SubprocessError, csv.Error) as err:
        return {"key": key, "reason": type(err).__name__}


def draw():
    pool = json.loads(Path("roster.json").read_text(encoding="utf8"))
    seen = set(pool["old"])
    selected = []
    log = []
    with ThreadPoolExecutor(8) as executor:
        for start in range(0, len(pool["menu"]), 24):
            for row in executor.map(fetch, pool["menu"][start : start + 24]):
                if "reason" in row:
                    log.append(row)
                    continue
                keys = {
                    row["key"].split("/")[1].casefold(),
                    row["title"].casefold(),
                    row["digest"],
                    row["sha"],
                }
                if keys & seen:
                    log.append({"key": row["key"], "reason": "duplicate"})
                    continue
                seen.update(keys)
                selected.append(row)
                if len(selected) == COUNT:
                    break
            print(len(selected), flush=True)
            if len(selected) == COUNT:
                break
    Path("skipped.json").write_text(json.dumps(log), encoding="utf8")
    if len(selected) != COUNT:
        raise RuntimeError("insufficient qualified sources")
    with Path("inputs.json").open("x", encoding="utf8") as stream:
        json.dump(selected, stream, ensure_ascii=False, allow_nan=False)


if __name__ == "__main__":
    if sys.argv[1] == "roster":
        roster(Path(sys.argv[2]), Path(sys.argv[3]))
    elif sys.argv[1] == "draw":
        draw()
