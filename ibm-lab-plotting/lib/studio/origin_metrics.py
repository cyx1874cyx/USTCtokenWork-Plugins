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
            and r.width >= 0
        ]


def key_shifts(reference, trial, layers):
    segments = legend_segments(reference), legend_segments(trial)
    for i, layer in enumerate(layers, 1):
        for n, b in enumerate(layer["labels"]):
            if "key" not in b:
                continue
            plot = layer["plots"][b["key"] - 1]
            if plot["style"] in ("none", "None"):
                continue
            color = np.array(list(bytes.fromhex(plot["color"][1:]))) / 255
            anchors = []
            for paths in segments:
                # Origin splits a dashed key into strokes, Matplotlib stores a single
                # dashed path. Align the first ink edge, not the last truncated dash.
                found = []
                for center, width, rgb in paths:
                    if np.max(abs(rgb - color)) >= 0.015:
                        continue
                    if plot["style"] == "-":
                        if abs(width - 2 * b["pt"]) >= 1.2:
                            continue
                        anchor = center
                    else:
                        anchor = center + np.array([(b["pt"] - width / 2) * 25.4 / 72, 0])
                    if np.linalg.norm(anchor - b["handle"]) < 0.9:
                        found.append(anchor)
                if found and np.ptp([p[1] for p in found]) < 0.03:
                    anchors.append(min(found, key=lambda p: p[0]))
            if len(anchors) == 2 and np.linalg.norm(anchors[0] - anchors[1]) < 0.8:
                dx, dy = np.rint((anchors[0] - anchors[1]) * 600 / 25.4).astype(int)
                if dx or dy:
                    yield i, n, int(dx), int(dy)


def runs(pdf):
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for span in doc[0].get_texttrace():
            chars = span["chars"]
            text = "".join(chr(c) for c, *_ in chars)
            if not text.strip() or not text.isprintable() or "�" in text:
                continue
            yield text, np.array([c[2] for c in chars]) * 25.4 / 72


def unmapped_runs(pdf):
    # Type 3 CJK fonts sometimes expose positions without Unicode. These
    # anchors are only for translating the existing native text object.
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for span in doc[0].get_texttrace():
            chars = span["chars"]
            if len(chars) >= 2 and all(c[0] == 65533 for c in chars):
                yield span["font"], span["size"], np.array([c[2] for c in chars]) * 25.4 / 72


def cjk_anchor(label, target, spans):
    if label["rotation"] or not all("\u4e00" <= c <= "\u9fff" for c in label["text"]):
        return None
    family = label["font"].replace(" ", "").casefold()
    candidates = [
        pts for font, size, pts in spans
        if font.replace(" ", "").casefold() == family
        and abs(size-label["pt"]) < 0.05 and pts.shape == target.shape
        and np.linalg.norm(pts.mean(0)-target.mean(0)) < 0.7
        and np.ptp(pts-target, axis=0).max() < 0.06
    ]
    return candidates[0] if len(candidates) == 1 else None


def text_shifts(reference, trial, layers):
    # Only pair unambiguous readable runs. Never translate an object to
    # compensate for a stretched or substituted font.
    targets = list(runs(reference))
    observed = list(runs(trial))
    unmapped = list(unmapped_runs(trial))
    for i, layer in enumerate(layers, 1):
        for n, label in enumerate(layer["labels"]):

            def match(items, label=label):
                candidates = [
                    pts
                    for s, pts in items
                    if s == label["text"]
                    and np.linalg.norm(pts.mean(0) - label["pos"]) < max(3, label["pt"] * 0.32)
                ]
                return candidates[0] if len(candidates) == 1 else None

            a, b = match(targets), match(observed)
            if a is not None and b is None and unmapped:
                b = cjk_anchor(label, a, unmapped)
            if a is None or b is None:
                continue
            delta = a - b
            residual = np.ptp(delta, axis=0).max()
            # A single kerning jump can exceed .28 mm. Keep the label editable
            # as one object and minimize its worst baseline error.
            if residual > 0.8 or (
                residual > 0.28
                and (len(delta) < 4 or np.median(np.linalg.norm(np.diff(delta, axis=0), axis=1)) > 0.08)
            ):
                continue
            shift = (delta.min(0) + delta.max(0)) / 2
            if np.linalg.norm(shift) > 1.5:
                continue
            dx, dy = np.rint(shift * 600 / 25.4).astype(int)
            if dx or dy:
                yield i, n, int(dx), int(dy)


def tick_shifts(reference, trial, layers):
    targets = list(runs(reference))
    candidates = list(runs(trial))
    for i, layer in enumerate(layers, 1):
        x, y, w, h = layer["rect"]
        for axis in "xy":
            deltas = []
            for text, points in targets:
                if not text.lstrip("-").replace(".", "", 1).isdigit():
                    continue
                cx, cy = points.mean(axis=0)
                within = (
                    (x - 1 < cx < x + w + 1 and y + h < cy < y + h + 9)
                    if axis == "x"
                    else (x - 15 < cx < x and y - 1 < cy < y + h + 3)
                )
                if not within:
                    continue
                nearby = [
                    points - other
                    for s, other in candidates
                    if s == text and np.linalg.norm(points.mean(axis=0) - other.mean(axis=0)) < 1.6
                ]
                if len(nearby) == 1 and np.ptp(nearby[0], axis=0).max() < 0.18:
                    deltas.append(nearby[0].mean(axis=0))
            if len(deltas) < 2:
                continue
            # Only adjust perpendicular placement. Along-axis changes could
            # misrepresent data coordinates.
            distance = np.median(deltas, axis=0)[1 if axis == "x" else 0]
            step = round(distance * 7200 / 25.4 / layer[axis]["pt"])
            # On native axes very small offsets can jump by five percent
            # of an em. Leave an already aligned tick row in place.
            if 2 < abs(step) <= 52:
                yield i, axis, 37 - step if axis == "x" else 35 + step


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
