"""Diagnostics, not an A-grade certification. Physical origin is the page top left."""

from collections import Counter

import fitz
import numpy as np
from scipy.spatial import cKDTree


def pixels(pdf, dpi=144):
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        image = doc[0].get_pixmap(dpi=dpi, alpha=False)
        return np.frombuffer(image.samples, np.uint8).reshape(image.height, image.width, 3)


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
        "unreadableGlyphs": sum(not c.isprintable() or c == "�" for c, _ in b),
        "contourRmseMm": round(float(np.mean(d * d) ** 0.5), 4) if d is not None else None,
        "contourMaxMm": round(float(d.max()), 4) if d is not None else None,
        "unmeasuredColors": missing,
        "glyphMaxMm": round(float(max(errors)), 4) if errors else None,
        "missingGlyphs": sum((texts - other).values()),
        "extraGlyphs": sum((other - texts).values()),
    }
