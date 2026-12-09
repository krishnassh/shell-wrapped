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

  // Things your shell noticed. Returns [count, sentence, command?], best first.
  function confessions(s) {
    const h = s.habits;
    const list = [];
    const add = (n, min, text) => n >= min && list.push([n, text]);
    if (h.rerun) add(h.rerun.times, 4, `times in a row you ran ${h.rerun.name} the exact same way. Nothing had changed.`);
    add(h.lazyCommits, 2, "commits whose whole message was something like “fix” or “wip”.");
    add(h.rmrf, 1, h.rmrf === 1 ? "rm with force and recursion. I held my breath." : "rm commands with force and recursion. I held my breath every time.");
    add(h.goodbyes, 3, "goodbyes. You always came back.");
    add(h.wipes, 5, "times you wiped the screen, as if I would forget.");
    add(h.sudoBang, 1, "“sudo !!”. I heard the tone.");
    add(h.backtracks, 5, "times you backed out the way you came in.");
    add(h.help, 3, "times you asked for help. That’s healthy.");
    return list;
  }

  function barList(rows) {
    const max = rows[0][1];
    return el("ol", "bars", ...rows.map(([name, count]) => {
      const meter = el("div", "meter");
      meter.style.width = `${(count / max) * 100}%`;
      return el("li", "", el("span", "name", name), el("small", "", fmt(count)), meter);
    }));
  }

  // ---------- visuals ----------
  function flowChart({ nodes, links }) {
    const R = 170;
    const at = (i, r = R) => {
      const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const max = links[0][2];
    const chart = svg("svg", { viewBox: "-260 -215 520 430", class: "art", role: "img", "aria-label": "Which commands follow which" });
    links.slice().reverse().forEach(([a, b, n], i) => {
      const [x1, y1] = at(a), [x2, y2] = at(b);
      // bow each direction to its own side so A→B and B→A stay distinct
      const cx = (x1 + x2) * 0.16 - (y2 - y1) * 0.12, cy = (y1 + y2) * 0.16 + (x2 - x1) * 0.12;
      const lead = i === links.length - 1;
      const path = svg("path", {
        d: `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, class: "link-path", pathLength: 1,
        stroke: lead ? RED : "currentColor", "stroke-width": 2 + (n / max) * 16, opacity: lead ? 1 : 0.2 + (n / max) * 0.45,
      });
      path.style.animationDelay = `${0.2 + i * 0.07}s`;
      path.append(svg("title", {}, `${nodes[a]} → ${nodes[b]}: ${fmt(n)}`));
      chart.append(path);
    });
    nodes.forEach((name, i) => {
      const [x, y] = at(i), [tx, ty] = at(i, R + 24);
      const anchor = Math.abs(tx) < 20 ? "middle" : tx > 0 ? "start" : "end";
      chart.append(
        svg("circle", { cx: x, cy: y, r: 9, fill: "currentColor" }),
        svg("text", { x: tx, y: ty + 5, "text-anchor": anchor, "font-size": 15 }, name.length > 9 ? name.slice(0, 8) + "…" : name),
      );
    });
    return chart;
  }

  // Greedy circle packing: each circle takes the first free spot on a spiral.
  function pack(radii) {
    const placed = [];
    for (const r of radii) {
      let x = 0, y = 0;
      for (let t = 0; placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 2.5); t += 0.25) {
        x = Math.cos(t) * t * 2.2 * 1.25;
        y = (Math.sin(t) * t * 2.2) / 1.1;
      }
      placed.push({ x, y, r });
    }
    return placed;
  }

  function bubbleChart(bubbles, readout) {
    const max = bubbles[0][1];
    const spots = pack(bubbles.map(([, c]) => 9 + 68 * Math.sqrt(c / max)));
    const box = [0, 1].map((k) => {
      const lo = Math.min(...spots.map((p) => (k ? p.y : p.x) - p.r));
      const hi = Math.max(...spots.map((p) => (k ? p.y : p.x) + p.r));
      return [lo - 6, hi - lo + 12];
    });
    const chart = svg("svg", { viewBox: `${box[0][0]} ${box[1][0]} ${box[0][1]} ${box[1][1]}`, class: "art" });
    bubbles.forEach(([name, count, genre], i) => {
      const { x, y, r } = spots[i];
      const dark = [BLUE, GREEN, "#8a5cd1", "#b5651d", "#d6336c"].includes(COLORS[genre]);
      const g = svg("g", { class: "bubble", tabindex: 0 }, svg("circle", { cx: x, cy: y, r, fill: COLORS[genre] }),
        svg("title", {}, `${name}: ${fmt(count)}`));
      const size = Math.min(r * 0.5, (r * 2.4) / name.length);
      if (size >= 6) {
        const label = svg("text", { x, y: y + size / 3, "text-anchor": "middle", "font-size": size }, name);
        label.style.fill = dark ? PAPER : INK;
        g.append(label);
      }
      g.style.animationDelay = `${i * 0.018}s`;
      g.onpointerenter = g.onfocus = g.onclick = () => (readout.textContent = `${name}: ${plural(count, "run")}, ${Wrapped.GENRES[genre].toLowerCase()}`);
      chart.append(g);
    });
    return chart;
  }

  const legend = (genres) => el("ul", "legend", ...genres.map((g) => {
    const dot = el("i");
    dot.style.background = COLORS[g];
    return el("li", "", dot, Wrapped.GENRES[g]);
  }));

  function clock(hours) {
    const max = Math.max(...hours);
    const chart = svg("svg", { viewBox: "-210 -210 420 420", class: "art", role: "img", "aria-label": "Commands by hour of day" });
    hours.forEach((v, h) => {
      const len = 6 + (v / max) * 105;
      const bar = svg("rect", { x: -9, y: -62 - len, width: 18, height: len, rx: 9, fill: v === max ? RED : "currentColor", transform: `rotate(${h * 15})` });
      bar.append(svg("title", {}, `${h}:00, ${fmt(v)}`));
      chart.append(bar);
    });
    for (const [h, x, y] of [["00", 0, -190], ["06", 192, 5], ["12", 0, 200], ["18", -192, 5]]) {
      chart.append(svg("text", { x, y, "text-anchor": "middle", "font-size": 15 }, h));
    }
    return chart;
  }

  function heatmap(days) {
    const counts = new Map(days);
    const keys = [...counts.keys()].sort();
    const end = new Date(`${keys[keys.length - 1]}T12:00`);
    const date = new Date(end);
    date.setDate(date.getDate() - 370);
    date.setDate(date.getDate() - date.getDay());
    const max = Math.max(...counts.values());
    const cells = [];
    for (; date <= end; date.setDate(date.getDate() + 1)) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const n = counts.get(key) || 0;
      const cell = el("i");
      cell.style.setProperty("--v", n ? 0.25 + 0.75 * Math.sqrt(n / max) : 0);
      cell.title = `${key}: ${fmt(n)}`;
      cells.push(cell);
    }
    return el("div", "heat wide", ...cells);
  }

  // A seal that is different for every history.
  function emblem(s) {
    const chart = svg("svg", { viewBox: "-200 -200 400 400", class: "emblem art", "aria-hidden": "true" });
    s.top.slice(0, 5).forEach(([name, count], i) => {
      const points = 5 + ((count + name.charCodeAt(0)) % 11);
      const outer = 190 - i * 34;
      const inner = outer * (0.72 + (name.length % 4) * 0.06);
      const d = Array.from({ length: points * 2 }, (_, k) => {
        const a = (k * Math.PI) / points, r = k % 2 ? inner : outer;
        return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
      }).join("L");
      chart.append(svg("g", {}, svg("path", { d: `M${d}Z`, fill: [INK, RED, PAPER, BLUE, SUN][i] })));
    });
    return chart;
  }

  // ---------- the receipt ----------
  function receipt(s, year, who) {
    const W = 760, rows = s.top.slice(0, 8);
    const c = el("canvas");
    c.width = W;
    c.height = 1000 + rows.length * 46;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", `Receipt: ${s.persona}, ${s.total} commands, top command ${s.top[0][0]}`);
    const g = c.getContext("2d");
    g.fillStyle = "#fbf8f1";
    g.beginPath();
    g.moveTo(0, 18);
    for (let x = 0; x < W; x += 38) g.lineTo(x + 19, 0), g.lineTo(x + 38, 18);
    g.lineTo(W, c.height - 18);
    for (let x = W; x > 0; x -= 38) g.lineTo(x - 19, c.height), g.lineTo(x - 38, c.height - 18);
    g.fill();
    g.fillStyle = INK;
    let y = 120;
    const text = (t, x, size, { align = "left", weight = 400, font = "Martian", max = W - 120 } = {}) => {
      g.font = `${weight} ${size}px ${font}, monospace`;
      g.textAlign = align;
      g.fillText(t, x, y, max);
    };
    const rule = () => {
      for (let x = 60; x < W - 60; x += 18) g.fillRect(x, y, 10, 2);
      y += 52;
    };
    text("SCROLLBACK", W / 2, 76, { align: "center", weight: 800, font: "Brico" });
    y += 44;
    const when = year ? `THE ${year} PRESSING` : "THE ALL TIME PRESSING";
    text(who ? `${when} · SERVED TO ${who.toUpperCase()}` : when, W / 2, 20, { align: "center" });
    y += 40;
    rule();
    text("QTY", 60, 18);
    text("ITEM", 200, 18);
    y += 46;
    for (const [name, count] of rows) {
      text(fmt(count), 60, 23, { max: 125 });
      text(name, 200, 23, { weight: 700, max: 500 });
      y += 46;
    }
    y += 6;
    rule();
    for (const [label, value] of [["LINES TYPED", s.total], ["CHARACTERS", s.keys], ["DIFFERENT PROGRAMS", s.unique], ["TIMES AS ROOT", s.sudo], ["PIPES", s.pipes]]) {
      text(label, 60, 21);
      text(fmt(value), W - 60, 21, { align: "right", weight: 700 });
      y += 42;
    }
    y += 10;
    rule();
    text("YOU ARE", W / 2, 20, { align: "center" });
    y += 80;
    text(s.persona.toUpperCase(), W / 2, 72, { align: "center", weight: 800, font: "Brico" });
    y += 55;
    // barcode drawn from the genres of the history itself
    const bar = (W - 120) / s.tape.length;
    s.tape.forEach((genre, i) => g.fillRect(60 + i * bar, y, Math.max(1, bar * (0.25 + (genre % 4) * 0.22)), 90));
    y += 130;
    text("NO REFUNDS ON rm -rf", W / 2, 19, { align: "center" });
    return c;
  }

  window.Scenes = { build, el, confessions, emblem, setStill, COLORS };
})();
