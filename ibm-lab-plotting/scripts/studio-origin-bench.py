"""Optional native formula benchmark. Uses only built-in scikit-learn datasets."""

import runpy
import time
from pathlib import Path

import numpy as np
import win32com.client
from sklearn import datasets

worker = runpy.run_path(str(Path(__file__).resolve().parents[1] / "lib" / "studio" / "origin_worker.py"))


def exercise(app, folder, name, values):
    app.NewProject()
    project = worker["Project"](app, folder, {"layers": [], "mm": [180, 120]})
    # Keep the row number as an ordered independent variable for steps and means.
    rows = np.column_stack([values[:, :3], np.arange(len(values), dtype=float)])
    raw = project.book(rows.tolist(), ["Y1", "Y2", "Y3", "Index"])
    cases = []
    for y in range(3):
        for mode in ("linear", "quadratic", "mean", "step"):
            rule = {
                "mode": mode,
                "window": 5,
                "x": 3 if mode in ("step", "mean") else (y + 1) % 3,
                "y": y,
            }
            expected = project.formula["evaluate"](rows, rule)
            dest = project.book(expected.tolist(), ["X", mode])
            project.formula["install"](project, raw, dest, rule)
            cases.append((dest, rule))

    def save(stage):
        path = folder / (name + stage + ".opju")
        if not app.Save(str(path)):
            raise RuntimeError("save")
        app.NewProject()
        if not app.Load(str(path)):
            raise RuntimeError("load")

    def audit():
        observed = np.asarray(app.GetWorksheet(project.books[raw][0]), float)
        np.testing.assert_array_equal(observed, rows)
        errors = []
        for book, rule in cases:
            expected = project.formula["evaluate"](rows, rule)
            stop = time.monotonic() + 5
            while True:
                found = np.asarray(app.GetWorksheet(project.books[book][0]), float)
                if np.allclose(found, expected, rtol=1e-10, atol=1e-12) or time.monotonic() > stop:
                    break
                time.sleep(0.1)
            np.testing.assert_allclose(found, expected, rtol=1e-10, atol=1e-12, err_msg=name + str(rule))
            errors.append(float(np.max(np.abs(found - expected))))
        return max(errors)

    save("original")
    initial = audit()
    for col in range(3):
        row = len(rows) // 2 + col
        value = rows[row, col] + np.std(rows[:, col]) * 0.75
        project.lt(f"win -a {raw};col({chr(65 + col)})[{row + 1}]={value:.17g};doc -uw;")
        actual = float(app.GetWorksheet(project.books[raw][0])[row][col])
        np.testing.assert_allclose(actual, value, rtol=1e-12, atol=1e-15)
        rows[row, col] = actual
    changed = audit()
    save("edited")
    print(name, len(rows), len(cases), initial, changed, audit(), flush=True)


if __name__ == "__main__":
    with worker["workspace"]() as tmp:
        origin = win32com.client.DispatchEx("Origin.Application")
        try:
            for dataset in ("iris", "diabetes", "wine", "breast_cancer", "linnerud"):
                data = getattr(datasets, "load_" + dataset)().data
                if dataset == "diabetes":
                    # Binary sex cannot identify a quadratic. Assert the same rejection as the renderer.
                    with np.testing.assert_raises(ValueError):
                        runpy.run_path(
                            str(
                                Path(__file__).resolve().parents[1]
                                / "lib"
                                / "studio"
                                / "origin_formula.py"
                            )
                        )["evaluate"](data, {"x": 1, "y": 0, "mode": "quadratic"})
                    data = data[:, [0, 2, 3]]
                exercise(origin, Path(tmp), dataset, data)
        finally:
            try:
                origin.NewProject()
            finally:
                origin.Exit()
