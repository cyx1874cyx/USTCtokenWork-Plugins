"""Diagnostics, not an A-grade certification. Physical origin is the page top left."""

from collections import Counter

import fitz
import numpy as np
from scipy.spatial import cKDTree


def pixels(pdf, dpi=144):
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        image = doc[0].get_pixmap(dpi=dpi, alpha=False)
        return np.frombuffer(image.samples, np.uint8).reshape(image.height, image.width, 3)


def page_error(reference, output):
    # Compare at the same physical scale. PDF page rounding can add a border.
    a, b = pixels(reference, 216), pixels(output, 216)
    h, w = np.maximum(a.shape[:2], b.shape[:2])
    a, b = (
        np.pad(v, ((0, h - v.shape[0]), (0, w - v.shape[1]), (0, 0)), constant_values=255)
        for v in (a, b)
    )
    return round(float(np.abs(a.astype(np.int16) - b).mean() / 255), 7)


def glyphs(pdf):
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        return [
            (chr(c), np.asarray(point) * 25.4 / 72)
            for span in doc[0].get_texttrace()
            for c, _, point, _ in span["chars"]
            if not chr(c).isspace()
        ]


def ink(image, rect, color):
    # 508 dpi = 20 pixels/mm. Restrict to the axes, including legend handles.
    x, y, w, h = [round(n * 20) for n in rect]
    rgb = np.array(list(bytes.fromhex(color[1:])))
    patch = image[max(0, y) : y + h, max(0, x) : x + w]
    mask = np.ones(patch.shape[:2], bool)
    for i, target in enumerate(rgb):
        mask &= (patch[:, :, i] >= target - 12) & (patch[:, :, i] <= target + 12)
    from scipy.ndimage import binary_erosion

    return np.argwhere(mask & ~binary_erosion(mask))


def legend_segments(pdf):
    # Native PDF exporters can shift keys relative to their text. Restrict
    # matching to horizontal strokes with a unique local candidate.
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        return [
            (np.array([(r.x0 + r.x1) / 2, r.y0]) * 25.4 / 72, r.width, np.array(path["color"]))
            for path in doc[0].get_drawings()
            if path["color"]
            and len(path["color"]) == 3
            and (r := path["rect"]).height < 0.01
            and r.width >= 6
        ]


def key_shifts(reference, trial, layers):
    segments = legend_segments(reference), legend_segments(trial)
    for i, layer in enumerate(layers, 1):
        for n, b in enumerate(layer["labels"]):
            if "key" not in b:
                continue
            plot = layer["plots"][b["key"] - 1]
            if plot["style"] != "-":
                continue
            color = np.array(list(bytes.fromhex(plot["color"][1:]))) / 255
            anchors = []
            for paths in segments:
                found = [
                    center
                    for center, width, rgb in paths
                    if abs(width - 2 * b["pt"]) < 1.2
                    and np.linalg.norm(center - b["handle"]) < 0.9
                    and np.max(abs(rgb - color)) < 0.015
                ]
                if len(found) == 1:
                    anchors.append(found[0])
            if len(anchors) == 2 and np.linalg.norm(anchors[0] - anchors[1]) < 0.8:
                dx, dy = np.rint((anchors[0] - anchors[1]) * 600 / 25.4).astype(int)
                if dx or dy:
                    yield i, n, int(dx), int(dy)


def spacing(pdf):
    # Use the distance between baseline origins, independent of embedded font metrics.
    widths = {}
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for span in doc[0].get_texttrace():
            chars = span["chars"]
            text = "".join(chr(item[0]) for item in chars)
            if len(text) < 3 or not text.isprintable() or "�" in text:
                continue
            width = np.linalg.norm(np.subtract(chars[-1][2], chars[0][2]))
            if width > 0:
                widths.setdefault((text, round(span["size"], 1)), []).append(width)
    return widths


def spacing_ratio(reference, reopened):
    a, b = spacing(reference), spacing(reopened)
    ratios = [np.median(b[key]) / np.median(a[key]) for key in a.keys() & b.keys()]
    return round(float(np.median(ratios)), 3) if ratios else None


def compare(reference, reopened, layers):
    a, b = glyphs(reference), glyphs(reopened)
    texts = Counter(c for c, _ in a)
    other = Counter(c for c, _ in b)
    errors = []
    # Embedded subsets without a Unicode map may expose control codes.
    # Never pair an unmatched letter in one title with a distant tick/label.
    for c in texts.keys() & other.keys():
        if texts[c] != other[c] or not c.isprintable():
            continue
        x, y = ([p for letter, p in group if letter == c] for group in (a, b))
        errors.extend(cKDTree(x).query(y)[0])
        errors.extend(cKDTree(y).query(x)[0])
    images = [pixels(pdf, 508) for pdf in (reference, reopened)]
    distances = []
    missing = 0
    for layer in layers:
        for color in {p["color"] for p in layer["plots"]}:
            x, y = (ink(img, layer["rect"], color) for img in images)
            rgb = bytes.fromhex(color[1:])
            if not len(x) or not len(y) or max(rgb) - min(rgb) < 30:
                missing += 1
                continue
            distances.extend([cKDTree(x).query(y)[0], cKDTree(y).query(x)[0]])
    d = np.concatenate(distances) / 20 if distances else None
    return {
        "spacingRatio": spacing_ratio(reference, reopened),
        "unreadableGlyphs": sum(not c.isprintable() or c == "�" for c, _ in b),
        "contourRmseMm": round(float(np.mean(d * d) ** 0.5), 4) if d is not None else None,
        "contourMaxMm": round(float(d.max()), 4) if d is not None else None,
        "unmeasuredColors": missing,
        "glyphMaxMm": round(float(max(errors)), 4) if errors else None,
        "missingGlyphs": sum((texts - other).values()),
        "extraGlyphs": sum((other - texts).values()),
    }
