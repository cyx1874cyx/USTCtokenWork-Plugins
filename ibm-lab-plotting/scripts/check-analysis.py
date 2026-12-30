"""Independent numerical checks. Run with python -I scripts/check-analysis.py."""
import math
import runpy
from pathlib import Path

engine = runpy.run_path(str(Path(__file__).resolve().parents[1]/"lib/studio/calculations.py"))
evaluate = engine["evaluate"]
model = engine["regression"]
config = dict(version=1, degree=1, window=3)
series = dict(id="s1", y=1, analysis=config)
spec = dict(x=0, series=[series])
data = [[0,1,2,3,4],[1,2,1,4,5]]
report, outputs = evaluate(spec, data)
fit = report["s1"]["fit"]
grid, line, low, high = outputs["s1"]["fit"]
close = lambda a,b: math.isclose(a,b,rel_tol=1e-11,abs_tol=1e-11)
assert close(fit["coefficients"][0], .6)
assert close(fit["coefficients"][1], 1.)
assert close(fit["rmse"], .8)
assert close(fit["r2"], 1-3.2/13.2)
assert close(grid[120],2)
radius = 3.182446305284263 * math.sqrt(3.2/15)
assert close(low[120],2.6-radius) and close(high[120],2.6+radius)
assert close(outputs["s1"]["smooth"][1][0],4/3)
assert close(outputs["s1"]["residuals"][1][2],-1.6)
series["color"] = "#123456"
evaluate(spec, data)
config["window"] = 5
evaluate(spec, data)
assert model.cache_info().hits == 2 and model.cache_info().misses == 1
constant, _ = evaluate(spec,[data[0],[3]*5])
assert constant["s1"]["fit"]["r2"] is None
config["window"] = 0
for x,y in [([1,1,1],[1,2,3]),([1,2],[2,3])]:
    try:
        evaluate(spec,[x,y])
    except ValueError:
        continue
    raise AssertionError("singular or insufficient fit accepted")
print("OK: regression, residuals, RMSE, R2, interval, moving average, cache, invalid input")
