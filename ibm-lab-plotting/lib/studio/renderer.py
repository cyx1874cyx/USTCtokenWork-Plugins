"""Local, single-request-at-a-time plotting process. Only JSON goes to stdout."""
import base64
import csv
import gc
import io
import json
import math
import sys
import runpy
from pathlib import Path

# The host invokes Python in isolated mode, without importing from the current directory.
root = Path(__file__).resolve().parent
evaluate = runpy.run_path(str(root / "calculations.py"))["evaluate"]
panels = runpy.run_path(str(root / "panels.py"))
package = runpy.run_path(str(root / "package.py"))

import numpy as np
import matplotlib
matplotlib.use("Agg")
from matplotlib import font_manager
from matplotlib.backends.backend_agg import FigureCanvasAgg, RendererAgg
from matplotlib.transforms import ScaledTranslation
from matplotlib.figure import Figure

available = {f.name for f in font_manager.fontManager.ttflist}
fonts = [f for f in ["Microsoft YaHei", "Noto Sans CJK SC", "SimHei", "SimSun"] if f in available]
matplotlib.rcParams.update({
    "font.family": ["DejaVu Sans", *fonts], "text.parse_math": False,
    "axes.unicode_minus": False, "pdf.fonttype": 42, "svg.fonttype": "path",
    "text.usetex": False, "path.simplify": False,
    "axes.linewidth": 1, "lines.solid_capstyle": "round",
    "xtick.major.width": 1, "ytick.major.width": 1,
    "xtick.major.size": 6, "ytick.major.size": 6,
    "xtick.major.pad": 1, "ytick.major.pad": 1,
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
            columns[index].append(number if number != 0 else 0.0)  # Match JSON round trips through JS.
    if len(columns[0]) < 2:
        raise ValueError("至少需要两行数据")
    return {"header": header, "columns": columns}


def picking(fig, groups, objects):
    # One binary coverage plane per series. No source data or paths sent to the UI.
    width, height = fig.canvas.get_width_height()
    masks = {}
    renderer = RendererAgg(width, height, fig.dpi)
    for key, artists in groups.items():
        renderer.clear()
        for artist in artists:
            artist.draw(renderer)
        coverage = np.asarray(renderer.buffer_rgba())[:, :, 3] > 0
        masks[key] = base64.b64encode(np.packbits(coverage)).decode()
    boxes = {}
    for key, artist in objects.items():
        b = artist.get_window_extent(fig.canvas.get_renderer())
        if b.width and b.height:
            boxes[key] = [b.x0/width, 1-b.y1/height, b.width/width, b.height/height]
    return {"width": width, "height": height, "boxes": boxes, "masks": masks,
            "points": (fig.get_size_inches()*72).tolist()}


def calibrated_line(ax, *args, **options):
    # Physical dash table (pt) from horizontal native strokes at 7200 dpi.
    # Entries are ink, period, dot ink, dot period, dash-dot ink and both intervals.
    kind = options.get("linestyle", options.get("ls"))
    if kind not in ("--",":","-.","dashed","dotted","dashdot"):
        return ax.plot(*args, **options)
    width = float(options.get("linewidth",options.get("lw")))
    table = {
        .6: (1.29,2.74,.43,1.30,2.16,3.31,1.59),
        1.: (2.16,4.57,.72,2.17,3.60,5.52,2.65),
        1.2:(2.01,5.48,.01,2.32,3.74,6.62,2.90),
        1.3:(2.18,5.92,.01,2.51,4.05,7.16,3.13),
        1.5:(2.52,6.85,.01,2.90,4.68,8.28,3.62),
        1.6:(2.68,7.30,.01,3.09,4.99,8.83,3.86),
        1.8:(3.02,8.20,.01,3.47,5.61,9.92,4.33),
        2.: (3.36,9.13,.01,3.86,6.24,11.04,4.82),
    }
    sample = min(table,key=lambda w:abs(w-width))
    a,b,c,d,e,f,g = (v/sample for v in table[sample])
    # Median cumulative phase drift per 10,000 pt, estimated by projecting
    # native dash starts onto the control polylines. Only correct bends.
    if len(args) >= 2 and len(args[0]) >= 3:
        xy = np.column_stack(args[:2]).astype(float)
        span = np.ptp(xy, axis=0)
        if np.all(np.isfinite(span)) and np.all(span > 0):
            delta = np.diff(xy, axis=0) / span
            turn = delta[:-1,0]*delta[1:,1] - delta[:-1,1]*delta[1:,0]
            if np.any(np.abs(turn) > 1e-10):
                # Cap total correction for dense spectra and untested widths.
                drift = {1.0:(.6,1.9,.7), 1.3:(2.1,2.7,-1.3),
                         1.6:(-1.7,3.5,.1), 2.0:(5,4,5)}.get(width,(0,0,0))
                extent = ax.figure.get_size_inches()*72
                path = np.linalg.norm(delta*extent, axis=1).sum()
                factor = np.clip(np.array(drift)/10000, -.5/path, .5/path)
                b *= 1+factor[0]
                d *= 1+factor[1]
                f *= 1+factor[2]
                g *= 1+factor[2]
    # Local scope retains the public Matplotlib style names and legend semantics.
    with matplotlib.rc_context({"lines.dashed_pattern":[a,b-a],"lines.dotted_pattern":[c,d-c],
                                "lines.dashdot_pattern":[e,f-e,c,g-c],"lines.scale_dashes":True,
                                "lines.dash_capstyle":"round"}):
        return ax.plot(*args,**options)


def series_artists(ax, spec, columns):
    x = np.asarray(columns[spec["x"]], dtype=float)
    bars = sum(s["kind"] == "bar" for s in spec["series"])
    if bars:
        spacing = np.diff(np.sort(x))
        if np.min(spacing) <= 0:
            raise ValueError("柱状图要求 X 值唯一，不能自动合并重复测量")
        width = 0.8 * np.min(spacing) / bars
    groups, handles = {}, []
    bar_index = 0
    for index, s in enumerate(spec["series"]):
        y, kind, color = columns[s["y"]], s["kind"], s["color"]
        artists = groups[s["id"]] = []
        options = dict(color=color, label=s["label"], zorder=2+index/100)
        position = x
        if kind == "bar":
            position = x + (bar_index - (bars-1)/2)*width
            bar_index += 1
            handle = ax.bar(position, y, width=width, **options)
            artists.extend(handle.patches)
        else:
            if kind in ("area", "step") and not (np.all(np.diff(x)>0) or np.all(np.diff(x)<0)):
                raise ValueError("面积图和阶梯图要求 X 严格递增或递减，请检查行序与重复值")
            if kind == "area":
                artists.append(ax.fill_between(x, y, 0, color=color, alpha=.24, linewidth=0,
                                               zorder=options["zorder"]))
            handle, = calibrated_line(ax, x, y, **options,
                              marker="o" if kind in ("linePoints", "scatter") else "",
                              markersize=s["size"], markeredgewidth=0, linewidth=s["width"],
                              drawstyle="steps-post" if kind=="step" else "default",
                              linestyle="none" if kind=="scatter" else s.get("stroke", "solid"))
            artists.append(handle)
        if s.get("errorY") is not None:
            errors = columns[s["errorY"]]
            if min(errors) < 0:
                raise ValueError("对称 Y 误差列不能含负数，请检查误差列绑定")
            err = ax.errorbar(position, y, yerr=errors, fmt="none", capsize=3,
                              ecolor="#242b36" if kind == "bar" else color,
                              elinewidth=1, zorder=options["zorder"]+.001)
            # Origin's 5 pt cap path has round 0.5 pt ends (6 pt visible).
            from matplotlib.markers import MarkerStyle
            for cap in err.lines[1]:
                cap.set_marker(MarkerStyle("_", capstyle="round"))
                cap.set_markersize(5)
                cap.set_markeredgewidth(1)
            artists.extend(err.lines[1])
            artists.extend(err.lines[2])
        for j, artist in enumerate(artists):
            artist.set_gid(s["id"] if j == 0 else f'{s["id"]}-{j}')
        handles.append(handle)
    return groups, handles


def calibrated_frame(spec):
    # Preserve existing plain-line layouts: these have no shaped keys,
    # marker pairs, error caps or dash phases to align.
    return any(s["kind"] != "line" or s.get("stroke", "solid") != "solid"
               or s.get("errorY") is not None or s.get("analysis")
               for s in spec["series"])


def populate(ax,spec,columns):
    ax.tick_params(labelsize=spec.get("tickSize", 10))
    groups, handles = series_artists(ax, spec, columns)
    reports, outputs = evaluate(spec, columns)
    labels = [s["label"] for s in spec["series"]]
    for s in spec["series"]:
        key, config = s["id"], s.get("analysis")
        if not config:
            continue
        results = outputs[key]
        color = config.get("color", s["color"])
        if "smooth" in results:
            curve, = calibrated_line(ax, *results["smooth"], color=color, ls=":", lw=1.6, zorder=3)
            curve.set_gid(key+"-mean")
            groups[key].append(curve)
            handles.append(curve)
            labels.append(s["label"]+" MA")
        if "fit" in results:
            x, y, low, high = results["fit"]
            if config.get("band", True):
                band = ax.fill_between(x, low, high, color=color, alpha=.14, lw=0, zorder=1.1)
                band.set_gid(key+"-ci95")
            curve, = calibrated_line(ax, x, y, color=color, ls="--", lw=1.5, zorder=3.2)
            curve.set_gid(key+"-fit")
            groups[key].append(curve)
            handles.append(curve)
            labels.append(s["label"]+" OLS"+str(config["degree"]))
    ax.set(xlabel=spec["xlabel"], ylabel=spec["ylabel"], title=spec["title"])
    objects = {"title": ax.title, "xlabel": ax.xaxis.label, "ylabel": ax.yaxis.label}
    for key, artist in objects.items():
        artist.set_fontsize(spec.get(key+"Size", 12 if key == "title" else 10))
        artist.set_gid(key)
    if spec["reverse"]:
        ax.invert_xaxis()
    ax.grid(spec["grid"])
    if spec["legend"]:
        # Native key fonts are quantized to half points. Match the actual
        # span, including the clipped last dash, without changing the data.
        pt = spec.get("legendSize",10)
        span = round(4*pt/2.33)*2.33/2 if calibrated_frame(spec) else 2*pt
        legend = ax.legend(handles=handles, labels=labels, handlelength=span/pt,
                           frameon=False, loc="upper right", fontsize=spec.get("legendSize", 10),
                           bbox_to_anchor=(spec["lx"], 1-spec["ly"]), borderaxespad=0)
        # Native column keys are one em tall. Match their height while
        # retaining the row center and the editable series link.
        from matplotlib.patches import Rectangle
        for patch in legend.legend_handles:
            if isinstance(patch, Rectangle):
                height = patch.get_width() / 2
                patch.set_y(patch.get_y() + (patch.get_height() - height) / 2)
                patch.set_height(height)
        legend.set_in_layout(False)
        legend.set_gid("legend")
        objects["legend"] = legend
    # Native labels advance by glyph widths without pair kerning. Older
    # Matplotlib builds without OpenType feature controls keep their defaults.
    for artist in [ax.title, ax.xaxis.label, ax.yaxis.label,
                   *(legend.get_texts() if spec["legend"] else [])]:
        if hasattr(artist, "set_fontfeatures"):
            artist.set_fontfeatures(("-kern",))
    return groups,objects,reports


def reserve_bar_legend(ax, spec, bounds, lx, ly):
    # Keep the anchor fixed. Check the final display coordinates, including
    # reversed X, step segments, confidence polygons and disconnected markers.
    from matplotlib.transforms import Bbox
    if ly > 0.1 or not ax.get_autoscaley_on() or ax.get_yscale() != "linear":
        return
    fraction = 1 - ly - bounds.height / ax.bbox.height - 0.02
    low, high = ax.get_ylim()
    if fraction < 0.6 or low >= high:
        return
    right = ax.bbox.x0 + lx * ax.bbox.width
    left = right - bounds.width
    top = ax.bbox.y0 + fraction * ax.bbox.height
    region = Bbox.from_extents(left, top, right, ax.bbox.y1)

    def intersects():
        if any(region.overlaps(p.get_window_extent()) for p in ax.patches):
            return True
        for line in ax.lines:
            marker = line.get_marker() not in ("", "None", None)
            size = line.get_markersize() if marker else line.get_linewidth()
            box = region.padded(size * ax.figure.dpi / 144)
            path = line.get_transform().transform_path(line.get_path())
            if line.get_linestyle() != "None":
                if path.intersects_bbox(box, filled=False):
                    return True
            elif marker:
                x, y = path.vertices.T
                if np.any((x >= box.x0) & (x <= box.x1) & (y >= box.y0) & (y <= box.y1)):
                    return True
        for collection in ax.collections:
            transform = collection.get_transform()
            for path in collection.get_paths():
                if transform.transform_path(path).intersects_bbox(region, filled=path.codes is not None):
                    return True
        return False

    if intersects():
        upper = low + (ax.dataLim.ymax - low) / fraction
        if np.isfinite(upper) and upper > high:
            ax.set_ylim(low, upper)


def position(fig,ax,spec,objects):
    # Origin stores layer dimensions in 600 dpi page units. Matching extents
    # avoids accumulating phase differences across long dashed paths.
    x, y, w, h = ax.get_position().bounds
    units = fig.get_size_inches() * 600
    width, height = np.rint(np.array([w,h]) * units) / units
    if width > 0 and height > 0:
        left = x+(w-width)/2
        if calibrated_frame(spec):
            left = round(left*units[0])/units[0]
        bottom = y+(h-height)/2
        if calibrated_frame(spec):
            # PDF uses whole-point media bounds and a 600 dpi graph page.
            # Round the distance from the media bottom, independent of preview DPI.
            points = units[1]*72/600
            border = (math.ceil(round(points, 5))-points)*600/72
            bottom = (round(bottom*units[1]+border)-border)/units[1]
        ax.set_position([left, bottom, width, height])
    # Explicit y prevents Matplotlib from lifting a manually moved title above the axes.
    ax.set_title(spec["title"], y=ax.title.get_position()[1], fontsize=spec.get("titleSize", 12))
    for key, artist in objects.items():
        dx, dy = spec.get(key+"X", 0), spec.get(key+"Y", 0)
        if dx or dy:
            offset = ScaledTranslation(dx/72, -dy/72, fig.dpi_scale_trans)
            artist.set_transform(artist.get_transform() + offset)
    if spec["legend"]:
        legend = objects["legend"]
        bounds = legend.get_window_extent(fig.canvas.get_renderer())
        if bounds.width > ax.bbox.width or bounds.height > ax.bbox.height:
            raise ValueError("图例过大，请缩短系列名或隐藏图例")
        lx = max(spec["lx"], bounds.width / ax.bbox.width)
        ly = min(spec["ly"], 1 - bounds.height / ax.bbox.height)
        reserve_bar_legend(ax, spec, bounds, lx, ly)
        legend.set_bbox_to_anchor((lx, 1-ly))
        return [lx,ly]


def draw(spec, columns, fmt, capture=None):
    if spec.get("kind")=="sheet":
        return panels["draw_sheet"](spec,columns,fmt,populate,position,fonts,capture)
    if fmt not in ("preview", "png", "svg", "pdf", "tiff"):
        raise ValueError("不支持该格式")
    size = np.asarray(spec.get("mm", [203.2, 127]))/25.4
    # Keep the interactive canvas sharp even for narrow print columns.
    preview_dpi = 880 / size[0]
    fig = Figure(figsize=size, dpi=preview_dpi, layout="constrained")
    FigureCanvasAgg(fig)
    ax = fig.subplots()
    groups,objects,reports=populate(ax,spec,columns)
    fig.canvas.draw()
    fig.set_layout_engine("none")
    anchor=position(fig,ax,spec,objects)
    if capture:
        fig.canvas.draw()
        capture(fig, [(ax, spec, objects)])
    left, bottom, width, height = ax.get_position().bounds
    box = [left, 1-bottom-height, width, height]
    if fmt == "preview":
        data = io.BytesIO()
        fig.savefig(data, format="png", dpi=preview_dpi)
        hits = picking(fig, groups, objects)
    else:
        data = io.BytesIO()
        options = {"pil_kwargs": {"compression": "tiff_lzw"}} if fmt == "tiff" else {}
        fig.savefig(data, format=fmt, dpi=300, **options)
    if data.tell() > 16 * 1024**2:
        raise ValueError("输出超过 16 MiB，请减少数据点或改用 PNG")
    result = {"base64": base64.b64encode(data.getvalue()).decode(), "box": box, "anchor": anchor,
              "warning": "" if fonts or not any("\u3400" <= c <= "\u9fff" for c in json.dumps(spec, ensure_ascii=False)) else "未检测到中文字体，请检查文字显示"}
    result["analysis"] = reports
    if fmt == "preview":
        result["hits"] = hits
        result["issues"] = panels["quality"](fig,ax,objects,groups,spec,columns)
        for x, y, w, h in hits["boxes"].values():
            if min(x, y, 1-x-w, 1-y-h) < -0.001:
                result["warning"] = "文字可能超出画布，请调小字号或重置位置。"
    fig.clear()
    return result


def execute(request):
    if request["op"] == "originPlan":
        return runpy.run_path(str(root / "origin_plan.py"))["plan"](request, draw, fonts, evaluate)
    if request["op"] == "parse":
        return parse(request["text"])
    if request["op"] == "bundle":
        return package["bundle"](request, parse, draw, evaluate, ["DejaVu Sans", *fonts])
    return draw(request["spec"], request["columns"], request["format"])


if __name__ == "__main__":
    if sys.argv[1:] == ["--replay"]:
        package["replay"](parse, draw, evaluate)
    else:
        for raw in sys.stdin:
            try:
                with np.errstate(over="raise", invalid="raise", divide="raise"):
                    output = json.dumps({"value": execute(json.loads(raw))}, allow_nan=False)
            except (ValueError, csv.Error) as exc:
                output = json.dumps({"error": str(exc)[:200]})
            except (ArithmeticError, np.linalg.LinAlgError):
                output = json.dumps({"error": "数值计算失败，请检查数据范围、单位和拟合条件"})
            except ModuleNotFoundError:
                output = json.dumps({"error": "分析依赖缺失，请检查母插件 Python 环境中的 SciPy"})
            except Exception:
                output = json.dumps({"error": "Python 渲染失败，请检查数据、依赖与字体"})
            print(output, flush=True)
            gc.collect()
