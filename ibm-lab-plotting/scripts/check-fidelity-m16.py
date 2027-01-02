"""Native error-cap pairing, page precision and legend clearance. No COM."""
import runpy
from pathlib import Path

from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

lib = Path(__file__).resolve().parents[1] / "lib/studio"
metrics = runpy.run_path(str(lib / "origin_metrics.py"))
render = runpy.run_path(str(lib / "renderer.py"))
repair = metrics["error_stems"]
layers = [{"plots": [{"color": "#166888", "error": 2, "kind": "linePoints"}]}]
raw = (b"100 w\n0.09 0.41 0.53 SC\n400 100 m\n400 200 l\nS\n150 100 m\n650 100 l\nS\n"
       b"400 900 m\n400 800 l\nS\n150 900 m\n650 900 l\nS\n")
stream, count = repair(raw, layers)
assert count == 1 and b"400 100 m\n400 900 l\nS" in stream
assert b"150 100 m\n650 100 l\nS" in stream and b"150 900 m\n650 900 l\nS" in stream
assert repair(raw, []) == (raw, 0)
for other in [raw.replace(b"400 900", b"401 900"), raw.replace(b"650", b"660"),
              raw.replace(b"900", b"90"), raw.replace(b"100 w", b"50 w"), raw[:-2]]:
    assert repair(other, layers) == (other, 0)

for lx, ly, fixed, moves in [(1, 0.04, False, True), (0.25, 0.04, False, False),
                            (1, 0.4, False, False), (1, 0.04, True, False)]:
    fig = Figure(figsize=(4, 3))
    FigureCanvasAgg(fig)
    ax = fig.subplots()
    bars = ax.bar([0, 1, 2, 3], [1, 2, 3, 10], label="Y")
    legend = ax.legend(loc="upper right", bbox_to_anchor=(lx, 1-ly), borderaxespad=0)
    if fixed:
        ax.set_ylim(0, 10.5)
    fig.canvas.draw()
    before = ax.get_ylim()
    bounds = legend.get_window_extent()
    render["reserve_bar_legend"](ax, {"series": [{"kind": "bar"}]}, bounds, lx, ly)
    assert (ax.get_ylim() != before) == moves
    if moves:
        assert bars[-1].get_window_extent().y1 < bounds.y0
print("M16 error stems and bar legend checks passed")
