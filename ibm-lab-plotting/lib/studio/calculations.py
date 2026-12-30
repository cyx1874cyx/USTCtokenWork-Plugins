"""Deterministic analysis nodes, with independent smoothing and regression branches."""
import hashlib
import json
from functools import lru_cache

import numpy as np


def sha(data):
    return hashlib.sha256(data).hexdigest()


def vector(a):
    return np.asarray(a, dtype="<f8").tobytes()


def node(kind, parent, parameters, arrays):
    output = sha(b"".join(vector(a) for a in arrays))
    info = dict(algorithm=kind, version=1, input=parent, parameters=parameters,
                seed=None, output=output)
    info["id"] = sha(json.dumps(info, sort_keys=True, allow_nan=False).encode())
    return info


@lru_cache(maxsize=24)
def moving(x_bytes, y_bytes, window):
    x, y = np.frombuffer(x_bytes, "<f8"), np.frombuffer(y_bytes, "<f8")
    if window < 3 or window > min(len(x), 501) or window % 2 == 0:
        raise ValueError("平滑窗口必须为 3–501 的奇数，且不超过保留点数")
    if not (np.all(np.diff(x) > 0) or np.all(np.diff(x) < 0)):
        raise ValueError("移动平均要求保留的 X 严格单调，按行等权计算")
    k = window // 2
    return x[k:-k], np.convolve(y, np.ones(window)/window, mode="valid")


@lru_cache(maxsize=24)
def regression(x_bytes, y_bytes, degree):
    from scipy.stats import t

    x, y = np.frombuffer(x_bytes, "<f8"), np.frombuffer(y_bytes, "<f8")
    df = len(x) - degree - 1
    if df <= 0 or len(np.unique(x)) <= degree:
        raise ValueError("拟合需要多于参数个数的有效点和足够多的不同 X 值")
    center = float(np.mean(x))
    scale = float(np.max(np.abs(x-center)))
    design = np.vander((x-center)/scale, degree+1, increasing=True)
    beta, _, rank, singular = np.linalg.lstsq(design, y, rcond=None)
    if rank != degree+1 or singular[0]/singular[-1] > 1e8:
        raise ValueError("拟合矩阵病态，请检查 X 范围与重复值")
    residuals = y-design@beta
    rss = float(residuals@residuals)
    total = float(np.sum((y-y.mean())**2))
    grid = np.linspace(x.min(), x.max(), 241)
    predict = np.vander((grid-center)/scale, degree+1, increasing=True)
    estimate = predict@beta
    # QR avoids inverting the normal equations. Pointwise CI for the mean response.
    r = np.linalg.qr(design, mode="r")
    leverage = np.sum(np.linalg.solve(r.T, predict.T)**2, axis=0)
    radius = t.ppf(.975, df) * np.sqrt(leverage*(rss/df))
    poly = np.polynomial.Polynomial(beta)(np.polynomial.Polynomial([-center/scale, 1/scale]))
    metrics = dict(coefficients=poly.coef.tolist()+[0.]*(degree+1-len(poly.coef)),
                   center=center, scale=scale, scaledCoefficients=beta.tolist(),
                   r2=None if x.size == 0 or np.all(y == y[0]) or total == 0 else 1-rss/total,
                   rmse=(rss/len(y))**.5, df=df)
    return metrics, (grid, estimate, estimate-radius, estimate+radius), residuals


def evaluate(spec, columns):
    reports, outputs = {}, {}
    for s in spec["series"]:
        config = s.get("analysis")
        if not config:
            continue
        if config["version"] != 1:
            raise ValueError("不支持的分析版本")
        x, y = (np.asarray(columns[k], dtype=float) for k in (spec["x"], s["y"]))
        exclude = config.get("exclude", [])
        if any(i < 1 or i > len(x) for i in exclude):
            raise ValueError("排除行号超出数据范围，首条数据为 1")
        keep = np.ones(len(x), dtype=bool)
        if exclude:
            keep[np.asarray(exclude)-1] = False
        rows = np.flatnonzero(keep)+1
        source = sha(vector(x)+vector(y))
        x, y = x[keep], y[keep]
        if len(x) < 2:
            raise ValueError("至少保留两条数据")
        xb, yb = vector(x), vector(y)
        mask = node("rows", source, dict(exclude=exclude, reason=config.get("reason", "")), [rows,x,y])
        stats = dict(n=len(y), mean=float(y.mean()), sd=float(y.std(ddof=1)),
                     minimum=float(y.min()), maximum=float(y.max()))
        nodes = [mask, node("summary", mask["id"], dict(ddof=1), [list(stats.values())])]
        report = dict(x=spec["x"], y=s["y"], stats=stats, nodes=nodes)
        values = dict(rows=(rows,x,y))
        window = config.get("window", 0)
        if window:
            values["smooth"] = moving(xb, yb, window)
            nodes.append(node("centered-mean", mask["id"], dict(window=window, edges="valid"), values["smooth"]))
        degree = config["degree"]
        if degree:
            metrics, band, residuals = regression(xb, yb, degree)
            report["fit"] = metrics
            values["fit"] = band
            values["residuals"] = (rows, residuals)
            nodes.append(node("ols", mask["id"], dict(degree=degree, confidence=.95, weighting="none",
                              grid=241), [*band, residuals]))
        if not all(np.all(np.isfinite(a)) for arrays in values.values() for a in arrays):
            raise ValueError("分析结果超出数值范围，请调整数据单位")
        json.dumps(report, allow_nan=False)
        reports[s["id"]], outputs[s["id"]] = report, values
    return reports, outputs
