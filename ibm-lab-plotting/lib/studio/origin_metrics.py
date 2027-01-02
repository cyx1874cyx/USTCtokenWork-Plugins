"""Diagnostics, not an A-grade certification. Physical origin is the page top left."""

import itertools
import re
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


def display_pdf(pdf, reference, remaining, visual):
    """Recover Origin's 7200 dpi page and explicit glyph advances in a copy only."""
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        if len(doc) != 1 or len(doc[0].get_contents()) != 1:
            return None
        page = doc[0]
        stream = page.read_contents()
        # Origin starts with a device matrix and a clipped, inverted plotting space.
        match = re.search(
            rb"(?m)^([\d.]+) 0 0 +([\d.]+) 0 0 cm\n0 0 ([\d.]+) ([\d.]+) re W\* n\n",
            stream[:512],
        )
        if not match:
            return None
        inner = re.search(rb"(?m)^([\d.]+) 0 0 -([\d.]+) 0 ([\d.]+) cm$", stream[:16384])
        if not inner:
            return None
        x, y, w, h = map(float, match.groups())
        u, v, top = map(float, inner.groups())
        if min(x, y, u, v) <= 0 or max(abs(top-h), abs(w*x-page.rect.width),
                                        abs(h*y-page.rect.height)) > 1:
            return None
        # 7200 device dots per inch, 72 PDF points per inch.
        sx, sy = 0.01 / (x*u), 0.01 / (y*v)
        advance = v/u
        if not (0.25 <= sx <= 4 and abs(sx-sy) < 0.002 and 0.1 <= advance <= 10):
            return None
        zoom = round((sx+sy)/2, 3) if abs(sx-1) > 0.02 else 1
        if zoom != 1:
            visual["pageScaleCorrection"] = zoom
        if abs(advance-1) > 0.02:
            # Only Origin's single-character Tj runs with explicit horizontal deltas.
            stream = re.sub(
                rb"(?m)^(-?\d+) 0 Td (?=\()",
                lambda m: f"{int(m[1])*advance:.4f} 0 Td ".encode("ascii"),
                stream,
            )
        elif zoom == 1:
            return None
        if zoom != 1:
            prefix = f"q\n{zoom} 0 0 {zoom} 0 {(1-zoom)*top*y:.6f} cm\n"
            stream = prefix.encode("ascii") + stream + b"\nQ"
        doc.update_stream(page.get_contents()[0], stream)
        candidate = doc.tobytes()
    if len(candidate) > remaining:
        return None
    ratio = spacing_ratio(reference, candidate)
    if ratio is None or abs(ratio-1) > 0.03:
        return None
    error = page_error(reference, candidate)
    if error >= (visual["pageError"] if "pageError" in visual else page_error(reference, pdf)):
        return None
    visual.update(displayError=error, displaySpacingRatio=ratio)
    return candidate


def readable_display(pdf, reference, remaining, visual):
    """Prefer a searchable display copy when both repairs apply."""
    corrected = display_pdf(pdf, reference, remaining, visual)
    if corrected and visual.get("unreadableGlyphs"):
        try:
            mapped = searchable_pdf(corrected, remaining)
        except (ValueError, RuntimeError, OSError, OverflowError):
            return corrected
        if mapped:
            visual["displayMapped"] = True
            return mapped
    return corrected


# Only the simple m/l/S paths written by Origin's 7200 dpi exporter.
_STROKE = re.compile(
    rb"(?m)^(\d+) w\n([\d.]+ [\d.]+ [\d.]+) SC\n"
    rb"((?:-?[\d.]+ -?[\d.]+ [ml]\n|S\n)+)"
)


def dash_stream(raw, solid, layers):
    # A colour may be shared by several curves. Never guess between patterns.
    styles = {}
    for layer in layers:
        for plot in layer["plots"]:
            if "dashPt" not in plot:
                continue
            pattern = tuple(plot["dashPt"])
            if len(pattern) not in (2, 4) or not all(0 < n <= 1000 for n in pattern):
                return None
            color = bytes.fromhex(plot["color"][1:])
            key = round(plot["width"]*100), tuple(round(c/255, 2) for c in color)
            styles.setdefault(key, set()).add(pattern)
    # Require identical page commands outside the paired strokes, including
    # transforms, clipping, colour, line width, text, symbols and draw order.
    if not styles:
        return None
    parts, pos, src_pos, changes = [], 0, 0, 0
    before = _STROKE.finditer(raw)
    after = _STROKE.finditer(solid)
    for old, new in zip(before, after, strict=True):
        if raw[pos:old.start()] != solid[src_pos:new.start()]:
            return None
        src_pos = new.end()
        if (old[1], old[2]) != (new[1], new[2]):
            return None
        parts.append(raw[pos:old.start()])
        pos = old.end()
        if old[3] == new[3]:
            parts.append(old[0])
            continue
        key = int(old[1]), tuple(map(float, old[2].split()))
        choices = styles.get(key, set())
        if (len(choices) != 1 or old[3].split(b"\n", 1)[0] != new[3].split(b"\n", 1)[0]
                or not new[3].endswith(b" l\nS\n") or new[3].count(b" m\n") != 1
                or new[3].count(b"S\n") != 1 or old[3].count(b"S\n") < 2):
            return None
        values = " ".join(f"{v*100:.6f}" for v in next(iter(choices)))
        parts.extend([raw[old.start():old.start(3)], f"q\n[{values}] 0 d\n".encode("ascii"),
                      new[3], b"Q\n"])
        changes += 1
    if raw[pos:] != solid[src_pos:]:
        return None
    parts.append(raw[pos:])
    return (b"".join(parts), changes) if changes else None


def dash_display(pdf, solid, layers, reference, remaining, visual):
    """Re-stroke only native paths from a second, disposable Origin export."""
    with fitz.open(stream=pdf, filetype="pdf") as doc, fitz.open(stream=solid, filetype="pdf") as src:
        if any(len(d) != 1 or len(d[0].get_contents()) != 1 for d in (doc, src)):
            return None
        result = dash_stream(doc[0].read_contents(), src[0].read_contents(), layers)
        if not result:
            return None
        stream, changes = result
        doc.update_stream(doc[0].get_contents()[0], stream)
        dashed = doc.tobytes()
    info = {"unreadableGlyphs": visual["unreadableGlyphs"]}
    candidate = readable_display(dashed, reference, remaining, info) or dashed
    if len(candidate) > remaining:
        return None
    error = page_error(reference, candidate)
    if error >= visual.get("displayError", visual["pageError"]):
        return None
    if visual.get("displayMapped") and not info.get("displayMapped"):
        return None
    if "displaySpacingRatio" in visual and "displaySpacingRatio" not in info:
        return None
    visual.update(info, displayError=error, dashPaths=changes)
    return candidate


def error_stems(stream, layers):
    # Only the paired Y errors emitted for our line+marker or scatter plots.
    # Keep both original caps; replace the split stems by a single butt-ended
    # segment joining their centres. No data positions come from the reference.
    colors = {
        tuple(round(v / 255, 2) for v in bytes.fromhex(p["color"][1:]))
        for layer in layers for p in layer["plots"]
        if p["kind"] in ("linePoints", "scatter") and p.get("error") is not None
    }
    if not colors:
        return stream, 0
    changed = 0

    def repair(match):
        nonlocal changed
        if match[1] != b"100" or tuple(map(float, match[2].split())) not in colors:
            return match[0]
        lines = match[3].splitlines()
        if len(lines) % 12:
            return match[0]
        paths = []
        for k in range(0, len(lines), 12):
            group = lines[k:k+12]
            if any(not a.endswith(b" m") or not b.endswith(b" l") or c != b"S"
                   for a, b, c in zip(group[::3], group[1::3], group[2::3], strict=True)):
                return match[0]
            points = [line.split()[:2] for line in group if line != b"S"]
            xy = [tuple(map(float, p)) for p in points]
            for j in (0, 4):
                (x, y), (end, _), (left, top), (right, bottom) = xy[j:j+4]
                if (x != end or x != xy[0][0] or top != y or bottom != y
                        or abs(right-left-500) > 1 or abs(right+left-2*x) > 2):
                    return match[0]
            if xy[4][1] < xy[0][1]:
                return match[0]
            paths.extend([b"q", b"0 J", group[0], b" ".join(points[4]) + b" l", b"S", b"Q",
                          *group[3:6], *group[9:12]])
        changed += len(lines)//12
        return match[0][:match.start(3)-match.start()] + b"\n".join(paths) + b"\n"

    result = _STROKE.sub(repair, stream)
    return result, changed


def geometry_display(pdf, reference, layers, remaining, visual):
    """Undo subpixel rounding in Origin's 7200 dpi device-to-page transform."""
    if visual.get("pageScaleCorrection") or len(pdf) > remaining:
        return None
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        if len(doc) != 1 or len(doc[0].get_contents()) != 1:
            return None
        page = doc[0]
        data = page.read_contents()
        outer = re.search(rb"(?m)^([\d.]+) 0 0 +([\d.]+) 0 0 cm\n0 0 [\d.]+ [\d.]+ re W\* n\n",
                          data[:512])
        inner = re.search(rb"(?m)^([\d.]+) 0 0 -([\d.]+) 0 [\d.]+ cm$", data[:16384])
        if not outer or not inner:
            return None
        x, y = map(float, outer.groups())
        u, v = map(float, inner.groups())
        if min(x, y, u, v) <= 0:
            return None
        sx, sy = 0.01/(x*u), 0.01/(y*v)
        if max(abs(sx-1), abs(sy-1)) > 0.0002:
            return None
        stream, count = error_stems(data, layers)
        if count == 0 and max(abs(sx-1), abs(sy-1)) < 1e-7:
            return None
        prefix = f"q\n{sx:.10f} 0 0 {sy:.10f} 0 0 cm\n".encode("ascii")
        doc.update_stream(page.get_contents()[0], prefix + stream + b"\nQ")
        candidate = doc.tobytes()
    if len(candidate) > remaining:
        return None
    error = page_error(reference, candidate)
    if error >= visual.get("displayError", visual["pageError"]):
        return None
    visual.update(displayError=error, deviceFactors=[sx, sy], errorStems=count)
    return candidate


def dash_vertices(path):
    items = path["items"]
    if len(items) < 2 or any(item[0] != "l" for item in items):
        return None
    if any(a[2] != b[1] for a, b in itertools.pairwise(items)):
        return None
    return np.asarray([items[0][1], *(item[2] for item in items)], dtype=float)


def phase_stream(page, target, expected):
    """Keep the same number of periods along matched native polylines."""
    stream = page.read_contents()
    commands = list(re.finditer(rb"(?m)^q\n\[([\d. ]+)\] 0 d\n", stream))
    if not expected or len(commands) != expected:
        return stream, 0

    def dashed(pdf_page):
        return [p for p in pdf_page.get_drawings() if p["type"] == "s"
                and (p["dashes"] or "").startswith("[") and not p["dashes"].startswith("[]")]

    paths = dashed(page)
    if len(paths) != expected:
        return stream, 0
    refs = [(p, dash_vertices(p)) for p in dashed(target)]
    replacements = []
    for command, path in zip(commands, paths, strict=True):
        points = dash_vertices(path)
        if points is None:
            continue
        values = np.fromstring(command[1].decode("ascii"), sep=" ")
        actual = np.fromstring(path["dashes"].split("]")[0][1:], sep=" ")
        if len(values) != len(actual) or len(values) not in (2, 4):
            return stream, 0
        # PyMuPDF 1.25 reports widths and dash lengths in device units,
        # while newer versions apply the PDF current transformation matrix.
        unit = 100 if np.allclose(values, actual, atol=0.0001) else 1
        actual = actual / unit
        if not np.allclose(values / 100, actual, atol=0.0001):
            return stream, 0
        matches = []
        for ref, coords in refs:
            if coords is None or coords.shape != points.shape or not ref["color"] or not path["color"]:
                continue
            if (abs(ref["width"] - path["width"] / unit) > 0.01
                    or not np.allclose(ref["color"], path["color"], atol=0.006)
                    or np.max(np.abs(coords - points)) > 0.09):
                continue
            pattern = np.fromstring(ref["dashes"].split("]")[0][1:], sep=" ")
            if pattern.shape == actual.shape and np.allclose(pattern, actual, atol=0.0001):
                matches.append(coords)
        if len(matches) != 1:
            continue
        length = np.linalg.norm(np.diff(points, axis=0), axis=1).sum()
        desired = np.linalg.norm(np.diff(matches[0], axis=0), axis=1).sum()
        if desired <= 0 or not (0.9995 <= length / desired <= 1.0005):
            continue
        pattern = " ".join(f"{v * length / desired:.9f}" for v in values)
        replacements.append((*command.span(1), pattern.encode("ascii")))
    for start, end, value in reversed(replacements):
        stream = stream[:start] + value + stream[end:]
    return stream, len(replacements)


def finish_display(pdf, reference, remaining, visual):
    """Align rounded page dimensions from the top left without resizing artwork."""
    if len(pdf) > remaining or visual.get("pageScaleCorrection"):
        return None
    with fitz.open(stream=pdf, filetype="pdf") as doc, fitz.open(stream=reference, filetype="pdf") as ref:
        if len(doc) != 1 or len(ref) != 1:
            return None
        page, target = doc[0], ref[0]
        if (len(page.get_contents()) != 1 or any(p.rotation or p.rect != p.mediabox
                                                or p.cropbox != p.mediabox for p in (page, target))):
            return None
        dx = page.rect.width - target.rect.width
        dy = page.rect.height - target.rect.height
        if not (0 <= dx < 1 and 0 <= dy < 1):
            return None
        stream, count = phase_stream(page, target, visual.get("dashPaths"))
        if not count and dx == dy == 0:
            return None
        if dx or dy:
            page.set_mediabox(target.mediabox)
            stream = f"q\n1 0 0 1 0 {-dy:.8f} cm\n".encode("ascii") + stream + b"\nQ"
        doc.update_stream(page.get_contents()[0], stream)
        output = doc.tobytes()
    if len(output) > remaining:
        return None
    error = page_error(reference, output)
    # Subpixel rounding at the bottom edge can change antialiasing by a
    # fraction of a gray level. Still require a strict gain over the raw file.
    if error > visual.get("displayError", visual["pageError"]) + 0.01 / 255 or error >= visual["pageError"]:
        return None
    visual.update(displayError=error, mediaTrimPt=[dx, dy], phasePaths=count)
    return output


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


def cjk_map(encoding):
    # Origin writes one-byte Type 3 codes as /s<decimal Unicode scalar>.
    # Only accept contiguous CJK-only tables, never infer text from positions.
    match = re.search(r"/Differences\s*\[\s*(\d{1,3})((?:\s*/s\d{5})+)\s*\]", encoding)
    if not match:
        return None
    first = int(match[1])
    codes = [int(n) for n in re.findall(r"/s(\d+)", match[2])]
    if first + len(codes) > 256 or not all(0x4E00 <= c <= 0x9FFF for c in codes):
        return None
    lines = [
        "/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
        "/CMapName /OriginCJK def", "/CMapType 2 def",
        "1 begincodespacerange", "<00> <FF>", "endcodespacerange",
    ]
    for start in range(0, len(codes), 100):
        part = codes[start:start+100]
        lines.append(f"{len(part)} beginbfchar")
        lines.extend(f"<{i:02X}> <{code:04X}>" for i, code in enumerate(part, first+start))
        lines.append("endbfchar")
    lines.extend(["endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"])
    return "\n".join(lines).encode("ascii")


def searchable_pdf(pdf, remaining):
    if len(pdf) > remaining:
        return None
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        changed = False
        for xref, _, kind, *_ in doc[0].get_fonts():
            if kind != "Type3" or doc.xref_get_key(xref, "ToUnicode")[0] != "null":
                continue
            key, value = doc.xref_get_key(xref, "Encoding")
            if key != "xref":
                continue
            mapping = cjk_map(doc.xref_object(int(value.split()[0])))
            if mapping:
                new = doc.get_new_xref()
                doc.update_object(new, "<<>>")
                doc.update_stream(new, mapping)
                doc.xref_set_key(xref, "ToUnicode", f"{new} 0 R")
                changed = True
        if not changed:
            return None
        result = doc.tobytes()
    if len(result) > remaining:
        return None
    old, new = glyphs(pdf), glyphs(result)
    if len(old) != len(new) or not any(a == "�" and b != a for (a,_),(b,_) in zip(old,new)):
        return None
    if any(a != b and (a != "�" or not "\u4e00" <= b <= "\u9fff")
           for (a,_),(b,_) in zip(old,new)):
        return None
    return result if np.array_equal(pixels(pdf,216), pixels(result,216)) else None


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


def filled_keys(pdf):
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for path in doc[0].get_drawings():
            rect, fill = path["rect"], path["fill"]
            if fill and len(fill) == 3 and rect.width > 0 and rect.height > 0:
                yield (np.array([rect.x0+rect.x1, rect.y0+rect.y1])*25.4/144,
                       rect.width, rect.height, np.array(fill))


def shape_shift(shapes, plot, label):
    scatter = plot["kind"] == "scatter"
    width = plot["size"] if scatter else 2 * label["pt"]
    height = width if scatter else width / 2
    rgb = np.array(list(bytes.fromhex(plot["color"][1:]))) / 255
    centers = []
    for paths in shapes:
        hits = [
            point for point, w, h, color in paths
            # Native circles use about 1/15 of their diameter for the outline.
            if abs(w-width) < max(.7,.08*width)
            and abs(h-height) < max(.7,.08*height)
            and np.max(abs(rgb-color)) < .015
            and np.linalg.norm(point-label["handle"]) < 1.3
        ]
        if len(hits) != 1:
            return
        centers.append(hits[0])
    delta = centers[0]-centers[1]
    if np.linalg.norm(delta) < 1.1:
        return np.rint(delta*600/25.4).astype(int)


def key_shifts(reference, trial, layers):
    segments = legend_segments(reference), legend_segments(trial)
    shapes = None
    for i, layer in enumerate(layers, 1):
        for n, b in enumerate(layer["labels"]):
            if "key" not in b:
                continue
            plot = layer["plots"][b["key"] - 1]
            if plot["style"] in ("none", "None"):
                if plot["kind"] in ("bar", "scatter"):
                    if shapes is None:
                        shapes = list(filled_keys(reference)), list(filled_keys(trial))
                    shift = shape_shift(shapes, plot, b)
                    if shift is not None and np.any(shift):
                        yield i, n, int(shift[0]), int(shift[1])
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


def spacing(pdf, minimum=3):
    # Use the distance between baseline origins, independent of embedded font metrics.
    widths = {}
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        for span in doc[0].get_texttrace():
            chars = span["chars"]
            text = "".join(chr(item[0]) for item in chars)
            if len(text) < minimum or not text.isprintable() or "�" in text:
                continue
            width = np.linalg.norm(np.subtract(chars[-1][2], chars[0][2]))
            if width > 0:
                widths.setdefault((text, round(span["size"], 1)), []).append(width)
    return widths


def spacing_ratio(reference, reopened):
    a, b = spacing(reference), spacing(reopened)
    ratios = [np.median(b[key]) / np.median(a[key]) for key in a.keys() & b.keys()]
    if not ratios:
        # Small panels may have only one-letter axis titles and short ticks.
        # Require multiple distinct two-glyph anchors before inferring spacing.
        a, b = spacing(reference, 2), spacing(reopened, 2)
        ratios = [np.median(b[key]) / np.median(a[key]) for key in a.keys() & b.keys()]
        if len(ratios) < 2 or np.ptp(ratios) > 0.03 * np.median(ratios):
            return None
    return round(float(np.median(ratios)), 3)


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
