"""Resolve a frozen studio drawing into physical coordinates. No Origin imports."""

import itertools
import math
import re


def plan(request, draw, fonts, evaluate):
    native, snapshot, unsupported = [], [], []
    layout = {"layers": []}

    def capture(fig, panels):
        w, h = (fig.get_size_inches() * 25.4).tolist()
        layout["mm"] = [w, h]
        renderer = fig.canvas.get_renderer()

        def center(artist):
            b = artist.get_window_extent(renderer)
            return [(b.x0 + b.x1) * 12.7 / fig.dpi, h - (b.y0 + b.y1) * 12.7 / fig.dpi]

        for index, (ax, spec, objects) in enumerate(panels):
            prefix = f"面板 {index + 1} · "
            box = ax.get_position()
            layer = {
                "rect": [box.x0 * w, (1 - box.y1) * h, box.width * w, box.height * h],
                "grid": spec["grid"],
                "plots": [],
                "labels": [],
            }
            layout["layers"].append(layer)
            native.append(prefix + "源工作表、数值轴、可编辑文字")
            for name, axis in zip("xy", (ax.xaxis, ax.yaxis)):
                ticks = axis.get_majorticklocs()
                values = [t.get_text() for t in axis.get_ticklabels()]
                if len(ticks) < 2 or any(
                    not re.fullmatch(r"-?\d+(?:\.\d+)?", t) for t in values
                ):
                    unsupported.append(prefix + name + " 轴刻度格式不支持")
                    continue
                layer[name] = {
                    "limits": axis.get_view_interval().tolist(),
                    "step": abs(ticks[1] - ticks[0]),
                    "digits": max(len(t.partition(".")[2]) for t in values),
                    "pt": axis.get_ticklabels()[0].get_fontsize(),
                }

                note = axis.get_offset_text()
                if note.get_text():
                    fmt = axis.get_major_formatter()
                    offset = float(fmt.offset)
                    scale = 10.0 ** int(fmt.orderOfMagnitude)
                    if not math.isfinite(offset) or not 1e-15 <= scale <= 1e15:
                        unsupported.append(prefix + name + " 轴数量级超出支持范围")
                        continue
                    layer[name].update(offset=offset, scale=scale)
                    layer["labels"].append(
                        {
                            "text": note.get_text(),
                            "pos": center(note),
                            "pt": note.get_fontsize(),
                            "rotation": 0,
                            "font": "DejaVu Sans",
                        }
                    )
                    native.append(
                        prefix
                        + name
                        + " 轴刻度公式及独立可编辑的偏移标记，修改轴时请同步检查"
                    )
            layer["xIndex"] = spec["x"]
            table = (
                request["columns"][index]
                if request["spec"].get("kind") == "sheet"
                else request["columns"]
            )
            _, outputs = evaluate(spec, table)
            raw = layer["plots"]

            gid_prefix = f"p{index + 1}-" if request["spec"].get("kind") == "sheet" else ""

            def dash(plot, gid, ax=ax, gid_prefix=gid_prefix):
                gid = gid_prefix + gid
                # Share Matplotlib's actual scaled pattern, including phase tuning.
                if plot["kind"] != "line" or plot["style"] not in ("--", ":", "-."):
                    return
                matches = [line for line in ax.lines if line.get_gid() == gid]
                if len(matches) == 1:
                    offset, pattern = getattr(matches[0], "_dash_pattern", (None, None))
                    if offset == 0 and pattern and len(pattern) in (2, 4):
                        plot["dashPt"] = [float(n) for n in pattern]
            derived = []
            bars = [s for s in spec["series"] if s["kind"] == "bar"]
            if bars:
                x = table[spec["x"]]
                step = x[1] - x[0]
                if any(abs(b - a - step) > abs(step) * 1e-8 for a, b in itertools.pairwise(x)):
                    unsupported.append(prefix + "柱图需按等间隔 X 排列")
            for s in spec["series"]:
                desc = prefix + s["label"]
                kind = s["kind"]
                if kind == "area":
                    unsupported.append(desc + " · 暂不支持面积图")
                    continue
                if kind in ("step", "line", "linePoints", "bar", "scatter"):
                    style = {"solid": "-", "dashed": "--", "dotted": ":", "dashdot": "-."}[
                        s.get("stroke", "solid")
                    ]
                    raw.append(
                        {
                            "kind": kind,
                            "x": spec["x"],
                            "y": s["y"],
                            "width": s["width"],
                            "style": "none" if kind in ("scatter", "bar") else style,
                            "size": s["size"],
                            "color": s["color"],
                            "error": s.get("errorY"),
                        }
                    )
                    dash(raw[-1], s["id"])
                    if kind == "bar":
                        count = len(bars)
                        raw[-1]["gap"] = round(100 - 80 / count)
                        if count > 1:
                            offset = (bars.index(s) - (count - 1) / 2) * 0.8 * abs(step) / count
                            err = s.get("errorY")
                            raw[-1]["rule"] = {
                                "mode": "group",
                                "x": spec["x"],
                                "y": s["y"],
                                "offset": offset,
                                "error": err,
                            }
                            raw[-1]["points"] = [
                                [v + offset, table[s["y"]][r]]
                                + ([table[err][r]] if err is not None else [])
                                for r, v in enumerate(x)
                            ]
                            if err is not None:
                                raw[-1]["error"] = 2
                    name = {
                        "line": "折线",
                        "linePoints": "点线",
                        "scatter": "散点",
                        "bar": "柱图",
                        "step": "阶梯图",
                    }[kind]
                    native.append(
                        desc + " · " + name + ("及对称 Y 误差棒" if s.get("errorY") is not None else "")
                    )
                cfg = s.get("analysis") or {}
                for operation, values in outputs.get(s["id"], {}).items():
                    if operation not in ("smooth", "fit"):
                        continue
                    fit = operation == "fit"
                    mode = ("linear" if cfg["degree"] == 1 else "quadratic") if fit else "mean"
                    band = fit and cfg.get("band", True)
                    name = {"mean": "移动平均", "linear": "线性拟合", "quadratic": "二次拟合"}[mode]
                    if band:
                        name += "及 95% 置信带"
                    plot = {
                        "kind": "line",
                        "color": cfg.get("color", s["color"]),
                        "width": 1.5 if fit else 1.6,
                        "style": "--" if fit else ":",
                        "band": band,
                        "points": [list(row) for row in zip(*values[: 4 if band else 2])],
                    }
                    if cfg.get("exclude"):
                        snapshot.append(desc + " · 含排除行的" + name)
                    else:
                        native.append(desc + " · " + name + "自动重算")
                        plot["rule"] = {
                            "mode": mode,
                            "x": spec["x"],
                            "y": s["y"],
                            "window": cfg.get("window", 0),
                            "band": band,
                        }
                    dash(plot, s["id"] + ("-fit" if fit else "-mean"))
                    derived.append(plot)
            raw.extend(derived)
            if any("points" in p and "rule" not in p for p in raw):
                native.append(prefix + "包含固定长度计算表，追加数据请重新导出")
                layer["append"] = False
            else:
                layer["append"] = True
                native.append(prefix + "支持末尾追加完整数值行，轴范围固定")

            def label(artist, layer=layer, **extra):
                value = artist.get_text()
                if value:
                    layer["labels"].append(
                        dict(
                            text=value,
                            pos=center(artist),
                            pt=artist.get_fontsize(),
                            rotation=artist.get_rotation(),
                            font=fonts[0] if fonts and not value.isascii() else "DejaVu Sans",
                            **extra,
                        )
                    )

            for key, artist in objects.items():
                if key != "legend":
                    label(artist, bold=key == "tag")
                    continue
                native.append(prefix + "图例样键与曲线关联，文字独立编辑")
                for i, (text, handle) in enumerate(zip(artist.get_texts(), artist.legend_handles), 1):
                    label(text, key=i, handle=center(handle))
            strings = request["headers"][index] + [b["text"] for b in layer["labels"]]
            if any(not re.fullmatch(r"[\w .,:()/+°=−–\-]{1,140}", s) for s in strings):
                unsupported.append(prefix + "列名或文字含 Origin 控制字符或不支持的符号")

    result = draw(request["spec"], request["columns"], "pdf", capture)
    return {
        "analysis": result["analysis"],
        "base64": result["base64"],
        "layout": layout,
        "capabilities": {"native": native, "snapshot": snapshot, "unsupported": unsupported},
    }
