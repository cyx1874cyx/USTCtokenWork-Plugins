"""Optional isolated Windows adapter. Only accepts plans from the trusted renderer."""

import base64
import copy
import importlib.util
import json
import math
import re
import runpy
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path


def probe():
    if sys.platform != "win32":
        return "Origin 工程需要 Windows 主机"
    missing = [
        m for m in ("win32com", "pythoncom", "numpy", "fitz", "scipy") if not importlib.util.find_spec(m)
    ]
    if missing:
        return "请配置 DSH_PLOT_ORIGIN_PYTHON，缺少 " + ", ".join(missing)
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, r"Origin.Application\CLSID"):
            return ""
    except OSError:
        return "请安装 Origin 并注册 COM 接口"


def check(ok, message):
    if not ok:
        raise ValueError(message)


def caption(value):
    check(re.fullmatch(r"[\w .,:()/+°=−–\-]{1,140}", value), "不支持该 Origin 文本")
    return value


class DisplayChanged(RuntimeError):
    """Cannot compare exports that use different Origin device transforms."""


def device_matrix(pdf):
    import fitz

    with fitz.open(stream=pdf, filetype="pdf") as doc:
        match = re.search(rb"(?m)^([0-9.]+) 0 0 +([0-9.]+) 0 0 cm\r?$",
                          doc[0].read_contents()[:512])
        return tuple(map(float, match.groups())) if match else None


@contextmanager
def pdf_session(deadline):
    """Origin instances share export preferences within a Windows session."""
    import win32event

    handle = win32event.CreateMutex(None, False, r"Local\IBMPlotOriginPDFv1")
    try:
        wait_ms = max(0, min(30000, int((deadline - time.monotonic()) * 1000)))
        result = win32event.WaitForSingleObject(handle, wait_ms)
        check(result in (0, 0x80), "其他 Origin 导出仍在运行，请稍后重试")
        try:
            yield
        finally:
            win32event.ReleaseMutex(handle)
    finally:
        handle.Close()


def font_modes(pdf):
    import fitz

    with fitz.open(stream=pdf, filetype="pdf") as doc:
        return frozenset((font.split("+")[-1], kind) for _, _, kind, font, *_ in doc[0].get_fonts())


class Project:
    def __init__(self, app, folder, layout):
        self.deadline = time.monotonic() + 140
        self.device = None
        self.fonts = None
        self.app = app
        self.folder = folder
        self.layers = layout["layers"]
        self.w, self.h = layout["mm"]
        self.books = {}
        self.dynamic = {}
        self.formula = runpy.run_path(str(Path(__file__).with_name("origin_formula.py")))

    def lt(self, command):
        check(time.monotonic() < self.deadline, "Origin 导出超时，请减少面板或系列")
        check(self.app.Execute(command), "Origin 指令失败：" + command.split(";")[0][:36])

    def book(self, rows, headers):
        import numpy as np

        self.lt(f"newbook;wks.ncols={len(headers)};")
        name = self.app.LTStr("%H")
        check(re.fullmatch(r"Book\d+", name), "请检查 Origin 默认工作簿模板")
        for j, header in enumerate(headers, 1):
            self.lt(f'wks.col{j}.lname$="{caption(header)}";')
        sheet = f"[{name}]Sheet1"
        check(self.app.PutWorksheet(sheet, rows, 0, 0), "工作表写入失败")
        self.books[name] = (sheet, np.array(rows, dtype=float), headers)
        return name

    def build(self, tables, headers):
        self.app.NewProject()
        for i, layer in enumerate(self.layers, 1):
            source = self.book(list(map(list, zip(*tables[i - 1]))), headers[i - 1])
            layer["source"] = source
            # Keep graph slots separate from logical series. A Y-error consumes
            # another slot, and the two CI boundaries must be adjacent.
            bands = []
            for plot in layer["plots"]:
                if "points" in plot:
                    rule = plot.get("rule")
                    names = ["X", rule["mode"] if rule else "Snapshot"]
                    if plot.get("band"):
                        names += ["Lower95", "Upper95"]
                    elif plot.get("error") is not None:
                        names.append("Error")
                    book = self.book(plot["points"], names)
                    plot.update(book=book, x=0, y=1)
                    if rule:
                        self.formula["install"](self, source, book, rule)
                        self.dynamic[book] = (source, rule)
                    if plot.get("band"):
                        for col in (2, 3):
                            bands.append(
                                {
                                    "kind": "boundary",
                                    "book": book,
                                    "x": 0,
                                    "y": col,
                                    "color": plot["color"],
                                }
                            )
                else:
                    plot["book"] = source
            slots = layer["slots"] = []
            for plot in bands + layer["plots"]:
                j = len(slots) + 1
                plot["slot"] = j
                if i > 1 and j == 1:
                    self.lt("win -a Graph1;layadd type:=0;")
                if j > 1:
                    self.lt(f"win -a Graph1;layer -s {i};")
                target = "<new template:=origin>" if i == j == 1 else str(i)
                kind = {
                    "line": 200,
                    "scatter": 201,
                    "linePoints": 202,
                    "bar": 203,
                    "step": 200,
                    "boundary": 200,
                }[plot["kind"]]
                sheet = self.books[plot["book"]][0]
                pair = f"{plot['x'] + 1},{plot['y'] + 1}"
                slots.append((plot["book"], plot["y"]))
                err = plot.get("error")
                if err is not None:
                    pair += f",{err + 1}"
                    slots.append((plot["book"], err))
                self.lt(f"plotxy iy:={sheet}!({pair}) plot:={kind} ogl:={target};")
                if i == j == 1:
                    check(self.app.LTStr("%H") == "Graph1", "请检查 Origin 默认图模板")
                    self.lt(
                        f"page.kar=0;page.width={round(self.w * 600 / 25.4)};page.height={round(self.h * 600 / 25.4)};"
                    )
                channels = list(bytes.fromhex(plot["color"][1:]))
                rgb = ",".join(map(str, channels))
                r = f"p{i}q{j}"
                self.lt(f"layer -s {i};range {r}=!{j};set {r} -c color({rgb});")
                if plot["kind"] == "boundary":
                    self.lt(f"set {r} -w 0;")
                    if plot["y"] == 3:
                        # White paper, same 14% tint as the renderer, drawn behind data.
                        fill = ",".join(str(round(255 * 0.86 + c * 0.14)) for c in channels)
                        lower = f"p{i}q{j - 1}"
                        self.lt(f"set {lower} -pf 1;set {lower} -pfv 8;set {lower} -cf color({fill});")
                    continue
                if kind == 203:
                    self.lt(f"set {r} -cf color({rgb});set {r} -pbw 0.01;set {r} -vg {plot['gap']};")
                if kind in (200, 202):
                    if plot["kind"] == "step":
                        self.lt(f"set {r} -l 11;")
                    dash = {"-": 0, "--": 5, ":": 6, "-.": 7}[plot["style"]]
                    self.lt(f"set {r} -w {round(500 * plot['width'])};set {r} -d {dash};")
                if kind in (201, 202):
                    self.lt(f"set {r} -k 2;set {r} -kf 0;set {r} -z {plot['size'] / 1.161:.4f};")
                if err is not None:
                    er = f"err{i}q{j}"
                    color = "36,43,54" if kind == 203 else rgb
                    self.lt(
                        f"range {er}=!{j + 1};set {er} -c color({color});set {er} -erwc 4.86;set {er} -erw 1;"
                    )
            self.decorate(layer)
        # Adding a template layer may restore its default long minus.
        # Match Python's axes.unicode_minus=False on this graph only.
        self.lt("win -a Graph1;layer -s 1;page.longminus=0;doc -uw;")

    def decorate(self, layer):
        x, y, w, h = layer["rect"]
        # Origin rounds PDF page height up to a whole point.
        y -= (math.ceil(round(self.h * 72 / 25.4, 5)) - self.h * 72 / 25.4) * 25.4 / 72
        self.lt(
            f"layer.unit=2;layer.fixed=0;layer.width={w / 25.4};layer.height={h / 25.4};"
            f"layer.top={y / 25.4};layer.left={x / 25.4};layer.factor=1;"
        )
        for key in "xy":
            axis = layer[key]
            u, v = axis["limits"]
            step = math.copysign(axis["step"], v - u)
            f = "layer." + key
            self.lt(
                f"{f}.from={u};{f}.to={v};{f}.inc={step};{f}.minorTicks=0;"
                f"{f}.label.font=font(DejaVu Sans);{f}.label.pt={axis['pt']};"
                f"{f}.label.numFormat=1;{f}.label.decPlaces={axis['digits']};{f}.grid={int(layer['grid'])};"
            )
            if "scale" in axis:
                offset, scale = float(axis["offset"]), float(axis["scale"])
                check(
                    math.isfinite(offset) and 1e-15 <= scale <= 1e15, "轴刻度参数异常"
                )
                if offset:
                    formula = f"(x-({offset:.17g}))/({scale:.17g})"
                    self.lt(
                        f'{f}.label.formula$="{formula}";{f}.label.numFormat=8;'
                        f"{f}.label.decPlaces={axis['digits']};"
                    )
                else:
                    self.lt(f"{f}.label.divideBy={scale:.17g};")
        if any(plot["kind"] == "bar" for plot in layer["plots"]):
            # Origin column templates can draw a second axis through negative bars.
            self.lt("layer.x.postype=0;")
        # Offsets use percent of the native tick font size.
        self.lt("layer.x.label.offsetV=37;layer.y.label.offsetH=35;layer.y.label.offsetV=-10;")
        self.lt("legend -r;legend.show=0;xb.show=0;yl.show=0;")
        for n, b in enumerate(layer["labels"]):
            x, y = b["pos"]
            if b["rotation"] == 90:
                x -= 0.034 * b["pt"]
            else:
                x += 0.007 * b["pt"]
                y -= 0.036 * b["pt"]
            self.label(
                f"txt{n}",
                caption(b["text"]),
                x,
                y,
                b["pt"],
                caption(b["font"]),
                b["rotation"],
                b.get("bold"),
            )
            if "key" in b:
                sx, sy = b["handle"]
                # A native legend sample spans 2.33 em vs Matplotlib's 2 em.
                key_pt = b["pt"] * 2 / 2.33
                slot = layer["plots"][b["key"] - 1]["slot"]
                self.label(
                    f"sym{n}",
                    f"\\l({slot})",
                    sx - 0.035 * b["pt"],
                    sy + 0.019 * b["pt"],
                    key_pt,
                    "DejaVu Sans",
                    0,
                    False,
                )

    def label(self, name, text, x, y, pt, font, angle, bold):
        font = {"Microsoft YaHei": "微软雅黑", "SimHei": "黑体", "SimSun": "宋体"}.get(font, font)
        if bold:
            text = f"\\b({text})"
        self.lt(
            f'label -n {name} "a";{name}.text$="{text}";{name}.font=font({font});'
            f"{name}.fsize={pt};{name}.rotate={angle};"
            f"{name}.attach=1;{name}.anchor=5;{name}.anchorOnTextFrame=1;"
        )
        left = round(x * 600 / 25.4 - self.app.LTVar(name + ".width") / 2)
        top = round(y * 600 / 25.4 - self.app.LTVar(name + ".height") / 2)
        self.lt(f"{name}.left={left};{name}.top={top};")

    def pdf(self, name, *, outline=False):
        self.lt("win -a Graph1;layer -s 1;doc -uw;")
        with pdf_session(self.deadline):
            old = int(self.app.LTVar("@TO"))
            mode = 2 if outline else 0
            try:
                if old != mode:
                    self.lt(f"@TO={mode};")
                data = self._write_pdf(name)
                if not outline:
                    modes = font_modes(data)
                    if self.fonts is not None and modes != self.fonts:
                        raise DisplayChanged
                    self.fonts = modes
                return data
            finally:
                if old != mode:
                    # Restore even after the export deadline has expired.
                    check(self.app.Execute(f"@TO={old};"), "恢复 Origin 文字模式失败")

    def _write_pdf(self, name):
        self.lt(
            "expGraph -sw type:=pdf tr.advanced.dpi:=7200 tr2.PDF.Fonts.Embed:=1 "
            f'path:="{self.folder}" filename:="{name}" overwrite:=replace;'
        )
        data = (self.folder / (name + ".pdf")).read_bytes()
        current = device_matrix(data)
        if self.device is not None and current != self.device:
            raise DisplayChanged
        self.device = current
        return data

    def reopen(self, name):
        import numpy as np

        path = self.folder / (name + ".opju")
        self.lt("win -a Graph1;layer -s 1;doc -uw;")
        check(self.app.Save(str(path)), "Origin 保存失败")
        self.app.NewProject()
        check(self.app.Load(str(path)), "Origin 重开失败")
        for book, (sheet, rows, headers) in self.books.items():
            values = self.values(book)
            if book in self.dynamic:
                self.check_result(values, rows, book)
                if name == "original":
                    # Compare the edited table to the actual COM baseline, not the
                    # slightly different Python floating-point approximation.
                    rows[:] = values
            else:
                check(
                    values.shape == rows.shape and np.array_equal(values, rows),
                    "重开后工作表数值或行序变化",
                )
            self.lt(f"win -a {book};")
            for j, header in enumerate(headers, 1):
                self.lt(f"string hdr$=wks.col{j}.lname$;")
                check(self.app.LTStr("hdr$") == header, "重开后列名变化")
        layers = self.app.GraphPages(0).Layers
        check(layers.Count == len(self.layers), "图层数不一致")
        for i, layer in enumerate(self.layers):
            plots = layers(i).DataPlots
            check(plots.Count == len(layer["slots"]), "曲线数不一致")
            for j, (book, col) in enumerate(layer["slots"]):
                check(plots(j).Name == book + "_" + chr(65 + col), "曲线绑定不一致")
        return path.read_bytes()

    def values(self, book, *, pending=False):
        import numpy as np

        rows = self.app.GetWorksheet(self.books[book][0])
        if book in self.dynamic and self.dynamic[book][1]["mode"] == "mean":
            # Full-column formulas return missing values beyond the valid window.
            while rows and all(v is None or v == "" for v in rows[-1]):
                rows = rows[:-1]
        # A COM read can land between extension of the output table and
        # calculation of the new cells. Only the bounded recalc loop may wait.
        if pending and any(v is None or v == "" for row in rows for v in row):
            return None
        return np.asarray(rows, dtype=float)

    def check_result(self, values, expected, book):
        check(
            self.formula["matches"](values, expected),
            book + " 的自动重算结果与 Python 不一致，请检查数值范围或 Origin 设置",
        )

    def wait_result(self, target, expected, prior):
        import numpy as np

        until = min(self.deadline, time.monotonic() + 30)
        while True:
            values = self.values(target, pending=True)
            if (values is not None and not np.array_equal(values, prior)
                    and self.formula["matches"](values, expected)):
                return values
            check(time.monotonic() < until, target + " 自动重算超时或数值偏差过大")
            time.sleep(0.1)

    def error_test(self, metrics, previous):
        report = []
        for layer in self.layers:
            source = layer["source"]
            _, rows, _ = self.books[source]
            lo, hi = layer["y"]["limits"]
            for plot in layer["plots"]:
                if plot.get("error") is None:
                    continue
                rule = plot.get("rule", plot)
                col = rule["error"]
                row = len(rows) // 2
                size = abs(hi - lo) * (0.05 if rows[row, col] > abs(hi - lo) * 0.1 else 0.15)
                self.lt(f"win -a {source};col({chr(65 + col)})[{row + 1}]={size:.17g};doc -uw;")
                actual = self.values(source)[row, col]
                check(
                    actual != rows[row, col] and math.isclose(actual, size, rel_tol=1e-12),
                    "误差列写入失败",
                )
                rows[row, col] = actual
                # Several grouped bars may depend on the same error column.
                for book, (origin, dependent) in self.dynamic.items():
                    if origin != source or dependent.get("error") != col:
                        continue
                    prior = self.books[book][1]
                    expected = self.formula["evaluate"](rows, dependent)
                    self.wait_result(book, expected, prior)
                    prior[:] = expected
                after = metrics["pixels"](self.pdf("error" + str(len(report))))
                report.append(
                    {
                        "book": source,
                        "column": col + 1,
                        "changedPixels": int((after != previous).any(axis=2).sum()),
                    }
                )
                previous = after
        return report, previous

    def append_test(self, metrics):
        """Exercise appended rows on the edited copy only. Keep delivery axes fixed."""
        import numpy as np

        results = []
        for i, layer in enumerate(self.layers, 1):
            if not layer["append"]:
                continue
            book = layer["source"]
            sheet, rows, headers = self.books[book]
            x = layer["xIndex"]
            new = rows[-1].copy()
            delta = rows[-1, x] - rows[-2, x]
            if not delta:
                delta = np.ptp(rows[:, x]) / len(rows) or 1
            new[x] += delta
            low, high = layer["y"]["limits"]
            for plot in layer["plots"]:
                rule = plot.get("rule", plot)
                col = rule["y"]
                new[col] = low + (high - low) * (0.75 if rows[-1, col] < (high + low) / 2 else 0.25)
            start, end = layer["x"]["limits"]
            gap = abs(delta) * 0.6
            limits = sorted(
                [min(start, end, new[x] - gap), max(start, end, new[x] + gap)], reverse=start > end
            )
            self.lt(f"win -a Graph1;layer -s {i};layer.x.from={limits[0]};layer.x.to={limits[1]};")
            before = metrics["pixels"](self.pdf(f"baseline{i}"))
            check(self.app.PutWorksheet(sheet, [new.tolist()], len(rows), 0), "无法追加测试行")
            self.lt("doc -uw;")
            expanded = np.vstack([rows, new])
            self.books[book] = (sheet, expanded, headers)
            for target, (origin, rule) in self.dynamic.items():
                if book != origin:
                    continue
                dest, prior, names = self.books[target]
                expected = self.formula["evaluate"](expanded, rule)
                self.wait_result(target, expected, prior)
                self.books[target] = (dest, expected, names)
            after = metrics["pixels"](self.pdf(f"append{i}"))
            results.append(
                {
                    "book": book,
                    "rows": len(expanded),
                    "changedPixels": int((before != after).any(axis=2).sum()),
                }
            )
        if results:
            self.reopen("appended")
            check(
                np.array_equal(metrics["pixels"](self.pdf("appendSaved")), after), "追加后重开图形变化"
            )
        return results

    def portable_pdf(self, metrics, reference, pdf, visual, remaining):
        # Keep Origin's normal export intact. Only the companion PDF uses
        # vector outlines. Never persist a different text mode in the project.
        visual["pageError"] = metrics["page_error"](reference, pdf)
        try:
            candidate = self.pdf("outlined", outline=True)
        except OSError:
            return None
        if len(candidate) > remaining or metrics["glyphs"](candidate):
            return None
        visual["outlineError"] = metrics["page_error"](reference, candidate)
        visual["preferOutline"] = visual["outlineError"] < visual["pageError"]
        return base64.b64encode(candidate).decode()

    def verify(self, reference):
        metrics = runpy.run_path(str(Path(__file__).with_name("origin_metrics.py")))
        project, pdf, visual = self.calibrate(reference, metrics)
        return self.check_engineering(reference, metrics, project, pdf, visual)

    def calibrate(self, reference, metrics):
        trial = self.pdf("trial")
        try:
            normalized = metrics["display_pdf"](trial, reference, 16 * 1024**2, {})
        except (ValueError, RuntimeError, OSError, OverflowError):
            normalized = None
        if normalized:
            trial = normalized
        shifts = list(metrics["key_shifts"](reference, trial, self.layers))
        labels = list(metrics["text_shifts"](reference, trial, self.layers))
        ticks = list(metrics["tick_shifts"](reference, trial, self.layers))
        for layer, axis, value in ticks:
            direction = "V" if axis == "x" else "H"
            self.lt(f"layer -s {layer};layer.{axis}.label.offset{direction}={value};")
        for prefix, corrections in (("sym", shifts), ("txt", labels)):
            for layer, index, dx, dy in corrections:
                name = f"{prefix}{index}"
                self.lt(f"layer -s {layer};{name}.left={name}.left+({dx});{name}.top={name}.top+({dy});")
        project = self.reopen("original")
        pdf = self.pdf("reopened")
        visual = metrics["compare"](reference, pdf, self.layers)
        for i, layer in enumerate(self.layers, 1):
            for key in "xy":
                axis = layer[key]
                if "scale" not in axis:
                    continue
                self.lt(f"layer -s {i};")
                prop = f"layer.{key}.label."
                if axis["offset"]:
                    expected = f"(x-({axis['offset']:.17g}))/({axis['scale']:.17g})"
                    check(
                        self.app.LTStr(prop + "formula$") == expected,
                        "重开后轴偏移公式不一致",
                    )
                else:
                    check(
                        math.isclose(
                            self.app.LTVar(prop + "divideBy"),
                            axis["scale"],
                            rel_tol=1e-10,
                        ),
                        "重开后轴倍率不一致",
                    )
        visual["normalizedTrial"] = normalized is not None
        visual["adjustedKeys"] = len(shifts)
        visual["adjustedLabels"] = len(labels)
        visual["adjustedAxes"] = len(ticks)
        return project, pdf, visual

    def solid_export(self):
        # After all engineering checks, discard the edited test state and load
        # the saved project. Never save this second, solid-line rendering.
        self.app.NewProject()
        check(self.app.Load(str(self.folder / "original.opju")), "无法回读虚线路径")
        for i, layer in enumerate(self.layers, 1):
            for plot in layer["plots"]:
                if "dashPt" in plot:
                    slot = plot["slot"]
                    self.lt(f"win -a Graph1;layer -s {i};range m15s= !{slot};set m15s -d 0;")
        return self.pdf("solid")

    def check_engineering(self, reference, metrics, project, pdf, visual):
        import numpy as np

        outline = self.portable_pdf(
            metrics, reference, pdf, visual, 16 * 1024**2 - len(pdf) - len(project)
        )
        searchable = None
        if visual["unreadableGlyphs"]:
            budget = 16 * 1024**2 - len(pdf) - len(project) - len(base64.b64decode(outline or ""))
            try:
                readable = metrics["searchable_pdf"](pdf, budget)
                if readable:
                    searchable = base64.b64encode(readable).decode()
            except (ValueError, RuntimeError, OSError):
                pass  # Optional companion. Preserve the raw PDF and editable project.
        display = None
        try:
            budget = 16 * 1024**2 - len(project) - len(pdf)
            budget -= sum(len(base64.b64decode(item or "")) for item in (outline, searchable))
            corrected = metrics["readable_display"](pdf, reference, budget, visual)
            if corrected:
                display = base64.b64encode(corrected).decode()
        except (ValueError, RuntimeError, OSError, OverflowError):
            pass  # No fallback substitution for raw exports.
        counts = [len(v[1]) for v in self.books.values()]
        previous = metrics["pixels"](pdf)
        changes = []
        bindings = []
        recalculated = []
        tested = set()
        # Leave time to close COM and clean up before the host hard timeout.
        for layer in self.layers:
            lo, hi = layer["y"]["limits"]
            for p in layer["plots"]:
                book = p["book"]
                source, rule = self.dynamic.get(book, (book, p))
                _, rows, _ = self.books[source]
                row, col = len(rows) // 2, rule["y"]
                if (source, col) in tested:
                    continue
                tested.add((source, col))
                value = lo + (hi - lo) * (0.8 if rows[row, col] < (lo + hi) / 2 else 0.2)
                self.lt(f"win -a {source};col({chr(65 + col)})[{row + 1}]={value:.17g};doc -uw;")
                actual = float(self.app.GetWorksheet(self.books[source][0])[row][col])
                check(
                    actual != rows[row, col]
                    and math.isclose(actual, value, rel_tol=1e-12, abs_tol=1e-15),
                    "联动测试写入失败",
                )
                rows[row, col] = actual
                for target, (origin, calc) in self.dynamic.items():
                    if origin != source or calc["y"] != col:
                        continue
                    _dest, prior, _ = self.books[target]
                    expected = self.formula["evaluate"](rows, calc)
                    values = self.wait_result(target, expected, prior)
                    prior[:] = expected
                    recalculated.append(
                        {
                            "source": source,
                            "book": target,
                            "method": calc["mode"],
                            "band": calc.get("band", False),
                            "maxAbsError": float(np.max(np.abs(values - expected))),
                        }
                    )
                current = metrics["pixels"](self.pdf("change" + str(len(changes))))
                changes.append(int((previous != current).any(axis=2).sum()))
                bindings.append(
                    {
                        "book": source,
                        "xColumn": rule["x"] + 1,
                        "yColumn": col + 1,
                        "testRow": row + 1,
                        "snapshot": "points" in p and "rule" not in p,
                    }
                )
                previous = current
        error_checks, previous = self.error_test(metrics, previous)
        self.reopen("edited")
        stable = bool((metrics["pixels"](self.pdf("saved")) == previous).all())
        check(len(pdf) + len(project) < 16 * 1024**2, "工程与预览超过 16 MiB，请减少数据量")
        appended = self.append_test(metrics)
        integrity = {
            "appended": appended,
            "errorChecks": error_checks,
            "errors": sum(p.get("error") is not None for layer in self.layers for p in layer["plots"]),
            "bands": sum(bool(p.get("band")) for layer in self.layers for p in layer["plots"]),
            "books": len(self.books),
            "rows": counts,
            "plots": sum(len(layer["plots"]) for layer in self.layers),
            "recalculated": recalculated,
            "changedPixels": changes,
            "bindings": bindings,
            "editedReopenStable": stable,
            "linked": stable
            and all(a["changedPixels"] for a in appended + error_checks)
            and all(changes)
            and len(recalculated) == len(self.dynamic),
        }
        has_dashes = any("dashPt" in p for layer in self.layers for p in layer["plots"])
        if has_dashes and budget > 0 and self.deadline - time.monotonic() > 20:
            try:
                solid = self.solid_export()
                candidate = metrics["dash_display"](pdf, solid, self.layers, reference, budget, visual)
                if candidate:
                    display = base64.b64encode(candidate).decode()
            except Exception:  # noqa: BLE001 - optional COM pass must not discard the verified project
                visual["dashUnavailable"] = True
        if budget > 0 and self.deadline - time.monotonic() > 8:
            try:
                source = base64.b64decode(display) if display else pdf
                candidate = metrics["geometry_display"](source, reference, self.layers, budget, visual)
                if candidate:
                    display = base64.b64encode(candidate).decode()
            except (ValueError, RuntimeError, OSError, OverflowError):
                pass  # Keep the earlier copy and raw engineering checks.
        if budget > 0 and self.deadline - time.monotonic() > 5:
            try:
                source = base64.b64decode(display) if display else pdf
                candidate = metrics["finish_display"](source, reference, budget, visual)
                if candidate:
                    display = base64.b64encode(candidate).decode()
            except (ValueError, RuntimeError, OSError, OverflowError):
                pass  # Preserve verified files when the PDF layout is unfamiliar.
        return {
            "base64": base64.b64encode(project).decode(),
            "pdf": base64.b64encode(pdf).decode(),
            "visual": visual,
            "outline": outline,
            "searchable": searchable,
            "display": display,
            "integrity": integrity,
        }


@contextmanager
def workspace():
    temp = tempfile.TemporaryDirectory(prefix="plot-")
    try:
        yield temp.name
    finally:
        # Origin may keep a transient lock on exported PDFs after Exit.
        for attempt in range(30):
            try:
                temp.cleanup()
                break
            except PermissionError:
                if attempt == 29:
                    raise
                time.sleep(0.2)


def execute(req):
    problem = probe()
    if req["op"] == "probe":
        return {"problem": problem}
    check(not problem, problem)
    import pythoncom
    import win32com.client

    deadline = time.monotonic() + 140
    for attempt in range(2):
        try:
            return export_once(req, pythoncom, win32com.client, deadline)
        except DisplayChanged:
            if attempt or deadline - time.monotonic() < 30:
                raise ValueError("显示环境或字体模式在导出期间发生变化，请在显示设置稳定后重新导出") from None


def export_once(req, pythoncom, client, deadline):
    with workspace() as folder:
        check(re.fullmatch(r"[a-zA-Z]:[\\\w .\-]+", folder), "请使用无特殊字符的本地临时目录")
        pythoncom.CoInitialize()
        try:
            app = client.DispatchEx("Origin.Application")
            try:
                project = Project(app, Path(folder), copy.deepcopy(req["layout"]))
                project.deadline = deadline
                project.build(req["tables"], req["headers"])
                return project.verify(base64.b64decode(req["base64"]))
            finally:
                try:
                    app.NewProject()
                finally:
                    app.Exit()
        finally:
            pythoncom.CoUninitialize()


if __name__ == "__main__":
    for line in sys.stdin:
        try:
            result = {"value": execute(json.loads(line))}
        except ValueError as e:
            result = {"error": str(e)[:160]}
        except Exception as e:  # noqa: BLE001 - sanitize COM exceptions at the JSON boundary
            result = {"error": "Origin 导出失败，请检查授权、COM、模板及依赖 · " + type(e).__name__}
        print(json.dumps(result, allow_nan=False), flush=True)
