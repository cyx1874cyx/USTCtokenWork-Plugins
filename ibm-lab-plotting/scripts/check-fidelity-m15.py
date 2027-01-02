"""M15 native path guards, pattern propagation and device change checks."""

import runpy
import sys
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

here = Path(__file__).resolve().parent
b = runpy.run_path(str(here / "m10/blind.py"))
metrics = runpy.run_path(str(b["LIB"] / "origin_metrics.py"))
worker = runpy.run_path(str(b["LIB"] / "origin_worker.py"))
render = runpy.run_path(str(b["LIB"] / "renderer.py"))["execute"]
stroke = metrics["dash_stream"]
head = b"q\n100 w\n0.09 0.41 0.53 SC\n"
raw = head + b"0 0 m\n200 0 l\nS\n400 0 m\n600 0 l\nS\nQ\n"
solid = head + b"0 0 m\n300 0 l\n600 0 l\nS\nQ\n"
plot = {"color": "#166888", "width": 1, "dashPt": [2, 2]}
layers = [{"plots": [plot]}]
stream, n = stroke(raw, solid, layers)
assert n == 1 and stream == head + b"q\n[200.000000 200.000000] 0 d\n" + solid[len(head):] + b"Q\n"
assert stroke(raw, raw, layers) is None
assert stroke(raw, solid + b"Q\n", layers) is None
assert stroke(raw, solid.replace(b"0 0 m", b"1 0 m"), layers) is None
assert stroke(raw, solid.replace(b"100 w", b"200 w"), layers) is None
assert stroke(raw, solid, [{"plots": [plot, dict(plot, dashPt=[1, 3])]}]) is None
assert stroke(raw, solid, [{"plots": [dict(plot, dashPt=[0, 2])]}]) is None

samples = [np.array([np.arange(36), np.cos(np.arange(36))])] * 4
req = b["CASES"]["figure"](samples, 0)
panels = render(req)["layout"]["layers"]
assert [len(layer["plots"][0].get("dashPt", [])) for layer in panels] == [0, 2, 2, 4]
fixture = runpy.run_path(str(here / "check-fidelity-m13.py"))["fixture"]
original = fixture(0.01, 0.01, 1, 1, 700)
changed = fixture(0.005, 0.01, 1, 0.5, 1400)
assert worker["device_matrix"](original) == (0.01, 0.01)
assert worker["device_matrix"](changed) != worker["device_matrix"](original)
# Simulate a mid-run monitor switch without changing the user's display.
execute = worker["execute"]
changed_display = worker["DisplayChanged"]
client = Mock()
with patch.dict(sys.modules, {"pythoncom": Mock(), "win32com": client, "win32com.client": client.client}):
    for outcomes in ([changed_display(), "ok"], [changed_display(), changed_display()]):
        once = Mock(side_effect=outcomes)
        with patch.dict(execute.__globals__, {"probe": lambda: "", "export_once": once}):
            try:
                result = execute({"op": "export"})
            except ValueError as exc:
                assert isinstance(outcomes[1], changed_display) and "显示环境" in str(exc)
            else:
                assert result == "ok" and outcomes[1] == "ok"
            assert once.call_count == 2
            assert once.call_args_list[0].args[-1] == once.call_args_list[1].args[-1]
print("M15 stroke, ambiguity, layer, device and bounded retry checks passed")
