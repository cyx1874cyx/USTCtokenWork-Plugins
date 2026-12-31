"""Local M10 regression with real PDF text and Matplotlib paths. No Origin required."""

import runpy
from pathlib import Path

import fitz
import matplotlib
import numpy as np
from matplotlib.figure import Figure

root = Path(__file__).resolve().parents[1] / "lib" / "studio"
plot = runpy.run_path(str(root / "renderer.py"))["calibrated_line"]
metrics = runpy.run_path(str(root / "origin_metrics.py"))
ax = Figure().subplots()
defaults = matplotlib.rcParams.copy()
for style, period in [("--", 7.30), (":", 3.09), ("-.", 12.69)]:
    (curve,) = plot(ax, [0, 1], [0, 1], lw=1.6, ls=style)
    assert curve.get_linestyle() == style and curve.get_dash_capstyle() == "round"
    assert np.isclose(sum(curve._dash_pattern[1]), period)
for key in ("dashed_pattern", "dotted_pattern", "dashdot_pattern", "dash_capstyle", "scale_dashes"):
    assert matplotlib.rcParams["lines." + key] == defaults["lines." + key]


def pdf(dx=0, dy=0, title="Test"):
    with fitz.open() as doc:
        page = doc.new_page()
        for x, y, text in [(90, 50, title), (65, 155, "1"), (120, 155, "2")]:
            page.insert_text((x + dx, y + dy), text, fontsize=10)
        return doc.tobytes()


layer = {
    "rect": [20, 20, 40, 30],
    "x": {"pt": 10},
    "y": {"pt": 10},
    "labels": [{"text": "Test", "pos": [35, 17.6], "pt": 10}],
}
ref = pdf()
assert list(metrics["text_shifts"](ref, pdf(1, -1), [layer])) == [(1, 0, -8, 8)]
assert not list(metrics["text_shifts"](ref, pdf(1, 1, "Other"), [layer]))
assert not list(metrics["tick_shifts"](ref, pdf(1, 0), [layer]))
assert list(metrics["tick_shifts"](ref, pdf(1, 1), [layer])) == [(1, "x", 47)]
print("OK: dash cycles, rc isolation, editable text and perpendicular tick offsets")
