"""Resolve a frozen studio drawing into physical coordinates. No Origin imports."""

import re


def plan(request, draw, fonts):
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
                if (
                    axis.get_offset_text().get_text()
                    or len(ticks) < 2
                    or any(not re.fullmatch(r"-?\d+(?:\.\d+)?", t) for t in values)
                ):
                    unsupported.append(prefix + name + " 轴科学计数或偏移量，请先换算单位")
                    continue
                layer[name] = {
                    "limits": axis.get_view_interval().tolist(),
                    "step": abs(ticks[1] - ticks[0]),
                    "digits": max(len(t.partition(".")[2]) for t in values),
                    "pt": axis.get_ticklabels()[0].get_fontsize(),
                }

            for s in spec["series"]:
                desc = prefix + s["label"]
                if s.get("errorY") is not None or s["kind"] in ("area", "bar"):
                    unsupported.append(desc + " · 暂不支持误差棒、面积或柱图")
                    continue
                if s["kind"] == "step":
                    native.append(desc + " · 阶梯展开自动重算")
                else:
                    kind = {"line": "折线", "linePoints": "点线", "scatter": "散点"}
                    native.append(desc + " · " + kind[s["kind"]])
                if (s.get("analysis") or {}).get("degree") and s["analysis"].get("band", True):
                    unsupported.append(desc + " · 请先关闭置信带")
            for line in ax.lines:
                gid = line.get_gid().removeprefix(f"p{index + 1}-")
                source = next((s for s in spec["series"] if s["id"] == gid), None)
                plot = {
                    "color": line.get_color(),
                    "width": line.get_linewidth(),
                    "style": line.get_linestyle(),
                    "size": line.get_markersize(),
                }
                if source and source["kind"] in ("line", "linePoints", "scatter"):
                    plot.update(kind=source["kind"], x=spec["x"], y=source["y"])
                elif source and source["kind"] == "step":
                    plot.update(kind="line", points=line.get_path().vertices.tolist())
                elif gid.endswith(("-fit", "-mean")):
                    source = next(s for s in spec["series"] if s["id"] == gid.split("-")[0])
                    plot.update(kind="line", points=line.get_xydata().tolist())
                else:
                    continue
                if "points" in plot:
                    config = source.get("analysis") or {}
                    mode = (
                        "step"
                        if gid == source["id"]
                        else "mean"
                        if gid.endswith("-mean")
                        else ("linear" if config["degree"] == 1 else "quadratic")
                    )
                    if mode != "step" and config.get("exclude"):
                        snapshot.append(prefix + gid + " · 含排除行的计算曲线")
                    else:
                        plot["rule"] = {
                            "mode": mode,
                            "x": spec["x"],
                            "y": source["y"],
                            "window": config.get("window", 0),
                        }
                        if mode != "step":
                            label_name = {
                                "mean": "移动平均",
                                "linear": "线性拟合",
                                "quadratic": "二次拟合",
                            }[mode]
                            native.append(prefix + source["label"] + " · " + label_name + "自动重算")
                layer["plots"].append(plot)
            if len(layer["plots"]) < len(spec["series"]):
                unsupported.append(prefix + "存在未转换的系列")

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
