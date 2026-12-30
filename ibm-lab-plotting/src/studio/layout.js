export function grid(panels, cols = 2, width = 180, height = 140) {
  const rows = Math.ceil(panels.length / cols);
  const gap = 3,
    stepX = (width - gap) / cols,
    stepY = (height - gap) / rows;
  return {
    kind: 'sheet',
    width,
    height,
    panels: panels.map(({ id, revision, label }, i) => ({
      id,
      revision,
      label: label ?? String.fromCharCode(97 + i),
      x: gap + (i % cols) * stepX,
      y: gap + Math.floor(i / cols) * stepY,
      w: stepX - gap,
      h: stepY - gap,
    })),
  };
}
const clamp = (n, min, max) => Math.min(Math.max(Math.round(n * 10) / 10, min), max);
export function adjust(layout, index, patch) {
  const p = { ...layout.panels[index], ...patch };
  if ('w' in patch) p.w = clamp(p.w, 34, layout.width);
  if ('h' in patch) p.h = clamp(p.h, 32, layout.height);
  if ('x' in patch || 'w' in patch) p.x = clamp(p.x, 0, layout.width - p.w);
  if ('y' in patch || 'h' in patch) p.y = clamp(p.y, 0, layout.height - p.h);
  return { ...layout, panels: layout.panels.map((old, i) => (i === index ? p : old)) };
}
export function resize(layout, width, height) {
  const panels = layout.panels.map((p) => ({
    ...p,
    x: (p.x * width) / layout.width,
    y: (p.y * height) / layout.height,
    w: (p.w * width) / layout.width,
    h: (p.h * height) / layout.height,
  }));
  return panels.reduce((s, p, i) => adjust(s, i, p), { ...layout, width, height, panels });
}
