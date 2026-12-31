"""Optional isolated Windows adapter. Only accepts plans from the trusted renderer."""

import base64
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


class Project:
    def __init__(self, app, folder, layout):
        self.deadline = time.monotonic() + 140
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
            for j, plot in enumerate(layer["plots"], 1):
                if "points" in plot:
                    rule = plot.get("rule")
                    book = self.book(plot["points"], ["X", rule["mode"] if rule else "Snapshot"])
                    plot.update(book=book, x=0, y=1)
                    if rule:
                        self.formula["install"](self, source, book, rule)
                        self.dynamic[book] = (source, rule)
                else:
                    plot["book"] = source
                if i > 1 and j == 1:
                    self.lt("win -a Graph1;layadd type:=0;")
                if j > 1:
                    self.lt(f"win -a Graph1;layer -s {i};")
                target = "<new template:=origin>" if i == j == 1 else str(i)
                kind = {"line": 200, "scatter": 201, "linePoints": 202}[plot["kind"]]
                sheet = self.books[plot["book"]][0]
                pair = f"{plot['x'] + 1},{plot['y'] + 1}"
                self.lt(f"plotxy iy:={sheet}!({pair}) plot:={kind} ogl:={target};")
                if i == j == 1:
                    check(self.app.LTStr("%H") == "Graph1", "请检查 Origin 默认图模板")
                    self.lt(
                        f"page.kar=0;page.width={round(self.w * 600 / 25.4)};page.height={round(self.h * 600 / 25.4)};"
                    )
                rgb = ",".join(str(int(plot["color"][k : k + 2], 16)) for k in (1, 3, 5))
                r = f"p{i}q{j}"
                self.lt(f"layer -s {i};range {r}=!{j};set {r} -c color({rgb});")
                if kind != 201:
                    dash = {"-": 0, "--": 5, ":": 6, "-.": 7}[plot["style"]]
                    self.lt(f"set {r} -w {round(500 * plot['width'])};set {r} -d {dash};")
                if kind != 200:
                    self.lt(f"set {r} -k 2;set {r} -kf 0;set {r} -z {plot['size'] / 1.161:.4f};")
            self.decorate(layer)

    def decorate(self, layer):
        x, y, w, h = layer["rect"]
        # Origin rounds PDF page height up to a whole point.
        y -= (math.ceil(round(self.h * 72 / 25.4, 5)) - self.h * 72 / 25.4) * 25.4 / 72
        self.lt(
            f"layer.unit=3;layer.fixed=0;layer.width={w / 10};layer.height={h / 10};"
            f"layer.left={x / 10};layer.top={y / 10};layer.factor=1;"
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
                self.label(
                    f"sym{n}",
                    f"\\l({int(b['key'])})",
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

    def pdf(self, name):
        self.lt("win -a Graph1;layer -s 1;doc -uw;")
        self.lt(
            "expGraph -sw type:=pdf tr.advanced.dpi:=7200 tr2.PDF.Fonts.Embed:=1 "
            f'path:="{self.folder}" filename:="{name}" overwrite:=replace;'
        )
        return (self.folder / (name + ".pdf")).read_bytes()

    def reopen(self, name):
        import numpy as np

        path = self.folder / (name + ".opju")
        self.lt("win -a Graph1;layer -s 1;doc -uw;")
        check(self.app.Save(str(path)), "Origin 保存失败")
        self.app.NewProject()
        check(self.app.Load(str(path)), "Origin 重开失败")
        for book, (sheet, rows, headers) in self.books.items():
            values = np.asarray(self.app.GetWorksheet(sheet), dtype=float)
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
            check(plots.Count == len(layer["plots"]), "曲线数不一致")
            for j, p in enumerate(layer["plots"]):
                check(plots(j).Name == p["book"] + "_" + chr(65 + p["y"]), "曲线绑定不一致")
        return path.read_bytes()

    @staticmethod
    def check_result(values, expected, book):
        import numpy as np

        check(
            values.shape == expected.shape and np.allclose(values, expected, rtol=1e-10, atol=1e-12),
            book + " 的自动重算结果与 Python 不一致，请检查数值范围或 Origin 设置",
        )

    def verify(self, reference):
        import numpy as np

        metrics = runpy.run_path(str(Path(__file__).with_name("origin_metrics.py")))
        shifts = []
        if any("key" in label for layer in self.layers for label in layer["labels"]):
            trial = self.pdf("trial")
            shifts = list(metrics["key_shifts"](reference, trial, self.layers))
            for layer, index, dx, dy in shifts:
                name = f"sym{index}"
                self.lt(f"layer -s {layer};{name}.left+={dx};{name}.top+={dy};")
        project = self.reopen("original")
        pdf = self.pdf("reopened")
        visual = metrics["compare"](reference, pdf, self.layers)
        visual["adjustedKeys"] = len(shifts)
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
                    dest, prior, _ = self.books[target]
                    expected = self.formula["evaluate"](rows, calc)
                    # The COM call returns before Origin finishes its dependent columns.
                    until = min(self.deadline, time.monotonic() + 5)
                    while True:
                        values = np.asarray(self.app.GetWorksheet(dest), dtype=float)
                        if (
                            not np.array_equal(values, prior)
                            and values.shape == expected.shape
                            and np.allclose(values, expected, rtol=1e-10, atol=1e-12)
                        ):
                            break
                        check(time.monotonic() < until, target + " 自动重算超时或数值偏差过大")
                        time.sleep(0.1)
                    prior[:] = expected
                    recalculated.append(
                        {
                            "source": source,
                            "book": target,
                            "method": calc["mode"],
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
        self.reopen("edited")
        stable = bool((metrics["pixels"](self.pdf("saved")) == previous).all())
        check(len(pdf) + len(project) < 16 * 1024**2, "工程与预览超过 16 MiB，请减少数据量")
        integrity = {
            "books": len(self.books),
            "rows": [len(v[1]) for v in self.books.values()],
            "plots": sum(len(layer["plots"]) for layer in self.layers),
            "recalculated": recalculated,
            "changedPixels": changes,
            "bindings": bindings,
            "editedReopenStable": stable,
            "linked": stable and all(changes) and len(recalculated) == len(self.dynamic),
        }
        return {
            "base64": base64.b64encode(project).decode(),
            "pdf": base64.b64encode(pdf).decode(),
            "visual": visual,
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

    with workspace() as folder:
        check(re.fullmatch(r"[a-zA-Z]:[\\\w .\-]+", folder), "请使用无特殊字符的本地临时目录")
        pythoncom.CoInitialize()
        try:
            app = win32com.client.DispatchEx("Origin.Application")
            try:
                project = Project(app, Path(folder), req["layout"])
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
