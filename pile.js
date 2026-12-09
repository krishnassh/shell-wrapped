// A heap of soft blocks: they fall, squash, stack and can be thrown. Boxes do not
// rotate, which keeps every word readable and the physics small.
(function () {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Several small steps per frame, so nothing can skip past a neighbour.
  const SUBSTEPS = 4, GRAVITY = 0.55 / SUBSTEPS ** 2, FASTEST = 22 / SUBSTEPS;
  const GIVE = 0.3; // how much of an overlap is undone per pass: lower is squishier
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let box, bodies = [], items = [], held = null, W = 0, H = 0, frame = 0;

  // Overlaps are eased apart without adding speed, so nothing pops or jumps.
  // Speed is only ever removed: two blocks that meet stop approaching.
  function collide(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy);
    if (ox <= 0 || oy <= 0) return;
    const axis = ox < oy ? "x" : "y", v = axis === "x" ? "vx" : "vy";
    const depth = axis === "x" ? ox : oy;
    const side = (axis === "x" ? dx : dy) < 0 ? -1 : 1;
    // How much of the work a does. In a stack the lower block barely yields,
    // otherwise the weight above slowly sinks everything into itself.
    const share = a === held ? 0.15 : b === held ? 0.85 : axis === "x" ? 0.5 : a.y > b.y ? 0.08 : 0.92;
    const push = Math.max(0, depth - 0.4) * GIVE * side;
    a[axis] -= push * share;
    b[axis] += push * (1 - share);
    const closing = (a[v] - b[v]) * side;
    if (closing > 0) {
      a[v] -= closing * side * share;
      b[v] += closing * side * (1 - share);
      if (closing > 0.6) { a.wobble[axis] += closing * 0.012; b.wobble[axis] += closing * 0.012; }
    }
    // a couple of pixels is just resting contact, not a squeeze
    const squeeze = Math.max(0, depth - 2) / (axis === "x" ? Math.min(a.w, b.w) : Math.min(a.h, b.h));
    a.press[axis] = Math.max(a.press[axis], squeeze);
    b.press[axis] = Math.max(b.press[axis], squeeze);
    if (axis === "y") {
      const drag = (a.vx - b.vx) * 0.04; // friction
      a.vx -= drag;
      b.vx += drag;
      // barely resting on a corner: slide off instead of hanging there
      if (ox < Math.min(a.w, b.w) * 0.35) {
        const away = dx < 0 ? -0.03 : 0.03;
        a.x -= away;
        b.x += away;
      }
    }
  }

  function walls(b) {
    const left = b.w / 2, right = W - b.w / 2, floor = H - b.h / 2;
    if (b.x < left || b.x > right) {
      b.x = clamp(b.x, left, right);
      b.wobble.x += Math.abs(b.vx) * 0.01;
      b.vx = 0;
    }
    if (b.y > floor) {
      b.y = floor;
      if (b.vy > 0.6) b.wobble.y += b.vy * 0.025;
      b.vy = 0;
      b.vx *= 0.96;
    }
  }

  function step() {
    for (const b of bodies) b.press.x = b.press.y = 0;
    for (let sub = 0; sub < SUBSTEPS; sub++) {
      for (const b of bodies) {
        if (b === held) {
          // chase the pointer at a limited speed rather than teleporting to it
          b.vx = clamp((b.tx - b.x) * 0.3, -FASTEST, FASTEST);
          b.vy = clamp((b.ty - b.y) * 0.3, -FASTEST, FASTEST);
        } else {
          b.vx = clamp(b.vx * 0.998, -FASTEST, FASTEST);
          b.vy = clamp(b.vy + GRAVITY, -FASTEST, FASTEST);
        }
        b.x += b.vx;
        b.y += b.vy;
      }
      const live = [...bodies].sort((a, b) => b.y - a.y);
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < live.length; i++) {
          walls(live[i]);
          for (let j = i + 1; j < live.length; j++) collide(live[i], live[j]);
        }
      }
      for (const b of live) walls(b);
    }
    for (const b of bodies) {
      // a spring per axis: pressed blocks flatten, knocked ones wobble
      for (const axis of ["x", "y"]) {
        const target = Math.min(0.2, b.press[axis] * 1.1);
        b.wobble[axis] = (b.wobble[axis] + (target - b.squash[axis]) * 0.16) * 0.76;
        b.squash[axis] = clamp(b.squash[axis] + b.wobble[axis], -0.18, 0.28);
      }
    }
  }

  const draw = () => {
    for (const b of bodies) {
      const { x, y } = b.squash;
      b.node.style.transform = `translate(${b.x - b.w / 2}px, ${b.y - b.h / 2}px) scale(${1 - x + y * 0.6}, ${1 - y + x * 0.6})`;
    }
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
    bodies = items.map((it) => {
      const node = document.createElement("span");
      node.textContent = it.text;
      node.style.cssText = `background:${it.colour};color:${it.ink};font-size:${clamp(unit * it.weight, 11, W / (it.text.length * 0.66 + 1.4))}px`;
      box.append(node);
      return {
        node, w: node.offsetWidth, h: node.offsetHeight, vx: 0, vy: 0, press: { x: 0, y: 0 }, squash: { x: 0, y: 0 }, wobble: { x: 0, y: 0 },
      };
    });
    // Queue them above the view, biggest first, each clear of the one before and
    // spread across the width, so the heap builds from the bottom up.
    let ceiling = 0;
    bodies.forEach((b, i) => {
      b.x = b.w / 2 + ((0.1 + i * 0.618) % 1) * Math.max(0, W - b.w);
      b.y = ceiling - b.h / 2;
      ceiling -= b.h + 6;
      b.node.onpointerdown = (e) => {
        e.preventDefault();
        held = b;
        b.tx = b.x;
        b.ty = b.y;
        b.node.setPointerCapture(e.pointerId);
      };
      b.node.onpointermove = (e) => {
        if (held !== b) return;
        const r = box.getBoundingClientRect();
        b.tx = clamp(e.clientX - r.left, b.w / 2, W - b.w / 2);
        b.ty = Math.min(e.clientY - r.top, H - b.h / 2);
        if (reduced) { b.x = b.tx; b.y = b.ty; draw(); }
      };
      b.node.onpointerup = b.node.onpointercancel = () => (held = null);
    });
    if (reduced) {
      // no falling: drop them in a row at a time and show where they settle
      bodies.forEach((b, i) => (b.y = H - b.h - i * 14));
      for (let i = 0; i < 400; i++) step();
      for (const b of bodies) b.squash.x = b.squash.y = 0;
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
