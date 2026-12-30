import { useRef, useEffect } from 'react';
import { h } from 'dsh-lab-agent/client-sdk';
import { names, shift, drag, point, planes, pick, covered } from './geometry.js';

function Highlight({ hits, mask }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(hits.width, hits.height);
    const tint = [0, 210, 180, 150];
    for (let i = 0; i < hits.width * hits.height; i++) {
      if (covered(mask, i)) pixels.data.set(tint, i * 4);
    }
    ctx.putImageData(pixels, 0, 0);
  }, [hits, mask]);
  return h('canvas', { ref: canvas, width: hits.width, height: hits.height, 'aria-hidden': true });
}

export function PlotCanvas({ doc, draft, setDraft, target, select, busy }) {
  const { preview, spec } = doc;
  const { hits } = preview;
  const cache = useRef(null),
    paper = useRef(null),
    gesture = useRef(null);
  function getMasks() {
    if (cache.current?.hits !== hits) cache.current = { hits, masks: planes(hits) };
    return cache.current.masks;
  }
  const highlight = hits?.masks[target] && getMasks().find(([id]) => id === target)?.[1];
  function down(e, id) {
    if (busy || e.button !== 0 || !e.isPrimary) return;
    const rect = paper.current.getBoundingClientRect();
    const start = point(e, rect);
    if (!id) {
      select(hits ? pick(start, rect, hits, getMasks()) : '');
      return;
    }
    select(id);
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id, start, rect, draft, pointer: e.pointerId };
  }
  function finish(e) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    if (!busy && ['pointercancel', 'lostpointercapture'].includes(e.type)) setDraft(g.draft);
  }
  function move(e) {
    const g = gesture.current;
    if (!g || busy || g.pointer !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const [x, y] = point(e, g.rect),
      dx = x - g.start[0],
      dy = y - g.start[1];
    if (!g.active && Math.hypot(dx * g.rect.width, dy * g.rect.height) < 3) return;
    g.active = true;
    setDraft({ ...g.draft, ...drag(g.id, preview, g.draft, spec, dx, dy) });
  }
  return h(
    'div',
    { className: 'canvas' },
    h(
      'div',
      { className: 'paper', ref: paper },
      h('img', {
        draggable: false,
        onPointerDown: (e) => down(e),
        src: 'data:image/png;base64,' + preview.base64,
        alt: spec.title || '科研绘图预览',
      }),
      highlight && h(Highlight, { hits, mask: highlight }),
      ...Object.keys(hits?.boxes ?? {})
        .filter((id) => id !== 'legend' || draft.legend)
        .map((id) => {
          const [x, y, w, height] = shift(id, preview, draft, spec);
          return h('button', {
            key: id,
            type: 'button',
            disabled: !!busy,
            className: 'object' + (target === id ? ' picked' : ''),
            title: '选择或拖动' + names.get(id),
            'aria-pressed': target === id,
            onClick: () => select(id),
            onPointerDown: (e) => down(e, id),
            onPointerMove: move,
            onPointerUp: finish,
            onLostPointerCapture: finish,
            onPointerCancel: finish,
            style: {
              left: x * 100 + '%',
              top: y * 100 + '%',
              width: w * 100 + '%',
              height: height * 100 + '%',
            },
          });
        }),
    ),
  );
}
