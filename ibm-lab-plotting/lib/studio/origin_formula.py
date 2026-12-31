"""Native Origin columns. Generate formulas only from validated indices."""

import numpy as np


def formulas(rule):
    mode = rule["mode"]
    if mode == "step":
        return "xx[int(i/2)+1]", "yy[int((i+1)/2)]", ""
    if mode == "mean":
        k = int(rule["window"]) // 2
        test = f"i<=count(xx)-{2 * k}"
        return f"{test}?xx[i+{k}]:(0/0)", f"{test}?mean(yy[i:i+{2 * k}]):(0/0)", ""
    if mode == "group":
        return f"xx+({float(rule['offset']):.17g})", "yy", ""
    grid = "min(xx)+(max(xx)-min(xx))*(i-1)/240"
    # Center and scale x. Project the quadratic term off the constant and
    # linear terms before solving, avoiding raw powers of the instrument axis.
    z = "((xx-xm)/xs)"
    t = "((col(A)-xm)/xs)"
    setup = (
        "double xm=mean(xx);double xs=max(xx)-min(xx);double ym=mean(yy);"
        f"double ss=total({z}^2);double b1=total({z}*(yy-ym))/ss;"
    )
    if mode == "linear":
        return grid, f"ym+b1*{t}", setup
    if mode != "quadratic":
        raise ValueError("未知重算方式")
    q = f"({z}^2-zz-cc*{z})"
    setup += (
        f"double zz=ss/count(xx);double cc=total({z}^3)/ss;"
        f"double qq=total({q}^2);double b2=total({q}*(yy-ym))/qq;"
    )
    return grid, f"qq>1e-14*ss?(ym+b1*{t}+b2*({t}^2-zz-cc*{t})):(0/0)", setup


def install(project, source, book, rule):
    x, y = (chr(65 + int(rule[k])) for k in ("x", "y"))
    script = f"range xx=[{source}]Sheet1!col({x});range yy=[{source}]Sheet1!col({y});"
    fx, fy, setup = formulas(rule)
    count = len(project.books[book][1])
    span = "" if rule["mode"] in ("mean", "group") else f"[1:{count}]"
    columns = [(fx, ""), (fy, setup)]
    if rule["mode"] == "group" and rule.get("error") is not None:
        err = chr(65 + int(rule["error"]))
        columns.append(("ee", f"range ee=[{source}]Sheet1!col({err});"))
    if rule.get("band"):
        # Same orthogonal design as the estimate. The t quantile and residual
        # variance depend on the current number of observations.
        quad = rule["mode"] == "quadratic"
        z = "((xx-xm)/xs)"
        t = "((col(A)-xm)/xs)"
        residual = f"yy-ym-b1*{z}"
        leverage = f"1/nn+{t}^2/ss"
        if quad:
            residual += f"-b2*({z}^2-zz-cc*{z})"
            leverage += f"+({t}^2-zz-cc*{t})^2/qq"
        setup += (
            f"double nn=count(xx);double ndf=nn-{3 if quad else 2};double rss=total(({residual})^2);"
        )
        radius = f"tinv(0.975,ndf)*sqrt(rss/ndf*({leverage}))"
        columns.extend([(f"col(B){sign}{radius}", setup) for sign in ("-", "+")])
    for j, (expr, before) in enumerate(columns, 1):
        project.lt(
            f'win -a {book};csetvalue col:=col({j}){span} formula:="{expr}" '
            f'script:="{script}{before}" recalculate:=1;'
        )


def evaluate(rows, rule):
    x, y = rows[:, rule["x"]], rows[:, rule["y"]]
    mode = rule["mode"]
    if mode == "step":
        return np.column_stack((np.repeat(x, 2)[1:], np.repeat(y, 2)[:-1]))
    if mode == "mean":
        n = rule["window"]
        k = n // 2
        return np.column_stack((x[k:-k], np.convolve(y, np.ones(n) / n, mode="valid")))
    if mode == "group":
        columns = [x + rule["offset"], y]
        if rule.get("error") is not None:
            columns.append(rows[:, rule["error"]])
        return np.column_stack(columns)
    if len(np.unique(x)) <= (1 if mode == "linear" else 2):
        raise ValueError("拟合需要足够多的不同 X 值")
    grid = np.linspace(x.min(), x.max(), 241)
    fit = np.polynomial.Polynomial.fit(x, y, 1 if mode == "linear" else 2)
    if not rule.get("band"):
        return np.column_stack((grid, fit(grid)))
    from scipy.stats import t

    degree = fit.degree()
    df = len(x) - degree - 1

    def design(v):
        return np.polynomial.polynomial.polyvander((v - x.mean()) / np.ptp(x), degree)

    r = np.linalg.qr(design(x), mode="r")
    leverage = np.sum(np.linalg.solve(r.T, design(grid).T) ** 2, axis=0)
    radius = t.ppf(0.975, df) * np.sqrt(np.sum((y - fit(x)) ** 2) / df * leverage)
    return np.column_stack((grid, fit(grid), fit(grid) - radius, fit(grid) + radius))


def matches(values, expected):
    if values.shape != expected.shape:
        return False
    if expected.shape[1] != 4:
        return np.allclose(values, expected, rtol=1e-10, atol=1e-12)
    # Origin tinv and SciPy t.ppf differ slightly at small degrees of freedom.
    radius = (expected[:, 3] - expected[:, 2]) / 2
    tolerance = 1e-12 + 1e-10 * np.abs(expected[:, 1]) + 2e-6 * radius
    return np.allclose(values[:, :2], expected[:, :2], rtol=1e-10, atol=1e-12) and np.all(
        abs(values[:, 2:] - expected[:, 2:]) <= tolerance[:, None]
    )
