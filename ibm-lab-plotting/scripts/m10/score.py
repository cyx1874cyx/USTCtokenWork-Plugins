"""Blind scorer: no writes to graphs and no calls into the calibration routines."""

from collections import defaultdict

import fitz
import numpy as np
from scipy.ndimage import binary_erosion
from scipy.optimize import linear_sum_assignment
from scipy.spatial import cKDTree

MM = 25.4 / 72


def raster(doc, dpi):
    pix = doc[0].get_pixmap(dpi=dpi, alpha=False)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3)


def crop(image, box, scale):
    x, y, w, h = box
    return image[round(scale * y) : round(scale * (y + h)), round(scale * x) : round(scale * (x + w))]


def glyphs(doc, box):
    x, y, w, h = box
    result = defaultdict(list)
    for span in doc[0].get_texttrace():
        for code, _, point, _ in span["chars"]:
            px, py = np.array(point) * MM
            if x <= px < x + w and y <= py < y + h and not chr(code).isspace():
                result[code].append([px, py])
    return result


def glyph_error(docs, box):
    a, b = [glyphs(doc, box) for doc in docs]
    errors = []
    if not a or a.keys() != b.keys():
        return None
    for code, points in a.items():
        if code == 65533 or not chr(code).isprintable() or len(points) != len(b[code]):
            return None
        dist = np.linalg.norm(np.array(points)[:, None] - np.array(b[code]), axis=2)
        errors.extend(dist[linear_sum_assignment(dist)])
    return max(errors)


def edges(image, color):
    mask = np.all(np.abs(image.astype(np.int16) - color) <= 12, axis=2)
    return np.argwhere(mask & ~binary_erosion(mask))


def contours(images, box, layer):
    x, y, _, _ = box
    left, top, w, h = layer["rect"]
    window = (left - x, top - y, w, h)
    errors = []
    keys = True
    for hexcode in {p["color"] for p in layer["plots"]}:
        rgb = np.array(list(bytes.fromhex(hexcode[1:])), dtype=np.int16)
        a, b = (edges(crop(im, window, 20), rgb) for im in images)
        if min(len(a), len(b)) == 0:
            return None, None, False
        errors.extend([cKDTree(a).query(b)[0], cKDTree(b).query(a)[0]])
        for label in layer["labels"]:
            if "key" not in label or layer["plots"][label["key"] - 1]["color"] != hexcode:
                continue
            u, v = label["handle"]
            for image in images:
                patch = crop(image, (u - x - 2, v - y - 0.85, 4, 1.7), 20)
                keys &= bool(np.any(np.all(abs(patch.astype(np.int16) - rgb) <= 12, axis=2)))
    d = np.concatenate(errors) / 20
    return np.mean(d**2) ** 0.5, d.max(), keys


def mismatch(views):
    result = []
    for frame in views:
        a, b = frame
        # Compare total absolute RGB error per unit of reference foreground ink.
        result.append(float(np.abs(a.astype(np.int16) - b).sum() / max(1, (255 - a).sum())))
    return result


def assess(reference, output, outline, spec, layers):
    docs = [fitz.open(stream=data, filetype="pdf") for data in (reference, output, outline) if data]
    bitmaps = [raster(d, 508) for d in docs[:2]]
    screens = [[raster(d, dpi) for d in docs] for dpi in (96, 144, 216)]
    rows = []
    for panel, layer in zip(spec["panels"], layers, strict=True):
        box = [panel[k] for k in ("x", "y", "w", "h")]
        text = glyph_error(docs[:2], box)
        rms, worst, keys = contours([crop(im, box, 20) for im in bitmaps], box, layer)
        frames = [
            [crop(im, box, dpi / 25.4) for im in views]
            for dpi, views in zip((96, 144, 216), screens, strict=True)
        ]
        ordinary = mismatch([(f[0], f[1]) for f in frames])
        portable = mismatch([(f[0], f[2]) for f in frames]) if len(docs) == 3 else []
        ok = bool(
            rms is not None
            and rms <= 0.05
            and worst <= 0.10
            and keys
            and text is not None
            and text <= 0.15
        )
        rows.append(
            {
                "rmse": rms,
                "maximum": worst,
                "text": text,
                "keys": keys,
                "visual": ok,
                "ordinary": ordinary,
                "portable": portable,
                "display": bool(portable and max(ordinary + portable) <= 0.35),
            }
        )
    for doc in docs:
        doc.close()
    return rows
