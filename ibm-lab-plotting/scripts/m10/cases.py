"""Frozen drawing strata. X is record order except for the XY scatter stratum."""

from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2] / "lib" / "studio"
TYPES = (
    "solid",
    "dashed",
    "dotted",
    "dashdot",
    "scatter",
    "linePoints",
    "step",
    "bar",
    "error",
    "group",
    "mean",
    "linear",
    "quadratic",
    "reverse",
    "pair",
    "cjk",
)


def figure(samples, start):
    panels = []
    tables = []
    headers = []
    for j, (a, b) in enumerate(samples):
        n = start + j
        idx = n % 16
        kind = TYPES[idx]
        x = np.arange(len(a), dtype=float)
        if kind == "scatter":
            x = b
        width = (1.0, 1.3, 1.6, 2.0)[(n // 16 + idx) % 4]
        tick = (8, 10)[(n // 16 + idx) % 2]
        s = {
            "id": "s1",
            "y": 1,
            "kind": kind if idx in (4, 5, 6, 7) else "line",
            "color": "#166888",
            "label": "Signal",
            "width": width,
            "size": 4,
        }
        series = [s]
        values = [x, a]
        header = ["Index", "Signal"]
        if idx in (1, 2, 3):
            s["stroke"] = kind
        if kind in ("pair", "group"):
            values.append(b)
            header.append("Control")
            series.append(dict(s, id="s2", y=2, color="#DB622B", label="Control"))
        if kind == "group":
            for item in series:
                item["kind"] = "bar"
        if kind == "error":
            s.update(errorY=2, kind="linePoints")
            values.append(np.abs(b) * 0.08)
            header.append("Error")
        if kind in ("mean", "linear", "quadratic"):
            s["analysis"] = {
                "version": 1,
                "degree": idx - 10,
                "window": 5 if kind == "mean" else 0,
                "band": kind != "mean",
                "color": "#DB622B",
            }
        spec = {
            "schemaVersion": 1,
            "x": 0,
            "series": series,
            "title": "测量曲线"
            if kind == "cjk"
            else ("Trace ", "Sample ", "Run ", "Test ")[(n // 16 + idx // 2) % 4] + str(n + 1),
            "xlabel": "Index" if idx != 4 else "Control",
            "ylabel": "Signal",
            "reverse": kind == "reverse",
            "grid": False,
            "legend": True,
            "lx": 0.98,
            "ly": 0.04,
            "legendSize": tick,
            "titleSize": tick + 1,
            "xlabelSize": tick,
            "ylabelSize": tick,
            "tickSize": tick,
            "mm": [180, 110],
        }
        panels.append(
            {
                "plan": spec,
                "label": "abcd"[j],
                "x": 3 + 96 * (j % 2),
                "y": 3 + 76 * (j // 2),
                "w": 93,
                "h": 73,
            }
        )
        tables.append([arr.tolist() for arr in values])
        headers.append(header)
    return {
        "op": "originPlan",
        "spec": {"kind": "sheet", "width": 195, "height": 155, "panels": panels},
        "columns": tables,
        "headers": headers,
    }
