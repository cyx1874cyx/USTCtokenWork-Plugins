"""Native export isolation, precision and bounded recalc without Origin COM."""
import runpy
import sys
import time
from contextlib import nullcontext
from pathlib import Path
from unittest.mock import Mock, patch

import fitz
import numpy as np

lib = Path(__file__).resolve().parents[1] / "lib/studio"
m = runpy.run_path(str(lib / "origin_metrics.py"))
w = runpy.run_path(str(lib / "origin_worker.py"))


def sample(width, height, words=("12", "34")):
    with fitz.open() as doc:
        page = doc.new_page(width=width, height=height)
        for i, word in enumerate(words):
            page.insert_text((10, 20 + 30*i), word)
        page.clean_contents()
        return doc.tobytes()


ref, raw = sample(119.6, 119.4), sample(120, 120)
assert m["spacing_ratio"](ref, raw) == 1
assert m["spacing_ratio"](ref, sample(120, 120, ("12",))) is None
finish = m["finish_display"]
info = {"pageError": 1}
result = finish(raw, ref, 100000, info)
assert result and np.allclose(info["mediaTrimPt"], [0.4, 0.6], atol=1e-5)
assert np.allclose([xy for _, xy in m["glyphs"](result)], [xy for _, xy in m["glyphs"](raw)])
assert finish(raw, ref, 5, info) is None
assert finish(raw, sample(118, 119), 100000, info) is None
assert finish(raw, ref, 100000, {"pageError": 0}) is None

command = b"q\n[100 200] 0 d\n"
for unit in (1, 100):
    page, target = Mock(), Mock()
    page.read_contents.return_value = command

    def path(scale, x):
        return {"items": [("l", (0, 0), (50, 0)), ("l", (50, 0), (x, 0))],
                "dashes": f"[ {scale} {2*scale} ] 0", "type": "s",
                "color": (1, 0, 0), "width": scale}

    page.get_drawings.return_value = [path(unit, 100.02)]
    target.get_drawings.return_value = [path(1, 100)]
    stream, count = m["phase_stream"](page, target, 1)
    assert count == 1 and b"100.020000000" in stream
    target.get_drawings.return_value *= 2
    assert m["phase_stream"](page, target, 1) == (command, 0)
    target.get_drawings.return_value = [path(1, 101)]
    assert m["phase_stream"](page, target, 1) == (command, 0)

# The timed-out caller owns no mutex. An abandoned mutex, however, is
# acquired by the caller, and must be released even on an export error.
event = Mock()
with patch.dict(sys.modules, {"win32event": event}):
    for status in (0, 0x80, 0x102):
        event.reset_mock()
        event.WaitForSingleObject.return_value = status
        try:
            with w["pdf_session"](time.monotonic() + 1):
                assert status != 0x102
                raise OSError("export interrupted")
        except ValueError as error:
            assert status == 0x102 and "仍在运行" in str(error)
            event.ReleaseMutex.assert_not_called()
        except OSError:
            event.ReleaseMutex.assert_called_once_with(event.CreateMutex.return_value)
        event.CreateMutex.return_value.Close.assert_called_once()

app = Mock()
project = w["Project"](app, Path("."), {"layers": [], "mm": [100, 100]})
project.books["B"] = ("sheet", [], [])
app.GetWorksheet.side_effect = [[[1, ""]], [[1, 12]]]
project.formula["matches"] = np.array_equal
assert project.wait_result("B", np.array([[1, 12]]), np.array([[1, 10]])).shape == (1, 2)
app.LTVar.return_value = 1
project._write_pdf = Mock(side_effect=[raw, OSError(), sample(110, 110, ())])
with patch.dict(project.pdf.__globals__, {"pdf_session": lambda deadline: nullcontext()}):
    assert project.pdf("trial") == raw
    for exception, outlined in [(OSError, True), (w["DisplayChanged"], False)]:
        try:
            project.pdf("other", outline=outlined)
            raise AssertionError("Expected a rejected export")
        except exception:
            app.Execute.assert_called_with("@TO=1;")
project.deadline = time.monotonic() - 1
app.GetWorksheet.side_effect = [[[1, ""]]]
try:
    project.wait_result("B", np.array([[1, 12]]), np.array([[1, 10]]))
    raise AssertionError("Missing values cannot pass")
except ValueError as exc:
    assert "超时" in str(exc)
print("M18 checks passed")
