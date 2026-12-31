"""Fixed-length native Origin columns. Generate formulas only from validated indices."""

import numpy as np


def formulas(rule):
    mode = rule["mode"]
    if mode == "step":
        return "xx[int(i/2)+1]", "yy[int((i+1)/2)]", ""
    if mode == "mean":
        k = int(rule["window"]) // 2
        return f"xx[i+{k}]", f"mean(yy[i:i+{2 * k}])", ""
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
    for j, expr in enumerate((fx, fy), 1):
        project.lt(
            f'win -a {book};csetvalue col:=col({j})[1:{count}] formula:="{expr}" '
            f'script:="{script}{setup if j == 2 else ""}" recalculate:=1;'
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
    if len(np.unique(x)) <= (1 if mode == "linear" else 2):
        raise ValueError("拟合需要足够多的不同 X 值")
    grid = np.linspace(x.min(), x.max(), 241)
    fit = np.polynomial.Polynomial.fit(x, y, 1 if mode == "linear" else 2)
    return np.column_stack((grid, fit(grid)))
