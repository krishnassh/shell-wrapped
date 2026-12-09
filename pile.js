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

  const draw = () => {
    for (const b of bodies) b.node.style.transform = `translate(${b.x - b.w / 2}px, ${b.y - b.h / 2}px)`;
  };

  function loop() {
    if (box.offsetParent !== null) { step(); draw(); } // idle while hidden
    frame = requestAnimationFrame(loop);
  }

  function build() {
    cancelAnimationFrame(frame);
    box.replaceChildren();
    W = box.clientWidth;
    H = box.clientHeight;
    bodies = [];
    if (!W || !H) return;
    // pick a type size so the heap fills a bit under half of the space
    const area = items.reduce((sum, it) => sum + (it.text.length * 0.66 + 1.1) * 1.7 * it.weight ** 2, 0);
    const unit = Math.sqrt((W * H * (W < 500 ? 0.33 : 0.4)) / area);
    bodies = items.map((it, i) => {
      const node = document.createElement("span");
      node.textContent = it.text;
      node.style.cssText = `background:${it.colour};color:${it.ink};font-size:${clamp(unit * it.weight, 11, W / (it.text.length * 0.66 + 1.4))}px`;
      box.append(node);
      return { node, w: node.offsetWidth, h: node.offsetHeight, wait: reduced ? 0 : i * 4 };
    });
    for (const b of bodies) {
      b.x = b.px = b.w / 2 + Math.random() * Math.max(0, W - b.w);
      b.y = b.py = -b.h;
      b.node.onpointerdown = (e) => {
        e.preventDefault();
        held = b;
        b.wait = 0;
        b.node.setPointerCapture(e.pointerId);
      };
      b.node.onpointermove = (e) => {
        if (held !== b) return;
        const r = box.getBoundingClientRect();
        b.px = b.x;
        b.py = b.y;
        b.x = clamp(e.clientX - r.left, b.w / 2, W - b.w / 2);
        b.y = Math.min(e.clientY - r.top, H - b.h / 2);
        if (reduced) draw();
      };
      b.node.onpointerup = b.node.onpointercancel = () => (held = null);
    }
    if (reduced) {
      // no falling: drop them in a row at a time and show where they settle
      bodies.forEach((b, i) => (b.y = b.py = H - b.h - i * 14));
      for (let i = 0; i < 400; i++) step();
      draw();
    } else {
      draw();
      frame = requestAnimationFrame(loop);
    }
  }

  // list: [{ text, weight (1 = smallest), colour, ink }]
  function show(container, list) {
    box = container;
    items = list;
    build();
  }

  let again = null;
  addEventListener("resize", () => {
    clearTimeout(again);
    again = setTimeout(() => box && box.offsetParent !== null && (box.clientWidth !== W || Math.abs(box.clientHeight - H) > 80) && build(), 250);
  });

  window.Pile = { show };
})();
