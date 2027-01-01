"""Exercise combined display and ToUnicode repair without Origin."""

import runpy
from pathlib import Path

import fitz
import numpy as np
from matplotlib.figure import Figure

here = Path(__file__).resolve().parent
m12 = runpy.run_path(str(here / "check-fidelity-m12.py"))
m13 = runpy.run_path(str(here / "check-fidelity-m13.py"))
metrics = m13["metrics"]


def mixed(pdf):
    with fitz.open(stream=m12["raw"], filetype="pdf") as doc:
        page = doc[0]
        page.set_mediabox(fitz.Rect(0, 0, 120, 120))
        page.insert_font(fontname="helv")
        with fitz.open(stream=pdf, filetype="pdf") as source:
            stream = source[0].read_contents()
        doc.update_stream(page.get_contents()[0], stream + b"\nBT /F 1000 Tf 0 -2000 Td <0102> Tj ET")
        return doc.tobytes()


reference = mixed(m13["reference"])
raw = mixed(m13["fixture"](0.005, 0.01, 1, 0.5, 1400))
info = {"unreadableGlyphs": 2}
combined = metrics["readable_display"](raw, reference, 65536, info)
assert combined and info["displayMapped"]
assert "".join(c for c, _ in metrics["glyphs"](combined)) == "ABC测量"
display = metrics["display_pdf"](raw, reference, 65536, {})
assert np.array_equal(metrics["pixels"](combined, 508), metrics["pixels"](display, 508))
limited = {"unreadableGlyphs": 2}
fallback = metrics["readable_display"](raw, reference, len(display), limited)
assert fallback and "displayMapped" not in limited
assert metrics["readable_display"](raw, reference, 1, {}) is None
assert metrics["readable_display"](reference, reference, 65536, {}) is None
# One half native unit is the maximum permitted displacement per edge
# when the extent is already on the grid.
for dpi in (96, 144, 300):
    fig = Figure(figsize=(195 / 25.4, 155 / 25.4), dpi=dpi)
    units = fig.get_size_inches() * 600
    ax = fig.add_axes([0.16, 0.19, 1800 / units[0], 1165 / units[1]])
    spec = {"title": "", "series": [{"kind": "bar"}], "legend": False}
    m12["r"]["position"](fig, ax, spec, {})
    left, bottom, width, height = ax.get_position().bounds
    assert abs(bottom - 0.19) * units[1] <= 0.5
    assert abs(left - 0.16) * units[0] <= 0.5
    edge = bottom * units[1] + 440 * 600 / 72 - units[1]
    assert np.isclose(edge, round(edge), rtol=0, atol=1e-8)
    assert np.allclose([width, height] * units, [1800, 1165])
print("M14 combined mapping, fallback and page grid checks passed")
