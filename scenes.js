// One function per slide. History is untrusted text: only textContent is used.
(function () {
  "use strict";
  const fmt = (n) => n.toLocaleString("en-US");
  const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;
  let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prefersReduced = reduced;
  // While a slide is being photographed, nothing may be mid-animation.
  const setStill = (still) => (reduced = still || prefersReduced);

  const INK = "#181613", PAPER = "#efe9dc", RED = "#ff4b1f", BLUE = "#2434c9", SUN = "#ffc21a", GREEN = "#17694a", PINK = "#ff9dbb";
  // Same order as Wrapped.GENRES.
  const COLORS = [RED, BLUE, SUN, "#8a5cd1", GREEN, "#b5651d", PINK, "#0f9bb5", "#7a8b2a", "#d6336c", "#ff8a3d", "#8d8578", "#cfc6b2"];
  const THEMES = {
    paper: [PAPER, INK, RED], red: [RED, INK, PAPER], blue: [BLUE, PAPER, RED],
    sun: [SUN, INK, RED], ink: [INK, PAPER, RED], green: [GREEN, PAPER, INK], pink: [PINK, INK, PAPER],
  };

  function el(tag, cls, ...kids) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...kids);
    return node;
  }
  function svg(tag, attrs = {}, ...kids) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  }
  const h2 = (t) => el("h2", "", t);
  const note = (t) => el("p", "note", t);
  // Huge type that is sized to its container once it is on screen.
  function giant(text, max = 15) {
    const node = el("div", "giant", text);
    node.dataset.max = max;
    return node;
  }

  function countUp(node, to) {
    if (reduced) return void (node.textContent = fmt(to));
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 1400);
      node.textContent = fmt(Math.round(to * (1 - (1 - p) ** 4)));
      if (p < 1 && node.isConnected) requestAnimationFrame(step);
    };
    node.textContent = fmt(to); // so it is measured at its final width
    requestAnimationFrame(step);
  }

  window.Scenes = { build, el, confessions, emblem, setStill, COLORS };
})();
