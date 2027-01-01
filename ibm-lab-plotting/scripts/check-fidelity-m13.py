"""Origin-style PDF transforms, no COM or calibration files required."""
import runpy
from pathlib import Path

import fitz

metrics = runpy.run_path(str(Path(__file__).resolve().parents[1] / "lib/studio/origin_metrics.py"))


def fixture(x, y, u, v, delta):
    with fitz.open() as doc:
        page = doc.new_page(width=120, height=120)
        page.insert_text((10, 10), "ABC")
        stream = f"""{x} 0 0  {y} 0 0 cm
0 0 {120/x} {120/y} re W* n
{u} 0 0 -{v} 0 {120/y} cm
1 0 0 -1 1000 2000 cm
BT
/helv 1000 Tf
(A) Tj
{delta} 0 Td (B) Tj
{delta} 0 Td (C) Tj
ET"""
        doc.update_stream(page.get_contents()[0], stream.encode("ascii"))
        return doc.tobytes()


reference = fixture(0.01, 0.01, 1, 1, 700)
correct = metrics["display_pdf"]
assert correct(reference, reference, 100000, {}) is None
assert correct(fixture(0.01, 0.02, 1, 1, 1400), reference, 100000, {}) is None
for raw in [
    fixture(0.01, 0.02, 1, 0.5, 1400),
    fixture(0.005, 0.005, 1, 1, 700),
    fixture(0.005, 0.01, 1, 0.5, 1400),
]:
    visual = {}
    pdf = correct(raw, reference, 100000, visual)
    assert pdf and visual["displaySpacingRatio"] == 1
    assert visual["displayError"] < metrics["page_error"](reference, raw)
    assert correct(raw, reference, 1, {}) is None
    assert correct(raw, reference, 100000, {"pageError": 0}) is None
print("M13 display correction checks passed")
