"""Deterministic scientific curve fitting for Origin plot overlays."""
import math
import numpy as np


def _r2(y_true, y_pred):
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    if ss_tot <= 0:
        return 1.0 if ss_res == 0 else 0.0
    return max(0.0, min(1.0, 1.0 - ss_res / ss_tot))


def _fmt(v):
    if abs(v) >= 1e4 or (0 < abs(v) < 1e-3):
        return f'{v:.3e}'
    return f'{v:.4g}'


def compute_curve_fit(x_vals, y_vals, kind='linear', n_points=120):
    """Compute smooth fitted curve and R^2. Returns None if data is insufficient."""
    if not kind or kind == 'none':
        return None
    pairs = [(float(x), float(y)) for x, y in zip(x_vals, y_vals)
             if x is not None and y is not None and math.isfinite(float(x)) and math.isfinite(float(y))]
    if len(pairs) < 2:
        return None
    pairs.sort(key=lambda p: p[0])
    x = np.array([p[0] for p in pairs], dtype=float)
    y = np.array([p[1] for p in pairs], dtype=float)
    if float(np.max(x) - np.min(x)) <= 0:
        return None
    xs = np.linspace(float(np.min(x)), float(np.max(x)), n_points)

    if kind == 'linear':
        a, b = np.polyfit(x, y, 1)
        yp = a * x + b
        ys = a * xs + b
        r2 = _r2(y, yp)
        sign = '+' if b >= 0 else '-'
        eq = f'y = {_fmt(a)}x {sign} {_fmt(abs(b))}\nR^2 = {r2:.4f}'
        return {'x': xs.tolist(), 'y': ys.tolist(), 'r2': r2, 'equation': eq}

    if kind in ('poly2', 'poly3'):
        deg = 2 if kind == 'poly2' else 3
        if len(x) <= deg:
            return None
        coeffs = np.polyfit(x, y, deg)
        yp = np.polyval(coeffs, x)
        ys = np.polyval(coeffs, xs)
        r2 = _r2(y, yp)
        if deg == 2:
            a, b, c = coeffs
            eq = f'y = {_fmt(a)}x^2 {"+" if b >= 0 else "-"} {_fmt(abs(b))}x {"+" if c >= 0 else "-"} {_fmt(abs(c))}\nR^2 = {r2:.4f}'
        else:
            a, b, c, d = coeffs
            eq = f'y = {_fmt(a)}x^3 {"+" if b >= 0 else "-"} {_fmt(abs(b))}x^2 {"+" if c >= 0 else "-"} {_fmt(abs(c))}x {"+" if d >= 0 else "-"} {_fmt(abs(d))}\nR^2 = {r2:.4f}'
        return {'x': xs.tolist(), 'y': ys.tolist(), 'r2': r2, 'equation': eq}

    try:
        from scipy.optimize import curve_fit
    except Exception as exc:
        raise ValueError(f'非线性拟合（{kind}）需要 SciPy，但当前 Python 环境未安装 scipy') from exc

    if kind == 'exp':
        if len(x) < 3:
            return None
        x0 = float(np.min(x))
        u = x - x0
        us = xs - x0
        y_min = float(np.min(y))
        c0 = y_min - 0.05 * max(1.0, float(np.max(y) - y_min))
        pos = y - c0
        b0, ln_a0 = np.polyfit(u, np.log(np.maximum(pos, 1e-12)), 1)
        a0 = math.exp(ln_a0)
        fn = lambda t, a, b, c: a * np.exp(np.clip(b * t, -50, 50)) + c
        try:
            popt, _ = curve_fit(fn, u, y, p0=[a0, b0, c0], maxfev=5000)
            a, b, c = [float(v) for v in popt]
        except Exception as exc:
            raise ValueError('指数拟合未收敛，请检查数据分布或切换其他拟合模型') from exc
        yp = a * np.exp(np.clip(b * u, -50, 50)) + c
        ys = a * np.exp(np.clip(b * us, -50, 50)) + c
        r2 = _r2(y, yp)
        x_expr = f'(x - {_fmt(x0)})' if x0 > 0 else (f'(x + {_fmt(abs(x0))})' if x0 < 0 else 'x')
        eq = f'y = {_fmt(a)}·exp({_fmt(b)}·{x_expr}) {"+" if c >= 0 else "-"} {_fmt(abs(c))}\nR^2 = {r2:.4f}'
        return {'x': xs.tolist(), 'y': ys.tolist(), 'r2': r2, 'equation': eq}

    if kind == 'gaussian':
        if len(x) < 4:
            return None
        y0 = float(np.min(y))
        idx = int(np.argmax(y))
        amp0 = max(1e-6, float(y[idx] - y0))
        mu0 = float(x[idx])
        sig0 = max(1e-6, float(np.max(x) - np.min(x)) / 6.0)
        fn = lambda t, a, mu, sig, c: a * np.exp(-0.5 * ((t - mu) / sig) ** 2) + c
        try:
            popt, _ = curve_fit(fn, x, y, p0=[amp0, mu0, sig0, y0], maxfev=5000)
            amp, mu, sig, c = [float(v) for v in popt]
            sig = abs(sig)
        except Exception as exc:
            raise ValueError('高斯拟合未收敛，请检查数据峰形或切换其他拟合模型') from exc
        yp = fn(x, amp, mu, sig, c)
        ys = fn(xs, amp, mu, sig, c)
        r2 = _r2(y, yp)
        eq = f'Gaussian: μ={_fmt(mu)}, σ={_fmt(sig)}\nR^2 = {r2:.4f}'
        return {'x': xs.tolist(), 'y': ys.tolist(), 'r2': r2, 'equation': eq}

    if kind == 'sigmoid':
        if len(x) < 4:
            return None
        y_lo, y_hi = float(np.min(y)), float(np.max(y))
        x_mid = float(np.median(x))
        k0 = 4.0 / max(1e-6, float(np.max(x) - np.min(x)))
        if y[-1] < y[0]:
            k0 = -k0
        fn = lambda t, lo, hi, x0, k: lo + (hi - lo) / (1.0 + np.exp(np.clip(-k * (t - x0), -50, 50)))
        try:
            popt, _ = curve_fit(fn, x, y, p0=[y_lo, y_hi, x_mid, k0], maxfev=5000)
            lo, hi, x0, k = [float(v) for v in popt]
        except Exception as exc:
            raise ValueError('Sigmoid 拟合未收敛，请检查数据形态或切换其他拟合模型') from exc
        yp = fn(x, lo, hi, x0, k)
        ys = fn(xs, lo, hi, x0, k)
        r2 = _r2(y, yp)
        eq = f'Sigmoid: x0={_fmt(x0)}, k={_fmt(k)}\nR^2 = {r2:.4f}'
        return {'x': xs.tolist(), 'y': ys.tolist(), 'r2': r2, 'equation': eq}

    return None
