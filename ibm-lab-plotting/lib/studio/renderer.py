"""Local, single-request-at-a-time plotting process. Only JSON goes to stdout."""
import base64
import csv
import gc
import io
import json
import math
import sys

import matplotlib
matplotlib.use("Agg")
from matplotlib import font_manager
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure

available = {f.name for f in font_manager.fontManager.ttflist}
fonts = [f for f in ["Microsoft YaHei", "Noto Sans CJK SC", "SimHei", "SimSun"] if f in available]
matplotlib.rcParams.update({
    "font.family": ["DejaVu Sans", *fonts], "text.parse_math": False,
    "axes.unicode_minus": False, "pdf.fonttype": 42, "svg.fonttype": "path",
    "text.usetex": False, "path.simplify": False,
})


def parse(text):
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff"), newline=""), strict=True)
    header = [s.strip() for s in next(reader, [])]
    if not 2 <= len(header) <= 13 or len(set(header)) != len(header) or any(
        not s or len(s) > 80 or not s.isprintable() for s in header
    ):
        raise ValueError("请提供 2 至 13 个不重名的列标题，每个标题不超过 80 个字符")
    columns = [[] for _ in header]
    for row in reader:
        if not row:
            continue
        if len(row) != len(header):
            raise ValueError(f"第 {reader.line_num} 行列数不一致")
        if len(columns[0]) >= 50000:
            raise ValueError("最多支持 50000 行")
        for index, cell in enumerate(row):
            try:
                number = float(cell)
                if not math.isfinite(number) or abs(number) > 1e100:
                    raise ValueError()
            except ValueError:
                raise ValueError(f"第 {reader.line_num} 行、第 {index+1} 列需要有限数值") from None
            columns[index].append(number)
    if len(columns[0]) < 2:
        raise ValueError("至少需要两行数据")
    return {"header": header, "columns": columns}


def draw(spec, columns, fmt):
    if fmt not in ("preview", "png", "svg", "pdf", "tiff"):
        raise ValueError("不支持该格式")
    fig = Figure(figsize=(8, 5), dpi=110, layout="constrained")
    FigureCanvasAgg(fig)
    ax = fig.subplots()
    for s in spec["series"]:
        points = s["kind"] != "line"
        line, = ax.plot(columns[spec["x"]], columns[s["y"]], color=s["color"],
                        marker="o" if points else "", markersize=s["size"],
                        markeredgewidth=0, label=s["label"], linewidth=s["width"],
                        linestyle="none" if s["kind"] == "scatter" else "-")
        line.set_gid(s["id"])
    ax.set(xlabel=spec["xlabel"], ylabel=spec["ylabel"], title=spec["title"])
    if spec["reverse"]:
        ax.invert_xaxis()
    ax.grid(spec["grid"])
    if spec["legend"]:
        legend = ax.legend(handles=ax.lines, labels=[s["label"] for s in spec["series"]],
                           frameon=False, loc="upper right",
                           bbox_to_anchor=(spec["lx"], 1-spec["ly"]), borderaxespad=0)
        legend.set_in_layout(False)
        legend.set_gid("legend")
    fig.canvas.draw()
    # Freeze the same axes rectangle for raster and vector backends.
    fig.set_layout_engine("none")
    if spec["legend"]:
        bounds = legend.get_window_extent(fig.canvas.get_renderer())
        if bounds.width > ax.bbox.width or bounds.height > ax.bbox.height:
            raise ValueError("图例过大，请缩短系列名或隐藏图例")
        lx = max(spec["lx"], bounds.width / ax.bbox.width)
        ly = min(spec["ly"], 1 - bounds.height / ax.bbox.height)
        legend.set_bbox_to_anchor((lx, 1-ly))
    left, bottom, width, height = ax.get_position().bounds
    box = [left, 1-bottom-height, width, height]
    if fmt == "preview":
        data = io.BytesIO()
        fig.savefig(data, format="png", dpi=110)
    else:
        data = io.BytesIO()
        options = {"pil_kwargs": {"compression": "tiff_lzw"}} if fmt == "tiff" else {}
        fig.savefig(data, format=fmt, dpi=300, **options)
    if data.tell() > 16 * 1024**2:
        raise ValueError("输出超过 16 MiB，请减少数据点或改用 PNG")
    result = {"base64": base64.b64encode(data.getvalue()).decode(), "box": box, "anchor": [lx, ly] if spec["legend"] else None,
              "warning": "" if fonts or not any("\u3400" <= c <= "\u9fff" for c in json.dumps(spec, ensure_ascii=False)) else "未检测到中文字体，请检查文字显示"}
    fig.clear()
    return result


for raw in sys.stdin:
    try:
        request = json.loads(raw)
        result = parse(request["text"]) if request["op"] == "parse" else draw(
            request["spec"], request["columns"], request["format"])
        payload = {"value": result}
    except (ValueError, csv.Error) as exc:
        payload = {"error": str(exc)[:200]}
    except Exception:
        payload = {"error": "Python 渲染失败，请检查数据、依赖与字体"}
    print(json.dumps(payload, allow_nan=False), flush=True)
    gc.collect()
