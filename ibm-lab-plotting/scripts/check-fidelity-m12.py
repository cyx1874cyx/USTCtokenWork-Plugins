"""Exercise native key positions, Type 3 ToUnicode and paths without COM."""

import runpy
from pathlib import Path

import fitz
import numpy as np
from matplotlib.figure import Figure

lib = Path(__file__).resolve().parents[1] / "lib" / "studio"
m = runpy.run_path(str(lib / "origin_metrics.py"))
r = runpy.run_path(str(lib / "renderer.py"))
for encoding in [
    "/Differences [1 /s33]",
    "/Differences [1 /s27979 /other]",
    "/Differences [255 /s27979 /s37327]",
    "/Differences [1 /s65533]",
]:
    assert m["cjk_map"](encoding) is None
assert b"<01> <6D4B>" in m["cjk_map"]("/Differences [1 /s27979]")


def fixture():
    with fitz.open() as doc:
        page = doc.new_page(width=100, height=100)

        def obj(body, stream=None):
            n = doc.get_new_xref()
            doc.update_object(n, body)
            if stream:
                doc.update_stream(n, stream)
            return n

        enc = obj("<< /Type /Encoding /Differences [1 /s27979 /s37327] >>")
        glyph = obj("<<>>", b"1000 0 d0 10 10 600 600 re f")
        font = obj(f"""<< /Type /Font /Subtype /Type3 /Name /Demo /FirstChar 1 /LastChar 2
                    /Widths [1000 1000] /FontBBox [0 0 1000 1000] /FontMatrix [.001 0 0 .001 0 0]
                    /Encoding {enc} 0 R /CharProcs << /s27979 {glyph} 0 R /s37327 {glyph} 0 R >> >>""")
        doc.xref_set_key(page.xref, "Resources", f"<< /Font << /F {font} 0 R >> >>")
        page.set_contents(obj("<<>>", b"BT /F 12 Tf 10 30 Td <0102> Tj ET"))
        return doc.tobytes()


raw = fixture()
mapped = m["searchable_pdf"](raw, 65536)
assert m["searchable_pdf"](raw, 1) is None
assert "".join(c for c, _ in m["glyphs"](mapped)) == "测量"
assert m["searchable_pdf"](mapped, 65536) is None
assert np.array_equal(m["pixels"](raw, 508), m["pixels"](mapped, 508))

for kind, w, h in [("bar", 20, 10), ("scatter", 4, 4)]:
    plot = {"kind": kind, "size": 4, "color": "#FF0000"}
    label = {"pt": 10, "handle": [15, 10]}
    key = (np.array([15, 10]), w, h, np.array([1, 0, 0]))
    shifted = (key[0] + [0.25, -0.4], *key[1:])
    assert list(m["shape_shift"]([[key], [shifted]], plot, label)) == [-6, 9]
    assert m["shape_shift"]([[key], [shifted, shifted]], plot, label) is None

ax = Figure().subplots()


def pitch(y):
    (line,) = r["calibrated_line"](ax, range(len(y)), y, lw=1.3, ls="--")
    return sum(line._dash_pattern[1])


assert np.isclose(pitch([0, 1, 2]), 5.92)
assert 5.92 < pitch([0, 1, 0]) < 5.925
print("OK: Type 3 mapping, pixel identity, key ambiguity and bounded phase correction")
