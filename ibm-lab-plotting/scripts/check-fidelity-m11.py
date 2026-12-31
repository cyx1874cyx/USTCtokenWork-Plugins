"""Check M11 rendering and native plans without launching Origin."""

import runpy
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parent
lib = root.parent / "lib" / "studio"
execute = runpy.run_path(str(lib / "renderer.py"))["execute"]
cases = runpy.run_path(str(root / "m10" / "cases.py"))
metrics = runpy.run_path(str(lib / "origin_metrics.py"))
x = np.arange(30)
request = cases["figure"]([(x + v, x) for v in [1e9, -1e9, 0, 0]], 0)
request["columns"][2][1] = (x * 1e-10).tolist()
request["columns"][3][0] = (1e10 + x).tolist()
plan = execute(request)
assert not plan["capabilities"]["unsupported"]
layers = plan["layout"]["layers"]
for layer, axis, offset, scale in zip(
    layers, "yyyx", [1e9, -1e9, 0, 1e10], [1, 1, 1e-9, 1], strict=True
):
    assert layer[axis]["offset"] == offset
    assert np.isclose(layer[axis]["scale"], scale, atol=0)
    assert any(
        "e" in item["text"] and item["text"][0] in "1+-" for item in layer["labels"]
    )
    units = np.array(layer["rect"][2:]) * 600 / 25.4
    assert np.allclose(units, np.rint(units))
assert layers[0]["y"]["limits"][0] > 9e8
assert request["columns"][1][1] == (x - 1e9).tolist()

label = {"font": "Microsoft YaHei", "text": "测量", "rotation": 0, "pt": 10}
points = np.array([[10, 10], [13.5, 10]])
span = ("MicrosoftYaHei", 10, points + 0.2)
anchor = metrics["cjk_anchor"]
assert np.array_equal(anchor(label, points, [span]), span[2])
assert anchor(label, points, [span, span]) is None
assert anchor(label, points, [("Other", 10, span[2])]) is None
assert anchor(label, points, [("MicrosoftYaHei", 10, points * 1.1)]) is None
assert anchor(dict(label, rotation=90), points, [span]) is None
print(
    "OK: signed offsets, exponent, unchanged data, physical dimensions, CJK anchor gates"
)
