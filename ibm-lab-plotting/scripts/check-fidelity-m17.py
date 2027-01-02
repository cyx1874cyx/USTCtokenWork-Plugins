"""Exercise the common figure layout without requiring Origin."""
import runpy
from pathlib import Path

from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

reserve = runpy.run_path(str(Path(__file__).resolve().parents[1] / "lib/studio/renderer.py"))[
    "reserve_bar_legend"
]


def check(kind, moves, *, reverse=False, fixed=False, ly=.04):
    fig = Figure(figsize=(4, 3))
    FigureCanvasAgg(fig)
    ax = fig.subplots()
    if kind == "scatter":
        # Connecting the two high points would falsely intersect the legend.
        ax.plot([0, 1, 2], [10, 1, 10], marker="o", ls="none", label="ABC")
        lx = .7
    else:
        lx = .98
        if kind == "caps":
            ax.errorbar([0, 1], [1, 5], yerr=[0, 5], capsize=3, label="ABC")
        elif kind == "band":
            ax.fill_between([0, 1], [1, 1], [1, 10], label="ABC")
        elif kind == "step":
            ax.step([0, 1], [10, 1], where="post", label="ABC")
        else:
            ax.plot([0, 1], [1, 10], label="ABC", marker="o",
                    ls="none" if kind == "points" else "-")
    if reverse:
        ax.invert_xaxis()
    if fixed:
        ax.set_ylim(0, 10.5)
    legend = ax.legend(loc="upper right", bbox_to_anchor=(lx, 1-ly), borderaxespad=0)
    fig.canvas.draw()
    before, xlim = ax.get_ylim(), ax.get_xlim()
    bounds = legend.get_window_extent()
    reserve(ax, {}, bounds, lx, ly)
    assert (ax.get_ylim() != before) == moves, kind
    assert ax.get_xlim() == xlim and ax.get_ylim()[0] == before[0]
    if moves:
        assert ax.transData.transform((1, 10))[1] < bounds.y0


for name in ("line", "points", "caps", "step", "band"):
    check(name, True)
check("line", False, reverse=True)
check("line", False, fixed=True)
check("line", False, ly=.4)
check("scatter", False)
# The zero-line switch is independent of the physical axis position.
worker = runpy.run_path(str(Path(__file__).resolve().parents[1] / "lib/studio/origin_worker.py"))
axis = {"limits": [-5, 10], "step": 5, "pt": 10, "digits": 0}
for kind in ("line", "bar"):
    commands = []
    project = object.__new__(worker["Project"])
    project.h = 110
    project.lt = commands.append
    project.decorate({
        "rect": [20, 10, 100, 60], "x": axis, "y": axis, "grid": False,
        "plots": [{"kind": kind}], "labels": [],
    })
    assert ("layer.x.postype=0;" in commands) == (kind == "bar")
print("M17 automatic legend clearance and bar axis checks passed")
