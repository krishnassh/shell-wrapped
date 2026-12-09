// A heap of commands that falls, stacks and can be thrown. Boxes do not rotate,
// which keeps every word readable and the physics small.
(function () {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const GRAVITY = 0.55, FASTEST = 28;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let box, bodies = [], items = [], held = null, W = 0, H = 0, frame = 0;

  function step() {
    for (const b of bodies) {
      if (b === held) continue;
      if (b.wait > 0) { b.wait--; continue; }
      const vx = clamp((b.x - b.px) * 0.99, -FASTEST, FASTEST);
      const vy = clamp((b.y - b.py) * 0.99, -FASTEST, FASTEST);
      b.px = b.x;
      b.py = b.y;
      b.x += vx;
      b.y += vy + GRAVITY;
    }
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.wait > 0) continue;
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          if (b.wait > 0) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          // separate along the shallower axis; a held box does not give way
          const share = a === held ? 0 : b === held ? 1 : 0.5;
          const axis = ox < oy ? "x" : "y";
          const push = (axis === "x" ? ox : oy) * ((axis === "x" ? dx : dy) < 0 ? -1 : 1);
          a[axis] -= push * share;
          b[axis] += push * (1 - share);
          if (axis === "y") {
            a.px += (a.x - a.px) * 0.08;
            b.px += (b.x - b.px) * 0.08;
            // barely resting on a corner: slide off instead of hanging there
            if (ox < Math.min(a.w, b.w) * 0.35) {
              const nudge = dx < 0 ? -0.12 : 0.12;
              a.x -= nudge * share;
              b.x += nudge * (1 - share);
            }
          }
        }
        if (a === held) continue;
        a.x = clamp(a.x, a.w / 2, W - a.w / 2);
        if (a.y > H - a.h / 2) {
          a.y = H - a.h / 2;
          a.px += (a.x - a.px) * 0.15;
        }
      }
    }
  }

  window.Pile = { show };
})();
