"""Windows/Origin M10. Run from an empty experiment directory, never inside the plugin."""

import base64
import hashlib
import json
import runpy
import sys
import time
import traceback
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CASES = runpy.run_path(str(HERE / "cases.py"))
LIB = CASES["ROOT"]
SCORE = runpy.run_path(str(HERE / "score.py"))


def dump(path, value):
    with path.open("x", encoding="utf8") as stream:
        json.dump(value, stream, ensure_ascii=False, allow_nan=False, indent=2)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def lock():
    files = (
        list(LIB.glob("*.py")) + list(HERE.glob("*.py")) + [HERE / "PROTOCOL.md", Path("roster.json")]
    )
    return {f.name: digest(f) for f in files}


def draw_case(app, index, inputs, renderer, worker):
    start = time.monotonic()
    first = index * 4
    samples = [np.array(row["data"], dtype=float) for row in inputs[first : first + 4]]
    req = CASES["figure"](samples, first)
    out = Path(f"run{index:02d}").resolve()
    out.mkdir()
    report = {
        "index": index,
        "types": [CASES["TYPES"][n % 16] for n in range(first, first + 4)],
        "sources": [r["key"] for r in inputs[first : first + 4]],
        "engineering": False,
    }
    try:
        plan = renderer["execute"](req)
        if plan["capabilities"]["unsupported"] or plan["capabilities"]["snapshot"]:
            raise ValueError(plan["capabilities"])
        ref = base64.b64decode(plan["base64"])
        (out / "reference.pdf").write_bytes(ref)
        project = worker["Project"](app, out, plan["layout"])
        project.build(req["columns"], req["headers"])
        file = project.verify(ref)
        integrity = file["integrity"]
        report["integrity"] = integrity
        report["metrics"] = file["visual"]
        report["engineering"] = bool(
            integrity["linked"]
            and len(integrity["appended"]) == 4
            and len(integrity["recalculated"])
            == sum("rule" in p for layer in project.layers for p in layer["plots"])
            and len(integrity["errorChecks"]) == integrity["errors"]
            and len(integrity["bindings"]) >= 4
        )
        report["seconds"] = round(time.monotonic() - start, 2)
        result = base64.b64decode(file["pdf"])
        outlined = base64.b64decode(file["outline"]) if file["outline"] else None
        report["panels"] = SCORE["assess"](ref, result, outlined, req["spec"], project.layers)
        report["hash"] = digest(out / "original.opju")
    except Exception as exc:  # noqa: BLE001 - record all failures in the denominator
        report["reason"] = str(exc)[:260]
        traceback.print_exc()
    dump(out / "result.json", report)
    print(index, report["engineering"], report.get("seconds"), report.get("reason", ""), flush=True)
    app.NewProject()


def run(shard, total):
    import win32com.client

    if lock() != json.loads(Path("freeze.json").read_text()):
        raise RuntimeError("M10 code or roster differs from frozen files")
    inputs = json.loads(Path("inputs.json").read_text(encoding="utf8"))
    if digest(Path("inputs.json")) != Path("inputs.sha").read_text().strip() or len(inputs) != 192:
        raise ValueError("unexpected manifest")
    renderer = runpy.run_path(str(LIB / "renderer.py"))
    worker = runpy.run_path(str(LIB / "origin_worker.py"))
    app = win32com.client.DispatchEx("Origin.Application")
    try:
        for i in range(shard, 48, total):
            draw_case(app, i, inputs, renderer, worker)
    finally:
        app.Exit()


if __name__ == "__main__":
    if sys.argv[1] == "freeze":
        dump(Path("freeze.json"), lock())
        print(digest(Path("freeze.json")))
    elif sys.argv[1] == "run":
        run(int(sys.argv[2]), int(sys.argv[3]))
