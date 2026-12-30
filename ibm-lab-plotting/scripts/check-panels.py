"""Exercise pre-export diagnostics with deliberately altered artists."""
import runpy
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

quality=runpy.run_path(str(Path(__file__).resolve().parents[1]/"lib/studio/panels.py"))["quality"]
fig=Figure(figsize=(5,4))
FigureCanvasAgg(fig)
ax=fig.subplots()
columns=[[0,1,2],[0,4,1]]
spec=dict(x=0,series=[dict(id="s1",kind="line",width=1,y=1)])
line,=ax.plot(*columns,label="A",lw=1)
objects={"title":ax.set_title("Reference")}


def check():
    fig.canvas.draw()
    flags=quality(fig,ax,objects,{"s1":[line]},spec,columns)
    return {issue["code"] for issue in flags}


assert not check()
line.set_linestyle("--")
line.set_ydata([4,0,1])
assert {"data","peak","stroke"} <= check()
line.set_ydata(columns[1])
line.set_linestyle("-")
objects["legend"]=ax.legend(loc="upper center")
assert "legend" in check()
objects["xlabel"]=ax.text(.5,1.02,"Reference",transform=ax.transAxes,ha="center",va="bottom")
objects["ylabel"]=ax.text(-.5,0,"Off page",transform=ax.transAxes)
assert {"collision","outside"} <= check()
print("OK: clean, peak, data, stroke, legend, collision and clipping")
