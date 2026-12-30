"""Offline replay bundle. Only fixed filenames are written to the archive."""
import base64
import csv
import hashlib
import io
import json
import re
import platform
import sys
import zipfile
from importlib.metadata import version
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = ("renderer.py", "calculations.py", "package.py", "panels.py")
SOURCES = {filename: (ROOT/filename).read_bytes() for filename in FILES}
HEADERS = {"rows": ["row","x","y"], "smooth": ["x","mean"],
           "fit": ["x","fit","lower95","upper95"], "residuals": ["row","residual"]}


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, allow_nan=False, indent=2).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def tables(outputs):
    for series, branches in outputs.items():
        if not re.fullmatch(r"(?:p[1-6]-)?s[0-9]+",series):
            raise ValueError("系列标识无效")
        for key, arrays in branches.items():
            buf = io.StringIO()
            writer = csv.writer(buf, lineterminator="\n")
            writer.writerow(HEADERS[key])
            writer.writerows(zip(*arrays))
            yield f"results/{series}-{key}.csv", buf.getvalue().encode()


def analyze(plan,columns,evaluate):
    if plan.get("kind")!="sheet":
        return evaluate(plan,columns)
    reports,outputs={},{}
    for i,(p,table) in enumerate(zip(plan["panels"],columns),1):
        report,values=evaluate(p["plan"],table)
        reports.update({f"p{i}-{k}":v for k,v in report.items()})
        outputs.update({f"p{i}-{k}":v for k,v in values.items()})
    return reports,outputs


def bundle(request, parse, draw, evaluate, fonts):
    plan = request["spec"]
    multi = plan.get("kind")=="sheet"
    inputs = request["sources"] if multi else [request]
    tables_in = request["columns"] if multi else [request["columns"]]
    sources = {}
    for n, (source, table) in enumerate(zip(inputs,tables_in),1):
        parsed = parse(source["text"])
        if parsed["columns"] != table or parsed["header"] != source["header"]:
            raise ValueError("原始 CSV 与图稿数据不一致，无法生成独立工程")
        sources[f"p{n}.csv" if multi else "data.csv"]=source["text"].encode()
    reports, outputs = analyze(plan, request["columns"], evaluate)
    image = draw(plan, request["columns"], "png")
    issues = image["issues"] if multi else draw(plan, request["columns"], "preview")["issues"]
    env = {pkg: version(pkg) for pkg in ("numpy","matplotlib","scipy","Pillow")}
    info = dict(revision=request["revision"], schema=1, python=platform.python_version(),
                platform=platform.system(), fonts=fonts, packages=env, header=[s["header"] for s in inputs] if multi else parsed["header"], count=len(inputs) if multi else 0)
    files = {**SOURCES, **sources, "quality.json":encode(issues), "spec.json": encode(request["document"]),
             "plan.json": encode(plan), "analysis.json": encode(reports),
             "figure.png": base64.b64decode(image["base64"]),
             "requirements.txt": "".join(f"{key}=={v}\n" for key,v in env.items()).encode(),
             "README.txt": ("本包含完整原始 CSV（包括隐藏列、排除行）、排除理由与图稿设置。请确认分享范围。\n"
                 "在匹配 manifest.json 的 Python 环境中安装 requirements.txt 所列依赖。\n"
                 "在本目录运行 python -I -X utf8 renderer.py --replay 。无需插件或网络服务。\n"
                 "以 data.csv 或各面板 pN.csv 和已解析的 plan.json 重算，核对记录，输出 replay.png。spec.json 为编辑快照。\n"
                 "行号从 1 开始，不计表头和空行。标准差按样本计算，平滑按保留行居中等权且不补边。\n"
                 "拟合使用未平滑的保留点，不加权；系数按常数、一次、二次排列。区间为逐点均值 95% 置信区间。\n"
                 "依赖、字体和平台差异可影响数值末位及渲染。哈希用于检查一致性，不证明来源。").encode()}
    files.update(tables(outputs))
    info["sha256"] = {key: sha(value) for key,value in files.items()}
    files["manifest.json"] = encode(info)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
        for key, data in files.items():
            archive.writestr(key, data)
    if buf.tell() > 16*1024**2:
        raise ValueError("工程包超过 16 MiB，请减少分析系列或数据量")
    return dict(base64=base64.b64encode(buf.getvalue()).decode(), analysis=reports)


def replay(parse, draw, evaluate):
    info = json.loads((ROOT/"manifest.json").read_bytes())
    hashes = info["sha256"]
    names=[f"p{i+1}.csv" for i in range(info["count"])] if info["count"] else ["data.csv"]
    for path in (*names,"quality.json","plan.json","spec.json","analysis.json","figure.png",*FILES):
        if sha((ROOT/path).read_bytes()) != hashes[path]:
            raise ValueError(f"File mismatch: {path}")
    data=[parse((ROOT/name).read_bytes().decode())["columns"] for name in names]
    columns=data if info["count"] else data[0]
    plan = json.loads((ROOT/"plan.json").read_bytes())
    reports, outputs = analyze(plan, columns, evaluate)
    match = encode(reports) == (ROOT/"analysis.json").read_bytes()
    for key, data in tables(outputs):
        match = match and sha(data) == hashes[key] and data == (ROOT/key).read_bytes()
    result = base64.b64decode(draw(plan, columns, "png")["base64"])
    (ROOT/"replay.png").write_bytes(result)
    same = sha(result) == hashes["figure.png"]
    print(json.dumps(dict(analysisMatch=match, pngMatch=same, revision=info["revision"])))
    if not match or not same:
        sys.exit(2)
