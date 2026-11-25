"""Check the installed distributions and the imports used by document tools."""
from importlib import import_module, metadata, util
from pathlib import Path
import json
import sys


def inventory():
    root = Path(__file__).resolve().parent
    pins = {"markitdown": "0.1.7"}
    for filename in ("requirements.lock", "requirements-markitdown.lock"):
        for line in (root / filename).read_text("utf-8").splitlines():
            if line.strip() and not line.startswith("#"):
                name, version = line.strip().split("==")
                pins[name] = version
    from packaging.requirements import Requirement
    failures = []
    pending = list(pins)
    checked = set()
    while pending:
        name = pending.pop()
        key = name.lower().replace("_", "-").replace(".", "-")
        if key in checked:
            continue
        checked.add(key)
        try:
            dist = metadata.distribution(name)
        except metadata.PackageNotFoundError:
            failures.append(f"{name}: missing")
            continue
        for requirement in dist.requires or ():
            dep = Requirement(requirement)
            if dep.marker and not dep.marker.evaluate({"extra": ""}):
                continue
            if key == "markitdown" and dep.name == "magika":
                continue  # Optional after this plugin's MarkItDown patch.
            pending.append(dep.name)
            try:
                version = metadata.version(dep.name)
                if dep.specifier and version not in dep.specifier:
                    failures.append(f"{name} requires {dep}, found {version}")
            except metadata.PackageNotFoundError:
                pass  # Report once when visiting the dependency.
    for name, expected in pins.items():
        try:
            actual = metadata.version(name)
            if actual != expected:
                failures.append(f"{name}: expected {expected}, found {actual}")
        except metadata.PackageNotFoundError:
            failures.append(f"{name}=={expected}: missing")
    modules = {}
    for name in ("onnxruntime", "rapidocr_onnxruntime", "pymupdf", "pypdf",
                 "markitdown", "pdfplumber", "pdfminer.high_level", "mammoth",
                 "pptx", "pandas", "openpyxl", "xlrd"):
        try:
            module = import_module(name)
            modules[name] = module.__file__
            if name == "markitdown":
                module.MarkItDown()
        except Exception as error:
            failures.append(f"{name}: {error}")
    optional = {name: bool(util.find_spec(name))
                for name in ("rdkit", "mnova_mcp", "originpro", "OriginExt")}
    return {"optional": optional, "python": sys.executable, "pins": len(pins), "distributions": len(checked), "modules": modules, "errors": failures}


if __name__ == "__main__":
    report = inventory()
    print(json.dumps(report))
    if report["errors"]:
        sys.exit("\n".join(report["errors"]))
