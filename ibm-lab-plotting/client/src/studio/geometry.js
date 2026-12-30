export const names = new Map([
  ['title', '标题'],
  ['xlabel', 'X 轴'],
  ['ylabel', 'Y 轴'],
  ['legend', '图例'],
]);
const clamp = (x, lo, hi) => Math.min(Math.max(lo, x), Math.max(lo, hi));
export function point(e, rect) {
  return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
}
export function planes(hits) {
  return Object.entries(hits.masks).map(([id, encoded]) => [id, atob(encoded)]);
}
export function covered(mask, index) {
  return mask.charCodeAt(index >> 3) & (128 >> (index & 7));
}
// Screen tolerance stays in CSS pixels, including browser zoom and high-DPI displays.
export function pick([u, v], rect, hits, masks) {
  const { width: w, height: h } = hits;
  const sx = rect.width / w,
    sy = rect.height / h;
  let best = 36,
    chosen = '';
  const left = Math.max(0, Math.floor(u * w - 6 / sx)),
    right = Math.min(w - 1, Math.ceil(u * w + 6 / sx));
  const top = Math.max(0, Math.floor(v * h - 6 / sy)),
    bottom = Math.min(h - 1, Math.ceil(v * h + 6 / sy));
  for (const [id, mask] of masks) {
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const dist = ((x + 0.5 - u * w) * sx) ** 2 + ((y + 0.5 - v * h) * sy) ** 2;
        if (dist <= best && covered(mask, y * w + x)) {
          best = dist;
          chosen = id;
        }
      }
    }
  }
  return chosen;
}

// Labels use physical points on the rendered figure. Legend uses axes ratios.
export function shift(id, preview, draft, saved) {
  const [x, y, w, h] = preview.hits.boxes[id];
  if (id === 'legend') {
    const [ax, ay, aw, ah] = preview.box;
    const left = draft.lx === saved.lx ? x : clamp(ax + draft.lx * aw - w, ax, ax + aw - w);
    const top = draft.ly === saved.ly ? y : clamp(ay + draft.ly * ah, ay, ay + ah - h);
    return [left, top, w, h];
  }
  return [
    x + ((draft[id + 'X'] ?? 0) - (saved[id + 'X'] ?? 0)) / (preview.hits.points?.[0] ?? 576),
    y + ((draft[id + 'Y'] ?? 0) - (saved[id + 'Y'] ?? 0)) / (preview.hits.points?.[1] ?? 360),
    w,
    h,
  ];
}
export function drag(id, preview, draft, saved, dx, dy) {
  const [x, y, w, h] = shift(id, preview, draft, saved);
  if (id === 'legend') {
    const [ax, ay, aw, ah] = preview.box;
    return {
      lx: clamp((x + dx + w - ax) / aw, Math.min(w / aw, 1), 1),
      ly: clamp((y + dy - ay) / ah, 0, 1 - h / ah),
    };
  }
  const pt = (key, n) => clamp(Math.round(((draft[id + key] ?? 0) + n) * 10) / 10, -576, 576);
  return {
    [id + 'X']: pt('X', (clamp(x + dx, 0.003, 0.997 - w) - x) * (preview.hits.points?.[0] ?? 576)),
    [id + 'Y']: pt('Y', (clamp(y + dy, 0.003, 0.997 - h) - y) * (preview.hits.points?.[1] ?? 360)),
  };
}
